import { dilemmas, type Category } from "./dilemmas.ts"
import type { Position } from "./passage.ts"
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
}

function isPosition(value: unknown): value is Position {
  return value === "A" || value === "B"
}

function parsePassage(value: unknown): CompletedPassage | null {
  if (!isObject(value)) return null
  const { id, dilemmaId, category, completedAt, initialPosition, reasoning,
    otherSideArgument, skippedOtherSide, finalPosition } = value
  const dilemma = dilemmas.find(item => item.id === dilemmaId)
  if (!dilemma || category !== dilemma.category || !isText(id) || !isTimestamp(completedAt)
    || !isPosition(initialPosition) || !isPosition(finalPosition) || !isText(reasoning)
    || typeof skippedOtherSide !== "boolean") return null
  if (skippedOtherSide ? otherSideArgument !== undefined : !isText(otherSideArgument)) return null

  return {
    id, dilemmaId: dilemma.id, category: dilemma.category, completedAt, initialPosition, reasoning,
    skippedOtherSide, finalPosition,
    ...(typeof otherSideArgument === "string" ? { otherSideArgument } : {}),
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
    remove: memory.remove,
    clear: memory.clear,
    getByCategory: (category: Category) => memory.getAll().filter(entry => entry.category === category),
    getDilemmaHistory: (dilemmaId: string) => memory.getAll()
      .filter(entry => entry.dilemmaId === dilemmaId)
      .sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt)),
  }
}
