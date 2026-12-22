import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { dilemmas } from "../src/dilemmas.ts"

const [, , bundlePath, headlessPath] = process.argv
assert.ok(bundlePath && headlessPath, "Pass compiled bundle and lecodes-headless dist/headless.js")
const { createSession } = await import(pathToFileURL(resolve(headlessPath)))
const bundle = await readFile(bundlePath, "utf8")
const profiles = [
  { name: "Android 320×480", width: 320, height: 480, safeArea: [24, 0, 48, 0], safeAreaBars: ["top", "bottom"] },
  { name: "iPhone 390×844", width: 390, height: 844, safeArea: [59, 0, 34, 0] },
]
const longTitle = "Остаётся ли прошлое твоим после смены имени?"
const nextCandidates = dilemmas.slice(1)
const longTitleIndex = nextCandidates.findIndex(dilemma => dilemma.title === longTitle)
assert.ok(longTitleIndex >= 0)
const longTitleSample = (longTitleIndex + 0.5) / nextCandidates.length

for (const profile of profiles) {
  const session = await createSession(
    "let homeRandomSamples = [0, 0, " + longTitleSample + "]; Math.random = () => homeRandomSamples.shift() ?? 0;\n" + bundle,
    profile,
  )
  try {
    assert.ok(session.find("open-offline"), "Home should expose the offline mode")
    await session.scroll(170)
    await session.tap("open-offline")
    assert.equal(session.screenName(), "offline")
    const firstPreview = session.find("random-dilemma-title").text
    await session.tap("open-random")
    assert.equal(session.screenName(), "dilemma")
    const firstId = session.find("dilemma-title").text
    assert.equal(firstId, firstPreview)

    await session.tap("passage-back")
    assert.equal(session.screenName(), "offline")
    assert.equal(session.find("К началу"), null)
    const secondPreview = session.find("random-dilemma-title").text
    assert.equal(secondPreview, longTitle)
    const preview = session.find("random-dilemma-title").rect
    const card = session.find("open-random").rect
    assert.ok(preview.x >= card.x + 16)
    assert.ok(preview.x + preview.width <= card.x + card.width - 16)
    assert.ok(preview.y + preview.height <= card.y + card.height - 12)
    if (profile.width === 320) assert.ok(preview.height > 22, "Long preview should wrap")
    await session.tap("open-random")
    const secondId = session.find("dilemma-title").text
    assert.equal(secondId, secondPreview)
    assert.notEqual(secondId, firstId)
    await session.tap("passage-back")
    await session.tap("passage-back")
    assert.equal(session.screenName(), "home")

    assert.equal(session.find("home-ticker"),null)
    await session.scroll(-1500)
    const current = session.find("featured-title").text
    await session.scroll(110)
    await session.tap("featured-change")
    const next = session.find("featured-title").text
    assert.notEqual(current,next)
    await session.tap("featured-start")
    assert.equal(session.find("dilemma-title").text,next)
    await session.tap("passage-back")
    assert.equal(session.screenName(), "home")
    assert.equal(session.find("featured-title").text,next)

    console.log(`${profile.name}: офлайн-режим открывает случайные дилеммы; повторный запуск случайного выбора дал другой вопрос`)
  } finally {
    session.dispose()
  }
}
