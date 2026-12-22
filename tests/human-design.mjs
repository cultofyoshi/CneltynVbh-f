import assert from "node:assert/strict"
import {readFile,mkdir,writeFile} from "node:fs/promises"
import {pathToFileURL} from "node:url"
import {resolve} from "node:path"
import {MEMORY_KEY} from "../src/personalityMemory.ts"
import {readingKey} from "../src/ui/theme.ts"

const {createSession}=await import(pathToFileURL(resolve(process.argv[3])))
const bundle=await readFile(process.argv[2],"utf8")
const dir="dist/human"
await mkdir(dir,{recursive:true})
for(const [width,height] of [[320,480],[360,800],[390,844],[412,915]]){
  const yesterday=new Date()
  yesterday.setDate(yesterday.getDate()-1)
  const entry={id:"sample",dilemmaId:"02",category:"IDENTITY",completedAt:yesterday.toISOString(),initialPosition:"A",
    reasoning:"Обещание важно, потому что другой человек строит на нём свои планы.\n\nЯ бы сначала поговорил с ним.",skippedOtherSide:true,finalPosition:"A"}
  const disk=new Map([[MEMORY_KEY,JSON.stringify({version:1,entries:[entry]})]])
  globalThis.__demo={get:k=>disk.get(k)??null,set:(k,v)=>disk.set(k,v),remove:k=>disk.delete(k)}
  let offline=false
  globalThis.__feedback=(url,options,ok,error)=>offline?error(Error("offline")):ok({id:{text:"А если друг больше не рассчитывает на твою помощь, что удерживает тебя от отказа?"}},200)
  const start=()=>createSession('Math.random=()=>0;globalThis.__reading={scale:1,dark:false};globalThis.__paradoxReviewUrl="https://example.test/v2/argument-review";Object.assign(_creatorStorage,globalThis.__demo);Object.assign(_creatorFetch,{fetch:globalThis.__feedback,toJson:x=>x});\n'+bundle,
    {width,height,scale:1,safeArea:width===390?[59,0,34,0]:[24,0,48,0],raster:true,localAssets:true})
  let s=await start()
  const shot=async n=>{await s.wait(100);await writeFile(dir+"/"+width+"-"+n+".png",await s.png())}
  const node=id=>{const el=s.find(id);assert.ok(el,id+" missing on "+s.screenName());return el}
  async function tap(id,expect){
    const v=node("page-scroll").rect,b=node(id).rect,y=b.y+b.height/2
    if(!["back-home","passage-back","open-mirror","journal-tab"].includes(id)&&(y<v.y||y>=v.y+v.height))await s.scroll(y-v.y-v.height/2)
    await s.tap(id)
    if(expect)assert.equal(s.screenName(),expect,id+" on "+width+" → "+s.screenName())
  }
  try{
    await shot("home")
    const first=node("featured-title").text
    await tap("featured-start","dilemma")
    assert.equal(first,node("dilemma-title").text)
    await shot("question")
    await tap("passage-back","home")
    await tap("open-offline","offline")
    await shot("catalog")
    await tap("open-categories","categories")
    await shot("categories")
    await tap("back-home","home")
    await tap("home-stories","story-home")
    await shot("stories")
    await tap("back-home","home")
    await tap("journal-tab","journal")
    await shot("journal")
    await tap("filter-2")
    await shot("empty")
    assert.ok(!s.find("journal-question-sample"))
    await tap("filter-1")
    await s.type("journal-search","обещан")
    await tap("journal-question-sample","history-record")
    assert.equal(node("record-reasoning").text,entry.reasoning)
    await tap("back-home","home")
    await tap("open-mirror","mirror")
    await shot("profile")
    await tap("journal-tab","journal")
    await tap("back-home","home")
    await tap("open-online","online")
    await shot("ai")
    await tap("online-dilemmas","online-questions")
    await tap("online-dilemma-02","dilemma")
    await tap("choose-A","counter-A")
    await tap("open-reasoning","reasoning")
    await s.type("reasoning-input","Друг рассчитывает на меня.\nЯ сдержу обещание.")
    await s.scroll(300)
    await shot("form")
    await tap("open-review","argument-review")
    await tap("send-review")
    await s.wait(70)
    node("dialogue-message-1")
    await s.scroll(-2000)
    await shot("chat")
    offline=true
    await s.type("dialogue-input","А если я сам сомневаюсь?")
    await tap("dialogue-send")
    await s.wait(70)
    node("review-error")
    await shot("error")
    await tap("back-home","draft-exit-confirmation")
    await tap("discard-and-go-home","home")
    await tap("settings","settings")
    await shot("settings")
    await tap("size-1","settings")
    await tap("back-home","home")
    assert.equal(node("featured-title").text,first)
    await shot("large")
    await tap("settings","settings")
    await tap("size-2","settings")
    await tap("night","settings")
    await tap("motion","settings")
    assert.deepEqual(JSON.parse(disk.get(readingKey)),{mode:"night",size:2,reduce:true})
    s.dispose()
    s=await start()
    await shot("huge")
    await tap("featured-start","dilemma")
    await shot("huge-question")
    await s.scroll(3000)
    await shot("huge-options")
    await tap("back-home","home")
    await tap("journal-tab","journal")
    await shot("huge-journal")
    await tap("back-home","home")
    await tap("settings","settings")
    await tap("size-0","settings")
    await tap("back-home","home")
    await shot("night")
    disk.set("paradox.cloud.authorized.v1","yes")
    await tap("settings","settings")
    await tap("settings-ai","provider")
    await tap("choose-cloud","cloud")
    await tap("cloud-revoke","disconnect")
    await tap("keep-access","cloud")
    assert.equal(disk.get("paradox.cloud.authorized.v1"),"yes")
    console.log(width,"OK")
  }finally{s.dispose()}
}
