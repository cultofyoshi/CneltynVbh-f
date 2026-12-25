import test from "node:test"
import assert from "node:assert/strict"
import {connectServer,forgetPairing,pairedServer,reviewFetch} from "../src/connection.ts"

const plain = "px1-demo." + "a".repeat(48)
const sealed = "px2-demo." + "A".repeat(102) + "=="
const key = "paradox.remote.v1"
const tick = () => new Promise(resolve => setImmediate(resolve))

function setup(t, seal) {
  const values = new Map([[key,plain]])
  const temp = (name, value) => {
    const prior = Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(() => prior ? Object.defineProperty(globalThis,name,prior) : delete globalThis[name])
  }
  temp("localStorage",{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)})
  temp("Service",Object.assign(name => ({
    call: async (method, value) => {
      if(name==="paradox.online") return JSON.stringify({status:200,data:'{"service":"paradox-v2"}'})
      assert.equal(method,"seal")
      assert.equal(value,plain)
      return await seal()
    },
    close(){}
  }),{isSupported:name=>["paradox.online","paradox.pairing"].includes(name)}))
  return values
}

test("Android pairing migrates only after successful native wrapping, supports new connections",async t=>{
  const values=setup(t,()=>sealed)
  assert.equal(pairedServer().endpoint,"https://demo.trycloudflare.com/v2/argument-review")
  await tick()
  assert.equal(values.get(key),sealed)
  assert.equal(pairedServer().token,sealed)
  assert.ok(forgetPairing())
  assert.equal(await connectServer(plain,()=>false),"")
  assert.equal(values.get(key),sealed)
})
test("Android migration failure preserves old pairing and cannot restore a forgotten code",async t=>{
  let released
  const values=setup(t,()=>new Promise(resolve=>{released=resolve}))
  pairedServer()
  forgetPairing()
  released(sealed)
  await tick()
  assert.equal(values.get(key),undefined)
  values.set(key,plain)
  pairedServer()
  released("invalid")
  await tick()
  assert.equal(values.get(key),plain)
})
test("wrapped credentials cannot fall back to fetch",async t=>{
  t.mock.method(globalThis,"fetch",()=>assert.fail("no external request expected"))
  await assert.rejects(reviewFetch("https://example.test","GET",{Authorization:"Bearer "+sealed}),/unavailable/)
  assert.equal(globalThis.fetch.mock.calls.length,0)
})
