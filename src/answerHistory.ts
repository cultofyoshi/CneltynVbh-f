import type { ClassicAnswer } from "./classicMemory.ts"
import type { Position } from "./passage.ts"
import type { CompletedPassage } from "./personalityMemory.ts"

export function chronologicalAttempts<T extends { completedAt: string }>(entries: readonly T[]): T[] {
  // Stable sort preserves insertion order if two timestamps are equal.
  return [...entries].sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt))
}

function groupByQuestion<T extends { completedAt: string }>(entries: readonly T[], key: (entry: T) => string) {
  const groups = new Map<string, T[]>()
  for (const entry of chronologicalAttempts(entries)) {
    const id = key(entry)
    const attempts = groups.get(id)
    if (attempts) attempts.push(entry)
    else groups.set(id, [entry])
  }
  return [...groups].map(([id, attempts]) => ({
    id,
    count: attempts.length,
    lastAnsweredAt: attempts[attempts.length - 1].completedAt,
  })).sort((a, b) => Date.parse(b.lastAnsweredAt) - Date.parse(a.lastAnsweredAt))
}

export function groupAnswerHistory(passages: readonly CompletedPassage[], classics: readonly ClassicAnswer[]) {
  return {
    dilemmas: groupByQuestion(passages, entry => entry.dilemmaId),
    classics: groupByQuestion(classics, entry => entry.experimentId),
  }
}

export function positionComparison(previous: Position, current: Position): string {
  return previous === current
    ? "Итоговая позиция осталась прежней"
    : previous === "A" ? "Итоговая позиция изменилась с А на Б" : "Итоговая позиция изменилась с Б на А"
}
