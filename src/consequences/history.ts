import type { MemoryStorage } from "../versionedMemory.ts"
import {validStory,type Story} from "./engine.ts"

export const storyKey="paradox.stories.v1"
export function storyStore(storage:MemoryStorage){
  const entries=new Map<string,Story>()
  const damaged:unknown[]=[]
  let loaded=false,blocked=false,dirty=false
  function load(){
    if(loaded)return
    loaded=true
    try{
      const data=storage.getItem(storyKey)
      if(data===null||data===undefined)return
      const box=JSON.parse(data)
      if(box.version!==1 || !Array.isArray(box.items)) throw Error("version")
      for(const row of box.items){
        if(!validStory(row) || entries.has(row.id)) {damaged.push(row);continue}
        if(row.status==="pending") row.status="paused"
        entries.set(row.id,row)
      }
    }catch{blocked=true}
  }
  function flush(){
    dirty=true
    if(blocked)return false
    try{
      const text=JSON.stringify({version:1,items:[...entries.values(),...damaged]})
      storage.setItem(storyKey,text)
      dirty=storage.getItem(storyKey)!==text
    }catch{}
    return !dirty
  }
  return {
    reload(){loaded=false;blocked=false;dirty=false;entries.clear();damaged.length=0;load()},
    all(){load();return Array.from(entries.values()).sort((a,b)=>b.updated.localeCompare(a.updated))},
    get(id:string){load();return entries.get(id)},
    warning(){
      load()
      return blocked?"Хранилище недоступно. Исходные данные не перезаписаны.":
        dirty?"Не удалось записать изменения. Они доступны только до закрытия приложения. Освободи место и повтори сохранение.":
        damaged.length?"Часть историй повреждена. Остальные доступны.":""
    },
    dirty(){return blocked||dirty},
    save(s:Story){
      load()
      if(!validStory(s))return false
      entries.set(s.id,{...s,updated:new Date().toISOString()})
      return flush()
    },
    retry(){load();return flush()},
    remove(id:string){
      load()
      const removed=new Set([id])
      for(const s of entries.values())if(s.id===id||s.root===id){
        entries.delete(s.id)
        removed.add(s.id)
      }
      // A damaged duplicate must never bring back a deleted story on restart.
      for(let i=damaged.length-1;i>=0;i--){
        const row=damaged[i]
        if(row&&typeof row==="object"&&(("id" in row&&typeof row.id==="string"&&removed.has(row.id))||
          ("root" in row&&row.root===id)))damaged.splice(i,1)
      }
      return flush()
    }
  }
}
