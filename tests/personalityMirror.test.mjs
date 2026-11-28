import assert from "node:assert/strict"
import { test } from "node:test"
import { dilemmas } from "../src/dilemmas.ts"
import { createPersonalityMemory, MEMORY_KEY } from "../src/personalityMemory.ts"
import { buildPersonalityProfile, mirrorObservations } from "../src/personalityProfile.ts"
import { createReflectionSession } from "../src/reflection.ts"

function disk() {
  let value = null
  return {
    writes: 0,
    fail: false,
    getItem: () => value,
    setItem(key, raw) {
      assert.equal(key, MEMORY_KEY)
      this.writes++
      if (this.fail) throw Error("disk unavailable")
      value = raw
    },
    removeItem: () => { value = null },
  }
}

function session(dilemmaId, id, initial = "A") {
  const dilemma = dilemmas.find(item => item.id === dilemmaId)
  const reflection = createReflectionSession(dilemma, () => ({
    id,
    completedAt: "2026-01-01T00:00:00.000Z",
  }))
  reflection.chooseInitial(initial)
  reflection.reasoning = "  Пример обоснования.\nВторая строка.  "
  return reflection
}

test("both decisions persist only completed passages, and a retry keeps identity and time", () => {
  const storage = disk()
  const memory = createPersonalityMemory(storage)
  const first = session("02", "first")
  assert.deepEqual(memory.getAll(), [])
  assert.equal(storage.writes, 0)

  const kept = first.complete("keep", { skipped: false, argument: "  Пример аргумента.\nВторая строка. " })
  assert.deepEqual(memory.save(kept), { outcome: "added", persistence: "accepted" })
  assert.equal(first.complete("change", { skipped: true }), null)
  assert.deepEqual(memory.save(kept), { outcome: "duplicate", persistence: "accepted" })
  assert.equal(storage.writes, 1)

  const second = session("02", "second")
  second.otherSideDraft = "Черновик"
  const changed = second.complete("change", { skipped: true })
  assert.deepEqual(memory.save(changed), { outcome: "added", persistence: "accepted" })
  const restored = createPersonalityMemory(storage)
  assert.deepEqual(restored.getAll(), [kept, changed])
  assert.deepEqual([kept.finalPosition, changed.finalPosition], ["A", "B"])
  assert.equal(Object.hasOwn(changed, "otherSideArgument"), false)
})

test("a failed save is visible in the session summary and retry preserves the same record", () => {
  const storage = disk()
  const memory = createPersonalityMemory(storage)
  const result = session("06", "retry").complete("change", { skipped: true })
  storage.fail = true
  assert.deepEqual(memory.save(result), { outcome: "added", persistence: "session-only" })
  assert.equal(buildPersonalityProfile(memory.getAll()).completedCount, 1)
  assert.deepEqual(createPersonalityMemory(storage).getAll(), [])
  storage.fail = false
  assert.deepEqual(memory.save(result), { outcome: "duplicate", persistence: "accepted" })
  assert.deepEqual(createPersonalityMemory(storage).getAll(), [result])
})

test("Mirror requires three unique dilemmas and cites current choices and actual revisions", () => {
  const memory = createPersonalityMemory(disk())
  const add = (dilemmaId, id, initial, decision) =>
    memory.save(session(dilemmaId, id, initial).complete(decision, { skipped: true }))
  add("02", "02-first", "A", "keep")
  add("02", "02-second", "A", "keep")
  add("02", "02-third", "A", "keep")
  let profile = buildPersonalityProfile(memory.getAll())
  assert.equal(profile.completedCount, 3)
  assert.deepEqual(mirrorObservations(profile), [])

  add("06", "06-first", "B", "change")
  add("11", "11-first", "B", "keep")
  profile = buildPersonalityProfile(memory.getAll())
  assert.match(mirrorObservations(profile)[0], /№06/)
  assert.match(mirrorObservations(profile)[1], /«обязательства» \(2 из 3\)/)

  add("02", "02-last", "A", "change")
  profile = buildPersonalityProfile(memory.getAll())
  const observations = mirrorObservations(profile)
  assert.equal(profile.revisions, 2)
  assert.equal(profile.uniqueDilemmaCount, 3)
  assert.match(observations[0], /№02.*№06/)
  assert.match(observations[1], /«автономия» \(2 из 3\)/)
  for (const id of ["02", "06", "11"]) assert.ok(observations[1].includes("№" + id))
  assert.ok(observations.length <= 3)
})

test("Mirror stays empty above its threshold when there is neither a revision nor a prevailing principle", () => {
  const profile = buildPersonalityProfile(["14", "15", "20"].map(id =>
    session(id, id).complete("keep", { skipped: true })))
  assert.equal(profile.uniqueDilemmaCount, 3)
  assert.deepEqual(mirrorObservations(profile), [])
})
