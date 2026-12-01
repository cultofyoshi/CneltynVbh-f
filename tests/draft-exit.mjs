import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

const [, , bundlePath, headlessPath] = process.argv
assert.ok(bundlePath && headlessPath, "Pass compiled bundle and lecodes-headless dist/headless.js")
const { createSession } = await import(pathToFileURL(resolve(headlessPath)))
const bundle = await readFile(bundlePath, "utf8")
const classicKey = "paradox.classic.answers.v1"
const personalityKey = "paradox.personality.memory.v1"
const profiles = [
  { name: "Android 320×480", width: 320, height: 480, safeArea: [24, 0, 48, 0], safeAreaBars: ["top", "bottom"] },
  { name: "iPhone 390×844", width: 390, height: 844, safeArea: [59, 0, 34, 0] },
]

function requiredNode(session, target) {
  const node = session.find(target)
  assert.ok(node, `Missing ${target} on ${session.screenName()}`)
  return node
}

async function tap(session, target, expectedScreen, keyboardOpen = false) {
  const viewport = requiredNode(session, "page-scroll").rect
  const node = requiredNode(session, target)
  const center = node.rect.y + node.rect.height / 2
  if (!["back-home", "passage-back"].includes(target) && (center < viewport.y || center >= viewport.y + viewport.height)) {
    await session.scroll(center - viewport.y - viewport.height / 2)
  }
  if (keyboardOpen) assert.equal(requiredNode(session, "page-scroll").rect.height, viewport.height)
  await session.tap(target)
  assert.equal(session.screenName(), expectedScreen, `${target} should navigate`)
  if (keyboardOpen) assert.ok(requiredNode(session, "page-scroll").rect.height > viewport.height)
}

async function enter(session, target, value) {
  await session.type(target, value)
  assert.equal(session.value(target), value)
}

async function openClassics(session, experiment) {
  await tap(session, "open-offline", "offline")
  await tap(session, "open-classics", "classics")
  await tap(session, "classic-" + experiment, "classic-experiment")
}

async function cancelThenExit(session, fieldName, draft) {
  const draftScreen = session.screenName()
  await tap(session, "back-home", "draft-exit-confirmation", true)
  assert.ok(session.find("Выйти из прохождения?"))
  await tap(session, "stay-with-draft", draftScreen)
  assert.equal(session.value(fieldName), draft)
  await tap(session, "back-home", "draft-exit-confirmation")
  assert.ok(session.find("Выйти из прохождения?"), "Confirmation must be reusable after cancelling")
  await tap(session, "discard-and-go-home", "home")
  assert.equal(session.find("Выйти из прохождения?"), null)
}

for (const { name, ...profile } of profiles) {
  const disk = new Map()
  globalThis.__paradoxTestStorage = {
    get: key => disk.get(key) ?? null,
    set: (key, value) => disk.set(key, value),
    remove: key => disk.delete(key),
  }
  const session = await createSession(
    "Object.assign(_creatorStorage, globalThis.__paradoxTestStorage);\n" + bundle,
    profile,
  )
  try {
    // Main question and clarifying question both discard drafts without creating a saved answer.
    await openClassics(session, "heap")
    const heapDraft = "Зёрна меняют мой ответ постепенно."
    await enter(session, "classic-input", heapDraft)
    await cancelThenExit(session, "classic-input", heapDraft)
    assert.equal(disk.has(classicKey), false)

    await openClassics(session, "heap")
    await enter(session, "classic-input", heapDraft)
    await tap(session, "classic-next", "classic-follow-up", true)
    const additionDraft = "Граница может быть полезной и неточной."
    await enter(session, "classic-addition", additionDraft)
    await cancelThenExit(session, "classic-addition", additionDraft)
    assert.equal(disk.has(classicKey), false)

    // A completed record remains single when an unfinished repeat is discarded.
    await openClassics(session, "heap")
    await enter(session, "classic-input", "Завершённый ответ для повтора.")
    await tap(session, "classic-next", "classic-follow-up", true)
    await tap(session, "classic-save", "classic-confirmation")
    await tap(session, "passage-back", "classics")
    await tap(session, "classic-open-answers", "classic-answers")
    await tap(session, "classic-answer-0", "classic-answer")
    await tap(session, "answer-again", "classic-experiment")
    assert.equal(session.value("classic-input"), "")
    const repeatDraft = "Черновик новой попытки."
    await enter(session, "classic-input", repeatDraft)
    await cancelThenExit(session, "classic-input", repeatDraft)
    const classicEntries = JSON.parse(disk.get(classicKey)).entries
    assert.equal(classicEntries.length, 1, "Discarded repeat must not create a second answer")

    // Ordinary dilemma route uses the same confirmation and restores its exact draft on Cancel.
    await tap(session, "open-offline", "offline")
    await tap(session, "open-categories", "categories")
    await tap(session, "open-IDENTITY", "dilemma")
    await tap(session, "choose-A", "counter-A")
    await tap(session, "open-reasoning", "reasoning")
    const reasoningDraft = "Я держусь этой позиции по двум причинам."
    await enter(session, "reasoning-input", reasoningDraft)
    await cancelThenExit(session, "reasoning-input", reasoningDraft)
    assert.equal(disk.has(personalityKey), false, "Discarded dilemma must not enter history")

    // A repeat launched from a saved ordinary-dilemma history entry also exits without a duplicate.
    await tap(session, "open-offline", "offline")
    await tap(session, "open-categories", "categories")
    await tap(session, "open-IDENTITY", "dilemma")
    await tap(session, "choose-A", "counter-A")
    await tap(session, "open-reasoning", "reasoning")
    await enter(session, "reasoning-input", "Первый завершённый ответ.")
    await tap(session, "reasoning-next", "other-side", true)
    await tap(session, "skip-other-side", "outcome")
    await tap(session, "keep-position", "confirmation")
    await tap(session, "back-home", "home")
    await tap(session, "open-mirror", "mirror")
    await tap(session, "open-history", "history")
    await tap(session, "history-row-0", "history-record")
    await tap(session, "answer-again", "dilemma")
    await tap(session, "choose-A", "counter-A")
    await tap(session, "open-reasoning", "reasoning")
    const historyRepeatDraft = "Новый черновик из истории."
    await enter(session, "reasoning-input", historyRepeatDraft)
    await cancelThenExit(session, "reasoning-input", historyRepeatDraft)
    assert.equal(JSON.parse(disk.get(personalityKey)).entries.length, 1,
      "Discarded repeat from history must not create a duplicate passage")

    await tap(session, "open-offline", "offline")
    const firstRandom = requiredNode(session, "random-dilemma-title").text
    await tap(session, "open-random", "dilemma")
    assert.equal(requiredNode(session, "dilemma-title").text, firstRandom)
    await tap(session, "passage-back", "offline")
    const nextRandom = requiredNode(session, "random-dilemma-title").text
    assert.notEqual(nextRandom, firstRandom)
    await tap(session, "open-random", "dilemma")
    assert.equal(requiredNode(session, "dilemma-title").text, nextRandom)
    await tap(session, "choose-A", "counter-A")
    await tap(session, "passage-back", "offline")
    await tap(session, "open-categories", "categories")
    await tap(session, "open-IDENTITY", "dilemma")
    const firstCategory = requiredNode(session, "dilemma-title").text
    await tap(session, "passage-back", "categories")
    await tap(session, "open-IDENTITY", "dilemma")
    assert.notEqual(requiredNode(session, "dilemma-title").text, firstCategory)
    await tap(session, "choose-A", "counter-A")
    await tap(session, "open-reasoning", "reasoning")
    await enter(session, "reasoning-input", reasoningDraft)
    await tap(session, "passage-back", "draft-exit-confirmation", true)
    await tap(session, "stay-with-draft", "reasoning")
    assert.equal(session.value("reasoning-input"), reasoningDraft)
    await tap(session, "reasoning-next", "other-side")
    await enter(session, "other-side-input", additionDraft)
    await tap(session, "passage-back", "draft-exit-confirmation", true)
    await tap(session, "stay-with-draft", "other-side")
    assert.equal(session.value("other-side-input"), additionDraft)
    await tap(session, "other-side-next", "outcome")
    await tap(session, "passage-back", "draft-exit-confirmation")
    await tap(session, "stay-with-draft", "outcome")
    await tap(session, "keep-position", "confirmation")
    await tap(session, "passage-back", "categories")
    assert.equal(JSON.parse(disk.get(personalityKey)).entries.length, 2)

    await tap(session, "back-home", "home")
    await openClassics(session, "heap")
    await enter(session, "classic-input", heapDraft)
    await tap(session, "classic-next", "classic-follow-up", true)
    await enter(session, "classic-addition", additionDraft)
    await tap(session, "passage-back", "draft-exit-confirmation", true)
    await tap(session, "stay-with-draft", "classic-follow-up")
    assert.equal(session.value("classic-addition"), additionDraft)
    await tap(session, "passage-back", "draft-exit-confirmation")
    await tap(session, "discard-and-return-to-collection", "classics")
    assert.equal(JSON.parse(disk.get(classicKey)).entries.length, 1)
    await tap(session, "classic-open-answers", "classic-answers")
    await tap(session, "classic-answer-0", "classic-answer")
    await tap(session, "answer-again", "classic-experiment")
    await tap(session, "passage-back", "classic-answer")
    await tap(session, "answer-again", "classic-experiment")
    await enter(session, "classic-input", "Сохранённый повтор.")
    await tap(session, "classic-next", "classic-follow-up", true)
    await tap(session, "classic-save", "classic-confirmation")
    await tap(session, "passage-back", "classic-answer")
    assert.equal(JSON.parse(disk.get(classicKey)).entries.length, 2)
    assert.ok(session.find("Завершённый ответ для повтора."))

    console.log(`${name}: все четыре источника, возврат из промежуточных шагов и после сохранения проверены`)
    console.log(`${name}: популярные дилеммы, повтор из сохранённой записи и обычная дилемма — отмена сохраняет черновик, подтверждение возвращает домой без лишней записи`)
    assert.deepEqual(session.warnings, [])
  } finally {
    session.dispose()
    delete globalThis.__paradoxTestStorage
  }
}
