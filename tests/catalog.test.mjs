import assert from "node:assert/strict"
import { test } from "node:test"
import { categoryTitles, dilemmas } from "../src/dilemmas.ts"
import { choosePosition, counterargumentFor, pickDilemma, startPassage } from "../src/passage.ts"

test("catalog has 21 complete entries with stable IDs", () => {
  assert.deepEqual(dilemmas.map(dilemma => dilemma.id),
    Array.from({ length: 21 }, (_, index) => String(index + 1).padStart(2, "0")))
  assert.ok(dilemmas.some(dilemma => dilemma.title === "Остаёшься ли ты собой?"))
  for (const dilemma of dilemmas) {
    assert.ok(Object.hasOwn(categoryTitles, dilemma.category))
    for (const field of ["id", "category", "title", "question", "positionA", "positionB",
      "counterToA", "counterToB", "otherSideHintA", "otherSideHintB"]) {
      assert.ok(dilemma[field]?.trim(), `${dilemma.id}: ${field}`)
    }
  }
})

test("each category has three entries and selection covers each entry", () => {
  const categories = Object.keys(categoryTitles)
  assert.deepEqual(categories, ["IDENTITY", "MORALITY", "EXISTENCE", "FREEDOM", "KNOWLEDGE", "TECHNOLOGY", "JUSTICE"])
  for (const category of categories) {
    const expected = dilemmas.filter(dilemma => dilemma.category === category)
    assert.equal(expected.length, 3)
    for (const [i, dilemma] of expected.entries()) {
      assert.equal(pickDilemma(i / 3, category), dilemma)
    }
  }
})

test("random entry selection spans the entire catalog", () => {
  assert.equal(pickDilemma(0), dilemmas[0])
  assert.equal(pickDilemma(1 - Number.EPSILON), dilemmas.at(-1))
  dilemmas.forEach((dilemma, i) => assert.equal(pickDilemma((i + 0.5) / dilemmas.length), dilemma))
})

test("both positions return their own counterargument", () => {
  for (const dilemma of dilemmas) {
    assert.equal(counterargumentFor(dilemma, "A"), dilemma.counterToA)
    assert.equal(counterargumentFor(dilemma, "B"), dilemma.counterToB)
    assert.notEqual(dilemma.counterToA, dilemma.counterToB)
  }
})

test("choosing again keeps the dilemma and restarting clears the position", () => {
  const dilemma = pickDilemma(0)
  const passage = startPassage(dilemma)
  const first = choosePosition(passage, "A")
  const afterReturn = choosePosition(first, "B")
  assert.deepEqual(afterReturn, { dilemmaId: dilemma.id, position: "B" })
  assert.deepEqual(first, { dilemmaId: dilemma.id, position: "A" })
  assert.deepEqual(startPassage(dilemma), { dilemmaId: dilemma.id, position: null })
})
