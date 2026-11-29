import { dilemmas, type Category, type Dilemma } from "./dilemmas.ts"

export type Position = "A" | "B"

export interface Passage {
  readonly dilemmaId: string
  readonly position: Position | null
}

export function pickDilemma(sample: number, category?: Category): Dilemma {
  const candidates = category ? dilemmas.filter(dilemma => dilemma.category === category) : dilemmas
  return candidates[Math.floor(sample * candidates.length)]
}

export function pickDifferentDilemma(sample: number, previousId: string): Dilemma {
  const alternatives = dilemmas.filter(dilemma => dilemma.id !== previousId)
  return alternatives.length > 0
    ? alternatives[Math.floor(sample * alternatives.length)]
    : pickDilemma(sample)
}

/** Creates independent shuffled cycles for category entry. The random source is injectable for tests. */
export function createCategoryDilemmaPicker(
  random: () => number = Math.random,
  catalog: readonly Dilemma[] = dilemmas,
): (category: Category) => Dilemma {
  const cycles = new Map<Category, { order: Dilemma[]; index: number; lastId?: string }>()

  function shuffled(entries: readonly Dilemma[], previousId?: string): Dilemma[] {
    const result = [...entries]
    for (let index = result.length - 1; index > 0; index--) {
      const sample = Math.min(1 - Number.EPSILON, Math.max(0, random()))
      const swapIndex = Math.floor(sample * (index + 1))
      ;[result[index], result[swapIndex]] = [result[swapIndex], result[index]]
    }
    if (result.length > 1 && result[0].id === previousId) {
      const differentIndex = result.findIndex(entry => entry.id !== previousId)
      ;[result[0], result[differentIndex]] = [result[differentIndex], result[0]]
    }
    return result
  }

  return category => {
    const entries = catalog.filter(dilemma => dilemma.category === category)
    let cycle = cycles.get(category)
    if (!cycle) {
      cycle = { order: shuffled(entries), index: 0 }
      cycles.set(category, cycle)
    } else if (cycle.index >= cycle.order.length) {
      cycle.order = shuffled(entries, cycle.lastId)
      cycle.index = 0
    }

    const selected = cycle.order[cycle.index]
    cycle.index++
    cycle.lastId = selected.id
    return selected
  }
}

export function startPassage(dilemma: Dilemma): Passage {
  return { dilemmaId: dilemma.id, position: null }
}

export function choosePosition(passage: Passage, position: Position): Passage & { position: Position } {
  return { ...passage, position }
}

export function counterargumentFor(dilemma: Dilemma, position: Position): string {
  return position === "A" ? dilemma.counterToA : dilemma.counterToB
}
