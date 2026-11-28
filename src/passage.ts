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

export function startPassage(dilemma: Dilemma): Passage {
  return { dilemmaId: dilemma.id, position: null }
}

export function choosePosition(passage: Passage, position: Position): Passage & { position: Position } {
  return { ...passage, position }
}

export function counterargumentFor(dilemma: Dilemma, position: Position): string {
  return position === "A" ? dilemma.counterToA : dilemma.counterToB
}
