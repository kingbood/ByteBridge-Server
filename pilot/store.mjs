import {accounts} from './accounts.mjs'
import {createHmac,sign,verify} from 'node:crypto'
import {DatabaseSync,backup} from 'node:sqlite'
import {fingerprint} from "./verify.mjs"
import {backupKey,readSubscriptionKey,checkSubscriptionKey} from './backup-key.mjs'
import {createPublicKey,createPrivateKey,generateKeyPairSync,randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {hash,ledger} from './ledger.mjs'
import {localFirmwareLookup} from './firmware.mjs'
export const root=fileURLToPath(new URL('../',import.meta.url))
export const directory=resolve(process.env.BB_DATA||join(root,'pilot/private'))
export function open(dir=directory,clock=Date.now){
  mkdirSync(dir,{recursive:true,mode:0o700})
  const path=join(dir,'market.sqlite'),keyfile=join(dir,'issuer.pem')
  if(existsSync(path)&&!existsSync(keyfile))throw Error('Нужен исходный ключ подписи. Восстановите резервную копию.')
  if(!existsSync(keyfile)){
    const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
    writeFileSync(keyfile,pair.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600,flag:'wx'})
  }
  const key=createPrivateKey(readFileSync(keyfile))
  const subscriptionFile=join(dir,'subscription-key.pem')
  if(!existsSync(subscriptionFile)){
    if(existsSync(path))backupKey(dir)
    const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
    writeFileSync(subscriptionFile,pair.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600,flag:'wx'})
  }
  const subscriptionKey=readSubscriptionKey(dir)
  const db=new DatabaseSync(path,{timeout:5000})
  const files=readdirSync(join(root,'drizzle')).filter(f=>/^\d+_.*\.sql$/.test(f)).sort()
  const version=db.prepare('PRAGMA user_version').get().user_version
  try{
    if(version>files.length)throw Error('Нужна новая версия программы')
    checkSubscriptionKey(db,subscriptionKey,{bind:true})
  }catch(error){db.close();throw error}
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;')
  for(const [i,name] of files.entries()){
    if(i<version)continue
    db.exec('BEGIN IMMEDIATE;'+readFileSync(join(root,'drizzle',name),'utf8')+';PRAGMA user_version='+(i+1)+';COMMIT;')
  }
  db.exec(`CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, login TEXT UNIQUE, salt TEXT, pwd TEXT, admin INTEGER);
    CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, expires INTEGER, admin INTEGER);
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, actor TEXT, expires INTEGER);`)
  const authority=ledger(db,key,clock,localFirmwareLookup(dir))
  // Browser-returned summaries are distinct from the checkpointed component ledger.
  // Never store the launch key. Derive it from a fresh nonce and the private issuer.
  db.exec('CREATE TABLE IF NOT EXISTS notebook_tokens(lot TEXT PRIMARY KEY, actor TEXT, digest TEXT, issued INTEGER)')
  const tokenKey=createHmac('sha256',key.export({type:'pkcs8',format:'der'})).update('bb/notebook/launch/v1').digest()
  const token=(actor,lot,nonce)=>createHmac('sha256',tokenKey).update(JSON.stringify([actor,lot,nonce])).digest('hex')
  authority.beginNotebook=(actor,lot,now)=>{
    const nonce=randomBytes(32).toString('hex')
    db.prepare('DELETE FROM notebook_tokens WHERE issued<?').run(now-604800000)
    db.prepare('INSERT OR REPLACE INTO notebook_tokens VALUES(?,?,?,?)').run(lot,actor,nonce,now)
    return token(actor,lot,nonce)
  }
  authority.notebookSession=(actor,lot,now)=>{
    const row=db.prepare('SELECT * FROM notebook_tokens WHERE lot=? AND actor=? AND issued>?').get(lot,actor,now-604800000)
    return row&&{secret:token(actor,lot,row.digest),issued:row.issued}
  }
  authority.endNotebook=(actor,lot)=>db.prepare('DELETE FROM notebook_tokens WHERE actor=? AND lot=?').run(actor,lot)
  // Component evidence already lives in attestations. Keep just its ID.
  // Notebook summaries only exist in the listing, so retain their sealed
  // payload separately when the seller detaches them. Never expose it on a lot.
  db.exec(`CREATE TABLE IF NOT EXISTS detached_checks(
    id TEXT PRIMARY KEY, actor TEXT NOT NULL, lot TEXT NOT NULL REFERENCES lots(id) ON DELETE CASCADE,
    notebook TEXT)`)
  authority.detachListing=(actor,lot,old)=>{
    const save=db.prepare('INSERT OR IGNORE INTO detached_checks VALUES(?,?,?,?)')
    if(old.hardwareCheck&&authority.validListing(lot,old))
      save.run(old.hardwareCheck.id,actor,lot,null)
    if(old.laptopReport&&authority.validNotebook(actor,lot,old)){
      const {cat,name,notebookPin,laptopReport,notebookSeal}=old
      save.run(hash(notebookSeal),actor,lot,JSON.stringify({cat,name,notebookPin,laptopReport,notebookSeal}))
    }
    authority.endNotebook(actor,lot)
    db.prepare('UPDATE jobs SET ticket=NULL,expires=0 WHERE actor=? AND lot=? AND ord IS NULL AND received IS NULL').run(actor,lot)
  }
  authority.detachedChecks=actor=>{
    const reports=[]
    for(const {id,lot,notebook} of db.prepare('SELECT * FROM detached_checks WHERE actor=?').all(actor)){
      if(notebook){
        const old=JSON.parse(notebook)
        if(authority.validNotebook(actor,lot,old))reports.push({id,report:old.laptopReport})
      }else{
        const proof=authority.read(id)?.a
        if(proof?.lot===lot&&!proof.order&&proof.actorHash===hash(actor))reports.push({id,report:proof.summary})
      }
    }
    return reports
  }
  const payload=(actor,lot,d)=>Buffer.from(JSON.stringify(['bb/nb/summary/v1',actor,lot,d.cat,d.name,d.notebookPin,d.laptopReport]))
  authority.signNotebook=(actor,lot,d)=>sign('sha256',payload(actor,lot,d),key).toString('base64')
  const pub=createPublicKey(key)
  authority.validNotebook=(actor,lot,d)=>d.cat==='laptop'&&!!d.laptopReport&&typeof d.notebookSeal==='string'&&
    verify('sha256',payload(actor,lot,d),pub,Buffer.from(d.notebookSeal,'base64'))

  // The pending one-time challenge and the final comparison both belong
  // to a specific buyer, order, lot and exact seller reference.
  const orderPayload=(o,ref,data)=>Buffer.from(JSON.stringify(
    ['bb/nb/order/v1',o.id,o.buyer,o.lot,ref,data]))
  authority.sealNotebookOrder=(o,ref,data)=>({
    ...data,orderSeal:sign('sha256',orderPayload(o,ref,data),key).toString('base64')
  })
  authority.validNotebookOrder=(o,ref,record)=>{
    if(!record||typeof record.orderSeal!=='string')return false
    const {orderSeal,...data}=record
    return verify('sha256',orderPayload(o,ref,data),pub,Buffer.from(orderSeal,'base64'))
  }

  const DB={prepare(sql){return {bind(...args){const s=db.prepare(sql);return {
    first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})
  }}}},batch:items=>items.map(s=>s.run())}
  const invite=(admin=false)=>{
    const code=randomBytes(18).toString('base64url')
    db.prepare('INSERT INTO invites VALUES(?,?,?)').run(hash(code),clock()+86400000,+admin)
    return code
  }
  return {db,authority,DB,invite,clock,dir,subscriptionKey,security:accounts(db,key,clock)}
}
export async function saveCopy(store,target){
  const out=resolve(target)
  mkdirSync(out,{mode:0o700})
  const path=join(out,'market.sqlite')
  await backup(store.db,path)
  // Login sessions and pending bearer tickets should not come back after a restore.
  const copy=new DatabaseSync(path)
  try{
    for(const table of ['bb_pairing','bb_tokens','bb_invite_kind'])
      if(copy.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table))copy.exec('DELETE FROM '+table)
    copy.exec("DELETE FROM sessions;DELETE FROM invites;DELETE FROM notebook_tokens;UPDATE account_auth SET rescue=NULL;UPDATE jobs SET ticket=NULL,expires=0 WHERE received IS NULL;PRAGMA wal_checkpoint(TRUNCATE);")
    if(copy.prepare("PRAGMA integrity_check").get().integrity_check!=='ok')throw Error('Ошибка проверки копии')
  }finally{copy.close()}
  writeFileSync(join(out,'issuer.pem'),readFileSync(join(store.dir,'issuer.pem')),{mode:0o600,flag:'wx'})
  writeFileSync(join(out,'subscription-key.pem'),readFileSync(join(store.dir,'subscription-key.pem')),{mode:0o600,flag:'wx'})
  if(backupKey(out)!==fingerprint(createPublicKey(store.subscriptionKey)))
    throw Error('Subscription key fingerprint mismatch in snapshot')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.umask(0o077)
  const [cmd,arg]=process.argv.slice(2)
  if(cmd==='fingerprint'){
    const source=readFileSync(join(directory,'issuer.pem'))
    console.log(fingerprint(createPublicKey(source)))
    process.exit(0)
  }
  if(['backup','verify'].includes(cmd)&&!existsSync(join(directory,'market.sqlite')))throw Error('Нет исходной базы')
  const store=open()
  try{
    if(cmd==='invite'){
      const invite=store.invite(arg==='admin')
      if(arg==='admin')console.error('Ключ для приложения TOTP (SHA-1, 6 цифр, 30 секунд) · '+store.security.adminKey(invite))
      console.log(invite)
    }else if(['totp','recovery'].includes(cmd)&&arg)console.log(store.security.rotate(arg,cmd))
    else if(cmd==='backup'&&arg)await saveCopy(store,arg)
    else if(cmd==='verify'){
      if(store.db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Повреждение базы')
      const rows=store.db.prepare('SELECT id FROM attestations').all()
      if(!rows.every(r=>store.authority.read(r.id)))throw Error('Повреждение отчётов')
      const books=store.db.prepare("SELECT id,seller,data FROM lots WHERE json_extract(data,'$.cat')='laptop' AND json_extract(data,'$.laptopReport') IS NOT NULL").all()
      if(!books.every(r=>store.authority.validNotebook(r.seller,r.id,JSON.parse(r.data))))throw Error('Повреждение отчётов ноутбуков')
      console.log('Подписи сверены',rows.length+books.length)
    }else throw Error('invite [admin] | totp ADMIN_LOGIN | recovery LOGIN | backup NEW_DIRECTORY | verify | fingerprint')
  }finally{store.db.close()}
}
