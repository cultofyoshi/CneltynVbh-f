import {digest} from "../intelligence/conversation.ts"
import { decision, normal, sentence, validChapter, validEnding, validResult, validTurn,
  type Chapter,type Context,type Decision,type Ending,type Turn } from "./protocol.ts"

type Draft = { pick?:Decision["kind"]; own:string; motive:string }
type Status = "created"|"choosing"|"pending"|"paused"|"complete"|"error"
export type Story = {
  version:1; id:string; root:string; fork:number; created:string; updated:string
  topic:string; category:string; length:3|5; status:Status; chapters:Chapter[]
  decisions:Decision[]; draft:Draft; final?:Ending; note:string
  turns:Turn[]; question:string; provider:string
}
const stamp=()=>new Date().toISOString()
const blank=():Draft=>({own:"",motive:""})
export function createStory(topic:string, category:string, length:3|5,provider:string):Story {
  const id=Date.now().toString(36)+"-"+Math.random().toString(36).slice(2)
  const created=stamp()
  return {version:1,id,root:id,fork:-1,created,updated:created,topic,category,length,
    status:"created",chapters:[],decisions:[],draft:blank(),note:"",turns:[],question:"",provider}
}
export function forkStory(s:Story,index:number):Story {
  if(!s.final || s.root!==s.id || !Number.isInteger(index) || index<0 || index>=s.length) throw Error("fork")
  return {...createStory(s.topic,s.category,s.length,s.provider),root:s.id,fork:index,
    chapters:s.chapters.slice(0,index+1),decisions:s.decisions.slice(0,index),status:"choosing"}
}
export function context(s:Story,question?:string):Context {
  const events=s.decisions.map((d,i)=>{
    const {change,question,fact,cast,obligations,conflict}=s.chapters[i]
    return {...d,change,question,fact,cast,obligations,conflict}
  })
  const c:Context={topic:s.topic,length:s.length,events,scene:s.chapters[events.length-1]?.narrative || ""}
  if(question && s.final) c.discussion={final:s.final,turns:s.turns.slice(-4),...(s.turns.length>4?{memory:digest(s.turns)}:{}),question}
  return c
}
export function commitChoice(s:Story,original?:Story):Story {
  const i=s.decisions.length, ch=s.chapters[i], {pick,own,motive}=s.draft
  if(!pick || !ch || s.final || s.status==="pending") return s
  const d:Decision={kind:pick,action:pick==="own"?own:ch[pick],motive}
  if(!decision(d) || (s.fork===i && (!original || normal(d.action)===normal(original.decisions[i].action)))) return s
  return {...s,decisions:[...s.decisions,d],draft:blank(),status:"pending",note:""}
}
export function receive(s:Story,value:unknown):Story {
  if(s.status!=="pending" || s.final || s.chapters.length!==s.decisions.length ||
    !validResult(context(s),value) || "reply" in value) return s
  if("clarification" in value){
    const d=s.decisions[s.decisions.length-1]
    return {...s,status:"choosing",note:value.clarification,decisions:s.decisions.slice(0,-1),
      draft:{pick:"own",own:d.action,motive:d.motive}}
  }
  if("ending" in value) return {...s,status:"complete",final:value}
  return {...s,status:"choosing",chapters:[...s.chapters,value]}
}
export function validStory(s:any):s is Story {
  return s?.version===1 && [s.root,s.id].every(x=>typeof x==="string" && /^[a-z0-9-]{3,60}$/.test(x)) &&
    [s.created,s.updated].every(x=>typeof x==="string" && Number.isFinite(Date.parse(x))) &&
    sentence(s.topic,300) && sentence(s.category,300) && sentence(s.provider,200) &&
    [3,5].includes(s.length) && ["created","choosing","pending","paused","complete","error"].includes(s.status) &&
    Array.isArray(s.chapters) && s.chapters.length<=s.length && s.chapters.every(validChapter) &&
    Array.isArray(s.decisions) && [0,1].includes(s.chapters.length-s.decisions.length) &&
    (s.id===s.root?s.fork===-1:Number.isInteger(s.fork)&&s.fork>=0&&s.fork<=s.decisions.length&&s.fork<s.length) &&
    s.decisions.every((d,i)=>decision(d) && (d.kind==="own" || s.chapters[i][d.kind]===d.action)) &&
    // An unfinished paste may exceed the sending limit. Keep it editable on restart.
    sentence(s.draft?.own,32000,true) && sentence(s.draft.motive,32000,true) &&
    [undefined,"a","b","own"].includes(s.draft.pick) && sentence(s.note,320,true) &&
    sentence(s.question,32000,true) && Array.isArray(s.turns) && s.turns.every(validTurn) &&
    (s.status==="complete"?s.decisions.length===s.length && validEnding(s.final):!s.final)
}
export function observations(rows:Story[]){
  return rows.flatMap(s=>s.decisions.slice(Math.max(0,s.fork)).map(d=>({
    type:"story" as const, experimental:true, alternative:s.id!==s.root, attempt:s.id, ...d
  })))
}
export function summary(rows:Story[]){
  const items=observations(rows)
  const themes=rows.filter(s=>s.category!=="Удиви меня").map(s=>s.category==="Своя тема"?s.topic:s.category)
  const counts=new Map<string,number>()
  for(const name of themes) counts.set(name,(counts.get(name)||0)+1)
  return {complete:rows.filter(s=>s.final).length,choices:items.length,own:items.filter(d=>d.kind==="own").length,
    forks:rows.filter(s=>s.root!==s.id).length,
    themes:Array.from(counts).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,n])=>k+" ("+n+")").join(", ")}
}
