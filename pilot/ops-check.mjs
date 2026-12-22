// Disposable staging only. No production config, mounts, DNS or external credentials.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,copyFileSync,readdirSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {createHash,randomBytes} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {open,root} from './store.mjs'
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
 run('sh',['pilot/backup.sh'])
 const status=JSON.parse(readFileSync(join(env.BB_DATA,'backup-status.json')))
 assert.equal(status.remote,encrypted)
 assert.equal(status.restored,encrypted)
 const src=encrypted?'latest':join(env.BB_BACKUPS,readdirSync(env.BB_BACKUPS)[0])
 const dest=join(dir,'restored')
 run('sh',['pilot/restore.sh',src,dest])
 assert.equal(statSync(join(dest,'issuer.pem')).mode & 0o777,0o600)
 const restored=open(dest)
 assert.equal(restored.db.prepare('SELECT id FROM drill').get().id,42)
 for(const table of ['sessions','invites'])assert.equal(restored.db.prepare('SELECT count(*) n FROM '+table).get().n,0)
 restored.db.close()
 run('sh',['pilot/restore.sh',src,env.BB_DATA],false)
 env.BB_EXPECTED_ISSUER='wrong'
 run('sh',['pilot/restore.sh',src,join(dir,'mismatch')],false)
 const check=open(env.BB_DATA)
 assert.equal(check.db.prepare('SELECT count(*) n FROM sessions').get().n,1)
 check.db.close()
})
