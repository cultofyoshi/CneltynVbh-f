import assert from "node:assert/strict"
import { once } from "node:events"
import test from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { createReviewServer, ollamaReview, dialoguePlan, compactReply } from "../server/argument-review.mjs"
import { parseQwenReply } from "../src/argumentReview.ts"

test("dialogue follows the latest intention and keeps complete sentences", () => {
  const request = { ...input, question: "Корабль Тесея", messages: [{ role: "user", text: "Его история продолжается" }] }
  assert.match(dialoguePlan(request).scene, /второй/)
  assert.equal(dialoguePlan({ ...request, messages: withReply("Что выбрать для соуса?").messages }).scene, undefined)
  assert.equal(compactReply("Это *пример* и **мысль**, 2 * 3 * 4."), "Это пример и мысль, 2 * 3 * 4.")
  assert.match(dialoguePlan(withReply("Какое слабое место стоит прояснить?")).task, /толкования/)
  const sentence = "Этот пример оставляет место для двух разных решений."
  assert.equal(compactReply(sentence + " " + "а".repeat(500)), sentence)
  assert.equal(compactReply("б".repeat(500)), "")
  assert.equal(compactReply("  Коротко. "), "Коротко.")
})

const review = { thought: "Ты выбираешь форму.", counterQuestion: "Когда этот критерий перестаёт работать?" }
const input = { question: "Что остаётся тем же?", messages: [{ role: "user", text: "  Форма.\nИ связи.  " }] }
const withReply = text => ({ ...input, messages: [...input.messages,
  { role: "assistant", text: review.thought + "\n\n" + review.counterQuestion }, { role: "user", text }] })

async function serve(t, implementation, options) {
  const server = createReviewServer(implementation, { allowLocal: true, ...options }).listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => server.close())
  const url = `http://127.0.0.1:${server.address().port}/v2/argument-review`
  return async (payload = input, headers = {}) => {
    let response = await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(payload),
    })
    if (response.status !== 202) return response
    const { id } = await response.json()
    assert.match(id, /^[a-f0-9-]{36}$/)
    do {
      await delay(15)
      response = await fetch(url + "/" + id)
      if (response.status === 202) await response.body.cancel()
    } while (response.status === 202)
    return response
  }
}

test("review server preserves only the consented fields and applies the per-IP limit", async t => {
  let time = 0
  let count = 0
  const post = await serve(t, payload => {
    assert.deepEqual(payload, { ...input, position: "А" })
    count++
    return review
  }, { now: () => time })
  assert.equal((await post({ ...input, history: [] })).status, 400)
  assert.equal((await post({ ...input, messages: [{ role: "user", text: "  " }] })).status, 400)
  assert.equal((await post({ ...input, messages: [{ role: "system", text: "text" }] })).status, 400)
  assert.equal((await post({ ...input, messages: [{ role: "user", text: "x".repeat(70_000) }] })).status, 413)
  time += 60_000
  for (let i = 0; i < 12; i++) {
    const response = await post({ ...input, position: "А" })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), review)
  }
  assert.equal((await post({ ...input, position: "А" })).status, 429)
  time += 60_000
  assert.equal((await post({ ...input, position: "А" })).status, 200)
  assert.equal(count, 13)
})

test("review server handles failed, malformed, and timed-out model calls", async t => {
  const post = await serve(t, (payload, signal) => {
    const text = payload.messages.at(-1).text
    if (text === "invalid") return { thought: "Есть ответ", raw: "лишнее поле" }
    if (text === "slow") return delay(1_000, review, { signal })
    if (text === "fail") throw new Error("model failed")
    return review
  }, { timeoutMs: 40 })
  assert.equal((await post({ ...input, messages: [{ role: "user", text: "fail" }] })).status, 502)
  assert.equal((await post()).status, 200)
  assert.equal((await post(withReply("invalid"))).status, 502)
  assert.equal((await post(withReply("slow"))).status, 504)
  assert.equal(parseQwenReply({ ...review, thought: " ".repeat(20) }), null)
  assert.equal(parseQwenReply({ ...review, counterQuestion: "Один? Или другой?" }), null)
})

test("Ollama receives the original context and every user and Qwen message in order", async () => {
  const conversation = { ...withReply("Уточняю: важны связи."), position: "А" }
  const call = ollamaReview({ model: "test-model", transport: async (url, options) => {
    assert.equal(url.href, "http://127.0.0.1:11434/api/chat")
    const body = JSON.parse(options.body)
    assert.equal(body.stream, false)
    assert.deepEqual(body.format.required, ["thought", "counterQuestion"])
    assert.deepEqual(JSON.parse(body.messages[1].content),
      { question: input.question, position: "А", argument: input.messages[0].text })
    assert.deepEqual(body.messages.slice(2), conversation.messages.slice(1).map(({ role, text }) => ({ role, content: text })))
    return Response.json({ done: true, message: { content: JSON.stringify(review) } })
  } })
  assert.deepEqual(await call(conversation), review)
})

test("protected API checks credentials, job ownership and dialogue provenance", async t => {
  const tokens = ["a".repeat(32), "b".repeat(32)]
  const server = createReviewServer(() => review, { clientTokens: tokens }).listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => server.close())
  const url = `http://127.0.0.1:${server.address().port}/v2/argument-review`
  const headers = token => ({ ...(token ? { Authorization: "Bearer " + token } : {}), "Content-Type": "application/json" })
  const post = (payload, token) => fetch(url, { method: "POST", headers: headers(token), body: JSON.stringify(payload) })
  assert.equal((await post(input)).status, 401)
  assert.equal((await post(input, "c".repeat(32))).status, 401)
  const submitted = await post(input, tokens[0])
  assert.equal(submitted.status, 202)
  const { id } = await submitted.json()
  assert.equal((await fetch(url + "/" + id, { headers: headers(tokens[1]) })).status, 404)
  assert.equal((await fetch(url + "/" + id)).status, 401)
  assert.equal((await fetch(url + "/" + id, { headers: headers(tokens[0]) })).status, 200)
  assert.equal((await post(withReply("Уточнение"), tokens[1])).status, 409)
  assert.equal((await post(withReply("Уточнение"), tokens[0])).status, 202)
})
test("text format accepts a statement and preserves it in the next turn", async t => {
  const answer = { text: "The condition changes the cost of the promise." }
  const headers = { "X-Paradox-Reply-Format": "text" }
  const post = await serve(t, (_payload, _signal, plainText) => plainText ? answer : review)
  assert.deepEqual(await (await post(input, headers)).json(), answer)
  assert.deepEqual(await (await post(input)).json(), review)
  const next = { ...input, messages: [...input.messages,
    { role: "assistant", text: answer.text }, { role: "user", text: "Give an example." }] }
  assert.deepEqual(await (await post(next, headers)).json(), answer)
})

test("text dialogue keeps the latest user request in context and uses one model call", async () => {
  const followup = withReply("Give me a different example.")
  let calls = 0
  const answer = { text: "Two identical boats may have different histories." }
  const run = ollamaReview({ transport: async (_url, options) => {
    calls++
    const body = JSON.parse(options.body)
    assert.equal(body.format, undefined)
    assert.equal(body.messages[1].role, "user")
    assert.equal(body.messages[1].content.split("\nМоя реплика:\n").at(-1), input.messages[0].text)
    assert.equal(body.messages.at(-1).role, "user")
    assert.equal(body.messages.at(-1).content.split("\n\nЗадача собеседника:")[0], "Give me a different example.")
    assert.match(body.messages.at(-1).content, /Задача собеседника/)
    assert.deepEqual(body.messages.at(-2), {
      role: "assistant", content: review.thought + "\n\n" + review.counterQuestion,
    })
    return Response.json({ done: true, message: { content: answer.text } })
  } })
  assert.deepEqual(await run(followup, undefined, true), answer)
  assert.equal(calls, 1)
})
