import {ollamaStory} from './stories.mjs'
import { reserve } from "./model-queue.mjs"
import { invitePage } from "./invite-page.mjs"
import { pairingService } from "./pairing.mjs"
import { createReviewServer, ollamaReview } from "./argument-review.mjs"
import { ollamaGeneration } from "./dilemma-generation.mjs"
import { randomBytes } from "node:crypto"
import { spawn } from "node:child_process"
import { createRequire } from "node:module"
import { mkdirSync, writeFileSync, existsSync, createReadStream, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { homedir } from "node:os"
import { once } from "node:events"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const dir = join(process.env.LOCALAPPDATA || homedir(), "ParadoxOnline")
const exe = join(dir, "cloudflared.exe")
const apk = resolve(root, "dist/paradox-1.6.3-30-debug.apk")
const download = "/" + randomBytes(20).toString("hex") + "/PARADOX.apk"
const secret = randomBytes(24).toString("hex")
const pairing = pairingService(secret, Date.now, true)
const model = process.env.PARADOX_MODEL || "gemma3:12b"
const page = join(dir, "Connect.html")
mkdirSync(dir, {recursive:true, mode:0o700})

function qr(value) {
  const require = createRequire(import.meta.url)
  try {
    const pkg = join(root, ".lecodes/tools/package/node_modules/qrcode-terminal/vendor/QRCode")
    const QR = require(pkg)
    const matrix = new QR(-1, require(join(pkg, "QRErrorCorrectLevel")).M)
    matrix.addData(value)
    matrix.make()
    const n = matrix.getModuleCount()
    let path = ""
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) if (matrix.isDark(y,x)) path += "M"+x+" "+y+"h1v1h-1z"
    return '<svg viewBox="-4 -4 '+(n+8)+' '+(n+8)+'" shape-rendering="crispEdges"><path d="'+path+'"/></svg>'
  } catch { return "" }
}
function render(host) {
  pairing.setHost(host)
  const code = "px1-" + host + "." + secret
  const link = "https://" + host + ".trycloudflare.com" + download
  writeFileSync(page, `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';base-uri 'none';form-action http://127.0.0.1:18767">
<title>PARADOX · Подключение</title><style>
*{box-sizing:border-box}body{font:17px/1.5 system-ui;color:#183d37;background:#edf5f2;max-width:980px;margin:5vh auto;padding:0 24px}header{font-weight:750;letter-spacing:3px}h1{line-height:1.15}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:18px}article{background:white;border-radius:20px;padding:20px}h2{font-size:21px;margin:0}svg{display:block;width:min(100%,290px);margin:auto}a{color:#196357}code{display:block;font:15px monospace;overflow-wrap:anywhere;user-select:all;padding:10px;background:#eff7f4}small{display:block;margin:20px 0}
</style><header>PARADOX / 1.6.3</header><h1>Подключи телефон к ИИ</h1>
<article style="margin-bottom:18px"><h2>Подтвердить телефон</h2>
<p>В приложении открой «Онлайн» → «Подключение ИИ» → «Другие способы подключения». Имя сервера на случай смены адреса — <strong>${host}</strong>.</p>
<form action="http://127.0.0.1:18767/approve" method="post" target="_blank" rel="noopener noreferrer">
<input type="hidden" name="csrf" value="${pairing.csrf}"><input name="pin" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="6 цифр с телефона" required style="font:inherit;padding:12px;width:200px">
<button style="font:inherit;background:#18584c;color:white;border:0;border-radius:10px;padding:14px">Подтвердить доступ</button></form>
<small>Вводи цифры только со своего устройства. Запрос действует три минуты. Можно также использовать QR ниже.</small></article>
<main><article><h2>1. Установи приложение</h2><p>Открой ссылку камерой Android и установи APK поверх предыдущей версии.</p>
${qr(link)}<a href="${link}" rel="noreferrer">Скачать PARADOX 1.6.3</a></article>
<article><h2>2. Скопируй личный код</h2><p>Считай QR как текст и скопируй целиком. В PARADOX открой «Онлайн» → «Подключение ИИ», вставь код и нажми «Подключить».</p>
${qr(code)}<code>${code}</code></article></main>
<small>Не публикуй эту страницу или код. Доступ действует, пока работает туннель. После перезапуска открой эту страницу заново и обнови код в приложении. Компьютер с Ollama должен оставаться включённым. Сообщения проходят через Cloudflare.</small></html>`, {mode:0o600})
  console.log("PARADOX ready. Open " + page)
}
const tags = await fetch("http://127.0.0.1:11434/api/tags", { signal: AbortSignal.timeout(6000) }).then(r => r.json())
if (!tags.models.some(m => m.name === model)) throw Error("Install Ollama model " + model)
const server = createReviewServer(ollamaReview({model}), {clientTokens:[secret], authorize:pairing.authorize,
  pool: process.env.PARADOX_PREFETCH === "0" ? null : reserve({file:join(dir,"reserve.json"),model}),
  stories:ollamaStory({model}), generate:ollamaGeneration({model}),
  async health() {
    const response = await fetch("http://127.0.0.1:11434/api/ps",{signal:AbortSignal.timeout(2000)})
    const loaded = (await response.json()).models.some(item=>item.name===model)
    return loaded ? "ready" : "cold"
  }, downloadApk(req,res) {
  if(invitePage(req,res,download)) return true
  if(pairing.handle(req,res)) return true
  if(req.method!=="GET" || req.url!==download || !existsSync(apk)) return false
  res.writeHead(200, {"Content-Type":"application/vnd.android.package-archive","Content-Disposition":'attachment; filename="PARADOX-1.6.3.apk"', "Content-Length":statSync(apk).size,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"})
  const file=createReadStream(apk)
  res.on("close",()=>file.destroy())
  file.on("error",()=>res.destroy()).pipe(res)
  return true
}})
pairing.admin.listen(18767,"127.0.0.1")
await once(pairing.admin,"listening")
server.listen(18766, "127.0.0.1")
await once(server,"listening")
const child = spawn(existsSync(exe)?exe:"cloudflared", ["tunnel","--no-autoupdate","--protocol","http2","--url","http://127.0.0.1:18766"], {windowsHide:true,stdio:["ignore","pipe","pipe"]})
const timer = setTimeout(()=>{console.error("Tunnel did not start"); child.kill()},90000)
let connected = false
let logs = ""
for(const stream of [child.stdout,child.stderr]) stream.on("data",chunk=>{
  logs=(logs+chunk.toString()).slice(-8000)
  const host=logs.match(/https:\/\/([a-z0-9-]+)\.trycloudflare\.com/i)?.[1]
  if(host && !connected) { connected=true;clearTimeout(timer);render(host) }
  if(/ERR|Registered tunnel connection/.test(chunk.toString())) console.error(chunk.toString().replace(/[a-z0-9-]+\.trycloudflare\.com/ig,"[tunnel]"))
})
process.on("exit",()=>child.kill())
for(const event of ["SIGINT","SIGTERM"]) process.on(event,()=>child.kill())
child.on("exit",()=>{clearTimeout(timer);pairing.admin.close();server.close();process.exitCode=1})
