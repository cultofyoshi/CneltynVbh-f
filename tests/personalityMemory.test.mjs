import assert from "node:assert/strict"
import { test } from "node:test"
import { dilemmas, philosophyAxes } from "../src/dilemmas.ts"
import { createPersonalityMemory, MEMORY_KEY } from "../src/personalityMemory.ts"
import { buildPersonalityProfile } from "../src/personalityProfile.ts"

function storage() {
  let value = null
  return {
    failRead: false,
    failWrite: false,
    ignoreWrite: false,
    failRemove: false,
    getItem(key) {
      assert.equal(key, MEMORY_KEY)
      if (this.failRead) throw new Error("Access denied")
      return value
    },
    setItem(key, raw) {
      assert.equal(key, MEMORY_KEY)
      if (this.failWrite) throw new Error("Quota exceeded")
      if (!this.ignoreWrite) value = raw
    },
    removeItem(key) {
      assert.equal(key, MEMORY_KEY)
      if (this.failRemove) throw new Error("Access denied")
      value = null
    },
  }
}

function passage(id = "test-1", dilemmaId = "01", overrides = {}) {
  return {
    id, dilemmaId,
    category: dilemmas.find(dilemma => dilemma.id === dilemmaId).category,
    completedAt: "2026-01-01T00:00:00.000Z",
    initialPosition: "A",
    reasoning: "  Синтетический пример.\nВторая строка.  ",
    skippedOtherSide: true,
    finalPosition: "A",
    ...overrides,
  }
}

test("empty memory has no entries and no observations", () => {
  const memory = createPersonalityMemory(storage())
  assert.equal(memory.loadStatus, "empty")
  assert.deepEqual(memory.getAll(), [])
  assert.deepEqual(memory.getByCategory("IDENTITY"), [])
  assert.deepEqual(memory.getDilemmaHistory("01"), [])
  const profile = buildPersonalityProfile(memory.getAll())
  assert.equal(profile.completedCount, 0)
  assert.equal(profile.uniqueDilemmaCount, 0)
  assert.deepEqual(profile.observations, [])
})

test("multiple entries, retries and repeat dilemmas survive a JSON reload", () => {
  const disk = storage()
  const memory = createPersonalityMemory(disk)
  const first = passage()
  const second = passage("test-2", "04", { skippedOtherSide: false, otherSideArgument: "  Синтетическое возражение.  " })
  const third = passage("test-3", "01", { completedAt: "2026-01-02T00:00:00.000Z" })
  for (const entry of [third, second, first]) {
    assert.deepEqual(memory.save(entry), { outcome: "added", persistence: "accepted" })
  }
  assert.deepEqual(memory.save({ ...first, reasoning: "Дубликат" }), { outcome: "duplicate", persistence: "accepted" })
  assert.deepEqual(JSON.parse(disk.getItem(MEMORY_KEY)), { version: 1, entries: [third, second, first] })
  const restored = createPersonalityMemory(disk)
  assert.equal(restored.loadStatus, "loaded")
  assert.deepEqual(restored.getAll(), [third, second, first])
  assert.deepEqual(restored.getByCategory("MORALITY"), [second])
  assert.deepEqual(restored.getDilemmaHistory("01"), [first, third])
  restored.getAll()[0].reasoning = "Изменённая копия"
  assert.deepEqual(restored.getAll()[0], third)
})

test("incomplete and inconsistent records cannot enter memory", () => {
  const disk = storage()
  const memory = createPersonalityMemory(disk)
  for (const invalid of [
    { ...passage(), finalPosition: null },
    passage("blank", "01", { reasoning: " \n " }),
    passage("bad-argument", "01", { skippedOtherSide: false }),
    passage("unexpected-argument", "01", { otherSideArgument: "Лишний текст" }),
    passage("bad-time", "01", { completedAt: "2026-02-30T00:00:00.000Z" }),
    passage("bad-category", "01", { category: "FREEDOM" }),
    { ...passage(), dilemmaId: "unknown" },
  ]) assert.deepEqual(memory.save(invalid), { outcome: "invalid" })
  assert.deepEqual(memory.getAll(), [])
  assert.equal(disk.getItem(MEMORY_KEY), null)
})

test("principle conclusion extends one promise attempt and is removed with it", () => {
  const disk = storage()
  const old = passage("old", "02")
  const repeated = passage("repeated", "02")
  const unrelated = passage("unrelated", "01")
  disk.setItem(MEMORY_KEY, JSON.stringify({ version: 1, entries: [old, repeated, unrelated] }))
  const memory = createPersonalityMemory(disk)
  const boundary = { choices: ["keep", "keep", "decline"], explanation: " Граница.\nОбъяснение. " }
  assert.deepEqual(memory.getAll(), [old, repeated, unrelated])
  assert.deepEqual(memory.savePrincipleBoundary("missing", boundary), { outcome: "invalid" })
  assert.deepEqual(memory.savePrincipleBoundary("unrelated", boundary), { outcome: "invalid" })
  assert.deepEqual(memory.savePrincipleBoundary("repeated", { ...boundary, explanation: " " }), { outcome: "invalid" })
  disk.failWrite = true
  assert.deepEqual(memory.savePrincipleBoundary("repeated", boundary), { outcome: "updated", persistence: "session-only" })
  assert.deepEqual(createPersonalityMemory(disk).getAll(), [old, repeated, unrelated])
  disk.failWrite = false
  assert.deepEqual(memory.savePrincipleBoundary("repeated", boundary), { outcome: "updated", persistence: "accepted" })
  const restored = createPersonalityMemory(disk)
  assert.deepEqual(restored.getAll(), [old, { ...repeated, principleBoundary: boundary }, unrelated])
  assert.equal(restored.remove("repeated").removed, true)
  assert.deepEqual(createPersonalityMemory(disk).getAll(), [old, unrelated])
})

test("invalid JSON, schema, version or duplicates are not silently overwritten", () => {
  for (const raw of [
    "{broken", "[]", '{"version":2,"entries":[]}', '{"version":1,"entries":[{}]}',
    JSON.stringify({ version: 1, entries: [passage(), passage()] }),
  ]) {
    const disk = storage()
    disk.setItem(MEMORY_KEY, raw)
    const memory = createPersonalityMemory(disk)
    assert.equal(memory.loadStatus, "invalid")
    assert.deepEqual(memory.getAll(), [])
    assert.deepEqual(memory.save(passage()), { outcome: "added", persistence: "session-only" })
    assert.deepEqual(memory.getAll(), [passage()])
    assert.equal(disk.getItem(MEMORY_KEY), raw)
    assert.equal(memory.clear(), "accepted")
    assert.equal(memory.save(passage()).persistence, "accepted")
  }
})

test("read failure falls back to session memory", () => {
  const disk = storage()
  disk.failRead = true
  const memory = createPersonalityMemory(disk)
  assert.equal(memory.loadStatus, "unavailable")
  assert.equal(memory.save(passage()).persistence, "session-only")
  assert.deepEqual(memory.getAll(), [passage()])
})

test("thrown and detectable silent write failures keep records and allow retry", () => {
  for (const flag of ["failWrite", "ignoreWrite"]) {
    const disk = storage()
    const memory = createPersonalityMemory(disk)
    disk[flag] = true
    assert.deepEqual(memory.save(passage()), { outcome: "added", persistence: "session-only" })
    assert.deepEqual(memory.getAll(), [passage()])
    disk[flag] = false
    assert.deepEqual(memory.save(passage()), { outcome: "duplicate", persistence: "accepted" })
    assert.deepEqual(createPersonalityMemory(disk).getAll(), [passage()])
  }
})

test("clear distinguishes session removal from storage failure and can be retried", () => {
  const disk = storage()
  const memory = createPersonalityMemory(disk)
  memory.save(passage())
  disk.failRemove = true
  assert.equal(memory.clear(), "session-only")
  assert.deepEqual(memory.getAll(), [])
  assert.deepEqual(createPersonalityMemory(disk).getAll(), [passage()])
  disk.failRemove = false
  assert.equal(memory.clear(), "accepted")
  assert.equal(disk.getItem(MEMORY_KEY), null)
  assert.deepEqual(createPersonalityMemory(disk).getAll(), [])
})

test("each dilemma uses a meaningful axis and explicit principles for each position", () => {
  assert.deepEqual(Object.fromEntries(dilemmas.map(({ id, philosophy }) =>
    [id, philosophy ? [philosophy.axis, philosophy.A, philosophy.B] : null])), {
    "01": ["identity", "continuity", "change"],
    "02": ["autonomy", "commitments", "autonomy"],
    "03": null,
    "04": ["honesty", "honesty", "care"],
    "05": ["fairness", "principles", "consequences"],
    "06": ["autonomy", "autonomy", "commitments"],
    "07": ["meaning", "internal", "external"],
    "08": ["experience", "experience", "authenticity"],
    "09": null,
    "10": null,
    "11": ["autonomy", "autonomy", "commitments"],
    "12": ["decisions", "discipline", "flexibility"],
    "13": ["honesty", "honesty", "care"],
    "14": null,
    "15": null,
    "16": ["fairness", "consequences", "principles"],
    "17": ["autonomy", "autonomy", "commitments"],
    "18": ["identity", "continuity", "change"],
    "19": ["fairness", "principles", "consequences"],
    "20": null,
    "21": ["fairness", "principles", "consequences"],
    "22": ["identity", "continuity", "change"],
    "23": ["identity", "continuity", "change"],
    "24": ["honesty", "honesty", "care"],
    "25": ["fairness", "principles", "consequences"],
    "26": ["meaning", "internal", "external"],
    "27": ["experience", "experience", "authenticity"],
    "28": ["autonomy", "autonomy", "commitments"],
    "29": ["decisions", "discipline", "flexibility"],
    "30": null,
    "31": null,
    "32": ["fairness", "principles", "consequences"],
    "33": ["autonomy", "autonomy", "commitments"],
    "34": ["fairness", "principles", "consequences"],
    "35": null,
  })
  for (const { philosophy } of dilemmas) {
    if (!philosophy) continue
    const principles = philosophyAxes[philosophy.axis]
    assert.ok(principles[philosophy.A] && principles[philosophy.B])
    assert.notEqual(philosophy.A, philosophy.B)
  }
})

test("profile uses latest final choices and keeps all history and evidence", () => {
  const first = passage("first", "02")
  const latest = passage("latest", "02", { completedAt: "2026-01-02T00:00:00.000Z", finalPosition: "B",
    skippedOtherSide: false, otherSideArgument: "Условный аргумент" })
  const entries = [latest, passage("second", "06"), passage("third", "11", { finalPosition: "B" }),
    first, passage("neutral", "10")]
  const profile = buildPersonalityProfile(entries)
  assert.equal(profile.completedCount, 5)
  assert.equal(profile.uniqueDilemmaCount, 4)
  assert.deepEqual(profile.byCategory, {
    IDENTITY: 2, MORALITY: 1, EXISTENCE: 0, FREEDOM: 2, KNOWLEDGE: 0, TECHNOLOGY: 0, JUSTICE: 0,
  })
  assert.equal(profile.revisions, 2)
  assert.equal(profile.argumentsForOtherSide, 1)
  assert.deepEqual(profile.history["02"], [first, latest])
  const autonomy = profile.distribution.find(axis => axis.axis === "autonomy")
  assert.deepEqual(autonomy.principles.map(({ count, passageIds }) => [count, passageIds]), [
    [2, ["second", "latest"]], [1, ["third"]],
  ])
  assert.match(profile.observations[0].text, /2 из 5/)
  assert.deepEqual(new Set(profile.observations[1].dilemmaIds), new Set(["02", "06", "11"]))
  assert.doesNotMatch(profile.observations[1].text, /личность|интеллект/)
})

test("deletion restores the previous choice and recalculates the profile on reload", () => {
  const disk = storage()
  const memory = createPersonalityMemory(disk)
  memory.save(passage("old"))
  memory.save(passage("new", "01", { finalPosition: "B" }))
  const axisCounts = () => buildPersonalityProfile(createPersonalityMemory(disk).getAll())
    .distribution.find(axis => axis.axis === "identity").principles.map(pole => pole.count)
  assert.deepEqual(axisCounts(), [0, 1])
  assert.deepEqual(memory.remove("new"), { removed: true, persistence: "accepted" })
  assert.deepEqual(axisCounts(), [1, 0])
})

test("repeating the same two dilemmas never crosses the observation threshold", () => {
  const entries = [passage("one"), passage("two"), passage("three", "02")]
  const profile = buildPersonalityProfile(entries)
  assert.equal(profile.completedCount, 3)
  assert.equal(profile.uniqueDilemmaCount, 2)
  assert.deepEqual(profile.observations, [])
})

test("expanded categories persist and their latest choices support existing profile principles", () => {
  const disk = storage()
  const memory = createPersonalityMemory(disk)
  const entries = [passage("knowledge", "13"), passage("technology", "16"),
    passage("justice", "21", { finalPosition: "B" })]
  for (const entry of entries) assert.equal(memory.save(entry).persistence, "accepted")
  const reloaded = createPersonalityMemory(disk)
  assert.deepEqual(reloaded.getAll(), entries)
  const profile = buildPersonalityProfile(reloaded.getAll())
  for (const entry of entries) {
    assert.deepEqual(reloaded.getByCategory(entry.category), [entry])
    assert.equal(profile.byCategory[entry.category], 1)
  }
  assert.equal(profile.revisions, 1)
  assert.match(profile.preferenceObservations[0].text, /«последствия» \(2 из 2\)/)
  assert.deepEqual(profile.preferenceObservations[0].dilemmaIds, ["16", "21"])
})
