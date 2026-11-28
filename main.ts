import { classicMemory, personalityMemory } from "./src/personalityMemoryRuntime"
import { hasRevisedPosition, type CompletedPassage } from "./src/personalityMemory"
import { buildPersonalityProfile, mirrorObservations } from "./src/personalityProfile"
import { newestPassages, reasoningPreview } from "./src/history"
import { classicExperiments, type ClassicExperiment } from "./src/classicExperiments"
import { createClassicAnswer } from "./src/classicMemory"
import { categoryTitles, dilemmas, type Category, type Dilemma } from "./src/dilemmas"
import { counterargumentFor, pickDilemma, type Position } from "./src/passage"
import { createReflectionSession, hasDraftText, oppositePosition, otherSideFor, type ReflectionSession, type FinalDecision, type OtherSideAnswer } from "./src/reflection"

const categories = Object.keys(categoryTitles) as Category[]
const accentColor = "#603bb0"
const transition = { transition: "none" } as const

function action(label: string | ReturnType<typeof UIColumn>, name: string, onTap: () => void, accent = false) {
  const content = typeof label === "string"
    ? UIText(label).style({ color: "#ffffff", fontSize: 18, flexShrink: 1 })
    : label
  return UIButton(content)
    .named(name)
    .style({ bgColor: accent ? accentColor : "#26242c", px: 16, py: 14,
      minHeight: 44, alignItems: "flex-start", borderRadius: 8, $pressed: { opacity: 0.75 } })
    .onClick(onTap)
}

function body(text: string) {
  return UIText(text).style({ color: "#e1dce9", fontSize: 18 })
}

function page(name: string, content: ReturnType<typeof UIColumn>, footer?: ReturnType<typeof UIColumn>) {
  return UIScreen(
    UIScrollable(content).style({ flexGrow: 1, px: 20, py: 12 }).named("page-scroll"),
    ...(footer ? [footer] : [])
  ).style({ bgColor: "#141318", pt: "comfort-top", pb: "comfort-bottom",
    pl: "safe-left", pr: "safe-right" }).named(name)
}

function heading(text: string) {
  return UIText(text).style({ color: "#ffffff", fontSize: 30, fontWeight: 700 })
}

function metadata(dilemma: Dilemma) {
  return UIText(categoryTitles[dilemma.category] + " · Дилемма №" + dilemma.id)
    .style({ color: "#c0a9f8", fontSize: 16 })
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

function back(label: string, beforePop?: () => void) {
  return action(label, "back", () => {
    beforePop?.()
    Router.pop(-1, transition)
  })
}

function draftField(name: string, placeholder: string, value: string, update: (text: string) => void) {
  const message = signal("")
  const input = UITextArea().style({
    minHeight: 104, maxHeight: 176, px: 12, py: 12, fontSize: 18,
    bgColor: "#26242c", color: "#ffffff", borderRadius: 8,
    placeholder, placeholderColor: "#b8b0c4", keyboardShrink: true,
  }).named(name)

  input.value = value
  input.onChange(text => {
    update(text)
    message.value = ""
  })

  function leave() {
    update(input.value)
    input.blur()
  }

  return {
    input,
    leave,
    feedback: UIText(() => message.value).style({ color: "#c0a9f8", fontSize: 16 }),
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

function openReasoning(dilemma: Dilemma, position: Position, session: ReflectionSession) {
  const field = draftField("reasoning-input", "Твоё обоснование", session.reasoning,
    text => { session.reasoning = text })
  Router.push(page("reasoning", UIColumn(
    heading("Своё рассуждение"),
    body("Твой выбор · " + positionLabel(position)),
    body(positionText(dilemma, position)),
    body("Почему ты выбрал эту позицию?"),
    field.input,
    field.feedback,
    action("Дальше", "reasoning-next", () => {
      if (field.read("Напиши хотя бы одну мысль, чтобы продолжить.") !== null) {
        openOtherSide(dilemma, position, session)
      }
    }, true),
    back("К контраргументу", field.leave)
  ).style({ gap: 16 })), transition)
}

function openOtherSide(dilemma: Dilemma, initial: Position, session: ReflectionSession) {
  const side = otherSideFor(dilemma, initial)
  const field = draftField("other-side-input", "Аргумент за другую сторону", session.otherSideDraft,
    text => { session.otherSideDraft = text })
  Router.push(page("other-side", UIColumn(
    heading("Другая сторона"),
    body("Защити позицию · " + positionLabel(side.position)),
    body(side.text),
    body(side.hint),
    field.input,
    field.feedback,
    action("Дальше", "other-side-next", () => {
      const argument = field.read("Добавь аргумент или пропусти этот шаг.")
      if (argument !== null) openOutcome(dilemma, initial, session, { skipped: false, argument })
    }, true),
    action("Пропустить", "skip-other-side", () => {
      field.leave()
      openOutcome(dilemma, initial, session, { skipped: true })
    }),
    back("К рассуждению", field.leave)
  ).style({ gap: 16 })), transition)
}

function confirmCompletion(dilemma: Dilemma, session: ReflectionSession, completed: CompletedPassage) {
  const result = signal(personalityMemory.save(completed))

  function editRejectedAnswer() {
    if (result.value.outcome === "invalid" && session.reopenRejected(completed)) {
      Router.pop(-1, transition)
    }
  }
  Router.replace(page("confirmation", UIColumn(
    heading("Позиция выбрана"),
    body("Итоговая позиция · " + positionLabel(completed.finalPosition)),
    body(positionText(dilemma, completed.finalPosition)),
    UIColumn(() => {
      const status = result.value
      if (status.outcome === "invalid") {
        return [
          body("Не удалось сохранить ответ."),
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
          body("Ответ доступен в текущем сеансе и может исчезнуть после закрытия приложения."),
          action("Повторить сохранение", "retry-save", () => {
            const current = result.value
            if (current.outcome !== "invalid" && current.persistence === "session-only") {
              result.value = personalityMemory.save(completed)
            }
          }),
        ]
      }
      return [body("Ответ сохранён.")]
    }).style({ gap: 12 }),
    action("На главную", "back-home", goHome, true)
  ).style({ gap: 16 })).onBack(() => {
    if (result.value.outcome === "invalid") editRejectedAnswer()
    else goHome()
  }), transition)
}

function completionTime(completedAt: string) {
  return UIText(date(completedAt).format("D MMMM YYYY, HH:mm", "ru"))
    .style({ fontSize: 15, color: "#b8b0c4" }).named("completion-time")
}

function openHistory() {
  const records = signal<CompletedPassage[]>([])
  const notice = signal("")

  function openRecord(id: string) {
    const entry = personalityMemory.getAll().find(record => record.id === id)
    const dilemma = entry && dilemmas.find(item => item.id === entry.dilemmaId)
    if (!entry || !dilemma) return

    const confirming = signal(false)
    function removeRecord() {
      if (!confirming.value) return
      confirming.value = false
      const removal = personalityMemory.remove(id)
      notice.value = removal.persistence === "session-only"
        ? "Запись удалена в текущем сеансе и может вернуться после перезапуска."
        : "Запись удалена."
      Router.pop(-1, transition)
    }
    function goBack() {
      if (confirming.value) confirming.value = false
      else Router.pop(-1, transition)
    }

    Router.push(page("history-record", UIColumn(
      metadata(dilemma),
      heading(dilemma.title),
      completionTime(entry.completedAt),
      body(dilemma.question),
      body("Исходная позиция · " + positionLabel(entry.initialPosition)),
      body(positionText(dilemma, entry.initialPosition)),
      body("Итоговая позиция · " + positionLabel(entry.finalPosition)),
      body(positionText(dilemma, entry.finalPosition)),
      body("Твоё рассуждение"),
      body(entry.reasoning).named("record-reasoning"),
      body("Аргумент за другую сторону"),
      body(entry.skippedOtherSide ? "Шаг пропущен" : entry.otherSideArgument ?? "").named("record-argument"),
      UIColumn(() => confirming.value ? [
        body("Удалить это прохождение из истории?"),
        action("Подтвердить удаление", "confirm-delete", removeRecord),
        action("Отмена", "cancel-delete", () => { confirming.value = false }),
      ] : [
        action("Удалить запись", "delete-record", () => { confirming.value = true }),
      ]).style({ gap: 12 }),
      action("К истории", "back-to-history", goBack)
    ).style({ gap: 16 })).onBack(goBack), transition)
  }

  const screen = page("history", UIColumn(
    heading("История"),
    UIColumn(() => records.value.length === 0
      ? [body("Здесь появятся завершённые дилеммы")]
      : records.value.map((entry, index) => {
        const title = dilemmas.find(item => item.id === entry.dilemmaId)?.title
        const number = "№" + entry.dilemmaId
        const card = UIColumn(
          UIText(title ? number + " · " + title : "Дилемма " + number)
            .style({ color: "#ffffff", fontSize: 18, fontWeight: 700 }),
          completionTime(entry.completedAt),
          body("Итоговая позиция · " + positionLabel(entry.finalPosition)),
          ...(hasRevisedPosition(entry) ? [
            UIText("Позиция изменена").style({ color: "#c0a9f8", fontSize: 15 }),
          ] : []),
          UIText(reasoningPreview(entry.reasoning)).style({ color: "#e1dce9", fontSize: 16 })
        ).style({ flexShrink: 1, alignSelf: "stretch", gap: 6 })
        return action(card, "history-row-" + index, () => openRecord(entry.id))
      })).style({ gap: 12 }),
    back("К статистике")
  ).style({ gap: 16 }), UIColumn(() => notice.value ? [
    body(notice.value).style({ py: 8 }),
  ] : []).style({ px: 20, flexShrink: 0 })).onOpen(() => {
    records.value = newestPassages(personalityMemory.getAll())
  })
  Router.push(screen, transition)
}

function openMirror() {
  const profile = signal(buildPersonalityProfile(personalityMemory.getAll()))
  Router.push(page("mirror", UIColumn(
    heading("Моя статистика"),
    UIText(() => "Завершено дилемм: " + profile.value.completedCount)
      .style({ color: "#e1dce9", fontSize: 18 }),
    UIText(() => "Пересмотров позиции: " + profile.value.revisions)
      .style({ color: "#e1dce9", fontSize: 18 }),
    action("История", "open-history", openHistory),
    UIColumn(() => mirrorObservations(profile.value).map(body)).style({ gap: 16 }),
    action("На главную", "back-home", goHome)
  ).style({ gap: 16 })).onOpen(() => {
    profile.value = buildPersonalityProfile(personalityMemory.getAll())
  }), transition)
}

function openOutcome(dilemma: Dilemma, initial: Position, session: ReflectionSession, otherSide: OtherSideAnswer) {
  function finish(decision: FinalDecision) {
    const completed = session.complete(decision, otherSide)
    if (!completed) return

    confirmCompletion(dilemma, session, completed)
  }

  const opposite = oppositePosition(initial)
  Router.push(page("outcome", UIColumn(
    heading("Итог"),
    body("Исходная позиция · " + positionLabel(initial)),
    body(positionText(dilemma, initial)),
    body("Другая позиция · " + positionLabel(opposite)),
    body(positionText(dilemma, opposite)),
    action("Оставить свой выбор", "keep-position", () => finish("keep")),
    action("Изменить позицию", "change-position", () => finish("change")),
    back("К другой стороне")
  ).style({ gap: 16 })), transition)
}

function openCounterargument(dilemma: Dilemma, position: Position, session: ReflectionSession) {
  Router.push(page("counter-" + position, UIColumn(
    metadata(dilemma),
    heading("Контраргумент"),
    body(dilemma.title),
    body("Твой выбор · " + positionLabel(position)),
    body(positionText(dilemma, position)),
    body(counterargumentFor(dilemma, position)),
    action("Дальше", "open-reasoning", () => openReasoning(dilemma, position, session), true),
    action("К дилемме", "back-to-dilemma", () => Router.pop(-1, transition)),
    action("На главную", "back-home", goHome)
  ).style({ gap: 16 })), transition)
}

function openDilemma(category?: Category) {
  const dilemma = pickDilemma(Math.random(), category)
  const session = createReflectionSession(dilemma)
  function pick(position: Position) {
    session.chooseInitial(position)
    openCounterargument(dilemma, position, session)
  }

  Router.push(page("dilemma", UIColumn(
    metadata(dilemma),
    heading(dilemma.title),
    body(dilemma.question),
    action("А. " + dilemma.positionA, "choose-A", () => pick("A")),
    action("Б. " + dilemma.positionB, "choose-B", () => pick("B")),
    action("На главную", "back-home", goHome)
  ).style({ gap: 16 })), transition)
}

function openClassicAnswers() {
  const answers = newestPassages(classicMemory.getAll())
  Router.push(page("classic-answers", UIColumn(
    heading("Мои ответы"),
    ...(answers.length === 0 ? [body("Здесь появятся ответы на мысленные эксперименты.")] : answers.map((entry, index) => {
      const experiment = classicExperiments.find(item => item.id === entry.experimentId)
      if (!experiment) return null
      return action(classicCard(experiment.title, completionTime(entry.completedAt),
        body(reasoningPreview(entry.answer))), "classic-answer-" + index, () => {
        Router.push(page("classic-answer", UIColumn(
          heading(experiment.title),
          completionTime(entry.completedAt),
          body(experiment.question),
          body(entry.answer).named("classic-saved-answer"),
          ...(entry.addition === undefined ? [] : [
            body(experiment.followUp),
            body(entry.addition).named("classic-saved-addition"),
          ]),
          back("К моим ответам")
        ).style({ gap: 16 })), transition)
      })
    })),
    back("К подборке")
  ).style({ gap: 16 })), transition)
}

function classicCard(title: string, ...details: ReturnType<typeof UIText>[]) {
  return UIColumn(
    UIText(title).style({ color: "#ffffff", fontSize: 18, fontWeight: 700 }),
    ...details
  ).style({ flexShrink: 1, alignSelf: "stretch", gap: 6 })
}

function openClassicExperiment(experiment: ClassicExperiment) {
  let answer = ""
  let addition = ""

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
        action("К подборке", "classic-back-to-collection", goToCollection, true)
      ).style({ gap: 16 })).onBack(goToCollection), transition)
    }

    Router.push(page("classic-follow-up", UIColumn(
      heading("Уточняющий вопрос"),
      body(experiment.followUp),
      field.input,
      UIText(() => error.value).style({ color: "#c0a9f8", fontSize: 16 }),
      action("Сохранить ответ", "classic-save", save, true),
      back("К первому вопросу", field.leave)
    ).style({ gap: 16 })), transition)
  }

  const field = draftField("classic-input", "Твой ответ", answer, value => { answer = value })
  Router.push(page("classic-experiment", UIColumn(
    heading(experiment.title),
    body(experiment.situation),
    body(experiment.question),
    field.input,
    field.feedback,
    action("Дальше", "classic-next", () => {
      if (field.read("Напиши хотя бы одну мысль, чтобы продолжить.") !== null) openFollowUp()
    }, true),
    back("К подборке", field.leave)
  ).style({ gap: 16 })), transition)
}

function openClassics() {
  Router.push(page("classics", UIColumn(
    heading("Популярные дилеммы"),
    action("Мои ответы", "classic-open-answers", openClassicAnswers, true),
    ...classicExperiments.map(experiment => action(
      classicCard(experiment.title, body(experiment.description)),
      "classic-" + experiment.id,
      () => openClassicExperiment(experiment)
    )),
    action("На главную", "classic-back-home", goHome)
  ).style({ gap: 14 })), transition)
}

const statisticsButton = UIButton(
  UIRow(...[10, 18, 26].map(height =>
    UIColumn().style({ width: 6, height, borderRadius: 2, bgColor: "#ffffff" })
  )).style({ gap: 5, alignItems: "flex-end" })
).named("open-mirror").style({
  width: 82, height: 82, borderRadius: 41, bgColor: accentColor,
  justifyContent: "center", alignItems: "center",
  $pressed: { opacity: 0.75 },
}).onClick(openMirror)

Router.init(page("home", UIColumn(
  heading("PARADOX"),
  ...categories.map(category =>
    action(categoryTitles[category], "open-" + category, () => openDilemma(category)).style({ py: 10 })),
  action("Случайная дилемма", "open-random", () => openDilemma(), true).style({ py: 10 }),
  action(classicCard("Популярные дилеммы", UIText("Классические мысленные эксперименты")
    .style({ color: "#d6c7f1", fontSize: 15 })), "open-classics", openClassics)
    .style({ bgColor: "#2e2342", border: "1px solid #594674" })
).style({ gap: 8 }), UIColumn(statisticsButton).style({
  alignItems: "flex-end", flexShrink: 0, px: 20, pt: 4, pb: 4,
})))
