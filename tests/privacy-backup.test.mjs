import test from "node:test"
import assert from "node:assert/strict"
import {snapshot,prepareImport} from "../src/intelligence/backup.ts"
import {talks,chatKey,chatPrefix,digest} from "../src/intelligence/conversation.ts"
import {createStory} from "../src/consequences/engine.ts"
import {storyKey,storyStore} from "../src/consequences/history.ts"
import {defaults,settings,profileKey} from "../src/intelligence/profile.ts"
import {MEMORY_KEY} from "../src/personalityMemory.ts"
import {CLASSIC_MEMORY_KEY} from "../src/classicMemory.ts"
import {classicExperiments} from "../src/classicExperiments.ts"

function disk(){
  const data=new Map()
  return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
}
const time="2026-01-01T00:00:00.000Z"
const turns=Array.from({length:6},(_,i)=>({question:"Почему "+i+"?",reply:"Ответ "+i+"."}))
const chat={id:"test-1",updated:time,title:"Проверка",draft:"Текст\nещё",turns,summary:digest(turns),closed:false}
const answer={id:"entry",experimentId:classicExperiments[0].id,completedAt:time,answer:"Мой текст\nс продолжением."}
const requestId="12345678-1234-1234-1234-123456789012"
function legacy(){
  const archive=snapshot(disk())
  archive.profile.share=true
  archive.groups[1]=[answer]
  archive.groups[4]=[{...chat,requestId}]
  archive.groups[3]=[createStory("Тема","Свобода",3,"https://synthetic.invalid")]
  return archive
}

test("1.6.3 merge excludes unknown metadata and preserves the device's stricter settings",()=>{
  const s=disk(),copy=legacy()
  s.setItem(profileKey,JSON.stringify({...defaults,enabled:false,home:false}))
  s.setItem("paradox.remote.v1","outside")
  s.setItem("paradox.ai.comparisons.v1","outside")
  copy.reading.extra="outside"
  copy.groups[1][0]={...answer,credential:"outside"}
  copy.groups[4][0].turns=turns.map(t=>({...t,metadata:"outside"}))
  copy.groups[3][0].draft.extra="outside"
  const plan=prepareImport(s,JSON.stringify(copy))
  assert.equal(plan.added,3)
  assert.equal(s.getItem(chatKey),null)
  plan.apply()
  assert.equal(settings(s).enabled,false)
  assert.equal(settings(s).home,false)
  assert.equal(settings(s).share,false)
  assert.deepEqual(talks(s).get(chat.id),chat)
  assert.equal(JSON.parse(s.getItem(CLASSIC_MEMORY_KEY)).entries[0].answer,answer.answer)
  const exported=JSON.stringify(snapshot(s))
  assert.doesNotMatch(exported,/outside|requestId|synthetic[.]invalid/)
  assert.equal(prepareImport(s,exported).duplicates,3)
  assert.equal(s.getItem("paradox.remote.v1"),"outside")
})

test("export strips unknown nested fields and provider metadata without changing live records",()=>{
  const s=disk()
  const story=legacy().groups[3][0]
  story.draft.extra="outside"
  s.setItem(storyKey,JSON.stringify({version:1,items:[story]}))
  s.setItem(chatKey,JSON.stringify([chat.id]))
  s.setItem(chatPrefix+chat.id,JSON.stringify({...chat,requestId,unused:"outside"}))
  const copy=JSON.stringify(snapshot(s))
  assert.doesNotMatch(copy,/outside|requestId|synthetic[.]invalid/)
  prepareImport(s,copy).apply()
  assert.equal(storyStore(s).get(story.id).provider,story.provider)
  assert.equal(talks(s).get(chat.id).requestId,requestId)
})

test("reject malformed, duplicate, orphaned, oversized and stale imports before mutation",()=>{
  const s=disk()
  for(const damage of [
    a=>a.groups[4].push(a.groups[4][0]),
    a=>a.groups[4][0].summary="Другая память",
    a=>a.groups[3][0].draft.own=42,
    a=>Object.assign(a.groups[3][0],{fork:0,root:"absent"}),
    a=>a.profile.reset="unknown",
    a=>a.groups[1][0]={...answer,answer:"Я".repeat(4194304)}
  ]){
    const copy=legacy()
    damage(copy)
    assert.throws(()=>prepareImport(s,JSON.stringify(copy)))
    assert.equal(s.data.size,0)
  }
  const plan=prepareImport(s,JSON.stringify(legacy()))
  s.setItem(MEMORY_KEY,"current")
  assert.throws(plan.apply,/changed/)
  assert.deepEqual([...s.data],[[MEMORY_KEY,"current"]])
})

test("quota failure rolls back every previously inserted group, chat and metadata",()=>{
  const s=disk()
  const previous=JSON.stringify({version:1,entries:[{...answer,id:"previous"}]})
  s.setItem(CLASSIC_MEMORY_KEY,previous)
  const before=[...s.data]
  const set=s.setItem
  s.setItem=(k,v)=>{if(k!==profileKey)set(k,v)}
  assert.throws(prepareImport(s,JSON.stringify(legacy())).apply)
  assert.deepEqual([...s.data],before)
})

test("failed index update never leaves orphan text and failed removal can be retried",()=>{
  const s=disk(),repo=talks(s),put=s.setItem,del=s.removeItem
  s.setItem=(k,v)=>{if(k!==chatKey)put(k,v)}
  assert.equal(repo.save(chat),false)
  assert.equal(s.data.size,0)
  assert.equal(repo.get(chat.id).draft,chat.draft)
  s.setItem=put
  assert.ok(repo.save(chat))
  s.removeItem=()=>{}
  assert.equal(repo.remove(chat.id),false)
  assert.deepEqual(talks(s).all(),[chat])
  s.removeItem=del
  assert.ok(repo.remove(chat.id))
  assert.equal(s.getItem(chatPrefix+chat.id),null)
  assert.deepEqual(snapshot(s).groups[4],[])
  assert.equal(repo.resume(),undefined)
})

test("deleting an alternative leaves its original and never revives a duplicate on restart",()=>{
  const s=disk(),root=legacy().groups[3][0],branch={...root,id:"abc",fork:0}
  s.setItem(storyKey,JSON.stringify({version:1,items:[root,branch,branch]}))
  const store=storyStore(s)
  assert.ok(store.remove(branch.id))
  assert.deepEqual(storyStore(s).all(),[root])
  assert.ok(store.remove(root.id))
  assert.deepEqual(storyStore(s).all(),[])
})

test("discard a failed edit restores the earlier saved draft and drops a never-saved conversation",()=>{
  const s=disk(),repo=talks(s)
  assert.ok(repo.save(chat))
  s.setItem=()=>{throw Error("quota")}
  assert.equal(repo.save({...chat,draft:"Отменённый черновик"}),false)
  assert.equal(repo.save({...chat,id:"never"}),false)
  repo.discard(chat.id)
  repo.discard("never")
  assert.equal(repo.dirty(chat.id),false)
  assert.deepEqual(repo.all(),[chat])
  assert.deepEqual(repo.resume(),chat)
})
