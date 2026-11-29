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
  const session = await createSession("let homeRandomSamples = [1 / 21, 0]; Math.random = () => homeRandomSamples.shift() ?? 0;\n" + bundle, profile)
  try {
    const label = session.find("random-dilemma-title")
    assert.equal(label.text, "Кому принадлежат твои обещания?")
    assert.ok(label.rect.height >= 22, "Prompt subtitle should be visible")
    const labelHeight = label.rect.height
    const buttonHeight = session.find("open-random").rect.height
    assert.ok(buttonHeight >= 88, "Random action must grow from its minimum height when needed")
    const firstLabel = label.text
    await session.tap("open-random")
    assert.equal(session.screenName(), "dilemma")
    assert.equal(session.find("dilemma-title").text, firstLabel)

    await session.tap("back-home")
    const nextLabel = session.find("random-dilemma-title").text
    assert.notEqual(nextLabel, firstLabel)
    await session.tap("open-random")
    assert.equal(session.find("dilemma-title").text, nextLabel)

    console.log(`${profile.name}: подпись совпадает с дилеммой, после возврата меняется; текст ${labelHeight}px, кнопка ${buttonHeight}px`)
  } finally {
    session.dispose()
  }
}
