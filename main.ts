import {storyStore} from "./src/consequences/history"
import {provider,storyRequest} from "./src/consequences/network"
import {createStory,commitChoice,context,forkStory,receive,summary,type Story} from "./src/consequences/engine"
import {type Decision} from "./src/consequences/protocol"
import {philosophyAxes} from "./src/dilemmas"
import { cloudActive, selectProvider, cloudStatus, hasCloudAccess, activateCloud, revokeCloud, dailyMessage, cloudLabel } from "./src/cloud"
import { showMobileCode, redeemCode, pairedServer, connectServer, forgetPairing, openPairingPage, requestPairing, parseInvitation, acceptInvitation, makeInvitation } from "./src/connection"
import { checkConnection, isUsbReviewSelected, usbReviewAvailable, useUsbReview } from "./src/connection"
import { chronologicalAttempts, groupAnswerHistory, positionComparison } from "./src/answerHistory"
import { classicMemory, generatedLibrary, personalityMemory, recentGenerated } from "./src/personalityMemoryRuntime"
import { generateDilemma, personalizationSummary, type GenerationRequest, type GenerationResult } from "./src/dilemmaGeneration"
import { isGeneratedDilemma, resolveDilemma, type GeneratedDilemma, type GenerationDepth } from "./src/generatedDilemmas"
import { hasRevisedPosition, type CompletedPassage } from "./src/personalityMemory"
import { promiseChoiceLabel, promiseCosts, promiseDilemmaId, promiseSituation, samePromiseChoice,
  type PrincipleBoundary, type PromiseChoice, type PromiseChoices } from "./src/principleBoundary"
import { buildPersonalityProfile, mirrorObservations } from "./src/personalityProfile"
import { newestPassages, reasoningPreview } from "./src/history"
import { classicExperiments, type ClassicExperiment } from "./src/classicExperiments"
import { createClassicAnswer, type ClassicAnswer } from "./src/classicMemory"
import { categoryDescriptions, categoryTitles, dilemmas, type Category, type Dilemma } from "./src/dilemmas"
import { counterargumentFor, createCategoryDilemmaPicker, pickDifferentDilemma, type Position } from "./src/passage"
import { createReflectionSession, hasDraftText, oppositePosition, otherSideFor, type ReflectionSession, type FinalDecision, type OtherSideAnswer } from "./src/reflection"
import { maxDialogueAnswer, maxDialogueReplies, maxReviewAnswer, requestArgumentReview, type DialogueMessage, type ReviewInput, type ReviewResult } from "./src/argumentReview"

const categories = Object.keys(categoryTitles) as Category[]
const pageColor = "#F0F6F3"
const accentColor = "#216456"
const accentPressed = "#174A40"
const surfaceColor = "#FFFFFF"
const surfacePressed = "#D9EBE4"
const primaryText = "#203230"
const mutedColor = "#4A645D"
const accentText = "#18584C"
const lineColor = "#CCDCD5"
const softAccent = "#E1F0EA"
const onAccent = "#FFFFFF"
const gutter = 20
const surfaceRadius = 16
const transition = { transition: "none" } as const
const nextCategoryDilemma = createCategoryDilemmaPicker()
let previousOfflineDilemmaId: string | undefined

function wrappedText(text: string) {
  return UIText(text).style({ minWidth: 0, alignSelf: "stretch" })
}

function action(label: string | ReturnType<typeof UIColumn>, name: string, onTap: () => void, accent = false) {
  const content = typeof label === "string"
    ? wrappedText(label).style({ color: accent ? onAccent : primaryText, fontSize: 17,
      fontWeight: accent ? 700 : 600 })
    : label.style({ minWidth: 0, alignSelf: "stretch" })
  return UIButton(content)
    .named(name)
    .style({ bgColor: accent ? accentColor : pageColor, px: accent ? 16 : 12, py: 12,
      minHeight: accent ? 54 : 48, minWidth: 0, alignSelf: "stretch",
      borderBottomWidth: accent ? 0 : 1, borderBottomColor: lineColor,
      flexDirection: "column", justifyContent: "center", alignItems: "stretch", borderRadius: accent ? 9 : 0,
      $pressed: { bgColor: accent ? accentPressed : surfacePressed, opacity: 0.86 } })
    .onClick(onTap)
}

function body(text: string) {
  return wrappedText(text).style({ color: primaryText, fontSize: 17, lineHeight: 25 })
}

function caption(text: string) {
  return wrappedText(text).style({ color: mutedColor, fontSize: 15, lineHeight: 22 })
}

function intro(title: string, description: string) {
  return UIColumn(heading(title), body(description)).style({ gap: 6 })
}

function textBlock(label: string, text: string, name?: string) {
  const value = body(text)
  if (name) value.named(name)
  return UIColumn(caption(label).style({ color: accentText, fontWeight: 700 }), value).style({ gap: 5 })
}

type PageOptions = {
  footer?: ReturnType<typeof UIColumn>
  onBack?: () => void
  hasDraft?: () => boolean
  beforeHome?: () => void
  showNavigation?: boolean
}

function navigationButton(label: string, icon: ReturnType<typeof UIImage>, name: string, onTap: () => void) {
  return UIButton(UIRow(
    icon.style({ width: 18, height: 18, flexShrink: 0 }),
    UIText(label).style({ color: accentText, fontSize: 15, fontWeight: 700, minWidth: 0, flexShrink: 1 })
  ).style({ gap: 8, minWidth: 0, flexShrink: 1, alignItems: "center" }))
    .named(name)
    .style({
      minHeight: 48, minWidth: 0, flexShrink: 1, px: 14, py: 10, borderRadius: 8, bgColor: surfaceColor,
      borderWidth: 1, borderColor: lineColor, $pressed: { bgColor: surfacePressed },
    })
    .onClick(onTap)
}

function popScreen() {
  Router.pop(-1, transition)
}

function page(name: string, content: ReturnType<typeof UIColumn>, options: PageOptions = {}) {
  const onBack = options.onBack ?? popScreen
  const footer = options.footer ? [options.footer] : []
  if (options.showNavigation !== false) {
    const navigation = UIRow(
      navigationButton("Назад", UIImage(assetIcon("lucide:arrow-left", { color: "#18584C" })), "passage-back", onBack),
      navigationButton("На главную", UIImage(assetIcon("lucide:house", { color: "#18584C" })), "back-home", () => {
        options.beforeHome?.()
        if (options.hasDraft?.()) confirmDraftExit(
          "Выйти на главную", "discard-and-go-home", goHome)
        else goHome()
      })
    ).style({ justifyContent: "space-between", alignItems: "stretch", width: "100%", maxWidth: 660, alignSelf: "center", gap: 8 })
    footer.push(UIColumn(navigation)
      .style({ flexShrink: 0, px: gutter, pt: 8, pb: 6, bgColor: pageColor, borderTopWidth: 1, borderTopColor: lineColor })
      .named("home-shortcut-footer"))
  }
  return UIScreen(
    UIScrollable(content.style({ width: "100%", maxWidth: 660, alignSelf: "center", minWidth: 0 })).style({ flexGrow: 1, flexShrink: 1,
      alignSelf: "stretch", minWidth: 0, minHeight: 0,
      px: gutter, pt: 23, pb: 22 }).named("page-scroll"),
    ...footer
  ).style({ bgColor: pageColor, justifyContent: "flex-start",
    pt: "comfort-top", pb: "comfort-bottom",
    pl: "safe-left", pr: "safe-right" }).named(name).onBack(onBack)
}

function heading(text: string) {
  return wrappedText(text).style({ color: primaryText, fontSize: 29, lineHeight: 35, fontWeight: 700 })
}

function metadata(dilemma: Dilemma) {
  if (isGeneratedDilemma(dilemma)) return caption("Создано ИИ · " + categoryTitles[dilemma.category])
  return wrappedText(categoryTitles[dilemma.category] + " · Дилемма №" + dilemma.id)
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
  Router.push(page("draft-exit-confirmation", UIColumn(
    intro("Выйти из прохождения?", "Черновик будет потерян."),
    action("Остаться", "stay-with-draft", popScreen, true),
    deleteAction(label, name, onDiscard)
  ).style({ gap: 16 }), { showNavigation: false }), transition)
}

const sourceActions = {
  category: { confirm: "Вернуться к категориям", discard: "discard-and-return-to-categories" },
  random: { confirm: "Вернуться к случайной дилемме", discard: "discard-and-return-to-offline" },
  collection: { confirm: "Вернуться к подборке", discard: "discard-and-return-to-collection" },
  record: { confirm: "Вернуться к записи", discard: "discard-and-return" },
  online: { confirm: "Вернуться к выбору вопроса", discard: "discard-and-return-online" },
  generated: { confirm: "Вернуться к выбору вопроса", discard: "discard-and-return-online" },
}

type PassageSource =
  | { kind: "category" | "collection" | "online" | "generated" }
  | { kind: "random"; onReturn: () => void }
  | { kind: "record"; repeat: RepeatAttempt }

function passagePage(
  name: string, content: ReturnType<typeof UIColumn>, source: PassageSource, depth: number,
  options: { hasDraft?: () => boolean; captureDraft?: () => void } = {},
) {
  const destination = sourceActions[source.kind]
  function returnToSource(screens: number) {
    if (source.kind === "random") source.onReturn()
    Router.pop(-screens, transition)
  }
  function leave() {
    options.captureDraft?.()
    if (options.hasDraft?.()) {
      confirmDraftExit(destination.confirm, destination.discard, () => returnToSource(depth + 1))
    } else {
      returnToSource(depth)
    }
  }
  return page(name, content, {
    hasDraft: options.hasDraft, beforeHome: options.captureDraft, onBack: leave,
  })
}

function hasPassageDraft(session: ReflectionSession) {
  return hasDraftText(session.reasoning) || hasDraftText(session.otherSideDraft)
}

function validationText(text: string) {
  return wrappedText(text).style({ color: "#842945", fontSize: 15 })
}

function draftField(name: string, placeholder: string, value: string, update: (text: string) => void) {
  const message = signal("")
  let storedValue = value
  const input = UITextArea().style({
    minHeight: 92, maxHeight: 168, minWidth: 0, alignSelf: "stretch", px: 12, py: 12, fontSize: 19,
    bgColor: surfaceColor, color: primaryText, borderRadius: surfaceRadius,
    borderWidth: 1, borderColor: lineColor,
    placeholder, placeholderColor: mutedColor, keyboardShrink: true,
    $focused: { bgColor: surfaceColor, borderColor: accentText },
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
    suggest(text: string) {
      if (hasDraftText(input.value)) return
      storedValue = text
      input.value = text
      update(text)
      message.value = ""
    },
    clearIfUnchanged(sent: string) {
      if (storedValue !== sent) return
      storedValue = ""
      input.value = ""
      update("")
    },
    read(prompt: string, maxLength?: number) {
      const text = input.value
      if (!hasDraftText(text)) {
        message.value = prompt
        return null
      }
      if (maxLength !== undefined && text.length > maxLength) {
        message.value = "Для разбора сократи ответ до " + maxLength + " символов."
        return null
      }
      leave()
      return text
    },
  }
}

type PassageFlow = ReflectionSession & { source: PassageSource }

function openArgumentReview(context: Omit<ReviewInput, "messages">, argument: string, source: PassageSource, depth: number) {
  const first: DialogueMessage = { role: "user", text: argument }
  const transcript = signal<DialogueMessage[]>([])
  const consent = signal(false)
  const waiting = signal(false)
  const failure = signal<Exclude<ReviewResult["kind"], "success"> | "interrupted" | null>(null)
  const showEarlier = signal(false)
  const composing = signal(false)
  const field = draftField("dialogue-input", "Возрази, уточни или спроси…", "", text => { composing.value = hasDraftText(text) })
  function returnToArgument() {
    field.leave()
    if (!composing.value) return popScreen()
    Router.push(page("leave-discussion", UIColumn(
      intro("Оставить реплику?", "Если вернуться к аргументу, неотправленная реплика пропадёт. Сам аргумент останется."),
      action("Продолжить писать", "keep-reply", popScreen, true),
      deleteAction("Вернуться без реплики", "discard-reply", () => Router.pop(-2, transition))
    ).style({ gap: 14 }), { showNavigation: false }), transition)
  }
  let generation = 0

  async function submit(next: DialogueMessage[]) {
    if (waiting.value) return
    const current = ++generation
    failure.value = null
    waiting.value = true
    const result = await requestArgumentReview({ ...context, messages: next }, () => generation !== current)
    if (generation !== current) return
    if (result.kind === "success") {
      transcript.value = [...next, { role: "assistant", text: result.reply.text }]
      if (next.length > 1) field.clearIfUnchanged(next[next.length - 1].text)
    } else {
      failure.value = result.kind
    }
    waiting.value = false
  }

  function sendFirst() {
    consent.value = true
    void submit([first])
  }

  function sendReply() {
    if (waiting.value || transcript.value.length >= maxDialogueReplies * 2) return
    const answer = field.read("Напиши реплику или выбери подсказку.", maxDialogueAnswer)
    if (answer !== null) void submit([...transcript.value, { role: "user", text: answer }])
  }

  const errors = {
    access: "Личный код отклонён. Проверь подключение в разделе «Онлайн».",
    network: "Связь прервалась. Можно повторить запрос или завершить обсуждение.",
    daily: dailyMessage,
    limited: "Слишком много запросов. Попробуй немного позже.",
    expired: "Срок диалога истёк. Начни заново с исходного аргумента. Набранная реплика останется в поле.",
    service: "Модель пока недоступна. Попробуй ещё раз или вернись к аргументу.",
    unconfigured: "Чат с ИИ недоступен в этой сборке.",
    timeout: "Модель не успела ответить. Можно повторить запрос или завершить обсуждение.",
    interrupted: "Запрос прерван. Можно отправить его снова.",
  }

  function bubble(message: DialogueMessage, index: number) {
    return textBlock(message.role === "user" ? "Ты" : "Собеседник", message.text, "dialogue-message-" + index)
      .style({ p: 14, bgColor: message.role === "assistant" ? softAccent : surfaceColor,
        borderLeftColor: message.role === "assistant" ? accentColor : lineColor, borderLeftWidth: 3, borderRadius: 4 })
  }

  const screen = passagePage("argument-review", UIColumn(
    heading("Обсуждение с ИИ"),
    UIColumn(() => {
      if (!consent.value) return [
        caption(cloudActive() && !isUsbReviewSelected() ? cloudPrivacy : pairedServer() && !isUsbReviewSelected() ? "Условие и реплики диалога пройдут через Cloudflare на подключённый компьютер. История останется на телефоне." : "На сервер уйдут только данные ниже и реплики этого диалога. В историю попадёт только твой собственный ответ после сохранения."),
        textBlock("Вопрос", context.question, "review-question"),
        ...(context.position ? [textBlock("Твоя позиция", context.position, "review-position")] : []),
        textBlock("Твой аргумент", argument, "review-answer"),
        action("Начать обсуждение", "send-review", sendFirst, true),
      ]
      const messages = transcript.value
      const earlier = Math.max(0, messages.length - 2)
      return [
        ...(earlier ? [action(showEarlier.value ? "Свернуть предыдущие реплики" : "Предыдущие реплики",
          "dialogue-toggle-history", () => { showEarlier.value = !showEarlier.value })] : []),
        ...(messages.length ? messages.flatMap((message, index) =>
          index >= earlier || showEarlier.value ? [bubble(message, index)] : []) : [bubble(first, 0)]),
      ]
    }).style({ gap: 10 }),
    UIColumn(() => transcript.value.length && transcript.value.length < maxDialogueReplies * 2
      ? [field.content] : []),
    UIColumn(() => {
      if (!consent.value) return []
      if (waiting.value) return [body("Собеседник обдумывает ответ… Это может занять до минуты.").named("review-waiting")]
      const error = failure.value
      if (error === "expired") return [
        body(errors.expired).named("review-error"),
        action("Начать заново с аргумента", "restart-review", () => {
          showEarlier.value = false
          transcript.value = []
          sendFirst()
        }, true),
      ]
      const available = error !== "unconfigured"
      return [
        ...(error ? [validationText(errors[error]).named("review-error")] : []),
        ...(error && cloudActive() ? [action("Собственный сервер","review-own",openOwnConnection),action("Продолжить без ИИ","review-offline",returnToArgument)] : []),
        ...(transcript.value.length >= maxDialogueReplies * 2
          ? [caption("Достигнут предел обсуждения. Вернись к своему аргументу.")]
          : available ? (error
            ? [action("Повторить запрос", "retry-review", transcript.value.length ? sendReply : sendFirst, true)]
            : [action("Отправить", "dialogue-send", sendReply, true)]) : []),
      ]
    }).style({ gap: 10 }),
    UIColumn(() => {
      const turns = transcript.value.length / 2
      if (!turns || waiting.value || failure.value || turns >= maxDialogueReplies) return []
      return [
        caption("Обменов репликами " + turns + " из " + maxDialogueReplies),
        ...(!composing.value ? [
          caption("Можно вставить в поле и изменить"),
          action("Попросить контрпример", "suggest-example", () =>
            field.suggest("Приведи другой конкретный пример, в котором мой довод не сработает.")),
          action("Усилить мою позицию", "suggest-support", () =>
            field.suggest("Какое слабое место мне стоит прояснить, чтобы моя позиция стала убедительнее?")),
        ] : []),
      ]
    }).style({ gap: 6 }),
    action("Вернуться к аргументу", "continue-reasoning", returnToArgument),
  ).style({ gap: 12 }), source, depth, { hasDraft: () => true, captureDraft: field.leave }).onOpen(field.restore)
  screen.onClose(() => {
    generation++
    if (waiting.value) {
      waiting.value = false
      failure.value = "interrupted"
    }
  })
  Router.push(screen, transition)
}

function openReasoning(dilemma: Dilemma, position: Position, session: PassageFlow) {
  const field = draftField("reasoning-input", "Твоё обоснование", session.reasoning,
    text => { session.reasoning = text })
  const screen = passagePage("reasoning", UIColumn(
    intro("Своё рассуждение", "Почему ты выбрал эту позицию?"),
    textBlock("Твой выбор · " + positionLabel(position), positionText(dilemma, position)),
    field.content,
    ...(session.source.kind === "online" || isGeneratedDilemma(dilemma) ? [action("Проверить аргумент с ИИ", "open-review", () => {
      const answer = field.read("Напиши хотя бы одну мысль для разбора.", maxReviewAnswer)
      if (answer !== null) openArgumentReview({
        question: dilemmaContext(dilemma), position: positionText(dilemma, position),
      }, answer, session.source, isGeneratedDilemma(dilemma) ? 3 : 4)
    })] : []),
    action("Дальше", "reasoning-next", () => {
      if (field.read("Напиши хотя бы одну мысль, чтобы продолжить.") !== null) {
        if (isGeneratedDilemma(dilemma)) openCounterargument(dilemma, position, session)
        else openOtherSide(dilemma, position, session)
      }
    }, true)
  ).style({ gap: 16 }), session.source, isGeneratedDilemma(dilemma) ? 2 : 3, {
    hasDraft: () => hasPassageDraft(session), captureDraft: field.leave,
  })
    .onOpen(field.restore)
  Router.push(screen, transition)
}

function openOtherSide(dilemma: Dilemma, initial: Position, session: PassageFlow) {
  const side = otherSideFor(dilemma, initial)
  const field = draftField("other-side-input", "Аргумент за другую сторону", session.otherSideDraft,
    text => { session.otherSideDraft = text })
  const screen = passagePage("other-side", UIColumn(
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
    })
  ).style({ gap: 16 }), session.source, 4, {
    hasDraft: () => hasPassageDraft(session), captureDraft: field.leave,
  })
    .onOpen(field.restore)
  Router.push(screen, transition)
}

function boundaryChoices(choices: PromiseChoices) {
  return UIColumn(...promiseCosts.map((hours, index) =>
    caption(hours + " ч в неделю — " + promiseChoiceLabel(choices[index])))).style({ gap: 5 })
}

function openPrincipleBoundary(passageId: string, onSave: (persistence: "accepted" | "session-only") => void) {
  function showResult(choices: PromiseChoices) {
    const unchanged = samePromiseChoice(choices)
    const explain = signal(!unchanged)
    const error = signal("")
    const field = draftField("principle-explanation", "Твой вывод", "", () => { error.value = "" })
    let saved = false

    function showSaved(value: PrincipleBoundary, persistence: "accepted" | "session-only") {
      Router.replace(page("principle-saved", UIColumn(
        persistence === "accepted" ? heading("Твой вывод сохранён") :
          intro("Вывод доступен в текущем сеансе", "Он может исчезнуть после закрытия приложения."),
        ...(persistence === "session-only" ? [action("Повторить сохранение", "principle-retry", () => {
          const result = personalityMemory.savePrincipleBoundary(passageId, value)
          if (result.outcome === "updated" && result.persistence === "accepted") {
            onSave(result.persistence)
            showSaved(value, result.persistence)
          }
        })] : []),
        action("Вернуться к ответу", "principle-return", popScreen, true),
      ).style({ gap: 12 })), transition)
    }

    function save() {
      if (saved) return
      const explanation = field.read("Напиши хотя бы одну фразу о том, почему ты так решил.")
      if (explanation === null) return
      const value = { choices, explanation }
      const result = personalityMemory.savePrincipleBoundary(passageId, value)
      if (result.outcome === "invalid") {
        error.value = "Не удалось связать вывод с твоим ответом."
        return
      }
      saved = true
      onSave(result.persistence)
      showSaved(value, result.persistence)
    }

    Router.replace(page("principle-result", UIColumn(
      heading("Где проходит твоя граница?"),
      boundaryChoices(choices),
      ...(unchanged ? [body("Во всех трёх версиях ты выбрал одно и то же.")] : []),
      UIColumn(() => explain.value ? [
        body(unchanged ? "Почему твой выбор остался таким же во всех трёх версиях?"
          : "Между какими версиями изменился твой выбор? Что сделало разницу важной для тебя?"),
        field.content,
        UIColumn(() => error.value ? [validationText(error.value)] : []),
        action("Сохранить вывод", "principle-save", save, true),
      ] : [
        action("Мой ответ не изменился", "principle-unchanged", () => { explain.value = true }, true),
      ]).style({ gap: 12 }),
      action("Пропустить", "principle-skip", popScreen),
    ).style({ gap: 12 })), transition)
  }

  function showVersion(choices: readonly PromiseChoice[]) {
    const index = choices.length
    let advanced = false
    function choose(choice: PromiseChoice) {
      if (advanced) return
      advanced = true
      if (index === 2) showResult([choices[0], choices[1], choice])
      else showVersion([...choices, choice])
    }
    Router.replace(page("principle-variant", UIColumn(
      heading("Граница принципа"),
      UIColumn(
        caption("Версия " + (index + 1) + " из 3"),
        UIRow(...promiseCosts.map((_, step) => UIColumn().style({
          flexGrow: 1, height: 4, borderRadius: 2, bgColor: step <= index ? accentColor : lineColor,
        }))).style({ gap: 5 })
      ).style({ gap: 7 }),
      UIColumn(
        body(promiseSituation),
        body("Чтобы выполнить обещание, в течение года у тебя будет на " + promiseCosts[index]
          + (index === 0 ? " часа" : " часов") + " меньше личного времени каждую неделю.").named("principle-cost"),
      ).style({ p: 14, gap: 10, bgColor: surfaceColor, borderRadius: surfaceRadius }),
      body("Сдержишь ли ты обещание в этой ситуации?"),
      action(promiseChoiceLabel("keep"), "principle-keep", () => choose("keep")),
      action(promiseChoiceLabel("decline"), "principle-decline", () => choose("decline")),
      action("Пропустить", "principle-skip", popScreen),
    ).style({ gap: 12 })), transition)
  }

  Router.push(page("principle-intro", UIColumn(
    intro("Граница принципа", "Представь три версии той же истории. Реши, как поступишь в каждой."),
    action("Посмотреть три версии", "principle-start", () => showVersion([]), true),
    action("Пропустить", "principle-skip", popScreen),
  ).style({ gap: 12 })), transition)
}

function confirmCompletion(dilemma: Dilemma, session: PassageFlow, completed: CompletedPassage) {
  const result = signal(personalityMemory.save(completed))
  const boundarySaved = signal(false)
  const repeat = session.source.kind === "record" ? session.source.repeat : undefined

  function editRejectedAnswer() {
    if (result.value.outcome === "invalid" && session.reopenRejected(completed)) {
      Router.pop(-1, transition)
    }
  }
  Router.replace(passagePage("confirmation", UIColumn(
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
    ...(dilemma.id === promiseDilemmaId ? [UIColumn(() => result.value.outcome === "invalid" || boundarySaved.value ? [] : [
      action("Проверить свой принцип", "open-principle-boundary", () => {
        openPrincipleBoundary(completed.id, persistence => {
          const current = result.value
          if (current.outcome !== "invalid") result.value = { ...current, persistence }
          boundarySaved.value = true
        })
      }, true),
    ])] : []),
    UIColumn(() => repeat && result.value.outcome !== "invalid" ? [compareAnswers(repeat, 5)] : [])
      .style({ gap: 12 })
  ).style({ gap: 16 }), session.source, 5, {
    hasDraft: () => result.value.outcome === "invalid" && hasPassageDraft(session),
  }), transition)
}

function completionTime(completedAt: string) {
  return caption(date(completedAt).format("D MMMM YYYY, HH:mm", "ru")).named("completion-time")
}

function deleteAction(label: string, name: string, onTap: () => void) {
  return action(label, name, onTap).style({
    bgColor: "#F9EAF0", borderBottomColor: "#E6BDCC", $pressed: { bgColor: "#F0D8E2" },
  })
}

function openPassageRecord(id: string, onRemoved: (message: string) => void,
  fromTimeline = false, comparison = "") {
  const entry = personalityMemory.getAll().find(record => record.id === id)
  const dilemma = entry && resolveDilemma(entry.dilemmaId, entry.generatedDilemma)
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
    else popScreen()
  }

  Router.push(page("history-record", UIColumn(
    metadata(dilemma),
    UIColumn(heading(dilemma.title), completionTime(entry.completedAt)).style({ gap: 5 }),
    body(dilemmaContext(dilemma)).style({ pl: 14, py: 8, borderLeftWidth: 3, borderLeftColor: accentColor }),
    textBlock("Исходная позиция · " + positionLabel(entry.initialPosition), positionText(dilemma, entry.initialPosition)),
    textBlock("Итоговая позиция · " + positionLabel(entry.finalPosition), positionText(dilemma, entry.finalPosition)),
    ...(comparison ? [body(comparison)] : []),
    textBlock("Твоё рассуждение", entry.reasoning, "record-reasoning"),
    textBlock("Аргумент за другую сторону", entry.skippedOtherSide
      ? "Шаг пропущен" : entry.otherSideArgument ?? "", "record-argument"),
    ...(entry.principleBoundary ? [UIColumn(
      heading("Граница принципа").style({ fontSize: 22 }),
      boundaryChoices(entry.principleBoundary.choices),
      ...(samePromiseChoice(entry.principleBoundary.choices) ? [caption("Мой ответ не изменился")] : []),
      textBlock("Твой вывод", entry.principleBoundary.explanation, "record-principle-boundary"),
    ).style({ gap: 8 })] : []),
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
        startDilemma(dilemma, { kind: "record", repeat })
      }, true),
    ])
  ).style({ gap: 16 }), { onBack: goBack }), transition)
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
        const title = resolveDilemma(entry.dilemmaId, entry.generatedDilemma)?.title
        const number = "№" + entry.dilemmaId
        const card = infoCard(entry.generatedDilemma ? "Создано ИИ · " + title : title ? number + " · " + title : "Дилемма " + number,
          completionTime(entry.completedAt),
          body("Итоговая позиция · " + positionLabel(entry.finalPosition)),
          ...(hasRevisedPosition(entry) ? [
            caption("Позиция изменена").style({ color: accentText }),
          ] : []),
          caption(reasoningPreview(entry.reasoning))
        )
        return action(card, "history-row-" + index, () => openPassageRecord(entry.id, message => { notice.value = message }))
      })).style({ gap: 12 })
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
            const snapshot = personalityMemory.getAll().find(entry => entry.dilemmaId === group.id)?.generatedDilemma
            const dilemma = resolveDilemma(group.id, snapshot)
            return dilemma ? action(infoCard((snapshot ? "Создано ИИ · " : "") + dilemma.title, body("Попыток: " + group.count),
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
    }).style({ gap: 12 })
  ).style({ gap: 16 })).onOpen(() => {
    groups.value = groupAnswerHistory(personalityMemory.getAll(), classicMemory.getAll())
  }), transition)
}

type TimelineQuestion = { kind: "dilemma"; item: Dilemma } | { kind: "classic"; item: ClassicExperiment }

function repeatAttempt(question: TimelineQuestion, fromTimeline: boolean) {
  return {
    compare(depth: number) {
      Router.pop(-(depth + 1), transition)
      if (!fromTimeline) {
        openQuestionTimeline(question)
      }
    },
  }
}

type RepeatAttempt = ReturnType<typeof repeatAttempt>

function compareAnswers(repeat: RepeatAttempt, depth: number) {
  return action("Сравнить ответы", "compare-answers", () => repeat.compare(depth), true)
}

function openQuestionTimeline(question: TimelineQuestion) {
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
          () => openClassicRecord(entry.id, message => { notice.value = message }, true, orderedAnswers[index - 1])
        ))
      return count === 1 ? [...rows, body(nextComparison)] : rows
    }).style({ gap: 12 })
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
  const narrative=storyStats()
  const classicsCount = signal(classicMemory.getAll().length)
  const profile = signal(buildPersonalityProfile(personalityMemory.getAll()))
  Router.push(page("mirror", UIColumn(
    heading("Моя статистика"),
    UIColumn(() => [
      wrappedText("Завершено дилемм: " + profile.value.completedCount)
        .style({ color: primaryText, fontSize: 19, fontWeight: 700 }),
      caption("Ответов на популярные дилеммы: " + classicsCount.value).named("classic-count"),
      ...(Object.values(profile.value.history).some(attempts => attempts[0].generatedDilemma) ? [
        caption("Прохождений дилемм, созданных ИИ: " + Object.values(profile.value.history)
          .filter(attempts => attempts[0].generatedDilemma).reduce((sum, attempts) => sum + attempts.length, 0)),
      ] : []),
      wrappedText("Пересмотров позиции: " + profile.value.revisions)
        .style({ color: mutedColor, fontSize: 16 }),
    ]).style({ gap: 7, p: 16, borderRadius: surfaceRadius, bgColor: softAccent }),
    action("История дилемм", "open-history", openHistory),
    action("Ответы на популярные дилеммы", "mirror-classics", openClassicAnswers),
    action("Как менялись мои ответы", "open-answer-changes", openAnswerChanges),
    narrative.block,
    UIColumn(() => mirrorObservations(profile.value)
      .map((text, index) => body(text).named("mirror-observation-" + index))).style({ gap: 16 })
  ).style({ gap: 16 })).onOpen(() => {
    narrative.refresh()
    classicsCount.value = classicMemory.getAll().length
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
  Router.push(passagePage("outcome", UIColumn(
    intro("Итог", "После рассуждения ты сохраняешь свой выбор или меняешь позицию?"),
    textBlock("Исходная позиция · " + positionLabel(initial), positionText(dilemma, initial)),
    textBlock("Другая позиция · " + positionLabel(opposite), positionText(dilemma, opposite)),
    action("Оставить свой выбор", "keep-position", () => finish("keep"), true),
    action("Изменить позицию", "change-position", () => finish("change"))
  ).style({ gap: 16 }), session.source, 5, {
    hasDraft: () => hasPassageDraft(session),
  }), transition)
}

function openCounterargument(dilemma: Dilemma, position: Position, session: PassageFlow) {
  Router.push(passagePage("counter-" + position, UIColumn(
    UIColumn(caption(dilemma.title), heading("Контраргумент")).style({ gap: 5 }),
    textBlock("Возражение к позиции " + positionLabel(position), counterargumentFor(dilemma, position))
      .style({ pl: 14, py: 8, borderLeftWidth: 3, borderLeftColor: accentColor }),
    textBlock("Твой выбор · " + positionLabel(position), positionText(dilemma, position)),
    action("Дальше", "open-reasoning", () => {
      if (isGeneratedDilemma(dilemma)) openOtherSide(dilemma, position, session)
      else openReasoning(dilemma, position, session)
    }, true)
  ).style({ gap: 16 }), session.source, isGeneratedDilemma(dilemma) ? 3 : 2, {
    hasDraft: () => hasPassageDraft(session),
  }), transition)
}

function openDilemma(category: Category) {
  const dilemma = nextCategoryDilemma(category)
  startDilemma(dilemma, { kind: "category" })
}

function positionCard(dilemma: Dilemma, position: Position, onTap: () => void) {
  const letter = UIColumn(heading(positionLabel(position)).style({ fontSize: 18, textAlign: "center" }))
    .style({ width: 32, height: 32, flexShrink: 0, justifyContent: "center", alignItems: "center",
      bgColor: softAccent, borderRadius: 9 })
  const description = body(positionText(dilemma, position)).style({
    width: 0, flexGrow: 1, flexShrink: 1, flexBase: 0, minWidth: 0 })
  const row = UIRow(letter, description).style({ width: "100%", gap: 10, alignItems: "center" })
  return action(UIColumn(row).style({ width: "100%", flexShrink: 1, minWidth: 0 }), "choose-" + position, onTap)
    .style({ minHeight: 56, alignSelf: "stretch", py: 12, px: 4 })
}

function dilemmaContext(dilemma: Dilemma) {
  return isGeneratedDilemma(dilemma) ? dilemma.situation + "\n\n" + dilemma.question : dilemma.question
}

function startDilemma(dilemma: Dilemma, source: PassageSource, replace = false, regenerate?: () => void) {
  const session: PassageFlow = Object.assign(createReflectionSession(dilemma), { source })
  function pick(position: Position) {
    session.chooseInitial(position)
    if (isGeneratedDilemma(dilemma)) openReasoning(dilemma, position, session)
    else openCounterargument(dilemma, position, session)
  }

  const screen = passagePage("dilemma", UIColumn(
    UIColumn(metadata(dilemma), heading(dilemma.title).named("dilemma-title")).style({ gap: 5 }),
    body(dilemmaContext(dilemma)).style({ pl: 14, py: 8, borderLeftWidth: 3, borderLeftColor: accentColor }),
    positionCard(dilemma, "A", () => pick("A")),
    positionCard(dilemma, "B", () => pick("B")),
    ...(regenerate && isGeneratedDilemma(dilemma) ? [action("Другая дилемма", "ai-regenerate", regenerate),
      saveGeneratedAction(dilemma)] : []),
  ).style({ gap: 12 }), source, 1, { hasDraft: () => hasPassageDraft(session) })
  if (replace) Router.replace(screen, transition)
  else Router.push(screen, transition)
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
  function nextRandomDilemma() {
    const dilemma = pickDifferentDilemma(Math.random(), previousOfflineDilemmaId ?? "")
    previousOfflineDilemmaId = dilemma.id
    return dilemma
  }
  const dilemma = signal(nextRandomDilemma())
  Router.push(page("offline", UIColumn(
    intro("Офлайн", "Дилеммы и мысленные эксперименты доступны без подключения к сети."),
    UIColumn(() => {
      // Rebuild the card to remeasure its title on native Android when it changes.
      const current = dilemma.value
      return [action(UIColumn(heading("Случайная дилемма").style({ color: onAccent, fontSize: 21 }),
        caption(current.title).style({ color: "#D9F0E7" }).named("random-dilemma-title")).style({ gap: 4 }), "open-random",
      () => startDilemma(current, { kind: "random", onReturn: () => {
        dilemma.value = nextRandomDilemma()
      } }), true)]
    }),
    action(infoCard("Категории", caption("Выбери тему, над которой хочешь подумать")),
      "open-categories", openCategories),
    action(infoCard("Популярные дилеммы", caption("Классические мысленные эксперименты со свободным ответом")),
      "open-classics", openClassics)
  ).style({ gap: 14 })), transition)
}

function openClassicAnswers() {
  const notice = signal("")
  const answers = signal<ClassicAnswer[]>([])
  Router.push(page("classic-answers", UIColumn(
    heading("Мои ответы"),
    UIColumn(() => answers.value.length === 0 ? [body("Здесь появятся ответы на мысленные эксперименты.")] : answers.value.map((entry, index) => {
      const experiment = classicExperiments.find(item => item.id === entry.experimentId)
      if (!experiment) return null
      return action(infoCard(experiment.title, completionTime(entry.completedAt),
        body(reasoningPreview(entry.answer))), "classic-answer-" + index, () => openClassicRecord(entry.id, message => { notice.value = message }))
    })).style({ gap: 16 })
  ).style({ gap: 16 }), { footer: deletionNotice(notice) }).onOpen(() => {
    answers.value = newestPassages(classicMemory.getAll())
  }), transition)
}

function openClassicRecord(id: string, onRemoved: (message: string) => void, fromTimeline = false, previous?: ClassicAnswer) {
  const entry = classicMemory.getAll().find(item => item.id === id)
  const experiment = entry && classicExperiments.find(item => item.id === entry.experimentId)
  if (!entry || !experiment) return

  const confirming = signal(false)
  function removeClassic() {
    if (!confirming.value) return
    confirming.value = false
    const result = classicMemory.remove(id)
    onRemoved(result.persistence === "session-only"
      ? "Ответ удалён в текущем сеансе и может вернуться после перезапуска."
      : "Ответ удалён.")
    popScreen()
  }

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
    caption(experiment.situation),
    body(experiment.question),
    ...(previous ? [answerContent(previous, "Предыдущий ответ")] : []),
    answerContent(entry, previous ? "Текущий ответ" : undefined),
    UIColumn(() => confirming.value ? [
      body("Удалить этот ответ и дополнение к нему? Остальные попытки сохранятся."),
      deleteAction("Подтвердить удаление", "confirm-delete", removeClassic),
      action("Отмена", "cancel-delete", () => { confirming.value = false }),
    ] : [
      action("Ответить снова", "answer-again", () => {
        const repeat = repeatAttempt({ kind: "classic", item: experiment }, fromTimeline)
        openClassicExperiment(experiment, { kind: "record", repeat })
      }, true),
      deleteAction("Удалить запись", "delete-record", () => { confirming.value = true }),
    ]).style({ gap: 12 })
  ).style({ gap: 16 }), { onBack: () => {
    if (confirming.value) confirming.value = false
    else popScreen()
  } }), transition)
}

function infoCard(title: string, ...details: ReturnType<typeof UIText>[]) {
  return UIColumn(
    wrappedText(title).style({ color: primaryText, fontSize: 20, fontWeight: 700 }),
    ...details
  ).style({ minWidth: 0, alignSelf: "stretch", gap: 6 })
}

function openClassicExperiment(experiment: ClassicExperiment, source: PassageSource = { kind: "collection" }) {
  let answer = ""
  let addition = ""
  const hasDraft = () => hasDraftText(answer) || hasDraftText(addition)
  const repeat = source.kind === "record" ? source.repeat : undefined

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

      Router.replace(passagePage("classic-confirmation", UIColumn(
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
        ...(repeat ? [compareAnswers(repeat, 2)] : [])
      ).style({ gap: 16 }), source, 2), transition)
    }

    const screen = passagePage("classic-follow-up", UIColumn(
      intro("Уточняющий вопрос", experiment.followUp),
      field.content,
      UIColumn(() => error.value ? [validationText(error.value)] : []),
      action("Сохранить ответ", "classic-save", save, true)
    ).style({ gap: 16 }), source, 2, {
      hasDraft, captureDraft: field.leave,
    }).onOpen(field.restore)
    Router.push(screen, transition)
  }

  const field = draftField("classic-input", "Твой ответ", answer, value => { answer = value })
  const screen = passagePage("classic-experiment", UIColumn(
    heading(experiment.title),
    UIColumn(body(experiment.situation), body(experiment.question).style({ fontWeight: 700 }))
      .style({ p: 16, gap: 12, bgColor: softAccent, borderRadius: surfaceRadius }),
    field.content,
    ...(source.kind === "online" ? [action("Проверить аргумент с ИИ", "open-review", () => {
      const answer = field.read("Напиши хотя бы одну мысль для разбора.", maxReviewAnswer)
      if (answer !== null) openArgumentReview({ question: experiment.title + "\n" + experiment.situation + "\n" + experiment.question }, answer, source, 2)
    })] : []),
    action("Дальше", "classic-next", () => {
      if (field.read("Напиши хотя бы одну мысль, чтобы продолжить.") !== null) openFollowUp()
    }, true)
  ).style({ gap: 16 }), source, 1, {
    hasDraft, captureDraft: field.leave,
  }).onOpen(field.restore)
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

function searchList(title: string, name: string, entries: { keywords: string; render: () => ReturnType<typeof UIButton> }[]) {
  const clean = (text: string) => text.toLowerCase().replace(/ё/g, "е").trim()
  const indexed = entries.map(entry => ({ ...entry, keywords: clean(entry.keywords) }))
  const query = signal("")
  const input = UIInput().named("question-search").style({
    placeholder: "Поиск по теме или вопросу", placeholderColor: mutedColor, color: primaryText,
    fontSize: 17, minHeight: 50, minWidth: 0, px: 12, py: 10, borderWidth: 1, borderColor: lineColor,
    bgColor: surfaceColor, borderRadius: 12, keyboardShrink: true, $focused: { borderColor: accentText },
  })
  input.onChange(value => { query.value = clean(value) })
  return page(name, UIColumn(
    heading(title), input,
    UIColumn(() => {
      const words = query.value.split(/\s+/)
      const hits = indexed.filter(entry => words.every(word => entry.keywords.includes(word)))
      return [
        ...(query.value ? [action("Сбросить поиск", "clear-search", () => {
          input.value = ""
          query.value = ""
          input.blur()
        })] : []),
        caption(hits.length ? "Вопросов " + hits.length + " из " + indexed.length : "Совпадений нет. Попробуй другое слово.").named("search-summary"),
        ...hits.map(entry => entry.render()),
      ]
    }).style({ gap: 10 }),
  ).style({ gap: 10 }))
}

function openOnlineQuestions(kind: TimelineQuestion["kind"]) {
  const source: PassageSource = { kind: "online" }
  const entries = kind === "dilemma"
    ? dilemmas.map(dilemma => ({
      keywords: [dilemma.title, categoryTitles[dilemma.category], dilemma.question].join(" "),
      render: () => action(infoCard(dilemma.title, caption(categoryTitles[dilemma.category])),
        "online-dilemma-" + dilemma.id, () => startDilemma(dilemma, source)),
    }))
    : classicExperiments.map(experiment => ({
      keywords: [experiment.title, experiment.description, experiment.situation, experiment.question].join(" "),
      render: () => action(infoCard(experiment.title, caption(experiment.description)),
        "online-classic-" + experiment.id, () => openClassicExperiment(experiment, source)),
    }))
  Router.push(searchList(kind === "dilemma" ? "Дилеммы" : "Популярные дилеммы", "online-questions", entries), transition)
}

function openPairRequest(onPaired: () => void) {
  const pin = signal("")
  const waiting = signal(false)
  const notice = signal("")
  let generation = 0
  const server = UIInput().named("server-name").style({
    type: "url", placeholder: "Имя сервера", placeholderColor: mutedColor,
    bgColor: surfaceColor, color: primaryText, borderRadius: 12, borderWidth: 1, borderColor: lineColor,
    fontSize: 16, minHeight: 50, minWidth: 0, px: 12, py: 10, keyboardShrink: true,
  })
  server.value = (globalThis as {__paradoxPairHost?: string}).__paradoxPairHost ?? ""
  async function begin() {
    if (waiting.value) return
    server.blur()
    const host = server.value
    const run = ++generation
    notice.value = ""
    waiting.value = true
    const error = await requestPairing(host, value => { pin.value = value }, () => generation !== run)
    if (generation !== run) return
    waiting.value = false
    pin.value = ""
    if (error) { notice.value = error; return }
    onPaired()
    popScreen()
  }
  Router.push(page("pair-request", UIColumn(
    heading("Доступ с компьютера"),
    UIColumn(() => waiting.value ? (pin.value ? [
      caption("Код подтверждения"),
      heading(pin.value).named("pair-pin").style({ fontSize: 38, letterSpacing: 4, lineHeight: 48, color: accentText }),
      body("На компьютере открой PARADOX Online. Введи эти цифры и нажми «Подтвердить доступ»."),
      caption("Код действует три минуты. Оставь этот экран открытым до подтверждения."),
    ] : [body("Получаем код…")]) : [
      body("Сверь имя сервера с окном PARADOX Online на компьютере. После перезапуска туннеля оно меняется."),
      server,
      ...(notice.value ? [validationText(notice.value)] : []),
      action("Получить 6 цифр", "request-pin", begin, true),
    ]).style({gap:14}),
  ).style({gap:16})).onClose(() => { generation++ }),transition)
}

const cloudPrivacy = "Для работы облачного ИИ текст текущего обсуждения будет отправляться на сервер Cloudflare. История ответов останется на твоём устройстве."

function connectionLabel() {
  if (isUsbReviewSelected()) return "Отладка по USB"
  if (cloudActive()) return cloudLabel()
  return pairedServer() ? "Собственный сервер подключён" : "Нет подключения"
}

function openConnection() {
  const status = signal(connectionLabel())
  Router.push(page("provider", UIColumn(
    intro("Подключение ИИ","Выбери, где будут обрабатываться твои запросы"),
    UIColumn(() => [body(status.value)]),
    action(infoCard("Облачный ИИ", caption("Работает через интернет без включённого компьютера")), "choose-cloud", openCloud),
    action(infoCard("Собственный сервер", caption("Используй свою нейросеть через Ollama")), "choose-own", openOwnConnection),
  ).style({gap:14})).onOpen(()=>{status.value=connectionLabel()}),transition)
}

function openCloud() {
  const authorized = signal(hasCloudAccess())
  const consent = signal(authorized.value)
  const message = signal("")
  const busy = signal(false)
  const code = UIInput().named("cloud-code").style({type:"password",placeholder:"Код приглашения",
    fontSize:17,minHeight:54,px:12,py:10,bgColor:surfaceColor,color:primaryText,
    placeholderColor:mutedColor,borderRadius:12,keyboardShrink:true})
  async function perform(task:()=>Promise<string>) {
    if (busy.value) return
    busy.value=true
    message.value="Подключаемся…"
    try {
      message.value=await task()
      authorized.value=hasCloudAccess()
    } catch { message.value="Нет связи с облаком. Проверь интернет и попробуй снова." }
    finally {busy.value=false}
  }
  function connect() {
    void perform(async ()=>{
      if (!authorized.value) {
        code.blur()
        const error=await activateCloud(code.value)
        if(error) return error
        code.value=""
      }
      useUsbReview(false)
      if(!selectProvider(true)) return "Не удалось выбрать облако."
      return await cloudStatus()
    })
  }
  Router.push(page("cloud",UIColumn(
    intro("Облачный ИИ",cloudPrivacy),
    caption("Для создания дилеммы отправляются тема, глубина и недавние вопросы для исключения повторов. Сводка для персонализации — только с твоего согласия."),
    UIColumn(()=>!consent.value ? [
      action("Продолжить","cloud-consent",()=>{consent.value=true},true),
      action("Отказаться","cloud-decline",popScreen)
    ] : authorized.value ? [
      body(connectionLabel()),
      action("Использовать облако","cloud-use",connect,true),
      action("Проверить подключение","cloud-status",()=>void perform(cloudStatus)),
      deleteAction("Отключить облачный доступ","cloud-revoke",()=>void perform(revokeCloud))
    ] : [
      caption("Вставь одноразовый код владельца. Он действует 10 минут."),code,
      action("Активировать приглашение","cloud-activate",connect,true)
    ]).style({gap:12}),
    UIColumn(()=>message.value ? [body(message.value).named("cloud-message")] : []),
    action("Собственный сервер","cloud-own",openOwnConnection),
    action("Продолжить без ИИ","cloud-offline",openOffline)
  ).style({gap:14})),transition)
}

function openOwnConnection() {
  const usbSelected = signal(isUsbReviewSelected())
  const paired = signal(!!pairedServer())
  const message = signal("")
  const busy = signal(false)
  const input = UIInput().named("pair-code").style({
    type: "password", placeholder: "8 цифр, ссылка или личный код", placeholderColor: mutedColor,
    bgColor: surfaceColor, color: primaryText, borderRadius: 12, borderWidth: 1, borderColor: lineColor,
    fontSize: 17, minHeight: 52, minWidth: 0, px: 12, py: 10, keyboardShrink: true,
  })
  const server = UIInput().named("code-server").style({
    placeholder: "Имя сервера", placeholderColor: mutedColor, fontSize: 15,
    bgColor: surfaceColor, color: primaryText, borderRadius: 12, borderWidth: 1,
    borderColor: lineColor, minHeight: 48, minWidth: 0, px: 12, py: 10, keyboardShrink: true,
  })
  server.value = (globalThis as {__paradoxPairHost?: string}).__paradoxPairHost ||
    pairedServer()?.endpoint.split("/")[2].split(".")[0] || ""
  let closed = false
  async function invitePhone() {
    if (busy.value) return
    input.blur()
    busy.value = true
    message.value = ""
    const error = await makeInvitation(() => closed)
    busy.value = false
    if (!closed) message.value = error
  }
  async function connect() {
    if (busy.value) return
    input.blur()
    const value = input.value.trim()
    message.value = ""
    busy.value = true
    server.blur()
    const host = server.value
    const inactive = () => closed || input.value.trim() !== value || host !== server.value
    const error = /^[0-9]*$/.test(value)
      ? await redeemCode(host,value,inactive)
      : await (parseInvitation(value) ? acceptInvitation : connectServer)(value,inactive)
    if (closed) return
    busy.value = false
    if (inactive()) return
    if (error) { message.value = error; return }
    input.value = ""
    paired.value = true
    server.value = pairedServer()?.endpoint.split("/")[2].split(".")[0] ?? server.value
    message.value = "Связь с сервером проверена. Теперь можно выбрать дилемму."
  }
  Router.push(page("connection", UIColumn(
    heading("Собственный сервер"),
    UIColumn(()=>paired.value ? [action("Использовать свой сервер","own-select",()=>{useUsbReview(false); selectProvider(false); message.value=connectionLabel()},true)] : []),
    action("Проверить подключение", "ai-status", async () => {
      if (busy.value) return
      busy.value = true
      message.value = "Проверяем подключение…"
      const status = await checkConnection()
      if (!closed) message.value = status
      busy.value = false
    }),
    UIColumn(() => [caption(paired.value ? "Личный код сохранён на устройстве" : "Подключение по коду не настроено")]),
    UIColumn(() => paired.value ? [
      action("Получить код на телефоне", "mobile-code", async () => {
        if (busy.value) return
        input.blur()
        server.blur()
        busy.value = true
        const error = await showMobileCode(() => closed)
        busy.value = false
        if (!closed) {
          if (!error) server.value = pairedServer()?.endpoint.split("/")[2].split(".")[0] || server.value
          message.value = error
        }
      }, true),
      caption("Код понадобится только для повторного подключения."),
    ] : [
      action("Подтвердить первый вход", "first-access", () => {
        if (busy.value) return
        input.blur()
        server.blur()
        openPairRequest(() => { paired.value = true; input.value = ""; message.value = "Доступ подтверждён." })
      }, true),
      caption("Или введи код со страницы http://127.0.0.1:18767/token на компьютере."),
    ]).style({gap:8}),
    input,
    caption("Подключение сохранится на этом устройстве."),
    UIColumn(() => message.value ? [body(message.value).named("connection-message")] : []),
    UIColumn(() => busy.value ? [caption("Проверяем связь…")] : [
      action(paired.value ? "Обновить подключение" : "Подключить", "pair-submit", connect, true),
      ...(paired.value ? [
        action("Вернуться к вопросам", "pair-done", popScreen),
        deleteAction("Забыть код", "pair-clear", () => {
          if (!forgetPairing()) { message.value = "Не удалось удалить код."; return }
          input.value = ""
          paired.value = false
          message.value = "Код удалён. История ответов осталась на телефоне."
        }),
      ] : []),
    ]).style({ gap: 10 }),
    caption("Имя сервера для входа по цифрам. После смены адреса открой на ПК http://127.0.0.1:18767/token"),
    server,
    UIColumn(() => paired.value ? [action("Подключить другой телефон", "invite-phone", invitePhone)] : []),
    action("Другие способы подключения", "request-access", () => {
      if (busy.value) return
      input.blur()
      openPairRequest(() => {
        paired.value = true
        input.value = ""
        message.value = "Доступ подтверждён."
      })
    }),
    UIColumn(() => paired.value && typeof Service !== "undefined" && Service.isSupported("paradox.connectionPage") ? [
      action("Страница с кодом", "open-pairing-page", async () => {
        if (busy.value) return
        input.blur()
        try { await openPairingPage() }
        catch { message.value = "Не удалось открыть страницу." }
      }),
    ] : []),
    caption("Текст обсуждения проходит через Cloudflare на твой компьютер."),
    ...(usbReviewAvailable ? [UIColumn(() => [
      action(usbSelected.value ? "Вернуться к интернет-подключению" : "Отладка по USB", "toggle-usb-review", () => {
        useUsbReview(!usbSelected.value)
        usbSelected.value = isUsbReviewSelected()
      }),
      ...(usbSelected.value ? [caption("Запросы ИИ идут по USB. Код интернет-подключения сохранён.")] : []),
    ]).style({ gap: 6 })] : []),

  ).style({ gap: 14 })).onOpen(() => { closed = false; paired.value = !!pairedServer() }).onClose(() => { closed = true }), transition)
}

const depthLabels: Record<GenerationDepth, string> = {
  mixed: "Смешанная", everyday: "Жизненная", complex: "Сложная", philosophical: "Философская",
}

function saveGeneratedAction(dilemma: GeneratedDilemma) {
  const saved = signal("")
  return UIColumn(() => saved.value === "accepted" ? [caption("Сохранено в «Моих дилеммах»")] : [
    ...(saved.value ? [caption("Доступно в текущем сеансе. Можно повторить сохранение.")] : []),
    ...(generationReasons.has(dilemma.id) ? [action("Почему эта дилемма?", "ai-why", () =>
      Router.push(page("ai-reason", UIColumn(heading("Почему эта дилемма?"), body(generationReasons.get(dilemma.id)!))), transition))] : []),
    action(saved.value ? "Повторить сохранение" : "Сохранить на потом", "ai-bookmark", () => {
      const result = generatedLibrary.save(dilemma)
      if (result.outcome !== "invalid") saved.value = result.persistence
    }),
  ]).style({ gap: 6 })
}

function openGeneratedLibrary() {
  const entries = signal<GeneratedDilemma[]>([])
  const notice = signal("")
  const refresh = () => { entries.value = generatedLibrary.getAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }
  function remove(dilemma: GeneratedDilemma) {
    Router.push(page("ai-remove", UIColumn(
      intro("Убрать из «Моих дилемм»?", "Ответы на эту дилемму останутся в истории."),
      deleteAction("Убрать из сохранённых", "ai-remove-confirm", () => {
        const result = generatedLibrary.remove(dilemma.id)
        notice.value = result.persistence === "accepted" ? "Убрано из сохранённых." : "Убрано в текущем сеансе."
        Router.pop(-2, transition)
      }),
      action("Отмена", "ai-remove-cancel", popScreen),
    ).style({ gap: 12 })), transition)
  }
  function openSaved(dilemma: GeneratedDilemma) {
    Router.push(page("ai-bookmark-detail", UIColumn(
      metadata(dilemma), heading(dilemma.title), body(dilemmaContext(dilemma)),
      action("Открыть дилемму", "ai-bookmark-open", () => startDilemma(dilemma, { kind: "generated" }), true),
      action("Убрать из сохранённых", "ai-bookmark-remove", () => remove(dilemma)),
    ).style({ gap: 12 })), transition)
  }
  Router.push(page("ai-library", UIColumn(
    heading("Мои дилеммы"),
    UIColumn(() => {
      const completed = new Set(personalityMemory.getAll().map(entry => entry.dilemmaId))
      return entries.value.length ? entries.value.map(dilemma => action(
        infoCard(dilemma.title, metadata(dilemma), completionTime(dilemma.createdAt),
          caption(completed.has(dilemma.id) ? "Пройдена" : "Ещё не пройдена")),
        "ai-bookmark-" + dilemma.id, () => openSaved(dilemma),
      )) : [caption("Здесь появятся дилеммы, которые ты сохранишь на потом.")]
    }).style({ gap: 12 }),
  ).style({ gap: 12 }), { footer: deletionNotice(notice) }).onOpen(refresh), transition)
}

let personalTurn = 0
const generationReasons = new Map<string,string>()

function openGenerationRequest(options: GenerationRequest, replace = false) {
  const status = signal<Exclude<GenerationResult["kind"], "success"> | "waiting">("waiting")
  const pulse = signal("…")
  let generation = 0
  let started = false
  let cancelRemote: (() => void) | undefined
  let animation: ReturnType<typeof setTimeout>
  const errors = {
    outdated: "Сервер необходимо обновить.",
    unconfigured: "Подключи ИИ, чтобы создавать дилеммы.",
    access: "Подключение больше не действует. Проверь код подключения.",
    daily: dailyMessage,
    limited: "Сервер занят или достигнут лимит. Попробуй немного позже.",
    network: "Не удалось связаться с сервером.",
    service: "Не удалось создать подходящую дилемму. Попробуй ещё раз.",
    timeout: "ИИ не успел ответить. Попробуй ещё раз.",
    cancelled: "Запрос отменён.",
  }
  async function run() {
    const current = ++generation
    status.value = "waiting"
    const animate = () => {
      if (generation !== current || status.value !== "waiting") return
      pulse.value = pulse.value === "…" ? "." : pulse.value === "." ? ".." : "…"
      animation = setTimeout(animate, 450)
    }
    animate()
    const candidates = [...recentGenerated.getAll(), ...generatedLibrary.getAll(),
      ...personalityMemory.getAll().flatMap(entry => entry.generatedDilemma ? [entry.generatedDilemma] : [])]
    const unique = [...new Map(candidates.map(item => [item.id, item])).values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    const result = await generateDilemma({ ...options, recentTopics: unique.slice(0, 10).map(item => ({
      title: item.title, question: item.question, fingerprint: item.contentFingerprint,
    })) }, () => current !== generation, cancel => {
      if (current === generation) cancelRemote = cancel
      else cancel()
    })
    if (current === generation) cancelRemote = undefined
    if (current !== generation) return
    clearTimeout(animation)
    if (result.kind === "success") {
      const strategy = options.personalization?.strategy
      if (strategy) {
        personalTurn++
        generationReasons.set(result.dilemma.id, strategy === "boundary"
          ? "Мы попросили проверить цену принципа, который ты выбирал несколько раз."
          : strategy === "revision" ? "Мы выбрали тему, в которой ты пересматривал решение."
          : "Мы предложили одну из тем, к которым ты обращался реже.")
        if (generationReasons.size > 20) generationReasons.delete([...generationReasons.keys()][0])
      }
      recentGenerated.save(result.dilemma)
      const recent = recentGenerated.getAll()
      if (recent.length > 10) recentGenerated.remove(recent[0].id)
      startDilemma(result.dilemma, { kind: "generated" }, true, () => openGenerationRequest(options, true))
    } else status.value = result.kind
  }
  const screen = page("ai-generation-request", UIColumn(
    UIColumn(() => status.value === "waiting" ? [
      heading("Создаём дилемму"),
      caption("ИИ подбирает ситуацию с двумя обоснованными решениями."),
      wrappedText(pulse.value).style({ fontSize: 24, color: accentText }),
      action(options.personalization ? "Отозвать согласие и отменить" : "Отменить", "ai-cancel", popScreen),
    ] : [
      heading("Дилемма пока не готова"), validationText(errors[status.value]),
      action("Попробовать снова", "ai-retry", () => { if (status.value !== "waiting") void run() }, true),
      action("Подключение ИИ", "ai-connect", openConnection),
      ...(cloudActive() ? [action("Собственный сервер","ai-own",openOwnConnection),action("Продолжить без ИИ","ai-offline",openOffline)] : []),
      action("Открыть готовые дилеммы", "ai-fallback", () => openOnlineQuestions("dilemma")),
    ]).style({ gap: 12 }),
  )).onOpen(() => { if (!started) { started = true; void run() } })
    .onClose(() => { generation++; cancelRemote?.(); clearTimeout(animation) })
  if (replace) Router.replace(screen, transition)
  else Router.push(screen, transition)
}

function openCreateDilemma() {
  const difficulty = signal<GenerationDepth>("mixed")
  const showDepth = signal(false)
  function surprise() { openGenerationRequest({ mode: "surprise", difficulty: difficulty.value }) }
  function topic() {
    const field = draftField("ai-custom-topic", "Например, свобода воли", "", () => {})
    Router.push(page("ai-topic", UIColumn(
      heading("По теме"),
      ...categories.map(category => action(categoryTitles[category], "ai-category-" + category,
        () => openGenerationRequest({ mode: "topic", category, difficulty: difficulty.value }))),
      body("Своя тема"),
      field.content,
      action("Создать по моей теме", "ai-submit-topic", () => {
        const customTopic = field.read("Напиши тему.", 200)?.trim()
        if (customTopic) openGenerationRequest({ mode: "topic", customTopic, difficulty: difficulty.value })
      }, true),
    ).style({ gap: 10 })).onOpen(field.restore), transition)
  }
  function personalized() {
    const summary = personalizationSummary(personalityMemory.getAll(), personalTurn)
    Router.push(page("ai-personalization", UIColumn(
      intro("Для меня", "Сервер получит сводку без текстов ответов: число прохождений и пересмотров, редко выбранные категории и повторяющиеся принципы. Недавние вопросы используются для проверки повторов."),
      ...(summary.strategy ? [action("Разрешить и создать", "ai-consent", () => {
        openGenerationRequest({ mode: "personalized", difficulty: difficulty.value, personalization: summary }, true)
      }, true)] : [caption("Чтобы подобрать вопрос лично для тебя, ответь на три разные дилеммы.")]),
      action("Создать без персонализации", "ai-no-consent", () =>
        openGenerationRequest({ mode: "surprise", difficulty: difficulty.value }, true)),
    ).style({ gap: 12 })), transition)
  }
  Router.push(page("ai-create", UIColumn(
    intro("Создать с ИИ", "Выбери направление или позволь ИИ удивить тебя"),
    action("Удиви меня", "ai-surprise", surprise, true),
    action("По теме", "ai-by-topic", topic),
    action("Для меня", "ai-for-me", personalized),
    UIColumn(() => [
      action("Глубина · " + depthLabels[difficulty.value], "ai-depth", () => { showDepth.value = !showDepth.value }),
      ...(showDepth.value ? (Object.keys(depthLabels) as GenerationDepth[]).map(depth =>
        action(depthLabels[depth], "ai-depth-" + depth, () => { difficulty.value = depth; showDepth.value = false })) : []),
    ]).style({ gap: 6 }),
    action("Мои дилеммы", "ai-library-open", openGeneratedLibrary),
  ).style({ gap: 12 })), transition)
}


const stories=storyStore({
  getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value),
  removeItem:key=>localStorage.removeItem(key)
})
const storyThemes=[...Object.values(categoryTitles),"Дружба","Любовь","Семья","Доверие","Власть","Предательство",
  "Личная ответственность","Деньги","Общество будущего","Память","Искусственный интеллект"]
const storyTitle=(s:Story)=>s.chapters[0]?.title || s.topic
const storyDate=(s:Story)=>date(s.updated).format("D MMMM YYYY, HH:mm","ru")
const storyStatus={created:"Создана",choosing:"Ждёт решения",pending:"В работе",paused:"На паузе",error:"Требуется повтор",complete:"Завершена"}

function storyScreen(name:string, children:(ReturnType<typeof UIColumn>|ReturnType<typeof UIText>|ReturnType<typeof UIButton>)[], replace=false, options:PageOptions={}, refresh=()=>{}){
  const revision=signal(0)
  const warning=UIColumn(()=>{
    void revision.value
    const text=stories.warning()
    return text?[validationText(text),...(stories.dirty()?[action("Повторить сохранение","story-flush",()=>{
      stories.retry()
      revision.value++
    })]:[])]:[]
  })
  const screen=page("story-"+name,UIColumn(warning,...children).style({gap:14}),
    {hasDraft:()=>stories.dirty(),...options}).onOpen(()=>{revision.value++;refresh()})
  if(replace)Router.replace(screen,transition)
  else Router.push(screen,transition)
}

function storyStats(){
  const stats=signal(summary(stories.all()))
  return { refresh:()=>{stats.value=summary(stories.all())}, block:UIColumn(
    UIColumn(()=>{
      const x=stats.value
      return [infoCard("Последствия",caption("Завершено историй: "+x.complete+" · Альтернативных веток: "+x.forks),
        caption("Принято решений: "+x.choices+" · Собственных: "+x.own),
        ...(x.themes?[caption("Частые темы · "+x.themes)]:[]))]
    }),action("Мои истории","mirror-stories",storyLibrary)
  ).style({gap:6})}
}
function storyHome(){
  const rows=signal(stories.all())
  storyScreen("home",[
    intro("Последствия","Каждое решение меняет историю. Тебе предстоит жить с последствиями собственного выбора."),
    UIColumn(()=>{
      const s=rows.value.find(row=>!row.final)
      return s?[infoCard(storyTitle(s),caption("Глава "+Math.min(s.chapters.length||1,s.length)+" из "+s.length+" · "+storyDate(s))),
        action("Продолжить историю","story-resume",()=>readStory(s.id),true)]:
        [caption("У каждого решения есть цена. Выбери одно из двух действий или предложи своё.")]
    }).style({gap:10}),
    action("Начать историю","story-new",storySetup,true),
    action("Мои истории","story-library",storyLibrary)
  ],false,{},()=>{rows.value=stories.all()})
}

function storySetup(){
  const length=signal<3|5>(3)
  const notice=signal("")
  function launch(topic:string,category:string){
    readStoryNew(createStory(topic,category,length.value,provider()||"Не подключён"))
  }
  const surprise=()=>launch("Удиви меня","Удиви меня")
  function custom(){
    let text=""
    const field=draftField("story-topic","О чём эта история?",text,t=>text=t)
    const back=()=>text.trim()?confirmDraftExit("Вернуться без темы","discard-topic",()=>Router.pop(-2,transition)):popScreen()
    storyScreen("custom",[intro("Своя тема","До 300 символов. Не указывай чужие персональные данные."),field.content,
      action("Начать историю","story-send-topic",()=>{
        const t=field.read("Опиши ситуацию или тему.",300)
        if(t)launch(t,"Своя тема")
      },true)],false,{hasDraft:()=>!!text.trim(),onBack:back},field.restore)
  }
  function personal(){
    const p=personalizationSummary(personalityMemory.getAll())
    const focus=p.preferences.map(x=>philosophyAxes[x.axis][x.principle] as string).join(", ")
    const topic=p.strategy && (focus?"Граница принципов: "+focus:"Редко выбранные темы: "+p.rareCategories.map(k=>categoryTitles[k]).join(", "))
    storyScreen("consent",[
      intro("Для меня",topic?"Передать ИИ только эту сводку без твоих ответов?":"Пока можно начать с неожиданной ситуации без данных профиля."),
      ...(topic?[body(topic),action("Передать сводку и начать","story-consent",()=>launch(topic,"Для меня"),true)]:[]),
      action("Удиви меня","story-no-profile",surprise)
    ])
  }
  storyScreen("setup",[
    heading("Начать историю"),
    UIColumn(()=>[action(length.value===3?"Короткая · 3 главы   ✓":"Короткая · 3 главы","story-short",()=>length.value=3),
      action(length.value===5?"Глубокая · 5 глав   ✓":"Глубокая · 5 глав","story-long",()=>length.value=5)]),
    UIColumn(()=>[caption(notice.value+" получит тему, события, твои решения и аргументы. История сохраняется на телефоне. Не указывай личные данные."),
      caption("Обычно "+(length.value===3?"4 запроса":"6 запросов")+" к ИИ. Оценка бюджета перед стартом не резервирует лимит.")]),
    action("Удиви меня","story-surprise",surprise,true),
    action("Выбрать тему","story-topics",()=>storyScreen("themes",[heading("Выбрать тему"),
      ...storyThemes.map((t,i)=>action(t,"story-theme-"+i,()=>launch(t,t)))])),
    action("Своя тема","story-custom",custom),action("Для меня","story-personal",personal),
    action("Подключение ИИ","story-settings",openConnection)
  ],false,{},()=>{notice.value=provider()||"Выбранный сервер"})
}

function storyLibrary(){
  const rows=signal(stories.all())
  storyScreen("library",[heading("Мои истории"),
    UIColumn(()=>rows.value.length?rows.value.map(s=>{
      const forks=rows.value.filter(a=>a.root===s.id && a.id!==s.id).length
      return action(infoCard(storyTitle(s),caption(s.category+" · "+storyDate(s)),
        caption(storyStatus[s.status]+" · "+s.decisions.length+" из "+s.length+
          (s.root!==s.id?" · Ветка с главы "+(s.fork+1):forks?" · Веток: "+forks:""))),
        "story-item-"+s.id,()=>storyDetail(s.id))
    }):[body("Здесь появятся твои истории.")]),
    action("Начать историю","story-new",storySetup,true)
  ],false,{},()=>rows.value=stories.all())
}
function storyDetail(id:string){
  const row=signal(stories.get(id))
  function remove(){
    const s=row.value
    storyScreen("delete",[intro("Удалить историю?",s.id===s.root?"Все её альтернативные ветки тоже будут удалены.":"Исходная история останется."),
      action("Оставить","story-keep",popScreen),deleteAction("Удалить","story-confirm-delete",()=>{
        stories.remove(id)
        Router.pop(-2,transition)
      })])
  }
  storyScreen("detail",[UIColumn(()=>{
    const s=row.value
    return [intro(storyTitle(s),s.topic+" · "+storyDate(s)),
      action(s.final?"Открыть финал":"Продолжить","story-read",()=>readStory(id),true),
      ...(s.final?[action("Твои решения","story-analysis",()=>analysisPage(id))]:[]),
      ...s.chapters.map((c,i)=>action(infoCard("Глава "+(i+1)+" · "+c.title,caption(s.decisions[i]?.action||"Решение ещё впереди")),
        "story-revisit-"+i,()=>pastChapter(s,i))),
      action("Пройти заново","story-repeat",()=>readStoryNew(createStory(s.topic,s.category,s.length,s.provider))),
      deleteAction("Удалить историю","story-delete",remove)]
  }).style({gap:12})],false,{},()=>row.value=stories.get(id))
}
function pastChapter(s:Story,i:number){
  const c=s.chapters[i],d=s.decisions[i]
  storyScreen("past",[caption("Глава "+(i+1)+" из "+s.length),heading(c.title),body(c.change),body(c.narrative),
    body(c.question),body(c.a),body(c.b),...(d?[textBlock("Твоё решение",d.action),...(d.motive?[textBlock("Аргумент",d.motive)]:[])]:[])])
}

function readStoryNew(s:Story){
  stories.save(s)
  readStory(s.id)
}

function readStory(id:string,replace=false){
  let s=stories.get(id)
  if(!s)return
  if(s.final){
    storyScreen("final",[caption("ФИНАЛ"),heading(storyTitle(s)),body(s.final.ending),
      action("Твои решения","story-analysis",()=>analysisPage(id),true),
      action("Перечитать","story-reread",()=>chronicle(s))],replace)
    return
  }
  const i=s.decisions.length,c=s.chapters[i]
  if(!c){
    storyWaiting(id,replace,s.status==="created" || s.status==="pending")
    return
  }
  const message=signal("")
  const picked=signal(!!s.draft.pick)
  let locked=false
  function save(draft:Story["draft"]){
    if(locked)return
    s={...s,draft,status:"choosing"}
    message.value=stories.save(s)?"":stories.warning()
  }
  function select(pick:Decision["kind"]){
    if(locked)return
    save({...s.draft,pick})
    storyChoice(s.id)
  }
  function pause(){if(!locked)stories.save({...s,status:"paused"})}
  const choice=(key:"a"|"b")=>action(bodyCard(c[key]),"story-"+key,()=>select(key))
    .style({bgColor:surfaceColor,p:16,borderRadius:surfaceRadius,borderBottomWidth:0})
  function bodyCard(t:string){return UIColumn(body(t))}
  storyScreen("chapter",[
    caption("ПОСЛЕДСТВИЯ   ·   Глава "+(i+1)+" из "+s.length),
    heading(c.title),body(c.change).style({color:accentText,fontWeight:600}),body(c.narrative),
    body(c.question).style({fontWeight:700,fontSize:19}),
    ...(s.note?[validationText(s.note)]:[]),
    UIColumn(()=>message.value?[validationText(message.value)]:[]),
    choice("a"),choice("b"),action("Предложить своё решение","story-own",()=>select("own")),
    UIColumn(()=>picked.value?[action("Продолжить с черновиком","story-edit",()=>storyChoice(id),true)]:[]),
    ...(i?[action("Прочитать предыдущую главу","story-previous",()=>pastChapter(s,i-1))]:[]),
    action("Сохранить и выйти","story-pause",()=>{pause();if(!stories.dirty())goHome()})
  ],replace,{beforeHome:pause,onBack:()=>{pause();popScreen()}},()=>{
    s=stories.get(id)
    picked.value=!!s?.draft.pick
    if(s && s.decisions.length!==i){locked=true;readStory(id,true)}
  })
}

function storyChoice(id:string){
  let s=stories.get(id),locked=false
  const c=s.chapters[s.decisions.length]
  const error=signal("")
  const pick=s.draft.pick
  function update(patch:Partial<Story["draft"]>){
    if(locked)return
    s={...s,draft:{...s.draft,...patch}}
    error.value=stories.save(s)?"":stories.warning()||"Слишком длинный черновик. Сократи текст перед выходом."
  }
  const own=draftField("story-input","Что именно ты сделаешь? До 500 символов",s.draft.own,own=>update({own}))
  const why=draftField("story-reason","Можно оставить пустым · до 700 символов",s.draft.motive,motive=>update({motive}))
  function blur(){if(pick==="own")own.leave();why.leave()}
  function confirm(){
    if(locked)return
    blur()
    if(pick==="own"&&!own.read("Опиши своё решение.",500))return
    if(s.draft.motive.length>700){error.value="Сократи аргумент до 700 символов.";return}
    const next=commitChoice(s,stories.get(s.root))
    if(next===s){error.value="В точке развилки выбери другое действие.";return}
    locked=true
    stories.save(next)
    // The chapter below will resume from the journal, never from captured text.
    popScreen()
  }
  storyScreen("choice",[heading("Твоё решение"),body(c.question),
    ...(pick==="own"?[own.content]:[body(c[pick])]),
    textBlock("Почему ты так поступишь?","Твой аргумент может повлиять на дальнейшие события."),
    why.content,UIColumn(()=>error.value?[validationText(error.value)]:[]),
    caption("После подтверждения решение закрепится в этой ветке. Получатель контекста и аргумента — "+s.provider+"."),
    action("Узнать последствия","story-confirm",confirm,true),
    action("Изменить решение","story-change",()=>{blur();popScreen()})
  ],false,{beforeHome:blur,onBack:()=>{blur();popScreen()}},()=>{own.restore();why.restore()})
}

function storyWaiting(id:string,replace:boolean,auto:boolean){
  let job:ReturnType<typeof storyRequest>
  const waiting=signal(false), failure=signal(""), dots=signal("…")
  let timer:ReturnType<typeof setTimeout>,closed=false
  const initial=stories.get(id)
  const title=!initial.chapters.length?"История начинается":initial.decisions.length===initial.length?"Собираем историю твоих решений":"Смотрим, к чему привело твоё решение"
  function stop(){
    closed=true
    clearTimeout(timer)
    job?.stop()
    const current=stories.get(id)
    if(current&&!current.final)stories.save({...current,status:"paused"})
  }
  function pulse(){dots.value=dots.value.length>=3?".":dots.value+".";timer=setTimeout(pulse,600)}
  async function send(){
    if(waiting.value||closed)return
    const s=stories.get(id)
    if(s.final||s.decisions.length!==s.chapters.length)return
    if(!provider()){failure.value="Сначала подключи ИИ.";return}
    const next:Story={...s,status:"pending",provider:provider()}
    if(!stories.save(next)){failure.value=stories.warning();return}
    waiting.value=true
    pulse()
    job=storyRequest(context(next))
    const result=await job.run()
    clearTimeout(timer)
    if(closed||job.closed())return
    const updated=typeof result==="string"?next:receive(next,result)
    if(updated===next){
      stories.save({...next,status:"error"})
      failure.value=typeof result==="string"?result:"Не удалось проверить результат."
      waiting.value=false
      return
    }
    closed=true
    stories.save(updated)
    readStory(id,true)
  }
  const connected=signal(provider())
  storyScreen("wait",[
    UIColumn(()=>waiting.value?[heading(title+dots.value),
      caption("Можно отменить ожидание. Прогресс останется на телефоне."),
      action("Отменить ожидание","story-cancel",()=>{stop();popScreen()})]:
      [heading(storyTitle(initial)),...(failure.value?[validationText(failure.value)]:[]),
        ...(initial.decisions.length?[textBlock("Подтверждённое решение",initial.decisions[initial.decisions.length-1].action)]:[]),
        caption(connected.value?"Получатель темы, событий, решений и аргументов · "+connected.value:"Выбери подключение."),
        ...(connected.value?[action(connected.value!==initial.provider?"Передать контекст и продолжить":failure.value?"Попробовать снова":"Продолжить","story-retry",send,true)]:[]),
        action("Проверить подключение","story-connect",openConnection),
        action("Сохранить и выйти","story-exit",()=>{if(stories.retry()){stop();goHome()}else failure.value=stories.warning()})]
    ).style({gap:16})
  ],replace,{onBack:()=>{stop();popScreen()},beforeHome:stop},()=>connected.value=provider())
  if(auto&&initial.provider===provider())void send()
}

function chronicle(s:Story,fork=false){
  storyScreen("chronicle",[intro(fork?"А что, если?":storyTitle(s),fork?"Выбери момент, с которого история пойдёт иначе. Исходная версия останется.":"Решения по порядку"),
    ...s.decisions.map((d,i)=>action(infoCard("Глава "+(i+1),body(d.action)),"story-step-"+i,()=>{
      if(fork)readStoryNew(forkStory(s,i))
      else pastChapter(s,i)
    }))])
}
function analysisPage(id:string){
  const s=stories.get(id),f=s.final
  const root=stories.get(s.root)
  storyScreen("analysis",[heading("Твои решения"),caption("Одна из возможных трактовок этой истории. Она не определяет твой характер."),
    textBlock("Что для тебя оказалось важным",f.values),
    ...(f.shift?[textBlock("Где изменился твой принцип",f.shift)]:[]),
    textBlock("Цена твоего выбора",f.cost),textBlock("Что стоит обдумать",f.thought),
    action("Обсудить мои решения","story-discuss",()=>storyChat(id),true),
    ...(s.root===id?[action("А что, если я поступил бы иначе?","story-fork",()=>chronicle(s,true))]:
      root?[action("Сравнить ветки","story-compare",()=>compareStories(root,s))]:[]),
    action("Посмотреть решения","story-decisions",()=>chronicle(s))
  ])
}
function compareStories(root:Story,s:Story){
  const i=s.fork
  const shared=root.decisions.filter((d,j)=>d.motive.trim() && d.motive===s.decisions[j].motive)
  storyScreen("compare",[intro("Развилка в главе "+(i+1),"Две вымышленные версии событий. Это не прогноз."),
    ...shared.map(d=>textBlock("Общее основание в твоих словах",d.motive)),
    ...[root,s].map((row,n)=>UIColumn(heading(n?"Другая ветка":"Исходная история"),
      body(row.decisions[i].action),textBlock("Последствия",row.chapters[i+1]?.change||row.final.ending),
      ...(row.chapters[i+1]?[textBlock("Финал",row.final.ending)]:[]),
      textBlock("Что было важно",row.final.values),textBlock("Цена выбора",row.final.cost)).style({gap:10})),
    body("Что осталось для тебя важным в обеих версиях? Что удалось сохранить только в одной?")])
}
function storyChat(id:string,replace=false){
  let s=stories.get(id),job:ReturnType<typeof storyRequest>
  const busy=signal(false),message=signal(""),server=signal(provider())
  const field=draftField("story-chat-input","Твой вопрос",s.question,question=>{
    s={...s,question}
    if(!stories.save(s))message.value=stories.warning()||"Сократи черновик перед выходом."
  })
  function close(){job?.stop();field.leave()}
  async function send(){
    if(busy.value)return
    const question=field.read("Задай вопрос.",700)
    if(!question)return
    busy.value=true
    message.value=""
    job=storyRequest(context(s,question))
    const result=await job.run()
    if(job.closed())return
    if(typeof result==="object" && "reply" in result){
      field.clearIfUnchanged(question)
      stories.save({...s,turns:[...s.turns,{question,reply:result.reply}]})
      storyChat(id,true)
    }else{
      message.value=typeof result==="string"?result:"Попробуй ещё раз."
      busy.value=false
    }
  }
  storyScreen("chat",[heading("Обсудить мои решения"),
    ...s.turns.flatMap(t=>[textBlock("Ты",t.question),textBlock("ИИ",t.reply)]),
    UIColumn(()=>[caption("Контекст этой истории, разбор и четыре последние пары реплик получит "+(server.value||"выбранный сервер")+".")]),
    field.content,UIColumn(()=>busy.value?[caption("Обдумываем вопрос…")]:[
      ...(message.value?[validationText(message.value)]:[]),
      action("Отправить","story-chat-send",send,true),action("Подключение ИИ","story-chat-connect",openConnection)
    ]).style({gap:10})],replace,{onBack:()=>{close();popScreen()},beforeHome:close},()=>{server.value=provider();field.restore()})
}

function openOnline() {
  const paired = signal(connectionLabel())
  Router.push(page("online", UIColumn(
    intro("Онлайн", "Сформулируй свою мысль, обсуди её с ИИ и реши, что изменить в ответе."),
    action(UIColumn(wrappedText("Последствия").style({color:onAccent,fontSize:23,fontWeight:700}),
      caption("Прими решение и узнай, к чему оно приведёт").style({color:onAccent})).style({gap:6}),"online-stories",storyHome,true),
    action(infoCard("Создать с ИИ", caption("Получи новую дилемму, созданную специально для тебя")),
      "online-create-ai", openCreateDilemma, true).style({ bgColor: softAccent, borderRadius: 12,
        borderLeftWidth: 3, borderLeftColor: accentColor, $pressed: { bgColor: surfacePressed } }),
    action(infoCard("Дилеммы", caption("Две позиции и твой аргумент")), "online-dilemmas", () => openOnlineQuestions("dilemma"))
      .style({ bgColor: softAccent, borderRadius: 12, borderBottomWidth: 0 }),
    action(infoCard("Популярные дилеммы", caption("Мысленный эксперимент со свободным ответом")), "online-classics", () => openOnlineQuestions("classic"))
      .style({ bgColor: softAccent, borderRadius: 12, borderBottomWidth: 0 }),
    UIColumn(() => [action(infoCard("Подключение ИИ", caption(paired.value)), "open-connection", openConnection)]),
    caption("ИИ подключается по твоему запросу. Можно пройти весь путь самостоятельно."),
  ).style({ gap: 14 })).onOpen(() => { paired.value = connectionLabel() }), transition)
}

const homeInk = "#162C2D"
const railTitles = dilemmas.slice(0, 7).map(dilemma => dilemma.title)
const tickerItemWidth = 350

function homeDestination(label: string, icon: ReturnType<typeof UIImage>, name: string, open: () => void) {
  return UIButton(UIColumn(
    icon.style({ width: 23, height: 23 }),
    wrappedText(label).style({ color: accentText, fontSize: 13,
      fontWeight: 700, textAlign: "center" })
  ).style({ gap: 5, alignItems: "center", width: "100%" })).named(name)
    .style({ width: 0, flexGrow: 1, minWidth: 0, minHeight: 65, px: 4, py: 9, justifyContent: "center",
      borderRadius: 12, bgColor: softAccent,
      $pressed: { bgColor: surfacePressed } }).onClick(open)
}

const tickerTrack = UIRow(...[...railTitles, ...railTitles].map((title, index) =>
  UIRow(
    UIColumn().style({ width: 5, height: 5, borderRadius: 3, bgColor: "#77D6B8", flexShrink: 0 }),
    UIText(title).style({ color: "#DEF5EF", fontSize: 18, fontWeight: 600, lineClamp: 1 })
      .named("home-ticker-question-" + index)
  ).style({ width: tickerItemWidth, flexShrink: 0, pl: 12, gap: 13, alignItems: "center" })
)).style({ width: tickerItemWidth * railTitles.length * 2, flexShrink: 0 }).named("home-ticker-track")

function homeDecoration(icon: ReturnType<typeof UIImage>, left: `${number}%`, top: `${number}%`, size: number, tilt: number) {
  return icon.style({ position: "absolute", left, top, width: size, height: size,
    opacity: 0.20, transform: "rotate(" + tilt + "deg)" })
}

let tickerAnimation: ReturnType<typeof tickerTrack.animateTo> | undefined

Router.init(UIScreen(
  UIScrollable(UIColumn(
    homeDecoration(UIImage(assetIcon("lucide:book-open", { color: "#77D6B8" })), "12%", "17%", 32, -15),
    homeDecoration(UIImage(assetIcon("lucide:brain", { color: "#77D6B8" })), "80%", "14%", 31, 12),
    homeDecoration(UIImage(assetIcon("lucide:lightbulb", { color: "#77D6B8" })), "69%", "24%", 21, -16),
    homeDecoration(UIImage(assetIcon("lucide:brain", { color: "#77D6B8" })), "16%", "80%", 25, -12),
    homeDecoration(UIImage(assetIcon("lucide:book-open", { color: "#77D6B8" })), "77%", "77%", 30, 17),
    homeDecoration(UIImage(assetIcon("lucide:lightbulb", { color: "#77D6B8" })), "88%", "86%", 18, 13),
    homeDecoration(UIImage(assetIcon("lucide:hourglass", { color: "#77D6B8" })), "32%", "7%", 18, 14),
    homeDecoration(UIImage(assetIcon("lucide:compass", { color: "#77D6B8" })), "52%", "12%", 25, -12),
    homeDecoration(UIImage(assetIcon("lucide:scale", { color: "#77D6B8" })), "69%", "7%", 20, 7),
    homeDecoration(UIImage(assetIcon("lucide:puzzle", { color: "#77D6B8" })), "88%", "22%", 18, 17),
    homeDecoration(UIImage(assetIcon("lucide:pen-tool", { color: "#77D6B8" })), "7%", "24%", 17, -20),
    homeDecoration(UIImage(assetIcon("lucide:feather", { color: "#77D6B8" })), "33%", "88%", 22, -18),
    homeDecoration(UIImage(assetIcon("lucide:messages-square", { color: "#77D6B8" })), "52%", "78%", 24, 12),
    homeDecoration(UIImage(assetIcon("lucide:telescope", { color: "#77D6B8" })), "66%", "89%", 20, 10),
    UIColumn(
      heading("PARADOX").style({ color: "#DDF9EF", fontSize: 40, lineHeight: 46, letterSpacing: 1 }),
      heading("Проверь, почему ты так думаешь").style({ color: "#FFFFFF", fontSize: 27, lineHeight: 33 }),
      caption("Выбери дилемму. Обоснуй свою позицию и проверь её в споре с ИИ или самостоятельно.").style({ color: "#AFCDC6" })
    ).style({ width: "100%", maxWidth: 620, px: 24, gap: 10, alignSelf: "center" }),
    UIColumn(tickerTrack).style({ width: "100%", overflow: "hidden", borderTopWidth: 1, borderBottomWidth: 1,
      borderTopColor: "#3D615A", borderBottomColor: "#3D615A", py: 14 }).named("home-ticker"),
  ).style({ width: "100%", flexGrow: 1, justifyContent: "center", gap: 26, pt: 20, pb: 22 }))
    .style({ flexGrow: 1, flexShrink: 1, minHeight: 0, bgColor: homeInk }).named("page-scroll"),
  UIColumn(UIRow(
    homeDestination("Офлайн", UIImage(assetIcon("lucide:book-open", { color: "#18584C" })), "open-offline", openOffline),
    homeDestination("Онлайн", UIImage(assetIcon("lucide:messages-square", { color: "#18584C" })), "open-online", openOnline),
    homeDestination("Моя статистика", UIImage(assetIcon("lucide:chart-no-axes-column", { color: "#18584C" })), "open-mirror", openMirror),
  ).style({ gap: 7, width: "100%", maxWidth: 620, alignSelf: "center" }))
    .style({ flexShrink: 0, px: 13, py: 8, bgColor: surfaceColor, borderTopWidth: 1, borderTopColor: lineColor })
).style({ bgColor: pageColor, pt: "safe-top", pb: "safe-bottom", pl: "safe-left", pr: "safe-right" }).named("home")
  .onOpen(startTicker)
  .onClose(stopTicker))

function startTicker() {
  stopTicker()
  tickerTrack.style.transform = "translateX(0px)"
  tickerAnimation = tickerTrack.animateTo({
    transform: "translateX(-" + tickerItemWidth * railTitles.length + "px)",
    duration: 60_000, easing: "linear", loop: true,
  })
}

function stopTicker() {
  tickerAnimation?.cancel()
  tickerAnimation = undefined
}

function openInvitation(value: string) {
  const invitation = parseInvitation(value)
  if (!invitation) return
  const current = pairedServer()
  const same = current?.endpoint === "https://" + invitation.host + ".trycloudflare.com/v2/argument-review"
  const known = (globalThis as {__paradoxPairHost?: string}).__paradoxPairHost
  const allowed = same || (!current && known === invitation.host)
  const status = signal(allowed ? "Подключаем ИИ…" : "Подключить этот сервер?")
  const busy = signal(false)
  const done = signal(false)
  let closed = false
  async function accept() {
    if (busy.value || done.value) return
    busy.value = true
    status.value = "Проверяем приглашение…"
    const error = await acceptInvitation(value, () => closed)
    if (closed) return
    busy.value = false
    done.value = !error
    status.value = error || "ИИ подключён. Можно начинать обсуждение."
  }
  Router.push(page("invite", UIColumn(
    heading("Приглашение PARADOX"),
    UIColumn(() => [
      body(status.value).named("invite-status"),
      ...(busy.value ? [] : done.value ? [
        action("Выбрать вопрос", "invite-online", () => { popScreen(); openOnline() }, true)
      ] : [
        caption("Сервер " + invitation.host + ".trycloudflare.com получит реплики при обсуждении. Подключай только свой сервер."),
        action("Подключить", "invite-confirm", accept, true),
      ]),
    ]).style({gap:14}),
  ).style({gap:16})).onClose(() => {closed=true}),transition)
  if (allowed) void accept()
}

if (typeof app !== "undefined") {
  app.addEventListener("url", openInvitation)
  const initial = app.launchUrl
  if (initial && parseInvitation(initial)) setTimeout(() => openInvitation(initial), 100)
}
