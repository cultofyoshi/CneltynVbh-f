import assert from "node:assert/strict"
import {readFile} from "node:fs/promises"
import {resolve} from "node:path"
import {pathToFileURL} from "node:url"
const bundle=await readFile(process.argv[2],"utf8")
const {createSession}=await import(pathToFileURL(resolve(process.argv[3])))
for (const [width,height] of [[320,480],[360,800],[390,844],[412,915]]) {
  const session=await createSession(bundle,{width,height,safeArea:[24,0,34,0]})
  async function tap(name,screen) {
    const node=session.find(name)
    assert.ok(node,name)
    const viewport=session.find("page-scroll").rect
    const center=node.rect.y+node.rect.height/2
    if(!["back-home","passage-back"].includes(name) && center>viewport.y+viewport.height)
      await session.scroll(center-viewport.y-viewport.height/2)
    await session.tap(name)
    assert.equal(session.screenName(),screen)
  }
  try{
    await tap("open-online","online")
    await tap("open-connection","provider")
    await tap("choose-cloud","cloud")
    assert.equal(session.find("cloud-code"),null)
    await tap("cloud-decline","provider")
    await tap("choose-cloud","cloud")
    await tap("cloud-consent","cloud")
    assert.ok(session.find("cloud-code"))
    await tap("cloud-activate","cloud")
    await session.wait(50)
    assert.ok(session.find("cloud-message"))
    await tap("cloud-own","connection")
    assert.ok(session.find("pair-code"))
    await tap("back-home","home")
    console.log(width,height,"cloud consent, invalid invite, own server, return OK")
  }finally{session.dispose()}
}
