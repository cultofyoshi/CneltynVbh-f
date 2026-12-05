import { setTimeout as delay } from "node:timers/promises"
import { createReviewServer } from "../server/argument-review.mjs"

const example = {
  thought: "Тестовый разбор: ты опираешься на сохранение формы.",
  counterQuestion: "Если из старых деталей соберут второй предмет, какой из них останется исходным?",
}

createReviewServer(async ({ messages }, signal) => {
  const answer = messages.at(-1).text
  if (answer.includes("StubError")) throw new Error("test_failure")
  if (answer.includes("StubSlow")) await delay(7000, undefined, { signal })
  return example
}, { allowLocal: true }).listen(8766, "127.0.0.1", () => console.log("PARADOX test stub listening on loopback."))
