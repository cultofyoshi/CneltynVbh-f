import { createPersonalityMemory } from "./personalityMemory.ts"

export const personalityMemory = createPersonalityMemory({
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: key => localStorage.removeItem(key),
})
