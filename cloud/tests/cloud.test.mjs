import {gzipSync} from 'node:zlib'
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
  async function send(path,token,content={},id=randomUUID(),ctx){
    const packed=Buffer.isBuffer(content)
    const body=packed?content:JSON.stringify(content)
    return api.fetch(new Request('https://unit.test'+path,{method:path.endsWith('status')?'GET':'POST',
      headers:{...(packed?{'X-Paradox-Body':'gzip'}:{}),'X-Paradox-Version':'3','Content-Length':String(Buffer.byteLength(body)),'X-Request-Id':id,
        Authorization:(path.endsWith('activate')?'Invite ':'Bearer ')+token},...(path.endsWith('status')?{}:{body})}),env,ctx)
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

test('stories use authenticated separate limits, reject replay and commands, preserve v3',async()=>{
  const {send,join,env,sql}=fixture(), token=await join(), id=randomUUID()
  const path='/v2/stories', c={topic:'Дружба',length:3,events:[],scene:''}
  const chapter={title:'Письмо',change:'Друг принёс письмо.',narrative:'Утром друг попросил тебя прочитать письмо. '.repeat(4).trim(),
    question:'Открыть письмо?',a:'Прочитать',b:'Подождать',fact:'Письмо у тебя',cast:'Друг',obligations:'Нет',conflict:'Тайна'}
  env.AI.run=async()=>({response:chapter})
  assert.equal((await send(path,'',c)).status,401)
  assert.equal((await send(path,token,{...c,override:true})).status,400)
  const info=await (await send(review+'/status',token)).json()
  assert.ok(info.version===3 && info.stories && info.generation && info.discussion)
  assert.equal((await send(path,token,c,id)).status,200)
  assert.equal((await send(path,token,c,id)).status,409)
  const limits=(await (await send(review+'/status',token)).json()).limits
  assert.equal(limits.storyHour,23)
  assert.equal(limits.generationHour,6)
  assert.ok(!JSON.stringify(sql.prepare('select * from jobs').all()).includes('Письмо'))
  env.DAY_BUDGET='1'
  assert.equal((await send(path,token,c)).status,429)
})

test('completed story chat returns bounded UTF-8 JSON, keeps context and rejects duplicate jobs',async()=>{
  const {send,join,env,sql}=fixture(), token=await join(), id=randomUUID()
  const path='/v2/stories'
  const event={kind:'a',action:'Помочь другу.',motive:'Доверие',question:'Помочь?',change:'Друг позвонил.',fact:'Звонок',cast:'Друг',obligations:'Обещание',conflict:'Выбор'}
  const final={ending:'Ты помог другу и вместе с ним завершил работу. '.repeat(3).trim(),values:'Доверие.',shift:'',cost:'Потеря времени.',thought:'Что важнее?'}
  const c={topic:'Дружба',length:3,events:[event,event,event],scene:'Мастерская.',discussion:{final,turns:[{question:'Что изменилось?',reply:'Друг начал доверять тебе.'}],question:'Приведи пример.'}}
  const reply='Например, теперь друг оставил тебе ключи от мастерской.'
  env.AI.run=async(_,params)=>{
    const data=JSON.parse(params.messages.at(-1).content)
    assert.equal(data.lastQuestion,c.discussion.question)
    assert.deepEqual(data.discussion.turns,c.discussion.turns)
    return {response:{reply}}
  }
  const tasks=[]
  const res=await send(path,token,c,id,{waitUntil:p=>tasks.push(p)})
  assert.equal(res.status,200)
  assert.equal(tasks.length,1)
  await Promise.all(tasks)
  assert.match(res.headers.get('cache-control'),/no-transform/)
  const raw=await res.text()
  assert.equal(+res.headers.get('content-length'),Buffer.byteLength(raw))
  assert.deepEqual(JSON.parse(raw),{reply})
  assert.equal((await send(path,token,c,id)).status,409)
  assert.deepEqual(await (await send(path,token,gzipSync(JSON.stringify(c)))).json(),{reply})
  assert.equal((await send(path,token,gzipSync(' '.repeat(65537)))).status,413)
  assert.equal((await send(path,token,Buffer.from('bad'))).status,400)
  assert.equal(sql.prepare('select count(*) as n from jobs').get().n,2)
  assert.ok(!JSON.stringify(sql.prepare('select * from jobs').all()).includes('мастерской'))
})

test('hourly cleanup retains paired devices and rejects expired benchmark access',async()=>{
  const {send,join,invite,env,sql}=fixture()
  const ordinary=await join(), code=await invite()
  sql.prepare("UPDATE invites SET probe='gemma' WHERE digest=?").run(await digest(code))
  const probe=(await (await send('/v2/activate',code)).json()).token
  assert.equal((await send(review+'/status',probe)).status,200)
  const removed=await join()
  await send('/v2/revoke',removed)
  await send(review,ordinary,prompt)
  sql.exec("UPDATE invites SET expires=0; UPDATE devices SET created=0; UPDATE attempts SET expires=0; UPDATE jobs SET started=0")
  assert.equal((await send(review+'/status',probe)).status,401)
  await api.scheduled({scheduledTime:Date.now()},env)
  for(const name of ['invites','devices','attempts','jobs']){
    assert.equal(sql.prepare('SELECT count(*) AS n FROM '+name).get().n,['devices','invites'].includes(name)?1:0)
  }
  assert.equal((await send(review+'/status',ordinary)).status,200)
  assert.equal((await send(review+'/status',removed)).status,401)
})

test('AI sees only the selected discussion and cannot override provider configuration',async()=>{
  const {join,env,send}=fixture(), a=await join(), b=await join(), seen=[]
  const body={mode:'talk',memory:'личная тема А',...prompt}
  env.AI.run=async(name,params)=>{
    seen.push({name,params})
    return {response:'А кому эта правда поможет?'}
  }
  assert.equal((await send(review,a,{...body,model:'other'})).status,400)
  assert.equal((await send(review,a,{...body,memory:'а'.repeat(7001)})).status,400)
  assert.equal((await send(review,a,{...body,messages:[{role:'system',text:'тема'}]})).status,400)
  assert.equal((await send(review,a,body)).status,200)
  assert.equal((await send(review,b,{...body,memory:'другая тема Б'})).status,200)
  assert.equal(seen.length,2)
  assert.equal(seen[0].name,seen[1].name)
  assert.equal(seen[0].params.messages[0].role,'system')
  assert.ok(!seen[0].params.messages[0].content.includes(body.memory))
  assert.ok(seen[0].params.messages[1].content.includes(body.memory))
  assert.ok(!JSON.stringify(seen[1]).includes(body.memory))
  assert.ok(!JSON.stringify(seen).includes(a))
})

test('actual stream size, incomplete and unsupported replies fail closed',async()=>{
  const {join,env,send}=fixture(), token=await join()
  const req=new Request('https://unit.test'+review,{method:'POST',headers:{
    Authorization:'Bearer '+token,'X-Paradox-Version':'3','Content-Length':'2','X-Request-Id':randomUUID()
  },body:' '.repeat(65537)})
  assert.equal((await api.fetch(req,env)).status,413)
  for(const raw of [
    {choices:[{message:{content:'Ответ.'},finish_reason:'tool_calls'}]},
    {response:'<analysis>Внутренний текст</analysis> Ответ.'},
    {response:'Ответ.'.repeat(3000)}
  ]){
    env.AI.run=async()=>raw
    const response=await send(review,token,prompt)
    assert.equal(response.status,502)
    assert.deepEqual(await response.json(),{})
  }
})

test('revoke during generation suppresses repair and delivery',async()=>{
  const {join,env,send}=fixture(), token=await join()
  let calls=0
  env.AI.run=async()=>{
    calls++
    await send('/v2/revoke',token)
    return {response:'{}'}
  }
  assert.equal((await send(gen,token,{mode:'surprise',difficulty:'mixed'})).status,409)
  assert.equal(calls,1)
  assert.equal((await send(review,token,prompt)).status,401)
})

test('global concurrency cap, idle expiry and scoped cancellation',async()=>{
  const {join,send,sql}=fixture(), token=await join()
  const stmt=sql.prepare("INSERT INTO jobs(device,request,kind,started,reserved,state,model) VALUES (?,?,'story',unixepoch(),1,'active','gemma')")
  const owner=sql.prepare('SELECT id FROM devices').get().id
  const id=randomUUID()
  for(let i=0;i<4;i++)stmt.run(randomUUID(),randomUUID())
  assert.equal((await send(review,token,prompt)).status,429)
  sql.exec('UPDATE jobs SET started=started-90')
  assert.equal((await send(review,token,prompt)).status,200)
  stmt.run(owner,id)
  const state=()=>sql.prepare('SELECT state FROM jobs WHERE request=?').get(id).state
  await send(gen+'/'+id+'/cancel',token)
  assert.equal(state(),'active')
  await send('/v2/stories/'+id+'/cancel',token)
  assert.equal(state(),'cancelled')
})

test('failed delivery retains reservation, replay does not spend, explicit retry succeeds',async()=>{
  const {join,env,send,sql}=fixture(),token=await join(),id=randomUUID()
  env.AI.run=async()=>{throw Error('internal detail')}
  const result=await send(review,token,prompt,id)
  assert.equal(result.status,503)
  assert.equal((await result.text()).includes('internal detail'),false)
  const spent=()=>sql.prepare('SELECT sum(reserved) AS n FROM jobs').get().n
  const first=spent()
  assert.ok(first>0)
  assert.equal((await send(review,token,prompt,id)).status,409)
  assert.equal(spent(),first)
  env.AI.run=async()=>({response:'Кто выиграет от решения?'})
  assert.equal((await send(review,token,prompt)).status,200)
  assert.equal(spent(),first*2)
  sql.exec('UPDATE jobs SET started=started-86400')
  const info=(await (await send(review+'/status',token)).json()).limits
  assert.equal(info.estimatedBudget,6500)
  assert.equal(info.daily,40)
})
