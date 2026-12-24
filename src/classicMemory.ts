import { classicExperiments } from "./classicExperiments.ts"
import { newCompletionIdentity } from "./reflection.ts"
import { createVersionedMemory, isObject, isText, isTimestamp, type MemoryStorage } from "./versionedMemory.ts"

export const CLASSIC_MEMORY_KEY = "paradox.classic.answers.v1"

export interface ClassicAnswer {
  readonly id: string
  readonly experimentId: string
  readonly completedAt: string
  readonly answer: string
  readonly addition?: string
}

export function parseAnswer(value: unknown): ClassicAnswer | null {
  if (!isObject(value)) return null
  const { id, experimentId, completedAt, answer, addition } = value
  if (!isText(id) || typeof experimentId !== "string"
    || !classicExperiments.some(item => item.id === experimentId)
    || !isTimestamp(completedAt) || !isText(answer)
    || (addition !== undefined && !isText(addition))) return null
  return {
    id, experimentId, completedAt, answer,
    ...(typeof addition === "string" ? { addition } : {}),
  }
}

export function createClassicAnswer(experimentId: string, answer: string, addition: string): ClassicAnswer | null {
  if (!isText(answer)) return null
  return {
    ...newCompletionIdentity(),
    experimentId,
    answer,
    ...(isText(addition) ? { addition } : {}),
  }
}

export function createClassicMemory(storage: MemoryStorage) {
  return createVersionedMemory(storage, CLASSIC_MEMORY_KEY, parseAnswer)
}
