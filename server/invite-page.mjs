export function invitePage(req, res, download) {
  if (req.url !== "/join" || !["GET","HEAD"].includes(req.method)) return false
  res.writeHead(200, {
    "Content-Type":"text/html; charset=utf-8",
    "Cache-Control":"no-store", "Referrer-Policy":"no-referrer",
    "X-Robots-Tag":"noindex, nofollow",
    "Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"
  })
  res.end(`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>PARADOX · Приглашение</title><style>
body{background:#102f2c;color:#f3fff9;font:17px/1.5 system-ui;margin:0}main{max-width:460px;margin:9vh auto;padding:24px}small{color:#92dbc4;font-weight:700;letter-spacing:3px}h1{font-size:34px;line-height:1.12}p{color:#c0dbd2}a{display:block;color:#a6e7d0;padding:16px 0;margin-top:12px}#open{color:#10372e;background:#a6e7d0;padding:17px;border-radius:14px;text-decoration:none;font-weight:bold;text-align:center}[hidden]{display:none!important}</style>
<main><small>PARADOX</small><h1>Подключение ИИ</h1>
<p id="info">Ссылка неполная. Запроси новое приглашение на подключённом телефоне.</p>
<a hidden id="open">Открыть PARADOX</a>
<a hidden id="install" href="${download}">Скачать APK для Android</a></main>
<script>
const ticket=location.hash.slice(1)
const host=location.hostname.split('.')[0]
if(/^[a-f0-9]{64}$/.test(ticket) && /^[a-z0-9-]+$/.test(host)){
  const open=document.getElementById('open')
  open.href='intent://join/'+host+'/'+ticket+'#Intent;scheme=paradoxai;package=com.cultofyoshi.paradox;end'
  open.hidden=false
  document.getElementById('install').hidden=false
  document.getElementById('info').textContent='Если приложение уже установлено, открой его. Иначе установи APK и вернись сюда. Ссылка действует 10 минут с момента создания. Если браузер не открыл приложение, вставь ссылку в разделе «Онлайн → Подключение ИИ».'
}
</script></html>`)
  return true
}
