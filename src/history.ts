export function newestPassages<T extends { completedAt: string }>(entries: readonly T[]): T[] {
  // The container appends new records, so later inserts win timestamp ties.
  return [...entries].reverse().sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
}

export function reasoningPreview(reasoning: string): string {
  const characters = Array.from(reasoning.trim().replace(/\s+/g, " "))
  return characters.length > 96 ? characters.slice(0, 95).join("").trimEnd() + "…" : characters.join("")
}
