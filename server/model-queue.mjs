import { readFileSync, writeFileSync, renameSync } from "node:fs"
import { parseGeneratedDilemma } from "../src/generatedDilemmas.ts"
import { duplicateContent } from "./dilemma-generation.mjs"

export function modelQueue() {
  const pending = []
  let active, lastOwner
  function next() {
    if (active || !pending.length) return
    const rank = Math.min(...pending.map(task => task.priority))
    const preferred = pending.find(task => task.priority === rank && task.owner !== lastOwner)
    active = preferred ?? pending.find(task => task.priority === rank)
    pending.splice(pending.indexOf(active), 1)
    lastOwner = active.owner
    const task = active
    clearTimeout(task.timer)
    Promise.resolve().then(() => task.run(task.controller.signal)).catch(task.fail).finally(() => {
      active = undefined
      next()
    })
  }
  function cancel(task) {
    if (task === active) task.controller.abort()
    else if (pending.includes(task)) {
      clearTimeout(task.timer)
      pending.splice(pending.indexOf(task), 1)
      task.fail()
    }
  }
  return {
    get busy() { return !!active && active.priority !== 4 },
    get idle() { return !active && !pending.length },
    submit(task) {
      if (pending.length >= 10 || pending.filter(item => item.owner === task.owner).length >= 2) return false
      task.controller = new AbortController()
      task.timer = setTimeout(() => cancel(task), task.priority === 1 ? 30000 : 90000)
      task.timer.unref()
      pending.push(task)
      if (task.priority < 4 && active?.priority === 4) cancel(active)
      next()
      return () => cancel(task)
    },
  }
}

export function reserve({file, model, now = Date.now}) {
  const version = "151-schema1-" + model
  const valid = item => item && item.generationMode === "surprise" &&
    Date.parse(item.createdAt) <= now() && now() - Date.parse(item.createdAt) < 86400000
  let items = []
  if (file) {
    try {
      const data = JSON.parse(readFileSync(file, "utf8"))
      if (data.version === version) items = data.items.slice(0, 5).map(parseGeneratedDilemma).filter(valid)
    } catch { items = [] }
  }
  function persist() {
    if (!file) return
    try {
      writeFileSync(file + ".tmp", JSON.stringify({version, items}), {mode:0o600})
      renameSync(file + ".tmp", file)
    } catch { console.warn("Reserve persistence unavailable") }
  }
  return {
    list() { items = items.filter(valid); return items.slice() },
    add(value) {
      const item = parseGeneratedDilemma(value)
      if (!valid(item) || this.list().length >= 5 || duplicateContent(item, items)) return false
      items.push(item)
      persist()
      return true
    },
    take(input) {
      if (input.mode !== "surprise") return
      const index = this.list().findIndex(item => (input.difficulty === "mixed" || input.difficulty === item.difficulty) &&
        !duplicateContent(item, input.recentTopics))
      if (index < 0) return
      const [item] = items.splice(index,1)
      persist()
      return item
    },
  }
}

export function replenish(server, queue, pool, generate, intervalMs = 20000) {
  let failures = 0
  const timer = setInterval(() => {
    if (!queue.idle || failures >= 3) return
    const stock = pool.list()
    if (stock.length >= 5) return
    const counts = depth => stock.filter(item => item.difficulty === depth).length
    const difficulty = ["everyday","complex","philosophical"].sort((a,b) => counts(a)-counts(b))[0]
    queue.submit({owner:"background", priority:4, fail:()=>{ failures++ },
      async run(signal) {
        try {
          const result = await generate({mode:"surprise",difficulty,recentTopics:stock.map(item=>({
            title:item.title,question:item.question,fingerprint:item.contentFingerprint,
          }))}, AbortSignal.any([signal,AbortSignal.timeout(360000)]))
          if (!signal.aborted) failures = pool.add(result) ? 0 : failures + 1
        } catch { if (!signal.aborted) failures++ }
      },
    })
  }, intervalMs)
  timer.unref()
  server.once("close",()=>clearInterval(timer))
}
