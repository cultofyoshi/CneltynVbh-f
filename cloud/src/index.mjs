import {validContext} from '../../src/consequences/protocol.ts'
import {activate,device,reply,probeLifetime} from './auth.mjs'
import {plan,infer,models} from './providers.mjs'
import {parseGenerationInput} from '../../server/dilemma-generation.mjs'
import {validateDialogue} from '../../server/dialogue.mjs'

const review='/v2/argument-review'
const generation='/v2/dilemma-generation'
const day=86400
// Count actual bytes both before and after decompression, including uncompressed requests.
async function bounded(stream,limit){
  const reader=stream.getReader()
  const buffer=new Uint8Array(limit)
  let length=0
  for(;;){
    const {value,done}=await reader.read()
    if(done) return buffer.subarray(0,length)
    if(length+value.length>limit){
      await reader.cancel()
      return null
    }
    buffer.set(value,length)
    length+=value.length
  }
}

async function scheduled(event,{DB}){
  const now=Math.floor(event.scheduledTime/1000)
  await DB.prepare('DELETE FROM attempts WHERE expires<=?').bind(now).run()
  await DB.prepare('DELETE FROM jobs WHERE started<?').bind(now-3*day).run()
  await DB.prepare("DELETE FROM devices WHERE (revoked=1 OR (created<=? AND invitation IN (SELECT digest FROM invites WHERE probe IS NOT NULL))) AND invitation IN (SELECT digest FROM invites WHERE expires<=?)").bind(now-probeLifetime,now).run()
  await DB.prepare('DELETE FROM invites WHERE expires<=? AND NOT EXISTS (SELECT 1 FROM devices WHERE invitation=invites.digest)').bind(now).run()
}

async function handle(req,env,ctx){
  const db=env.DB, path=new URL(req.url).pathname
  const now=Math.floor(Date.now()/1000), start=now-now%day
  const budget=Math.max(0,Math.min(6500,Number(env.DAY_BUDGET)||0))
  if(req.headers.get('X-Paradox-Version')!=='3') return reply(426)
  // Control endpoints never accept user content.
  if(req.method==='POST' && ![review,generation,'/v2/stories'].includes(path) && req.body){
    try{if(!await bounded(req.body,1024)) return reply(413)}catch{return reply(400)}
  }
  if(path==='/v2/activate' && req.method==='POST') return activate(req,db,now)
  const owner=await device(req,db,now)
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
  const cancel=path.match(/^\/v2\/(argument-review|dilemma-generation|stories)\/([a-f0-9-]{36})\/cancel$/)
  if(cancel){
    const kind=cancel[1]==='stories'?'story':cancel[1]==='dilemma-generation'?'generation':'dialogue'
    await db.prepare("UPDATE jobs SET state='cancelled' WHERE device=? AND request=? AND kind=? AND state='active'").bind(id,cancel[2],kind).run()
    return reply(200)
  }
  const story=path==='/v2/stories',gen=path===generation,kind=story?'story':gen?'generation':'dialogue'
  if(!story && !gen && path!==review) return reply(404)
  const key=req.headers.get('X-Request-Id')
  if(!key || !/^[a-f0-9-]{36}$/.test(key)) return reply(400)
  const size=Number(req.headers.get('Content-Length'))
  const limit=gen?16384:65536
  if(!Number.isSafeInteger(size) || size<=0 || size>limit) return reply(413)
  let data
  try {
    const encoding=req.headers.get('X-Paradox-Body')
    if(encoding && (encoding!=='gzip' || gen)) return reply(415)
    const wire=await bounded(req.body,limit)
    if(!wire) return reply(413)
    if(wire.length!==size) return reply(400)
    const bytes=encoding?await bounded(new Response(wire).body.pipeThrough(new DecompressionStream('gzip')),limit):wire
    if(!bytes) return reply(413)
    const raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
    data=story?(validContext(raw)?raw:null):gen?parseGenerationInput(raw):validateDialogue(raw).input
  } catch { return reply(400) }
  if(!data || (data.mode==='personalized' && !data.personalization.strategy)) return reply(400)
  const model=owner.probe||(gen?env.GENERATION:env.DIALOGUE)
  if(req.signal.aborted) return reply(409)
  const spec=plan(kind,data,model)
  // Admission and reservation share one SQLite write, including concurrent isolates.
  const row=await db.prepare(`INSERT OR IGNORE INTO jobs(device,request,kind,started,reserved,state,model)
    SELECT ?,?,?,?,?,'active',? WHERE
    (SELECT coalesce(sum(reserved),0) FROM jobs WHERE started>=?)+?<=?
    AND (SELECT count(*) FROM jobs WHERE device=? AND started>=?)<40
    AND (SELECT count(*) FROM jobs WHERE device=? AND started>? AND kind=?)<?
    AND (SELECT count(*) FROM jobs WHERE device=? AND started>?)<4
    AND (SELECT count(*) FROM jobs WHERE started>? AND state='active')<4
    AND NOT EXISTS (SELECT 1 FROM jobs WHERE device=? AND started>? AND state='active')
    AND EXISTS (SELECT 1 FROM devices WHERE id=? AND revoked=0)
    RETURNING request`).bind(id,key,kind,now,spec.reserve,model,start,spec.reserve,budget,id,start,
      id,now-3600,kind,story?24:gen?6:30,id,now-60,now-65,id,now-65,id).first()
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
        AND EXISTS(SELECT 1 FROM devices WHERE id=? AND revoked=0)
        AND (SELECT sum(reserved) FROM jobs WHERE started>=?)+?<=? RETURNING request`)
        .bind(fix.reserve,id,key,id,start,fix.reserve,budget).first()
      if(allowed && !req.signal.aborted){
        const second=await Promise.race([infer(env,fix,data),timeout])
        result=second.result
        estimate=estimate==null||second.estimate==null?null:estimate+second.estimate
      }
    }
    if(result) status=200
  }catch(err){
    status=err?.message==='timeout'?504:503
  }finally{clearTimeout(timer)}
  if(req.signal.aborted){
    await db.prepare("UPDATE jobs SET state='cancelled',estimate=? WHERE device=? AND request=? AND state='active'").bind(estimate,id,key).run()
    return reply(409)
  }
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
export default {scheduled,async fetch(req,env,ctx){
  try{return await handle(req,env,ctx)}catch{return reply(503)}
}}
