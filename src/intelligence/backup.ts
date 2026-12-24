import type {MemoryStorage} from "../versionedMemory.ts"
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
const validate=[parsePassage,parseAnswer,parseGeneratedDilemma,validStory,validChat]
export function bytes(s:string){
  let n=0
  for(const ch of s){const c=ch.codePointAt(0);n+=c<128?1:c<2048?2:c<65536?3:4}
  return n
}
function checked(v:any){
  if(v?.format!=="paradox-1"||v.groups?.length!==5||!Array.isArray(v.groups)||!validSettings(v.profile)||
    !["system","day","night"].includes(v.reading?.mode)||![1,1.35,2].includes(v.reading.size)||typeof v.reading.reduce!=="boolean")throw Error("structure")
  v.groups.forEach((rows:any[],i:number)=>{
    const seen=new Set()
    if(!Array.isArray(rows)||rows.length>20000)throw Error("size")
    for(const r of rows){
      if(!r||typeof r.id!=="string"||seen.has(r.id)||!validate[i](r))throw Error("record")
      seen.add(r.id)
    }
  })
  return v as {format:string;groups:any[][];profile:typeof defaults;reading:any}
}
export function snapshot(store:MemoryStorage){
  const groups=sources.map(k=>{
    const value=store.getItem(k)
    if(value===null)return []
    const box=JSON.parse(value)
    if(k===chatKey)return box.map((id:string)=>{
      if(!/^[a-z0-9-]{1,90}$/.test(id))throw Error("chat")
      const c=JSON.parse(store.getItem(chatPrefix+id))
      if(c?.id!==id)throw Error("chat")
      return c
    })
    if(box.version!==1)throw Error("version")
    return k===storyKey?box.items:box.entries
  })
  return checked({format:"paradox-1",groups,profile:JSON.parse(store.getItem(profileKey)||JSON.stringify(defaults)),reading:readPreferences(store)})
}
export function prepareImport(store:MemoryStorage,text:string){
  if(bytes(text)>8*1024*1024)throw Error("size")
  const incoming=checked(JSON.parse(text)),local=snapshot(store)
  let added=0,duplicates=0
  const changes=new Map<string,string>()
  local.groups.forEach((rows,i)=>{
    const ids=new Set(rows.map(r=>r.id))
    for(const r of incoming.groups[i]){
      if(ids.has(r.id)){duplicates++;continue}
      if(i===4)changes.set(chatPrefix+r.id,JSON.stringify(r))
      added++
      rows.push(r)
    }
    changes.set(sources[i],JSON.stringify(i===4?rows.map(r=>r.id):i===3?{version:1,items:rows}:{version:1,entries:rows}))
  })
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
  const prior=new Map([...changes.keys()].map(k=>[k,store.getItem(k)]))
  return {added,duplicates,apply(){
    const written:string[]=[]
    for(const [k,v] of prior)if(store.getItem(k)!==v)throw Error("changed")
    try{
      for(const [k,v] of changes){
        written.push(k)
        store.setItem(k,v)
        if(store.getItem(k)!==v)throw Error("full")
      }
    }catch(error){
      for(const k of written.reverse()){
        const v=prior.get(k)
        if(store.getItem(k)===v)continue
        if(v===null)store.removeItem(k)
        else store.setItem(k,v)
      }
      throw error
    }
  }}
}
