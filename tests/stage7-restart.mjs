import { paragraphs } from "../src/ui/theme.ts"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { categoryTitles, dilemmas } from "../src/dilemmas.ts"
import { classicExperiments } from "../src/classicExperiments.ts"

const [, , bundlePath, headlessPath] = process.argv
assert.ok(bundlePath && headlessPath, "Provide the compiled bundle and lecodes-headless dist/headless.js")
const { createSession } = await import(pathToFileURL(resolve(headlessPath)))
const bundle = await readFile(bundlePath, "utf8")
const storageKey = "paradox.personality.memory.v1"
const classicKey = "paradox.classic.answers.v1"
const profiles = [
  { name: "Android 320×480", width: 320, height: 480, safeArea: [24, 0, 48, 0], safeAreaBars: ["top", "bottom"] },
  { name: "iPhone 390×844", width: 390, height: 844, safeArea: [59, 0, 34, 0] },
]
const firstReasoning = "  Сначала я проверяю доводы.\n\n" + "ОченьДлинноеСлово".repeat(12) +
  "\n" + "Подробная строка рассуждения. ".repeat(12) + "\nПоследний абзац.  "
const argument = "  У другой стороны есть основания.\nВторая строка аргумента.  "
const secondReasoning = "  Здесь я пересматриваю выбор.\nВторая строка рассуждения.  "
const formatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
})

function displayedTime(utc) {
  const parts = Object.fromEntries(formatter.formatToParts(new Date(utc)).map(({ type, value }) => [type, value]))
  return `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}:${parts.minute}`
}

function requiredNode(session, target) {
  const node = session.find(target)
  assert.ok(node, `Missing ${target} on ${session.screenName()}`)
  return node
}

async function tap(session, target, expectedScreen, keyboardOpen = false) {
  const viewport = requiredNode(session, "page-scroll").rect
  const rect = requiredNode(session, target).rect
  const center = rect.y + rect.height / 2
  if (!["back-home", "passage-back"].includes(target) && (center < viewport.y || center >= viewport.y + viewport.height)) {
    await session.scroll(center - viewport.y - viewport.height / 2)
  }
  if (keyboardOpen) {
    assert.equal(requiredNode(session, "page-scroll").rect.height, viewport.height, "Scrolling closed the keyboard")
  }
  await session.tap(target)
  assert.equal(session.screenName(), expectedScreen, target)
  checkHomeShortcut(session)
  if (keyboardOpen) {
    assert.ok(requiredNode(session, "page-scroll").rect.height > viewport.height, target + " did not close the keyboard")
  }
}

function checkHomeShortcut(session) {
  const shortcuts = session.find("back-home")
  const back = session.find("passage-back")
  if (["home", "draft-exit-confirmation"].includes(session.screenName())) {
    assert.equal(shortcuts, null)
    assert.equal(back, null)
    return
  }
  assert.ok(shortcuts, "Home shortcut missing on " + session.screenName())
  if (["journal","mirror"].includes(session.screenName())) {
    assert.ok(session.find("main-tabs"))
    assert.ok(shortcuts.rect.y >= session.find("page-scroll").rect.y + session.find("page-scroll").rect.height)
    return
  }
  assert.ok(back, "Back shortcut missing on " + session.screenName())
  const footer = requiredNode(session, "home-shortcut-footer")
  const scroll = requiredNode(session, "page-scroll")
  assert.ok(shortcuts.rect.y >= scroll.rect.y + scroll.rect.height)
  assert.ok(shortcuts.rect.x + shortcuts.rect.width <= footer.rect.x + footer.rect.width)
  assert.ok(back.rect.y >= scroll.rect.y + scroll.rect.height)
  assert.ok(back.rect.x + back.rect.width < shortcuts.rect.x)
  assert.ok(back.rect.height >= 44)
  assert.ok(shortcuts.rect.height >= 44)
}

async function verifyDraftHomeExit(session, disk) {
  await openReasoning(session, "open-IDENTITY", "A")
  await enter(session, "reasoning-input", firstReasoning)
  const original = requiredNode(session, "back-home").rect
  const originalBack = requiredNode(session, "passage-back").rect
  await session.scroll(1000)
  assert.deepEqual(requiredNode(session, "back-home").rect, original)
  assert.deepEqual(requiredNode(session, "passage-back").rect, originalBack)
  await tap(session, "back-home", "draft-exit-confirmation", true)
  screenText(session, "Черновик будет потерян.")
  await tap(session, "stay-with-draft", "reasoning")
  assert.equal(session.value("reasoning-input"), firstReasoning)
  await tap(session, "reasoning-next", "other-side")
  await enter(session, "other-side-input", argument)
  await tap(session, "back-home", "draft-exit-confirmation", true)
  await tap(session, "stay-with-draft", "other-side")
  assert.equal(session.value("other-side-input"), argument)
  await tap(session, "skip-other-side", "outcome")
  await tap(session, "back-home", "draft-exit-confirmation")
  await tap(session, "discard-and-go-home", "home")
  assert.equal(disk.has(storageKey), false)

  await tap(session, "open-offline", "offline")
  await tap(session, "open-classics", "classics")
  await tap(session, "classic-theseus", "classic-experiment")
  await enter(session, "classic-input", firstReasoning)
  await tap(session, "back-home", "draft-exit-confirmation", true)
  await tap(session, "stay-with-draft", "classic-experiment")
  assert.equal(session.value("classic-input"), firstReasoning)
  await tap(session, "classic-next", "classic-follow-up")
  await enter(session, "classic-addition", argument)
  await tap(session, "back-home", "draft-exit-confirmation", true)
  await tap(session, "stay-with-draft", "classic-follow-up")
  assert.equal(session.value("classic-addition"), argument)
  await tap(session, "back-home", "draft-exit-confirmation")
  await tap(session, "discard-and-go-home", "home")
  assert.equal(disk.has(classicKey), false)
}

function screenText(session, text) {
  assert.ok(requiredNode(session, text).text.includes(text))
}

async function openHistory(session, completed, revisions) {
  await tap(session, "open-mirror", "mirror")
  screenText(session, "Завершено дилемм: " + completed)
  screenText(session, "Пересмотров позиции: " + revisions)
  await tap(session, "open-history", "history")
}

async function openReasoning(session, entry, position) {
  if (entry === "open-IDENTITY") {
    await tap(session, "open-offline", "offline")
    await tap(session, "open-categories", "categories")
  } else if (entry === "open-random") await tap(session, "open-offline", "offline")
  await tap(session, entry, "dilemma")
  await tap(session, "choose-" + position, "counter-" + position)
  await tap(session, "open-reasoning", "reasoning")
}

async function enter(session, target, value) {
  const height = requiredNode(session, "page-scroll").rect.height
  await session.type(target, value)
  assert.equal(session.value(target), value)
  assert.ok(requiredNode(session, "page-scroll").rect.height < height, target + " did not shrink the viewport")
}

async function verifyRecord(session, index, entry) {
  const dilemma = dilemmas.find(dilemma => dilemma.id === entry.dilemmaId)
  assert.ok(dilemma)
  const position = letter => letter === "A" ? "А" : "Б"
  const row = requiredNode(session, "history-row-" + index)
  const rowText = row.children[0].children.map(node => node.text)
  assert.ok(rowText.includes("№" + dilemma.id + " · " + dilemma.title))
  assert.ok(rowText.includes(displayedTime(entry.completedAt)))
  assert.ok(rowText.includes("Итоговая позиция · " + position(entry.finalPosition)))
  assert.equal(rowText.includes("Позиция изменена"), entry.initialPosition !== entry.finalPosition)
  await tap(session, "history-row-" + index, "history-record")
  screenText(session, dilemma.title)
  screenText(session, paragraphs(dilemma.question))
  assert.equal(requiredNode(session, "completion-time").text, displayedTime(entry.completedAt))
  screenText(session, "Исходная позиция · " + position(entry.initialPosition))
  screenText(session, "Итоговая позиция · " + position(entry.finalPosition))
  screenText(session, dilemma["position" + entry.initialPosition])
  screenText(session, dilemma["position" + entry.finalPosition])
  assert.equal(requiredNode(session, "record-reasoning").text, entry.reasoning)
  const reasoning = requiredNode(session, "record-reasoning").rect
  const viewport = requiredNode(session, "page-scroll").rect
  assert.ok(reasoning.x >= viewport.x + 20)
  assert.ok(reasoning.x + reasoning.width <= viewport.x + viewport.width - 20)
  assert.equal(requiredNode(session, "record-argument").text, entry.otherSideArgument ?? "Шаг пропущен")
}

async function verifyQuestionTimelines(session) {
  await tap(session, "open-mirror", "mirror")
  screenText(session, "Завершено дилемм: 4")
  screenText(session, "Пересмотров позиции: 1")
  await tap(session, "open-answer-changes", "answer-changes")
  screenText(session, "Дилеммы")
  screenText(session, "Популярные дилеммы")
  await tap(session, "changes-dilemma-02", "question-timeline")
  screenText(session, "Здесь появится сравнение после следующего ответа")
  assert.equal(session.find("timeline-row-1"), null)
  await tap(session, "passage-back", "answer-changes")
  await tap(session, "changes-dilemma-01", "question-timeline")
  assert.equal(session.find("timeline-row-3"), null)
  await tap(session, "timeline-row-0", "history-record")
  assert.equal(requiredNode(session, "record-reasoning").text, "Первое рассуждение.")
  await tap(session, "passage-back", "question-timeline")
  await tap(session, "timeline-row-1", "history-record")
  screenText(session, "Итоговая позиция изменилась с А на Б")
  assert.equal(requiredNode(session, "record-reasoning").text, secondReasoning)
  assert.equal(requiredNode(session, "record-argument").text, "Шаг пропущен")
  await tap(session, "passage-back", "question-timeline")
  await tap(session, "timeline-row-2", "history-record")
  screenText(session, "Итоговая позиция осталась прежней")
  assert.equal(requiredNode(session, "record-reasoning").text, "Третье рассуждение.")
  await tap(session, "delete-record", "history-record")
  await tap(session, "confirm-delete", "question-timeline")
  screenText(session, "Запись удалена.")
  assert.equal(session.find("timeline-row-2"), null)
  await tap(session, "passage-back", "answer-changes")
  const updated = requiredNode(session, "changes-dilemma-01")
  assert.ok(updated.children[0].children.some(node => node.text === "Попыток: 2"))
  await tap(session, "changes-classic-theseus", "question-timeline")
  await tap(session, "timeline-row-1", "classic-answer")
  screenText(session, "Предыдущий ответ")
  screenText(session, "Текущий ответ")
  assert.equal(requiredNode(session, "classic-previous-answer").text, firstReasoning)
  assert.equal(requiredNode(session, "classic-saved-answer").text, secondReasoning)
  assert.equal(requiredNode(session, "classic-saved-addition").text, argument)
}

function seedQuestionTimelines(disk) {
  const old = "2026-11-28T13:00:00.000Z"
  const newer = "2026-11-28T14:00:00.000Z"
  const skipped = { skippedOtherSide: true }
  disk.set(storageKey, JSON.stringify({ version: 1, entries: [
    { id: "one", dilemmaId: "01", category: "IDENTITY", completedAt: old, initialPosition: "A",
      finalPosition: "A", reasoning: "Первое рассуждение.", ...skipped },
    { id: "two", dilemmaId: "01", category: "IDENTITY", completedAt: newer, initialPosition: "A",
      finalPosition: "B", reasoning: secondReasoning, ...skipped },
    { id: "three", dilemmaId: "01", category: "IDENTITY", completedAt: newer, initialPosition: "B",
      finalPosition: "B", reasoning: "Третье рассуждение.", ...skipped },
    { id: "other", dilemmaId: "02", category: "IDENTITY", completedAt: old, initialPosition: "A",
      finalPosition: "A", reasoning: "Другая дилемма.", ...skipped },
  ] }))
  disk.set(classicKey, JSON.stringify({ version: 1, entries: [
    { id: "c-one", experimentId: "theseus", completedAt: old, answer: firstReasoning },
    { id: "c-two", experimentId: "theseus", completedAt: newer, answer: secondReasoning, addition: argument },
    { id: "c-other", experimentId: "mary", completedAt: old, answer: "Другой эксперимент." },
  ] }))
}

async function doubleTapSave(session, target, expectedScreen) {
  const scroll = requiredNode(session, "page-scroll").rect
  const button = requiredNode(session, target).rect
  const center = button.y + button.height / 2
  if (center < scroll.y || center >= scroll.y + scroll.height) {
    await session.scroll(center - scroll.y - scroll.height / 2)
  }
  const { x, y, width, height } = requiredNode(session, target).rect
  const point = { x: x + width / 2, y: y + height / 2 }
  await Promise.all([session.tap(point), session.tap(point)])
  assert.equal(session.screenName(), expectedScreen)
}

async function verifyRepeatAnswers(session, disk) {
  const read = key => JSON.parse(disk.get(key)).entries
  const [originalPassage] = read(storageKey)
  const [originalClassic] = read(classicKey)
  const dilemma = dilemmas.find(item => item.id === originalPassage.dilemmaId)
  const newReasoning = "  Теперь я выбрал иначе.\nМой второй аргумент.  "
  const newClassicAnswer = "  Теперь важнее история корабля.\nДоски можно заменить.  "

  await openHistory(session, 1, 0)
  await verifyRecord(session, 0, originalPassage)
  await tap(session, "answer-again", "dilemma")
  screenText(session, dilemma.title)
  screenText(session, paragraphs(dilemma.question))
  assert.equal(session.find("record-reasoning"), null)
  assert.ok(session.find("choose-A") && session.find("choose-B"))
  await tap(session, "passage-back", "history-record")
  assert.deepEqual(read(storageKey), [originalPassage])
  await openReasoning(session, "answer-again", "B")
  assert.equal(session.value("reasoning-input"), "")
  assert.equal(session.find("record-reasoning"), null)
  await enter(session, "reasoning-input", newReasoning)
  await tap(session, "back-home", "draft-exit-confirmation", true)
  await tap(session, "stay-with-draft", "reasoning")
  assert.equal(session.value("reasoning-input"), newReasoning)
  await tap(session, "reasoning-next", "other-side")
  assert.equal(session.value("other-side-input"), "")
  await tap(session, "skip-other-side", "outcome")
  await doubleTapSave(session, "keep-position", "confirmation")

  const [previousPassage, newPassage, ...extraPassages] = read(storageKey)
  assert.deepEqual(previousPassage, originalPassage)
  assert.equal(extraPassages.length, 0)
  assert.notEqual(newPassage.id, originalPassage.id)
  assert.ok(Date.parse(newPassage.completedAt) > Date.parse(originalPassage.completedAt))
  assert.equal(newPassage.dilemmaId, originalPassage.dilemmaId)
  assert.equal(newPassage.initialPosition, "B")
  assert.equal(newPassage.finalPosition, "B")
  assert.equal(newPassage.reasoning, newReasoning)
  await tap(session, "compare-answers", "question-timeline")
  assert.equal(session.find("timeline-row-2"), null)
  await tap(session, "timeline-row-0", "history-record")
  assert.equal(requiredNode(session, "record-reasoning").text, originalPassage.reasoning)
  assert.equal(requiredNode(session, "completion-time").text, displayedTime(originalPassage.completedAt))
  await tap(session, "passage-back", "question-timeline")
  await tap(session, "timeline-row-1", "history-record")
  assert.equal(requiredNode(session, "record-reasoning").text, newReasoning)
  assert.equal(requiredNode(session, "completion-time").text, displayedTime(newPassage.completedAt))
  screenText(session, "Итоговая позиция изменилась с А на Б")
  await openReasoning(session, "answer-again", "A")
  assert.equal(session.value("reasoning-input"), "")
  await enter(session, "reasoning-input", "Черновик, который я удалю.")
  await tap(session, "passage-back", "draft-exit-confirmation", true)
  await tap(session, "discard-and-return", "history-record")
  assert.deepEqual(read(storageKey), [originalPassage, newPassage])
  await tap(session, "passage-back", "question-timeline")
  await tap(session, "passage-back", "history")
  await verifyRecord(session, 0, newPassage)
  await tap(session, "passage-back", "history")
  await tap(session, "passage-back", "mirror")
  screenText(session, "Завершено дилемм: 2")
  screenText(session, "Пересмотров позиции: 0")

  await tap(session, "open-answer-changes", "answer-changes")
  const dilemmaGroup = "changes-dilemma-" + dilemma.id
  await tap(session, dilemmaGroup, "question-timeline")
  await tap(session, "timeline-row-1", "history-record")
  await openReasoning(session, "answer-again", "A")
  await enter(session, "reasoning-input", "Третье рассуждение.")
  await tap(session, "reasoning-next", "other-side", true)
  await tap(session, "skip-other-side", "outcome")
  await tap(session, "change-position", "confirmation")
  await tap(session, "compare-answers", "question-timeline")
  assert.ok(session.find("timeline-row-2"))
  assert.equal(session.find("timeline-row-3"), null)
  await tap(session, "passage-back", "answer-changes")
  assert.ok(requiredNode(session, dilemmaGroup).children[0].children.some(node => node.text === "Попыток: 3"))
  await tap(session, "passage-back", "mirror")
  screenText(session, "Завершено дилемм: 3")
  screenText(session, "Пересмотров позиции: 1")

  await tap(session, "back-home", "home")
  await tap(session, "open-offline", "offline")
  await tap(session, "open-classics", "classics")
  await tap(session, "classic-open-answers", "classic-answers")
  await tap(session, "classic-answer-0", "classic-answer")
  await tap(session, "answer-again", "classic-experiment")
  screenText(session, "Корабль Тесея")
  assert.equal(session.value("classic-input"), "")
  assert.equal(session.find("classic-saved-answer"), null)
  await enter(session, "classic-input", "Черновик без сохранения.")
  await tap(session, "passage-back", "draft-exit-confirmation", true)
  await tap(session, "discard-and-return", "classic-answer")
  assert.deepEqual(read(classicKey), [originalClassic])
  await tap(session, "answer-again", "classic-experiment")
  assert.equal(session.value("classic-input"), "")
  await enter(session, "classic-input", newClassicAnswer)
  await tap(session, "classic-next", "classic-follow-up", true)
  assert.equal(session.value("classic-addition"), "")
  await enter(session, "classic-addition", argument)
  await doubleTapSave(session, "classic-save", "classic-confirmation")
  const [previousClassic, newClassic, ...extraClassics] = read(classicKey)
  assert.deepEqual(previousClassic, originalClassic)
  assert.equal(extraClassics.length, 0)
  assert.notEqual(newClassic.id, originalClassic.id)
  assert.ok(Date.parse(newClassic.completedAt) > Date.parse(originalClassic.completedAt))
  assert.equal(newClassic.experimentId, originalClassic.experimentId)
  assert.equal(newClassic.answer, newClassicAnswer)
  assert.equal(newClassic.addition, argument)
  await tap(session, "compare-answers", "question-timeline")
  assert.equal(session.find("timeline-row-2"), null)
  await tap(session, "timeline-row-0", "classic-answer")
  assert.equal(requiredNode(session, "classic-saved-answer").text, originalClassic.answer)
  assert.equal(requiredNode(session, "completion-time").text, displayedTime(originalClassic.completedAt))
  await tap(session, "passage-back", "question-timeline")
  await tap(session, "timeline-row-1", "classic-answer")
  assert.equal(requiredNode(session, "classic-previous-answer").text, originalClassic.answer)
  assert.equal(requiredNode(session, "classic-saved-answer").text, newClassicAnswer)
  screenText(session, displayedTime(newClassic.completedAt))
  await tap(session, "answer-again", "classic-experiment")
  assert.equal(session.value("classic-input"), "")
  await enter(session, "classic-input", "Третий ответ на тот же вопрос.")
  await tap(session, "classic-next", "classic-follow-up", true)
  await tap(session, "classic-save", "classic-confirmation")
  await tap(session, "compare-answers", "question-timeline")
  assert.ok(session.find("timeline-row-2"))
  assert.equal(session.find("timeline-row-3"), null)
  await tap(session, "passage-back", "classic-answers")
  await tap(session, "classic-answer-1", "classic-answer")
  assert.equal(requiredNode(session, "classic-saved-answer").text, newClassicAnswer)
  await tap(session, "passage-back", "classic-answers")
  await tap(session, "classic-answer-0", "classic-answer")
  assert.equal(requiredNode(session, "classic-saved-answer").text, "Третий ответ на тот же вопрос.")
}

for (const { name, ...profile } of profiles) {
  // Only the storage bridge is replaced. Fresh runtimes share serialized values, never app objects.
  const disk = new Map()
  let failClassicWrite = false
  globalThis.__paradoxTestStorage = {
    get: key => disk.get(key) ?? null,
    set(key, value) {
      if (key === classicKey && failClassicWrite) throw Error("Test write failure")
      disk.set(key, value)
    },
    remove: key => disk.delete(key),
  }
  const launch = () => createSession(
    "Object.assign(_creatorStorage, globalThis.__paradoxTestStorage);\n" + bundle,
    profile,
  )
  let session = await launch()
  try {
    await tap(session, "open-mirror", "mirror")
    await tap(session, "open-answer-changes", "answer-changes")
    screenText(session, "Заверши дилемму или мысленный эксперимент")
    await tap(session, "passage-back", "mirror")
    await tap(session, "back-home", "home")
    await verifyDraftHomeExit(session, disk)
    await openHistory(session, 0, 0)
    screenText(session, "Здесь появятся завершённые дилеммы")
    await tap(session, "passage-back", "mirror")
    await tap(session, "back-home", "home")
    await openReasoning(session, "open-IDENTITY", "A")
    await enter(session, "reasoning-input", firstReasoning)
    await tap(session, "reasoning-next", "other-side", true)
    await enter(session, "other-side-input", argument)
    await tap(session, "passage-back", "draft-exit-confirmation", true)
    await tap(session, "stay-with-draft", "other-side")
    assert.equal(session.value("other-side-input"), argument)
    await enter(session, "other-side-input", argument)
    await tap(session, "other-side-next", "outcome", true)
    await tap(session, "keep-position", "confirmation")
    screenText(session, "Ответ сохранён.")
    await tap(session, "back-home", "home")

    await openReasoning(session, "open-random", "B")
    await enter(session, "reasoning-input", secondReasoning)
    await tap(session, "passage-back", "draft-exit-confirmation", true)
    await tap(session, "stay-with-draft", "reasoning")
    assert.equal(session.value("reasoning-input"), secondReasoning)
    await tap(session, "reasoning-next", "other-side")
    await enter(session, "other-side-input", "Черновик для проверки пропуска.\nВторая строка.")
    await tap(session, "skip-other-side", "outcome", true)
    await tap(session, "change-position", "confirmation")
    screenText(session, "Ответ сохранён.")
    await tap(session, "back-home", "home")
    const { version, entries: [first, second, ...extras] } = JSON.parse(disk.get(storageKey))
    assert.equal(version, 1)
    assert.equal(extras.length, 0)
    assert.notEqual(first.id, second.id)
    assert.ok(Date.parse(second.completedAt) >= Date.parse(first.completedAt))
    assert.equal(first.reasoning, firstReasoning)
    assert.equal(first.otherSideArgument, argument)
    assert.deepEqual([first.initialPosition, first.finalPosition, first.skippedOtherSide], ["A", "A", false])
    assert.equal(second.reasoning, secondReasoning)
    assert.equal(Object.hasOwn(second, "otherSideArgument"), false)
    assert.deepEqual([second.initialPosition, second.finalPosition, second.skippedOtherSide], ["B", "A", true])
    await openHistory(session, 2, 1)
    screenText(session, "Позиция изменена")
    await verifyRecord(session, 0, second)
    await tap(session, "passage-back", "history")
    await verifyRecord(session, 1, first)
    assert.deepEqual(session.warnings, [])

    session.dispose()
    session = await launch()
    await openHistory(session, 2, 1)
    await verifyRecord(session, 1, first)
    await tap(session, "passage-back", "history")
    await verifyRecord(session, 0, second)
    await tap(session, "delete-record", "history-record")
    await tap(session, "cancel-delete", "history-record")
    assert.equal(JSON.parse(disk.get(storageKey)).entries.length, 2)
    await tap(session, "delete-record", "history-record")
    await tap(session, "confirm-delete", "history")
    screenText(session, "Запись удалена.")
    assert.deepEqual(JSON.parse(disk.get(storageKey)).entries, [first])
    assert.equal(session.find("history-row-1"), null)
    assert.deepEqual(session.warnings, [])

    session.dispose()
    session = await launch()
    await openHistory(session, 1, 0)
    await verifyRecord(session, 0, first)
    assert.deepEqual(session.warnings, [])
    await tap(session, "passage-back", "history")
    await tap(session, "passage-back", "mirror")
    await tap(session, "back-home", "home")
    await tap(session, "open-offline", "offline")
    await tap(session, "open-classics", "classics")
    const cardTitles = classicExperiments
      .map(({ id }) => requiredNode(session, "classic-" + id).children[0].children[0])
    assert.equal(new Set(cardTitles.map(node => node.rect.x)).size, 1, "Classic cards have different left indents")
    await tap(session, "classic-theseus", "classic-experiment")
    await enter(session, "classic-input", firstReasoning)
    await tap(session, "classic-next", "classic-follow-up", true)
    await enter(session, "classic-addition", argument)
    await tap(session, "passage-back", "draft-exit-confirmation", true)
    await tap(session, "stay-with-draft", "classic-follow-up")
    assert.equal(session.value("classic-addition"), argument)
    await enter(session, "classic-addition", argument)
    failClassicWrite = true
    await tap(session, "classic-save", "classic-confirmation", true)
    screenText(session, "Ответ доступен в текущем сеансе")
    assert.equal(disk.has(classicKey), false)
    failClassicWrite = false
    await tap(session, "classic-retry", "classic-confirmation")
    screenText(session, "Ответ сохранён.")
    const savedClassics = JSON.parse(disk.get(classicKey))
    assert.equal(savedClassics.entries.length, 1)
    assert.equal(savedClassics.entries[0].answer, firstReasoning)
    assert.equal(savedClassics.entries[0].addition, argument)
    assert.deepEqual(JSON.parse(disk.get(storageKey)).entries, [first])

    session.dispose()
    session = await launch()
    await tap(session, "open-offline", "offline")
    await tap(session, "open-classics", "classics")
    await tap(session, "classic-open-answers", "classic-answers")
    await tap(session, "classic-answer-0", "classic-answer")
    assert.equal(requiredNode(session, "classic-saved-answer").text, firstReasoning)
    assert.equal(requiredNode(session, "classic-saved-addition").text, argument)
    assert.deepEqual(session.warnings, [])
    session.dispose()
    seedQuestionTimelines(disk)
    session = await launch()
    await verifyQuestionTimelines(session)
    assert.deepEqual(session.warnings, [])
    await tap(session, "passage-back", "question-timeline")
    await tap(session, "passage-back", "answer-changes")
    await tap(session, "changes-dilemma-01", "question-timeline")
    await tap(session, "timeline-row-0", "history-record")
    await tap(session, "delete-record", "history-record")
    const saved = disk.get(storageKey)
    await tap(session, "back-home", "home")
    assert.equal(disk.get(storageKey), saved, "Home confirmed deletion")
    session.dispose()
    seedQuestionTimelines(disk)
    for (const key of [storageKey, classicKey]) {
      const seeded = JSON.parse(disk.get(key))
      disk.set(key, JSON.stringify({ ...seeded, entries: [
        { ...seeded.entries[0], completedAt: "2020-10-01T13:00:00.000Z" },
      ] }))
    }
    session = await launch()
    await verifyRepeatAnswers(session, disk)
    assert.deepEqual(session.warnings, [])
    console.log(name + ": восстановление, хронология, выход с черновиком, кнопка «На главную» и повторные ответы проверены")
  } finally {
    session.dispose()
    delete globalThis.__paradoxTestStorage
  }
}

async function verifyExpandedCatalogs(session) {
  const addedCategories = Object.entries(categoryTitles)
  let revisedDilemmaId = ""
  const stats = async (count, revisions, revisionId) => {
    await tap(session, "open-mirror", "mirror")
    screenText(session, "Завершено дилемм: " + count)
    screenText(session, "Пересмотров позиции: " + revisions)
    assert.ok(session.find("open-history") && session.find("open-answer-changes"))
    if (revisionId) {
      assert.match(requiredNode(session, "mirror-observation-0").text,
        new RegExp("исходный выбор в дилемме №" + revisionId))
    } else if (count < 3) {
      assert.equal(session.find("mirror-observation-0"), null)
      assert.equal(session.find("недостаточно ответов"), null)
    }
    await tap(session, "back-home", "home")
  }
  await stats(0, 0)
  const viewport = requiredNode(session, "page-scroll").rect
  for (const target of ["PARADOX", "featured-title", "featured-start"]) {
    const { y, height } = requiredNode(session, target).rect
    assert.ok(y >= viewport.y && y + height <= viewport.y + viewport.height, target + " requires scrolling")
  }
  await tap(session, "open-offline", "offline")
  await tap(session, "open-random", "dilemma")
  assert.ok(dilemmas.some(item => item.title === requiredNode(session, "dilemma-title").text))
  await tap(session, "back-home", "home")

  for (const [index, [category, title]] of addedCategories.entries()) {
    await tap(session, "open-offline", "offline")
    await tap(session, "open-categories", "categories")
    const button = requiredNode(session, "open-" + category)
    const label = requiredNode(session, title)
    assert.equal(label.text, title)
    assert.equal((label.lines ?? [label.text]).join(" "), title)
    assert.ok(label.rect.x >= button.rect.x && label.rect.x + label.rect.width <= button.rect.x + button.rect.width)
    await tap(session, "open-" + category, "dilemma")
    const selectedTitle = requiredNode(session, "dilemma-title").text
    const selectedDilemma = dilemmas.find(dilemma => dilemma.title === selectedTitle)
    assert.ok(selectedDilemma && selectedDilemma.category === category,
      "The selected dilemma should belong to " + category)
    screenText(session, title + " · Дилемма №" + selectedDilemma.id)
    await tap(session, "choose-A", "counter-A")
    await tap(session, "open-reasoning", "reasoning")
    await enter(session, "reasoning-input", "Проверочное рассуждение для дилеммы " + selectedDilemma.id)
    if (index === 0) {
      await tap(session, "passage-back", "draft-exit-confirmation", true)
      await tap(session, "stay-with-draft", "reasoning")
      assert.equal(session.value("reasoning-input"), "Проверочное рассуждение для дилеммы " + selectedDilemma.id)
    }
    await tap(session, "reasoning-next", "other-side", index !== 0)
    await tap(session, "skip-other-side", "outcome")
    const revised = index === addedCategories.length - 1
    if (revised) revisedDilemmaId = selectedDilemma.id
    await tap(session, revised ? "change-position" : "keep-position", "confirmation")
    await tap(session, "back-home", "home")
    await stats(index + 1, revised ? 1 : 0, revised ? selectedDilemma.id : undefined)
  }

  const addedExperiments = classicExperiments.slice(6)
  await tap(session, "open-offline", "offline")
  await tap(session, "open-classics", "classics")
  for (const { id, title, followUp } of addedExperiments) {
    await tap(session, "classic-" + id, "classic-experiment")
    screenText(session, title)
    await enter(session, "classic-input", "Мой первый ответ. " + title)
    await tap(session, "classic-next", "classic-follow-up", true)
    screenText(session, followUp)
    await tap(session, "classic-save", "classic-confirmation")
    await tap(session, "passage-back", "classics")
  }
  await tap(session, "classic-open-answers", "classic-answers")
  for (const [index, { title }] of [...addedExperiments].reverse().entries()) {
    // After each repeat the newest answer shifts the untouched originals by one row.
    await tap(session, "classic-answer-" + (index * 2), "classic-answer")
    screenText(session, title)
    assert.equal(requiredNode(session, "classic-saved-answer").text, "Мой первый ответ. " + title)
    await tap(session, "answer-again", "classic-experiment")
    screenText(session, title)
    assert.equal(session.value("classic-input"), "")
    await enter(session, "classic-input", "Мой второй ответ. " + title)
    await tap(session, "classic-next", "classic-follow-up", true)
    await tap(session, "classic-save", "classic-confirmation")
    await tap(session, "compare-answers", "question-timeline")
    assert.equal(session.find("timeline-row-2"), null)
    await tap(session, "timeline-row-1", "classic-answer")
    assert.equal(requiredNode(session, "classic-previous-answer").text, "Мой первый ответ. " + title)
    assert.equal(requiredNode(session, "classic-saved-answer").text, "Мой второй ответ. " + title)
    await tap(session, "passage-back", "question-timeline")
    await tap(session, "passage-back", "classic-answers")
  }
  await tap(session, "back-home", "home")
  await stats(addedCategories.length, 1, revisedDilemmaId)
  await tap(session, "open-mirror", "mirror")
  await tap(session, "open-answer-changes", "answer-changes")
  for (const { id } of addedExperiments) {
    const row = requiredNode(session, "changes-classic-" + id)
    assert.ok(row.children[0].children.some(node => node.text === "Попыток: 2"))
  }
}

for (const { name, ...profile } of profiles) {
  const disk = new Map()
  globalThis.__paradoxTestStorage = {
    get: key => disk.get(key) ?? null,
    set: (key, value) => disk.set(key, value),
    remove: key => disk.delete(key),
  }
  const session = await createSession(
    "Object.assign(_creatorStorage, globalThis.__paradoxTestStorage);\nMath.random = () => 0.99;\n" + bundle,
    profile,
  )
  try {
    await verifyExpandedCatalogs(session)
    assert.deepEqual(session.warnings, [])
    console.log(name + ": новые категории и эксперименты, случайный выбор и состояния статистики проверены")
  } finally {
    session.dispose()
    delete globalThis.__paradoxTestStorage
  }
}
