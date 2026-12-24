import {validContext} from '../../src/consequences/protocol.ts'
import {activate,device,reply} from './auth.mjs'
import {plan,infer,models} from './providers.mjs'
import {parseGenerationInput} from '../../server/dilemma-generation.mjs'
import {validateDialogue} from '../../server/dialogue.mjs'

const review='/v2/argument-review'
const generation='/v2/dilemma-generation'
const day=86400
// Limit decoded bytes as well as the compressed envelope. No story text is persisted.
async function readStory(req){
  const reader=req.body.pipeThrough(new DecompressionStream('gzip')).getReader()
  const buffer=new Uint8Array(65536)
  let length=0
  for(;;){
    const {value,done}=await reader.read()
    if(done) break
    if(length+value.length>buffer.length){
      await reader.cancel()
      return null
    }
    buffer.set(value,length)
    length+=value.length
  }
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,length)))
}
async function handle(req,env,ctx){
  const db=env.DB, path=new URL(req.url).pathname
  const now=Math.floor(Date.now()/1000), start=now-now%day
  const budget=Math.min(7500,Number(env.DAY_BUDGET)||0)
  if(req.headers.get('X-Paradox-Version')!=='3') return reply(426)
  if(path==='/v2/activate' && req.method==='POST') return activate(req,db,now)
  const owner=await device(req,db)
  if(!owner) return reply(401)
  const id=owner.id
  if(path==='/v2/revoke' && req.method==='POST'){
    await db.prepare('UPDATE devices SET revoked=1 WHERE id=?').bind(id).run()
    return reply(200)
  }
  const limits=async()=>{
    const usage=await db.prepare(`SELECT coalesce(sum(reserved) FILTER(WHERE started>=?),0) AS spent,
      count(*) FILTER(WHERE device=? AND started>=?) AS today,
      count(*) FILTER(WHERE device=? AND started>? AND kind='generation') AS gen,
      count(*) FILTER(WHERE device=? AND started>? AND kind='dialogue') AS chat,
      count(*) FILTER(WHERE device=? AND started>? AND kind='story') AS stories FROM jobs WHERE started>=?`)
      .bind(start,id,start,id,now-3600,id,now-3600,id,now-3600,Math.min(start,now-3600)).first()
    return {estimatedBudget:Math.max(0,budget-usage.spent),resetUTC:start+day,
      daily:Math.max(0,40-usage.today),generationHour:6-usage.gen,storyHour:24-usage.stories,dialogueHour:30-usage.chat}
  }
  if(req.method==='GET' && [review+'/status','/v2/limits'].includes(path)){
    return reply(200,{service:'paradox-v2',version:3,model:models[owner.probe||env.GENERATION][0],
      dialogueModel:models[owner.probe||env.DIALOGUE][0],generation:true,discussion:true,stories:true,limits:await limits()})
  }
  if(req.method!=='POST') return reply(404)
  const cancel=path.match(/^\/v2\/(?:argument-review|dilemma-generation|stories)\/([a-f0-9-]{36})\/cancel$/)
  if(cancel){
    await db.prepare("UPDATE jobs SET state='cancelled' WHERE device=? AND request=? AND state='active'").bind(id,cancel[1]).run()
    return reply(200)
  }
  const story=path==='/v2/stories',gen=path===generation,kind=story?'story':gen?'generation':'dialogue'
  if(!story && !gen && path!==review) return reply(404)
  const key=req.headers.get('X-Request-Id')
  if(!key || !/^[a-f0-9-]{36}$/.test(key)) return reply(400)
  const size=Number(req.headers.get('Content-Length'))
  if(!size || size>(gen?16384:65536)) return reply(413)
  let data
  try {
    const packed=(story || path===review) && req.headers.get('X-Paradox-Body')==='gzip'
    const raw=packed?await readStory(req):await req.json()
    if(packed && raw===null) return reply(413)
    data=story?(validContext(raw)?raw:null):gen?parseGenerationInput(raw):validateDialogue(raw).input
  } catch { return reply(400) }
  if(!data || (data.mode==='personalized' && !data.personalization.strategy)) return reply(400)
  const model=owner.probe||(gen?env.GENERATION:env.DIALOGUE)
  const spec=plan(kind,data,model)
  // Admission and reservation share one SQLite write, including concurrent isolates.
  const row=await db.prepare(`INSERT OR IGNORE INTO jobs(device,request,kind,started,reserved,state,model)
    SELECT ?,?,?,?,?,'active',? WHERE
    (SELECT coalesce(sum(reserved),0) FROM jobs WHERE started>=?)+?<=?
    AND (SELECT count(*) FROM jobs WHERE device=? AND started>=?)<40
    AND (SELECT count(*) FROM jobs WHERE device=? AND started>? AND kind=?)<?
    AND (SELECT count(*) FROM jobs WHERE device=? AND started>?)<4
    AND NOT EXISTS (SELECT 1 FROM jobs WHERE device=? AND started>? AND state='active')
    AND EXISTS (SELECT 1 FROM devices WHERE id=? AND revoked=0)
    RETURNING request`).bind(id,key,kind,now,spec.reserve,model,start,spec.reserve,budget,id,start,
      id,now-3600,kind,story?24:gen?6:30,id,now-60,id,now-65,id).first()
  if(!row){
    const duplicate=await db.prepare('SELECT state FROM jobs WHERE device=? AND request=?').bind(id,key).first()
    if(duplicate) return reply(409)
    const info=await limits()
    return reply(429,{daily:!info.daily||spec.reserve>info.estimatedBudget,resetUTC:start+day})
  }
  let timer,estimate=null,status=502,result=null
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),48000)})
  try {
    const first=await Promise.race([infer(env,spec,data),timeout])
    estimate=first.estimate
    result=first.result
    if(!result && (gen || story) && !owner.probe && !req.signal.aborted && Math.floor(Date.now()/1000/day)===start/day){
      const fix=plan(kind,data,env.REPAIR,true)
      const allowed=await db.prepare(`UPDATE jobs SET reserved=reserved+? WHERE device=? AND request=? AND state='active'
        AND (SELECT sum(reserved) FROM jobs WHERE started>=?)+?<=? RETURNING request`)
        .bind(fix.reserve,id,key,start,fix.reserve,budget).first()
      if(allowed){
        const second=await Promise.race([infer(env,fix,data),timeout])
        result=second.result
        estimate=estimate==null||second.estimate==null?null:estimate+second.estimate
      }
    }
    if(result) status=200
  }catch(err){
    status=err.message==='timeout'?504:503
  }finally{clearTimeout(timer)}
  const done=await db.prepare(`UPDATE jobs SET state=?,estimate=? WHERE device=? AND request=? AND state='active'
    AND EXISTS(SELECT 1 FROM devices WHERE id=? AND revoked=0) RETURNING request`)
    .bind(status===200?'done':'error',estimate,id,key,id).first()
  if(!done) return reply(409)
  // Retention housekeeping must not delay or replace an already validated reply.
  const cleanup = async () => db.prepare('DELETE FROM jobs WHERE started<?').bind(start-2*day).run()
  if(ctx) ctx.waitUntil(cleanup())
  else await cleanup()
  const body=result ? {...result,...(owner.probe?{estimate}: {})} : {}
  if(story && data.discussion && status===200){
    // Give the native HTTP/1.1 reader an exact UTF-8 body boundary.
    const bytes=new TextEncoder().encode(JSON.stringify(body))
    return new Response(bytes,{headers:{
      'Content-Type':'application/json; charset=utf-8','Content-Length':String(bytes.length),
      'Cache-Control':'no-store, no-transform','X-Content-Type-Options':'nosniff'
    }})
  }
  return reply(status,body)
}
export default {async fetch(req,env,ctx){
  try{return await handle(req,env,ctx)}catch{return reply(503)}
}}
