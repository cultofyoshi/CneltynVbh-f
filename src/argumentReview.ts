import {isCloud,cloudRequest} from "./cloud.ts"
import { cancelJob, reviewPairing, reviewFetch } from "./connection.ts"

export type ReviewInput = {
  mode?: 'talk'|'compare'
  memory?: string
  requestId?:string
  question: string
  position?: string
  messages: DialogueMessage[]
}

export type DialogueMessage = { role: "user" | "assistant"; text: string }

export type QwenReply = {
  thought: string
  counterQuestion: string
}

export const dialogueReplyHeader = "X-Paradox-Reply-Format"
export const dialogueReplyFormat = "text"
export const maxDialogueReplyLength = 2600

export function parseDialogueReply(value: unknown): { text: string } | null {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 1) return null
  const { text } = value as Record<string, unknown>
  if (typeof text !== "string" || !text.trim() || text.length > maxDialogueReplyLength) return null
  return { text: text.trim() }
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
  | { kind: "success"; reply: { text: string } }
  | { kind: "network" | "limited" | "daily" | "service" | "unconfigured" | "timeout" | "expired" | "access" | "busy" | "invalid" | "offline" }

const fallback = (globalThis as { __paradoxReviewUrl?: string }).__paradoxReviewUrl ?? ""

export async function requestArgumentReview(input: ReviewInput, inactive = () => false): Promise<ReviewResult> {
  const remote = reviewPairing()
  const endpoint = remote?.endpoint ?? fallback
  const headers: Record<string, string> = {}
  if (remote) headers.Authorization = "Bearer " + remote.token
  if (!endpoint) return { kind: "unconfigured" }
  let timer: ReturnType<typeof setTimeout>
  let expired = false
  const timeout = new Promise<ReviewResult>(resolve => {
    timer = setTimeout(() => {
      expired = true
      resolve({ kind: "timeout" })
    }, 65_000)
  })
  async function send(): Promise<ReviewResult> {
    let response: Awaited<ReturnType<typeof reviewFetch>>
    try {
      response = isCloud(endpoint) ? await cloudRequest(endpoint, JSON.stringify({...input,requestId:undefined}), () => expired || inactive(),undefined,input.requestId) : await reviewFetch(endpoint, "POST",
        { ...headers, "Content-Type": "application/json", [dialogueReplyHeader]: dialogueReplyFormat },
        JSON.stringify({...input,requestId:undefined}))
      if (response.status === 202) {
        const id = response.json()?.id
        if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return { kind: "service" }
        do {
          await new Promise(resolve => setTimeout(resolve, 750))
          if (expired || inactive()) {
            cancelJob(endpoint, id, headers)
            return { kind: "timeout" }
          }
          response = await reviewFetch(endpoint + "/" + id, "GET", headers)
        } while (response.status === 202)
      }
    } catch {
      return { kind: "network" }
    }
    if (response.status === 599) return {kind:"offline"}
    if (response.status === 0) return { kind: "network" }
    if (response.status === 401 || response.status === 403) return { kind: "access" }
    if (response.status === 409) return { kind: "expired" }
    if (response.status === 460) return { kind: "daily" }
    if (response.status === 429) return { kind: "limited" }
    if (response.status === 502) return {kind:"invalid"}
    if (response.status === 503) return {kind:"busy"}
    if (response.status === 504) return { kind: "timeout" }
    if (response.status !== 200) return { kind: "service" }
    try {
      const data = response.json()
      const reply = parseDialogueReply(data)
      if (reply) return { kind: "success", reply }
      const legacy = parseQwenReply(data)
      return legacy
        ? { kind: "success", reply: { text: legacy.thought + "\n\n" + legacy.counterQuestion } }
        : { kind: "service" }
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
