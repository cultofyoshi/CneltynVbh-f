import { isObject, isText } from "./versionedMemory.ts"

export const promiseDilemmaId = "02"
export const promiseCosts = [2, 8, 20] as const
export const promiseSituation = "Много лет назад ты обещал близкому другу вместе вести семейное дело. Теперь этот выбор противоречит твоим убеждениям, а друг всё ещё рассчитывает на тебя. Если ты откажешься, ты скажешь ему заранее, и ему придётся искать другого партнёра."

export type PromiseChoice = "keep" | "decline"
export type PromiseChoices = readonly [PromiseChoice, PromiseChoice, PromiseChoice]
export type PrincipleBoundary = Readonly<{ choices: PromiseChoices; explanation: string }>

export function promiseChoiceLabel(choice: PromiseChoice) {
  return choice === "keep" ? "Сдержу обещание" : "Откажусь от обещания"
}

export function samePromiseChoice(choices: PromiseChoices) {
  return choices.every(choice => choice === choices[0])
}

export function parsePrincipleBoundary(value: unknown): PrincipleBoundary | undefined {
  if (!isObject(value) || !isText(value.explanation) || !Array.isArray(value.choices)) return
  const [first, second, third] = value.choices
  const isChoice = (choice: unknown): choice is PromiseChoice => choice === "keep" || choice === "decline"
  if (value.choices.length !== 3 || !isChoice(first) || !isChoice(second) || !isChoice(third)) return
  const choices: PromiseChoices = [first, second, third]
  return Object.freeze({ choices: Object.freeze(choices), explanation: value.explanation })
}
