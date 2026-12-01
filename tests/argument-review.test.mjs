import assert from "node:assert/strict"
import { once } from "node:events"
import test from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { createReviewServer, openAIReview } from "../server/argument-review.mjs"
import { parseArgumentReview } from "../src/argumentReview.ts"

const review = { strongPoint: "Указан критерий.", assumption: "Критерий устойчив.", counterQuestion: "Когда он перестаёт работать?" }
const input = { question: "Что остаётся тем же?", answer: "  Форма.\nИ связи.  " }

async function serve(t, implementation, options) {
  const server = createReviewServer(implementation, options).listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => server.close())
  const url = `http://127.0.0.1:${server.address().port}/v1/argument-review`
  return (payload = input) => fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  })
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
  assert.equal((await post({ ...input, answer: "  " })).status, 400)
  assert.equal((await post({ ...input, answer: "x".repeat(33_000) })).status, 413)
  for (let i = 0; i < 5; i++) {
    const response = await post({ ...input, position: "А" })
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), review)
  }
  assert.equal((await post({ ...input, position: "А" })).status, 429)
  time += 60_000
  assert.equal((await post({ ...input, position: "А" })).status, 200)
  assert.equal(count, 6)
})

test("review server handles failed, malformed, and timed-out model calls", async t => {
  const post = await serve(t, (payload, signal) => {
    if (payload.answer === "invalid") return { strongPoint: "Есть ответ", raw: "лишнее поле" }
    if (payload.answer === "slow") return delay(1_000, review, { signal })
    throw new Error("model failed")
  }, { timeoutMs: 40 })
  assert.equal((await post()).status, 502)
  assert.equal((await post({ ...input, answer: "invalid" })).status, 502)
  assert.equal((await post({ ...input, answer: "slow" })).status, 504)
  assert.equal(parseArgumentReview({ ...review, assumption: " ".repeat(20) }), null)
  assert.equal(parseArgumentReview({ ...review, assumption: "x".repeat(421) }), null)
})

test("OpenAI adapter uses structured outputs with storage disabled", async () => {
  const call = openAIReview({ apiKey: "test-placeholder", model: "test-model", transport: async (url, options) => {
    assert.equal(url, "https://api.openai.com/v1/responses")
    const body = JSON.parse(options.body)
    assert.equal(body.store, false)
    assert.equal(body.text.format.strict, true)
    assert.deepEqual(body.text.format.schema.required, ["strongPoint", "assumption", "counterQuestion"])
    assert.deepEqual(JSON.parse(body.input), input)
    return Response.json({ status: "completed", output: [{ type: "message", content: [
      { type: "output_text", text: JSON.stringify(review) },
    ] }] })
  } })
  assert.deepEqual(await call(input), review)
})
