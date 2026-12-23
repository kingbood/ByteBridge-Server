import {randomBytes,randomInt,sign} from 'node:crypto'
import {hash,requireThat as check} from './ledger.mjs'

export const nativeMethods=['pair','poll','sync','deactivate-native','logout']
const device=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id)
const secret=()=>randomBytes(32).toString('base64url')
const label=v=>typeof v==='string'&&v.trim().length>0&&v.length<=72&&!/[\x00-\x1f\x7f]/.test(v)
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const code=()=>Array.from({length:8},()=>alphabet[randomInt(alphabet.length)]).join('')
const day=86400000
export function testerPortal({db,clock,subscriptionKey},service,rights){
 db.exec(`CREATE TABLE IF NOT EXISTS bb_pairing(
  secret TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, device TEXT NOT NULL, label TEXT NOT NULL,
  actor TEXT REFERENCES accounts(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS bb_tokens(
  digest TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  device TEXT NOT NULL, expires INTEGER NOT NULL, UNIQUE(actor,device));`)
 const run=(s,...p)=>db.prepare(s).run(...p),one=(s,...p)=>db.prepare(s).get(...p)
 function validActor(id){
  const u=one('SELECT a.login FROM accounts a JOIN members m ON m.id=a.id WHERE a.id=? AND m.blocked=0',id)
  check(u,401,'Войдите снова.')
  return u.login
 }
 function confirm(actor,userCode){
  check(typeof userCode==='string'&&/^[A-Z0-9]{8}$/.test(userCode))
  const row=run('UPDATE bb_pairing SET actor=? WHERE code=? AND expires>? AND actor IS NULL',actor,hash(userCode),clock())
  check(row.changes,409,'Код истёк или уже использован.')
  return {ok:true}
 }
 function revoke(actor,id){
  if(id)run('DELETE FROM bb_tokens WHERE actor=? AND device=?',actor,id)
  else run('DELETE FROM bb_tokens WHERE actor=?',actor)
  run('DELETE FROM bb_pairing WHERE actor=?',actor)
 }
 function result(actor,id,activate,name){
  const now=clock(),displayName=validActor(actor)
  let devices=service.devices(actor)
  if(activate&&!devices.some(d=>d.id===id)&&service.quota(actor).devices.remaining>0){
   check(label(name));devices=service.activate(actor,id,name)
  }
  const activated=!!devices.find(d=>d.id===id)?.enabled
  if(activated)service.touch(actor,id)
  const {tier,state,endsAt,beta,founder,features,experimental,revision}=rights(actor,activated)
  const expiresAt=Math.min(now+3*day,endsAt>now?endsAt:Infinity)
  const claims={v:1,aud:'ByteBridge.Tester',actor,displayName,deviceId:id,activated,tier,state,endsAt,
   issuedAt:now,expiresAt,revision,features,experimental,founder,beta}
  const bytes=Buffer.from(JSON.stringify(claims))
  const signature=sign('sha256',bytes,{key:subscriptionKey,dsaEncoding:'ieee-p1363'}).toString('base64url')
  return {proof:{payload:bytes.toString('base64url'),signature},devices}
 }
 function native(action,b,authorization){
  const id=b.deviceId,now=clock()
  check(device(id))
  if(action==='pair'){
   check(label(b.label))
   run('DELETE FROM bb_pairing WHERE expires<=?',now)
   run('DELETE FROM bb_tokens WHERE expires<=?',now)
   const userCode=code(),deviceCode=secret(),expiresAt=now+300000
   run('INSERT INTO bb_pairing(secret,code,device,label,expires) VALUES(?,?,?,?,?)',hash(deviceCode),hash(userCode),id,b.label,expiresAt)
   return {userCode,deviceCode,expiresAt}
  }
  if(action==='poll'){
   check(typeof b.deviceCode==='string')
   const ticket=one('SELECT * FROM bb_pairing WHERE secret=? AND device=? AND expires>?',hash(b.deviceCode),id,now)
   check(ticket,401,'Связывание истекло.')
   if(!ticket.actor)return {pending:true}
   run('DELETE FROM bb_pairing WHERE secret=?',ticket.secret)
   const token=secret()
   run('INSERT OR REPLACE INTO bb_tokens VALUES(?,?,?,?)',hash(token),ticket.actor,id,now+30*day)
   return {token,...result(ticket.actor,id,true,ticket.label)}
  }
  const raw=/^Bearer ([\w-]{43})$/.exec(authorization||'')?.[1]
  const actor=raw&&one('SELECT actor FROM bb_tokens WHERE digest=? AND device=? AND expires>?',hash(raw),id,now)?.actor
  check(actor,401,'Сессия истекла.')
  validActor(actor)
  if(action==='logout'){revoke(actor,id);return {ok:true}}
  if(action==='deactivate-native'){
   check(device(b.targetId));service.deactivate(actor,b.targetId);revoke(actor,b.targetId)
   return {devices:service.devices(actor)}
  }
  check(action==='sync',404)
  return result(actor,id,b.activate===true,b.label)
 }
 return {confirm,native,revoke}
}
