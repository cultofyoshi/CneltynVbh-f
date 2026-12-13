import test from "node:test"
import assert from "node:assert/strict"
import {connectServer,parsePairing,forgetPairing,pairedServer} from "../src/connection.ts"
import {requestArgumentReview} from "../src/argumentReview.ts"
const token = "b".repeat(48)
const code = "px1-test-host." + token
const base = "https://test-host.trycloudflare.com/v2/argument-review"
test("pairing accepts a single Cloudflare slug and fixed length key only",()=>{
  assert.equal(parsePairing(" " + code + " ").endpoint,base)
  for(const item of ["test.com","evil/","a?","user@host","-invalid","а","x".repeat(64)]) {
    assert.equal(parsePairing("px1-"+item+"."+token),null)
  }
  assert.equal(parsePairing(code.slice(1)),null)
  assert.equal(parsePairing(code+"0"),null)
})
test("verify code first, keep existing pair on failure, authorize both post and poll",async t=>{
  const memory=new Map()
  const original=globalThis.fetch
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,"localStorage")
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k),removeItem:k=>memory.delete(k)
  }})
  t.after(()=>{
    globalThis.fetch=original
    if(descriptor)Object.defineProperty(globalThis,"localStorage",descriptor)
    else delete globalThis.localStorage
  })
  const paths=[]
  globalThis.fetch=async (url,options)=>{
    paths.push(url)
    assert.equal(options.headers.Authorization,"Bearer "+token)
    assert.ok(!url.includes(token))
    if(url.endsWith("/status"))return {status:200,json:()=>({service:"paradox-v2"})}
    if(options.method==="POST")return {status:202,json:()=>({id:"a".repeat(36)})}
    return {status:200,json:()=>({text:"Пример"})}
  }
  assert.equal(await connectServer(code,()=>false),"")
  assert.equal(pairedServer().endpoint,base)
  const input={question:"Вопрос",messages:[{role:"user",text:"Мой аргумент"}]}
  assert.equal((await requestArgumentReview(input)).kind,"success")
  assert.deepEqual(paths,[base+"/status",base,base+"/"+"a".repeat(36)])
  globalThis.fetch=async()=>({status:401})
  assert.ok(await connectServer(code.replace("host","other"),()=>false))
  assert.equal(pairedServer().endpoint,base)
  assert.equal((await requestArgumentReview(input)).kind,"access")
  assert.ok(forgetPairing())
  assert.equal(pairedServer(),null)
})
