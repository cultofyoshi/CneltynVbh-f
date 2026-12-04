export type ReviewInput = {
  question: string
  position?: string
  messages: DialogueMessage[]
}

export type DialogueMessage = { role: "user" | "assistant"; text: string }

export type QwenReply = {
  thought: string
  counterQuestion: string
}

export const maxReviewAnswer = 3000
export const maxDialogueAnswer = 1200
export const maxDialogueReplies = 8

export function parseQwenReply(value: unknown): QwenReply | null {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 2) return null
  const record = value as Record<string, unknown>
  const { thought, counterQuestion } = record
  if (typeof thought !== "string" || !thought.trim() || thought.length > 350 || thought.includes("?")) return null
  if (typeof counterQuestion !== "string" || counterQuestion.length > 350 || !/^[^?\r\n]+\?$/.test(counterQuestion.trim())) return null
  return { thought: thought.trim(), counterQuestion: counterQuestion.trim() }
}

export type ReviewResult =
  | { kind: "success"; reply: QwenReply }
  | { kind: "network" | "limited" | "service" | "unconfigured" | "timeout" }

const endpoint = (globalThis as { __paradoxReviewUrl?: string }).__paradoxReviewUrl ?? ""

export async function requestArgumentReview(input: ReviewInput, inactive = () => false): Promise<ReviewResult> {
  if (!endpoint) return { kind: "unconfigured" }
  let timer: ReturnType<typeof setTimeout>
  let expired = false
  const timeout = new Promise<ReviewResult>(resolve => {
    timer = setTimeout(() => {
      expired = true
      resolve({ kind: "timeout" })
    }, 42000)
  })
  async function send(): Promise<ReviewResult> {
    let response: Awaited<ReturnType<typeof fetch>>
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      })
      if (response.status === 202) {
        const id = response.json()?.id
        if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return { kind: "service" }
        do {
          await new Promise(resolve => setTimeout(resolve, 750))
          if (expired || inactive()) return { kind: "timeout" }
          response = await fetch(endpoint + "/" + id)
        } while (response.status === 202)
      }
    } catch {
      return { kind: "network" }
    }
    if (response.status === 0) return { kind: "network" }
    if (response.status === 429) return { kind: "limited" }
    if (response.status === 504) return { kind: "timeout" }
    if (response.status !== 200) return { kind: "service" }
    try {
      const reply = parseQwenReply(response.json())
      return reply ? { kind: "success", reply } : { kind: "service" }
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
