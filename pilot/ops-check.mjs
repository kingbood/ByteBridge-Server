// Disposable staging only. No production config, mounts, DNS or external credentials.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,copyFileSync,readdirSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {createHash,randomBytes,createPublicKey} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {DatabaseSync} from 'node:sqlite'
import {open,root,saveCopy} from './store.mjs'
import {backupKey} from './backup-key.mjs'
import {subscriptions} from './subscriptions.mjs'
function workspace(t){
 const dir=mkdtempSync(join(tmpdir(),'bb-drill-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const env={PATH:process.env.PATH,HOME:dir,BB_DATA:join(dir,'live'),BB_BACKUPS:join(dir,'backups')}
 const run=(cmd,args,ok=true)=>{
   const r=spawnSync(cmd,args,{cwd:root,env,encoding:'utf8',timeout:90000})
   if(r.error)throw r.error
   if(ok)assert.equal(r.status,0,r.stderr+' '+r.stdout)
   else assert.ok(r.status>0,'Expected rejection: '+cmd)
   return r.stdout.trim()
 }
 return {dir,env,run}
}
test('Deployment preflight checks domain, version, EXE, update objects and bundle presence',t=>{
 const {dir,run}=workspace(t)
 const domain='beta.example.org',version='1.6.49',origin='https://'+domain
 const write=(file,obj)=>writeFileSync(join(dir,file),JSON.stringify(obj))
 mkdirSync(join(dir,'pilot'))
 mkdirSync(join(dir,'updates/objects'),{recursive:true})
 copyFileSync(join(root,'pilot/deploy.sh'),join(dir,'pilot/deploy.sh'))
 writeFileSync(join(dir,'pilot/check.mjs'),'// isolate preflight')
 const data=randomBytes(128),sha256=createHash('sha256').update(data).digest('hex')
 const update=join(dir,'updates/objects/'+sha256+'.bin')
 writeFileSync(join(dir,'ByteBridge-Setup.exe'),data)
 writeFileSync(update,gzipSync(data))
 write('tester-release.json',{origin,version,sha256})
 write('package.json',{version})
 const manifest={channel:'stable',origin:origin+'/',version,files:[{path:'ByteBridge.exe',sha256,size:data.length}]}
 const payload=Buffer.from(JSON.stringify(manifest)).toString('base64')
 const signed={payload,bundle:{messageSignature:{signature:'synthetic'},verificationMaterial:{}}}
 const check=(ok=true,name=domain)=>run('bash',[join(dir,'pilot/deploy.sh'),name,'check'],ok)
 write('updates/stable.json',signed)
 check()
 check(false,'other.example.org')
 check(false,'bad..example.org')
 write('package.json',{version:'1.0.0'})
 check(false)
 write('package.json',{version})
 write('tester-release.json',{origin,version,sha256:'invalid'})
 check(false)
 write('tester-release.json',{origin,version,sha256})
 write('updates/stable.json',{payload})
 check(false)
 write('updates/stable.json',signed)
 writeFileSync(update,gzipSync(randomBytes(data.length)))
 check(false)
})
function legacy(dir,source){
 mkdirSync(dir)
 copyFileSync(join(source,'issuer.pem'),join(dir,'issuer.pem'))
 const db=new DatabaseSync(join(dir,'market.sqlite'))
 db.exec('CREATE TABLE legacy_drill(id INTEGER PRIMARY KEY);INSERT INTO legacy_drill VALUES(42)')
 db.close()
}
test('Subscription key survives snapshots, bearer secrets do not, legacy copies migrate independently',async t=>{
 const {dir,env,run}=workspace(t)
 const live=open(env.BB_DATA)
 const src=join(dir,'copy'),old=join(dir,'old'),partial=join(dir,'incomplete')
 try{
   const {portal}=subscriptions(live)
   portal.native('pair',{deviceId:'a'.repeat(32),label:'Local device'})
   live.db.exec("INSERT INTO accounts(id) VALUES('seller'); INSERT INTO bb_tokens VALUES('one','seller','device',1)")
   await saveCopy(live,src)
   assert.equal(live.db.prepare('SELECT COUNT(*) n FROM bb_tokens').get().n,1)
   assert.equal(live.db.prepare('SELECT COUNT(*) n FROM bb_pairing').get().n,1)
 }finally{live.db.close()}
 const digest=backupKey(env.BB_DATA)
 assert.match(digest,/^[0-9a-f]{64}$/)
 assert.equal(run(process.execPath,['pilot/backup-key.mjs']),digest)
 const spki=Buffer.from(run(process.execPath,['pilot/backup-key.mjs','--spki']),'base64')
 const publicKey=createPublicKey({type:'spki',format:'der',key:spki})
 assert.equal(publicKey.asymmetricKeyDetails.namedCurve,'prime256v1')
 assert.equal(createHash('sha256').update(spki).digest('hex'),digest)
 assert.equal(backupKey(src),digest)
 const restored=open(src)
 try{
   for(const table of ['bb_pairing','bb_tokens'])
     assert.equal(restored.db.prepare('SELECT count(*) n FROM '+table).get().n,0)
 }finally{restored.db.close()}
 mkdirSync(partial)
 for(const name of ['issuer.pem','market.sqlite'])copyFileSync(join(src,name),join(partial,name))
 assert.throws(()=>backupKey(partial),/Missing subscription-key/)
 assert.throws(()=>open(partial),/Missing subscription-key/)
 assert.throws(()=>statSync(join(partial,'subscription-key.pem')),e=>e.code==='ENOENT')
 copyFileSync(join(src,'issuer.pem'),join(partial,'subscription-key.pem'))
 assert.throws(()=>backupKey(partial),/separate P-256/)
 legacy(old,src)
 assert.equal(backupKey(old),'legacy')
 const migrated=open(old)
 try{assert.equal(migrated.db.prepare('SELECT id FROM legacy_drill').get().id,42)}
 finally{migrated.db.close()}
 assert.match(backupKey(old),/^[0-9a-f]{64}$/)
 assert.notEqual(backupKey(old),digest)
 copyFileSync(join(old,'subscription-key.pem'),join(partial,'subscription-key.pem'))
 assert.throws(()=>backupKey(partial),/fingerprint mismatch/)
 assert.throws(()=>open(partial),/fingerprint mismatch/)
 copyFileSync(join(src,'subscription-key.pem'),join(partial,'subscription-key.pem'))
 open(partial).db.close()
 assert.equal(backupKey(partial),digest)
})
for(const encrypted of [false,true])test(encrypted?'Encrypted Restic restore drill (local repository)':'Local snapshot and isolated restore',t=>{
 const {dir,run,env}=workspace(t)
 if(encrypted){
   if(spawnSync('restic',['version']).error?.code==='ENOENT')return t.skip('restic unavailable')
   env.RESTIC_REPOSITORY=join(dir,'vault')
   env.RESTIC_PASSWORD_FILE=join(dir,'pass')
   writeFileSync(env.RESTIC_PASSWORD_FILE,randomBytes(32).toString('hex'),{mode:0o600})
   run('restic',['--no-cache','init'])
 }
 const live=open(env.BB_DATA)
 live.invite()
 live.db.prepare("INSERT INTO sessions VALUES('temp','seller',?)").run(Date.now()+60000)
 live.db.exec("CREATE TABLE drill(id INTEGER PRIMARY KEY);INSERT INTO drill VALUES(42)")
 live.db.close()
 mkdirSync(env.BB_BACKUPS)
 env.BB_EXPECTED_ISSUER=run('node',['pilot/store.mjs','fingerprint'])
 env.BB_EXPECTED_SUBSCRIPTION=backupKey(env.BB_DATA)
 run('sh',['pilot/backup.sh'])
 const status=JSON.parse(readFileSync(join(env.BB_DATA,'backup-status.json')))
 assert.equal(status.remote,encrypted)
 assert.equal(status.restored,encrypted)
 const src=encrypted?'latest':join(env.BB_BACKUPS,readdirSync(env.BB_BACKUPS)[0])
 const dest=join(dir,'restored')
 run('sh',['pilot/restore.sh',src,dest])
 assert.equal(statSync(join(dest,'issuer.pem')).mode & 0o777,0o600)
 assert.equal(statSync(join(dest,'subscription-key.pem')).mode & 0o777,0o600)
 assert.equal(backupKey(dest),env.BB_EXPECTED_SUBSCRIPTION)
 const restored=open(dest)
 assert.equal(restored.db.prepare('SELECT id FROM drill').get().id,42)
 for(const table of ['sessions','invites'])assert.equal(restored.db.prepare('SELECT count(*) n FROM '+table).get().n,0)
 restored.db.close()
 run('sh',['pilot/restore.sh',src,env.BB_DATA],false)
 const subscription=env.BB_EXPECTED_SUBSCRIPTION
 env.BB_EXPECTED_SUBSCRIPTION='wrong'
 run('sh',['pilot/restore.sh',src,join(dir,'wrong-subscription')],false)
 if(!encrypted){
   delete env.BB_EXPECTED_SUBSCRIPTION
   const old=join(dir,'old'),staged=join(dir,'staged')
   legacy(old,src)
   run('sh',['pilot/restore.sh',old,staged])
   assert.equal(backupKey(old),'legacy')
   assert.match(backupKey(staged),/^[0-9a-f]{64}$/)
 }
 env.BB_EXPECTED_SUBSCRIPTION=subscription
 env.BB_EXPECTED_ISSUER='wrong'
 run('sh',['pilot/restore.sh',src,join(dir,'mismatch')],false)
 const check=open(env.BB_DATA)
 assert.equal(check.db.prepare('SELECT count(*) n FROM sessions').get().n,1)
 check.db.close()
})
