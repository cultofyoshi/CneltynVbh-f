import {isCloud,cloudRequest} from "./cloud.ts"
import { cancelJob, reviewPairing, reviewFetch } from "./connection.ts"
import { categoryTitles, type Category } from "./dilemmas.ts"
import { parseGeneratedDilemma, type GeneratedDilemma, type GenerationDepth, type GenerationMode } from "./generatedDilemmas.ts"
import { buildPersonalityProfile } from "./personalityProfile.ts"
import type { CompletedPassage } from "./personalityMemory.ts"

export function personalizationSummary(entries: readonly CompletedPassage[], turn = 0) {
  const profile = buildPersonalityProfile(entries)
  const preferences = profile.distribution.flatMap(({ axis, principles }) => {
    const [a, b] = [...principles].sort((x, y) => y.count - x.count)
    return a.count+b.count>=3 && a.count >= 2 && a.count > b.count ? [{ axis, principle: a.principle }] : []
  }).slice(0, 3)
  const independent = Object.values(profile.history).map(rows => rows[rows.length-1])
  const frequency = (key: Category) => independent.filter(row => row.category === key).length
  const revisedCategory = independent.find(row => row.finalPosition !== row.initialPosition ||
    profile.history[row.dilemmaId].some(old => old.finalPosition !== row.finalPosition))?.category
  const rareCategories = profile.uniqueDilemmaCount >= 3
    ? (Object.keys(categoryTitles) as Category[]).sort((a, b) => frequency(a) - frequency(b)).slice(0, 3)
    : []
  const strategies = []
  if (preferences.length) strategies.push("boundary")
  if (rareCategories.length) strategies.push("discovery")
  if (revisedCategory && independent.length >= 3) strategies.push("revision")
  const strategy = strategies.length ? strategies[turn % strategies.length] : undefined
  return { strategy, revisedCategory: strategy === "revision" ? revisedCategory : undefined,
    consent: true as const, preferences, rareCategories, revisions: Math.min(100, profile.revisions),
    completed: Math.min(100, profile.completedCount) }
}

export type GenerationRequest = {
  mode: GenerationMode; difficulty: GenerationDepth; category?: Category; customTopic?: string;
  recentTopics?: { title: string; question: string; fingerprint: string }[];
  personalization?: ReturnType<typeof personalizationSummary>;
}
type Failure = "outdated" | "unconfigured" | "access" | "limited" | "daily" | "network" | "service" | "timeout" | "cancelled"
export type GenerationResult = { kind: "success"; dilemma: GeneratedDilemma } | { kind: Failure }

const usb = (globalThis as { __paradoxReviewUrl?: string }).__paradoxReviewUrl ?? ""

export async function generateDilemma(input: GenerationRequest, inactive: () => boolean, registerCancel?: (cancel: () => void) => void): Promise<GenerationResult> {
  const paired = reviewPairing()
  const endpoint = (paired?.endpoint ?? usb).replace(/\/v2\/argument-review$/, "/v2/dilemma-generation")
  if (!endpoint.endsWith("/v2/dilemma-generation")) return { kind: "unconfigured" }
  const headers: Record<string, string> = paired ? { Authorization: "Bearer " + paired.token } : {}
  let expired = false
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<GenerationResult>(resolve => {
    timer = setTimeout(() => { expired = true; resolve({ kind: "timeout" }) }, 365_000)
  })
  async function send(): Promise<GenerationResult> {
    try {
      let response = isCloud(endpoint) ? await cloudRequest(endpoint, JSON.stringify(input), () => expired || inactive(), registerCancel) : await reviewFetch(endpoint, "POST", { ...headers, "Content-Type": "application/json" }, JSON.stringify(input))
      if (response.status === 202) {
        const id = response.json()?.id
        if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return { kind: "service" }
        let cancelled = false
        const cancel = () => {
          if (!cancelled) cancelJob(endpoint, id, headers)
          cancelled = true
        }
        registerCancel?.(cancel)
        if (inactive() || expired) {
          cancel()
          return {kind:"cancelled"}
        }
        let missed = 0
        do {
          await new Promise(resolve => setTimeout(resolve, 1500))
          if (inactive() || expired) {
            cancel()
            return { kind: "cancelled" }
          }
          try {
            const poll = await reviewFetch(endpoint + "/" + id, "GET", headers)
            if ([0, 502, 503].includes(poll.status) && ++missed < 3) continue
            response = poll
            missed = 0
          } catch {
            if (++missed < 3) continue
            cancel()
            return { kind: "network" }
          }
        } while (response.status === 202)
      }
      if (inactive()) return { kind: "cancelled" }
      if (response.status === 401 || response.status === 403) return { kind: "access" }
      if (response.status === 404) return { kind: "outdated" }
      if (response.status === 460) return { kind: "daily" }
    if (response.status === 429) return { kind: "limited" }
      if (response.status === 504) return { kind: "timeout" }
      if (response.status === 0) return { kind: "network" }
      if (response.status !== 200) return { kind: "service" }
      const dilemma = parseGeneratedDilemma(response.json())
      return dilemma ? { kind: "success", dilemma } : { kind: "service" }
    } catch {
      return { kind: "network" }
    }
  }
  try { return await Promise.race([send(), timeout]) }
  finally { clearTimeout(timer) }
}
