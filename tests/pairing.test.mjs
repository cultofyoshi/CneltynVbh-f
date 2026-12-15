import test from "node:test"
import assert from "node:assert/strict"
import {createServer} from "node:http"
import {once} from "node:events"
import {pairingService} from "../server/pairing.mjs"
import {serverName} from "../src/connection.ts"

test("Only a tunnel slug can be used as the phone destination",()=>{
  assert.equal(serverName(" https://test-example.trycloudflare.com/ "), "test-example")
  for (const host of ["evil.org", "a@b", "test/path", "a:12", "a.b.trycloudflare.com"]) {
    assert.equal(serverName(host),"")
  }
})
test("A claim needs local confirmation, expires, and cannot be reused",async t=>{
  let time=0
  const p=pairingService("test-secret",()=>time)
  const api=createServer((req,res)=>{if(!p.handle(req,res))res.writeHead(404).end()})
  for (const server of [api,p.admin]) {
    server.listen(0,"127.0.0.1")
    await once(server,"listening")
    t.after(()=>server.close())
  }
  const route=server=>"http://127.0.0.1:"+server.address().port
  const post=(path,id)=>fetch(route(api)+"/pair/"+path,{method:"POST",headers:{Authorization:"Bearer "+id}})
  const {pin,id}=await (await post("start")).json()
  assert.equal((await post("claim",pin)).status,410)
  assert.equal((await post("claim",id)).status,202)
  assert.equal((await fetch(route(api)+"/approve",{method:"POST"})).status,404)
  const approve=async csrf=>{
    const {request}=await import("node:http")
    return new Promise((resolve,reject)=>{
      const req=request(route(p.admin)+"/approve",{method:"POST",headers:{Host:"127.0.0.1:18767"}},res=>{
        res.resume()
        resolve(res.statusCode)
      })
      req.on("error",reject)
      req.end(new URLSearchParams({pin,csrf}).toString())
    })
  }
  assert.equal(await approve("wrong"),403)
  assert.equal(await approve(p.csrf),200)
  assert.deepEqual(await (await post("claim",id)).json(),{secret:"test-secret"})
  assert.equal((await post("claim",id)).status,410)
  const next=await (await post("start")).json()
  time+=180001
  assert.equal((await post("claim",next.id)).status,410)
})
