import { maxDialogueReplies, maxReviewAnswer, maxDialogueAnswer } from "../src/argumentReview.ts"
const randomInt = max => Math.floor(Math.random()*max)
export const dialogueVoice = "Ты собеседник в PARADOX. Пиши по-русски на ты, до 300 знаков. Без заголовков, пересказа, похвалы, эмодзи и вводных слов. Вопрос на экране — только контекст. Добавь новый довод или последствие. Не начинай с пересказа, не повторяй прошлую реплику. При смене темы отвечай на последнюю мысль. Вопрос необязателен. Пиши короткими предложениями. Одна мысль на абзац. Объясняй на поступках и примерах, без канцелярита и снисходительности. Если нужен термин, поясни его. Цитаты оставляй на языке автора отдельно от пояснений."

export function dialoguePlan(input) {
  const last = input.messages.at(-1).text.trim()
  if (/^объясни последнюю мысль проще/iu.test(last)) {
    return {task:"Поясни последнюю реплику ИИ на одном бытовом примере из этого разговора. До трёх коротких предложений без терминов. Не добавляй встречный вопрос."}
  }
  if (/слабое место|усилить (мой|мою)|убедительнее/iu.test(last) && input.messages.length > 1) {
    return { task: "Выбери одно конкретное слово в моём доводе, которое допускает два толкования. Покажи, что изменит выбор между ними. Не приписывай мне убеждений и не пиши итог за меня." }
  }
  if (/[?？]|^(приведи|дай |расскажи|покажи|объясни|сравни|помоги|выбери|привет|давай|смени|коротко |почему|зачем|как |а ты|что такое)/iu.test(last)) {
    return { task: "Ответь прямо на последний запрос человека. Дай свой ответ с конкретной причиной. Без встречного вопроса. Если тема сменилась, забудь старую." }
  }
  if (last.length < 45 && /крут|норм|нравится|прикольно|просто так|не знаю|не уверен/iu.test(last)) {
    return { task: "Пока непонятно, почему человек так решил. Задай один короткий вопрос о двух возможных мотивах выбора. Сохрани условия задачи." }
  }
  const previous = input.messages.filter(m => m.role === "assistant").map(m => m.text).join(" ")
  const ship = /тесея|корабл|ship/iu.test(input.question)
    && (input.messages.length === 1 || /корабл|плаван|море|дос[ок]|судн|ship/iu.test(last))
  let scene = ""
  if (ship && /без перерыв|непрерывность плавания|ходил в море/iu.test(last) && !/зимов|на зиму/iu.test(previous)) {
    scene = "На зиму корабль встал в порту. Если считать перерыв в рейсах концом его истории, каждую весну у нас появляется новый корабль."
  } else if (ship && /истори[яиюей]|history/iu.test(last) && !/второй|снятых/iu.test(previous)) {
    scene = "Пока первый корабль продолжал плавать, из всех снятых досок собрали второй. Именно эти доски пережили его первый шторм."
  } else if (/обеща/iu.test(last) && /всегда|довер|любом случа/iu.test(last) && !/секрет/iu.test(previous)) {
    scene = "Ты обещал другу сохранить его секрет, а близкому человеку — ничего от него не скрывать. Теперь он прямо спрашивает об этом секрете."
  }
  if (scene) return { scene, task: "Продолжи уже написанное начало твоего ответа «" + scene +
    "» Без повторения начала напиши только одно предложение. Задай один короткий вопрос о критерии человека в этой ситуации. Не добавляй новых событий." }
  if (input.messages.length === 1 && !ship) {
    const approaches = [
      "Назови скрытое допущение и покажи, когда оно перестанет работать.",
      "Опиши в двух предложениях конкретный случай и покажи, кто пострадает от такого решения и почему.",
      "Развей сильную часть довода новым следствием. Начни сразу с последствия для конкретного участника.",
    ]
    return { task: approaches[randomInt(approaches.length)] + " Сохрани участников и условия из реплики. Если их нет, назови участника и действие. Обойдись без вводной оценки и приглашения представить ситуацию. Не навязывай решение." }
  }
  return { task: input.messages.length === 1
    ? "Если я высказал позицию, придумай один конкретный контрпример к моему доводу. Опиши его в двух коротких предложениях. Покажи, что в этом случае сложно решить."
    : "Учти моё последнее уточнение. Покажи одно новое следствие моей позиции. Не повторяй прошлый пример. Если тема сменилась, ответь по существу." }
}

export function compactReply(text) {
  const reply = text.trim().replace(/(\*{1,2})([^*\n]+)\1/gu, (match, marks, value) =>
    value === value.trim() && /\p{L}/u.test(value) ? value : match)
  if (reply.length <= 450) return reply
  const whole = reply.slice(0, 450).match(/^[\s\S]*[.!?…](?=\s|$)/u)?.[0]
  return whole && whole.length >= 40 ? whole : ""
}

export function validateDialogue(data) {
  if (!data || !Object.keys(data).every(key => ["question", "position", "messages"].includes(key))) return { status: 400 }
  const { question, position, messages } = data
  const valid = (value, limit) => typeof value === "string" && value.trim().length > 0 && value.length <= limit
  if (!valid(question, 2000) || (position !== undefined && !valid(position, 2000)) ||
    !Array.isArray(messages) || messages.length > maxDialogueReplies * 2 - 1 || messages.length % 2 !== 1 ||
    !messages.every((message, index) => {
      const role = index % 2 ? "assistant" : "user"
      const limit = index === 0 ? maxReviewAnswer : role === "user" ? maxDialogueAnswer : 701
      return message && Object.keys(message).length === 2 && message.role === role && valid(message.text, limit)
    })) return { status: 400 }
  return { input: { question, ...(position === undefined ? {} : { position }), messages } }
}
