import {dilemmas} from '../src/dilemmas.ts'
import assert from "node:assert/strict"
import {readFile,mkdir,writeFile} from "node:fs/promises"
import {pathToFileURL} from "node:url"
import {resolve} from "node:path"
import {MEMORY_KEY} from "../src/personalityMemory.ts"
import {readingKey} from "../src/ui/theme.ts"

const {createSession}=await import(pathToFileURL(resolve(process.argv[3])))
const bundle=await readFile(process.argv[2],"utf8")
const dir=process.env.PARADOX_REFRESH_GALLERY==="1"?"docs/screenshots/understanding":"dist/understanding"
await mkdir(dir,{recursive:true})
for(const [width,height] of [[320,480],[360,800],[390,844],[412,915]]){
 for(const size of [1,2]){
  const yesterday=new Date()
  yesterday.setDate(yesterday.getDate()-1)
  const entry={id:"sample",dilemmaId:"02",category:"IDENTITY",completedAt:yesterday.toISOString(),initialPosition:"A",
    reasoning:"Обещание важно, потому что другой человек строит на нём свои планы.\n\nЯ бы сначала поговорил с ним.",skippedOtherSide:true,finalPosition:"A"}
  const disk=new Map([[MEMORY_KEY,JSON.stringify({version:1,entries:[entry,{...entry,id:'second',completedAt:new Date().toISOString(),reasoning:'Я сначала выясню, есть ли у друга другой вариант.'},...['06','11','17','28','33'].map((id,i)=>{const d=dilemmas.find(x=>x.id===id);return {...entry,id:'other'+i,dilemmaId:id,category:d.category,finalPosition:d.philosophy.A==='commitments'?'A':'B'}})]})]])
  globalThis.__demo={get:k=>disk.get(k)??null,set:(k,v)=>disk.set(k,v),remove:k=>disk.delete(k)}
  disk.set(readingKey,JSON.stringify({mode:size===1?"day":"night",size,reduce:false}))
  let offline=false,calls=0
  globalThis.__feedback=(url,options,ok,error)=>(calls++,offline)?error(Error("offline")):ok({id:{text:"А если друг больше не рассчитывает на твою помощь, что удерживает тебя от отказа?"}},200)
  const start=()=>createSession('Math.random=()=>0;globalThis.__reading={scale:1,dark:false};globalThis.__paradoxReviewUrl="https://example.test/v2/argument-review";Object.assign(_creatorStorage,globalThis.__demo);Object.assign(_creatorFetch,{fetch:globalThis.__feedback,toJson:x=>x});\n'+bundle,
    {width,height,scale:1,safeArea:width===390?[59,0,34,0]:[24,0,48,0],raster:true,localAssets:true})
  let s=await start()
  const shot=async n=>{await s.wait(100);await writeFile(dir+"/"+width+"-"+size+"-"+n+".png",await s.png())}
  const node=id=>{const el=s.find(id);assert.ok(el,id+" missing on "+s.screenName());return el}
  async function tap(id,expect){
    const v=node("page-scroll").rect,b=node(id).rect,y=b.y+b.height/2
    if(!["back-home","passage-back","open-mirror","journal-tab"].includes(id)&&(y<v.y||y>=v.y+v.height))await s.scroll(y-v.y-v.height/2)
    await s.tap(id)
    if(expect)assert.equal(s.screenName(),expect,id+" on "+width+" → "+s.screenName())
  }
  try{
    await shot("home")
    await tap("open-mirror","mirror")
    await shot("profile")
    await tap("evidence-0","evidence")
    await shot("evidence")
    await tap("exclude-0")
    await tap("back-home","home")
    await tap("settings","settings")
    await tap("my-data","my-data")
    await shot("privacy")
    await tap("restore-0")
    await tap("data-enabled")
    await tap("data-enabled")
    await tap("back-home","home")
    assert.equal(calls,0)
    await tap("journal-tab","journal")
    await tap("journal-changes","answer-changes")
    await tap("changes-dilemma-02","question-timeline")
    await tap("compare-select","choose-pair")
    await tap("pair-0")
    await tap("pair-1","comparison")
    await shot("compare")
    assert.equal(calls,0)
    await tap("compare-ai")
    await s.wait(150)
    assert.equal(calls,1)
    await tap("passage-back","choose-pair")
    await tap("pair-1","comparison")
    assert.ok(!s.find("compare-ai"))
    await tap("back-home","home")
    await tap("open-online","online")
    await s.type("thought","Могу ли я отказаться от давнего обещания другу?")
    await tap("talk-start","talk-preview")
    assert.equal(calls,1)
    await tap("talk-confirm","talk")
    await s.wait(260)
    node("talk-reply-0")
    await s.scroll(-1500)
    await shot("talk")
    offline=true
    await s.type("talk-input","А если планы изменились?")
    await tap("talk-send")
    await s.wait(100)
    assert.equal(calls,3)
    await tap("back-home","home")
    s.dispose();s=await start()
    await tap("journal-tab","journal")
    await tap("journal-talks","talks")
    await shot("talks")
    await tap("talk-0","talk")
    node("talk-reply-0")
    assert.equal(JSON.parse(disk.get("paradox.talk.v1."+JSON.parse(disk.get("paradox.talk.v1"))[0])).draft,"А если планы изменились?")
    await tap("talk-rename","rename")
    await s.type("rename-text","Смысл обещания")
    await tap("rename-ok","talk")
    await tap("talk-delete","delete-talk")
    await tap("talk-delete-yes","talks")
    assert.equal(JSON.parse(disk.get("paradox.talk.v1")).length,0)
    console.log("OK",width,size)
  }finally{s.dispose()}
 }
}
