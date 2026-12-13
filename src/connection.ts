let service: Service | undefined
export async function reviewFetch(url: string, method: "POST" | "GET", headers: Record<string,string>, body?: string) {
  if (headers.Authorization && typeof Service !== "undefined" && Service.isSupported("paradox.online")) {
    service ??= Service("paradox.online")
    const result = JSON.parse(await service.call("send", url, headers.Authorization, body ?? ""))
    return { status: result.status as number, json: () => JSON.parse(result.data) }
  }
  return fetch(url, { method, headers, ...(body ? { body } : {}) })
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

export function pairedServer() {
  try {
    return parsePairing(localStorage.getItem(key) ?? "")
  } catch {
    return null
  }
}

export function forgetPairing() {
  try {
    localStorage.removeItem(key)
    return !localStorage.getItem(key)
  } catch { return false }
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
    try {
      localStorage.setItem(key, code.trim())
      if (localStorage.getItem(key) !== code.trim()) return "Не удалось сохранить подключение."
    } catch { return "На устройстве не удалось сохранить код." }
    return ""
  } catch (error) {
    const reason = String(error).match(/SSLHandshakeException|UnknownHostException|SocketTimeoutException|ConnectException|SocketException|ProtocolException|InterruptedIOException/)
    if (reason) return "Не удалось связаться с сервером. Проверь сеть и попробуй снова. Код ошибки " + reason[0]
    return "Проверь интернет и убедись, что на компьютере запущен PARADOX Онлайн."
  } finally { clearTimeout(timer) }
}
