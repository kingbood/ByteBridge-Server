import {createPrivateKey,createPublicKey} from 'node:crypto'
import {lstatSync,readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {fileURLToPath} from 'node:url'
import {fingerprint} from './verify.mjs'

export function readSubscriptionKey(dir){
  const filename=join(dir,'subscription-key.pem')
  const stat=lstatSync(filename)
  if(!stat.isFile()||!stat.size)throw Error('Invalid subscription-key.pem')
  const key=createPrivateKey(readFileSync(filename))
  const id=fingerprint(createPublicKey(key))
  if(key.asymmetricKeyDetails?.namedCurve!=='prime256v1'||
    id===fingerprint(createPublicKey(readFileSync(join(dir,'issuer.pem')))))
    throw Error('Expected a separate P-256 subscription key')
  return key
}

const table=(db,name)=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)
export function checkSubscriptionKey(db,key,{bind=false}={}){
  const id=fingerprint(createPublicKey(key))
  if(bind&&!table(db,'bb_subscription_key')){
    // Pin exactly once on first migration. Concurrent openers may only agree
    // with an existing pin. Never overwrite a missing or conflicting record.
    db.exec('BEGIN IMMEDIATE')
    try{
      if(!table(db,'bb_subscription_key')){
        db.exec('CREATE TABLE bb_subscription_key(slot INTEGER PRIMARY KEY CHECK(slot=1), digest TEXT NOT NULL CHECK(length(digest)=64))')
        db.prepare('INSERT INTO bb_subscription_key VALUES(1,?)').run(id)
      }
      db.exec('COMMIT')
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  if(table(db,'bb_subscription_key')&&db.prepare('SELECT digest FROM bb_subscription_key WHERE slot=1').get()?.digest!==id)
    throw Error('Subscription key fingerprint mismatch. Restore the original subscription-key.pem.')
  return id
}

// Do not call open() before this check. Opening a legacy database migrates it
// and creates its first signing key. An incomplete modern copy must fail first.
function inspect(dir){
  const db=new DatabaseSync(join(dir,'market.sqlite'),{readOnly:true})
  try{
    if(!lstatSync(join(dir,'subscription-key.pem'),{throwIfNoEntry:false})){
      if(table(db,'bb_enrollments')||table(db,'bb_subscription_key'))
        throw Error('Missing subscription-key.pem for subscription database')
      return {id:'legacy'}
    }
    const key=readSubscriptionKey(dir)
    return {id:checkSubscriptionKey(db,key),spki:createPublicKey(key).export({format:'der',type:'spki'}).toString('base64')}
  }finally{db.close()}
}
export const backupKey=dir=>inspect(dir).id

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [, ,arg]=process.argv
  if((arg&&arg!=='--spki')||process.argv.length>3||!process.env.BB_DATA)
    throw Error('Set BB_DATA and run node pilot/backup-key.mjs [--spki]')
  const {id,spki}=inspect(process.env.BB_DATA)
  if(arg==='--spki'&&!spki)throw Error('No subscription key in this legacy database')
  console.log(arg==='--spki'?spki:id)
}
