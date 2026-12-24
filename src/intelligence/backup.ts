import {isObject,isTimestamp,planWrites,type MemoryStorage} from "../versionedMemory.ts"
import {MEMORY_KEY,parsePassage} from "../personalityMemory.ts"
import {CLASSIC_MEMORY_KEY,parseAnswer} from "../classicMemory.ts"
import {parseGeneratedDilemma} from "../generatedDilemmas.ts"
import {validStory} from "../consequences/engine.ts"
import {storyKey} from "../consequences/history.ts"
import {readingKey,readPreferences} from "../ui/theme.ts"
import {profileKey,validSettings,defaults} from "./profile.ts"
import {chatPrefix,chatKey,validChat} from "./conversation.ts"

const library="paradox.ai.dilemmas.v1"
const sources=[MEMORY_KEY,CLASSIC_MEMORY_KEY,library,storyKey,chatKey]
const maxBytes=8*1024*1024
// Parse the 1.6.3 wire format, then rebuild only fields used by PARADOX.
// Never copy unknown metadata, retry IDs or provider credentials to a file.
function record(group:number,r:any){
  switch(group){
    case 0:{
      const result=parsePassage(r)
      if(!result || (r.generatedDilemma!==undefined&&!result.generatedDilemma) ||
        (r.principleBoundary!==undefined&&!result.principleBoundary))return null
      return result
    }
    case 1:return parseAnswer(r)
    case 2:return parseGeneratedDilemma(r)
    case 3:{
      if(!validStory(r))return null
      const {version,id,root,fork,created,updated,topic,category,length,status,chapters,note,turns,question,provider}=r
      const {pick,own,motive}=r.draft
      const decisions=r.decisions.map(({kind,action,motive})=>({kind,action,motive}))
      // Chapters, endings and turns already require exact keys in validStory.
      return {version,id,root,fork,created,updated,topic,category,length,status,chapters,decisions,
        draft:{pick,own,motive},...(r.final?{final:r.final}:{}),note,turns,question,provider}
    }
    case 4:{
      if(!validChat(r))return null
      const {id,title,updated,draft,summary,closed}=r
      return {id,title,updated,draft,summary,closed,turns:r.turns.map(({question,reply})=>({question,reply}))}
    }
  }
}
export function bytes(s:string){
  let n=0
  for(const ch of s){const c=ch.codePointAt(0);n+=c<128?1:c<2048?2:c<65536?3:4}
  return n
}
function checked(v:any,local=false){
  if(v?.format!=="paradox-1"||!Array.isArray(v.groups)||v.groups.length!==sources.length||
    !isObject(v.profile)||!validSettings(v.profile)||(v.profile.reset!==""&&!isTimestamp(v.profile.reset))||
    !["system","day","night"].includes(v.reading?.mode)||![1,1.35,2].includes(v.reading.size)||typeof v.reading.reduce!=="boolean")throw Error("structure")
  const groups:any[][]=v.groups.map((rows:any[],i:number)=>{
    const seen=new Set()
    if(!Array.isArray(rows)||rows.length>20000)throw Error("size")
    return rows.map(r=>{
      if(!r||typeof r.id!=="string"||seen.has(r.id))throw Error("record")
      const entry=record(i,r)
      if(!entry)throw Error("record")
      seen.add(r.id)
      if(i===3&&!local&&"provider" in entry)entry.provider="подключённый сервис"
      return local?r:entry
    })
  })
  const {mode,size,reduce}=v.reading
  return {format:"paradox-1",groups,profile:v.profile as typeof defaults,reading:{mode,size,reduce}}
}
function readArchive(store:MemoryStorage,local:boolean){
  const groups=sources.map(k=>{
    const value=store.getItem(k)
    if(value===null)return []
    const box=JSON.parse(value)
    if(k===chatKey)return box.map((id:string)=>{
      if(typeof id!=="string"||!/^[a-z0-9-]{1,90}$/.test(id))throw Error("chat")
      const c=JSON.parse(store.getItem(chatPrefix+id))
      if(c?.id!==id)throw Error("chat")
      return c
    })
    if(box.version!==1)throw Error("version")
    return k===storyKey?box.items:box.entries
  })
  return checked({format:"paradox-1",groups,profile:JSON.parse(store.getItem(profileKey)??JSON.stringify(defaults)),reading:readPreferences(store)},local)
}
export function snapshot(store:MemoryStorage){return readArchive(store,false)}
export function prepareImport(store:MemoryStorage,text:string){
  if(text.length>maxBytes||bytes(text)>maxBytes)throw Error("size")
  const incoming=checked(JSON.parse(text)),local=readArchive(store,true)
  let added=0,duplicates=0
  const changes=new Map<string,string|null>()
  local.groups.forEach((rows,i)=>{
    const ids=new Set(rows.map(r=>r.id))
    for(const r of incoming.groups[i]){
      if(ids.has(r.id)){duplicates++;continue}
      if(i===4){
        if(store.getItem(chatPrefix+r.id)!==null)throw Error("unindexed chat")
        changes.set(chatPrefix+r.id,JSON.stringify(r))
      }
      added++
      rows.push(r)
    }
    if(rows.length>20000)throw Error("size")
    changes.set(sources[i],JSON.stringify(i===4?rows.map(r=>r.id):i===3?{version:1,items:rows}:{version:1,entries:rows}))
  })
  const roots=new Set(local.groups[3].filter(s=>s.id===s.root&&s.final).map(s=>s.id))
  for(const s of local.groups[3])if(s.root!==s.id&&!roots.has(s.root))throw Error("story")
  changes.set(readingKey,JSON.stringify(incoming.reading))
  const p=incoming.profile,l=local.profile
  const merged={...p,...l}
  for(const key of ["notes","excluded","yes","no"] as const)merged[key]=[...new Set([...l[key],...p[key]])]
  // Restoring data cannot silently enable sharing or personalization.
  merged.enabled=l.enabled&&p.enabled
  merged.home=l.home&&p.home
  merged.share=false
  merged.reset=l.reset>p.reset?l.reset:p.reset
  changes.set(profileKey,JSON.stringify(merged))
  // Refuse a merge which would make the next backup impossible.
  if(bytes(JSON.stringify({...local,profile:merged,reading:incoming.reading}))>maxBytes)throw Error("size")
  return {added,duplicates,apply:planWrites(store,changes)}
}
