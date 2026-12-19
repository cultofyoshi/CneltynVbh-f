import { appendFile, readFile } from "node:fs/promises"
import { ollamaGeneration, generationSchema } from "../server/dilemma-generation.mjs"
import { ollamaReview } from "../server/argument-review.mjs"

const retry = process.argv.includes("--recheck")
const file = retry ? "dist/quality151-recheck.jsonl" : "dist/quality151-final.jsonl"
const rows = (await readFile(file,"utf8").catch(()=>"")).trim().split("\n").filter(Boolean).map(JSON.parse)
const topics = ["Прощение","Дружба","Бессмертие","Равенство","Обещания","Доверие","Свобода","Приватность","Память","Справедливость"]
const metrics = []
async function transport(url, settings) {
  const response = await fetch(url,settings)
  const data = await response.clone().json()
  await appendFile('dist/quality151-raw.jsonl', JSON.stringify(data.message?.content)+'\n')
  metrics.push([data.load_duration,data.prompt_eval_count,data.prompt_eval_duration,data.eval_count,data.eval_duration])
  return response
}
const generate = ollamaGeneration({transport})
const discuss = ollamaReview({transport})
const argumentsList = ["Иногда лучше соврать, чтобы защитить друга.","Меня интересует свобода воли. Откуда берутся желания?","Дай контрпример к идее, что закон всегда справедлив.","Я думаю, что память определяет личность.","Может ли ошибка быть полезной?","За последствия отвечает тот, кто принял решение.","Обещания важнее удобства.","Мне трудно различить честность и жестокость.","Правда всегда важнее комфорта.","Я изменил мнение. Теперь для меня важнее согласие."]
async function staged(signal) {
  const output = {}
  for (const fields of [generationSchema.required.slice(0,5).concat("category"), generationSchema.required.slice(5,-1)]) {
    const format = {type:"object",properties:Object.fromEntries(fields.map(k=>[k,generationSchema.properties[k]])),required:fields}
    const result = await transport("http://127.0.0.1:11434/api/chat",{signal,method:"POST",body:JSON.stringify({
      model:"gemma3:12b",stream:false,format,options:{num_ctx:2048,num_predict:500,temperature:0.6,top_p:0.92,top_k:40,repeat_penalty:1.04},
      messages:[{role:"user",content:"На русском создай краткую дилемму о дружбе с равноценными позициями или дополни её возражениями и подсказками. Сохрани условия. "+JSON.stringify(output)}]})})
    Object.assign(output,JSON.parse((await result.json()).message.content))
  }
  return output
}
for (let i=0;i<51;i++) {
  if (retry && ![1,6,16,41].includes(i)) continue
  if(rows.some(row=>row.i===i)) continue
  const group = ["surprise","topic","personalized","dialogue","reserve"][i%5]
  const n = Math.floor(i/5)
  const mode = i === 50 ? "staged" : group
  const input = {mode:mode==="reserve"?"surprise":mode,difficulty:"mixed",recentTopics:rows.filter(r=>r.mode===mode && r.result?.title).slice(-10).reverse().map(({result:d})=>({title:d.title,question:d.question,fingerprint:d.contentFingerprint}))}
  if(mode==="topic") input.customTopic=topics[n]
  if(mode==="personalized") input.personalization={consent:true,completed:8,revisions:3,preferences:[{axis:"honesty",principle:"honesty"}],rareCategories:["IDENTITY"],revisedCategory:"JUSTICE",strategy:["discovery","boundary","revision"][n%3]}
  const start = Date.now()
  const signal = AbortSignal.timeout(360000)
  let result, error
  try {
    result = mode==="staged" ? await staged(signal) : mode==="dialogue" ?
      await discuss({question:"Стоит ли скрывать правду?",messages:[{role:"user",text:argumentsList[n]}]},signal,true) :
      await generate(input,signal)
  } catch(e) { error=e.name }
  const row = {i,mode,ms:Date.now()-start,metrics:metrics.splice(0),result,error}
  rows.push(row)
  await appendFile(file,JSON.stringify(row)+"\n")
  console.log(i,mode,row.ms,result?.title??result?.text?.slice(0,30)??"failed")
}
