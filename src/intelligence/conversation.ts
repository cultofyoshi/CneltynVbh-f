import type { ReviewInput } from "../argumentReview.ts"
import {isTimestamp,isText,planWrites,type MemoryStorage} from "../versionedMemory.ts"
export type Exchange={question:string;reply:string}
export type Chat={id:string;requestId?:string;title:string;updated:string;draft:string;turns:Exchange[];summary:string;closed:boolean}
export const chatKey="paradox.talk.v1"
export const chatPrefix=chatKey+"."
export const correction=/не так понял|неверно понял|неправильно|я имел|я имела|уточн|передум|отказываюсь|изменил[аи]? мнение|на самом деле|не соглас/i
const shift=/сменим тему|другая тема|о другом|теперь (?:давай )?(?:о |про |поговорим)|новая тема|сменить тему|забудь (?:об |про )?/i
const back=/верн[еуё]|возвращаюсь|снова (?:о |про )|к исходн/i
const cut=(s:string,n:number)=>s.length>n?s.slice(0,n-1)+"…":s

// Attributed excerpts, never inferred convictions. Rebuild only when a turn leaves the recent window.
export function digest(turns:Exchange[]){
  const older=turns.slice(0,-4)
  if(!older.length)return ""
  const latest=older.map(t=>correction.test(t.question)).lastIndexOf(true)
  const indices=[...new Set([0,latest,...older.map((_,i)=>i).slice(-4)])].filter(i=>i>=0).sort((a,b)=>a-b)
  return indices.map(i=>{
    const t=older[i],q=t.question
    const kind=i<latest?"до уточнения":correction.test(q)?"уточнение":/если|допустим|представ|защит/i.test(q)?"допущение":q.includes("?")?"вопрос":"реплика"
    return "Ты ("+kind+"): "+cut(q,175)+"\nИИ (пример или версия): "+cut(t.reply,90)
  }).join("\n")
}
export function talkInput(chat:Chat,personal=""):ReviewInput{
  const questions=[...chat.turns.map(t=>t.question),chat.draft]
  let start=0
  questions.forEach((q,i)=>{if(shift.test(q)) start=i;else if(back.test(q)) start=0})
  const active=chat.turns.slice(start)
  const recent=active.slice(-4).map(t=>[cut(t.question,450),cut(t.reply,420)])
  const memory=JSON.stringify({earlier:start?digest(active):chat.summary,recent,approved:personal})
  return {mode:"talk",question:cut(questions[start],700),memory:memory.length<7000?memory:JSON.stringify({earlier:digest(active),recent:recent.slice(-1)}),
    messages:[{role:"user",text:chat.draft}]}
}
export function validChat(c:any):c is Chat{
  return !!c && (c.requestId===undefined||typeof c.requestId==="string"&&/^[a-f0-9-]{36}$/.test(c.requestId)) && typeof c.id==="string"&&/^[a-z0-9-]{1,90}$/.test(c.id)&&isTimestamp(c.updated)&&isText(c.title)&&c.title.length<=100&&
    typeof c.closed==="boolean"&&typeof c.draft==="string"&&c.draft.length<=32000&&typeof c.summary==="string"&&
    Array.isArray(c.turns)&&c.turns.length<=150&&c.turns.every((t:any)=>isText(t?.question)&&isText(t.reply)&&t.question.length<=3000&&t.reply.length<=2600)&&c.summary===digest(c.turns)
}
export function talks(storage:MemoryStorage){
  const pending=new Map<string,Chat>()
  let error=false
  const previews=new Map<string,Pick<Chat,'id'|'closed'|'updated'>>()
  function ids():string[]{
    const list=JSON.parse(storage.getItem(chatKey)||"[]")
    if(!Array.isArray(list)||new Set(list).size!==list.length||!list.every(id=>typeof id==="string"&&/^[a-z0-9-]{1,90}$/.test(id)))throw Error("index")
    return list
  }
  function get(id:string):Chat|undefined{
    if(pending.has(id))return pending.get(id)
    try{
      const data=JSON.parse(storage.getItem(chatPrefix+id)||"null")
      if(validChat(data)&&data.id===id)return data
    }catch{}
    error=true
  }
  function save(c:Chat){
    pending.set(c.id,c)
    try{
      if(!validChat(c))return false
      const list=ids()
      const changes=new Map([[chatPrefix+c.id,JSON.stringify(c)]])
      if(!list.includes(c.id))changes.set(chatKey,JSON.stringify([c.id,...list]))
      planWrites(storage,changes)()
      previews.set(c.id,{id:c.id,closed:c.closed,updated:c.updated})
      pending.delete(c.id)
      return true
    }catch{return false}
  }
  return {get,save,dirty:(id:string)=>pending.has(id),error:()=>error,
    discard(id:string){
      pending.delete(id)
      previews.delete(id)
    },
    all(){
      let list:string[]=[]
      try{list=ids()}catch{error=true}
      return [...new Set([...pending.keys(),...list])].map(get).filter(Boolean).sort((a,b)=>b.updated.localeCompare(a.updated))
    },
    resume(hidden:string[]=[]){
      try{
        let last:Pick<Chat,"id"|"closed"|"updated">
        for(const id of new Set([...pending.keys(),...ids()])){
          const c=pending.get(id)||previews.get(id)||get(id)
          if(!c)continue
          if(!pending.has(id))previews.set(id,{id,closed:c.closed,updated:c.updated})
          if(!c.closed&&!hidden.includes(id)&&(!last||last.updated<c.updated))last=c
        }
        return last?get(last.id):undefined
      }catch{error=true}
    },
    remove(id:string){
      try{
        const list=ids()
        if(!list.includes(id)&&!pending.has(id))return false
        planWrites(storage,new Map<string,string|null>([
          [chatKey,JSON.stringify(list.filter(x=>x!==id))],[chatPrefix+id,null]
        ]))()
        previews.delete(id)
        pending.delete(id)
        return true
      }catch{return false}
    }
  }
}
