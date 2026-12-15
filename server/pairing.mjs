import { randomBytes, randomInt, timingSafeEqual } from "node:crypto"
import { createServer } from "node:http"

export function pairingService(secret, now = Date.now) {
  const tickets = new Map()
  const csrf = randomBytes(32).toString("hex")
  let reset = now() + 60000, starts = 0, claims = 0
  function prune() {
    for (const [id, item] of tickets) if (now() >= item.until) tickets.delete(id)
    if (now() >= reset) { starts = claims = 0; reset = now() + 60000 }
  }
  function handle(req, res) {
    if (req.url !== "/pair/invite" && req.url !== "/pair/start" && req.url !== "/pair/claim") return false
    const reply = (status, data = {}) => {
      res.writeHead(status, {"Content-Type":"application/json","Cache-Control":"no-store"})
      res.end(JSON.stringify(data))
      return true
    }
    prune()
    if (req.method !== "POST") return reply(405)
    if (req.url === "/pair/invite") {
      const expected = Buffer.from("Bearer " + secret)
      const supplied = Buffer.from(req.headers.authorization || "")
      if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return reply(401)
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
    return reply(200,{secret})
  }
  const admin = createServer({requestTimeout:10000}, async (req,res)=>{
    const done = (status, text) => {
      res.writeHead(status, {"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'"})
      res.end('<meta name="viewport" content="width=device-width"><h2>PARADOX</h2><p>'+text+'</p>')
    }
    if(req.headers.host!=="127.0.0.1:18767" || req.url!=="/approve" || req.method!=="POST") return done(403,"Доступ закрыт.")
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
  return {admin, handle, csrf}
}
