import test from 'node:test'
import assert from 'node:assert/strict'
import {activateCloud,cloudActive,cloudLabel,selectProvider,revokeCloud,cloudRequest} from '../src/cloud.ts'
import {reviewPairing} from '../src/connection.ts'
import {requestArgumentReview} from '../src/argumentReview.ts'
test('cloud credential isolation, no fallback on failure, explicit switching, restart and revoke',async t=>{
  const memory=new Map([['paradox.remote.v1','px1-own.'+'a'.repeat(48)]])
  const restore=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k),removeItem:k=>memory.delete(k)}})
  t.after(()=>{delete globalThis.Service;if(restore)Object.defineProperty(globalThis,'localStorage',restore);else delete globalThis.localStorage})
  let offline=false,limited=false
  const calls=[]
  globalThis.Service=()=>({close(){},async call(method,path,code,body,key){
    assert.equal(method,'cloud')
    calls.push(path)
    if(offline)throw Error('offline')
    if(path!='/v2/activate')assert.equal(code,'')
    return JSON.stringify({status:limited?429:200,data:JSON.stringify(limited?{daily:true,resetUTC:Date.now()/1000+120}:{text:'Каковы последствия?'})})
  }})
  assert.equal(cloudActive(),false)
  assert.ok(!selectProvider(true))
  assert.equal(await activateCloud('b'.repeat(32)),'')
  assert.ok((await import('../src/cloud.ts?restart')).cloudActive())
  assert.equal(reviewPairing().token,'')
  const input={question:'Обещание',messages:[{role:'user',text:'Обещание связывает.'}]}
  offline=true
  assert.equal((await requestArgumentReview(input)).kind,'network')
  offline=false
  assert.equal((await requestArgumentReview(input)).kind,'success')
  limited=true
  assert.equal((await requestArgumentReview(input)).kind,'daily')
  assert.equal(cloudLabel(),'Лимит исчерпан')
  limited=false
  assert.ok(selectProvider(false))
  assert.equal(reviewPairing().token,'a'.repeat(48))
  assert.ok(selectProvider(true))
  let cancel
  const p=cloudRequest('cloud://paradox/v2/dilemma-generation','{}',()=>false,c=>{cancel=c})
  cancel();cancel()
  await p
  assert.equal(calls.filter(p=>p.endsWith('/cancel')).length,1)
  await revokeCloud()
  assert.equal(cloudLabel(),'Нет подключения')
  assert.equal(reviewPairing().token,'')
  assert.ok(!JSON.stringify([...memory]).includes('b'.repeat(32)))
})
