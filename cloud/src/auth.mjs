export async function digest(text){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
export function reply(status,body={}){
  return Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
}
export async function activate(req,db,now){
  const code=req.headers.get('Authorization')?.match(/^Invite ([a-f0-9]{32})$/)?.[1]
  if(!code) return reply(401)
  const bucket=await digest(Math.floor(now/600)+'/'+(req.headers.get('CF-Connecting-IP')||'local'))
  const attempt=await db.prepare('INSERT INTO attempts VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET tries=tries+1 WHERE tries<8 RETURNING tries')
    .bind(bucket,now+600).first()
  if(!attempt) return reply(429)
  const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
  const id=crypto.randomUUID()
  // The UNIQUE invitation constraint makes a racing second redemption a no-op.
  const row=await db.prepare('INSERT OR IGNORE INTO devices(id,digest,invitation,created) SELECT ?,?,digest,? FROM invites WHERE digest=? AND expires>? RETURNING id')
    .bind(id,await digest(token),now,await digest(code),now).first()
  await db.prepare('DELETE FROM attempts WHERE expires<?').bind(now).run()
  return row ? reply(200,{token,id}) : reply(410)
}
// Temporary benchmark devices have a separate lifetime. Ordinary devices retain their existing access.
export const probeLifetime=86400
export async function device(req,db,now){
  const token=req.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
  if(!token) return null
  return db.prepare('SELECT devices.id,invites.probe FROM devices JOIN invites ON invitation=invites.digest WHERE devices.digest=? AND revoked=0 AND (invites.probe IS NULL OR devices.created>?)').bind(await digest(token),now-probeLifetime).first()
}
