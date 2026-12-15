import test from "node:test"
import assert from "node:assert/strict"
import {createServer} from "node:http"
import {once} from "node:events"
import {randomBytes} from "node:crypto"
import {pairingService} from "../server/pairing.mjs"
import {invitePage} from "../server/invite-page.mjs"
import {parseInvitation} from "../src/connection.ts"

test("Only exact invitation URLs pass validation",()=>{
  const ticket=randomBytes(32).toString("hex")
  for(const url of ["https://example.trycloudflare.com/join#"+ticket,"paradoxai://join/example/"+ticket]){
    assert.deepEqual(parseInvitation(url),{host:"example",ticket})
    for(const bad of [url+"a",url.slice(0,-1),url.replace("example","bad.example"),url.replace("example","-bad")])
      assert.equal(parseInvitation(bad),null)
  }
})

test("An authorised phone creates a single-use invitation with a ten minute lifetime",async t=>{
  let time=0
  const secret=randomBytes(24).toString("hex")
  const p=pairingService(secret,()=>time)
  const api=createServer((req,res)=>{
    if(!invitePage(req,res,"/test.apk")&&!p.handle(req,res))res.writeHead(404).end()
  })
  api.listen(0,"127.0.0.1")
  await once(api,"listening")
  t.after(()=>api.close())
  const root="http://127.0.0.1:"+api.address().port
  const post=(route,key)=>fetch(root+"/pair/"+route,{method:"POST",headers:key?{Authorization:"Bearer "+key}:{}})
  assert.equal((await post("invite")).status,401)
  assert.equal((await post("invite",randomBytes(24).toString("hex"))).status,401)
  const {id}=await (await post("invite",secret)).json()
  assert.match(id,/^[a-f0-9]{64}$/)
  const page=await fetch(root+"/join#"+id)
  assert.equal(page.headers.get("cache-control"),"no-store")
  const html=await page.text()
  assert.ok(html.includes("Открыть PARADOX")&&!html.includes(id)&&!html.includes(secret))
  const results=await Promise.all([post("claim",id),post("claim",id)])
  assert.deepEqual(results.map(x=>x.status).sort(),[200,410])
  assert.deepEqual(await results.find(x=>x.ok).json(),{secret})
  const next=await (await post("invite",secret)).json()
  for(let i=1;i<12;i++) assert.equal((await post("invite",secret)).status,200)
  assert.equal((await post("invite",secret)).status,429)
  time=600000
  assert.equal((await post("claim",next.id)).status,410)
  assert.equal((await post("invite",secret)).status,200)
})
