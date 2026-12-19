import { once } from "node:events"
import { readFile, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { createReviewServer } from "../server/argument-review.mjs"
import { reserve } from "../server/model-queue.mjs"
import { generationRoute } from "../server/dilemma-generation.mjs"

const rows = (await readFile("dist/quality151-final.jsonl","utf8")).trim().split("\n").map(JSON.parse)
const results = rows.filter(row => row.mode === "reserve" && row.result).map(row => row.result)
assert.equal(results.length,10)
const dir = await mkdtemp(join(tmpdir(),"paradox-reserve-"))
const times = []
try {
  for (const result of results) {
    // Replay the real generated item at its original time, before its TTL expires.
    const options = { file: join(dir,"cache.json"), model:"gemma3:12b", now:()=>Date.parse(result.createdAt) }
    assert.ok(reserve(options).add(result))
    const pool = reserve(options)
    const token = randomBytes(24).toString("hex")
    const server = createReviewServer(()=>null,{clientTokens:[token],generate:()=>null,pool}).listen(0,"127.0.0.1")
    await once(server,"listening")
    try {
      const start = performance.now()
      const response = await fetch("http://127.0.0.1:"+server.address().port+generationRoute,{
        method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
        body:JSON.stringify({mode:"surprise",difficulty:"mixed"}),
      })
      assert.equal(response.status,200)
      assert.equal((await response.json()).id,result.id)
      times.push(performance.now()-start)
      assert.equal(reserve(options).list().length,0)
    } finally {server.close()}
  }
} finally { await rm(dir,{recursive:true}) }
times.sort((a,b)=>a-b)
console.log("ms",times,"mean",times.reduce((a,b)=>a+b)/10,"median",(times[4]+times[5])/2)
