import {DatabaseSync,backup} from 'node:sqlite'
import {fingerprint} from "./verify.mjs"
import {createPublicKey,createPrivateKey,generateKeyPairSync,randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {hash,ledger} from './ledger.mjs'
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
  const db=new DatabaseSync(path,{timeout:5000})
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;')
  const files=readdirSync(join(root,'drizzle')).filter(f=>/^\d+_.*\.sql$/.test(f)).sort()
  const version=db.prepare('PRAGMA user_version').get().user_version
  if(version>files.length)throw Error('Нужна новая версия программы')
  for(const [i,name] of files.entries()){
    if(i<version)continue
    db.exec('BEGIN IMMEDIATE;'+readFileSync(join(root,'drizzle',name),'utf8')+';PRAGMA user_version='+(i+1)+';COMMIT;')
  }
  db.exec(`CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, login TEXT UNIQUE, salt TEXT, pwd TEXT, admin INTEGER);
    CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, expires INTEGER, admin INTEGER);
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, actor TEXT, expires INTEGER);`)
  const authority=ledger(db,key,clock)
  const DB={prepare(sql){return {bind(...args){const s=db.prepare(sql);return {
    first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})
  }}}},batch:items=>items.map(s=>s.run())}
  const invite=(admin=false)=>{
    const code=randomBytes(18).toString('base64url')
    db.prepare('INSERT INTO invites VALUES(?,?,?)').run(hash(code),clock()+86400000,+admin)
    return code
  }
  return {db,authority,DB,invite,clock,dir}
}
export async function saveCopy(store,target){
  const out=resolve(target)
  mkdirSync(out,{mode:0o700})
  const path=join(out,'market.sqlite')
  await backup(store.db,path)
  // Login sessions and pending bearer tickets should not come back after a restore.
  const copy=new DatabaseSync(path)
  try{
    copy.exec("DELETE FROM sessions;DELETE FROM invites;UPDATE jobs SET ticket=NULL,expires=0 WHERE received IS NULL;PRAGMA wal_checkpoint(TRUNCATE);")
    if(copy.prepare("PRAGMA integrity_check").get().integrity_check!=='ok')throw Error('Ошибка проверки копии')
  }finally{copy.close()}
  writeFileSync(join(out,'issuer.pem'),readFileSync(join(store.dir,'issuer.pem')),{mode:0o600,flag:'wx'})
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
    if(cmd==='invite')console.log(store.invite(arg==='admin'))
    else if(cmd==='backup'&&arg)await saveCopy(store,arg)
    else if(cmd==='verify'){
      if(store.db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Повреждение базы')
      const rows=store.db.prepare('SELECT id FROM attestations').all()
      if(!rows.every(r=>store.authority.read(r.id)))throw Error('Повреждение отчётов')
      console.log('Подписи сверены',rows.length)
    }else throw Error('invite [admin] | backup NEW_DIRECTORY | verify | fingerprint')
  }finally{store.db.close()}
}
