import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import { resolve } from "node:path"

const [, , bundlePath, runtime] = process.argv
const bundle = await readFile(bundlePath, "utf8")
const { createSession } = await import(pathToFileURL(resolve(runtime)))
const result = { strongPoint: "Сильный довод теста.", assumption: "Допущение теста.", counterQuestion: "Почему?" }
const answer = "  Сохранение формы.\nИ функции.  "
const profiles = [
  { width: 320, height: 480, safeArea: [24, 0, 48, 0], safeAreaBars: ["top", "bottom"] },
  { width: 390, height: 844, safeArea: [59, 0, 34, 0] },
]

for (const profile of profiles) {
  const requests = []
  globalThis.__paradoxReviewTest = (url, options) => new Promise((resolve, reject) => {
    assert.equal(url, "https://example.test/v1/argument-review")
    requests.push({ data: JSON.parse(options.body), resolve, reject })
  })
  const session = await createSession(
    'globalThis.__paradoxReviewUrl = "https://example.test/v1/argument-review";\n' +
    'Object.assign(_creatorFetch, { fetch: (url, opts, ok, fail) => ' +
      'globalThis.__paradoxReviewTest(url, opts).then(result => ok({ id: result.json?.() }, result.status), fail), ' +
      'toJson: value => value });\n' + bundle, profile,
  )
  try {
    async function tap(target, screen) {
      const { rect } = session.find(target)
      const viewport = session.find("page-scroll").rect
      const center = rect.y + rect.height / 2
      if (!["passage-back", "back-home"].includes(target) &&
          (center < viewport.y || center >= viewport.y + viewport.height)) {
        await session.scroll(center - viewport.y - viewport.height / 2)
      }
      await session.tap(target)
      if (screen) assert.equal(session.screenName(), screen)
    }

    await tap("open-online", "online")
    await tap("online-dilemmas", "online-questions")
    await tap("online-dilemma-01", "dilemma")
    await tap("choose-A", "counter-A")
    await tap("open-reasoning", "reasoning")
    await session.type("reasoning-input", answer)
    await tap("open-review", "argument-review")
    assert.equal(requests.length, 0)
    assert.equal(session.find("review-answer").text, answer)
    const question = session.find("review-question").text
    const position = session.find("review-position").text
    await tap("send-review")
    assert.deepEqual(requests[0].data, { question, position, answer })
    assert.ok(session.find("review-waiting"))
    assert.equal(session.find("send-review"), null)
    await tap("passage-back", "draft-exit-confirmation")
    await tap("stay-with-draft", "argument-review")
    requests[0].resolve({ status: 200, json: () => result })
    await session.scroll(0)
    assert.equal(session.find("review-strong-point"), null)
    await tap("send-review")
    requests[1].resolve({ status: 200, json: () => result })
    await session.scroll(0)
    for (const id of ["strong-point", "assumption", "counter-question"]) assert.ok(session.find("review-" + id))
    await tap("continue-reasoning", "reasoning")
    assert.equal(session.value("reasoning-input"), answer)
    await tap("reasoning-next", "other-side")
    await tap("skip-other-side", "outcome")
    await tap("keep-position", "confirmation")
    await tap("passage-back", "online-questions")
    await tap("passage-back", "online")
    await tap("online-classics", "online-questions")
    await tap("online-classic-heap", "classic-experiment")
    await session.type("classic-input", answer)
    await tap("open-review", "argument-review")
    assert.equal(session.find("review-position"), null)
    await tap("send-review")
    assert.deepEqual(Object.keys(requests[2].data).sort(), ["answer", "question"])
    requests[2].reject(new Error("offline"))
    await session.scroll(0)
    assert.match(session.find("review-error").text, /подключиться/)
    await tap("retry-review")
    requests[3].resolve({ status: 502 })
    await session.scroll(0)
    assert.match(session.find("review-error").text, /Сервис/)
    await tap("retry-review")
    await tap("passage-back", "draft-exit-confirmation")
    await tap("discard-and-return-online", "online-questions")
    requests[4].resolve({ status: 200, json: () => result })
    await session.scroll(0)
    assert.equal(session.screenName(), "online-questions")
    await tap("online-classic-heap", "classic-experiment")
    assert.equal(session.value("classic-input"), "")
    await session.type("classic-input", answer)
    await tap("classic-next", "classic-follow-up")
    assert.equal(requests.length, 5)
    await tap("classic-save", "classic-confirmation")
    await tap("passage-back", "online-questions")
    console.log(`${profile.width}×${profile.height}: online review, fallback and navigation passed`)
  } finally {
    session.dispose()
  }
}
