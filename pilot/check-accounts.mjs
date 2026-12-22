import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {open,saveCopy} from './store.mjs'
import {application} from './server.mjs'
import {totp} from './accounts.mjs'
function currentCode(encoded,time){
  const bits=[...encoded].map(c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('')
  return totp(Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2))),Math.floor(time/30000))
}
test('Closed beta consent, second factor, recovery, session revocation and deletion',async t=>{
  assert.equal(totp(Buffer.from('12345678901234567890'),1),'287082')
  const dir=mkdtempSync(join(tmpdir(),'bb-login-'))
  let time=Date.now()
  const store=open(join(dir,'db'),()=>time),{db}=store
  const port=39146,origin='http://127.0.0.1:'+port,server=application(store,origin)
  server.listen(port,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();db.close();rmSync(dir,{recursive:true,force:true})})
  async function req(path,data,status,cookie=''){
    const r=await fetch(origin+path,{method:data?'POST':'GET',headers:{origin,cookie,'content-type':'application/json'},body:data?JSON.stringify(data):undefined})
    const d=await r.json()
    assert.equal(r.status,status,path+' '+d.error)
    return {...d,cookie:r.headers.get('set-cookie')?.split(';')[0]}
  }
  const credentials=admin=>({login:admin?'operator':'test_user',password:randomBytes(18).toString('hex'),invite:store.invite(admin),terms:'beta-1',privacy:'beta-1'})
  const op=credentials(true),secret=store.security.adminKey(op.invite)
  await req('/auth/register',op,403)
  op.otp=currentCode(secret,time)
  const admin=await req('/auth/register',op,200)
  await req('/auth/login',op,403)
  time+=60001
  op.otp=currentCode(secret,time)
  const signedIn=await req('/auth/login',op,200)
  await req('/auth/delete',{password:op.password,confirm:true,otp:currentCode(secret,time+30000)},403,signedIn.cookie)
  await req('/auth/reset',{...op,otp:null,recovery:admin.recovery},403)
  const replacement=store.security.rotate(op.login,'totp')
  assert.notEqual(secret,replacement)
  await req('/auth/login',{...op,otp:currentCode(replacement,time)},200)
  await req('/auth/me',null,401,admin.cookie)
  const user=credentials(false)
  await req('/auth/register',{...user,privacy:undefined},400)
  const first=await req('/auth/register',user,200)
  const id=(await req('/auth/me',null,200,first.cookie)).id
  const reset={login:user.login,password:randomBytes(18).toString('hex'),recovery:first.recovery}
  const updated=await req('/auth/reset',reset,200)
  assert.notEqual(updated.recovery,first.recovery)
  await req('/auth/me',null,401,first.cookie)
  await req('/auth/reset',reset,403)
  await req('/auth/login',user,403)
  const next=await req('/auth/recovery',reset,200,updated.cookie)
  await req('/auth/me',null,401,updated.cookie)
  await saveCopy(store,join(dir,'copy'))
  const copy=open(join(dir,'copy'))
  assert.equal(copy.db.prepare('select count(*) n from account_auth where rescue is not null').get().n,0)
  copy.db.close()
  time+=60001
  const del={password:reset.password,confirm:true}
  await req('/auth/delete',{...del,confirm:false},400,next.cookie)
  await req('/auth/delete',{...del,password:user.password},403,next.cookie)
  db.prepare("INSERT INTO lots VALUES('lot',?,'{}','reserved',1,'photos')").run(id)
  db.prepare("INSERT INTO orders(id,buyer,lot,state,created) VALUES('ord','another','lot','received',1)").run()
  await req('/auth/delete',del,409,next.cookie)
  db.exec("UPDATE orders SET state='done'")
  db.prepare("INSERT INTO jobs(id,actor,lot,claimed,expires) VALUES('test',?,'lot',?,?)").run(id,time,time+30000)
  db.exec("INSERT INTO recovery_keys(job,binding) VALUES('test','session')")
  db.exec("INSERT INTO device_bindings(job,digest) VALUES('test','stamp')")
  await req('/auth/delete',del,409,next.cookie)
  time+=60001
  await req('/auth/delete',del,200,next.cookie)
  await req('/auth/me',null,401,next.cookie)
  for(const name of ['members','accounts','lots','orders','account_auth','jobs','recovery_keys','device_bindings']){
    assert.equal(db.prepare('SELECT count(*) n FROM '+name).get().n,['members','accounts','account_auth'].includes(name)?1:0)
  }
})
