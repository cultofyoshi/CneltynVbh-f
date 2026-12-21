import assert from "node:assert/strict"
import {readFile} from "node:fs/promises"
import {resolve} from "node:path"
import {pathToFileURL} from "node:url"
const bundle=await readFile(process.argv[2],"utf8")
const {createSession}=await import(pathToFileURL(resolve(process.argv[3])))
const chapter={title:"Дорога домой",change:"Ты открыл письмо.",narrative:"Перед тобой письмо от друга, с которым вы не виделись много лет. ".repeat(10).trim(),
  question:"Прочтёшь?",a:"Прочитать письмо и рассказать о нём другу.",b:"Сохранить молчание.",fact:"Ты получил письмо.",cast:"Друг ждёт.",obligations:"Нет.",conflict:"Тайна."}
const ending={ending:chapter.narrative,values:"Ты открыл письмо.",cost:"Ты узнал правду.",shift:"",thought:"Кому важно знать?"}
for(const [width,height] of [[320,480],[360,800],[390,844],[412,915]]){
  const disk=new Map(), requests=[]
  let hold=false,late,error=false
  globalThis.__storyDisk={get:k=>disk.get(k)??null,set:(k,v)=>disk.set(k,v),remove:k=>disk.delete(k)}
  globalThis.__sendStory=(url,opts,ok,reject)=>{
    const c=JSON.parse(opts.body)
    requests.push(c)
    const n=c.events.length
    const output=c.discussion?{reply:"Ты изменил решение после письма."}:n===c.length?ending:{...chapter,
      change:"Ты открыл письмо "+n+".",question:"Что дальше "+n+"?",narrative:"День "+n+". "+chapter.narrative}
    if(error)return reject(Error("offline"))
    const send=()=>ok({id:output},200)
    if(hold)late=send
    else send()
  }
  const start=()=>createSession('globalThis.__paradoxReviewUrl="http://127.0.0.1:8766/v2/argument-review";Object.assign(_creatorStorage,globalThis.__storyDisk);Object.assign(_creatorFetch,{fetch:globalThis.__sendStory,toJson:x=>x});'+bundle,
    {width,height,safeArea:[24,0,34,0]})
  let s=await start()
  async function tap(name,screen){
    const node=s.find(name)
    assert.ok(node,name+" at "+s.screenName())
    const view=s.find("page-scroll").rect, y=node.rect.y+node.rect.height/2
    if(!["passage-back","back-home"].includes(name)&&(y<view.y||y>view.y+view.height))await s.scroll(y-view.y-view.height/2)
    await s.tap(name)
    await s.wait(40)
    if(screen)assert.equal(s.screenName(),screen,name+" at "+s.screenName())
  }
  async function enter(){await tap("open-online","online");await tap("online-stories","story-home")}
  try{
    await enter()
    await tap("story-new","story-setup")
    hold=true
    await tap("story-surprise","story-wait")
    await tap("story-cancel","story-setup")
    late();hold=false
    await s.wait(40)
    await tap("passage-back","story-home")
    await tap("story-resume","story-wait")
    await tap("story-retry","story-chapter")
    await tap("story-a","story-choice")
    await tap("story-change","story-chapter")
    await tap("story-edit","story-choice")
    await s.type("story-reason","Потому что я обещал.")
    error=true
    await tap("story-confirm","story-wait")
    error=false
    await tap("story-retry","story-chapter")
    assert.deepEqual(requests.at(-2),requests.at(-1))
    await tap("story-own","story-choice")
    await s.type("story-input","Попрошу друга подождать.")
    await tap("back-home","home")
    s.dispose();s=await start()
    await enter()
    await tap("story-resume","story-chapter")
    await tap("story-edit","story-choice")
    await tap("story-confirm","story-chapter")
    assert.equal(requests.at(-1).events[1].action,"Попрошу друга подождать.")
    await tap("story-b","story-choice")
    await tap("story-confirm","story-final")
    await tap("story-analysis","story-analysis")
    await tap("story-discuss","story-chat")
    await s.type("story-chat-input","Почему?")
    await tap("story-chat-send","story-chat")
    assert.ok(s.find("Ты изменил решение"))
    await tap("passage-back","story-analysis")
    await tap("story-fork","story-chronicle")
    await tap("story-step-2","story-chapter")
    await tap("story-a","story-choice")
    await tap("story-confirm","story-final")
    await tap("story-analysis","story-analysis")
    await tap("story-compare","story-compare")
    await tap("back-home","home")
    const total=requests.length
    error=true
    s.dispose();s=await start()
    await enter()
    await tap("story-library","story-library")
    const row=JSON.parse(disk.get("paradox.stories.v1")).items[0]
    await tap("story-item-"+row.id,"story-detail")
    await tap("story-read","story-final")
    await tap("story-analysis","story-analysis")
    assert.equal(requests.length,total)
    await tap("passage-back","story-final")
    await tap("passage-back","story-detail")
    await tap("story-delete","story-delete")
    await tap("story-confirm-delete","story-library")
    assert.equal(JSON.parse(disk.get("paradox.stories.v1")).items.length,0)
    console.log(width,height,"story flow OK")
  }finally{s.dispose()}
}
