import test from "node:test"
import assert from "node:assert/strict"
import {createServer,request} from "node:http"
import {once} from "node:events"
import {randomBytes} from "node:crypto"
import {pairingService} from "../server/pairing.mjs"

test("Local issuer and authorised phone can mint a short code, with expiry, replacement, attempt cap and single use",async t=>{
  let time=0
  const secret=randomBytes(24).toString("hex")
  const p=pairingService(secret,()=>time)
  p.setHost("example")
  const api=createServer((req,res)=>{if(!p.handle(req,res))res.writeHead(404).end()})
  for(const s of [p.admin,api]){
    s.listen(0,"127.0.0.1")
    await once(s,"listening")
    t.after(()=>s.close())
  }
  const route=s=>"http://127.0.0.1:"+s.address().port
  const issue=(csrf=p.csrf,host="127.0.0.1:18767")=>new Promise((resolve,reject)=>{
    const req=request(route(p.admin)+"/token",{method:"POST",headers:{Host:host,"x-paradox-csrf":csrf}},res=>{
      let body=""
      res.on("data",chunk=>body+=chunk)
      res.on("end",()=>resolve(res.statusCode===200?JSON.parse(body).code:res.statusCode))
    })
    req.on("error",reject)
    req.end()
  })
  const use=code=>fetch(route(api)+"/pair/redeem",{method:"POST",headers:{authorization:"Bearer "+code}})
  assert.equal((await fetch(route(api)+"/token")).status,404)
  assert.equal(await issue("bad"),403)
  assert.equal(await issue(p.csrf,"example.org"),403)
  const mobile=key=>fetch(route(api)+"/pair/code",{method:"POST",headers:key?{authorization:"Bearer "+key}:{}})
  assert.equal((await mobile()).status,401)
  assert.equal((await mobile(randomBytes(24).toString("hex"))).status,401)
  const result=await mobile(secret)
  assert.equal(result.headers.get("cache-control"),"no-store")
  const {code}=await result.json()
  assert.match(code,/^[0-9]{8}$/)
  assert.deepEqual(await (await use(code)).json(),{secret})
  assert.equal((await use(code)).status,410)
  const first=await issue()
  assert.match(first,/^[0-9]{8}$/)
  const next=await issue()
  if(first!==next) assert.equal((await use(first)).status,401)
  assert.deepEqual(await (await use(next)).json(),{secret})
  assert.equal((await use(next)).status,410)
  const expired=await issue()
  time=300000
  assert.equal((await use(expired)).status,410)
  const last=await issue()
  for(let i=0;i<5;i++) assert.equal((await use("0"+last.slice(1))).status,401)
  assert.equal((await use(last)).status,410)
})
