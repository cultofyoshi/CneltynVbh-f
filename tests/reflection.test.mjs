import assert from "node:assert/strict"
import { test } from "node:test"
import { dilemmas } from "../src/dilemmas.ts"
import { createPersonalityMemory } from "../src/personalityMemory.ts"
import { createReflectionSession, hasDraftText, otherSideFor } from "../src/reflection.ts"

const dilemma = dilemmas[0]
const identity = { id: "test-finish", completedAt: "2026-01-01T00:00:00.000Z" }
const skipped = { skipped: true }

test("blank input cannot complete either required step", () => {
  const session = createReflectionSession(dilemma, () => assert.fail("unexpected completion"))
  session.chooseInitial("A")
  for (const text of ["", "   ", "\n\t "]) {
    assert.equal(hasDraftText(text), false)
    session.reasoning = text
    assert.equal(session.complete("keep", skipped), null)
    session.reasoning = "Моя мысль"
    assert.equal(session.complete("keep", { skipped: false, argument: text }), null)
  }
  assert.equal(hasDraftText(" \nА\n "), true)
})

test("both directions select the other position and its own hint", () => {
  for (const item of dilemmas) {
    assert.deepEqual(otherSideFor(item, "A"), { position: "B", text: item.positionB, hint: item.otherSideHintB })
    assert.deepEqual(otherSideFor(item, "B"), { position: "A", text: item.positionA, hint: item.otherSideHintA })
  }
})

test("keep produces one valid record with the original multiline texts", () => {
  let calls = 0
  const session = createReflectionSession(dilemma, () => { calls++; return identity })
  session.chooseInitial("A")
  session.reasoning = "  Моя мысль.\nВторая строка.  "
  const argument = "  Довод.\nЕщё один довод.  "
  const result = session.complete("keep", { skipped: false, argument })
  assert.deepEqual(result, {
    ...identity, dilemmaId: dilemma.id, category: dilemma.category,
    initialPosition: "A", finalPosition: "A", reasoning: session.reasoning,
    skippedOtherSide: false, otherSideArgument: argument,
  })
  assert.equal(session.complete("change", skipped), null)
  assert.equal(calls, 1)

  let json = null
  const memory = createPersonalityMemory({
    getItem: () => json,
    setItem: (_, value) => { json = value },
    removeItem: () => { json = null },
  })
  assert.deepEqual(memory.save(result), { outcome: "added", persistence: "accepted" })
  assert.deepEqual(memory.getAll(), [result])
})

test("skip omits a nonempty draft and change selects the opposite position", () => {
  const session = createReflectionSession(dilemma, () => identity)
  session.chooseInitial("B")
  session.reasoning = "Моя мысль"
  session.otherSideDraft = "Черновик"
  const result = session.complete("change", skipped)
  assert.equal(result.initialPosition, "B")
  assert.equal(result.finalPosition, "A")
  assert.equal(result.skippedOtherSide, true)
  assert.equal(Object.hasOwn(result, "otherSideArgument"), false)
  assert.equal(session.otherSideDraft, "Черновик")
})

test("reselecting the same position retains drafts, switching resets drafts and completion", () => {
  const session = createReflectionSession(dilemma, () => identity)
  session.chooseInitial("A")
  session.reasoning = "Моя мысль"
  session.otherSideDraft = "Аргумент"
  session.chooseInitial("A")
  assert.equal(session.reasoning, "Моя мысль")
  assert.equal(session.otherSideDraft, "Аргумент")
  assert.ok(session.complete("keep", skipped))

  session.chooseInitial("B")
  assert.equal(session.reasoning, "")
  assert.equal(session.otherSideDraft, "")
  session.reasoning = "Другой взгляд"
  assert.equal(session.complete("keep", skipped).initialPosition, "B")
})

test("new sessions of the same dilemma start clean and get distinct completion IDs", () => {
  const results = Array.from({ length: 2 }, () => {
    const session = createReflectionSession(dilemma)
    assert.equal(session.reasoning, "")
    assert.equal(session.otherSideDraft, "")
    session.reasoning = "Моя мысль"
    assert.equal(session.complete("keep", skipped), null)
    session.chooseInitial("A")
    session.reasoning = "Новый текст"
    return session.complete("keep", skipped)
  })
  assert.notEqual(results[0].id, results[1].id)
  for (const result of results) {
    assert.equal(result.dilemmaId, dilemma.id)
    assert.equal(new Date(result.completedAt).toISOString(), result.completedAt)
  }
})

test("a rejected completion can be edited with the same ID and timestamp", () => {
  let allocations = 0
  const session = createReflectionSession(dilemma, () => { allocations++; return identity })
  session.chooseInitial("A")
  session.reasoning = "Исходный ответ"
  session.otherSideDraft = "Исходный аргумент"
  const rejected = session.complete("keep", { skipped: false, argument: session.otherSideDraft })
  assert.equal(session.complete("keep", skipped), null)
  assert.equal(session.reopenRejected(rejected), true)
  assert.equal(session.reopenRejected(rejected), false)
  assert.equal(session.reasoning, "Исходный ответ")
  assert.equal(session.otherSideDraft, "Исходный аргумент")

  session.reasoning = "Исправленный ответ"
  const corrected = session.complete("change", skipped)
  assert.equal(corrected.id, rejected.id)
  assert.equal(corrected.completedAt, rejected.completedAt)
  assert.equal(corrected.reasoning, "Исправленный ответ")
  assert.equal(corrected.finalPosition, "B")
  assert.equal(Object.hasOwn(corrected, "otherSideArgument"), false)
  assert.equal(session.reopenRejected(rejected), false)
  assert.equal(session.complete("keep", skipped), null)
  assert.equal(allocations, 1)
})
