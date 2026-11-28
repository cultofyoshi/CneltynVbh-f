import "./src/personalityMemoryRuntime"
import { categoryTitles, type Category, type Dilemma } from "./src/dilemmas"
import { choosePosition, counterargumentFor, pickDilemma, startPassage, type Passage, type Position } from "./src/passage"

const categories = Object.keys(categoryTitles) as Category[]
const transition = { transition: "none" } as const

function action(label: string, name: string, onTap: () => void, accent = false) {
  return UIButton(UIText(label).style({ color: "#ffffff", fontSize: 18, flexShrink: 1 }))
    .named(name)
    .style({ bgColor: accent ? "#603bb0" : "#26242c", px: 16, py: 14,
      alignItems: "flex-start", borderRadius: 8, $pressed: { opacity: 0.75 } })
    .onClick(onTap)
}

function body(text: string) {
  return UIText(text).style({ color: "#e1dce9", fontSize: 18 })
}

function page(name: string, content: ReturnType<typeof UIColumn>) {
  return UIScreen(
    UIScrollable(content).style({ flexGrow: 1, px: 20, py: 12 }).named("page-scroll")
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

function openCounterargument(dilemma: Dilemma, passage: Passage & { position: Position }) {
  const { position } = passage
  Router.push(page("counter-" + position, UIColumn(
    metadata(dilemma),
    heading("Контраргумент"),
    body(dilemma.title),
    body("Твой выбор · " + positionLabel(position)),
    body(positionText(dilemma, position)),
    body(counterargumentFor(dilemma, position)),
    action("К дилемме", "back-to-dilemma", () => Router.pop(-1, transition)),
    action("На главную", "back-home", () => Router.pop(0, transition))
  ).style({ gap: 16 })), transition)
}

function openDilemma(category?: Category) {
  const dilemma = pickDilemma(Math.random(), category)
  let passage = startPassage(dilemma)
  function pick(position: Position) {
    const chosen = choosePosition(passage, position)
    passage = chosen
    openCounterargument(dilemma, chosen)
  }

  Router.push(page("dilemma", UIColumn(
    metadata(dilemma),
    heading(dilemma.title),
    body(dilemma.question),
    action("А. " + dilemma.positionA, "choose-A", () => pick("A")),
    action("Б. " + dilemma.positionB, "choose-B", () => pick("B")),
    action("На главную", "back-home", () => Router.pop(0, transition))
  ).style({ gap: 16 })), transition)
}

Router.init(page("home", UIColumn(
  heading("PARADOX"),
  ...categories.map(category =>
    action(categoryTitles[category], "open-" + category, () => openDilemma(category))),
  action("Случайная дилемма", "open-random", () => openDilemma(), true)
).style({ gap: 12 })))
