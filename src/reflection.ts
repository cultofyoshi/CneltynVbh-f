import type { Dilemma } from "./dilemmas.ts"
import { choosePosition, startPassage, type Position } from "./passage.ts"
import type { CompletedPassage } from "./personalityMemory.ts"
import { isGeneratedDilemma } from "./generatedDilemmas.ts"

export type OtherSideAnswer = { skipped: true } | { skipped: false; argument: string }
export type FinalDecision = "keep" | "change"
type CompletionIdentity = Pick<CompletedPassage, "id" | "completedAt">

let completionSequence = 0

export function newCompletionIdentity(): CompletionIdentity {
  const now = new Date()
  const id = [now.getTime().toString(36), (++completionSequence).toString(36),
    Math.random().toString(36).slice(2)].join("-")
  return { id, completedAt: now.toISOString() }
}

export function hasDraftText(value: string): boolean {
  return value.trim().length > 0
}

export function oppositePosition(position: Position): Position {
  return position === "A" ? "B" : "A"
}

export function otherSideFor(dilemma: Dilemma, initial: Position) {
  return initial === "A"
    ? { position: "B" as const, text: dilemma.positionB, hint: dilemma.otherSideHintB }
    : { position: "A" as const, text: dilemma.positionA, hint: dilemma.otherSideHintA }
}

export function createReflectionSession(dilemma: Dilemma, identifyCompletion = newCompletionIdentity) {
  let passage = startPassage(dilemma)
  let completed: CompletedPassage | null = null
  let completionIdentity: CompletionIdentity | undefined

  const session = {
    reasoning: "",
    otherSideDraft: "",

    chooseInitial(position: Position) {
      if (passage.position !== position) {
        session.reasoning = ""
        session.otherSideDraft = ""
        completed = null
        completionIdentity = undefined
      }
      passage = choosePosition(passage, position)
    },

    reopenRejected(record: CompletedPassage): boolean {
      if (completed !== record) return false
      completed = null
      return true
    },

    complete(decision: FinalDecision, otherSide: OtherSideAnswer): CompletedPassage | null {
      const initialPosition = passage.position
      if (completed || !initialPosition || !hasDraftText(session.reasoning)
        || (otherSide.skipped === false && !hasDraftText(otherSide.argument))) return null

      completionIdentity ??= identifyCompletion()
      completed = {
        ...completionIdentity,
        dilemmaId: passage.dilemmaId,
        category: dilemma.category,
        ...(isGeneratedDilemma(dilemma) ? { generatedDilemma: dilemma } : {}),
        initialPosition,
        reasoning: session.reasoning,
        skippedOtherSide: otherSide.skipped,
        ...("argument" in otherSide ? { otherSideArgument: otherSide.argument } : {}),
        finalPosition: decision === "keep" ? initialPosition : oppositePosition(initialPosition),
      }
      return completed
    },
  }
  return session
}

export type ReflectionSession = ReturnType<typeof createReflectionSession>
