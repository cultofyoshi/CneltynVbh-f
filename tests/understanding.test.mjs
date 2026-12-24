import test from "node:test"
import assert from "node:assert/strict"
import {portrait,metrics,defaults,recommend} from "../src/intelligence/profile.ts"
import {talks,digest,talkInput} from "../src/intelligence/conversation.ts"
import {prepareImport,snapshot} from "../src/intelligence/backup.ts"
import {dilemmas} from "../src/dilemmas.ts"
import {createPersonalityMemory,MEMORY_KEY} from "../src/personalityMemory.ts"
import {context} from "../src/consequences/engine.ts"
import {validateDialogue} from "../server/dialogue.mjs"
const disk=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
const at=i=>new Date(Date.UTC(2025,0,i+1)).toISOString()
const cases=dilemmas.filter(d=>d.philosophy?.axis==="fairness")
function row(i,d=cases[i%cases.length],p="principles"){
 const choice=d.philosophy.A===p?"A":"B"
 return {id:"r"+i,category:d.category,dilemmaId:d.id,initialPosition:choice,finalPosition:choice,completedAt:at(i),reasoning:"Мой довод "+i,skippedOtherSide:true}
}
const rows=cases.map((d,i)=>row(i,d))
test("cold start and two decisions produce no pattern and no network",()=>{
 assert.equal(portrait([]).insights.length,0)
 assert.deepEqual(portrait(rows.slice(0,2)).insights.map(i=>i.type).sort(),["fact","topic"])
})
test("repeated question, same choice and different arguments",()=>{
 const a=Array.from({length:10},(_,i)=>row(i,cases[0]))
 assert.equal(portrait(a).latest.length,1)
 assert.equal(portrait(a).insights.some(i=>i.type==="pattern"),false)
 assert.notEqual(a[0].reasoning,a[1].reasoning)
 assert.deepEqual(metrics(a,[],[]),{total:10,unique:1,repeats:9,ai:0,inside:0,completed:0,between:0})
 a[9].finalPosition=a[9].initialPosition==="A"?"B":"A"
 assert.equal(metrics(a,[],[]).inside,1)
 assert.equal(metrics(a,[],[]).between,1)
})
test("independent evidence, rejection, exclusion and deletion",()=>{
 const x=portrait(rows).insights.find(i=>i.type==="pattern")
 assert.equal(x.sampleSize,rows.length)
 assert.ok(!portrait(rows,{...defaults,no:[x.id]}).insights.some(i=>i.id===x.id))
 assert.deepEqual(portrait(rows,{...defaults,excluded:["r0"]}).latest,portrait(rows.slice(1)).latest)
 assert.equal(portrait(rows.slice(2,5)).insights.some(i=>i.type==="pattern"),false)
 assert.equal(portrait(rows,{...defaults,enabled:false}).insights.length,0)
})
test("time comparison requires comparable periods",()=>{
 const mixed=cases.map((d,i)=>row(i<3?i:i+30,d,i<3?"consequences":"principles"))
 assert.ok(portrait(mixed).insights.some(i=>i.type==="trend"))
 assert.ok(!portrait(mixed.map(e=>({...e,completedAt:at(0)}))).insights.some(i=>i.type==="trend"))
})
test("alternative stories do not add independent decisions",()=>{
 const alt=[{id:"b",root:"a",final:{}},{id:"a",root:"a",final:{}}]
 assert.equal(metrics(rows,[],alt).unique,rows.length)
 assert.equal(metrics(rows,[],alt).completed,2)
})
test("large journal keeps latest per question, blind revisits, no immediate repeat",()=>{
 const many=Array.from({length:3000},(_,i)=>row(i))
 assert.equal(portrait(many).latest.length,cases.length)
 const first=recommend([rows[0]],defaults,"",()=>0,Date.parse(at(25)))
 assert.equal(first.prior.id,"r0")
 assert.ok(!first.reason.includes(rows[0].reasoning))
 assert.notEqual(recommend(rows,defaults,first.d.id).d.id,first.d.id)
 assert.ok(!recommend(rows,{...defaults,home:false}).prior)
})
const turns=Array.from({length:10},(_,i)=>({question:i===4?"Я передумал":"Довод "+i,reply:"Пример "+i+"."}))
const chat={id:"test",draft:"Что дальше?",updated:at(1),title:"Дружба",turns,summary:digest(turns),closed:false}
test("summary, edit, explicit switch, return and story memory",()=>{
 assert.match(chat.summary,/уточнение/)
 const shifted={...chat,draft:"Теперь о другом. Что такое время?"}
 assert.doesNotMatch(JSON.stringify(talkInput(shifted)),/Довод 0/)
 assert.match(talkInput({...chat,draft:"Вернёмся к началу"}).memory,/Довод 0/)
 assert.ok(validateDialogue(talkInput(chat)).input)
 assert.equal(validateDialogue({...talkInput(chat),memory:"x".repeat(7001)}).status,400)
 assert.equal(context({chapters:[],decisions:[],turns,final:{}},"Почему?").discussion.memory,chat.summary)
})
test("offline draft, full storage, retry, restart and removal",()=>{
 const s=disk(),repo=talks(s),put=s.setItem
 s.setItem=()=>{throw Error()}
 assert.equal(repo.save(chat),false)
 assert.equal(repo.get(chat.id).draft,chat.draft)
 s.setItem=put
 assert.equal(repo.save(chat),true)
 assert.deepEqual(talks(s).get(chat.id),chat)
 assert.ok(repo.remove(chat.id))
 assert.equal(repo.all().length,0)
})
test("1.6.2 answers, export allowlist, duplicate import and corrupt backups",()=>{
 const a=disk(),b=disk()
 a.setItem("paradox.remote.v1","secret")
 createPersonalityMemory(a).save(rows[0])
 talks(a).save(chat)
 const copy=JSON.stringify(snapshot(a))
 assert.ok(!copy.includes("secret"))
 assert.throws(()=>prepareImport(b,"{"))
 assert.throws(()=>prepareImport(b,copy.replace("r0","")))
 const plan=prepareImport(b,copy)
 assert.equal(plan.added,2)
 plan.apply()
 assert.equal(prepareImport(b,copy).duplicates,2)
 assert.deepEqual(createPersonalityMemory(b).getAll(),[rows[0]])
 assert.deepEqual(talks(b).get(chat.id),chat)
})
test("rollback after archive write error does not clear local records",()=>{
 const a=disk(),b=disk()
 createPersonalityMemory(a).save(rows[1])
 createPersonalityMemory(b).save(rows[0])
 const previous=b.getItem(MEMORY_KEY)
 const orig=b.setItem
 b.setItem=(k,v)=>{if(k.includes("classic"))throw Error();orig(k,v)}
 assert.throws(()=>prepareImport(b,JSON.stringify(snapshot(a))).apply())
 assert.equal(previous,b.getItem(MEMORY_KEY))
})
