import { randomBytes, randomInt, timingSafeEqual } from "node:crypto"
import { createServer } from "node:http"

export function pairingService(secret, now = Date.now, isolated = false) {
  const issued = new Set()
  function issueAccess() {
    if (!isolated) return {secret}
    const token = randomBytes(24).toString("hex")
    if (issued.size >= 128) issued.delete(issued.values().next().value)
    issued.add(token)
    return {secret:token}
  }
  let shortCode, host = ""
  function issueCode() {
    shortCode={value:String(randomInt(10000000,100000000)),until:now()+300000,left:5}
    return {code:shortCode.value}
  }
  const tickets = new Map()
  const csrf = randomBytes(32).toString("hex")
  let reset = now() + 60000, starts = 0, claims = 0
  function prune() {
    for (const [id, item] of tickets) if (now() >= item.until) tickets.delete(id)
    if (now() >= reset) { starts = claims = 0; reset = now() + 60000 }
  }
  function handle(req, res) {
    if (req.url !== "/pair/code" && req.url !== "/pair/redeem" && req.url !== "/pair/invite" && req.url !== "/pair/start" && req.url !== "/pair/claim") return false
    const reply = (status, data = {}) => {
      res.writeHead(status, {"Content-Type":"application/json","Cache-Control":"no-store"})
      res.end(JSON.stringify(data))
      return true
    }
    prune()
    if (req.method !== "POST") return reply(405)
    if (req.url === "/pair/redeem") {
      const code = /^Bearer ([0-9]{8})$/.exec(req.headers.authorization || "")?.[1]
      if (!shortCode || now() >= shortCode.until || !code) return reply(410)
      if (!timingSafeEqual(Buffer.from(code), Buffer.from(shortCode.value))) {
        if (--shortCode.left === 0) shortCode = undefined
        return reply(401)
      }
      shortCode = undefined
      return reply(200,issueAccess())
    }
    if (req.url === "/pair/invite" || req.url === "/pair/code") {
      const expected = Buffer.from("Bearer " + secret)
      const supplied = Buffer.from(req.headers.authorization || "")
      if (!issued.has(/^Bearer ([0-9a-f]{48})$/.exec(req.headers.authorization)?.[1]) &&
          (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))) return reply(401)
      if (req.url === "/pair/code") return reply(200,issueCode())
      if ([...tickets.values()].filter(t=>t.invite).length >= 12) return reply(429)
      const id = randomBytes(32).toString("hex")
      tickets.set(id, { invite:true, approved:true, until:now()+600000 })
      return reply(200,{id})
    }
    if (req.url === "/pair/start") {
      if (++starts > 12 || [...tickets.values()].filter(t=>!t.invite).length >= 24) return reply(429)
      let pin
      do { pin = String(randomInt(100000,1000000)) }
      while ([...tickets.values()].some(t=>t.pin===pin))
      const id = randomBytes(32).toString("hex")
      tickets.set(id, { pin, until: now()+180000, approved:false })
      return reply(200,{pin,id})
    }
    if (++claims > 600) return reply(429)
    const id = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || "")?.[1]
    const item = tickets.get(id)
    if (!item) return reply(410)
    if (!item.approved) return reply(202)
    tickets.delete(id)
    return reply(200,issueAccess())
  }
  const admin = createServer({requestTimeout:10000}, async (req,res)=>{
    const done = (status, text) => {
      res.writeHead(status, {"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'"})
      res.end('<meta name="viewport" content="width=device-width"><h2>PARADOX</h2><p>'+text+'</p>')
    }
    if(req.headers.host!=="127.0.0.1:18767") return done(403,"Доступ закрыт.")
    if(req.url==="/token" && req.method==="GET"){
      if (!host) return done(503,"Сервер запускается. Обнови страницу через несколько секунд.")
      const nonce=randomBytes(16).toString("hex")
      res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer",
        "Content-Security-Policy":"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"})
      res.end(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PARADOX · Код подключения</title>
<style>body{background:#edf5f2;color:#163933;font:18px/1.5 system-ui;margin:10vh auto;max-width:470px;padding:20px}main{background:white;border-radius:22px;padding:26px}strong{color:#196357;letter-spacing:3px}h1{font-size:25px}output{display:block;font:bold clamp(28px,9vw,54px) monospace;letter-spacing:.06em;user-select:all}button{background:#196357;color:white;border:0;border-radius:14px;padding:15px 20px;font:inherit;cursor:pointer}small{display:block;overflow-wrap:anywhere;margin:20px 0}</style>
<main><strong>PARADOX</strong><h1>Код подключения ИИ</h1><output id="code">…</output>
<p id="info" aria-live="polite"></p><p>На телефоне открой «Онлайн» → «Подключение ИИ». Введи 8 цифр и нажми «Подключить».</p>
<small>Имя сервера<br><b>${host}</b></small><button id="new">Получить новый код</button>
<small>Новый код отменяет предыдущий. Не передавай его другим людям.</small></main>
<script nonce="${nonce}">
const button=document.getElementById("new"), code=document.getElementById("code"), info=document.getElementById("info")
let timer
async function issue(){
  clearInterval(timer)
  button.disabled=true
  code.textContent="…"
  info.textContent=""
  try{
    const response=await fetch("/token",{method:"POST",headers:{"X-Paradox-CSRF":"${csrf}"}})
    if(!response.ok) throw Error()
    const result=await response.json()
    code.textContent=result.code
    const end=Date.now()+300000
    function tick(){
      const left=Math.ceil((end-Date.now())/1000)
      if(left<=0){clearInterval(timer);code.textContent="—";info.textContent="Срок истёк. Получи новый код.";return}
      info.textContent="Одноразовый код · осталось "+Math.floor(left/60)+":"+String(left%60).padStart(2,"0")
    }
    timer=setInterval(tick,1000);tick()
  }catch{info.textContent="Обнови страницу и проверь, запущен ли сервер."}
  finally{button.disabled=false}
}
button.onclick=issue
issue()
</script></html>`)
      return
    }
    if(req.url==="/token" && req.method==="POST" && host && req.headers["x-paradox-csrf"]===csrf){
      res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"})
      return res.end(JSON.stringify(issueCode()))
    }
    if(req.url!=="/approve" || req.method!=="POST") return done(403,"Доступ закрыт.")
    let raw = ""
    for await(const part of req) {
      raw += part
      if(raw.length > 512) return done(413,"Слишком большой запрос.")
    }
    const form = new URLSearchParams(raw)
    if(form.get("csrf")!==csrf) return done(403,"Обнови страницу подключения на компьютере.")
    prune()
    const item = [...tickets.values()].find(t=>t.pin===form.get("pin"))
    if(!item || item.approved) return done(404,"Проверь цифры на телефоне. Запрос действует три минуты.")
    item.approved = true
    done(200,"Доступ подтверждён. Вернись в приложение на телефоне. Эту вкладку можно закрыть.")
  })
  return {admin, handle, csrf, authorize:token=>issued.has(token), setHost(name){ if(/^[a-z0-9-]{1,63}$/.test(name)) host=name }}
}
