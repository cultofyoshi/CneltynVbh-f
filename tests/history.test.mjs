import assert from "node:assert/strict"
import { test } from "node:test"
import { newestPassages, reasoningPreview } from "../src/history.ts"
import { createPersonalityMemory } from "../src/personalityMemory.ts"
import { buildPersonalityProfile } from "../src/personalityProfile.ts"

function memoryDisk() {
  let json = null
  return {
    fail: false,
    getItem: () => json,
    setItem(_, value) {
      if (this.fail) throw new Error("Storage unavailable")
      json = value
    },
    removeItem: () => { json = null },
  }
}

function passage(id, completedAt, finalPosition = "A") {
  return {
    id, completedAt, dilemmaId: "01", category: "IDENTITY", initialPosition: "A", finalPosition,
    reasoning: "  Рассуждение.\n\n" + "Длинная строка. ".repeat(20) + "\nКонец.  ",
    skippedOtherSide: finalPosition === "A",
    ...(finalPosition === "B" ? { otherSideArgument: "  Первый довод.\nВторой довод.  " } : {}),
  }
}

test("history is newest first, with later insertion first when timestamps tie", () => {
  const jan = "2026-01-01T12:00:00.000Z"
  const feb = "2026-02-01T12:00:00.000Z"
  const mixed = [passage("old", jan), passage("new-1", feb), passage("new-2", feb)]
  assert.deepEqual(newestPassages([]), [])
  assert.deepEqual(newestPassages(mixed).map(entry => entry.id), ["new-2", "new-1", "old"])
  assert.deepEqual(mixed.map(entry => entry.id), ["old", "new-1", "new-2"])
})

test("only the preview collapses whitespace and shortens long text without splitting a character", () => {
  assert.equal(reasoningPreview("  Две\n\tстроки  "), "Две строки")
  assert.equal(reasoningPreview("🌱".repeat(97)), "🌱".repeat(95) + "…")
})

test("two attempts at one dilemma reopen by ID and deletion updates counts after reload", () => {
  const disk = memoryDisk()
  const memory = createPersonalityMemory(disk)
  const first = passage("first", "2026-01-01T12:00:00.000Z")
  const second = passage("second", "2026-01-02T12:00:00.000Z", "B")
  memory.save(first)
  memory.save(second)
  assert.deepEqual(memory.save(second), { outcome: "duplicate", persistence: "accepted" })
  const restored = createPersonalityMemory(disk)
  assert.deepEqual(newestPassages(restored.getAll()), [second, first])
  assert.deepEqual(restored.getAll().find(entry => entry.id === first.id), first)
  assert.deepEqual(restored.getAll().find(entry => entry.id === second.id), second)
  const profile = buildPersonalityProfile(restored.getAll())
  assert.equal(profile.completedCount, 2)
  assert.equal(profile.revisions, 1)

  assert.deepEqual(restored.remove("second"), { removed: true, persistence: "accepted" })
  assert.deepEqual(createPersonalityMemory(disk).getAll(), [first])
  const after = buildPersonalityProfile(restored.getAll())
  assert.equal(after.completedCount, 1)
  assert.equal(after.revisions, 0)
})

test("failed deletion stays applied in session and old disk state can return on restart", () => {
  const disk = memoryDisk()
  const memory = createPersonalityMemory(disk)
  const entry = passage("entry", "2026-01-01T12:00:00.000Z")
  memory.save(entry)
  disk.fail = true
  assert.deepEqual(memory.remove(entry.id), { removed: true, persistence: "session-only" })
  assert.deepEqual(memory.getAll(), [])
  assert.equal(buildPersonalityProfile(memory.getAll()).completedCount, 0)
  assert.deepEqual(createPersonalityMemory(disk).getAll(), [entry])
})
