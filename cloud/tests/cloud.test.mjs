import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import api from '../src/index.mjs'
import {digest} from '../src/auth.mjs'
import {matchesTopic} from '../../server/dilemma-generation.mjs'

const review='/v2/argument-review', gen='/v2/dilemma-generation'
const prompt={question:'Стоит ли лгать?',messages:[{role:'user',text:'Нужно говорить правду.'}]}
function fixture(){
  const sql=new DatabaseSync(':memory:')
  sql.exec(readFileSync(new URL('../migrations/0001_cloud.sql',import.meta.url),'utf8'))
  const DB={prepare(q){return {bind(...args){const s=sql.prepare(q)
    return {first:()=>s.get(...args),run:()=>s.run(...args)}}}}}
  const env={DB,DAY_BUDGET:'6500',GENERATION:'gemma',REPAIR:'gemma',DIALOGUE:'gemma',
    AI:{run:async()=>({response:'А кому эта правда поможет?'})}}
  async function send(path,token,content={},id=randomUUID()){
    const body=JSON.stringify(content)
    return api.fetch(new Request('https://unit.test'+path,{method:path.endsWith('status')?'GET':'POST',
      headers:{'X-Paradox-Version':'3','Content-Length':String(Buffer.byteLength(body)),'X-Request-Id':id,
        Authorization:(path.endsWith('activate')?'Invite ':'Bearer ')+token},...(path.endsWith('status')?{}:{body})}),env)
  }
  async function invite(expiry=600){
    const code=randomUUID().replaceAll('-','')
    sql.prepare('INSERT INTO invites VALUES (?,unixepoch()+?,NULL)').run(await digest(code),expiry)
    return code
  }
  async function join(){return (await (await send('/v2/activate',await invite())).json()).token}
  return {send,invite,join,env,sql}
}
test('expired, simultaneous redemption, replay, invalid key, revoke and throttling',async()=>{
  const {send,invite}=fixture()
  assert.equal((await send('/v2/activate',await invite(-10))).status,410)
  const code=await invite()
  const responses=await Promise.all([send('/v2/activate',code),send('/v2/activate',code)])
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,410])
  const {token}=await responses.find(r=>r.ok).json()
  assert.equal((await send(review+'/status','0'.repeat(64))).status,401)
  assert.equal((await send(review+'/status',token)).status,200)
  assert.equal((await send('/v2/revoke',token)).status,200)
  assert.equal((await send(review+'/status',token)).status,401)
  for(let n=0;n<5;n++)assert.equal((await send('/v2/activate',code)).status,410)
  assert.equal((await send('/v2/activate',code)).status,429)
})
test('concurrency, device isolation, idempotency and cancellation',async()=>{
  const {send,join,env}=fixture()
  const a=await join(),b=await join(),id=randomUUID()
  let resume,started
  const running=new Promise(resolve=>started=resolve)
  env.AI.run=()=>new Promise(resolve=>{resume=resolve;started()})
  const first=send(gen,a,{mode:'surprise',difficulty:'mixed'},id)
  await running
  assert.equal((await send(gen+'/'+id+'/cancel',b)).status,200)
  assert.equal((await send(gen,a,{mode:'surprise',difficulty:'mixed'})).status,429)
  assert.equal((await send(gen,a,{mode:'surprise',difficulty:'mixed'},id)).status,409)
  await send(gen+'/'+id+'/cancel',a)
  resume({response:'{}'})
  assert.equal((await first).status,409)
})
test('budget, wrong JSON, outage and recovery, minute limit, no raw text',async()=>{
  const {send,join,env,sql}=fixture()
  const token=await join()
  env.DAY_BUDGET='1'
  assert.equal((await send(review,token,prompt)).status,429)
  env.DAY_BUDGET='6500'
  env.AI.run=async()=>({response:'bad JSON'})
  assert.equal((await send(gen,token,{mode:'surprise',difficulty:'everyday'})).status,502)
  env.AI.run=async()=>{throw Error('offline')}
  assert.equal((await send(review,token,prompt)).status,503)
  env.AI.run=async()=>({response:'Обрати внимание на последствия.'})
  for(const status of [200,200,429]) assert.equal((await send(review,token,prompt)).status,status)
  const dump=JSON.stringify(sql.prepare('SELECT * FROM jobs JOIN devices ON device=id').all())
  assert.ok(!dump.includes(token)&&!dump.includes('правду'))
})
test('topic vocabulary and irrelevant scenario',()=>{
  const scene={title:'Выбор',situation:'Отец обсуждает с детьми воспитание.',question:'Кто решит?'}
  assert.ok(matchesTopic(scene,{customTopic:'родительская ответственность'}))
  assert.ok(!matchesTopic(scene,{customTopic:'бессмертие'}))
})
import {unbalanced} from '../src/providers.mjs'
test('reject observed unbalanced alternatives while keeping compatible ones',()=>{
  const question='Как поступить?'
  assert.ok(unbalanced({question,situation:'Брат просит денег на лечение дочери.',positionA:'Помочь.',positionB:'Сохранить семейное наследие.'}))
  assert.ok(unbalanced({question:'Сохранить оригинал?',situation:'Нет ресурсов на сохранение.',positionA:'Да.',positionB:'Нет.'}))
  assert.ok(!unbalanced({question,situation:'Решение касается больницы.',positionA:'Лечение сейчас.',positionB:'Сохранить средства на профилактику.'}))
})
