import {invite,revoke} from '../admin.mjs'
import {randomUUID} from 'node:crypto'
import {writeFileSync,mkdirSync} from 'node:fs'
const root='https://paradox-api.yarullindanya2009.workers.dev/v2/'
const headers={'X-Paradox-Version':'3','Content-Type':'application/json'}
const rows=[]
mkdirSync('private',{recursive:true})
const run='private/bench-'+Date.now()+'.json'
async function check(probe,topics,chat){
  const code=invite(probe)
  const activation=await fetch(root+'activate',{method:'POST',headers:{...headers,Authorization:'Invite '+code}})
  if(!activation.ok) throw Error('activation '+activation.status)
  const {token,id}=await activation.json()
  const auth={...headers,Authorization:'Bearer '+token}
  try {
    async function send(route,input){
      const start=Date.now()
      const response=await fetch(root+route,{method:'POST',headers:{...auth,'X-Request-Id':randomUUID()},body:JSON.stringify(input)})
      const data=await response.json().catch(()=>({}))
      const row={probe,route,input,status:response.status,ms:Date.now()-start,data}
      rows.push(row)
      writeFileSync(run,JSON.stringify(rows,null,2))
      console.log(probe||'default',route,row.status,row.ms,data.title||data.text||data.shape||'',data.estimate)
      return data
    }
    for(const [i,customTopic] of topics.entries()){
      if(i && i%4===0) await new Promise(resolve=>setTimeout(resolve,61000))
      await send('dilemma-generation',{mode:'topic',difficulty:'complex',customTopic})
    }
    const messages=[]
    for(const text of chat){
      messages.push({role:'user',text})
      const reply=await send('argument-review',{question:'Всегда ли нужно хранить секрет друга?',messages})
      if(!reply.text)break
      messages.push({role:'assistant',text:reply.text})
    }
  }finally{revoke(id)}
}
const unauthorized=await fetch(root+'argument-review/status',{headers})
console.log(run,'unauthorized',unauthorized.status)
if(unauthorized.status!==401)throw Error('check authorization')
const chat=['Я обещал промолчать, ведь без доверия дружба невозможна.','Если пострадает другой, я сначала дам другу шанс признаться.','А если до решения осталось пять минут, какой риск я упускаю?']
if(process.argv.includes('--balance')){await check(null,['дружба и предательство','родительская ответственность','искусственный интеллект','личные границы'],[])}else if(process.argv.includes('--recheck')){await check(null,['родительская ответственность','справедливость','моральная ответственность'],[])}else if(process.argv.includes('--topics')){
  await check(null,['дружба и предательство','бессмертие','родительская ответственность','свобода слова','искусственный интеллект'],[])
  await check(null,['личные границы','справедливость','память и идентичность','моральная ответственность','прощение'],[])
  await check(null,[],chat)
}else for(const name of (process.argv.length>2?process.argv.slice(2):['gemma','oss','llama']))await check(name,['дружба и предательство'],chat.slice(0,2))
