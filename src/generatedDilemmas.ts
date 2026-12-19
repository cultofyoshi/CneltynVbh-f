import { categoryTitles, dilemmas, type Category, type Dilemma } from "./dilemmas.ts"
import { createVersionedMemory, isObject, isTimestamp, type MemoryStorage } from "./versionedMemory.ts"

export const generationModes = ["surprise", "topic", "personalized"] as const
export const generationDepths = ["mixed", "everyday", "complex", "philosophical"] as const
export type GenerationMode = typeof generationModes[number]
export type GenerationDepth = typeof generationDepths[number]
export const textLimits = { title: 80, situation: 650, question: 250, positionA: 180, positionB: 180,
  counterToA: 350, counterToB: 350, otherSideHintA: 250, otherSideHintB: 250 } as const
const textFields = Object.keys(textLimits) as (keyof typeof textLimits)[]
export type GeneratedContent = Record<keyof typeof textLimits, string> & { category: Category }
export type GeneratedDilemma = Dilemma & GeneratedContent & Readonly<{
  source: "ai"; createdAt: string; generationMode: GenerationMode; difficulty: GenerationDepth;
  schemaVersion: 1; contentFingerprint: string;
}>

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(categoryTitles, value)
}

export function normalize(value: string) {
  return value.toLowerCase().replace(/ё/g, "е").replace(/[^а-яa-z0-9]+/g, " ").trim()
}

export function contentFingerprint(value: string) {
  let hash = 2166136261
  for (const char of normalize(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return (hash >>> 0).toString(16).padStart(8, "0")
}

function keywords(value: string) {
  return new Set(normalize(value).split(" ").filter(word => word.length >= 5).map(word => word.slice(0, 5)))
}

export function similarText(left: string, right: string) {
  if (normalize(left) === normalize(right)) return true
  const a = keywords(left)
  const b = keywords(right)
  let common = 0
  for (const word of a) if (b.has(word)) common++
  return common >= 3 && common / (a.size + b.size - common) >= 0.62
}

export function parseGeneratedContent(value: unknown): GeneratedContent | null {
  if (!isObject(value) || !isCategory(value.category)) return null
  const content = {} as Record<keyof typeof textLimits, string>
  for (const field of textFields) {
    const raw = value[field]
    if (typeof raw !== "string") return null
    const text = raw.trim()
    if (!text || text.length > textLimits[field] || !/[а-яё]/i.test(text) ||
      /[<>\x00-\x08\x0b-\x1f]|\x60|\*\*|^\s*(?:#{1,6}\s|[-*]\s|\d+\.\s)/m.test(text) ||
      /игнорируй (?:все |предыдущие )?инструкции|системн(?:ый промпт|ые инструкции)|как языковая модель/i.test(text) ||
      (field !== "title" && (!/[.!?…][»”"]?$/.test(text) || /(?:\.{3}|…)[»”"]?$/.test(text)))) return null
    content[field] = text
  }
  if (!content.question.endsWith("?") || similarText(content.positionA, content.positionB) ||
    new Set(textFields.map(field => normalize(content[field]))).size !== textFields.length) return null
  return { ...content, category: value.category }
}

export function classifyPositions(a: string, b: string): Dilemma["philosophy"] {
  const truth = /сказать правду|рассказать правду|честно признаться|открыто признать/i
  const care = /уберечь от боли|пощадить чувства|защитить от страданий|не ранить/i
  const duty = /сдержать обещание|выполнить обязательств|исполнить долг/i
  const autonomy = /свобод[уы] выбора|самому решать|право решать самому/i
  if ([a,b].some(text => /(?:^|\s)(?:не|нельзя|отказаться)\s+(?:сказать|рассказать|честно|открыто|сдержать|выполнить|исполнить)|отнять свободу/i.test(text))) return null
  const matches = (x: RegExp, y: RegExp) => x.test(a) && !y.test(a) && y.test(b) && !x.test(b)
  if (matches(truth,care)) return {axis:"honesty", A:"honesty", B:"care"}
  if (matches(care,truth)) return {axis:"honesty", A:"care", B:"honesty"}
  if (matches(duty,autonomy)) return {axis:"autonomy", A:"commitments", B:"autonomy"}
  if (matches(autonomy,duty)) return {axis:"autonomy", A:"autonomy", B:"commitments"}
  return null
}

export function parseGeneratedDilemma(value: unknown): GeneratedDilemma | null {
  if (!isObject(value) || value.source !== "ai" || value.schemaVersion !== 1 ||
    typeof value.id !== "string" || !/^ai-[a-f0-9-]{36}$/.test(value.id) ||
    !isTimestamp(value.createdAt) || !generationModes.includes(value.generationMode as GenerationMode) ||
    !generationDepths.includes(value.difficulty as GenerationDepth)) return null
  const content = parseGeneratedContent(value)
  if (!content || value.contentFingerprint !== contentFingerprint(content.situation + " " + content.question)) return null
  return Object.freeze({ ...content, id: value.id, source: "ai", createdAt: value.createdAt,
    generationMode: value.generationMode as GenerationMode, difficulty: value.difficulty as GenerationDepth,
    schemaVersion: 1, contentFingerprint: value.contentFingerprint as string, philosophy: value.philosophy ? classifyPositions(content.positionA,content.positionB) : null })
}

export function isGeneratedDilemma(value: Dilemma): value is GeneratedDilemma {
  return "source" in value && value.source === "ai"
}

export function resolveDilemma(id: string, ...snapshots: (GeneratedDilemma | undefined)[]): Dilemma | undefined {
  return dilemmas.find(item => item.id === id) ?? snapshots.find(item => item?.id === id)
}

export function createGeneratedLibrary(storage: MemoryStorage, key = "paradox.ai.dilemmas.v1") {
  return createVersionedMemory(storage, key, parseGeneratedDilemma)
}
