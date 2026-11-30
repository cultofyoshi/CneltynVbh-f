import assert from "node:assert/strict"
import { test } from "node:test"
import { categoryTitles, dilemmas } from "../src/dilemmas.ts"
import { choosePosition, counterargumentFor, createCategoryDilemmaPicker, pickDifferentDilemma, pickDilemma, startPassage } from "../src/passage.ts"

test("catalog has 35 complete entries with stable IDs", () => {
  assert.deepEqual(dilemmas.map(dilemma => dilemma.id),
    Array.from({ length: 35 }, (_, index) => String(index + 1).padStart(2, "0")))
  assert.ok(dilemmas.some(dilemma => dilemma.title === "Остаёшься ли ты собой?"))
  for (const dilemma of dilemmas) {
    assert.ok(Object.hasOwn(categoryTitles, dilemma.category))
    for (const field of ["id", "category", "title", "question", "positionA", "positionB",
      "counterToA", "counterToB", "otherSideHintA", "otherSideHintB"]) {
      assert.ok(dilemma[field]?.trim(), `${dilemma.id}: ${field}`)
    }
  }
})

test("each category has five entries and selection covers each entry", () => {
  const categories = Object.keys(categoryTitles)
  assert.deepEqual(categories, ["IDENTITY", "MORALITY", "EXISTENCE", "FREEDOM", "KNOWLEDGE", "TECHNOLOGY", "JUSTICE"])
  for (const category of categories) {
    const expected = dilemmas.filter(dilemma => dilemma.category === category)
    assert.equal(expected.length, 5)
    for (const [i, dilemma] of expected.entries()) {
      assert.equal(pickDilemma(i / 5, category), dilemma)
    }
  }
})

test("random entry selection spans the entire catalog", () => {
  assert.equal(pickDilemma(0), dilemmas[0])
  assert.equal(pickDilemma(1 - Number.EPSILON), dilemmas.at(-1))
  dilemmas.forEach((dilemma, i) => assert.equal(pickDilemma((i + 0.5) / dilemmas.length), dilemma))
})

test("returning to home can select a new random prompt without repeating the previous one", () => {
  for (const previous of dilemmas) {
    const next = pickDifferentDilemma(0, previous.id)
    assert.notEqual(next.id, previous.id)
    assert.equal(next, dilemmas.find(dilemma => dilemma.id !== previous.id))
  }
})

test("the example home prompt is a real catalog dilemma", () => {
  const index = dilemmas.findIndex(dilemma => dilemma.title === "Кому принадлежат твои обещания?")
  const example = dilemmas[index]
  assert.ok(example)
  assert.equal(pickDilemma(index / dilemmas.length), example)
})

test("category picker visits every dilemma once and changes at the cycle boundary", () => {
  const picker = createCategoryDilemmaPicker(() => 0)
  const expected = dilemmas.filter(dilemma => dilemma.category === "IDENTITY")
  const firstCycle = expected.map(() => picker("IDENTITY"))
  assert.equal(new Set(firstCycle.map(dilemma => dilemma.id)).size, expected.length)
  const next = picker("IDENTITY")
  assert.notEqual(next.id, firstCycle.at(-1).id)
})

test("category picker keeps independent progress and supports singleton categories", () => {
  const picker = createCategoryDilemmaPicker(() => 0)
  const baseline = createCategoryDilemmaPicker(() => 0)
  const morality = dilemmas.filter(dilemma => dilemma.category === "MORALITY")
  const firstIdentity = picker("IDENTITY")
  assert.equal(firstIdentity.id, baseline("IDENTITY").id)
  picker("MORALITY")
  picker("MORALITY")
  assert.equal(picker("IDENTITY").id, baseline("IDENTITY").id)
  assert.equal(picker("IDENTITY").id, baseline("IDENTITY").id)

  const singleton = createCategoryDilemmaPicker(() => 0, [morality[0]])
  assert.equal(singleton("MORALITY").id, morality[0].id)
  assert.equal(singleton("MORALITY").id, morality[0].id)
  assert.equal(firstIdentity.category, "IDENTITY")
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
