// The native transport alone knows the trusted host and the Android Keystore credential.
const activeKey = "paradox.provider.v1"
const authorizedKey = "paradox.cloud.authorized.v1"
const marker = "cloud://paradox"
let exhaustedUntil = 0

export function cloudActive() {
  try { return localStorage.getItem(activeKey) === "cloud" } catch { return false }
}
export function hasCloudAccess() {
  try { return localStorage.getItem(authorizedKey) === "yes" } catch { return false }
}
export function selectProvider(cloud: boolean) {
  if (cloud && !hasCloudAccess()) return false
  try {
    localStorage.setItem(activeKey, cloud ? "cloud" : "own")
    return cloudActive() === cloud
  } catch { return false }
}
export function cloudLabel() {
  if (!hasCloudAccess()) return "Нет подключения"
  return exhaustedUntil > Date.now() ? "Лимит исчерпан" : "Облачный ИИ подключён"
}
export const cloudPair = { endpoint: marker + "/v2/argument-review", token: "" }
export const isCloud = (url:string) => url.startsWith(marker + "/v2/")
export function dailyReset(){
  const now=new Date()
  const t=new Date(exhaustedUntil>Date.now()?exhaustedUntil:Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()+1))
  return "Запросы на сегодня закончились. Лимит обновится "+t.getDate()+"."+String(t.getMonth()+1).padStart(2,"0")+" в "+t.getHours()+":"+String(t.getMinutes()).padStart(2,"0")+" по местному времени."
}
export const dailyMessage=dailyReset()

async function call(path:string, body="", code="", key="") {
  const service = Service("paradox.online")
  try {
    const raw = JSON.parse(await service.call("cloud",path,code,body,key))
    const json = () => JSON.parse(raw.data)
    if (raw.status === 401 && !code) localStorage.removeItem(authorizedKey)
    if (raw.status === 429 && json().daily) {
      exhaustedUntil = json().resetUTC * 1000
      return { status: 460, json }
    }
    return { status: Number(raw.status), json }
  } finally { service.close() }
}

export async function activateCloud(raw:string) {
  const code = raw.trim().toLowerCase()
  if (!/^[a-f0-9]{32}$/.test(code)) return "Вставь код приглашения из 32 символов."
  const response = await call("/v2/activate","{}",code)
  if (response.status === 429) return "Слишком много попыток. Подожди десять минут."
  if (response.status === 410) return "Код уже использован или истёк. Запроси новое приглашение."
  if (response.status !== 200) return "Не удалось активировать приглашение."
  localStorage.setItem(authorizedKey,"yes")
  exhaustedUntil = 0
  return selectProvider(true) ? "" : "Проверь доступ к памяти телефона."
}

export async function revokeCloud() {
  const r = await call("/v2/revoke","{}")
  if (![200,401].includes(r.status)) return "Не удалось отключить доступ. Попробуй снова."
  localStorage.removeItem(authorizedKey)
  // Stay disconnected until the user explicitly selects another provider.
  return "Доступ отозван. Для подключения понадобится новое приглашение."
}

export async function cloudStatus() {
  const response=await call("/v2/argument-review/status")
  if (response.status === 401) return "Доступ отозван. Введи новое приглашение."
  if (response.status !== 200) return "Нет связи с облаком."
  const info=response.json()
  if (info.version !== 3 || !info.generation || !info.discussion) return "Требуется обновить приложение."
  const l=info.limits
  exhaustedUntil = !l.daily || !l.estimatedBudget ? l.resetUTC*1000 : 0
  if (exhaustedUntil>Date.now()) return dailyReset()
  return "Генерация · " + info.model.split("/").pop() + " · ещё " + l.generationHour +
    " за час. Обсуждение · " + info.dialogueModel.split("/").pop() + " · ещё " + l.dialogueHour +
    " за час. На устройстве до " + l.daily + " запросов сегодня при наличии общего бюджета."
}

export function newRequestId(){return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{
    const n=Math.floor(Math.random()*16)
    return (c==="x"?n:(n&3)|8).toString(16)
  })}
export async function cloudRequest(url:string, body:string, inactive:()=>boolean, register?:(cancel:()=>void)=>void,requestId?:string) {
  const path=url.slice(marker.length)
  const key=requestId||newRequestId()
  let stopped=false
  const cancel=()=>{
    if(!stopped) void call(path+"/"+key+"/cancel","{}").catch(()=>{})
    stopped=true
  }
  register?.(cancel)
  const check=()=>{ if(inactive()) cancel(); else if(!stopped) timer=setTimeout(check,400) }
  let timer=setTimeout(check,400)
  try {
    if(stopped || inactive()) throw Error("cancelled")
    return await call(path,body,"",key)
  } finally { stopped=true; clearTimeout(timer) }
}

export async function storyLimits(){
  const r=await call("/v2/limits")
  if(r.status!==200)return null
  const info=r.json()
  return info.stories?info.limits:null
}
