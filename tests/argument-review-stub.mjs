import { setTimeout as delay } from "node:timers/promises"
import { createReviewServer } from "../server/argument-review.mjs"

const example = {
  strongPoint: "Тестовый разбор: ты опираешься на сохранение формы.",
  assumption: "Форма важнее исходных материалов.",
  counterQuestion: "Если из старых деталей соберут второй предмет, какой из них останется исходным?",
}

createReviewServer(async ({ answer }, signal) => {
  if (answer.includes("StubError")) throw new Error("test_failure")
  if (answer.includes("StubSlow")) await delay(7000, undefined, { signal })
  return example
}).listen(8765, "127.0.0.1", () => console.log("PARADOX test stub listening on loopback."))
