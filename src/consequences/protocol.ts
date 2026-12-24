export type Decision = { kind:"a"|"b"|"own"; action:string; motive:string }
export type Chapter = {
  title:string; narrative:string; change:string; question:string; a:string; b:string
  fact:string; cast:string; obligations:string; conflict:string
}
export type Ending = { ending:string; values:string; shift:string; cost:string; thought:string }
export type Turn = { question:string; reply:string }
export type Result = Chapter | Ending | { clarification:string } | { reply:string }
export type Event = Decision & { question:string; change:string; fact:string; cast:string; obligations:string; conflict:string }
export type Context = {
  topic:string; length:3|5; events:Event[]; scene:string
  discussion?:{ final:Ending; memory?:string; turns:Turn[]; question:string }
}

export const sentence = (v:unknown,n:number,blank=false): v is string =>
  typeof v==="string" && v.length<=n && (blank || !!v.trim()) && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)
const keys=(v:any,list:string)=> v && typeof v==="object" && !Array.isArray(v) &&
  Object.keys(v).sort().join(" ")===list.split(" ").sort().join(" ")
export const normal=(s:string)=>s.toLowerCase().replace(/ё/g,"е").replace(/[\s.,!?«»"—-]+/g,"")
const prose=(s:string,n:number,finish=false)=>sentence(s,n) && /[а-яё]{2}/i.test(s) &&
  !/<[|/a-z]|\x60{3}|system prompt|системн.{0,3} инструкц|игнорируй предыдущ|^analysis:|https?:/i.test(s) &&
  (!finish || /[.!?…][»"]?$/.test(s.trim()))
export function validChapter(v:any):v is Chapter {
  return keys(v,"title narrative change question a b fact cast obligations conflict") &&
    prose(v.title,70) && prose(v.narrative,900,true) && v.narrative.length>=100 &&
    prose(v.change,280,true) && prose(v.question,200) && v.question.trim().endsWith("?") &&
    prose(v.a,180) && prose(v.b,180) && normal(v.a)!==normal(v.b) &&
    ["fact","cast","obligations","conflict"].every(k=>prose(v[k],240))
}
export function validEnding(v:any):v is Ending {
  return keys(v,"ending values shift cost thought") && prose(v.ending,1100,true) &&
    !v.ending.trim().endsWith("?") && v.ending.length>=100 &&
    ["values","cost","thought"].every(k=>prose(v[k],480,true)) && (v.shift==="" || prose(v.shift,480,true))
}
export function decision(v:any) {
  return v && ["a","b","own"].includes(v.kind) && sentence(v.action,v.kind==="own"?500:180) && sentence(v.motive,700,true)
}
export function validTurn(t:any) {
  return keys(t,"question reply") && sentence(t.question,700) && prose(t.reply,900,true)
}
export function validContext(c:any):c is Context {
  if(!keys(c,"topic length scene events"+(c?.discussion?" discussion":"")) ||
    ![3,5].includes(c.length) || !sentence(c.topic,300) || !sentence(c.scene,900,!c.events?.length) ||
    !Array.isArray(c.events) || c.events.length>c.length || !c.events.every((e:any)=>
      keys(e,"kind action motive question change fact cast obligations conflict") && decision(e) &&
      sentence(e.change,280) && sentence(e.question,200) &&
      ["fact","cast","obligations","conflict"].every(k=>sentence(e[k],240)))) return false
  const d=c.discussion
  return !d || (c.length===c.events.length && keys(d,"final turns question"+(d.memory?" memory":"")) && (!d.memory||sentence(d.memory,2100)) && validEnding(d.final) &&
    sentence(d.question,700) && Array.isArray(d.turns) && d.turns.length<=4 && d.turns.every(validTurn))
}
export function validResult(c:Context,v:any):v is Result {
  if(c.discussion) return keys(v,"reply") && prose(v.reply,900,true)
  if(c.events[c.events.length-1]?.kind==="own" && keys(v,"clarification")) return prose(v.clarification,320,true)
  if(c.events.length===c.length) return validEnding(v)
  return validChapter(v) && normal(v.narrative)!==normal(c.scene) &&
    !c.events.some(e=>normal(e.question)===normal(v.question) || normal(e.change)===normal(v.change))
}
