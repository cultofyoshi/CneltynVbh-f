export type ReviewInput = {
  question: string
  position?: string
  answer: string
}

export type ArgumentReview = {
  strongPoint: string
  assumption: string
  counterQuestion: string
}

export const maxReviewAnswer = 3000
export const reviewFields = ["strongPoint", "assumption", "counterQuestion"] as const

export function parseArgumentReview(value: unknown): ArgumentReview | null {
  if (!value || typeof value !== "object" || Object.keys(value).length !== reviewFields.length) return null
  const record = value as Record<string, unknown>
  for (const field of reviewFields) {
    const text = record[field]
    if (typeof text !== "string" || !text.trim() || text.length > 420) return null
  }
  return value as ArgumentReview
}

export type ReviewResult =
  | { kind: "success"; review: ArgumentReview }
  | { kind: "network" | "limited" | "service" | "unconfigured" | "timeout" }

const endpoint = (globalThis as { __paradoxReviewUrl?: string }).__paradoxReviewUrl ?? ""

export async function requestArgumentReview(input: ReviewInput): Promise<ReviewResult> {
  if (!endpoint) return { kind: "unconfigured" }
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<ReviewResult>(resolve => {
    timer = setTimeout(() => resolve({ kind: "timeout" }), 12000)
  })
  async function send(): Promise<ReviewResult> {
    let response: Awaited<ReturnType<typeof fetch>>
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      })
    } catch {
      return { kind: "network" }
    }
    if (response.status === 0) return { kind: "network" }
    if (response.status === 429) return { kind: "limited" }
    if (response.status === 504) return { kind: "timeout" }
    if (response.status !== 200) return { kind: "service" }
    try {
      const review = parseArgumentReview(response.json())
      return review ? { kind: "success", review } : { kind: "service" }
    } catch {
      return { kind: "service" }
    }
  }
  try {
    return await Promise.race([send(), timeout])
  } finally {
    clearTimeout(timer)
  }
}
