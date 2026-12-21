import {invite,revoke} from '../admin.mjs'
import {randomUUID} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createStory,context,commitChoice,receive} from '../../src/consequences/engine.ts'

const topics=['Дружба и честность','Обещание близкому человеку','Общество без возможности лгать','Продажа собственных воспоминаний','Бессмертие','Ответственность искусственного интеллекта','Свобода и общественная безопасность','Справедливость и семейные связи','Авторство и интеллектуальная собственность','Право человека изменить собственное прошлое']
const base='https://paradox-api.yarullindanya2009.workers.dev/v2/'
const headers={'X-Paradox-Version':'3','Content-Type':'application/json'}
const res=await fetch(base+'activate',{method:'POST',headers:{...headers,Authorization:'Invite '+invite()}})
if(!res.ok)throw Error('activation '+res.status)
const {token,id}=await res.json()
headers.Authorization='Bearer '+token
const file='private/stories-'+Date.now()+'.json', rows=[], recent=[]
mkdirSync('private',{recursive:true})
console.log(file)
async function run(s){
  if(recent.length>=4)await new Promise(r=>setTimeout(r,Math.max(0,recent.shift()+62000-Date.now())))
  const {limits}=await (await fetch(base+'limits',{headers})).json()
  if(limits.estimatedBudget<1550 || !limits.storyHour)throw Error('test ceiling')
  const start=Date.now()
  recent.push(start)
  const c=context(s)
  const r=await fetch(base+'stories',{method:'POST',headers:{...headers,'X-Request-Id':randomUUID()},body:JSON.stringify(c)})
  const out=await r.json()
  rows.push({c,out,status:r.status,ms:Date.now()-start})
  writeFileSync(file,JSON.stringify(rows,null,2))
  console.log(c.topic,c.events.length,r.status,Date.now()-start,out.title||'',limits.estimatedBudget)
  if(!r.ok)return null
  return receive({...s,status:'pending'},out)
}
const choose=(s,pick,motive='')=>commitChoice({...s,draft:{pick,motive,own:''}})
try{
  const more=process.argv.includes('--topics')
  const again=process.argv.includes('--motives')
  for(const i of again?[0]:more?[3,4,5,6,7,8,9]:[0,1,2]){
    let s=await run(createStory(topics[i],topics[i],i===2?5:3,'cloud'))
    if(!s || more)continue
    for(let n=0;n<s.length;n++){
      if(!n && !i){
        await run(choose(s,'b'))
        await run(choose(s,'a','Мне страшно потерять друга.'))
      }
      s=await run(choose(s,n%2?'b':'a',!n&&!i?'Для меня важно выполнить обещание.':''))
      if(!s || again)break
    }
  }
}finally{revoke(id)}
