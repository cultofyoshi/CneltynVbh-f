import { personalityMemory } from "./src/personalityMemoryRuntime"
import type { CompletedPassage } from "./src/personalityMemory"
import { buildPersonalityProfile, mirrorObservations } from "./src/personalityProfile"
import { categoryTitles, type Category, type Dilemma } from "./src/dilemmas"
import { counterargumentFor, pickDilemma, type Position } from "./src/passage"
import { createReflectionSession, hasDraftText, oppositePosition, otherSideFor, type ReflectionSession, type FinalDecision, type OtherSideAnswer } from "./src/reflection"

const categories = Object.keys(categoryTitles) as Category[]
const accentColor = "#603bb0"
const transition = { transition: "none" } as const

function action(label: string, name: string, onTap: () => void, accent = false) {
  return UIButton(UIText(label).style({ color: "#ffffff", fontSize: 18, flexShrink: 1 }))
    .named(name)
    .style({ bgColor: accent ? accentColor : "#26242c", px: 16, py: 14,
      alignItems: "flex-start", borderRadius: 8, $pressed: { opacity: 0.75 } })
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

function back(label: string) {
  return action(label, "back", () => Router.pop(-1, transition))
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

  return {
    input,
    feedback: UIText(() => message.value).style({ color: "#c0a9f8", fontSize: 16 }),
    read(prompt: string) {
      const text = input.value
      if (!hasDraftText(text)) {
        message.value = prompt
        return null
      }
      update(text)
      input.blur()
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
    back("К контраргументу")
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
      session.otherSideDraft = field.input.value
      field.input.blur()
      openOutcome(dilemma, initial, session, { skipped: true })
    }),
    back("К рассуждению")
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

function openMirror() {
  const profile = buildPersonalityProfile(personalityMemory.getAll())
  const observations = mirrorObservations(profile)
  Router.push(page("mirror", UIColumn(
    heading("Моя статистика"),
    body("Завершено дилемм: " + profile.completedCount),
    body("Пересмотров позиции: " + profile.revisions),
    ...observations.map(body),
    action("На главную", "back-home", goHome)
  ).style({ gap: 16 })), transition)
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
  action("Случайная дилемма", "open-random", () => openDilemma(), true).style({ py: 10 })
).style({ gap: 8 }), UIColumn(statisticsButton).style({
  alignItems: "flex-end", flexShrink: 0, px: 20, pt: 4, pb: 4,
})))
