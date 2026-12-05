import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { MEMORY_KEY } from "../src/personalityMemory.ts"

const [, , bundlePath, runtime] = process.argv
const bundle = await readFile(bundlePath, "utf8")
const { createSession } = await import(pathToFileURL(resolve(runtime)))
const old = {
  id: "original", dilemmaId: "02", category: "IDENTITY", completedAt: "2026-01-01T00:00:00.000Z",
  initialPosition: "A", reasoning: "Исходная запись.", skippedOtherSide: true, finalPosition: "A",
}
const explanation = " Граница там, где я больше не могу совмещать дело с другими обязательствами.\n" +
  "Этот вывод я хочу перечитать позже. ".repeat(9)
const profiles = [
  { width: 320, height: 480, safeArea: [24, 0, 48, 0], safeAreaBars: ["top", "bottom"] },
  { width: 390, height: 844, safeArea: [59, 0, 34, 0] },
]

for (const profile of profiles) {
  const disk = new Map([[MEMORY_KEY, JSON.stringify({ version: 1, entries: [old] })]])
  const entries = () => JSON.parse(disk.get(MEMORY_KEY)).entries
  globalThis.__paradoxPrincipleDisk = {
    get: key => disk.get(key) ?? null,
    set: (key, value) => disk.set(key, value),
    remove: key => disk.delete(key),
  }
  const start = () => createSession("Object.assign(_creatorStorage, globalThis.__paradoxPrincipleDisk);\n" + bundle, profile)
  let session = await start()

  async function tap(target, expected) {
    const node = session.find(target)
    assert.ok(node, target + " on " + session.screenName())
    const view = session.find("page-scroll").rect
    const center = node.rect.y + node.rect.height / 2
    if (!["passage-back", "back-home"].includes(target) && (center < view.y || center >= view.y + view.height)) {
      await session.scroll(center - view.y - view.height / 2)
    }
    await session.tap(target)
    assert.equal(session.screenName(), expected)
  }
  async function history() {
    await tap("open-mirror", "mirror")
    await tap("open-history", "history")
  }
  async function finishRepeat() {
    await tap("answer-again", "dilemma")
    await tap("choose-A", "counter-A")
    await tap("open-reasoning", "reasoning")
    await session.type("reasoning-input", "Мой новый обычный ответ.")
    await tap("reasoning-next", "other-side")
    await tap("skip-other-side", "outcome")
    await tap("keep-position", "confirmation")
  }
  async function exercise(choices) {
    await tap("open-principle-boundary", "principle-intro")
    await tap("principle-start", "principle-variant")
    for (const [index, hours] of [2, 8, 20].entries()) {
      const card = session.find("principle-cost")
      assert.match(card.text, new RegExp("на " + hours + " час"))
      assert.ok(card.rect.x >= 20 && card.rect.x + card.rect.width <= profile.width - 20)
      const back = session.find("passage-back").rect
      const home = session.find("back-home").rect
      await session.scroll(1200)
      assert.deepEqual(session.find("passage-back").rect, back)
      assert.deepEqual(session.find("back-home").rect, home)
      await tap("principle-" + choices[index], index === 2 ? "principle-result" : "principle-variant")
    }
  }

  try {
    await history()
    await tap("history-row-0", "history-record")
    assert.equal(session.find("record-reasoning").text, old.reasoning)
    assert.equal(session.find("record-principle-boundary"), null)
    await finishRepeat()
    const repeatedId = entries()[1].id
    await tap("open-principle-boundary", "principle-intro")
    await tap("principle-start", "principle-variant")
    await tap("passage-back", "confirmation")
    assert.equal(entries()[1].principleBoundary, undefined)
    await exercise(["keep", "keep", "decline"])
    await tap("principle-save", "principle-result")
    assert.ok(session.find("Напиши хотя бы одну фразу"))
    await session.type("principle-explanation", explanation)
    await tap("principle-save", "principle-saved")
    await tap("principle-return", "confirmation")
    assert.equal(session.find("open-principle-boundary"), null)
    assert.deepEqual(entries()[1].principleBoundary, { choices: ["keep", "keep", "decline"], explanation })
    assert.equal(entries()[1].id, repeatedId)

    session.dispose()
    session = await start()
    await history()
    await tap("history-row-0", "history-record")
    assert.equal(session.find("record-principle-boundary").text, explanation)
    await tap("delete-record", "history-record")
    await tap("confirm-delete", "history")
    assert.deepEqual(entries(), [old])
    await tap("history-row-0", "history-record")
    await finishRepeat()
    await exercise(["decline", "decline", "decline"])
    await tap("principle-unchanged", "principle-result")
    await session.type("principle-explanation", "Ни одна цена не меняет моё решение.")
    await tap("principle-save", "principle-saved")
    await tap("back-home", "home")
    await history()
    await tap("history-row-0", "history-record")
    assert.ok(session.find("Мой ответ не изменился"))
    assert.equal(session.find("record-principle-boundary").text, "Ни одна цена не меняет моё решение.")
    assert.deepEqual(entries()[0], old)
    console.log(`${profile.width}×${profile.height}: principle cards, skip, both results, reload and deletion passed`)
  } finally {
    session.dispose()
  }
}
