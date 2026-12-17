import { categoryTitles, philosophyAxes, type Category, type PhilosophyAxis } from "./dilemmas.ts"
import { resolveDilemma } from "./generatedDilemmas.ts"
import { hasRevisedPosition, type CompletedPassage } from "./personalityMemory.ts"

export interface Observation {
  text: string
  passageIds: readonly string[]
  dilemmaIds: readonly string[]
}

export interface PrincipleDistribution {
  principle: string
  label: string
  count: number
  passageIds: readonly string[]
  dilemmaIds: readonly string[]
}

export interface AxisDistribution {
  axis: PhilosophyAxis
  principles: readonly PrincipleDistribution[]
}

const minimumUniqueDilemmas = 3

function observation(text: string, evidence: readonly CompletedPassage[]): Observation {
  return {
    text,
    passageIds: evidence.map(entry => entry.id),
    dilemmaIds: [...new Set(evidence.map(entry => entry.dilemmaId))],
  }
}

export function buildPersonalityProfile(entries: readonly CompletedPassage[]) {
  const ordered = [...entries].sort((a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt))
  const history: Record<string, CompletedPassage[]> = {}
  const latest = new Map<string, CompletedPassage>()
  const byCategory = Object.fromEntries(Object.keys(categoryTitles).map(category => [category, 0])) as Record<Category, number>
  let revisions = 0
  let argumentsForOtherSide = 0

  for (const entry of ordered) {
    const row = { ...entry }
    const dilemmaHistory = history[row.dilemmaId] ??= []
    dilemmaHistory.push(row)
    latest.set(row.dilemmaId, row)
    byCategory[row.category]++
    if (hasRevisedPosition(row)) revisions++
    if (!row.skippedOtherSide && row.otherSideArgument?.trim()) argumentsForOtherSide++
  }

  const currentAnswers = [...latest.values()]
  const currentChoices = currentAnswers.map(entry => ({
    entry,
    mapping: resolveDilemma(entry.dilemmaId, entry.generatedDilemma)?.philosophy,
  }))
  const distribution: AxisDistribution[] = (Object.keys(philosophyAxes) as PhilosophyAxis[]).map(axis => ({
    axis,
    principles: Object.entries(philosophyAxes[axis]).map(([principle, label]) => {
      const supporting = currentChoices.filter(({ entry, mapping }) =>
        mapping?.axis === axis && mapping[entry.finalPosition] === principle).map(({ entry }) => entry)
      const { passageIds, dilemmaIds } = observation("", supporting)
      return { principle, label, count: supporting.length, passageIds, dilemmaIds }
    }),
  }))

  const observations: Observation[] = []
  const preferenceObservations: Observation[] = []
  if (latest.size >= minimumUniqueDilemmas) {
    observations.push(observation(`Пересмотрено позиций — ${revisions} из ${ordered.length} прохождений.`, ordered))
    for (const { principles } of distribution) {
      const [first, second] = principles
      const [more, less] = first.count > second.count ? [first, second] : [second, first]
      if (more.count >= 2 && more.count > less.count) {
        preferenceObservations.push({
          text: `В последних ответах чаще встречался выбор в пользу принципа «${more.label}» (${more.count} из ${more.count + less.count}).`,
          passageIds: [...more.passageIds, ...less.passageIds],
          dilemmaIds: [...more.dilemmaIds, ...less.dilemmaIds],
        })
      }
    }
  }

  return {
    completedCount: ordered.length,
    uniqueDilemmaCount: latest.size,
    revisions,
    byCategory,
    argumentsForOtherSide,
    distribution,
    history,
    observations: [...observations, ...preferenceObservations],
    preferenceObservations,
  }
}

export function mirrorObservations(profile: ReturnType<typeof buildPersonalityProfile>): string[] {
  if (profile.uniqueDilemmaCount < minimumUniqueDilemmas) {
    return []
  }

  const revisions = Object.values(profile.history)
    .flat()
    .filter(hasRevisedPosition)
    .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
  const revisedIds = [...new Set(revisions.map(entry => entry.dilemmaId))].slice(0, 3)
  const observations = revisedIds.length === 0 ? [] : [
    revisedIds.length === 1
      ? `Ты менял исходный выбор в дилемме ${revisedLabel(revisedIds[0])}.`
      : `Среди дилемм, в которых ты менял исходный выбор: ${revisedIds.map(revisedLabel).join(", ")}.`,
  ]

  function revisedLabel(id: string) {
    const snapshot = profile.history[id]?.[0]?.generatedDilemma
    return snapshot ? `«${snapshot.title}» (создано ИИ)` : "№" + id
  }

  for (const item of profile.preferenceObservations.slice(0, 3 - observations.length)) {
    observations.push(`${item.text} Дилеммы ${dilemmaNumbers(item.dilemmaIds)}.`)
  }
  return observations
}

function dilemmaNumbers(ids: readonly string[]): string {
  return ids.map(id => "№" + id).join(", ")
}
