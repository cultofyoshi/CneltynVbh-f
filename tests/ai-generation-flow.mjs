import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { contentFingerprint } from "../src/generatedDilemmas.ts"

const [, , bundlePath, runtime] = process.argv
const bundle = await readFile(bundlePath, "utf8")
const { createSession } = await import(pathToFileURL(resolve(runtime)))
const content = {
  category: "MORALITY", title: "Тишина в маленьком архиве",
  situation: "Школьный архив просит волонтёра восстановить дневник учителя. Одна страница содержит признание, которое автор адресовал только другу.",
  question: "Стоит ли выставлять весь дневник или оставить личную страницу за рамками выставки?",
  positionA: "Выставить дневник целиком, чтобы не подменять свидетельство своей редакцией.",
  positionB: "Закрыть личную страницу, чтобы сохранить доверие человека к адресату.",
  counterToA: "Почему точность выставки важнее обещанного автору уединения?",
  counterToB: "Что зритель сможет понять, если выставка скрывает свидетельство о прошлом?",
  otherSideHintA: "Объясни, когда сокращение документа меняет его смысл.",
  otherSideHintB: "Укажи, почему доступ к оригиналу не делает его публичным.",
}
const job = "12c0f7a3-31db-4bdb-b7db-0ae91c9ef77d"
const dilemma = { ...content, id: "ai-" + job, createdAt: "2026-12-15T10:00:00.000Z",
  source: "ai", schemaVersion: 1, generationMode: "surprise", difficulty: "mixed", philosophy: null,
  contentFingerprint: contentFingerprint(content.situation + " " + content.question) }

for (const [width, height] of [[320, 480], [360, 800], [390, 844], [412, 915]]) {
  const disk = new Map()
  const requests = []
  let delayed
  let fail = false
  globalThis.__paradoxAiStorage = { get: key => disk.get(key) ?? null, set: (key, value) => disk.set(key, value), remove: key => disk.delete(key) }
  globalThis.__paradoxAiTransport = (url, opts, ok, reject) => {
    if (url.endsWith("/cancel")) {
      requests.push({cancel:true})
      ok({id:{}},200)
    } else if (url.endsWith("/argument-review")) {
      requests.push(JSON.parse(opts.body))
      ok({ id: { text: "Что именно ты считаешь обещанием читателю?" } }, 200)
    } else if (url.endsWith("/" + job)) {
      delayed = () => ok({ id: dilemma }, 200)
    } else {
      requests.push(JSON.parse(opts.body))
      if (fail) reject(new Error("offline"))
      else ok({ id: { id: job } }, 202)
    }
  }
  const start = () => createSession(
    'globalThis.__paradoxReviewUrl="http://127.0.0.1:8766/v2/argument-review";\n' +
    'Object.assign(_creatorStorage,globalThis.__paradoxAiStorage);\n' +
    'Object.assign(_creatorFetch,{fetch:globalThis.__paradoxAiTransport,toJson:x=>x});\n' + bundle,
    { width, height, safeArea: [24, 0, 34, 0] },
  )
  let session = await start()
  async function tap(target, screen) {
    const node = session.find(target)
    assert.ok(node, target + " on " + session.screenName())
    const viewport = session.find("page-scroll").rect
    const y = node.rect.y + node.rect.height / 2
    if (!["passage-back", "back-home"].includes(target) && (y < viewport.y || y > viewport.y + viewport.height)) {
      await session.scroll(y - viewport.y - viewport.height / 2)
    }
    await session.tap(target)
    if (screen) assert.equal(session.screenName(), screen)
  }
  async function createMenu() {
    await tap("open-online", "online")
    await tap("online-create-ai", "ai-create")
  }
  try {
    await createMenu()
    await tap("ai-for-me", "ai-personalization")
    assert.equal(requests.length, 0)
    await tap("ai-no-consent", "ai-generation-request")
    assert.equal(requests[0].personalization, undefined)
    await session.wait(2500)
    const stale = delayed
    await tap("ai-cancel", "ai-create")
    assert.ok(requests.at(-1).cancel)
    stale()
    await session.wait(10)
    assert.equal(session.screenName(), "ai-create")
    fail = true
    await tap("ai-surprise", "ai-generation-request")
    assert.ok(session.find("Сейчас не удаётся связаться с ИИ"))
    fail = false
    await tap("ai-retry", "ai-generation-request")
    assert.equal(session.find("ai-retry"), null)
    await session.wait(2500)
    delayed()
    await session.wait(10)
    assert.equal(session.screenName(), "dilemma")
    assert.equal(session.find("dilemma-title").text, dilemma.title)
    await tap("ai-bookmark", "dilemma")
    await tap("choose-A", "reasoning")
    await session.type("reasoning-input", "Моё рассуждение.")
    await tap("open-review", "argument-review")
    await tap("send-review")
    assert.equal(requests.at(-1).question, content.situation + "\n\n" + content.question)
    await tap("continue-reasoning", "reasoning")
    await tap("reasoning-next", "counter-A")
    await tap("open-reasoning", "other-side")
    await tap("skip-other-side", "outcome")
    await tap("keep-position", "confirmation")
    session.dispose()
    session = await start()
    await createMenu()
    await tap("ai-library-open", "ai-library")
    await tap("ai-bookmark-" + dilemma.id, "ai-bookmark-detail")
    await tap("ai-bookmark-remove", "ai-remove")
    await tap("ai-remove-confirm", "ai-library")
    assert.equal(session.find("ai-bookmark-" + dilemma.id), null)
    await tap("back-home", "home")
    await tap("open-mirror", "mirror")
    await tap("open-history", "history")
    await tap("history-row-0", "history-record")
    assert.ok(session.find(dilemma.title))
    const sent = requests.length
    await tap("answer-again", "dilemma")
    assert.equal(session.find("dilemma-title").text, dilemma.title)
    assert.equal(requests.length, sent)
    console.log(width + "×" + height + ": generation UI, cancel, review context, bookmark, restart, history and repeat")
  } finally { session.dispose() }
}
