import assert from "node:assert/strict"
import {readFile} from "node:fs/promises"
import {pathToFileURL} from "node:url"
import {resolve} from "node:path"
import {profileKey,defaults} from "../src/intelligence/profile.ts"
import {snapshot} from "../src/intelligence/backup.ts"
const {createSession}=await import(pathToFileURL(resolve(process.argv[3])))
const bundle=await readFile(process.argv[2],"utf8")
for(const [width,height] of [[320,480],[360,800],[390,844],[412,915]]){
  const disk=new Map([[profileKey,JSON.stringify({...defaults,share:true,notes:["Личная заметка"]})]])
  const writes=[],requests=[]
  const storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>{writes.push([k,v]);disk.set(k,v)},removeItem:k=>disk.delete(k)}
  globalThis.__store={get:storage.getItem,set:storage.setItem,remove:storage.removeItem}
  globalThis.__feedback=(url,options,ok)=>{
    requests.push(JSON.stringify(options))
    ok({id:{text:"Проверочная реплика"}},200)
  }
  const start=()=>createSession('globalThis.__reading={scale:1,dark:false};globalThis.__paradoxReviewUrl="https://example.test/v2/argument-review";Object.assign(_creatorStorage,globalThis.__store);Object.assign(_creatorFetch,{fetch:globalThis.__feedback,toJson:x=>x});\n'+bundle,
    {width,height,scale:1,safeArea:[24,0,48,0],raster:true,localAssets:true})
  let s=await start()
  async function tap(id,expect){
    const node=s.find(id)
    assert.ok(node,id+" on "+s.screenName())
    const v=s.find("page-scroll").rect,b=node.rect,y=b.y+b.height/2
    if(!["back-home","passage-back","journal-tab"].includes(id)&&(y<v.y||y>=v.y+v.height))await s.scroll(y-v.y-v.height/2)
    await s.tap(id)
    if(expect)assert.equal(s.screenName(),expect,id)
  }
  try{
    await tap("settings","settings")
    await tap("my-data","my-data")
    await tap("hide-home","my-data")
    await tap("back-home","home")
    assert.equal(disk.get("paradox.hideHome.v1"),"1")
    const before=JSON.stringify(snapshot(storage))
    writes.length=0
    await tap("open-online","online")
    await s.type("thought","Приватная проверка")
    await tap("talk-private","talk-preview")
    assert.equal(requests.length,0)
    await tap("talk-confirm","talk")
    await s.wait(250)
    assert.ok(s.find("talk-reply-0"))
    for(const id of ["talk-note","talk-share","talk-create","talk-rename","talk-delete"])assert.ok(!s.find(id))
    await s.type("talk-input","Личное уточнение")
    await tap("talk-send")
    await s.wait(180)
    assert.ok(s.find("talk-reply-1"))
    await tap("talk-end","online")
    assert.ok(!s.find("talk-resume"))
    assert.equal(requests.length,2)
    assert.ok(!requests.some(r=>r.includes("Личная заметка")))
    assert.equal(JSON.stringify(snapshot(storage)),before)
    assert.ok(!writes.some(([k,v])=>k.startsWith("paradox.talk")||/Приватная проверка|Личное уточнение|Проверочная реплика/.test(v)))
    s.dispose();s=await start()
    assert.ok(!s.find("home-talk"))
    await tap("open-online","online")
    await s.type("thought","Обычный разговор")
    await tap("talk-start","talk-preview")
    await tap("talk-confirm","talk")
    await s.wait(250)
    assert.ok(s.find("talk-reply-0"))
    assert.ok(!requests.at(-1).includes("Приватная проверка"))
    await tap("back-home","home")
    assert.ok(!s.find("home-talk"))
    assert.equal(snapshot(storage).groups[4].length,1)
    console.log("Privacy OK",width,height)
  }finally{s.dispose()}
}
