import assert from 'node:assert/strict'
import {invite,revoke} from '../admin.mjs'

const root='https://paradox-api.yarullindanya2009.workers.dev/v2/'
const headers={'X-Paradox-Version':'3'}
const request=async (path,auth,method='GET')=>fetch(root+path,{
  method,headers:{...headers,Authorization:auth},redirect:'error'
})
const status='argument-review/status'
const code=invite()
const activate=()=>request('activate','Invite '+code,'POST')
const response=await activate()
assert.equal(response.status,200)
const {token,id}=await response.json()
const access='Bearer '+token
try {
  assert.equal((await activate()).status,410)
  assert.equal((await request(status,'Bearer '+'0'.repeat(64))).status,401)
  assert.equal((await request(status,access)).status,200)
  assert.equal((await request('limits',access)).status,200)
  assert.equal((await request('revoke',access,'POST')).status,200)
  assert.equal((await request(status,access)).status,401)
  console.log('activation, replay, invalid key, status, limits, revocation OK')
} finally { revoke(id) }
