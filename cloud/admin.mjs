import { randomBytes, createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const directory = fileURLToPath(new URL('.',import.meta.url))
function execute(sql) {
  const cmd = resolve(directory,'node_modules/wrangler/bin/wrangler.js')
  const result = spawnSync(process.execPath,[cmd,'d1','execute','paradox-cloud-db','--remote','--json','--command',sql],
    {cwd:directory,encoding:'utf8',env:{...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true'}})
  if (result.status !== 0) throw Error('Проверь вход Wrangler и доступ к D1')
  return JSON.parse(result.stdout)[0].results
}
export function invite(probe) {
  if(probe && !['gemma','oss','llama'].includes(probe)) throw Error('Недопустимая модель')
  const code = randomBytes(16).toString('hex')
  const digest = createHash('sha256').update(code).digest('hex')
  execute("INSERT INTO invites VALUES ('"+digest+"',unixepoch()+600,"+(probe?"'"+probe+"'":"NULL")+")")
  return code
}
export function revoke(id) {
  if(!/^[a-f0-9-]{36}$/.test(id)) throw Error('Укажи ID устройства')
  return execute("UPDATE devices SET revoked=1 WHERE id='"+id+"' RETURNING id")
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  switch(process.argv[2]){
    case 'invite': console.log(invite()); break
    case 'list': console.table(execute("SELECT id,datetime(created,'unixepoch') AS utc, count(*) OVER() AS active FROM devices WHERE revoked=0")); break
    case 'revoke': console.table(revoke(process.argv[3])); break
    case 'usage': console.table(execute("SELECT model,kind,state,count(*) AS requests,sum(reserved) AS reserved,round(sum(estimate),2) AS estimated FROM jobs WHERE started>=unixepoch('now','start of day') GROUP BY model,kind,state")); break
    default: console.log('invite | list | revoke ID | usage')
  }
}
