import { randomBytes } from "node:crypto"
import { once } from "node:events"
import { readFile, writeFile } from "node:fs/promises"
import { setTimeout as delay } from "node:timers/promises"
import { createReviewServer } from "../server/argument-review.mjs"
import { generationRoute, ollamaGeneration } from "../server/dilemma-generation.mjs"

const requested = Number(process.argv[2] ?? "20")
if (!Number.isInteger(requested) || requested < 1 || requested > 50) throw Error("Use a sample count between 1 and 50")
const output = process.argv[3] ?? "dist/ai-dilemma-quality-1.5.0.json"
const token = randomBytes(24).toString("hex")
const headers = { "Content-Type": "application/json", Authorization: "Bearer " + token }
const server = createReviewServer(async () => null, {
  clientTokens: [token], generate: ollamaGeneration({ baseUrl: process.env.OLLAMA_HOST }),
}).listen(0, "127.0.0.1")
await once(server, "listening")
const endpoint = "http://127.0.0.1:" + server.address().port + generationRoute
const samples = [
  { mode: "surprise", difficulty: "mixed" },
  { mode: "topic", category: "MORALITY", difficulty: "everyday" },
  { mode: "topic", customTopic: "Бессмертие", difficulty: "philosophical" },
  { mode: "personalized", difficulty: "complex", personalization: {
    consent: true, completed: 8, revisions: 2, rareCategories: ["TECHNOLOGY"],
    preferences: [{ axis: "honesty", principle: "honesty" }],
  } },
]
const rows = await readFile(output, "utf8").then(JSON.parse, error => {
  if (error.code !== "ENOENT") throw error
  return []
})
try {
  for (let i = rows.length; i < requested + 8 && rows.filter(row => row.result).length < requested; i++) {
    const input = samples[i % samples.length]
    const start = Date.now()
    const recentTopics = rows.filter(row => row.result).slice(-10).map(({ result }) => ({
      title: result.title, question: result.question, fingerprint: result.contentFingerprint,
    }))
    let response = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify({ ...input, recentTopics }) })
    if (response.status === 202) {
      const { id } = await response.json()
      do {
        await delay(2500)
        response = await fetch(endpoint + "/" + id, { headers })
        if (response.status === 202) await response.body.cancel()
      } while (response.status === 202)
    }
    const result = response.ok ? await response.json() : null
    const row = { mode: input.mode, ms: Date.now() - start, status: response.status, result }
    rows.push(row)
    await writeFile(output, JSON.stringify(rows, null, 2))
    console.log(rows.length, row.status, row.ms, result?.title ?? "no result")
  }
} finally {
  server.close()
}
