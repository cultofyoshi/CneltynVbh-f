const categories = [
  { id: "IDENTITY", title: "Личность" },
  { id: "MORALITY", title: "Мораль" },
  { id: "EXISTENCE", title: "Существование" },
  { id: "FREEDOM", title: "Свобода" },
]
const randomTitle = "Случайная дилемма"

function action(label: string, name: string, onTap: () => void, accent = false) {
  return UIButton(UIText(label).style({ color: "#ffffff", fontSize: 18 }))
    .named(name)
    .style({ bgColor: accent ? "#603bb0" : "#26242c", px: 16, py: 14,
      alignItems: "flex-start", borderRadius: 8, $pressed: { opacity: 0.75 } })
    .onClick(onTap)
}

function page(name: string, title: string, content: ReturnType<typeof UIColumn>) {
  return UIScreen(
    UIScrollable(
      UIText(title).style({ color: "#ffffff", fontSize: 32, fontWeight: 700 }),
      content
    ).style({ flexGrow: 1, gap: 24, px: 20, py: 12 })
  ).style({ bgColor: "#141318", pt: "comfort-top", pb: "comfort-bottom",
    pl: "safe-left", pr: "safe-right" }).named(name)
}

function openDestination(name: string, title: string) {
  Router.push(page(name, title, UIColumn(
    UIText("Здесь появится дилемма.").style({ color: "#d2cddd", fontSize: 17 }),
    action("На главную", "back", () => Router.pop(-1, { transition: "none" }))
  ).style({ gap: 20 })), { transition: "none" })
}

Router.init(page("home", "Парадокс", UIColumn(
  ...categories.map(category =>
    action(category.title, "open-" + category.id, () => openDestination(category.id, category.title))),
  action(randomTitle, "open-random", () => openDestination("random", randomTitle), true)
).style({ gap: 10 })))
