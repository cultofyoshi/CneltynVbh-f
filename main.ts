import { chronologicalAttempts, groupAnswerHistory, positionComparison } from "./src/answerHistory"
import { classicMemory, personalityMemory } from "./src/personalityMemoryRuntime"
import { hasRevisedPosition, type CompletedPassage } from "./src/personalityMemory"
import { buildPersonalityProfile, mirrorObservations } from "./src/personalityProfile"
import { newestPassages, reasoningPreview } from "./src/history"
import { classicExperiments, type ClassicExperiment } from "./src/classicExperiments"
import { createClassicAnswer, type ClassicAnswer } from "./src/classicMemory"
import { categoryDescriptions, categoryTitles, dilemmas, type Category, type Dilemma } from "./src/dilemmas"
import { counterargumentFor, createCategoryDilemmaPicker, pickDifferentDilemma, type Position } from "./src/passage"
import { createReflectionSession, hasDraftText, oppositePosition, otherSideFor, type ReflectionSession, type FinalDecision, type OtherSideAnswer } from "./src/reflection"

const categories = Object.keys(categoryTitles) as Category[]
const pageColor = "#1b151e"
const accentColor = "#7b326e"
const accentPressed = "#592151"
const surfaceColor = "#302430"
const surfacePressed = "#473345"
const primaryText = "#fff6f3"
const mutedColor = "#d4becd"
const accentText = "#e4b6dc"
const gutter = 20
const surfaceRadius = 20
const transition = { transition: "none" } as const
const nextCategoryDilemma = createCategoryDilemmaPicker()
let previousOfflineDilemmaId: string | undefined

function action(label: string | ReturnType<typeof UIColumn>, name: string, onTap: () => void, accent = false) {
  const content = typeof label === "string"
    ? UIText(label).style({ color: primaryText, fontSize: accent ? 20 : 18,
      fontWeight: accent ? 700 : 500, flexShrink: 1 })
    : label
  return UIButton(content)
    .named(name)
    .style({ bgColor: accent ? accentColor : surfaceColor, px: 16, py: 12,
      minHeight: accent ? 56 : 48, minWidth: 0, justifyContent: "flex-start", alignItems: "center", borderRadius: surfaceRadius,
      $pressed: { bgColor: accent ? accentPressed : surfacePressed, opacity: 0.86 } })
    .onClick(onTap)
}

function body(text: string) {
  return UIText(text).style({ color: "#efe1e9", fontSize: 19, lineHeight: 26 })
}

function caption(text: string) {
  return UIText(text).style({ color: mutedColor, fontSize: 17, lineHeight: 22 })
}

function intro(title: string, description: string) {
  return UIColumn(heading(title), body(description)).style({ gap: 6 })
}

function textBlock(label: string, text: string, name?: string) {
  const value = body(text)
  if (name) value.named(name)
  return UIColumn(caption(label), value).style({ gap: 4 })
}

type PageOptions = {
  footer?: ReturnType<typeof UIColumn>
  hasDraft?: () => boolean
  beforeHome?: () => void
  showHomeShortcut?: boolean
}

function homeShortcut(options: PageOptions) {
  return UIButton(UIRow(
    UIImage(assetIcon("lucide:house", { color: "#ffffff" })).style({ width: 18, height: 18 }),
    UIText("На главную").style({ color: "#ffffff", fontSize: 16, fontWeight: 700 })
  ).style({ gap: 8, alignItems: "center" }))
    .named("back-home")
    .style({
      minHeight: 44, px: 14, py: 10, borderRadius: 24, bgColor: accentColor,
      $pressed: { bgColor: accentPressed, opacity: 0.86 },
    })
    .onClick(() => {
      options.beforeHome?.()
      if (options.hasDraft?.()) confirmDraftExit(
        "Выйти на главную", "discard-and-go-home", goHome)
      else goHome()
    })
}

function page(name: string, content: ReturnType<typeof UIColumn>, options: PageOptions = {}) {
  const footer = options.footer ? [options.footer] : []
  if (options.showHomeShortcut !== false) {
    footer.push(UIColumn(homeShortcut(options))
      .style({ alignItems: "flex-end", flexShrink: 0, px: gutter, pt: 4, pb: 4 })
      .named("home-shortcut-footer"))
  }
  return UIScreen(
    UIImage(asset("./assets/home-orbits-bottom.jpg")).style({
      position: "absolute", left: 0, right: 0, bottom: 0, height: 230, objectFit: "fill",
      opacity: 0.68,
    }),
    UIScrollable(content).style({ flexGrow: 1, flexShrink: 1,
      px: gutter, pt: 12, pb: 16 }).named("page-scroll"),
    ...footer
  ).style({ bgColor: pageColor, justifyContent: "flex-start",
    pt: "comfort-top", pb: "comfort-bottom",
    pl: "safe-left", pr: "safe-right" }).named(name)
}

function heading(text: string) {
  return UIText(text).style({ color: primaryText, fontSize: 30, fontWeight: 700 })
}

function metadata(dilemma: Dilemma) {
  return UIText(categoryTitles[dilemma.category] + " · Дилемма №" + dilemma.id)
    .style({ color: accentText, fontSize: 16, fontWeight: 600 })
}

function positionLabel(position: Position) {
  return position === "A" ? "А" : "Б"
}

function positionText(dilemma: Dilemma, position: Position) {
  return position === "A" ? dilemma.positionA : dilemma.positionB
}

function goHome() {
  Router.pop(0, transition)
}

function confirmDraftExit(label: string, name: string, onDiscard: () => void) {
  const stay = () => Router.pop(-1, transition)
  Router.push(page("draft-exit-confirmation", UIColumn(
    intro("Выйти из прохождения?", "Черновик будет потерян."),
    action("Остаться", "stay-with-draft", stay),
    action(label, name, onDiscard, true)
  ).style({ gap: 16 }), { showHomeShortcut: false }).onBack(stay), transition)
}

function leaveRepeat(hasDraft: boolean) {
  if (hasDraft) confirmDraftExit("Вернуться к записи", "discard-and-return", () => Router.pop(-2, transition))
  else Router.pop(-1, transition)
}

function hasPassageDraft(session: ReflectionSession) {
  return hasDraftText(session.reasoning) || hasDraftText(session.otherSideDraft)
}

function back(label: string, beforePop?: () => void) {
  return action(label, "back", () => {
    beforePop?.()
    Router.pop(-1, transition)
  })
}

function validationText(text: string) {
  return UIText(text).style({ color: "#f1bdce", fontSize: 17 })
}

function draftField(name: string, placeholder: string, value: string, update: (text: string) => void) {
  const message = signal("")
  let storedValue = value
  const input = UITextArea().style({
    minHeight: 92, maxHeight: 168, px: 12, py: 12, fontSize: 19,
    bgColor: surfaceColor, color: "#ffffff", borderRadius: surfaceRadius,
    placeholder, placeholderColor: mutedColor, keyboardShrink: true,
    $focused: { bgColor: "#392939" },
  }).named(name)

  input.value = value
  input.onChange(text => {
    storedValue = text
    update(text)
    message.value = ""
  })

  function leave() {
    storedValue = input.value
    update(storedValue)
    input.blur()
  }

  function restore() {
    input.value = storedValue
  }

  return {
    content: UIColumn(input, UIColumn(() => message.value ? [validationText(message.value)] : []))
      .style({ gap: 4 }),
    leave,
    restore,
    read(prompt: string) {
      const text = input.value
      if (!hasDraftText(text)) {
        message.value = prompt
        return null
      }
      leave()
      return text
    },
  }
}

type PassageFlow = ReflectionSession & { repeat?: RepeatAttempt }

function openReasoning(dilemma: Dilemma, position: Position, session: PassageFlow) {
  const field = draftField("reasoning-input", "Твоё обоснование", session.reasoning,
    text => { session.reasoning = text })
  const screen = page("reasoning", UIColumn(
    intro("Своё рассуждение", "Почему ты выбрал эту позицию?"),
    textBlock("Твой выбор · " + positionLabel(position), positionText(dilemma, position)),
    field.content,
    action("Дальше", "reasoning-next", () => {
      if (field.read("Напиши хотя бы одну мысль, чтобы продолжить.") !== null) {
        openOtherSide(dilemma, position, session)
      }
    }, true),
    back("К контраргументу", field.leave)
  ).style({ gap: 16 }), { hasDraft: () => hasPassageDraft(session), beforeHome: field.leave })
    .onOpen(field.restore)
  Router.push(screen, transition)
}

function openOtherSide(dilemma: Dilemma, initial: Position, session: PassageFlow) {
  const side = otherSideFor(dilemma, initial)
  const field = draftField("other-side-input", "Аргумент за другую сторону", session.otherSideDraft,
    text => { session.otherSideDraft = text })
  const screen = page("other-side", UIColumn(
    intro("Другая сторона", "Попробуй привести сильный аргумент за противоположную позицию."),
    textBlock("Защити позицию · " + positionLabel(side.position), side.text),
    caption(side.hint),
    field.content,
    action("Дальше", "other-side-next", () => {
      const argument = field.read("Добавь аргумент или пропусти этот шаг.")
      if (argument !== null) openOutcome(dilemma, initial, session, { skipped: false, argument })
    }, true),
    action("Пропустить", "skip-other-side", () => {
      field.leave()
      openOutcome(dilemma, initial, session, { skipped: true })
    }),
    back("К рассуждению", field.leave)
  ).style({ gap: 16 }), { hasDraft: () => hasPassageDraft(session), beforeHome: field.leave })
    .onOpen(field.restore)
  Router.push(screen, transition)
}

function confirmCompletion(dilemma: Dilemma, session: PassageFlow, completed: CompletedPassage) {
  const result = signal(personalityMemory.save(completed))
  const repeat = session.repeat

  function editRejectedAnswer() {
    if (result.value.outcome === "invalid" && session.reopenRejected(completed)) {
      Router.pop(-1, transition)
    }
  }
  Router.replace(page("confirmation", UIColumn(
    heading(hasRevisedPosition(completed) ? "Ты изменил позицию" : "Ты остался при своём выборе"),
    textBlock("Итоговая позиция · " + positionLabel(completed.finalPosition),
      positionText(dilemma, completed.finalPosition)).style({ bgColor: surfaceColor, p: 16, borderRadius: surfaceRadius }),
    UIColumn(() => {
      const status = result.value
      if (status.outcome === "invalid") {
        return [
          validationText("Не удалось сохранить ответ."),
          body("Твоё рассуждение"),
          body(completed.reasoning),
          ...(completed.otherSideArgument === undefined ? [] : [
            body("Аргумент за другую сторону"), body(completed.otherSideArgument),
          ]),
          action("Вернуться к редактированию", "edit-rejected-answer", editRejectedAnswer),
        ]
      }
      if (status.persistence === "session-only") {
        return [
          caption("Ответ доступен в текущем сеансе и может исчезнуть после закрытия приложения."),
          action("Повторить сохранение", "retry-save", () => {
            const current = result.value
            if (current.outcome !== "invalid" && current.persistence === "session-only") {
              result.value = personalityMemory.save(completed)
            }
          }),
        ]
      }
      return [caption("Ответ сохранён.")]
    }).style({ gap: 12 }),
    UIColumn(() => repeat && result.value.outcome !== "invalid" ? repeatResultActions(repeat) : [])
      .style({ gap: 12 })
  ).style({ gap: 16 }), { hasDraft: () => result.value.outcome === "invalid" && hasPassageDraft(session) }).onBack(() => {
    if (result.value.outcome === "invalid") editRejectedAnswer()
    else if (repeat) repeat.returnToRecord()
    else goHome()
  }), transition)
}

function completionTime(completedAt: string) {
  return caption(date(completedAt).format("D MMMM YYYY, HH:mm", "ru")).named("completion-time")
}

function deleteAction(label: string, name: string, onTap: () => void) {
  return action(label, name, onTap).style({
    bgColor: "#482831", $pressed: { bgColor: "#62323c", opacity: 0.88 },
  })
}

function openPassageRecord(id: string, onRemoved: (message: string) => void,
  fromTimeline = false, comparison = "") {
  const entry = personalityMemory.getAll().find(record => record.id === id)
  const dilemma = entry && dilemmas.find(item => item.id === entry.dilemmaId)
  if (!entry || !dilemma) return

  const confirming = signal(false)
  function removeRecord() {
    if (!confirming.value) return
    confirming.value = false
    const removal = personalityMemory.remove(id)
    onRemoved(removal.persistence === "session-only"
      ? "Запись удалена в текущем сеансе и может вернуться после перезапуска."
      : "Запись удалена.")
    Router.pop(-1, transition)
  }
  function goBack() {
    if (confirming.value) confirming.value = false
    else Router.pop(-1, transition)
  }

  Router.push(page("history-record", UIColumn(
    metadata(dilemma),
    UIColumn(heading(dilemma.title), completionTime(entry.completedAt)).style({ gap: 5 }),
    body(dilemma.question),
    textBlock("Исходная позиция · " + positionLabel(entry.initialPosition), positionText(dilemma, entry.initialPosition)),
    textBlock("Итоговая позиция · " + positionLabel(entry.finalPosition), positionText(dilemma, entry.finalPosition)),
    ...(comparison ? [body(comparison)] : []),
    textBlock("Твоё рассуждение", entry.reasoning, "record-reasoning"),
    textBlock("Аргумент за другую сторону", entry.skippedOtherSide
      ? "Шаг пропущен" : entry.otherSideArgument ?? "", "record-argument"),
    UIColumn(() => confirming.value ? [
      body("Удалить это прохождение из истории?"),
      deleteAction("Подтвердить удаление", "confirm-delete", removeRecord),
      action("Отмена", "cancel-delete", () => { confirming.value = false }),
    ] : [
      deleteAction("Удалить запись", "delete-record", () => { confirming.value = true }),
    ]).style({ gap: 12, pt: 4 }),
    UIColumn(() => confirming.value ? [] : [
      action("Ответить снова", "answer-again", () => {
        const repeat = repeatAttempt({ kind: "dilemma", item: dilemma }, fromTimeline)
        startDilemma(dilemma, { repeat })
      }, true),
    ]),
    action(fromTimeline ? "К попыткам" : "К истории", "back-to-history", goBack)
  ).style({ gap: 16 })).onBack(goBack), transition)
}

function deletionNotice(notice: { value: string }) {
  return UIColumn(() => notice.value ? [body(notice.value).style({ py: 8 })] : [])
    .style({ px: 20, flexShrink: 0 })
}

function openHistory() {
  const records = signal<CompletedPassage[]>([])
  const notice = signal("")

  const screen = page("history", UIColumn(
    heading("История"),
    UIColumn(() => records.value.length === 0
      ? [body("Здесь появятся завершённые дилеммы")]
      : records.value.map((entry, index) => {
        const title = dilemmas.find(item => item.id === entry.dilemmaId)?.title
        const number = "№" + entry.dilemmaId
        const card = infoCard(title ? number + " · " + title : "Дилемма " + number,
          completionTime(entry.completedAt),
          body("Итоговая позиция · " + positionLabel(entry.finalPosition)),
          ...(hasRevisedPosition(entry) ? [
            caption("Позиция изменена").style({ color: accentText }),
          ] : []),
          caption(reasoningPreview(entry.reasoning))
        )
        return action(card, "history-row-" + index, () => openPassageRecord(entry.id, message => { notice.value = message }))
      })).style({ gap: 12 }),
    back("К статистике")
  ).style({ gap: 16 }), { footer: deletionNotice(notice) }).onOpen(() => {
    records.value = newestPassages(personalityMemory.getAll())
  })
  Router.push(screen, transition)
}

const nextComparison = "Здесь появится сравнение после следующего ответа"

function openAnswerChanges() {
  const groups = signal(groupAnswerHistory([], []))
  Router.push(page("answer-changes", UIColumn(
    heading("Как менялись мои ответы"),
    UIColumn(() => {
      const { dilemmas: dilemmaGroups, classics: classicGroups } = groups.value
      if (dilemmaGroups.length === 0 && classicGroups.length === 0) {
        return [body("Заверши дилемму или мысленный эксперимент, чтобы увидеть ответы здесь.")]
      }
      return [
        ...(dilemmaGroups.length === 0 ? [] : [
          heading("Дилеммы").style({ fontSize: 22 }),
          ...dilemmaGroups.map(group => {
            const dilemma = dilemmas.find(item => item.id === group.id)
            return dilemma ? action(infoCard(dilemma.title, body("Попыток: " + group.count),
              completionTime(group.lastAnsweredAt)), "changes-dilemma-" + group.id,
              () => openQuestionTimeline({ kind: "dilemma", item: dilemma })) : null
          }),
        ]),
        ...(classicGroups.length === 0 ? [] : [
          heading("Популярные дилеммы").style({ fontSize: 22 }),
          ...classicGroups.map(group => {
            const experiment = classicExperiments.find(item => item.id === group.id)
            return experiment ? action(infoCard(experiment.title, body("Попыток: " + group.count),
              completionTime(group.lastAnsweredAt)), "changes-classic-" + group.id,
              () => openQuestionTimeline({ kind: "classic", item: experiment })) : null
          }),
        ]),
      ]
    }).style({ gap: 12 }),
    back("К статистике")
  ).style({ gap: 16 })).onOpen(() => {
    groups.value = groupAnswerHistory(personalityMemory.getAll(), classicMemory.getAll())
  }), transition)
}

type TimelineQuestion = { kind: "dilemma"; item: Dilemma } | { kind: "classic"; item: ClassicExperiment }

function repeatAttempt(question: TimelineQuestion, fromTimeline: boolean) {
  // The confirmation replaces the final input screen in each route.
  const repeatScreens = question.kind === "dilemma" ? 5 : 2
  return {
    returnToRecord: () => Router.pop(-repeatScreens, transition),
    compare() {
      Router.pop(-(repeatScreens + 1), transition)
      if (!fromTimeline) {
        openQuestionTimeline(question, question.kind === "dilemma" ? "К истории" : "К моим ответам")
      }
    },
  }
}

type RepeatAttempt = ReturnType<typeof repeatAttempt>

function repeatResultActions(repeat: RepeatAttempt) {
  return [
    action("Сравнить ответы", "compare-answers", repeat.compare, true),
    action("К записи", "back-to-answer-record", repeat.returnToRecord),
  ]
}

function openQuestionTimeline(question: TimelineQuestion, backLabel = "К списку вопросов") {
  const passages = signal<CompletedPassage[]>([])
  const answers = signal<ClassicAnswer[]>([])
  const notice = signal("")

  Router.push(page("question-timeline", UIColumn(
    UIColumn(heading(question.item.title), caption("Попытки от первой к последней")).style({ gap: 5 }),
    UIColumn(() => {
      const orderedPassages = passages.value
      const orderedAnswers = answers.value
      const count = question.kind === "dilemma" ? orderedPassages.length : orderedAnswers.length
      if (count === 0) return [body("Для этого вопроса пока нет ответов.")]
      const rows = question.kind === "dilemma"
        ? orderedPassages.map((entry, index) => {
          const previous = orderedPassages[index - 1]
          const comparison = previous ? positionComparison(previous.finalPosition, entry.finalPosition) : ""
          return action(infoCard("Попытка " + (index + 1), completionTime(entry.completedAt),
            body(reasoningPreview(entry.reasoning)), ...(comparison ? [body(comparison)] : [])),
          "timeline-row-" + index, () => openPassageRecord(entry.id, message => { notice.value = message },
            true, comparison))
        })
        : orderedAnswers.map((entry, index) => action(
          infoCard("Попытка " + (index + 1), completionTime(entry.completedAt), body(reasoningPreview(entry.answer))),
          "timeline-row-" + index,
          () => openClassicRecord(entry.id, true, orderedAnswers[index - 1])
        ))
      return count === 1 ? [...rows, body(nextComparison)] : rows
    }).style({ gap: 12 }),
    back(backLabel)
  ).style({ gap: 16 }), { footer: deletionNotice(notice) }).onOpen(() => {
    if (question.kind === "dilemma") {
      passages.value = chronologicalAttempts(personalityMemory.getAll()
        .filter(entry => entry.dilemmaId === question.item.id))
    } else {
      answers.value = chronologicalAttempts(classicMemory.getAll()
        .filter(entry => entry.experimentId === question.item.id))
    }
  }), transition)
}

function openMirror() {
  const profile = signal(buildPersonalityProfile(personalityMemory.getAll()))
  Router.push(page("mirror", UIColumn(
    heading("Моя статистика"),
    UIColumn(
      UIText(() => "Завершено дилемм: " + profile.value.completedCount)
        .style({ color: "#ffffff", fontSize: 17, fontWeight: 700 }),
      UIText(() => "Пересмотров позиции: " + profile.value.revisions)
        .style({ color: mutedColor, fontSize: 16 })
    ).style({ gap: 5, p: 14, borderRadius: surfaceRadius, bgColor: surfaceColor }),
    action("История", "open-history", openHistory),
    action("Как менялись мои ответы", "open-answer-changes", openAnswerChanges),
    UIColumn(() => mirrorObservations(profile.value)
      .map((text, index) => body(text).named("mirror-observation-" + index))).style({ gap: 16 })
  ).style({ gap: 16 })).onOpen(() => {
    profile.value = buildPersonalityProfile(personalityMemory.getAll())
  }), transition)
}

function openOutcome(dilemma: Dilemma, initial: Position, session: PassageFlow, otherSide: OtherSideAnswer) {
  function finish(decision: FinalDecision) {
    const completed = session.complete(decision, otherSide)
    if (!completed) return

    confirmCompletion(dilemma, session, completed)
  }

  const opposite = oppositePosition(initial)
  Router.push(page("outcome", UIColumn(
    intro("Итог", "После рассуждения ты сохраняешь свой выбор или меняешь позицию?"),
    textBlock("Исходная позиция · " + positionLabel(initial), positionText(dilemma, initial)),
    textBlock("Другая позиция · " + positionLabel(opposite), positionText(dilemma, opposite)),
    action("Оставить свой выбор", "keep-position", () => finish("keep"), true),
    action("Изменить позицию", "change-position", () => finish("change")),
    back("К другой стороне")
  ).style({ gap: 16 }), { hasDraft: () => hasPassageDraft(session) }), transition)
}

function openCounterargument(dilemma: Dilemma, position: Position, session: PassageFlow) {
  Router.push(page("counter-" + position, UIColumn(
    UIColumn(caption(dilemma.title), heading("Контраргумент")).style({ gap: 5 }),
    textBlock("Возражение к позиции " + positionLabel(position), counterargumentFor(dilemma, position)),
    textBlock("Твой выбор · " + positionLabel(position), positionText(dilemma, position)),
    action("Дальше", "open-reasoning", () => openReasoning(dilemma, position, session), true),
    action("К дилемме", "back-to-dilemma", () => Router.pop(-1, transition))
  ).style({ gap: 16 }), { hasDraft: () => hasPassageDraft(session) }), transition)
}

function openDilemma(category: Category) {
  const dilemma = nextCategoryDilemma(category)
  startDilemma(dilemma, { fromCategories: true })
}

function positionCard(dilemma: Dilemma, position: Position, onTap: () => void) {
  const letter = UIColumn(heading(positionLabel(position)).style({ fontSize: 18 }))
    .style({ width: 32, height: 32, flexShrink: 0, justifyContent: "center", alignItems: "center",
      bgColor: surfacePressed, borderRadius: 12 })
  const description = body(positionText(dilemma, position)).style({
    width: 0, flexGrow: 1, flexShrink: 1, flexBase: 0, minWidth: 0 })
  const row = UIRow(letter, description).style({ width: "100%", gap: 10, alignItems: "center" })
  return action(UIColumn(row).style({ width: "100%", flexShrink: 1, minWidth: 0 }), "choose-" + position, onTap)
    .style({ minHeight: 56, alignSelf: "stretch", py: 10, px: 14 })
}

function startDilemma(dilemma: Dilemma, { repeat, fromCategories }: {
  repeat?: RepeatAttempt
  fromCategories?: boolean
}) {
  const session: PassageFlow = Object.assign(createReflectionSession(dilemma), { repeat })
  function leave() {
    const hasDraft = hasPassageDraft(session)
    if (repeat) leaveRepeat(hasDraft)
    else if (hasDraft) {
      const label = fromCategories ? "Вернуться к категориям" : "Вернуться в офлайн-раздел"
      const name = fromCategories ? "discard-and-return-to-categories" : "discard-and-return-to-offline"
      confirmDraftExit(label, name, () => Router.pop(-2, transition))
    }
    else Router.pop(-1, transition)
  }
  function pick(position: Position) {
    session.chooseInitial(position)
    openCounterargument(dilemma, position, session)
  }

  const screen = page("dilemma", UIColumn(
    UIColumn(metadata(dilemma), heading(dilemma.title).named("dilemma-title")).style({ gap: 5 }),
    body(dilemma.question),
    positionCard(dilemma, "A", () => pick("A")),
    positionCard(dilemma, "B", () => pick("B")),
    ...(repeat ? [action("К записи", "back-to-answer-record", leave)] : []),
    ...(fromCategories ? [action("К категориям", "back-to-categories", leave)] : [])
  ).style({ gap: 12 }), { hasDraft: () => hasPassageDraft(session) })
  screen.onBack(leave)
  Router.push(screen, transition)
}

function openCategories() {
  Router.push(page("categories", UIColumn(
    heading("Категории"),
    ...categories.map(category => action(
      infoCard(categoryTitles[category], caption(categoryDescriptions[category])),
      "open-" + category, () => openDilemma(category)
    ).style({ py: 9 }))
  ).style({ gap: 8 })), transition)
}

function openOffline() {
  const dilemma = pickDifferentDilemma(Math.random(), previousOfflineDilemmaId ?? "")
  previousOfflineDilemmaId = dilemma.id
  Router.push(page("offline", UIColumn(
    intro("Офлайн", "Дилеммы и мысленные эксперименты доступны без подключения к сети."),
    action(UIColumn(heading("Случайная дилемма").style({ fontSize: 22 }),
      caption(dilemma.title).named("random-dilemma-title")).style({ gap: 4 }), "open-random",
      () => startDilemma(dilemma, {}), true),
    action(infoCard("Категории", caption("Выбери тему, над которой хочешь подумать")),
      "open-categories", openCategories),
    action(infoCard("Популярные дилеммы", caption("Классические мысленные эксперименты со свободным ответом")),
      "open-classics", openClassics)
  ).style({ gap: 14 })), transition)
}

function openClassicAnswers() {
  const answers = signal<ClassicAnswer[]>([])
  Router.push(page("classic-answers", UIColumn(
    heading("Мои ответы"),
    UIColumn(() => answers.value.length === 0 ? [body("Здесь появятся ответы на мысленные эксперименты.")] : answers.value.map((entry, index) => {
      const experiment = classicExperiments.find(item => item.id === entry.experimentId)
      if (!experiment) return null
      return action(infoCard(experiment.title, completionTime(entry.completedAt),
        body(reasoningPreview(entry.answer))), "classic-answer-" + index, () => openClassicRecord(entry.id))
    })).style({ gap: 16 }),
    back("К подборке")
  ).style({ gap: 16 })).onOpen(() => {
    answers.value = newestPassages(classicMemory.getAll())
  }), transition)
}

function openClassicRecord(id: string, fromTimeline = false, previous?: ClassicAnswer) {
  const entry = classicMemory.getAll().find(item => item.id === id)
  const experiment = entry && classicExperiments.find(item => item.id === entry.experimentId)
  if (!entry || !experiment) return

  function answerContent(answer: ClassicAnswer, label?: string) {
    return UIColumn(
      ...(label ? [UIColumn(heading(label).style({ fontSize: 22 }), completionTime(answer.completedAt))
        .style({ gap: 4 })] : []),
      body(answer.answer).named(label === "Предыдущий ответ" ? "classic-previous-answer" : "classic-saved-answer"),
      ...(answer.addition === undefined ? [] : [
        body(experiment.followUp),
        body(answer.addition).named(label === "Предыдущий ответ" ? "classic-previous-addition" : "classic-saved-addition"),
      ])
    ).style({ gap: 12 })
  }

  Router.push(page("classic-answer", UIColumn(
    UIColumn(heading(experiment.title), ...(previous ? [] : [completionTime(entry.completedAt)]))
      .style({ gap: 5 }),
    body(experiment.question),
    ...(previous ? [answerContent(previous, "Предыдущий ответ")] : []),
    answerContent(entry, previous ? "Текущий ответ" : undefined),
    action("Ответить снова", "answer-again", () => {
      const repeat = repeatAttempt({ kind: "classic", item: experiment }, fromTimeline)
      openClassicExperiment(experiment, repeat)
    }, true),
    back(fromTimeline ? "К попыткам" : "К моим ответам")
  ).style({ gap: 16 })), transition)
}

function infoCard(title: string, ...details: ReturnType<typeof UIText>[]) {
  return UIColumn(
    UIText(title).style({ color: primaryText, fontSize: 20, fontWeight: 700 }),
    ...details
  ).style({ flexGrow: 1, flexShrink: 1, minWidth: 0, alignSelf: "stretch", gap: 6 })
}

function openClassicExperiment(experiment: ClassicExperiment, repeat?: RepeatAttempt) {
  let answer = ""
  let addition = ""
  const hasDraft = () => hasDraftText(answer) || hasDraftText(addition)

  function openFollowUp() {
    const field = draftField("classic-addition", "Дополнение по желанию", addition, value => { addition = value })
    const error = signal("")
    let submitted = false

    function save() {
      if (submitted) return
      field.leave()
      const completed = createClassicAnswer(experiment.id, answer, addition)
      if (!completed) return
      submitted = true
      const result = signal(classicMemory.save(completed))
      if (result.value.outcome === "invalid") {
        submitted = false
        error.value = "Не удалось сохранить ответ. Проверь его и попробуй ещё раз."
        return
      }

      function goToCollection() {
        Router.pop(-2, transition)
      }

      Router.replace(page("classic-confirmation", UIColumn(
        heading(experiment.title),
        UIColumn(() => {
          const status = result.value
          if (status.outcome === "invalid") return [body("Не удалось сохранить ответ.")]
          if (status.persistence === "session-only") {
            return [
              body("Ответ доступен в текущем сеансе и может исчезнуть после закрытия приложения."),
              action("Повторить сохранение", "classic-retry", () => {
                const current = result.value
                if (current.outcome !== "invalid" && current.persistence === "session-only") {
                  result.value = classicMemory.save(completed)
                }
              }),
            ]
          }
          return [body("Ответ сохранён.")]
        }).style({ gap: 12 }),
        ...(repeat ? repeatResultActions(repeat) : [action("К подборке", "classic-back-to-collection", goToCollection, true)])
      ).style({ gap: 16 })).onBack(repeat?.returnToRecord ?? goToCollection), transition)
    }

    const screen = page("classic-follow-up", UIColumn(
      intro("Уточняющий вопрос", experiment.followUp),
      field.content,
      UIColumn(() => error.value ? [validationText(error.value)] : []),
      action("Сохранить ответ", "classic-save", save, true),
      back("К первому вопросу", field.leave)
    ).style({ gap: 16 }), { hasDraft, beforeHome: field.leave }).onOpen(field.restore)
    Router.push(screen, transition)
  }

  const field = draftField("classic-input", "Твой ответ", answer, value => { answer = value })
  const leave = () => {
    field.leave()
    if (repeat) leaveRepeat(hasDraft())
    else if (hasDraft()) confirmDraftExit("Вернуться к подборке", "discard-and-return-to-collection",
      () => Router.pop(-2, transition))
    else Router.pop(-1, transition)
  }
  const screen = page("classic-experiment", UIColumn(
    heading(experiment.title),
    body(experiment.situation),
    body(experiment.question),
    field.content,
    action("Дальше", "classic-next", () => {
      if (field.read("Напиши хотя бы одну мысль, чтобы продолжить.") !== null) openFollowUp()
    }, true),
    repeat ? action("К записи", "back-to-answer-record", leave) : action("К подборке", "back", leave)
  ).style({ gap: 16 }), { hasDraft, beforeHome: field.leave })
  screen.onOpen(field.restore)
  screen.onBack(leave)
  Router.push(screen, transition)
}

function openClassics() {
  Router.push(page("classics", UIColumn(
    intro("Популярные дилеммы", "Выбери эксперимент и ответь своими словами."),
    action("Мои ответы", "classic-open-answers", openClassicAnswers, true),
    ...classicExperiments.map(experiment => action(
      infoCard(experiment.title, body(experiment.description)),
      "classic-" + experiment.id,
      () => openClassicExperiment(experiment)
    ))
  ).style({ gap: 14 })), transition)
}

const homeActionInset = 14

function homeRow(title: string, description: string, name: string, onTap: () => void) {
  const copy = UIColumn(
    heading(title).style({ fontSize: 22, lineHeight: 27 }),
    caption(description)
  ).style({ width: 0, flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 4 })
  const arrow = UIText("›").style({ color: accentText, fontSize: 28, flexShrink: 0 })
  return UIButton(UIRow(copy, arrow).style({ width: "100%", gap: 10, alignItems: "center" }))
    .named(name).style({ mx: -homeActionInset, px: homeActionInset, py: 15,
      minHeight: 72, borderBottomWidth: 1, borderBottomColor: "#443344",
      $pressed: { bgColor: surfacePressed } })
    .onClick(onTap)
}

const statisticsButton = UIButton(UIRow(
  UIRow(...[7, 12, 17].map(height =>
    UIColumn().style({ width: 4, height, borderRadius: 2, bgColor: accentText })
  )).style({ gap: 3, alignItems: "flex-end" }),
  UIText("Моя статистика").style({ color: accentText, fontSize: 18, fontWeight: 700 })
).style({ gap: 10, alignItems: "center" })).named("open-mirror")
  .style({ mx: -homeActionInset, px: homeActionInset, minHeight: 48, alignSelf: "flex-start",
    borderRadius: surfaceRadius, $pressed: { bgColor: surfacePressed } }).onClick(openMirror)

Router.init(UIScreen(
  UIImage(asset("./assets/home-glow.jpg")).style({
    position: "absolute", top: 0, right: 0, bottom: 0, left: 0, objectFit: "fill",
  }),
  UIColumn(UIScrollable(UIColumn(
    UIColumn(
      heading("PARADOX").style({ color: "#efc4e5", fontSize: 20, letterSpacing: 3 }),
      heading("Проверь, почему ты так думаешь").style({ fontSize: 30, lineHeight: 34 }),
      caption("Выбери позицию, столкнись с возражением и реши, остался ли ты при своём мнении")
    ).style({ gap: 8 }),
    UIColumn(
      homeRow("Офлайн", "Случайная дилемма, категории и популярные эксперименты", "open-offline", openOffline),
      statisticsButton
    )
  ).style({ gap: 16 })).style({ flexGrow: 1, px: gutter + homeActionInset, pt: 12, pb: 16 })
    .named("page-scroll")).style({ flexGrow: 1, pt: "safe-top", pb: "safe-bottom", pl: "safe-left", pr: "safe-right" })
).style({ bgColor: pageColor }).named("home"))
