import type { Category } from "./dilemmas.ts"
import { parseGeneratedDilemma, resolveDilemma, type GeneratedDilemma } from "./generatedDilemmas.ts"
import type { Position } from "./passage.ts"
import { parsePrincipleBoundary, promiseDilemmaId, type PrincipleBoundary } from "./principleBoundary.ts"
import { createVersionedMemory, isObject, isText, isTimestamp, type MemoryStorage } from "./versionedMemory.ts"

export type { MemoryStorage } from "./versionedMemory.ts"

export const MEMORY_KEY = "paradox.personality.memory.v1"

export interface CompletedPassage {
  readonly id: string
  readonly dilemmaId: string
  readonly category: Category
  /** UTC in the format returned by Date.toISOString(). */
  readonly completedAt: string
  readonly initialPosition: Position
  readonly reasoning: string
  readonly otherSideArgument?: string
  readonly skippedOtherSide: boolean
  readonly finalPosition: Position
  readonly principleBoundary?: PrincipleBoundary
  readonly generatedDilemma?: GeneratedDilemma
}

function isPosition(value: unknown): value is Position {
  return value === "A" || value === "B"
}

export function parsePassage(value: unknown): CompletedPassage | null {
  if (!isObject(value)) return null
  const { id, dilemmaId, category, completedAt, initialPosition, reasoning,
    otherSideArgument, skippedOtherSide, finalPosition } = value
  const generated = parseGeneratedDilemma(value.generatedDilemma)
  const dilemma = typeof dilemmaId === "string" ? resolveDilemma(dilemmaId, generated ?? undefined) : undefined
  if (!dilemma || category !== dilemma.category || !isText(id) || !isTimestamp(completedAt)
    || !isPosition(initialPosition) || !isPosition(finalPosition) || !isText(reasoning)
    || typeof skippedOtherSide !== "boolean") return null
  if (skippedOtherSide ? otherSideArgument !== undefined : !isText(otherSideArgument)) return null
  const principleBoundary = dilemma.id === promiseDilemmaId
    ? parsePrincipleBoundary(value.principleBoundary) : undefined

  return {
    id, dilemmaId: dilemma.id, category: dilemma.category, completedAt, initialPosition, reasoning,
    skippedOtherSide, finalPosition,
    ...(typeof otherSideArgument === "string" ? { otherSideArgument } : {}),
    ...(principleBoundary ? { principleBoundary } : {}),
    ...(generated?.id === dilemmaId ? { generatedDilemma: generated } : {}),
  }
}

export function hasRevisedPosition(entry: CompletedPassage): boolean {
  return entry.initialPosition !== entry.finalPosition
}

export function createPersonalityMemory(storage: MemoryStorage) {
  const memory = createVersionedMemory(storage, MEMORY_KEY, parsePassage)
  return {
    get loadStatus() { return memory.loadStatus },
    get persistence() { return memory.persistence },
    getAll: memory.getAll,
    save: memory.save,
    reload: memory.reload,
    savePrincipleBoundary(id: string, value: PrincipleBoundary) {
      const principleBoundary = parsePrincipleBoundary(value)
      return memory.update(id, entry => entry.dilemmaId === promiseDilemmaId && principleBoundary
        ? { ...entry, principleBoundary } : null)
    },
    remove: memory.remove,
    clear: memory.clear,
    getByCategory: (category: Category) => memory.getAll().filter(entry => entry.category === category),
    getDilemmaHistory: (dilemmaId: string) => memory.getAll()
      .filter(entry => entry.dilemmaId === dilemmaId)
      .sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt)),
  }
}
