import assert from "node:assert/strict"
import { once } from "node:events"
import test from "node:test"
import { createReviewServer } from "../server/argument-review.mjs"
import { duplicateContent, generationRoute, generationSchema, ollamaGeneration, parseGenerationInput } from "../server/dilemma-generation.mjs"
import { createGeneratedLibrary, parseGeneratedContent, parseGeneratedDilemma } from "../src/generatedDilemmas.ts"
import { createPersonalityMemory } from "../src/personalityMemory.ts"
import { createReflectionSession } from "../src/reflection.ts"
import { buildPersonalityProfile } from "../src/personalityProfile.ts"
import { personalizationSummary } from "../src/dilemmaGeneration.ts"

export const fixture = {
  category: "MORALITY", title: "Тишина в маленьком архиве",
  situation: "Школьный архив просит волонтёра восстановить дневник учителя. Родственники согласны на выставку, но одна страница содержит признание, которое автор адресовал только другу.",
  question: "Стоит ли выставлять весь дневник или оставить личную страницу за рамками выставки?",
  positionA: "Выставить дневник целиком, чтобы не подменять свидетельство своей редакцией.",
  positionB: "Закрыть личную страницу, чтобы сохранить доверие человека к адресату.",
  counterToA: "Почему точность выставки важнее обещанного автору уединения?",
  counterToB: "Что зритель сможет понять, если выставка скрывает свидетельство о прошлом?",
  otherSideHintA: "Объясни, когда сокращение документа меняет его смысл.",
  otherSideHintB: "Укажи, почему доступ к оригиналу не делает его публичным.",
}
const request = { mode: "surprise", difficulty: "mixed", recentTopics: [] }
async function mockGeneration(input = request) {
  return ollamaGeneration({ transport: async (_, settings) => {
    const body = JSON.parse(settings.body)
    assert.equal(body.model, "gemma3:12b")
    assert.deepEqual(body.format, generationSchema)
    return Response.json({ done: true, message: { content: JSON.stringify(fixture) } })
  } })(input, AbortSignal.timeout(2000))
}

test("generated content rejects missing, duplicate, malformed and overflowing fields", () => {
  assert.ok(parseGeneratedContent(fixture))
  for (const patch of [{ category: "INVALID" }, { counterToB: undefined }, { positionB: fixture.positionA },
    { title: "я".repeat(81) }, { title: "<b>заголовок</b>" }, { situation: "Прерванная мысль..." }]) {
    assert.equal(parseGeneratedContent({ ...fixture, ...patch }), null)
  }
  assert.ok(duplicateContent(fixture, [{ ...fixture, title: "Другое название" }]))
})

test("generation corrects malformed output once, preserves custom topic and requires personalization consent", async () => {
  assert.equal(parseGenerationInput({ ...request, mode: "personalized" }), null)
  const personal = personalizationSummary([])
  assert.ok(parseGenerationInput({ ...request, mode: "personalized", personalization: personal }))
  assert.equal(parseGenerationInput({ ...request, mode: "personalized", personalization: { ...personal, consent: false } }), null)
  const topic = parseGenerationInput({ ...request, mode: "topic", customTopic: "Дневник" })
  let calls = 0
  const generated = await ollamaGeneration({ transport: async (_, settings) => {
    assert.equal(JSON.parse(JSON.parse(settings.body).messages[1].content).customTopic, "Дневник")
    return Response.json({ done: true, message: { content: ++calls === 1 ? "broken json" : JSON.stringify(fixture) } })
  } })(topic, AbortSignal.timeout(2000))
  assert.equal(calls, 2)
  assert.equal(generated.generationMode, "topic")
  assert.ok(parseGeneratedDilemma(generated))
  assert.equal(generated.philosophy, null)
})

test("server requires auth, owns each job and limits generation", async t => {
  const token = "a".repeat(48)
  const other = "b".repeat(48)
  const result = await mockGeneration()
  const server = createReviewServer(() => null, { clientTokens: [token, other], generate: () => result }).listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => server.close())
  const url = "http://127.0.0.1:" + server.address().port + generationRoute
  const headers = { "Content-Type": "application/json", Authorization: "Bearer " + token }
  const send = options => fetch(url, { method: "POST", body: JSON.stringify(request), ...options })
  assert.equal((await send({ headers: { "Content-Type": "application/json" } })).status, 401)
  const response = await send({ headers })
  assert.equal(response.status, 202)
  const { id } = await response.json()
  assert.equal((await fetch(url + "/" + id, { headers: { Authorization: "Bearer " + other } })).status, 404)
  assert.equal((await (await fetch(url + "/" + id, { headers })).json()).id, result.id)
  for (let i = 0; i < 3; i++) assert.equal((await send({ headers })).status, 202)
  assert.equal((await send({ headers })).status, 429)
})

test("AI passage snapshots survive reload, repeat, and removing bookmarks", async () => {
  const data = new Map()
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key) }
  const dilemma = await mockGeneration()
  const library = createGeneratedLibrary(storage)
  assert.equal(library.save(dilemma).outcome, "added")
  const memory = createPersonalityMemory(storage)
  for (const pick of ["A", "B"]) {
    const session = createReflectionSession(dilemma)
    session.chooseInitial(pick)
    session.reasoning = "Собственный ответ."
    assert.equal(memory.save(session.complete("keep", { skipped: true })).outcome, "added")
  }
  assert.equal(library.remove(dilemma.id).removed, true)
  assert.deepEqual(createGeneratedLibrary(storage).getAll(), [])
  const restored = createPersonalityMemory(storage).getAll()
  assert.equal(restored.length, 2)
  assert.notEqual(restored[0].id, restored[1].id)
  assert.deepEqual(restored.map(entry => entry.generatedDilemma), [dilemma, dilemma])
  const profile = buildPersonalityProfile(restored)
  assert.equal(profile.completedCount, 2)
  assert.equal(profile.uniqueDilemmaCount, 1)
  assert.equal(profile.distribution.flatMap(axis => axis.principles).reduce((sum, p) => sum + p.count, 0), 0)
})
