import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

const [, , bundlePath, headlessPath] = process.argv
assert.ok(bundlePath && headlessPath, "Pass compiled bundle and lecodes-headless dist/headless.js")
const { createSession } = await import(pathToFileURL(resolve(headlessPath)))
const bundle = await readFile(bundlePath, "utf8")
const profiles = [
  { name: "Android 320×480", width: 320, height: 480, safeArea: [24, 0, 48, 0], safeAreaBars: ["top", "bottom"] },
  { name: "iPhone 390×844", width: 390, height: 844, safeArea: [59, 0, 34, 0] },
]

for (const profile of profiles) {
  const session = await createSession("let homeRandomSamples = [0, 0.5]; Math.random = () => homeRandomSamples.shift() ?? 0;\n" + bundle, profile)
  try {
    assert.ok(session.find("open-offline"), "Home should expose the offline mode")
    await session.tap("open-offline")
    assert.equal(session.screenName(), "offline")
    const firstPreview = session.find("random-dilemma-title").text
    await session.tap("open-random")
    assert.equal(session.screenName(), "dilemma")
    const firstId = session.find("dilemma-title").text
    assert.equal(firstId, firstPreview)

    await session.tap("back-home")
    await session.tap("open-offline")
    const secondPreview = session.find("random-dilemma-title").text
    await session.tap("open-random")
    const secondId = session.find("dilemma-title").text
    assert.equal(secondId, secondPreview)
    assert.notEqual(secondId, firstId)

    console.log(`${profile.name}: офлайн-режим открывает случайные дилеммы; повторный запуск случайного выбора дал другой вопрос`)
  } finally {
    session.dispose()
  }
}
