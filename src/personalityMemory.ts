import { dilemmas, type Category } from "./dilemmas.ts"
import type { Position } from "./passage.ts"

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

export interface MemoryStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

type LoadStatus = "empty" | "loaded" | "invalid" | "unavailable"
type Persistence = "accepted" | "session-only"
type SaveResult =
  | { outcome: "added" | "duplicate"; persistence: Persistence }
  | { outcome: "invalid" }

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0
}

function isPosition(value: unknown): value is Position {
  return value === "A" || value === "B"
}

function isTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false
  const timestamp = new Date(value)
  return Number.isFinite(timestamp.getTime()) && timestamp.toISOString() === value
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

function decode(raw: string): CompletedPassage[] | null {
  try {
    const container: unknown = JSON.parse(raw)
    if (!isObject(container) || container.version !== 1 || !Array.isArray(container.entries)) return null
    const entries: CompletedPassage[] = []
    const ids = new Set<string>()
    for (const value of container.entries) {
      const entry = parsePassage(value)
      if (!entry || ids.has(entry.id)) return null
      ids.add(entry.id)
      entries.push(entry)
    }
    return entries
  } catch {
    return null
  }
}

export function hasRevisedPosition(entry: CompletedPassage): boolean {
  return entry.initialPosition !== entry.finalPosition
}

export function createPersonalityMemory(storage: MemoryStorage) {
  let entries: CompletedPassage[] = []
  let loadStatus: LoadStatus = "empty"
  try {
    const raw = storage.getItem(MEMORY_KEY)
    if (raw !== null) {
      const loaded = decode(raw)
      if (loaded) {
        entries = loaded
        loadStatus = "loaded"
      } else {
        loadStatus = "invalid"
      }
    }
  } catch {
    loadStatus = "unavailable"
  }

  // Preserve unreadable data until the user intentionally clears the store.
  let canOverwrite = loadStatus === "loaded" || loadStatus === "empty"
  let persistence: Persistence = canOverwrite ? "accepted" : "session-only"

  function persist(): Persistence {
    if (!canOverwrite) return "session-only"
    try {
      const raw = JSON.stringify({ version: 1, entries })
      storage.setItem(MEMORY_KEY, raw)
      persistence = storage.getItem(MEMORY_KEY) === raw ? "accepted" : "session-only"
    } catch {
      persistence = "session-only"
    }
    return persistence
  }

  function copies(source: readonly CompletedPassage[]): CompletedPassage[] {
    return source.map(entry => ({ ...entry }))
  }

  return {
    loadStatus,
    get persistence() { return persistence },
    getAll: () => copies(entries),
    getByCategory: (category: Category) => copies(entries.filter(entry => entry.category === category)),
    getDilemmaHistory: (dilemmaId: string) => copies(entries
      .filter(entry => entry.dilemmaId === dilemmaId)
      .sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt))),
    save(entry: CompletedPassage): SaveResult {
      const validated = parsePassage(entry)
      if (!validated) return { outcome: "invalid" }
      if (entries.some(item => item.id === validated.id)) {
        return { outcome: "duplicate", persistence: persistence === "session-only" ? persist() : persistence }
      }
      entries = [...entries, validated]
      return { outcome: "added", persistence: persist() }
    },
    remove(id: string) {
      const remaining = entries.filter(entry => entry.id !== id)
      const removed = remaining.length !== entries.length
      entries = remaining
      return { removed, persistence: removed || persistence === "session-only" ? persist() : persistence }
    },
    clear(): Persistence {
      entries = []
      try {
        storage.removeItem(MEMORY_KEY)
        canOverwrite = storage.getItem(MEMORY_KEY) === null
      } catch {
        canOverwrite = false
      }
      persistence = canOverwrite ? "accepted" : "session-only"
      return persistence
    },
  }
}
