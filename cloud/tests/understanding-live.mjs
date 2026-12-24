import {invite,revoke} from "../admin.mjs"
import {digest,talkInput} from "../../src/intelligence/conversation.ts"
import {randomUUID} from "node:crypto"
import {writeFileSync,mkdirSync} from "node:fs"
const url="https://paradox-api.yarullindanya2009.workers.dev/v2/"
const headers={"Content-Type":"application/json","X-Paradox-Version":"3"}
const send=(path,body,auth)=>fetch(url+path,{method:"POST",headers:{...headers,Authorization:auth,"X-Request-Id":randomUUID()},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)})
const activation=await send("activate",{},"Invite "+invite())
if(!activation.ok)throw Error(String(activation.status))
const {id,token}=await activation.json()
const turns=[],results=[]
try{
  const questions=["Иногда я бы скрыл правду от друга, чтобы не причинить ему боль, даже если он просит честности.","Я не согласен. Ты неверно понял мой мотив.","Уточню, я хочу дождаться, пока он выйдет из больницы, и затем рассказать всё.","Я передумал. Лучше сказать сразу, если он сам просит.","Теперь о другом. Почему оригинальная картина ценнее точной копии?","Вернёмся к моему другу. Что я в итоге решил?","Приведи контрпример к моему последнему решению о друге.","Объясни проще.","Отказываюсь от слов про ожидание выписки. Подведи итог моей позиции.","Сравни мои доводы."]
  for(const [i,draft] of questions.entries()){
    if(i && i%4===0)await new Promise(r=>setTimeout(r,61000))
    const limits=await (await fetch(url+"limits",{headers:{...headers,Authorization:"Bearer "+token}})).json()
    if(!(limits.limits.estimatedBudget>3500))break
    const input=i===9?{mode:"compare",question:"Когда сказать правду?",messages:[{role:"user",text:draft}],memory:JSON.stringify([questions[2],questions[3]])}:talkInput({turns,summary:digest(turns),draft})
    const t=Date.now(),res=await send("argument-review",input,"Bearer "+token)
    const {text}=await res.json()
    console.log(i+1,res.status,Date.now()-t,text?.length)
    results.push({draft,reply:text,ms:Date.now()-t,status:res.status})
    if(text)turns.push({question:draft,reply:text})
    mkdirSync("cloud/private",{recursive:true})
    writeFileSync("cloud/private/quality163.json",JSON.stringify(results))
  }
}finally{revoke(id)}
