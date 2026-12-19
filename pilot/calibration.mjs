import {aggregate,compareRun} from '../app/calibration/stats.js'
import {identity} from '../app/identity.js'
import {bbLevelName} from '../app/tester-profile.js'
import {createHash,createHmac} from 'node:crypto'
const idOf=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const critical=['vramErrors','dxErrors','computeErrors','integerErrors','cpuFloatErrors','cpuIntegerErrors','shaErrors','ramErrors','readErrors','mediaErrors']
function measure(s,build,write){
 const {kind,values:v,peaks:p,facts:f}=s
 const model=identity(s)[1]||'Модель неизвестна'
 const driver=f['OpenCL · драйвер']
 const extras={gpu:[driver,v.dxWidth,v.dxHeight,v.vramBufferMiB,...(v.gpuProof===1?["BB DX11 v"+v.gfxVersion,v.gfxIterations,"30s"]:[]),...(v.dxMode?["DirectX "+v.dxMode]:[])],cpu:[v.workers,f['Сокет']],ram:[f['ОЗУ, МиБ'],v.bufferMiB,...Object.keys(f).filter(k=>/^Модуль \d+|^Настроено /.test(k)).sort().map(k=>f[k])],ssd:[write,v.sampleMiB],hdd:[v.sampleMiB],mb:[]}
 const parts=[...identity(s).slice(2),...extras[kind],...(s.level?[bbLevelName(s.level)]:[])]
 const key=idOf([kind,model,parts,s.version,s.seconds,build])
 const profile=[s.version,s.seconds+' с',...parts.filter(x=>x!==''&&x!=null)].join(' · ')
 const speed={gpu:v.gpuProof===1?v.gfxFps:v.dxFps,cpu:v.sha256MiBs,ram:v.ramVerifiedMiB/s.elapsed,ssd:v.sampleReadMiBs??v.extendedReadMiBs,hdd:v.sampleReadMiBs??v.extendedReadMiBs,mb:Number(f['Опрошено устройств PnP'])}[kind]
 const temp=kind==='ram'?p.memoryC:p.temp
 const fault=critical.find(k=>v[k]>0)
 const reason=s.state!=='completed'||s.errors||fault?'Ошибки или неполный цикл':
  !s.identified?'Нет идентификатора экземпляра':!build?'Неизвестная версия приложения':
  v.thermalFlags||v.powerFlags||v.slowdownFlags||v.sensorLosses?'Ограничение или потеря датчика':
  kind==='gpu'&&v.gpuProof===1&&(v.dxMode===1||v.gfxVersion!==1||!v.gfxFps||v.gfxErrors!==0)?'Нет сопоставимого графического теста':
  kind==='gpu'&&(!driver||!f.VBIOS||!/SUBSYS_(?!00000000)[A-F0-9]{8}/i.test(f['PCI ID']))?'Нет драйвера, VBIOS или версии платы':
  kind==='gpu'&&(!v.dxActiveSec||Math.abs(v.dxFrames/v.dxActiveSec-v.dxFps)>Math.max(.5,v.dxFps*.03))?'Несогласованный FPS':null
 return {key,kind,model,profile,build:build||'неизвестно',speed,temp,reason,fault}
}
export function calibration(db,{clock,read,audit,pepper,check}){
 db.exec(`CREATE TABLE IF NOT EXISTS cal_consent(actor TEXT PRIMARY KEY,stamp INTEGER);
 CREATE TABLE IF NOT EXISTS cal_jobs(job TEXT PRIMARY KEY,actor TEXT,build TEXT);
 CREATE TABLE IF NOT EXISTS cal_rules(revision INTEGER PRIMARY KEY AUTOINCREMENT,cohort TEXT,stamp INTEGER,author TEXT,content TEXT);
 CREATE INDEX IF NOT EXISTS cal_lookup ON cal_rules(cohort,revision);`)
 const get=(q,...p)=>db.prepare(q).get(...p),run=(q,...p)=>db.prepare(q).run(...p)
 const enabled=user=>!!get('SELECT 1 FROM cal_consent WHERE actor=?',user)
 const latest=key=>get('SELECT * FROM cal_rules WHERE cohort=? ORDER BY revision DESC LIMIT 1',key)
 function cohortData(){
  const rows=[]
  for(const j of db.prepare('SELECT c.job,c.actor,c.build,a.id FROM cal_jobs c JOIN attestations a ON a.job=c.job AND a.actor=c.actor JOIN cal_consent u ON c.actor=u.actor JOIN members m ON m.id=c.actor WHERE m.blocked=0 ORDER BY a.stamp').all()){
   const item=read(j.id)
   if(!item||item.a.order||item.a.summary.clientBuild!==j.build)continue
   const s=item.a.summary
   const unit=s.identified?createHmac('sha256',pepper).update(s.kind+'|'+item.unit).digest('hex'):null
   rows.push({...measure(s,j.build,item.a.summary.writeTest),unit,job:j.job,actor:j.actor})
  }
  return aggregate(rows).map(g=>({...g,digest:idOf(g)}))
 }
 return {
  issue(actor,job,ord){if(!ord&&enabled(actor))run('INSERT INTO cal_jobs VALUES(?,?,NULL)',job,actor)},
  claim(job,build){if(typeof build==='string'&&/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(build))run('UPDATE cal_jobs SET build=? WHERE job=?',build,job)},
  attach(job,s,write){
   const meta=get('SELECT build FROM cal_jobs WHERE job=?',job)
   if(!meta?.build)return
   s.clientBuild=meta.build;s.writeTest=write
   const r=measure(s,meta.build,write),rule=latest(r.key)
   if(!r.reason&&rule){
    const content=JSON.parse(rule.content)
    if(content.active)s.calibration=compareRun(r.speed,r.temp,{...content,revision:rule.revision})
   }
  },
  api(actor,data){
   const user=actor.id
   if(data.action==='consent'){
    check(typeof data.enabled==='boolean')
    if(data.enabled)run('INSERT OR IGNORE INTO cal_consent VALUES(?,?)',user,clock())
    else {run('DELETE FROM cal_consent WHERE actor=?',user);run('DELETE FROM cal_jobs WHERE actor=?',user)}
    audit(user,data.enabled?'calibration-opt-in':'calibration-opt-out',user)
    return {enabled:enabled(user)}
   }
   if(data.action==='status')return {enabled:enabled(user)}
   check(actor.admin,403,'Доступ только администратору')
   check(['list','approve','retire'].includes(data.action))
   const groups=cohortData()
   if(data.action!=='list'){
    const {key,digest,minPercent,maxTemp,note,revision}=data
    check(typeof key==='string'&&typeof note==='string'&&note.trim().length>=5&&note.length<=240)
    const last=latest(key),active=data.action==='approve'
    check((last?.revision||0)===revision,409,'Обновите данные. Правила изменились.')
    let content={active,note:note.trim()}
    if(active){
     const g=groups.find(g=>g.key===key)
     check(g&&g.digest===digest&&!g.blocks.length,409,'Выборка изменилась или недостаточна')
     check(Number.isInteger(minPercent)&&minPercent>=50&&minPercent<=100&&Number.isInteger(maxTemp)&&maxTemp>=20&&maxTemp<=110)
     Object.assign(content,{minPercent,maxTemp,model:g.model,build:g.build,kind:g.kind,n:g.n,median:g.speed.median,tempMedian:g.temp.median,digest,profile:g.profile})
    }else{
     check(last&&JSON.parse(last.content).active,409)
     content.model=JSON.parse(last.content).model
    }
    const result=run('INSERT INTO cal_rules(cohort,stamp,author,content) VALUES(?,?,?,?)',key,clock(),user,JSON.stringify(content))
    audit(user,'calibration-'+data.action,String(result.lastInsertRowid))
   }
   const history=db.prepare('SELECT revision,cohort,stamp,content FROM cal_rules ORDER BY revision DESC').all().map(r=>({revision:r.revision,key:r.cohort,stamp:r.stamp,...JSON.parse(r.content)}))
   return {groups,history}
  }
 }
}
