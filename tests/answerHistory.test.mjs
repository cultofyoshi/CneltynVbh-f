import assert from "node:assert/strict"
import { test } from "node:test"
import { chronologicalAttempts, groupAnswerHistory, positionComparison } from "../src/answerHistory.ts"

const older = "2026-01-01T12:00:00.000Z"
const newer = "2026-01-02T12:00:00.000Z"

test("history groups by question ID separately for each mode and counts repeat answers", () => {
  assert.deepEqual(groupAnswerHistory([], []), { dilemmas: [], classics: [] })
  const passages = [
    { id: "p2", dilemmaId: "shared", completedAt: newer },
    { id: "p0", dilemmaId: "other", completedAt: older },
    { id: "p1", dilemmaId: "shared", completedAt: older },
  ]
  const classics = [
    { id: "c1", experimentId: "shared", completedAt: older },
    { id: "c2", experimentId: "shared", completedAt: newer },
  ]
  assert.deepEqual(groupAnswerHistory(passages, classics), {
    dilemmas: [{ id: "shared", count: 2, lastAnsweredAt: newer }, { id: "other", count: 1, lastAnsweredAt: older }],
    classics: [{ id: "shared", count: 2, lastAnsweredAt: newer }],
  })
  assert.deepEqual(groupAnswerHistory(passages.filter(entry => entry.id !== "p2"), classics).dilemmas
    .find(group => group.id === "shared"), { id: "shared", count: 1, lastAnsweredAt: older })
})

test("attempts sort by timestamp, preserving insertion order for exact ties", () => {
  const entries = [
    { id: "second", completedAt: newer },
    { id: "third", completedAt: newer },
    { id: "first", completedAt: older },
  ]
  assert.deepEqual(chronologicalAttempts(entries).map(entry => entry.id), ["first", "second", "third"])
  assert.deepEqual(entries.map(entry => entry.id), ["second", "third", "first"])
})

test("adjacent attempts compare final positions in both directions", () => {
  assert.equal(positionComparison("A", "B"), "Итоговая позиция изменилась с А на Б")
  assert.equal(positionComparison("B", "A"), "Итоговая позиция изменилась с Б на А")
  assert.equal(positionComparison("B", "B"), "Итоговая позиция осталась прежней")
})
