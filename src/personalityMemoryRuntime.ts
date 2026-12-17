import { createPersonalityMemory } from "./personalityMemory.ts"

import { createClassicMemory } from "./classicMemory.ts"
import { createGeneratedLibrary } from "./generatedDilemmas.ts"
import type { MemoryStorage } from "./versionedMemory.ts"

const storage: MemoryStorage = {
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: key => localStorage.removeItem(key),
}

export const personalityMemory = createPersonalityMemory(storage)
export const classicMemory = createClassicMemory(storage)
export const generatedLibrary = createGeneratedLibrary(storage)
export const recentGenerated = createGeneratedLibrary(storage, "paradox.ai.recent.v1")
