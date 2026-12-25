import {readPreferences} from "./ui/theme.ts"
function appearance(){
  const {size,mode}=readPreferences(localStorage)
  return [mode,size] as const
}
import {cloudActive,cloudPair,selectProvider} from "./cloud.ts"
let service: Service | undefined
export const usbReviewAvailable = (globalThis as { __paradoxReviewUrl?: string }).__paradoxReviewUrl
  === "http://127.0.0.1:8766/v2/argument-review"
let preferUsbReview = false

export function useUsbReview(enabled: boolean) {
  preferUsbReview = usbReviewAvailable && enabled
}

export function isUsbReviewSelected() {
  return preferUsbReview
}

export function reviewPairing() {
  return preferUsbReview ? null : cloudActive() ? cloudPair : pairedServer()
}
export async function reviewFetch(url: string, method: "POST" | "GET", headers: Record<string,string>, body?: string) {
  if ((headers.Authorization || url.endsWith("/pair/start")) && typeof Service !== "undefined" && Service.isSupported("paradox.online")) {
    service ??= Service("paradox.online")
    const result = JSON.parse(await service.call("send", url, headers.Authorization ?? "", body ?? ""))
    return { status: result.status as number, json: () => JSON.parse(result.data) }
  }
  if (headers.Authorization?.startsWith("Bearer px2-")) throw Error("unavailable")
  return fetch(url, { method, headers, ...(body ? { body } : {}) })
}

export function serverName(raw: string) {
  const name = raw.trim().toLowerCase().replace(/^https:\/\//, "").replace(/\.trycloudflare\.com\/?$/, "")
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name) ? name : ""
}

export function parseInvitation(value: string) {
  const match = /^(?:https:\/\/([a-z0-9-]+)\.trycloudflare\.com\/join#|paradoxai:\/\/join\/([a-z0-9-]+)\/)([a-f0-9]{64})$/.exec(value.trim())
  if (!match) return null
  const host = serverName(match[1] || match[2])
  return host ? {host, ticket:match[3]} : null
}

export async function showMobileCode(inactive: () => boolean) {
  const current = pairedServer()
  const retry = "Подтверди доступ через «Другие способы подключения» или введи код с компьютера."
  if (!current) return retry
  try {
    const origin = current.endpoint.split("/v2/")[0]
    const response = await reviewFetch(origin + "/pair/code", "POST", {Authorization:"Bearer " + current.token}, "{}")
    if (response.status !== 200) return retry
    const {code} = await response.json()
    if (typeof code !== "string" || !/^[0-9]{8}$/.test(code)) return retry
    if (inactive()) return ""
    const dialog = Service("paradox.connectionPage")
    try { await dialog.call("code",code,...appearance()) }
    finally { dialog.close() }
    return ""
  } catch { return "Проверь интернет. Если адрес сервера изменился, подтверди доступ заново." }
}

export async function makeInvitation(inactive: () => boolean) {
  const current = pairedServer()
  if (!current) return "Сначала подключи этот телефон."
  const origin = current.endpoint.split("/v2/")[0]
  try {
    const response = await reviewFetch(origin + "/pair/invite","POST",{Authorization:"Bearer " + current.token},"{}")
    if (response.status === 429) return "Слишком много приглашений. Подожди 10 минут."
    if (response.status !== 200) return "Проверь подключение к серверу версии 1.4 или новее."
    const {id} = await response.json()
    if (!/^[a-f0-9]{64}$/.test(id)) return "Не удалось создать приглашение."
    if (inactive()) return ""
    const dialog = Service("paradox.connectionPage")
    try { await dialog.call("invite",origin + "/join#" + id,...appearance()) }
    finally { dialog.close() }
    return ""
  } catch { return "Проверь сеть и доступность компьютера." }
}

export async function acceptInvitation(value: string, inactive: () => boolean) {
  const invite = parseInvitation(value)
  if (!invite) return "Проверь ссылку приглашения."
  const path = "https://" + invite.host + ".trycloudflare.com/pair/claim"
  try {
    const result = await reviewFetch(path, "POST", {Authorization:"Bearer " + invite.ticket},"{}")
    if (inactive()) return ""
    if (result.status === 410) return "Ссылка уже использована или устарела. Создай новую на первом телефоне."
    if (result.status !== 200) return "Приглашение недоступно. Запроси новую ссылку."
    const {secret} = await result.json()
    if (!/^[a-f0-9]{48}$/.test(secret)) return "Сервер не подтвердил доступ."
    const code = "px1-" + invite.host + "." + secret
    return savePairing(code)
  } catch { return "Нет связи с сервером. Проверь интернет и попробуй снова." }
}

export async function requestPairing(value: string, show: (pin:string)=>void, cancelled:()=>boolean) {
  const host = serverName(value)
  if (!host) return "Введи имя сервера со страницы PARADOX Online на компьютере."
  const path = "https://" + host + ".trycloudflare.com/pair/"
  const retry = "Проверь интернет и имя сервера в окне PARADOX Online на компьютере."
  try {
    const start = await reviewFetch(path + "start", "POST", {}, "{}")
    if (cancelled()) return ""
    if (start.status === 429) return "Слишком много попыток. Попробуй через минуту."
    if (start.status !== 200) return retry + " (" + start.status + ")"
    const {id, pin} = await start.json()
    if (!/^[a-f0-9]{64}$/.test(id) || !/^[0-9]{6}$/.test(pin)) return retry
    show(pin)
    const expires = Date.now() + 180000
    let misses = 0
    while (!cancelled() && Date.now() < expires) {
      await new Promise(resolve => setTimeout(resolve, 2500))
      if (cancelled()) return ""
      let response: Awaited<ReturnType<typeof reviewFetch>>
      try {
        response = await reviewFetch(path + "claim","POST",{Authorization:"Bearer " + id},"{}")
      } catch (error) {
        if (++misses < 4) continue
        throw error
      }
      if (response.status >= 500 && ++misses < 4) continue
      if (response.status === 202) misses = 0
      if (cancelled()) return ""
      if (response.status === 202) continue
      if (response.status === 410) break
      if (response.status !== 200) return retry + " (" + response.status + ")"
      const {secret} = await response.json()
      if (!/^[a-f0-9]{48}$/.test(secret)) return retry + " (формат кода)"
      return await connectServer("px1-" + host + "." + secret, cancelled)
    }
    return "Три минуты истекли. Запроси новый код."
  } catch (error) {
    const reason = String(error).match(/SSLHandshakeException|UnknownHostException|SocketTimeoutException|ConnectException|SocketException|ProtocolException|InterruptedIOException|invalid|SyntaxError|TypeError|IOException/)
    return retry + (reason ? " (" + reason[0] + ")" : " (сеть)")
  }
}

const key = "paradox.remote.v1"

export function parsePairing(value: string) {
  const match = /^px1-([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.([a-f0-9]{48})$/.exec(value.trim())
  if (!match) return null
  return {
    endpoint: "https://" + match[1] + ".trycloudflare.com/v2/argument-review",
    token: match[2],
  }
}

// Android 1.6.4 stores only an origin-bound encrypted token. The native bridge
// opens it for the original destination or a user-requested secure QR dialog.
const sealed = /^px2-([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.[a-zA-Z0-9+/]{102}==$/
let migrating = false
function canSeal() {
  return typeof Service !== "undefined" && typeof Service.isSupported === "function" && Service.isSupported("paradox.pairing")
}
async function protect(code: string): Promise<string> {
  const vault = Service("paradox.pairing")
  try {
    const wrapped = await vault.call("seal", code)
    if (typeof wrapped !== "string" || !sealed.test(wrapped)) throw Error("unavailable")
    return wrapped
  } finally { vault.close() }
}

export function pairedServer() {
  try {
    const stored = localStorage.getItem(key) ?? ""
    const wrapped = sealed.exec(stored)
    if (wrapped) return canSeal() ? {endpoint: "https://" + wrapped[1] + ".trycloudflare.com/v2/argument-review", token:stored} : null
    const legacy = parsePairing(stored)
    if (legacy && !migrating && canSeal()) {
      migrating = true
      void protect(stored.trim()).then(value => {
        if (localStorage.getItem(key) === stored) localStorage.setItem(key, value)
      }).catch(() => { /* Keep the existing connection on migration failure. */ })
        .finally(() => { migrating = false })
    }
    return legacy
  } catch {
    return null
  }
}

export async function openPairingPage() {
  const page = Service("paradox.connectionPage")
  try {
    const saved = localStorage.getItem(key) ?? ""
    await page.call("open", parsePairing(saved) || sealed.test(saved) ? saved.trim() : "",...appearance())
  } finally { page.close() }
}

export function forgetPairing() {
  try {
    localStorage.removeItem(key)
    return !localStorage.getItem(key)
  } catch { return false }
}

async function savePairing(code: string) {
    try {
      const stored = canSeal() ? await protect(code.trim()) : code.trim()
      localStorage.setItem(key, stored)
      selectProvider(false)
      if (localStorage.getItem(key) !== stored) return "Не удалось сохранить подключение."
    } catch { return "На устройстве не удалось сохранить код." }
    return ""
}

export async function redeemCode(rawHost: string, value: string, inactive: () => boolean) {
  const host = serverName(rawHost)
  if (!host) return "Введи имя сервера со страницы с кодом."
  if (!/^[0-9]{8}$/.test(value)) return "Введи восемь цифр со страницы на компьютере."
  try {
    const response = await reviewFetch("https://" + host + ".trycloudflare.com/pair/redeem",
      "POST", { Authorization: "Bearer " + value }, "{}")
    if (response.status === 401) return "Неверный код. Проверь цифры."
    if (response.status === 410) return "Код больше не действует. Получи новый на компьютере."
    if (response.status !== 200) return "Проверь имя сервера и подключение к интернету."
    const {secret} = await response.json()
    if (typeof secret !== "string" || !/^[a-f0-9]{48}$/.test(secret)) return "Сервер не подтвердил доступ."
    if (inactive()) return ""
    return savePairing("px1-" + host + "." + secret)
  } catch { return "Проверь интернет и имя сервера на странице с кодом." }
}

export async function connectServer(code: string, inactive: () => boolean) {
  const target = parsePairing(code)
  if (!target) return "Скопируй весь личный код из второго QR. Он начинается с px1-."
  let timer: ReturnType<typeof setTimeout>
  try {
    const response = await Promise.race([
      reviewFetch(target.endpoint + "/status", "GET", { Authorization: "Bearer " + target.token }),
      new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 17000) }),
    ])
    if (inactive()) return ""
    if (response?.status === 401) return "Сервер отклонил код. Скопируй актуальный код с компьютера."
    if (response?.status !== 200 || (await response.json())?.service !== "paradox-v2")
      return "Нет связи. Проверь интернет, компьютер и актуальность кода."
    if (inactive()) return ""
    return savePairing(code)
  } catch (error) {
    const reason = String(error).match(/SSLHandshakeException|UnknownHostException|SocketTimeoutException|ConnectException|SocketException|ProtocolException|InterruptedIOException/)
    if (reason) return "Не удалось связаться с сервером. Проверь сеть и попробуй снова. Код ошибки " + reason[0]
    return "Проверь интернет и убедись, что на компьютере запущен PARADOX Онлайн."
  } finally { clearTimeout(timer) }
}

export async function checkConnection() {
  const target = preferUsbReview ? null : pairedServer()
  const url = target?.endpoint ?? (usbReviewAvailable ? "http://127.0.0.1:8766/v2/argument-review" : "")
  if (!url) return "Требуется повторное подключение"
  try {
    const response = await reviewFetch(url + "/status", "GET", target ? { Authorization:"Bearer " + target.token } : {})
    if ([401,403].includes(response.status)) return "Требуется повторное подключение"
    if (response.status === 429) return "Сервер занят"
    if (response.status === 404) return "Сервер необходимо обновить"
    if (response.status !== 200) return "Сервер недоступен"
    const data = response.json()
    if (data?.service !== "paradox-v2" || data.version !== 3 || !data.generation || !data.discussion ||
        !data.cancellation) return "Сервер необходимо обновить"
    if (data.busy) return "Сервер занят"
    if (data.model === "cold") return "Модель загрузится при первом запросе"
    return data.model === "ready" ? "ИИ готов к работе" : "Сервер недоступен"
  } catch (error) {
    return /UnknownHost|network is unreachable/i.test(String(error)) ? "Нет подключения к интернету" : "Сервер недоступен"
  }
}

export function cancelJob(endpoint: string, id: string, headers: Record<string,string>) {
  void reviewFetch(endpoint + "/" + id + "/cancel", "POST", { ...headers, "Content-Type": "application/json" }, "{}").catch(() => {})
}
