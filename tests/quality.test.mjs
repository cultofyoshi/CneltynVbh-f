import test from "node:test"
import assert from "node:assert/strict"
import { once, EventEmitter } from "node:events"
import { randomUUID } from "node:crypto"
import { modelQueue, reserve, replenish } from "../server/model-queue.mjs"
import { createReviewServer } from "../server/argument-review.mjs"
import { duplicateContent, generationRoute, matchesTopic } from "../server/dilemma-generation.mjs"
import { classifyPositions, contentFingerprint } from "../src/generatedDilemmas.ts"
import { personalizationSummary } from "../src/dilemmaGeneration.ts"
import { checkConnection } from "../src/connection.ts"

test("dialogue overtakes pending generation and interrupts only background work", async () => {
  const queue = modelQueue()
  const order = []
  const fail = () => order.push("cancelled")
  queue.submit({owner:"stock",priority:4,fail,run:signal=>new Promise(resolve=>{
    signal.addEventListener("abort",()=>{order.push("abort"); resolve()})
  })})
  await Promise.resolve()
  const job = (name, priority) => ({owner:name,priority,fail,run:()=>order.push(name)})
  queue.submit(job("generation",3))
  queue.submit(job("dialogue",1))
  queue.submit(job("materials",2))
  queue.submit(job("cancel",3))()
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(order,["abort","cancelled","dialogue","materials","generation"])
})

test("stock respects depth, expiration, privacy, capacity and exclusive consumption", () => {
  let now = Date.now()
  const pool = reserve({now:()=>now,model:"test"})
  function item(title) {
    const situation = "Спор о том, что важнее для нас."
    const question = "Выбрать " + title + "?"
    return {title, situation, question, category:"MORALITY",positionA:"Отдать приоритет семье.",positionB:"Исполнить долг перед городом.",
      counterToA:"Кто поможет городу?",counterToB:"А что будет с семьёй?",otherSideHintA:"Что значит близость?",
      otherSideHintB:"Кто ещё несёт ответственность?",createdAt:new Date(now).toISOString(),id:"ai-"+randomUUID(),
      schemaVersion:1,source:"ai",generationMode:"surprise",difficulty:"complex",contentFingerprint:contentFingerprint(situation+" "+question)}
  }
  assert.equal(pool.add({...item("семью"),generationMode:"personalized"}),false)
  for(const name of ["семью","работу","дом","родину","город"]) assert.equal(pool.add(item(name)),true)
  assert.equal(pool.add(item("деньги")),false)
  const input = {mode:"surprise",difficulty:"mixed",recentTopics:[]}
  assert.equal(pool.take({...input,difficulty:"everyday"}),undefined)
  const first = pool.take(input)
  assert.notEqual(pool.take(input).id,first.id)
  now += 86400001
  assert.equal(pool.list().length,0)
})

test("active cancellation requires owner, duplicate POST shares job and missing model has safe status", async t => {
  let count=0
  let aborted=false
  const tokens=["a".repeat(48),"b".repeat(48)]
  const server=createReviewServer(()=>null,{clientTokens:tokens,health:async()=>{throw Error()},
    generate:(_,signal)=>new Promise(resolve=>{
      count++
      signal.addEventListener("abort",()=>{aborted=true;resolve(null)})
    })}).listen(0,"127.0.0.1")
  await once(server,"listening")
  t.after(()=>server.close())
  const url="http://127.0.0.1:"+server.address().port
  const headers=i=>({"Content-Type":"application/json",Authorization:"Bearer "+tokens[i]})
  const send=(path,i)=>fetch(url+generationRoute+path,{method:"POST",headers:headers(i),body:JSON.stringify({mode:"surprise",difficulty:"mixed"})})
  const id=(await (await send("",0)).json()).id
  assert.equal((await (await send("",0)).json()).id,id)
  assert.equal(count,1)
  assert.equal((await send("/"+id+"/cancel",1)).status,404)
  const otherSession = { ...headers(0), "X-Paradox-Session": randomUUID() }
  assert.equal((await fetch(url+generationRoute+"/"+id,{headers:otherSession})).status,404)
  assert.equal((await fetch(url+generationRoute+"/"+id+"/cancel",{method:"POST",headers:otherSession})).status,404)
  assert.equal(aborted,false)
  assert.equal((await send("/"+id+"/cancel",0)).status,200)
  assert.equal(aborted,true)
  const response=await fetch(url+"/v2/argument-review/status",{headers:headers(0)})
  assert.equal((await response.json()).model,"offline")
})

test("conservative classification, recurring conflicts and independent observations",()=>{
  assert.equal(classifyPositions("Сказать правду.","Пощадить чувства друга.").A,"honesty")
  assert.equal(classifyPositions("Не сказать правду.","Пощадить чувства друга."),null)
  assert.equal(classifyPositions("Выбрать другой путь.","Остаться дома."),null)
  assert.ok(duplicateContent({title:"Работа",question:"Стоит ли раскрыть подлог ценой карьеры?"},[{title:"Труд",question:"Как фальсификация повлияет на репутацию?"}]))
  assert.ok(matchesTopic({title:"Выбор",question:"Что выбрать?",situation:"Человек теряет воспоминания."},{customTopic:"Память"}))
  const row={category:"IDENTITY",dilemmaId:"01",initialPosition:"A",finalPosition:"A",completedAt:new Date().toISOString()}
  assert.equal(personalizationSummary([row,row,row]).strategy,undefined)
})

test("connection compatibility, invalid credentials and recovery",async t=>{
  const original=globalThis.fetch
  const previous=Object.getOwnPropertyDescriptor(globalThis,"localStorage")
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:()=>"px1-test."+"b".repeat(48)}})
  t.after(()=>{globalThis.fetch=original;if(previous)Object.defineProperty(globalThis,"localStorage",previous);else delete globalThis.localStorage})
  globalThis.fetch=async()=>({status:401})
  assert.equal(await checkConnection(),"Требуется повторное подключение")
  globalThis.fetch=async()=>({status:200,json:()=>({service:"paradox-v2"})})
  assert.equal(await checkConnection(),"Сервер необходимо обновить")
  globalThis.fetch=async()=>({status:200,json:()=>({service:"paradox-v2",version:3,discussion:true,generation:true,cancellation:true,model:"ready"})})
  assert.equal(await checkConnection(),"ИИ готов к работе")
})

test("idle refill uses no personal input, stops at capacity and yields to a real queue submission",async t=>{
  const queue = modelQueue()
  const server = new EventEmitter()
  t.after(()=>server.emit("close"))
  const started = once(server,"started")
  const pool = {list:()=>[],add:()=>assert.fail("interrupted output")}
  let aborted = false
  replenish(server,queue,pool,(input,signal)=>new Promise(resolve=>{
    assert.deepEqual(Object.keys(input).sort(),["difficulty","mode","recentTopics"])
    assert.equal(input.mode,"surprise")
    signal.addEventListener("abort",()=>{aborted=true;resolve(null)})
    server.emit("started")
  }),5)
  const guard = setTimeout(()=>server.emit("started"),1000)
  await started
  clearTimeout(guard)
  pool.list = ()=>Array(5).fill({})
  queue.submit({owner:"test",priority:1,run:async()=>{},fail:()=>assert.fail()})
  await new Promise(resolve=>setTimeout(resolve,25))
  assert.equal(aborted,true)
  assert.equal(queue.idle,true)
})
