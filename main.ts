import {newCompletionIdentity} from "./src/reflection"
import {dailyReset} from "./src/cloud"
import {portrait,settings,defaults,metrics,profileKey,recommend,type Settings,type Insight} from "./src/intelligence/profile"
import {talks,talkInput,digest,type Chat} from "./src/intelligence/conversation"
import {snapshot,bytes,prepareImport} from "./src/intelligence/backup"
import {storyStore} from "./src/consequences/history"
import {provider,storyRequest} from "./src/consequences/network"
import {createStory,commitChoice,context,forkStory,receive,summary,type Story} from "./src/consequences/engine"
import {type Decision} from "./src/consequences/protocol"
import {philosophyAxes} from "./src/dilemmas"
import { newRequestId, cloudActive, selectProvider, cloudStatus, hasCloudAccess, activateCloud, revokeCloud, dailyMessage, cloudLabel } from "./src/cloud"
import { showMobileCode, redeemCode, pairedServer, connectServer, forgetPairing, openPairingPage, requestPairing, parseInvitation, acceptInvitation, makeInvitation } from "./src/connection"
import { checkConnection, isUsbReviewSelected, usbReviewAvailable, useUsbReview } from "./src/connection"
import { chronologicalAttempts, groupAnswerHistory, positionComparison } from "./src/answerHistory"
import { classicMemory, generatedLibrary, personalityMemory } from "./src/personalityMemoryRuntime"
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

import {day,night,readPreferences,readingKey,displayDate,paragraphs,type Preferences} from "./src/ui/theme"
const platformReading=(globalThis as {__reading?:{dark:boolean;scale:number}}).__reading
let prefs=readPreferences(localStorage)
let {pageColor,surfaceColor,primaryText,mutedColor,accentColor,accentPressed,accentText,onAccent,
  softAccent,surfacePressed,lineColor,danger,dangerBg,warm}=day
let bars:Service|undefined
function setPalette(){
  const dark=prefs.mode==="night" || (prefs.mode==="system" && platformReading?.dark)
  if(typeof Service!=="undefined"&&Service.isSupported("paradox.bars")){
    bars??=Service("paradox.bars")
    void bars.call("theme",!!dark).catch(()=>{})
  }
  ;({pageColor,surfaceColor,primaryText,mutedColor,accentColor,accentPressed,accentText,onAccent,
    softAccent,surfacePressed,lineColor,danger,dangerBg,warm}=dark?night:day)
}
setPalette()
function sp(n:number){
  return Math.round(n*Math.min(2,Math.max(prefs.size,platformReading?.scale||1)))
}
const gutter=20
const surfaceRadius=16
function section(t:string){
  return wrappedText(t).style({color:primaryText,fontWeight:700,fontSize:Math.min(sp(22),Math.floor((Math.max(320,device.width||360)-40)/Math.max(6,Math.max(...t.split(" ").map(w=>w.length))*.61))),lineHeight:sp(28)})
}
function chatBubble(who:string,text:string,name?:string){
  const mine=who==="Ты"
  return textBlock(who,text,name).style({p:16,bgColor:mine?softAccent:surfaceColor,
    ml:mine?20:0,mr:mine?0:20,borderRadius:18,borderTopLeftRadius:mine?18:3,borderTopRightRadius:mine?3:18})
}
const voiceText=signal("")
let reader:Service|undefined
let readEpoch=0
function stopReading(){
  readEpoch++
  voiceText.value=""
  if(reader)void reader.call("stop").catch(()=>{})
}
function listen(text:string){
  if(typeof Service==="undefined"||!Service.isSupported("paradox.read"))return []
  const issue=signal("")
  async function tap(){
    if(voiceText.value){stopReading();return}
    const epoch=++readEpoch
    issue.value=""
    voiceText.value=text
    try{
      reader??=Service("paradox.read")
      const result=await reader.call("speak",text)
      if(epoch===readEpoch&&result!=="done")issue.value=result==="missing"
        ? "Нужен русский офлайн-голос. После установки нажми «Прослушать» ещё раз."
        : "Не удалось прочитать текст. Проверь синтез речи Android и повтори попытку."
    }catch{if(epoch===readEpoch)issue.value="Не удалось начать чтение. Проверь синтез речи Android."}
    if(epoch===readEpoch)voiceText.value=""
  }
  return [UIColumn(()=>[action(voiceText.value?"Остановить чтение":"Прослушать","listen",tap),
    ...(issue.value?[validationText(issue.value)]:[])]).style({gap:6})]
}
const transition = { transition: "none" } as const
const nextCategoryDilemma = createCategoryDilemmaPicker()
let previousOfflineDilemmaId: string | undefined

function wrappedText(text: string) {
  return UIText(text).style({ minWidth: 0, alignSelf: "stretch" })
}

function action(label: string | ReturnType<typeof UIColumn>, name: string, onTap: () => void, accent = false) {
  const content = typeof label === "string"
    ? wrappedText(label).style({ color: accent ? onAccent : primaryText, fontSize: sp(18), lineHeight:sp(24),textAlign:accent||name==="featured-change"?"center":"start",
      fontWeight: accent ? 700 : 600 })
    : label.style({ minWidth: 0, alignSelf: "stretch" })
  return UIButton(content)
    .named(name)
    .style({ bgColor: accent ? accentColor : surfaceColor, px:16, py: 14,
      minHeight: accent ? 58 : 52, minWidth: 0, alignSelf: "stretch",
      borderWidth: accent ? 0 : 1, borderColor: lineColor,
      flexDirection: "column", justifyContent: "center", alignItems: "stretch", borderRadius: 16,
      $pressed: { bgColor: accent ? accentPressed : surfacePressed, opacity: 0.86 } })
    .onClick(()=>onTap())
}

function body(text: string) {
  return wrappedText(text).style({ color: primaryText, fontSize: sp(19), lineHeight: sp(28) })
}

function caption(text: string) {
  return wrappedText(text).style({ color: mutedColor, fontSize: sp(16), lineHeight: sp(23) })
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
  tab?:number
  footer?: ReturnType<typeof UIColumn>
  onBack?: () => void
  hasDraft?: () => boolean
  beforeHome?: () => void
  discardHome?: () => void
  showNavigation?: boolean
}

function navigationButton(label: string, icon: ReturnType<typeof UIImage>, name: string, onTap: () => void) {
  return UIButton(UIRow(
    icon.style({ width: 18, height: 18, flexShrink: 0,tintColor:accentText }),
    UIText(label).style({ color: accentText, fontSize: Math.min(20,sp(16)), fontWeight: 700, minWidth: 0, flexShrink: 1 })
  ).style({ gap: 8, minWidth: 0, flexShrink: 1, alignItems: "center" }))
    .named(name)
    .style({
      minHeight: 48, minWidth: 0, flexShrink: 1, px: 10, py: 10, borderRadius: 14, bgColor: surfaceColor,
      borderWidth: 1, borderColor: lineColor, $pressed: { bgColor: surfacePressed },
    })
    .onClick(()=>onTap())
}

function popScreen() {
  Router.pop(-1, transition)
}

const sensitivePages=new WeakSet<object>()
async function securityControl(command:"open"|"sensitive",value?:boolean) {
  if(typeof Service==="undefined"||!Service.isSupported("paradox.security"))return false
  const service=Service("paradox.security")
  try {
    if(command==="open") await service.call("open")
    else await service.call("sensitive",value)
    return true
  } catch {return false}
  finally {service.close()}
}

function page(name: string, content: ReturnType<typeof UIColumn>, options: PageOptions = {}) {
  const onBack = options.onBack ?? popScreen
  const footer = options.footer ? [options.footer] : []
  if (options.tab) footer.push(UIColumn(tabs(options.tab)))
  else if (options.showNavigation !== false) {
    const navigation = UIRow(
      navigationButton("Назад", UIImage(assetIcon("lucide:arrow-left", { color: "#18584C" })), "passage-back", onBack),
      navigationButton("На главную", UIImage(assetIcon("lucide:house", { color: "#18584C" })), "back-home", () => {
        options.beforeHome?.()
        if (options.hasDraft?.()) confirmDraftExit(
          "Выйти на главную", "discard-and-go-home", ()=>{options.discardHome?.();goHome()})
        else goHome()
      })
    ).style({ justifyContent: "space-between", alignItems: "stretch", width: "100%", maxWidth: 660, alignSelf: "center", gap: 8 })
    footer.push(UIColumn(navigation)
      .style({ flexShrink: 0, px: gutter, pt: 8, pb: 6, bgColor: pageColor, borderTopWidth: 1, borderTopColor: lineColor })
      .named("home-shortcut-footer"))
  }
  const screen=UIScreen(
    UIScrollable(content.style({ width: "100%", maxWidth: 660, alignSelf: "center", minWidth: 0 })).style({ flexGrow: 1, flexShrink: 1,
      alignSelf: "stretch", minWidth: 0, minHeight: 0,
      px: gutter, pt: 23, pb: 22 }).named("page-scroll"),
    ...footer
  ).style({ bgColor: pageColor, justifyContent: "flex-start",
    pt: "comfort-top", pb: "comfort-bottom",
    pl: "safe-left", pr: "safe-right" }).named(name).onBack(onBack)
  if(["invite","pair-request","connection","cloud"].includes(name))sensitivePages.add(screen)
  return screen
}

function heading(text: string) {
  return wrappedText(text).style({ color: primaryText, fontSize: Math.min(sp(30),Math.floor(Math.max(320,device.width||360)/7)), lineHeight: Math.min(sp(37),Math.floor(Math.max(320,device.width||360)/5.5)), fontWeight: 700 })
}

function metadata(dilemma: Dilemma) {
  if (isGeneratedDilemma(dilemma)) return caption("Создано ИИ · " + categoryTitles[dilemma.category])
  return wrappedText(categoryTitles[dilemma.category] + " · Дилемма №" + dilemma.id)
    .style({ color: accentText, fontSize:sp(16), fontWeight: 600 })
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
  featured:{confirm:"Выйти на главную",discard:"discard-featured"},
  category: { confirm: "Вернуться к категориям", discard: "discard-and-return-to-categories" },
  random: { confirm: "Вернуться к случайной дилемме", discard: "discard-and-return-to-offline" },
  collection: { confirm: "Вернуться к подборке", discard: "discard-and-return-to-collection" },
  record: { confirm: "Вернуться к записи", discard: "discard-and-return" },
  online: { confirm: "Вернуться к выбору вопроса", discard: "discard-and-return-online" },
  generated: { confirm: "Вернуться к выбору вопроса", discard: "discard-and-return-online" },
}

type PassageSource =
  | {kind:"featured";prior?:CompletedPassage}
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
  return wrappedText(text).style({ color: danger, fontSize: sp(17) })
}

function draftField(name: string, placeholder: string, value: string, update: (text: string) => void) {
  const message = signal("")
  let storedValue = value
  const input = UITextArea().style({
    minHeight: 116, maxHeight: 200, minWidth: 0, alignSelf: "stretch", px: 12, py: 12, fontSize:sp(19),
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
    content: UIColumn(...(name==="dialogue-input"||name==="classic-input"?[caption("Твой ответ")]:name==="story-chat-input"?[caption("Твой вопрос")]:name==="story-input"?[caption("Твоё действие")]:[]),input, UIColumn(() => message.value ? [validationText(message.value)] : []))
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
    access: "Личный код отклонён. Проверь подключение в настройках ИИ.",
    network: "Связь прервалась. Можно повторить запрос или завершить обсуждение.",
    get daily(){return dailyReset()},
    limited: "Слишком много запросов. Попробуй немного позже.",
    expired: "Срок диалога истёк. Начни заново с исходного аргумента. Набранная реплика останется в поле.",
    service: "Модель пока недоступна. Попробуй ещё раз или вернись к аргументу.",
    unconfigured: "Чат с ИИ недоступен в этой сборке.",
    timeout: "Модель не успела ответить. Можно повторить запрос или завершить обсуждение.",
    busy:"Модель сейчас занята. Попробуй позже.",invalid:"Обратная связь недоступна. Не удалось разобрать ответ модели.",
    offline:"Нет сети. Подключись к интернету.",
    interrupted: "Запрос прерван. Можно отправить его снова.",
  }

  function bubble(message: DialogueMessage, index: number) {
    return chatBubble(message.role==="user"?"Ты":"ИИ",message.text,"dialogue-message-"+index)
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
      if (waiting.value) return [body("ИИ обдумывает ответ… Это может занять до минуты.").named("review-waiting")]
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
        caption("Ответов ИИ · " + turns + " из " + maxDialogueReplies),
        ...(!composing.value ? [
          caption("Можно вставить в поле и изменить"),
          action("Объяснить проще","suggest-simple",()=>field.suggest("Объясни последнюю мысль проще, на примере.")).style({minHeight:48,py:10}),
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
  const field = draftField("reasoning-input", "Для меня важно…", session.reasoning,
    text => { session.reasoning = text })
  const screen = passagePage("reasoning", UIColumn(
    intro("Почему ты так решил?", "Объясни свой выбор хотя бы одной фразой."),
    textBlock("Твой выбор · " + positionLabel(position), positionText(dilemma, position)),
    section("Твоя мысль"),field.content,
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
    caption(side.hint),caption("Аргумент за другую сторону · можно пропустить"),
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
  const previous=session.source.kind==="featured"?session.source.prior:undefined
  if(result.value.outcome!=="invalid"&&(session.source.kind==="featured"||featured.value.d.id===dilemma.id))featured.value=pickHome(dilemma.id)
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
    ...(previous&&result.value.outcome!=="invalid"?[textBlock("В прошлый раз",positionText(dilemma,previous.finalPosition)),action("Сравнить ответы","compare-featured",()=>comparePair({kind:"dilemma",item:dilemma},previous,completed))]:[]),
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
    bgColor: dangerBg, borderColor:danger, $pressed: {opacity:0.7},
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
    dropComparison(id)
    forgetReferences(id)
    featured.value=pickHome()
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
    body(paragraphs(dilemmaContext(dilemma))),
    ...listen([dilemma.title,dilemmaContext(dilemma),dilemma.positionA,dilemma.positionB].join(". ")),
    textBlock("Исходная позиция · " + positionLabel(entry.initialPosition), positionText(dilemma, entry.initialPosition)),
    textBlock("Итоговая позиция · " + positionLabel(entry.finalPosition), positionText(dilemma, entry.finalPosition)),
    ...(comparison ? [body(comparison)] : []),
    textBlock("Твоё рассуждение", entry.reasoning, "record-reasoning"),
    textBlock("Аргумент за другую сторону", entry.skippedOtherSide
      ? "Шаг пропущен" : entry.otherSideArgument ?? "", "record-argument"),
    ...(entry.principleBoundary ? [UIColumn(
      heading("Граница принципа").style({ fontSize:sp(22) }),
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
          heading("Дилеммы").style({ fontSize:sp(22) }),
          ...dilemmaGroups.map(group => {
            const snapshot = personalityMemory.getAll().find(entry => entry.dilemmaId === group.id)?.generatedDilemma
            const dilemma = resolveDilemma(group.id, snapshot)
            return dilemma ? action(infoCard((snapshot ? "Создано ИИ · " : "") + dilemma.title, body("Попыток: " + group.count),
              completionTime(group.lastAnsweredAt)), "changes-dilemma-" + group.id,
              () => openQuestionTimeline({ kind: "dilemma", item: dilemma })) : null
          }),
        ]),
        ...(classicGroups.length === 0 ? [] : [
          heading("Популярные дилеммы").style({ fontSize:sp(22) }),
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
      return count === 1 ? [...rows, body(nextComparison)] : [action("Сравнить две попытки","compare-select",()=>choosePair(question,question.kind==="dilemma"?orderedPassages:orderedAnswers)),...rows]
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

function openMirror(replace=false) {
  const narrative=storyStats()
  const classicsCount = signal(classicMemory.getAll().length)
  const profile = signal(buildPersonalityProfile(personalityMemory.getAll()))
  const completedStories=signal(summary(stories.all()).complete)
  const screen=page("mirror", UIColumn(
    heading("Обо мне"),
    UIColumn(()=>{void profile.value;const p=currentPortrait()
      return p.insights.length?[section("Что я замечаю в своих ответах"),...profileContent().slice(1,2)]:[section("Что я замечаю в своих ответах"),caption("Начни с вопроса и запиши свой довод. Здесь можно будет проверить, какие решения повторяются.")]
    }).style({gap:12}),
    action("История дилемм", "open-history", openHistory),
    UIColumn(()=>{void profile.value;return profileContent().slice(currentPortrait().insights.length?2:0)}).style({gap:12}),
    section("Все результаты · Моя статистика"),
    UIColumn(() => [
      body("Всего ответов · "+(profile.value.completedCount+classicsCount.value)+"\nПройдено историй · "+completedStories.value),
      wrappedText("Завершено дилемм: " + profile.value.completedCount)
        .style({ color: primaryText, fontSize:sp(19), fontWeight: 700 }),
      caption("Ответов на популярные дилеммы: " + classicsCount.value).named("classic-count"),
      ...(Object.values(profile.value.history).some(attempts => attempts[0].generatedDilemma) ? [
        caption("Прохождений дилемм, созданных ИИ: " + Object.values(profile.value.history)
          .filter(attempts => attempts[0].generatedDilemma).reduce((sum, attempts) => sum + attempts.length, 0)),
      ] : []),
      wrappedText("Пересмотров позиции: " + profile.value.revisions)
        .style({ color: mutedColor, fontSize:sp(16) }),
    ]).style({ gap: 7, p: 16, borderRadius: surfaceRadius, bgColor: softAccent }),
    UIColumn(()=>{void profile.value;const m=metrics(personalityMemory.getAll(),classicMemory.getAll(),stories.all())
      return [caption("Уникальных вопросов · "+m.unique+"\nПовторных ответов · "+m.repeats+"\nСмен позиции между попытками · "+m.between+"\nВ число дилемм уже включены вопросы ИИ. Истории считаются отдельно.")] }),
    action("Ответы на популярные дилеммы", "mirror-classics", openClassicAnswers),
    action("Как менялись мои ответы", "open-answer-changes", openAnswerChanges),
    narrative.block,
    UIColumn(()=>!profile.value.completedCount&&!classicsCount.value?[action("Выбрать первый вопрос","mirror-begin",openOffline,true)]:[]),
    UIColumn(()=>{
      if(!config().enabled)return []; const current=currentPortrait();const counts=categories.map(k=>({label:categoryTitles[k],n:current.latest.filter(p=>p.category===k).length})).filter(c=>c.n).sort((a,b)=>b.n-a.n)
      return counts.length?[section("Разные вопросы по темам"),...counts.slice(0,3).map(c=>UIColumn(body(c.label+" · "+c.n),UIColumn().style({height:6,borderRadius:3,bgColor:accentText,width:(100*c.n/counts[0].n+"%") as `${number}%`})).style({gap:6}))]:[caption("Начни с вопроса на главной. Здесь ты увидишь, какие темы чаще выбираешь.")]
    }).style({gap:8}),
    UIColumn(() => {void profile.value;const observations=mirrorObservations(currentPortrait().profile).filter(t=>t.includes("исходный выбор")); return observations.length?[section("Как я принимаю решения"),...observations.map((text, index) => body(text).named("mirror-observation-" + index))]:[]}).style({ gap: 16 })
  ).style({ gap: 16 }),{tab:2}).onOpen(() => {
    completedStories.value=summary(stories.all()).complete
    narrative.refresh()
    classicsCount.value = classicMemory.getAll().length
    profile.value = buildPersonalityProfile(personalityMemory.getAll())
  })
  if(replace)Router.replace(screen,transition)
  else Router.push(screen,transition)
}

function openOutcome(dilemma: Dilemma, initial: Position, session: PassageFlow, otherSide: OtherSideAnswer) {
  function finish(decision: FinalDecision) {
    const completed = session.complete(decision, otherSide)
    if (!completed) return

    confirmCompletion(dilemma, session, completed)
  }

  const opposite = oppositePosition(initial)
  Router.push(passagePage("outcome", UIColumn(
    intro("Ты изменил своё мнение?", "Сравни оба варианта и выбери, какой тебе ближе сейчас."),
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
    UIColumn(caption(dilemma.title), heading("Посмотри с другой стороны")).style({ gap: 5 }),
    textBlock("Возражение к позиции " + positionLabel(position), counterargumentFor(dilemma, position))
      .style({ pl: 14, py: 8, borderLeftWidth: 3, borderLeftColor: accentColor }),
    textBlock("Твой выбор · " + positionLabel(position), positionText(dilemma, position)),
    ...listen(counterargumentFor(dilemma,position)),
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
  const letter = UIColumn(heading(positionLabel(position)).style({ fontSize: sp(18), lineHeight:sp(24), textAlign: "center" }))
    .style({ width: sp(32), minHeight: sp(32), flexShrink: 0, justifyContent: "center", alignItems: "center",
      bgColor: softAccent, borderRadius: 9 })
  const description = body(positionText(dilemma, position)).style({
    width: 0, flexGrow: 1, flexShrink: 1, flexBase: 0, minWidth: 0 })
  const row = UIRow(letter, description).style({ width: "100%", gap: 10, alignItems: "center" })
  return action(UIColumn(row).style({ width: "100%", flexShrink: 1, minWidth: 0 }), "choose-" + position, onTap)
    .style({ minHeight: 56, alignSelf: "stretch", py: 16, px: 12 })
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
    body(paragraphs(dilemmaContext(dilemma))),
    ...listen([dilemma.title,dilemmaContext(dilemma),dilemma.positionA,dilemma.positionB].join(". ")),
    positionCard(dilemma, "A", () => pick("A")),
    positionCard(dilemma, "B", () => pick("B")),
    ...(source.kind==="featured"&&source.prior?[action("Показать прошлый ответ","prior-answer",()=>openPassageRecord(source.prior.id,()=>{}))]:[]),
    ...(regenerate && isGeneratedDilemma(dilemma) ? [action("Другая дилемма", "ai-regenerate", regenerate),
      saveGeneratedAction(dilemma)] : []),
  ).style({ gap: 12 }), source, 1, { hasDraft: () => hasPassageDraft(session) })
  if (replace) Router.replace(screen, transition)
  else Router.push(screen, transition)
}

function openCategories() {
  Router.push(page("categories", UIColumn(
    heading("Категории"),
    ...categories.map((category,i)=>menuRow([UIImage(assetIcon("lucide:user-round")),UIImage(assetIcon("lucide:scale")),
      UIImage(assetIcon("lucide:compass")),UIImage(assetIcon("lucide:feather")),UIImage(assetIcon("lucide:book-open")),
      UIImage(assetIcon("lucide:lightbulb")),UIImage(assetIcon("lucide:landmark"))][i],categoryTitles[category],categoryDescriptions[category],
      "open-"+category,()=>openDilemma(category)))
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
    intro("Выбрать вопрос", "Готовые вопросы можно читать без интернета."),
    UIColumn(() => {
      // Rebuild the card to remeasure its title on native Android when it changes.
      const current = dilemma.value
      return [action(UIColumn(heading("Случайная дилемма").style({ color: onAccent, fontSize: 21 }),
        caption(current.title).style({ color: onAccent }).named("random-dilemma-title")).style({ gap: 4 }), "open-random",
      () => startDilemma(current, { kind: "random", onReturn: () => {
        dilemma.value = nextRandomDilemma()
      } }), true)]
    }),
    action(infoCard("Категории", caption("Выбери тему, над которой хочешь подумать")),
      "open-categories", openCategories),
    action(infoCard("Популярные дилеммы", caption("Классические мысленные эксперименты со свободным ответом")),
      "open-classics", openClassics),
    action("Поиск по всем вопросам","catalog-search",searchCatalogue),
    action("Сохранённые вопросы","catalog-saved",()=>openGeneratedLibrary()),
    action("Создать вопрос с ИИ","catalog-ai",openCreateDilemma)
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
    dropComparison(id)
    onRemoved(result.persistence === "session-only"
      ? "Ответ удалён в текущем сеансе и может вернуться после перезапуска."
      : "Ответ удалён.")
    popScreen()
  }

  function answerContent(answer: ClassicAnswer, label?: string) {
    return UIColumn(
      ...(label ? [UIColumn(heading(label).style({ fontSize:sp(22) }), completionTime(answer.completedAt))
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
    wrappedText(title).style({ color: primaryText, fontSize:sp(20), fontWeight: 700 }),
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
      caption("Дополнение · можно оставить пустым"),field.content,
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
      infoCard(experiment.title, caption(experiment.description)),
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
    fontSize:sp(17), minHeight: 50, minWidth: 0, px: 12, py: 10, borderWidth: 1, borderColor: lineColor,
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

function searchCatalogue(){
  Router.push(searchList("Все вопросы","catalog-search",[
    ...dilemmas.map(d=>({keywords:[d.title,d.question,categoryTitles[d.category],categoryDescriptions[d.category],d.category==="EXISTENCE"?"смысл жизни":""].join(" "),
      render:()=>action(infoCard(d.title,caption(categoryTitles[d.category])),"find-"+d.id,()=>startDilemma(d,{kind:"category"}))})),
    ...classicExperiments.map(c=>({keywords:[c.title,c.question,c.description,c.situation].join(" "),
      render:()=>action(infoCard(c.title,caption(c.description)),"find-"+c.id,()=>openClassicExperiment(c))}))
  ]),transition)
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
    fontSize:sp(16), minHeight: 50, minWidth: 0, px: 12, py: 10, keyboardShrink: true,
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

function confirmDisconnect(name:string,label:string,hint:string,confirm:()=>void){
  return deleteAction(label,name,()=>Router.push(page("disconnect",UIColumn(
    intro(label+"?",hint+" Ответы и истории останутся на телефоне."),
    action("Оставить подключение","keep-access",popScreen,true),
    deleteAction(label,"confirm-disconnect",()=>{popScreen();confirm()})
  ).style({gap:14})),transition))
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
    fontSize:sp(17),minHeight:54,px:12,py:10,bgColor:surfaceColor,color:primaryText,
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
    caption("Для создания дилеммы отправляются тема и глубина. Сводка и недавние ИИ-вопросы передаются при выборе персонального подбора с твоего согласия."),
    UIColumn(()=>!consent.value ? [
      action("Продолжить","cloud-consent",()=>{consent.value=true},true),
      action("Отказаться","cloud-decline",popScreen)
    ] : authorized.value ? [
      body(connectionLabel()),
      action("Использовать облако","cloud-use",connect,true),
      action("Проверить подключение","cloud-status",()=>void perform(cloudStatus)),
      confirmDisconnect("cloud-revoke","Отключить облачный доступ","Для следующего подключения понадобится новое приглашение.",()=>void perform(revokeCloud))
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
    fontSize:sp(17), minHeight: 52, minWidth: 0, px: 12, py: 10, keyboardShrink: true,
  })
  const server = UIInput().named("code-server").style({
    placeholder: "Имя сервера", placeholderColor: mutedColor, fontSize:sp(15),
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
        confirmDisconnect("pair-clear","Забыть код","Чтобы подключиться снова, понадобится код сервера.",()=>{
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

function openGeneratedLibrary(record?:GeneratedDilemma) {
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
      metadata(dilemma), heading(dilemma.title), completionTime(dilemma.createdAt), body(dilemmaContext(dilemma)),
      action("Открыть дилемму", "ai-bookmark-open", () => startDilemma(dilemma, { kind: "generated" }), true),
      action("Убрать из сохранённых", "ai-bookmark-remove", () => remove(dilemma)),
    ).style({ gap: 12 })), transition)
  }
  if(record)return openSaved(record)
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
    get daily(){return dailyReset()},
    limited: "Сервер занят или достигнут лимит. Попробуй немного позже.",
    network: "Сейчас не удаётся связаться с ИИ.",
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
    if(!prefs.reduce)animate()
    // Include recent topics only after the explicit personalized-generation preview.
    const candidates = options.mode==="personalized"&&config().enabled
      ? currentPortrait().ordered.flatMap(entry=>entry.generatedDilemma?[entry.generatedDilemma]:[]) : []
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
      // Unsaved topics remain in this screen only.
      startDilemma(result.dilemma, { kind: "generated" }, true, () => openGenerationRequest(options, true))
    } else status.value = result.kind
  }
  const screen = page("ai-generation-request", UIColumn(
    UIColumn(() => status.value === "waiting" ? [
      heading("Создаём дилемму"),
      caption("ИИ подбирает ситуацию с двумя обоснованными решениями."),
      wrappedText(pulse.value).style({ fontSize:sp(24), color: accentText }),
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

function openCreateDilemma(chooseTopic=false,seed="") {
  const difficulty = signal<GenerationDepth>("mixed")
  const showDepth = signal(false)
  function surprise() { openGenerationRequest({ mode: "surprise", difficulty: difficulty.value }) }
  function topic() {
    let draft=seed
    const field = draftField("ai-custom-topic", "Например, свобода воли", seed, text=>draft=text)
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
    ).style({ gap: 10 }),{hasDraft:()=>hasDraftText(draft),beforeHome:field.leave,onBack:()=>{
      field.leave()
      if(hasDraftText(draft))confirmDraftExit("Выйти без темы","discard-ai-topic",()=>Router.pop(-2,transition))
      else popScreen()
    }}).onOpen(field.restore), transition)
  }
  function personalized() {
    const summary = personalizationSummary(currentPortrait().ordered, personalTurn)
    Router.push(page("ai-personalization", UIColumn(
      intro("Для меня", "Сервер получит сводку без текстов ответов: число прохождений и пересмотров, редко выбранные категории и повторяющиеся принципы. Для проверки повторов отправим также названия и вопросы до десяти учтённых ИИ-дилемм."),
      ...(summary.strategy ? [action("Разрешить и создать", "ai-consent", () => {
        openGenerationRequest({ mode: "personalized", difficulty: difficulty.value, personalization: summary }, true)
      }, true)] : [caption("Чтобы подобрать вопрос лично для тебя, ответь на три разные дилеммы.")]),
      action("Создать без персонализации", "ai-no-consent", () =>
        openGenerationRequest({ mode: "surprise", difficulty: difficulty.value }, true)),
    ).style({ gap: 12 })), transition)
  }
  if(chooseTopic)return topic()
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
      return [infoCard("Последствия",caption("Завершено историй: "+x.complete+" · Других вариантов: "+x.forks),
        caption("Принято решений: "+x.choices+" · Собственных: "+x.own),
        ...(x.themes?[caption("Частые темы · "+x.themes)]:[]))]
    }),action("Мои истории","mirror-stories",storyLibrary)
  ).style({gap:6})}
}
function storyHome(){
  const rows=signal(stories.all())
  storyScreen("home",[
    heading("Последствия"),UIColumn(artwork(true)),body("Ты решаешь, как поступит герой. ИИ пишет следующую главу с учётом твоего решения."),
    UIColumn(()=>{
      const s=rows.value.find(row=>!row.final)
      return s?[infoCard(storyTitle(s),caption("Глава "+Math.min(s.chapters.length||1,s.length)+" из "+s.length+" · "+storyDate(s))),
        action("Продолжить историю","story-resume",()=>readStory(s.id),true)]:
        [caption("Например, ты сохранил тайну друга. А если из-за этого обвинили другого?")]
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
    const p=personalizationSummary(currentPortrait().ordered)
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
    UIColumn(()=>[action(length.value===3?"Короткая · 3 главы · выбрано":"Короткая · 3 главы","story-short",()=>length.value=3),
      action(length.value===5?"Глубокая · 5 глав · выбрано":"Глубокая · 5 глав","story-long",()=>length.value=5)]),
    UIColumn(()=>[caption(notice.value+" получит тему, события, твои решения и аргументы. История сохраняется на телефоне. Не указывай личные данные."),
      caption("Обычно "+(length.value===3?"4 запроса":"6 запросов")+" к ИИ. Если сегодня не хватит запросов, продолжишь позже.")]),
    action("Удиви меня","story-surprise",surprise,true),
    action("Выбрать тему","story-topics",()=>storyScreen("themes",[heading("Выбрать тему"),
      ...storyThemes.map((t,i)=>action(t,"story-theme-"+i,()=>launch(t,t)))])),
    action("Своя тема","story-custom",custom),action("Для меня","story-personal",personal),
    action("Подключение ИИ","story-settings",openConnection)
  ],false,{},()=>{notice.value=provider()||"Выбранный сервер"})
}

function storyLabel(s:Story){return s.root===s.id?"Первая история":"Другой вариант · с главы "+(s.fork+1)}
function storyLibrary(){
  const rows=signal(stories.all())
  storyScreen("library",[heading("Мои истории"),
    UIColumn(()=>rows.value.length?rows.value.map(s=>{
      const forks=rows.value.filter(a=>a.root===s.id && a.id!==s.id).length
      return action(infoCard(storyTitle(s),caption(storyLabel(s)+" · "+storyDate(s)),
        caption(storyStatus[s.status]+" · "+s.decisions.length+" из "+s.length+
          (forks?" · Других вариантов: "+forks:""))),
        "story-item-"+s.id,()=>storyDetail(s.id))
    }):[body("Здесь появятся твои истории.")]),
    action("Начать историю","story-new",storySetup,true)
  ],false,{},()=>rows.value=stories.all())
}
function storyDetail(id:string){
  const row=signal(stories.get(id))
  function remove(){
    const s=row.value
    storyScreen("delete",[intro("Удалить историю?",s.id===s.root?"Все другие варианты этой истории тоже будут удалены.":"Первый вариант останется."),
      action("Оставить","story-keep",popScreen),deleteAction("Удалить","story-confirm-delete",()=>{
        const affected=stories.all().filter(x=>x.id===id||x.root===id)
        stories.remove(id)
        for(const x of affected)if(!stories.get(x.id))forgetReferences(x.id)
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
  storyScreen("past",[caption("Глава "+(i+1)+" из "+s.length),heading(c.title),body(c.change),body(paragraphs(c.narrative)),
    ...listen([c.title,c.change,c.narrative,c.question].join(" ")),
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
    storyScreen("final",[caption("Финал"),heading(storyTitle(s)),body(paragraphs(s.final.ending)),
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
    caption("Глава "+(i+1)+" из "+s.length),
    heading(c.title),body(c.change).style({color:accentText,fontWeight:600}),body(paragraphs(c.narrative)),
    ...listen([c.title,c.change,c.narrative,c.question].join(' ')),
    body(c.question).style({fontWeight:700,fontSize:sp(19)}),
    ...(s.note?[validationText(s.note)]:[]),
    UIColumn(()=>message.value?[validationText(message.value)]:[]),
    choice("a"),choice("b"),action("Предложить своё решение","story-own",()=>select("own")),
    UIColumn(()=>picked.value?[action("Продолжить с черновиком","story-edit",()=>storyChoice(id),true)]:[]),
    ...(i?[action("Прочитать предыдущую главу","story-previous",()=>pastChapter(s,i-1))]:[]),
    action("Сохранить и выйти","story-pause",()=>{pause();if(!stories.dirty())goHome()}).style({mt:14,bgColor:softAccent,borderWidth:0})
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
  const recipient=provider()
  function confirm(){
    if(locked)return
    if(provider()!==recipient){error.value="Получатель изменился. Открой выбор заново.";return}
    blur()
    if(pick==="own"&&!own.read("Опиши своё решение.",500))return
    if(s.draft.motive.length>700){error.value="Сократи аргумент до 700 символов.";return}
    const next=commitChoice(s,stories.get(s.root))
    if(next===s){error.value="Чтобы увидеть другой исход, выбери новое действие.";return}
    locked=true
    stories.save(next)
    // The chapter below will resume from the journal, never from captured text.
    popScreen()
  }
  storyScreen("choice",[heading("Твоё решение"),body(c.question),
    ...(pick==="own"?[own.content]:[body(c[pick])]),
    textBlock("Почему ты так поступишь?","Объяснение можно пропустить. Оно может повлиять на следующую главу."),
    why.content,UIColumn(()=>error.value?[validationText(error.value)]:[]),
    caption("Проверь выбор перед отправкой. Твоё решение и объяснение получит "+(recipient||"выбранный сервис после подключения")+"."),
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
    if(connected.value!==provider()){connected.value=provider();failure.value="Получатель изменился. Проверь подключение.";return}
    if(!provider()){failure.value="Сначала подключи ИИ.";return}
    const next:Story={...s,status:"pending",provider:provider()}
    if(!stories.save(next)){failure.value=stories.warning();return}
    waiting.value=true
    if(!prefs.reduce)pulse()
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
    ...listen([f.values,f.shift,f.cost,f.thought].filter(Boolean).join(" ")),
    textBlock("Что для тебя оказалось важным",f.values),
    ...(f.shift?[textBlock("Где изменился твой принцип",f.shift)]:[]),
    textBlock("Цена твоего выбора",f.cost),textBlock("Что стоит обдумать",f.thought),
    action("Обсудить мои решения","story-discuss",()=>storyChat(id),true),
    ...(s.root===id?[action("А что, если я поступил бы иначе?","story-fork",()=>chronicle(s,true))]:
      root?[action("Сравнить варианты","story-compare",()=>compareStories(root,s))]:[]),
    action("Посмотреть решения","story-decisions",()=>chronicle(s))
  ])
}
function compareStories(root:Story,s:Story){
  const i=s.fork
  const shared=root.decisions.filter((d,j)=>d.motive.trim() && d.motive===s.decisions[j].motive)
  storyScreen("compare",[intro("Если бы ты выбрал иначе","Глава "+(i+1)+" · Два возможных продолжения истории"),
    ...shared.map(d=>textBlock("Что осталось для тебя важным",d.motive)),
    ...[root,s].map((row,n)=>UIColumn(heading(n?"Другой вариант":"Первый вариант"),
      body(row.decisions[i].action),textBlock("Последствия",row.chapters[i+1]?.change||row.final.ending),
      ...(row.chapters[i+1]?[textBlock("Финал",row.final.ending)]:[]),
      textBlock("Что было важно",row.final.values),textBlock("Цена выбора",row.final.cost)).style({gap:10})),
    body("Что осталось для тебя важным в обеих версиях? Что удалось сохранить только в одной?")])
}
function storyChat(id:string,replace=false){
  const pending=signal<Story|null>(null)
  let s=stories.get(id),job:ReturnType<typeof storyRequest>
  const busy=signal(false),message=signal(""),server=signal(provider())
  let attempt:string|undefined
  const field=draftField("story-chat-input","Например, что я упустил?",s.question,question=>{
    if(s.question!==question)attempt=undefined
    s={...s,question}
    if(pending.value){if(question!==pending.value.turns.slice(-1)[0].question)pending.value={...pending.value,question};return}
    if(!stories.save(s))message.value=stories.warning()||"Сократи черновик перед выходом."
  })
  function close(){job?.stop();busy.value=false;field.leave()}
  async function send(){
    if(busy.value)return
    const question=field.read("Задай вопрос.",700)
    if(!question)return
    busy.value=true
    message.value=""
    const current=job=storyRequest(context(s,question),attempt??=newRequestId())
    const result=await current.run()
    if(current.closed())return
    if(typeof result==="object" && "reply" in result){
      const next={...s,question:s.question===question?"":s.question,turns:[...s.turns,{question,reply:result.reply}]}
      if(!stories.save(next)){
        busy.value=false
        pending.value=next
        message.value=caution
        return
      }
      s=next
      storyChat(id,true)
    }else{
      if(typeof result==="string"&&!result.includes("соединение")&&!result.includes("ожидания"))attempt=undefined
      message.value=typeof result==="string"?result:"Попробуй ещё раз."
      busy.value=false
    }
  }
  storyScreen("chat",[heading("Обсудить мои решения"),
    ...s.turns.flatMap(t=>[chatBubble("Ты",t.question),chatBubble("ИИ",t.reply)]),
    UIColumn(()=>[caption("Историю, разбор, выдержки и до четырёх последних пар реплик получит "+(server.value||"выбранный сервер")+".")]),
    field.content,UIColumn(()=>pending.value?[chatBubble("ИИ",pending.value.turns.slice(-1)[0].reply),validationText(caution),action("Повторить сохранение","story-chat-retry",()=>{if(stories.save(pending.value))storyChat(id,true)})]:busy.value?[caption("ИИ обдумывает ответ…")]:[
      ...(message.value?[validationText(message.value)]:[]),
      action("Отправить","story-chat-send",send,true),action("Подключение ИИ","story-chat-connect",openConnection)
    ]).style({gap:10})],replace,{onBack:()=>{close();popScreen()},beforeHome:close},()=>{server.value=provider();field.restore()})
}

const chats=talks(localStorage)
const config=()=>settings(localStorage)
const currentPortrait=()=>portrait(personalityMemory.getAll(),config())
const nowIso=()=>new Date().toISOString()
const caution="Не удалось записать изменения. Освободи место и повтори сохранение."
function stack(...children:any[]){return UIColumn(...children).style({gap:14})}
function openPage(id:string,children:any[],replace=false,options:PageOptions={},refresh=()=>{}){
  const screen=page(id,stack(...children),options).onOpen(refresh)
  if(replace)Router.replace(screen,transition)
  else Router.push(screen,transition)
}
function changeSettings(change:Partial<Settings>){
  try{
    const raw=JSON.stringify({...config(),...change})
    localStorage.setItem(profileKey,raw)
    return localStorage.getItem(profileKey)===raw
  }catch{return false}
}
function forgetReferences(id:string){
  const cfg=config()
  const keep=(value:string)=>!value.includes(JSON.stringify(id))
  changeSettings({excluded:cfg.excluded.filter(x=>x!==id),selected:cfg.selected.filter(x=>x!==id),
    later:cfg.later.filter(x=>x!==id),yes:cfg.yes.filter(keep),no:cfg.no.filter(keep)})
}
function toggle(list:string[],id:string){return list.includes(id)?list.filter(x=>x!==id):[...list,id]}
function errorText(k:string){
  return ({offline:"Нет сети. Подключись к интернету.",access:"Доступ истёк. Подключи ИИ заново.",limited:"Слишком много запросов. Попробуй позже.",daily:dailyReset(),
    unconfigured:"Сначала подключи ИИ.",network:"Ответ не пришёл. Проверь соединение. Текст остался в поле.",
    timeout:"Время ожидания истекло. Сервер мог закончить обработку.",service:"Сервер временно недоступен.",
    expired:"Сервер уже принял запрос, но ответ не дошёл. Новая отправка потратит ещё один запрос.",
    invalid:"Обратная связь недоступна. Не удалось разобрать ответ модели.",busy:"Модель занята. Попробуй позже."})[k]||"Не удалось получить ответ."
}
function openTalks(){
  const rev=signal(0)
  openPage("talks",[heading("Мои разговоры"),action("Новый разговор","talk-new",openOnline,true),
    UIColumn(()=>{void rev.value
      const rows=chats.all()
      return [...(chats.error()?[caption("Одну из записей не удалось прочитать.")]:[]),
        ...(rows.length?rows.map((c,i)=>action(infoCard(c.title,completionTime(c.updated),caption(c.closed?"Завершён":"Продолжить")),"talk-"+i,()=>openTalk(c))):[caption("Начни с мысли или вопроса. Беседа появится здесь.")])]
    }).style({gap:12})],false,{},()=>rev.value++)
}
function remember(text:string){
  const f=draftField("note-text","Твоя формулировка",text,()=>{})
  const warning=signal("")
  openPage("remember",[heading("Сохранить мысль"),caption("Только твоя формулировка появится в профиле. На статистику решений она не влияет."),f.content,
    UIColumn(()=>warning.value?[caption(warning.value)]:[]),action("Сохранить в профиле","note-save",()=>{
      const note=f.read("Сформулируй мысль.",700)
      if(note&&changeSettings({notes:[note,...config().notes]}))popScreen()
      else if(note)warning.value=caution
    },true),action("Отмена","note-cancel",popScreen)])
}
function openTalk(initial:Chat,replace=false,auto=false,ephemeral=false){
  const dirty=()=>!ephemeral&&chats.dirty(c.id)
  let c={...initial},inactive=false,epoch=0
  const busy=signal(false),warning=signal(""),menu=signal(false),more=signal(4),attach=signal(false)
  const detail=signal("")
  function save(){
    c={...c,updated:nowIso()}
    if(ephemeral)return true
    const ok=chats.save(c)
    warning.value=ok?"":caution
    return ok
  }
  const f=draftField("talk-input","Твой ответ",c.draft,v=>{if(c.draft!==v){c={...c,draft:v,requestId:undefined,closed:false};save()}})
  function leave(){inactive=true;epoch++;f.leave()}
  function finishPrivate(){
    leave()
    f.clearIfUnchanged(c.draft)
    c={...c,draft:"",summary:"",turns:[],title:"",requestId:undefined}
    detail.value=""
  }
  function back(){
    if(ephemeral){finishPrivate();popScreen();return}
    leave()
    if(dirty())confirmDraftExit("Выйти без сохранения","talk-discard",()=>{chats.discard(c.id);Router.pop(-2,transition)})
    else popScreen()
  }
  async function send(){
    if(busy.value||inactive)return
    if(c.turns.length>=150){warning.value="В этой беседе уже 150 ответов. Начни новый разговор.";return}
    const q=f.read("Напиши свою мысль.",3000)
    if(!q)return
    const input=talkInput(c,!ephemeral&&config().enabled&&config().share&&attach.value?detail.value:"")
    if(!c.requestId)c={...c,requestId:newRequestId()}
    input.requestId=c.requestId
    if(!save())return
    busy.value=true
    const n=++epoch
    const res=await requestArgumentReview(input,()=>inactive||n!==epoch)
    if(inactive||n!==epoch)return
    busy.value=false
    if(res.kind!=="success"){if(!["timeout","network","offline"].includes(res.kind)){c={...c,requestId:undefined};save()}warning.value=errorText(res.kind);return}
    const turns=[...c.turns,{question:q,reply:res.reply.text}]
    c={...c,requestId:undefined,turns,summary:digest(turns),draft:c.draft===q?"":c.draft,closed:false}
    save()
    openTalk(c,true,false,ephemeral)
  }
  function rename(){
    const t=draftField("rename-text","Название",c.title,()=>{})
    openPage("rename",[heading("Название разговора"),t.content,action("Готово","rename-ok",()=>{
      const title=t.read("Напиши название.",100)
      if(title){c={...c,title};save();popScreen()}
    },true)])
  }
  function remove(){
    const err=signal("")
    openPage("delete-talk",[heading("Удалить разговор?"),caption("Все реплики и черновик исчезнут с этого устройства."),UIColumn(()=>err.value?[caption(err.value)]:[]),
      action("Отмена","talk-cancel",popScreen),deleteAction("Удалить","talk-delete-yes",()=>{
        if(chats.remove(c.id)){forgetReferences(c.id);Router.pop(-2,transition)}
        else err.value=caution
      })])
  }
  const last=c.turns[c.turns.length-1]
  function refresh(){
    if(inactive)busy.value=false
    inactive=false;f.restore()
    detail.value=!ephemeral&&config().share&&config().enabled?[...config().notes,...currentPortrait().insights.filter(x=>config().yes.includes(x.id)).map(x=>x.description)].slice(0,2).join("\n").slice(0,550):""
    if(dirty())warning.value=caution
  }
  openPage("talk",[UIColumn(()=>[heading(c.title),completionTime(c.updated)]),
    UIColumn(()=>[...(c.turns.length>more.value?[action("Показать предыдущие","talk-more",()=>more.value+=8)]:[]),
      ...c.turns.slice(-more.value).flatMap((t,i)=>[chatBubble("Ты",t.question),chatBubble("ИИ",t.reply,"talk-reply-"+i)])]).style({gap:12}),
    f.content,UIColumn(()=>[caption((ephemeral?"Приватный разговор. ":"")+(provider()||"Сервер")+" получит текущую реплику, тему, выдержки из этой беседы и последние сообщения.")]),
    UIColumn(()=>busy.value?[caption("ИИ обдумывает ответ…"),action("Остановить","talk-stop",()=>{inactive=true;epoch++;openTalk(c,true,false,ephemeral)})]:[
      ...(warning.value?[validationText(warning.value)]:[]),
      ...(dirty()?[action("Повторить сохранение","talk-retry-save",()=>{if(save())openTalk(c,true)},true)]:[
        ...(detail.value?[caption("По желанию можно приложить только этот текст к следующей реплике.\n"+detail.value),action(attach.value?"Не прикладывать":"Приложить к сообщению","talk-share",()=>{attach.value=!attach.value;c={...c,requestId:undefined}})]:[]),
        action("Отправить","talk-send",send,true)]),
      action("Подсказки и действия","talk-menu",()=>menu.value=!menu.value),
      ...(menu.value?["Приведи пример","Возрази мне","Объясни проще","Подведи итог"].map((x,i)=>action(x,"talk-tool-"+i,()=>f.suggest(x))):[]),
      ...(!ephemeral&&last?[action("Создать дилемму по теме","talk-create",()=>openCreateDilemma(true,c.turns[0].question.slice(0,200))),
        ...(config().enabled?[action("Сохранить мысль в профиле","talk-note",()=>remember(last.question))]:[])]:[]),
      action("Подключение ИИ","talk-connect",openConnection),
      ...(ephemeral?[action("Завершить приватный разговор","talk-end",back)]:[
      action("Переименовать","talk-rename",rename),
      action("Завершить разговор","talk-end",()=>{f.leave();c={...c,closed:true};if(save())popScreen()}),
      deleteAction("Удалить разговор","talk-delete",remove)])
    ]).style({gap:10})],replace,{beforeHome:ephemeral?finishPrivate:leave,onBack:back,hasDraft:dirty,discardHome:()=>chats.discard(c.id)},refresh)
  if(auto)setTimeout(()=>{if(!inactive&&epoch===0)void send()},60)
}
function openOnline() {
  const paired=signal(connectionLabel()),rev=signal(0)
  let draft=""
  const f=draftField("thought","Напиши свою мысль или вопрос…","",v=>draft=v)
  function start(ephemeral=false){
    const text=f.read("Напиши хотя бы одну мысль.",3000)
    if(!text)return
    const c:Chat={id:newCompletionIdentity().id,title:text.trim().replace(/\s+/g," ").slice(0,68),updated:nowIso(),draft:text,summary:"",turns:[],closed:false}
    let confirmed=false
    openPage("talk-preview",[heading(ephemeral?"Приватный разговор":"Начать разговор?"),
      ...(ephemeral?[body("Этот разговор не будет добавлен в историю и не повлияет на твой профиль"),
        caption("При выходе переписка исчезнет. Выбранный сервер всё равно получит текст и контекст этой беседы для обработки. Личную память не прикладываем.")]:[]),caption("Получатель · "+(provider()||"подключённый сервер")),
      body(text),caption("Отправим эту мысль. При продолжении — тему, краткие выдержки из этой беседы и последние реплики. Другие разговоры и история остаются на устройстве."),
      action("Отправить и начать","talk-confirm",()=>{if(confirmed)return
        confirmed=true
        if(ephemeral)c.title="Приватный разговор"
        else chats.save(c)
        f.clearIfUnchanged(text)
        openTalk(c,true,true,ephemeral)
      },true)])
  }
  openPage("online",[heading("Обсудить с ИИ"),body("О чём ты сегодня задумался?"),f.content,
    action("Начать разговор","talk-start",()=>start(),true),
    action("Приватный разговор","talk-private",()=>start(true)),
    UIColumn(()=>{void rev.value;const last=chats.resume();return last?[action("Продолжить разговор","talk-resume",()=>openTalk(last))]:[]}),
    UIColumn(()=>paired.value==="Нет подключения"?[caption("Чтобы получить ответ, сначала подключи ИИ."),action("Подключить ИИ","connect-now",openConnection)]:[]),
    section("Или выбери другой формат"),
    action("Создать дилемму","online-create-ai",()=>openCreateDilemma()),
    action("Обсудить готовый вопрос","online-dilemmas",()=>openOnlineQuestions("dilemma")),
    action("Обсудить мысленный эксперимент","online-classics",()=>openOnlineQuestions("classic")),
    action("Пройти историю","online-stories",storyHome),
    action("Мои разговоры","talk-list",openTalks),
    UIColumn(()=>[action(infoCard("Подключение ИИ",caption(paired.value)),"open-connection",openConnection)])],
    false,{hasDraft:()=>!!draft.trim(),beforeHome:f.leave,onBack:()=>{f.leave();if(draft.trim())confirmDraftExit("Выйти без текста","discard-talk",()=>Router.pop(-2,transition));else popScreen()}},
    ()=>{paired.value=connectionLabel();rev.value++;f.restore()})
}

function evidence(item:Insight){
  const revision=signal(0),msg=signal("")
  openPage("evidence",[heading("Почему такой вывод?"),UIColumn(()=>{
    void revision.value
    const cfg=config(),p=currentPortrait()
    const proof=new Set(item.evidenceIds)
    const rows=p.ordered.filter(e=>proof.has(e.id))
    if(rows.length!==item.sampleSize)return [caption("Набор ответов изменился. Вернись в профиль, чтобы увидеть новый вывод.")]
    function vote(yes:boolean){
      const omit=(list:string[])=>list.filter(id=>id!==item.id)
      const ok=changeSettings({yes:[...omit(cfg.yes),...(yes?[item.id]:[])],no:[...omit(cfg.no),...(yes?[]:[item.id])]})
      msg.value=ok?yes?"Учтём этот вывод при подборе.":"Скрыли вывод. Фактические счётчики не изменились.":caution
      revision.value++
    }
    return [body(item.description),caption(item.level+" · ответов "+item.sampleSize+"\n"+item.period.map(t=>displayDate(t)).join(" — ")),
      caption("Здесь видны решения в конкретных ситуациях. Они не объясняют мотив. Для сравнения принципов учитывается последнее решение по каждому вопросу."),
      action("Это похоже на меня","evidence-yes",()=>vote(true)),action("Я не согласен","evidence-no",()=>vote(false)),
      ...(msg.value?[caption(msg.value)]:[]),...rows.flatMap((e,i)=>{
        const d=resolveDilemma(e.dilemmaId,e.generatedDilemma)
        return [action(infoCard(d.title,completionTime(e.completedAt),body(positionText(d,e.finalPosition))),"evidence-row-"+i,()=>openPassageRecord(e.id,()=>{})),
          action("Не учитывать этот ответ","exclude-"+i,()=>{if(!changeSettings({excluded:toggle(cfg.excluded,e.id)}))msg.value=caution;else featured.value=pickHome();revision.value++})]
      })]
  }).style({gap:12})],false,{},()=>revision.value++)
}
function profileContent(){
  const cfg=config(),p=currentPortrait()
  if(!cfg.enabled)return [caption("Персональные наблюдения отключены."),action("Мои данные","mirror-data",()=>myData())]
  const top=p.insights[0]
  if(!top&&!cfg.notes.length)return []
  function card(i:Insight,n:number){
    return stack(section(i.title),body(i.description),action("Почему такой вывод?","evidence-"+n,()=>evidence(i)))
  }
  return [section("Что я замечаю в своих ответах"),...(top?[card(top,0)]:[]),
    ...cfg.notes.flatMap((text,i)=>[textBlock("Моя мысль",text),action("Убрать мысль","note-remove-"+i,()=>{
      if(changeSettings({notes:cfg.notes.filter((_,k)=>k!==i)}))openMirror(true)
    })]),...["Как я принимаю решения","Что изменилось","Мои темы"].flatMap((title,group)=>{
      const list=p.insights.slice(1).filter(i=>(i.type==="topic"?2:["revision","trend"].includes(i.type)?1:0)===group)
      return list.length?[...(list[0].title===title?[]:[section(title)]),...list.map(i=>card(i,p.insights.indexOf(i)))]:[]
    }),action("Настроить профиль","mirror-data",()=>myData())]
}
type Attempt=CompletedPassage|ClassicAnswer
function argument(e:Attempt){
  if("answer" in e)return e.answer+(e.addition?"\nДополнение\n"+e.addition:"")
  const d=resolveDilemma(e.dilemmaId,e.generatedDilemma)
  return "Исходная позиция · "+positionText(d,e.initialPosition)+"\n"+e.reasoning+"\nИтог · "+positionText(d,e.finalPosition)
}
const comparisonKey="paradox.comparisons.v1"
function comparisons(){
  try{return JSON.parse(localStorage.getItem(comparisonKey)||"[]") as {ids:string[];text:string}[]}catch{return []}
}
function dropComparison(id:string){
  try{localStorage.setItem(comparisonKey,JSON.stringify(comparisons().filter(x=>!x.ids.includes(id))))}catch{}
}
function comparePair(q:TimelineQuestion,one:Attempt,two:Attempt){
  const pair=chronologicalAttempts([one,two]),ids=pair.map(x=>x.id)
  const cached=comparisons().find(x=>x.ids.join()===ids.join())
  const result=signal(cached?.text||""),warning=signal(""),waiting=signal(false)
  let inactive=false
  const memory=JSON.stringify(pair.map(e=>({date:date(e.completedAt).format("D MMMM YYYY, HH:mm","ru"),argument:argument(e)})))
  function cache(){
    try{
      const data=JSON.stringify([{ids,text:result.value},...comparisons().filter(x=>x.ids.join()!==ids.join())].slice(0,100))
      localStorage.setItem(comparisonKey,data)
      warning.value=localStorage.getItem(comparisonKey)===data?"":caution
    }catch{warning.value=caution}
  }
  async function send(){
    if(waiting.value)return
    if(memory.length>7000){warning.value="Эта пара слишком длинная для ИИ. Полные тексты доступны выше.";return}
    waiting.value=true
    const r=await requestArgumentReview({mode:"compare",memory,question:q.item.question,messages:[{role:"user",text:"Сравни мои аргументы."}]},()=>inactive)
    if(inactive)return
    if(r.kind==="success"){result.value=r.reply.text;cache()}
    else warning.value=errorText(r.kind)
    waiting.value=false
  }
  openPage("comparison",[heading(q.item.title),body(q.item.question),
    ...pair.map(e=>textBlock(date(e.completedAt).format("D MMMM YYYY, HH:mm","ru"),argument(e))),
    UIColumn(()=>[...(warning.value?[caption(warning.value)]:[]),...(result.value?[textBlock("Разбор ИИ",result.value),
      ...(warning.value?[action("Повторить сохранение","compare-retry",cache)]:[])]:waiting.value?[caption("Сравниваем доводы…")]:
      [caption("Получатель · "+(provider()||"выбранный сервер")+". Отправим вопрос и только два показанных ответа с датами."),
       action("Сравнить мои аргументы с ИИ","compare-ai",send,true),action("Подключение ИИ","compare-connect",openConnection)])]).style({gap:12})],
    false,{onBack:()=>{inactive=true;popScreen()},beforeHome:()=>{inactive=true}})
}
function choosePair(q:TimelineQuestion,rows:Attempt[]){
  const first=signal(-1)
  openPage("choose-pair",[heading("Сравнить ответы"),UIColumn(()=>[caption(first.value===-1?"Выбери первый ответ.":"Теперь выбери второй ответ."),
    ...rows.map((e,i)=>action(infoCard("Попытка "+(i+1),completionTime(e.completedAt),caption(reasoningPreview("answer" in e?e.answer:e.reasoning))),"pair-"+i,()=>{
      if(first.value===i)first.value=-1
      else if(first.value===-1)first.value=i
      else comparePair(q,rows[first.value],e)
    },first.value===i))]).style({gap:12})])
}

function myData(replace=false,notice=""){
  const cfg=config(),msg=signal(notice),busy=signal(false)
  const rows=personalityMemory.getAll()
  function update(patch:Partial<Settings>){
    if(patch.enabled===false)patch.share=false
    if(changeSettings(patch)){
      if("enabled" in patch||"home" in patch||"reset" in patch||"excluded" in patch)featured.value=pickHome()
      myData(true)
    }else msg.value=caution
  }
  const option=(k:"enabled"|"home"|"share"|"stories",label:string)=>action(label+" · "+(cfg[k]?"да":"нет"),"data-"+k,()=>update({[k]:!cfg[k]}))
  let size="Не удалось проверить сохранённые данные."
  try{size="Объём данных для копии · "+Math.ceil(bytes(JSON.stringify(snapshot(localStorage)))/1024)+" КБ"}catch{}
  let active=true
  async function file(mode:string,raw="",status=msg){
    if(busy.value)return
    if(typeof Service==="undefined"||!Service.isSupported("paradox.files")){status.value="Выбор файла доступен в Android-приложении.";return}
    busy.value=true
    status.value="Подготовка файла…"
    const service=Service("paradox.files")
    try{
      if(stories.warning()||[personalityMemory,classicMemory,generatedLibrary].some(x=>x.persistence==="session-only")||chats.all().some(c=>chats.dirty(c.id))){
        status.value="Сначала заверши сохранение записей и проверь доступность памяти.";return
      }
      const payload=mode==="save"?JSON.stringify(snapshot(localStorage)):raw
      if(bytes(payload)>8388608){status.value="Копия больше 8 МБ. Экспортируй выбранные записи.";return}
      const result=await service.call(mode,payload)
      if(!active)return
      if(result==="legacy"){status.value="Для зашифрованной копии нужен Android 8 или новее.";return}
      if(result==="cancel"){status.value="Выбор файла отменён.";return}
      if(result==="ok"){status.value="Файл записан.";return}
      if(mode!=="load"||result==="error")throw Error()
      const plan=prepareImport(localStorage,result)
      status.value=""
      const error=signal("")
      openPage("restore",[heading("Восстановить данные?"),body("Новых записей · "+plan.added+"\nСовпадений · "+plan.duplicates),
        caption("Для совпадающих записей оставим эту версию с телефона. Настройки чтения из копии заменят текущие. Передача наблюдений в чат будет отключена. Подключение ИИ останется прежним."),
        UIColumn(()=>error.value?[caption(error.value)]:[]),action("Объединить","merge",()=>{
          try{
            plan.apply()
            personalityMemory.reload();classicMemory.reload();generatedLibrary.reload();stories.reload()
            prefs=readPreferences(localStorage);setPalette();featured.value=pickHome()
            goHome()
          }catch{error.value="Не удалось восстановить данные. Проверь свободное место и файл."}
        },true),action("Отмена","cancel-restore",popScreen)])
    }catch{status.value=mode==="load"?"Проверь пароль, размер и целостность копии.":"Не удалось создать файл. Проверь данные и свободное место."}
    finally{busy.value=false;service.close()}
  }
  function chooseExport(){
    const chosen=signal<number[]>([]),status=signal("")
    const choices=[...rows.map(e=>({title:resolveDilemma(e.dilemmaId,e.generatedDilemma).title,date:e.completedAt,text:argument(e)+(e.otherSideArgument?"\nДругая сторона\n"+e.otherSideArgument:"")})),
      ...classicMemory.getAll().map(e=>({title:classicExperiments.find(c=>c.id===e.experimentId).title,date:e.completedAt,text:argument(e)}))]
    openPage("export",[heading("Экспорт размышлений"),caption("Обычный текст без пароля. Выбери безопасную папку на телефоне."),
      UIColumn(()=>[...(status.value?[caption(status.value)]:[]),...(chosen.value.length?[action("Записать в TXT","export-file",()=>file("export",chosen.value.map(i=>{const x=choices[i];return x.title+"\n"+x.date+"\n"+x.text}).join("\n\n"),status),true)]:[caption("Выбери записи из списка.")]),
        ...choices.map((x,i)=>action(x.title+" · "+displayDate(x.date),"export-"+i,()=>chosen.value=chosen.value.includes(i)?chosen.value.filter(v=>v!==i):[...chosen.value,i],chosen.value.includes(i))) ]).style({gap:10})])
  }
  openPage("my-data",[heading("Конфиденциальность и защита"),
    action("Блокировка и недавние приложения","app-security",async()=>{
      if(!await securityControl("open"))msg.value="Системная защита доступна в Android-приложении с версии 1.6.4."
    }),
    caption("Блокировка ограничивает доступ к экрану. Для защиты файла копии используется отдельный пароль."),
    action("Скрывать личные мысли на главной · "+(hiddenHome()?"да":"нет"),"hide-home",()=>{
      const next=hiddenHome()?"0":"1"
      try{
        localStorage.setItem(hideHomeKey,next)
        if(localStorage.getItem(hideHomeKey)!==next)throw Error()
        featured.value=pickHome()
        myData(true)
      }catch{msg.value=caution}
    }),
    section("Мой профиль"),
    option("enabled","Учитывать мои ответы при подборе вопросов"),
    option("home","Показывать личные рекомендации на главной"),
    option("share","Использовать мои наблюдения в разговорах"),
    caption("В чате ты увидишь текст и сам решишь, прикладывать ли его к сообщению."),
    option("stories","Учитывать выбранные истории"),
    ...(cfg.stories?stories.all().filter(s=>s.final&&s.root===s.id).map((s,i)=>action(storyTitle(s),"include-story-"+i,()=>update({selected:toggle(cfg.selected,s.id)}),cfg.selected.includes(s.id))):[]),
    ...rows.filter(e=>cfg.excluded.includes(e.id)).map((e,i)=>action("Снова учитывать · "+resolveDilemma(e.dilemmaId,e.generatedDilemma).title+" · "+displayDate(e.completedAt),"restore-"+i,()=>update({excluded:toggle(cfg.excluded,e.id)}))),
    ...(cfg.no.length?[action("Вернуть скрытые выводы","unhide",()=>update({no:[]}))]:[]),
    deleteAction("Удалить персональные наблюдения","forget-insights",()=>openPage("forget-profile",[heading("Начать профиль заново?"),body("Мысли и оценки выводов будут удалены. Новые наблюдения будут учитывать только будущие решения. Ответы останутся в истории."),
      action("Отмена","keep-profile",popScreen),deleteAction("Удалить наблюдения","forget-confirm",()=>{popScreen();update({...defaults,enabled:cfg.enabled,home:cfg.home,reset:nowIso()})})])),
    section("Копия и перенос"),caption(size),caption("Выбери папку на устройстве. Зашифрованная копия до 8 МБ включает ответы, истории, беседы, сохранённые вопросы и настройки. Ключи доступа остаются на телефоне."),
    UIColumn(()=>msg.value?[caption(msg.value)]:[]),
    action("Создать резервную копию","backup-save",()=>file("save"),true),
    action("Восстановить из копии","backup-load",()=>file("load")),
    action("Экспорт выбранных размышлений","backup-export",chooseExport)],replace,{onBack:()=>{active=false;popScreen()},beforeHome:()=>{active=false}})
}

function openSettings(replace=false,warning=""){
  function apply(change:Partial<Preferences>){
    const value={...prefs,...change}
    try{
      localStorage.setItem(readingKey,JSON.stringify(value))
      prefs=readPreferences(localStorage)
      if(JSON.stringify(prefs)!==JSON.stringify(value))throw Error()
      setPalette()
      openSettings(true)
    }catch{openSettings(true,"Настройки не сохранились. Проверь свободное место.")}
  }
  function option(label:string,name:string,active:boolean,tap:()=>void){
    return action((active?"Выбрано · ":"")+label,name,tap).style({bgColor:active?softAccent:surfaceColor,borderColor:active?accentText:lineColor})
  }
  const screen=page("settings",UIColumn(
    heading("Настройки"),
    ...(warning?[validationText(warning)]:[]),
    infoCard("Размер текста",body("Так будет выглядеть твой ответ.").named("font-preview")),
    ...([1,1.35,2] as const).map((size,i)=>option(["Обычный","Крупный","Очень крупный"][i],"size-"+i,prefs.size===size,()=>apply({size}))),
    section("Оформление"),
    option("Светлая тема","day",prefs.mode==="day",()=>apply({mode:"day"})),
    option("Тёмная тема","night",prefs.mode==="night",()=>apply({mode:"night"})),
    ...(platformReading?[option("Как на устройстве","system",prefs.mode==="system",()=>apply({mode:"system"}))]:[]),
    action(infoCard((prefs.reduce?"Выбрано · ":"")+"Уменьшить движение",
      caption("Останавливает анимацию ожидания, пока ИИ создаёт вопрос или следующую главу.")),
      "motion",()=>apply({reduce:!prefs.reduce})).style({bgColor:prefs.reduce?softAccent:surfaceColor,borderColor:prefs.reduce?accentText:lineColor}),
    section("Искусственный интеллект"),
    action(infoCard("Подключение ИИ",caption(connectionLabel())),"settings-ai",openConnection),
    section("Конфиденциальность"),
    action("Конфиденциальность и защита","my-data",()=>myData()),
    action("Мои данные и согласие","privacy",openPrivacy),
    section("О приложении"),
    action("Как пользоваться PARADOX","help",()=>Router.push(page("help",UIColumn(
      heading("Как это работает"),
      textBlock("Выбери вопрос","Займи позицию и прочитай возражение. Запиши свою мысль. Здесь нет правильных ответов."),
      textBlock("Пройди историю","Выбирай действия героя. Следующая глава покажет, что изменилось. Для новых глав нужен ИИ."),
      textBlock("Вернись к записям","Во вкладке «История» ты найдёшь ответы и пройденные сюжеты. «Обо мне» показывает, как менялись твои решения.")
    ).style({gap:18})),transition)),
    caption("PARADOX · Версия 1.6.7")
  ).style({gap:12}))
  if(replace)Router.replace(screen,transition)
  else Router.push(screen,transition)
}
function openPrivacy(){
  Router.push(page("privacy",UIColumn(
    heading("Мои данные"),
    textBlock("Вопросы специально для тебя","Каждый раз перед подбором ты решаешь, передавать ли краткую сводку. Можно отказаться. Полные прошлые ответы остаются на телефоне."),
    textBlock("Когда работает ИИ","Выбранный сервис получает тему, текущее обсуждение или события истории и твои решения. Не вводи чужие личные данные."),
    action("Управлять доступом к ИИ","access",openConnection),
    textBlock("Записи на телефоне","Открой запись и выбери удаление. Перед этим приложение попросит подтверждение."),
    action("Ответы на вопросы","local-answers",openHistory),
    action("Ответы своими словами","local-experiments",openClassicAnswers),
    action("Мои истории","local-stories",storyLibrary),
    action("Сохранённые вопросы","local-saved",openGeneratedLibrary)
  ).style({gap:16})),transition)
}

function openJournal(replace=false){
  const revision=signal(0),query=signal(""),filter=signal(0),notice=signal(""),limit=signal(40)
  let indexed=-1,cache:any[]=[]
  const search=UIInput().named("journal-search").style({placeholder:"Найти запись",placeholderColor:mutedColor,color:primaryText,
    fontSize:sp(18),minHeight:54,px:14,py:12,bgColor:surfaceColor,borderRadius:14,borderWidth:1,borderColor:lineColor,keyboardShrink:true})
  const clean=(v:string)=>v.trim().toLowerCase().replace(/ё/g,"е")
  search.onChange(v=>{limit.value=40;query.value=clean(v)})
  function rows(){
    void revision.value
    const changed=(msg:string)=>{notice.value=msg}
    const items:{group:number;id:string;title:string;at:string;kind:string;detail:string;keywords?:string;tap:()=>void}[]=[]
    if(indexed!==revision.value){
    for(const entry of personalityMemory.getAll()){
      const d=resolveDilemma(entry.dilemmaId,entry.generatedDilemma)
      if(d)items.push({group:1,id:"question-"+entry.id,title:d.title,at:entry.completedAt,kind:"Ответ · "+positionLabel(entry.finalPosition),
        keywords:d.question+" "+(entry.otherSideArgument||""),detail:entry.reasoning,tap:()=>openPassageRecord(entry.id,changed)})
    }
    for(const entry of classicMemory.getAll()){
      const c=classicExperiments.find(c=>c.id===entry.experimentId)
      if(c)items.push({group:1,id:"classic-"+entry.id,title:c.title,at:entry.completedAt,kind:"Свободный ответ",
        keywords:c.question+" "+(entry.addition||""),detail:entry.answer,tap:()=>openClassicRecord(entry.id,changed)})
    }
    for(const s of stories.all())items.push({group:2,id:"story-"+s.id,title:storyTitle(s),at:s.updated,kind:storyLabel(s),
      keywords:JSON.stringify([s.chapters,s.decisions,s.turns,s.final]),detail:s.final?"История завершена":"Продолжить · "+s.decisions.length+" из "+s.length,tap:()=>storyDetail(s.id)})
    for(const d of generatedLibrary.getAll())items.push({group:3,id:"saved-"+d.id,title:d.title,at:d.createdAt,
      kind:"Сохранённый вопрос",detail:d.question,tap:()=>openGeneratedLibrary(d)})
    for(const c of chats.all())items.push({group:4,id:"talk-"+c.id,title:c.title,at:c.updated,kind:"Разговор",detail:c.draft||c.turns.slice(-1)[0]?.question||"",keywords:c.turns.map(t=>t.question+" "+t.reply).join(" "),tap:()=>openTalk(c)})
    cache=items.map(x=>({...x,index:clean(x.title+" "+x.detail+" "+x.kind+" "+(x.keywords||""))}))
    indexed=revision.value
    }
    const selected=cache.filter(x=>(!filter.value||x.group===filter.value)&&x.index.includes(query.value))
      .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
    return selected.length?[...selected.slice(0,limit.value).map(x=>action(UIColumn(caption(displayDate(x.at)+" · "+x.kind).style({color:warm,fontWeight:600}),
      section(x.title),caption(reasoningPreview(x.detail))).style({gap:6}),"journal-"+x.id,x.tap)),...(selected.length>limit.value?[action("Показать ещё","more-results",()=>limit.value+=40)]:[])]:
      [caption(query.value?"Ничего не нашлось. Попробуй другое слово.":"Здесь появятся твои записи."),
      ...(query.value?[action("Очистить поиск","journal-clear",()=>{search.value="";query.value="";search.blur()})]:
        [action(filter.value===2?"Пройти историю":"Выбрать вопрос","journal-begin",filter.value===2?storyHome:openOffline,true)])]
  }
  const screen=page("journal",UIColumn(heading("История"),search,
    UIRow(...["Все","Вопросы","Истории","Сохранённое","Разговоры"].map((label,i)=>{
      const active=()=>filter.value===i
      return action(UIColumn(wrappedText(label).style({fontSize:sp(18),fontWeight:600,
        color:()=>active()?onAccent:primaryText})),"filter-"+i,()=>filter.value=i)
        .style({px:11,py:9,alignSelf:"center",minHeight:48,maxWidth:"100%",
          bgColor:()=>active()?accentColor:surfaceColor,borderWidth:()=>active()?3:1,
          borderColor:()=>active()?primaryText:lineColor,$pressed:{opacity:0.72}})
    })).style({flexWrap:"wrap",gap:8}),
    UIColumn(()=>notice.value?[caption(notice.value)]:[]),
    action("Мои разговоры","journal-talks",openTalks),UIColumn(rows).style({gap:12}),action("Как менялось моё мнение","journal-changes",openAnswerChanges)
  ).style({gap:12}),{tab:1}).onOpen(()=>revision.value++)
  if(replace)Router.replace(screen,transition)
  else Router.push(screen,transition)
}

const tabIcons=()=>[
  UIImage(assetIcon("lucide:house",{color:"#174F42"})),
  UIImage(assetIcon("lucide:history",{color:"#174F42"})),
  UIImage(assetIcon("lucide:user-round",{color:"#174F42"}))
]
function tabs(active:number){
  function switchTab(index:number){
    if(index===active)return
    if(!index)return goHome()
    if(index===1)openJournal(active!==0)
    else openMirror(active!==0)
  }
  return UIRow(...tabIcons().map((icon,i)=>{
    const selected=i===active
    return UIButton(UIColumn(
      icon.style({width:24,height:24,tintColor:selected?onAccent:accentText}),
      wrappedText(["Главная","История","Обо мне"][i]).style({textAlign:"center",fontWeight:selected?700:500,
        fontSize:Math.min(19,sp(16)),color:selected?onAccent:primaryText})
    ).style({alignItems:"center",gap:4,width:"100%"}))
      .named([active?"back-home":"home-tab","journal-tab","open-mirror"][i])
      .style({width:0,minWidth:0,flexGrow:1,minHeight:62,py:7,borderRadius:17,
        bgColor:selected?accentColor:surfaceColor,$pressed:{opacity:0.72}})
      .onClick(()=>switchTab(i))
  })).style({gap:4,px:8,py:7,bgColor:surfaceColor,alignItems:"stretch",flexShrink:0}).named("main-tabs")
}

function menuRow(icon:ReturnType<typeof UIImage>,title:string,detail:string,name:string,tap:()=>void){
  return action(UIColumn(UIRow(
    UIColumn(icon.style({width:24,height:24,tintColor:accentText})).style({bgColor:softAccent,borderRadius:16,
      width:44,height:44,alignItems:"center",justifyContent:"center",flexShrink:0}),
    infoCard(title,caption(detail)).style({width:0,flexGrow:1,flexShrink:1,flexBase:0,minWidth:0,gap:3}),
    UIText("›").style({fontSize:28,color:accentText,flexShrink:0})
  ).style({gap:11,width:"100%",flexShrink:1,alignItems:"center"})).style({width:"100%",minWidth:0,flexShrink:1}),name,tap).style({px:4,py:11,borderWidth:0,bgColor:pageColor})
}
function artwork(book=false){
  return UIImage(book?asset("./assets/story.svg"):asset("./assets/fork.svg"))
    .style({width:"100%",aspectRatio:book?2.45:3.05,objectFit:"cover",borderRadius:16})
}
const hideHomeKey="paradox.hideHome.v1"
function hiddenHome(){
  try{return localStorage.getItem(hideHomeKey)==="1"}catch{return true}
}
function pickHome(previous=""){
  const cfg=hiddenHome()?{...defaults,enabled:false,home:false}:config()
  const useHistory=cfg.enabled&&cfg.home
  const item=recommend(useHistory?personalityMemory.getAll():[],cfg,previous,Math.random,Date.now(),useHistory&&cfg.stories?stories.all():[])
  if(cfg.enabled&&cfg.home)changeSettings({seen:[...cfg.seen,item.d.id].slice(-8)})
  return item
}
const featured=signal(pickHome())
const homeRevision=signal(0)
function homeContent(){
  void homeRevision.value
  const cfg=config(),personal=!hiddenHome()&&cfg.enabled&&cfg.home
  const story=personal?stories.all().find(row=>!row.final&&!cfg.later.includes(row.id)):undefined
  const resume=personal&&provider()?chats.resume(cfg.later):undefined
  const compact=device.height>0&&device.height<600
  return [
    UIRow(wrappedText("PARADOX").style({fontSize:21,fontWeight:700,color:accentText,letterSpacing:2,alignSelf:"center"}),
      UIButton(UIRow(UIImage(assetIcon("lucide:settings")).style({width:20,height:20,tintColor:accentText}),
        UIText("Настройки").style({fontSize:Math.min(19,sp(16)),fontWeight:600,color:accentText})).style({gap:6,alignItems:"center"}))
        .style({minHeight:48,px:5,borderRadius:14,$pressed:{bgColor:softAccent}}).named("settings").onClick(()=>openSettings())
    ).style({justifyContent:"space-between",alignItems:"center",flexWrap:"wrap"}),
    UIColumn(
      ...(!compact?[artwork()]:[]),
      UIColumn(()=> {
        const {d,prior,reason}=featured.value
        return [caption((prior?"Что ты думаешь сейчас?": "Вопрос для тебя")+(sp(18)>22?"":"  ·  "+categoryTitles[d.category])).style({color:warm,fontWeight:700}),
          heading(d.title).style({fontSize:Math.min(sp(compact?25:29),Math.floor(Math.max(320,device.width||360)/8)),lineHeight:Math.min(sp(compact?31:35),Math.floor(Math.max(320,device.width||360)/6))}).named("featured-title"),
          action(prior?"Ответить снова":"Начать размышление","featured-start",()=>startDilemma(d,{kind:"featured",prior}),true),
          UIRow(action("Другой вопрос","featured-change",()=>featured.value=pickHome(d.id)).style({flexGrow:1,flexBase:sp(18)>22?undefined:0,minHeight:48,borderWidth:0,bgColor:softAccent,px:4,py:7}),
          action("Почему этот вопрос?","featured-why",()=>openPage("why",[heading("Почему этот вопрос?"),body(reason),action("Не предлагать сейчас","later",()=>{
            if(personal)changeSettings({later:[...config().later,d.id].slice(-12)})
            featured.value=pickHome(d.id);popScreen()
          }),...(prior?[action("Открыть прошлый ответ","see-prior",()=>openPassageRecord(prior.id,()=>{}))]:[])] )).style({flexGrow:1,flexBase:sp(18)>22?undefined:0,minHeight:48,px:4,py:6,borderWidth:0})).style({gap:6,flexDirection:sp(18)>22?"column":"row"})]
      }).style({gap:compact?7:11,px:14,pb:14,pt:compact?12:14})
    ).style({bgColor:surfaceColor,borderRadius:20}),
    ...(resume?[action("Продолжить разговор","home-talk",()=>openTalk(resume))]:[]),
    ...(story?[action(infoCard("Продолжить историю",caption("Пройдено глав · "+story.decisions.length+" из "+story.length)), "home-resume",()=>readStory(story.id)).style({bgColor:softAccent})]:[]),
    ...(resume||story?[action("Не предлагать сейчас","hide-resume",()=>{changeSettings({later:[...config().later,resume?.id,story?.id].filter(Boolean).slice(-12)});homeRevision.value++})]:[]),
    UIColumn(
      menuRow(UIImage(assetIcon("lucide:book-open")),"Выбрать вопрос","Найди интересную тему","open-offline",openOffline),
      menuRow(UIImage(assetIcon("lucide:signpost")),"Пройти историю","Твои решения меняют события","home-stories",storyHome),
      menuRow(UIImage(assetIcon("lucide:messages-square")),"Обсудить с ИИ","Начни разговор или создай вопрос","open-online",openOnline)
    ).style({gap:3})
  ]
}
const homeRoot=UIScreen(UIColumn(()=>{
  void homeRevision.value
  return [UIScrollable(UIColumn(homeContent).style({width:"100%",maxWidth:620,alignSelf:"center",gap:10}))
    .style({flexGrow:1,flexShrink:1,minHeight:0,px:gutter,pt:6,pb:22}).named("page-scroll"),tabs(0)]
}).style({flexGrow:1,flexShrink:1,minHeight:0})).style({bgColor:pageColor,pt:"safe-top",pb:"safe-bottom",pl:"safe-left",pr:"safe-right"})
  .named("home").onOpen(()=>{homeRoot.style.bgColor=pageColor;homeRevision.value++})
Router.init(homeRoot)
Router.addEventListener("change",stopReading)
let protectedWindow=false
Router.addEventListener("change",screen=>{
  const next=sensitivePages.has(screen)
  if(next!==protectedWindow){
    protectedWindow=next
    void securityControl("sensitive",next)
  }
})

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
