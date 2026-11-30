import assert from "node:assert/strict"
import { test } from "node:test"
import { classicExperiments } from "../src/classicExperiments.ts"
import { CLASSIC_MEMORY_KEY, createClassicAnswer, createClassicMemory } from "../src/classicMemory.ts"
import { createPersonalityMemory, MEMORY_KEY } from "../src/personalityMemory.ts"

function testStorage() {
  const data = new Map()
  return {
    data,
    fail: false,
    getItem: key => data.get(key) ?? null,
    setItem(key, value) {
      if (this.fail) throw Error("Test write failure")
      data.set(key, value)
    },
    removeItem: key => data.delete(key),
  }
}

test("the fourteen experiments have stable IDs and distinct prompts", () => {
  assert.deepEqual(classicExperiments.map(item => item.id), [
    "theseus", "heap", "trolley", "mary", "experience-machine", "chinese-room",
    "veil-of-ignorance", "ring-of-gyges", "swampman", "gettier",
    "prisoners-dilemma", "newcomb", "brain-in-vat", "twin-earth",
  ])
  for (const item of classicExperiments) {
    for (const field of ["title", "description", "situation", "question", "followUp"]) {
      assert.ok(item[field].trim(), item.id + " " + field)
    }
    assert.notEqual(item.question, item.followUp)
  }
})

test("blank answers are rejected and submitted text is kept verbatim", () => {
  assert.equal(createClassicAnswer("theseus", " \n\t ", ""), null)
  const answer = "  Первая строка.\nВторая строка.  "
  const addition = "  Дополнение.\nЕщё мысль.  "
  const entry = createClassicAnswer("theseus", answer, addition)
  assert.equal(entry.answer, answer)
  assert.equal(entry.addition, addition)
  assert.equal(Object.hasOwn(createClassicAnswer("theseus", answer, " \n "), "addition"), false)
  assert.equal(Object.hasOwn(entry, "initialPosition"), false)
  assert.equal(Object.hasOwn(entry, "finalPosition"), false)
})

test("the same submission is deduplicated, repeat attempts reload independently of standard history", () => {
  const storage = testStorage()
  const memory = createClassicMemory(storage)
  const first = createClassicAnswer("theseus", "Первый ответ.", "")
  const second = createClassicAnswer("theseus", "Второй ответ.", "Дополнение.")
  assert.notEqual(first.id, second.id)
  assert.deepEqual(memory.save(first), { outcome: "added", persistence: "accepted" })
  const persisted = storage.data.get(CLASSIC_MEMORY_KEY)
  assert.deepEqual(memory.save(first), { outcome: "duplicate", persistence: "accepted" })
  assert.equal(storage.data.get(CLASSIC_MEMORY_KEY), persisted)
  assert.deepEqual(memory.save(second), { outcome: "added", persistence: "accepted" })
  assert.deepEqual(createClassicMemory(storage).getAll(), [first, second])
  assert.deepEqual(createPersonalityMemory(storage).getAll(), [])
  assert.equal(storage.getItem(MEMORY_KEY), null)
})

test("retry after write failure keeps the same record and does not duplicate it", () => {
  const storage = testStorage()
  const memory = createClassicMemory(storage)
  const entry = createClassicAnswer("mary", "Условный ответ.", "")
  storage.fail = true
  assert.deepEqual(memory.save(entry), { outcome: "added", persistence: "session-only" })
  assert.deepEqual(memory.getAll(), [entry])
  assert.deepEqual(createClassicMemory(storage).getAll(), [])
  storage.fail = false
  assert.deepEqual(memory.save(entry), { outcome: "duplicate", persistence: "accepted" })
  assert.deepEqual(createClassicMemory(storage).getAll(), [entry])
})

test("invalid schemas and an unknown experiment do not overwrite stored contents", () => {
  const storage = testStorage()
  storage.setItem(CLASSIC_MEMORY_KEY, '{"version":2,"entries":[]}')
  const memory = createClassicMemory(storage)
  assert.equal(memory.loadStatus, "invalid")
  assert.deepEqual(memory.save(createClassicAnswer("unknown", "Условный ответ.", "")), { outcome: "invalid" })
  assert.deepEqual(memory.save(createClassicAnswer("heap", "Условный ответ.", "")),
    { outcome: "added", persistence: "session-only" })
  assert.equal(storage.getItem(CLASSIC_MEMORY_KEY), '{"version":2,"entries":[]}')
})
