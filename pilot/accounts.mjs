import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {hash,requireThat as check} from './ledger.mjs'

// RFC 6238, SHA-1 for compatibility with authenticator apps. Derive a distinct
// key per enrollment from a random nonce and secret material outside SQLite.
function base32(bytes){
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let out='',bits=0,n=0
  for(const byte of bytes){
    n=(n<<8)|byte
    bits+=8
    while(bits>=5){bits-=5;out+=alphabet[(n>>>bits)&31]}
  }
  if(bits)out+=alphabet[(n<<(5-bits))&31]
  return out
}
export function totp(key,step){
  const counter=Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const mac=createHmac('sha1',key).update(counter).digest()
  return String((mac.readUInt32BE(mac[19]&15)&0x7fffffff)%1000000).padStart(6,'0')
}
export const termsVersion='beta-1'
export function accounts(db,key,clock){
  const master=createHmac('sha256',key.export({type:'pkcs8',format:'der'})).update('ByteBridge/account-totp/v1').digest()
  const secret=nonce=>createHmac('sha256',master).update(nonce).digest().subarray(0,20)
  const read=(sql,...args)=>db.prepare(sql).get(...args)
  const run=(sql,...args)=>db.prepare(sql).run(...args)
  db.exec(`CREATE TABLE IF NOT EXISTS account_auth(
    actor TEXT PRIMARY KEY, nonce TEXT, lastStep INTEGER NOT NULL DEFAULT -1,
    rescue TEXT, terms TEXT, privacy TEXT, agreedAt INTEGER);
    DELETE FROM sessions WHERE actor IN (SELECT id FROM accounts WHERE admin=1)
    AND NOT EXISTS (SELECT 1 FROM account_auth WHERE actor=sessions.actor AND nonce IS NOT NULL);`)

  function factor(id,otp){
    const row=read('SELECT nonce,lastStep FROM account_auth WHERE actor=?',id)
    const error='Введите новый шестизначный код из приложения для аутентификации.'
    check(row?.nonce&&typeof otp==='string'&&/^\d{6}$/.test(otp),403,error)
    const counter=Math.floor(clock()/30000)
    const key=secret(row.nonce)
    for(const step of [counter,counter-1,counter+1]){
      if(step>=0&&step>row.lastStep&&timingSafeEqual(Buffer.from(totp(key,step)),Buffer.from(otp))){
        run('UPDATE account_auth SET lastStep=? WHERE actor=?',step,id)
        return
      }
    }
    check(false,403,error)
  }
  function recovery(id){
    const code=randomBytes(24).toString('base64url')
    run('INSERT INTO account_auth(actor,rescue) VALUES(?,?) ON CONFLICT(actor) DO UPDATE SET rescue=excluded.rescue',id,hash(code))
    return code
  }
  function verifyRecovery(id,code){
    const saved=read('SELECT rescue FROM account_auth WHERE actor=?',id)?.rescue
    check(saved&&typeof code==='string'&&code.length===32&&timingSafeEqual(Buffer.from(saved),Buffer.from(hash(code))),403,'Проверьте логин и резервный код.')
  }
  function enroll(id,admin,data){
    check(data.terms===termsVersion&&data.privacy===termsVersion,400,'Ознакомьтесь с условиями беты и дайте согласие на обработку данных.')
    run('INSERT INTO account_auth(actor,nonce,terms,privacy,agreedAt) VALUES(?,?,?,?,?)',id,admin?hash(data.invite):null,data.terms,data.privacy,clock())
    if(admin)factor(id,data.otp)
    return recovery(id)
  }
  function rotate(login,kind){
    db.exec('BEGIN IMMEDIATE')
    try{
      const row=read('SELECT id,admin FROM accounts WHERE login=?',login.toLowerCase())
      if(!row||kind==='totp'&&!row.admin)throw Error('Проверьте логин и роль.')
      const nonce=randomBytes(32).toString('hex')
      if(kind==='totp')run('INSERT INTO account_auth(actor,nonce) VALUES(?,?) ON CONFLICT(actor) DO UPDATE SET nonce=excluded.nonce,lastStep=-1',row.id,nonce)
      const code=kind==='totp'?base32(secret(nonce)):recovery(row.id)
      run('DELETE FROM sessions WHERE actor=?',row.id)
      db.exec('COMMIT')
      return code
    }catch(e){db.exec('ROLLBACK');throw e}
  }

  // Closed beta only. No payments. Completed test orders involving the
  // departing participant are purged together with their attached evidence.
  function remove(id){
    check(!read('SELECT admin FROM accounts WHERE id=?',id)?.admin,403,'Удаление администратора через сайт недоступно.')
    const lots='SELECT id FROM lots WHERE seller=?'
    const orders='SELECT id FROM orders WHERE buyer=? OR lot IN ('+lots+')'
    check(!read("SELECT 1 FROM orders WHERE state NOT IN ('closed','done') AND id IN ("+orders+")",id,id),409,'Сначала завершите заказы и споры или обратитесь к организатору беты.')
    const jobs='SELECT id FROM jobs WHERE actor=? OR lot IN ('+lots+')'
    check(!read('SELECT 1 FROM jobs WHERE received IS NULL AND expires>? AND claimed IS NOT NULL AND id IN ('+jobs+')',clock(),id,id),409,'Дождитесь завершения проверки или окончания срока задания.')
    for(const table of ['ticks','recovery_ticks','recovery_breaks','recovery_keys','device_bindings','diagnostic_jobs','cal_jobs'])
      run('DELETE FROM '+table+' WHERE job IN ('+jobs+')',id,id)
    run('DELETE FROM issued_units WHERE report IN (SELECT id FROM attestations WHERE actor=? OR lot IN ('+lots+'))',id,id)
    for(const table of ['attestations','jobs','test_sessions'])
      run('DELETE FROM '+table+' WHERE actor=? OR lot IN ('+lots+')',id,id)
    run('DELETE FROM notebook_tokens WHERE actor=? OR lot IN ('+lots+')',id,id)
    for(const table of ['reviews','order_passports','decisions'])
      run('DELETE FROM '+table+' WHERE orderId IN ('+orders+')',id,id)
    run('DELETE FROM gpu_reports WHERE lot IN ('+lots+') OR orderId IN ('+orders+')',id,id,id)
    for(const table of ['checks','activity'])
      run('DELETE FROM '+table+' WHERE actor=? OR ref=? OR ref IN ('+lots+') OR ref IN ('+orders+')',id,id,id,id,id)
    run('DELETE FROM orders WHERE id IN ('+orders+')',id,id)
    run('DELETE FROM questions WHERE buyer=? OR lot IN ('+lots+')',id,id)
    run('DELETE FROM subscriptions WHERE subscriber=? OR seller=?',id,id)
    run('DELETE FROM seller_status WHERE seller=?',id)
    run('DELETE FROM lots WHERE seller=?',id)
    for(const table of ['sessions','support','diagnostics','diagnostic_jobs','cal_consent','cal_jobs','account_auth'])
      run('DELETE FROM '+table+' WHERE actor=?',id)
    run('DELETE FROM members WHERE id=?',id)
    run('DELETE FROM accounts WHERE id=?',id)
  }
  return {factor,recovery,verifyRecovery,enroll,rotate,remove,adminKey:invite=>base32(secret(hash(invite)))}
}
