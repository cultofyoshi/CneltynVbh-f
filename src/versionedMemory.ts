export interface MemoryStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

type LoadStatus = "empty" | "loaded" | "invalid" | "unavailable"
type Persistence = "accepted" | "session-only"
type SaveResult =
  | { outcome: "added" | "duplicate"; persistence: Persistence }
  | { outcome: "invalid" }
type UpdateResult =
  | { outcome: "updated"; persistence: Persistence }
  | { outcome: "invalid" }

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

export function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0
}

export function isTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false
  const timestamp = new Date(value)
  return Number.isFinite(timestamp.getTime()) && timestamp.toISOString() === value
}

function decode<T extends { id: string }>(raw: string, parse: (value: unknown) => T | null): T[] | null {
  try {
    const container: unknown = JSON.parse(raw)
    if (!isObject(container) || container.version !== 1 || !Array.isArray(container.entries)) return null
    const entries: T[] = []
    const ids = new Set<string>()
    for (const value of container.entries) {
      const entry = parse(value)
      if (!entry || ids.has(entry.id)) return null
      ids.add(entry.id)
      entries.push(entry)
    }
    return entries
  } catch {
    return null
  }
}

export function createVersionedMemory<T extends { id: string }>(storage: MemoryStorage, key: string, parse: (value: unknown) => T | null) {
  let entries: T[] = []
  let loadStatus: LoadStatus = "empty"
  try {
    const raw = storage.getItem(key)
    if (raw !== null) {
      const loaded = decode(raw, parse)
      if (loaded) {
        entries = loaded
        loadStatus = "loaded"
      } else {
        loadStatus = "invalid"
      }
    }
  } catch {
    loadStatus = "unavailable"
  }

  // Preserve unreadable data until the user intentionally clears the store.
  let canOverwrite = loadStatus === "loaded" || loadStatus === "empty"
  let persistence: Persistence = canOverwrite ? "accepted" : "session-only"

  function persist(): Persistence {
    if (!canOverwrite) return "session-only"
    try {
      const raw = JSON.stringify({ version: 1, entries })
      storage.setItem(key, raw)
      persistence = storage.getItem(key) === raw ? "accepted" : "session-only"
    } catch {
      persistence = "session-only"
    }
    return persistence
  }

  function copies(source: readonly T[]): T[] {
    return source.map(entry => ({ ...entry }))
  }

  return {
    loadStatus,
    reload(){
      const raw=storage.getItem(key)
      const next=raw===null?[]:decode(raw,parse)
      if(!next)throw Error("invalid")
      entries=next
      canOverwrite=true
      persistence="accepted"
    },
    get persistence() { return persistence },
    getAll: () => copies(entries),
    save(entry: T): SaveResult {
      const validated = parse(entry)
      if (!validated) return { outcome: "invalid" }
      if (entries.some(item => item.id === validated.id)) {
        return { outcome: "duplicate", persistence: persistence === "session-only" ? persist() : persistence }
      }
      entries = [...entries, validated]
      return { outcome: "added", persistence: persist() }
    },
    update(id: string, change: (entry: T) => T | null): UpdateResult {
      const current = entries.find(entry => entry.id === id)
      const updated = current ? parse(change({ ...current })) : null
      if (!updated || updated.id !== id) return { outcome: "invalid" }
      entries = entries.map(entry => entry.id === id ? updated : entry)
      return { outcome: "updated", persistence: persist() }
    },
    remove(id: string) {
      const remaining = entries.filter(entry => entry.id !== id)
      const removed = remaining.length !== entries.length
      entries = remaining
      return { removed, persistence: removed || persistence === "session-only" ? persist() : persistence }
    },
    clear(): Persistence {
      entries = []
      try {
        storage.removeItem(key)
        canOverwrite = storage.getItem(key) === null
      } catch {
        canOverwrite = false
      }
      persistence = canOverwrite ? "accepted" : "session-only"
      return persistence
    },
  }
}

// Multi-key operations are synchronous. If the storage provider fails, attempt
// every rollback independently, including a write that failed its read-back.
export function planWrites(store:MemoryStorage,changes:Map<string,string|null>){
  const prior=new Map([...changes.keys()].map(k=>[k,store.getItem(k)]))
  function set(k:string,value:string|null){
    if(value===null)store.removeItem(k)
    else store.setItem(k,value)
    if(store.getItem(k)!==value)throw Error("storage")
  }
  return ()=>{
    for(const [k,v] of prior)if(store.getItem(k)!==v)throw Error("changed")
    const written:string[]=[]
    try{
      for(const [k,v] of changes){
        if(prior.get(k)===v)continue
        written.push(k)
        set(k,v)
      }
    }catch(error){
      let failed=false
      for(const k of written.reverse()){
        const v=prior.get(k)
        try{if(store.getItem(k)!==v)set(k,v)}catch{failed=true}
      }
      if(failed)throw Error("rollback")
      throw error
    }
  }
}
