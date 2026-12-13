import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import { resolve } from "node:path"

const [, , bundlePath, runtime] = process.argv
const bundle = await readFile(bundlePath, "utf8")
const { createSession } = await import(pathToFileURL(resolve(runtime)))
const firstReply = { text: "Ты считаешь форму важной. Второй корабль может выглядеть точно так же." }
const secondReply = { thought: "Теперь важна команда.", counterQuestion: "А если поменяется только капитан?" }
const thirdReply = { text: "Тогда всё зависит от капитана. Остальная команда может смениться." }
const answer = "  Сохранение формы.\nИ функции.  "
const crew = "  Теперь я считаю главным команду.  "
const captain = "Я имею в виду именно капитана."
const qwen = reply => ({ role: "assistant", text: reply.text ?? reply.thought + "\n\n" + reply.counterQuestion })
const user = text => ({ role: "user", text })
const profiles = [
  { width: 320, height: 480, safeArea: [24, 0, 48, 0], safeAreaBars: ["top", "bottom"] },
  { width: 390, height: 844, safeArea: [59, 0, 34, 0] },
]

for (const profile of profiles) {
  const requests = []
  const jobId = "9a178880-5e91-438b-abcd-92d908f54396"
  let polls = 0
  globalThis.__paradoxReviewTest = (url, options) => new Promise((resolve, reject) => {
    if (url === "https://example.test/v2/argument-review/" + jobId) {
      polls++
      resolve(polls === 1 ? { status: 202 } : { status: 200, json: () => firstReply })
      return
    }
    assert.equal(url, "https://example.test/v2/argument-review")
    requests.push({ data: JSON.parse(options.body), resolve, reject })
  })
  const session = await createSession(
    'globalThis.__paradoxReviewUrl = "https://example.test/v2/argument-review";\n' +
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
    await session.type("question-search", "несуществующееслово")
    assert.equal(session.find("online-dilemma-01"), null)
    assert.match(session.find("search-summary").text, /Совпадений нет/)
    await tap("clear-search")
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
    assert.deepEqual(requests[0].data, { question, position, messages: [user(answer)] })
    assert.ok(session.find("review-waiting"))
    assert.equal(session.find("send-review"), null)
    await tap("passage-back", "draft-exit-confirmation")
    await tap("stay-with-draft", "argument-review")
    requests[0].resolve({ status: 200, json: () => firstReply })
    await session.scroll(0)
    assert.equal(session.find("dialogue-message-1"), null)
    await tap("retry-review")
    requests[1].resolve({ status: 202, json: () => ({ id: jobId }) })
    await session.wait(1750)
    assert.equal(polls, 2)
    assert.equal(session.find("dialogue-message-1").text, qwen(firstReply).text)
    await session.type("dialogue-input", crew)
    await tap("dialogue-send")
    const secondInput = { question, position, messages: [user(answer), qwen(firstReply), user(crew)] }
    assert.deepEqual(requests[2].data, secondInput)
    requests[2].reject(new Error("offline"))
    await session.scroll(0)
    assert.match(session.find("review-error").text, /Связь/)
    assert.equal(session.value("dialogue-input"), crew)
    assert.equal(session.find("dialogue-message-1").text, qwen(firstReply).text)
    await tap("retry-review")
    assert.deepEqual(requests[3].data, secondInput)
    requests[3].resolve({ status: 200, json: () => secondReply })
    await session.scroll(0)
    assert.equal(session.find("dialogue-message-3").text, qwen(secondReply).text)
    assert.equal(session.value("dialogue-input"), "")
    await session.type("dialogue-input", captain)
    await tap("dialogue-send")
    assert.deepEqual(requests[4].data.messages, [...secondInput.messages, qwen(secondReply), user(captain)])
    requests[4].resolve({ status: 200, json: () => thirdReply })
    await session.scroll(0)
    assert.equal(session.find("dialogue-message-5").text, qwen(thirdReply).text)
    await tap("dialogue-toggle-history")
    assert.equal(session.find("dialogue-message-0").text, answer)
    await tap("suggest-example")
    assert.match(session.value("dialogue-input"), /пример/)
    assert.equal(requests.length, 5)
    await tap("continue-reasoning", "leave-discussion")
    await tap("keep-reply", "argument-review")
    assert.match(session.value("dialogue-input"), /пример/)
    await tap("dialogue-send")
    requests[5].resolve({ status: 409 })
    await session.scroll(0)
    assert.ok(session.find("restart-review"))
    await tap("restart-review")
    assert.deepEqual(requests[6].data.messages, [user(answer)])
    requests[6].resolve({ status: 200, json: () => firstReply })
    await session.scroll(0)
    assert.match(session.value("dialogue-input"), /пример/)
    await tap("continue-reasoning", "leave-discussion")
    await tap("discard-reply", "reasoning")
    assert.equal(session.value("reasoning-input"), answer)
    const ownFinal = "Мой собственный итог после обсуждения."
    await session.type("reasoning-input", ownFinal)
    await tap("reasoning-next", "other-side")
    await tap("skip-other-side", "outcome")
    await tap("keep-position", "confirmation")
    await tap("passage-back", "online-questions")
    await tap("passage-back", "online")
    await tap("online-classics", "online-questions")
    await session.type("question-search", "КУЧИ парадокс")
    assert.equal(session.find("online-classic-theseus"), null)
    await tap("online-classic-heap", "classic-experiment")
    await session.type("classic-input", answer)
    await tap("open-review", "argument-review")
    assert.equal(session.find("review-position"), null)
    await tap("send-review")
    assert.deepEqual(Object.keys(requests[7].data).sort(), ["messages", "question"])
    assert.match(requests[7].data.question, /Одно зерно/)
    requests[7].resolve({ status: 502 })
    await session.scroll(0)
    assert.match(session.find("review-error").text, /недоступна/)
    await tap("retry-review")
    await tap("passage-back", "draft-exit-confirmation")
    await tap("discard-and-return-online", "online-questions")
    requests[8].resolve({ status: 200, json: () => firstReply })
    await session.scroll(0)
    assert.equal(session.screenName(), "online-questions")
    await tap("online-classic-heap", "classic-experiment")
    assert.equal(session.value("classic-input"), "")
    await session.type("classic-input", answer)
    await tap("classic-next", "classic-follow-up")
    assert.equal(requests.length, 9)
    await tap("classic-save", "classic-confirmation")
    await tap("passage-back", "online-questions")
    await tap("back-home", "home")
    await tap("open-mirror", "mirror")
    assert.match(session.find("classic-count").text, /: 1$/)
    await tap("mirror-classics", "classic-answers")
    await tap("classic-answer-0", "classic-answer")
    await tap("delete-record")
    await tap("passage-back", "classic-answer")
    assert.ok(session.find("delete-record"))
    await tap("delete-record")
    await tap("confirm-delete", "classic-answers")
    assert.equal(session.find("classic-answer-0"), null)
    await tap("passage-back", "mirror")
    assert.match(session.find("classic-count").text, /: 0$/)
    await tap("open-history", "history")
    await tap("history-row-0", "history-record")
    assert.equal(session.find("record-reasoning").text, ownFinal)
    console.log(`${profile.width}×${profile.height}: online review, fallback and navigation passed`)
  } finally {
    session.dispose()
  }
}
