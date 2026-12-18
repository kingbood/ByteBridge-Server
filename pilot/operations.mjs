import {statfsSync,readFileSync,statSync} from 'node:fs'
import {cpus,totalmem,freemem} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {requireThat as check} from './ledger.mjs'
const defaults={demo:false,registration:true,invite:true,publishing:true,maintenance:false,minimum:'0.0.0'}
function number(s){
 if(typeof s!=='string'||!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(s))return -1
 return s.split('.').reduce((n,x)=>n*10000+Number(x),0)
}
export function operations({db,dir,clock},manifest){
 db.exec(`CREATE TABLE IF NOT EXISTS ops(id INTEGER PRIMARY KEY,revision INTEGER,settings TEXT);
 CREATE TABLE IF NOT EXISTS diagnostics(actor TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS diagnostic_jobs(job TEXT PRIMARY KEY,actor TEXT,build TEXT,os TEXT,stamp INTEGER);`)
 const get=(q,...p)=>db.prepare(q).get(...p),run=(q,...p)=>db.prepare(q).run(...p)
 const settings=()=>{const r=get('SELECT * FROM ops WHERE id=1');return {...defaults,...JSON.parse(r?.settings||'{}'),revision:r?.revision||0}}
 const online=new Map()
 const cpu=()=>cpus().reduce(([idle,total],c)=>[idle+c.times.idle,total+Object.values(c.times).reduce((a,b)=>a+b,0)],[0,0])
 let prev=cpu(),usage=null
 const timer=setInterval(()=>{const cur=cpu();if(cur[1]>prev[1])usage=Math.round(100*(1-(cur[0]-prev[0])/(cur[1]-prev[1])));prev=cur},3000)
 timer.unref()
 function report(){
  const now=clock(),fs=statfsSync(dir)
  for(const [id,t] of online)if(t<now-300000)online.delete(id)
  const errors=db.prepare(`SELECT a.stamp,d.build,d.os,json_extract(a.payload,'$.summary') AS summary,
   json_extract(a.evidence,'$.report.samples[#-1].phase') AS phase FROM diagnostic_jobs d JOIN attestations a ON a.job=d.job
   WHERE a.stamp>? AND json_extract(a.payload,'$.summary.state')!='completed' ORDER BY a.stamp DESC LIMIT 100`).all(now-30*86400000).map(({summary,...row})=>{
   const s=JSON.parse(summary)
   return {...row,model:s.model,kind:s.kind,reason:s.reason.slice(0,300),driver:s.facts['OpenCL · драйвер'],sensors:Object.keys(s.peaks).join(', ')}
  })
  let backup=null,tls=null,release=null
  try{backup=JSON.parse(readFileSync(join(dir,'backup-status.json'),'utf8'))}catch{}
  try{tls=Number(readFileSync(join(dir,'tls-expiry'),'utf8'))}catch{}
  try{release=JSON.parse(readFileSync(manifest,'utf8')).version}catch{}
  const gb=n=>Math.round(n/107374182.4)/10
  return {settings:settings(),errors,stats:{'Сервер':'Онлайн','CPU':usage==null?'Замер…':usage+'%','ОЗУ, ГиБ':gb(totalmem()-freemem())+' / '+gb(totalmem()),'Диск свободен, ГиБ':gb(fs.bavail*fs.bsize)+' / '+gb(fs.blocks*fs.bsize),'Активны за 5 мин':online.size,'Заданий в работе':get('SELECT count(*) n FROM jobs WHERE claimed IS NOT NULL AND received IS NULL AND expires>?',now).n,'Сбоев за 24 ч':get("SELECT count(*) n FROM diagnostic_jobs d JOIN attestations a ON a.job=d.job WHERE a.stamp>? AND json_extract(a.payload,'$.summary.state')!='completed'",now-86400000).n,'Тестер':release||'Не подключён','Проверенная копия':Number.isFinite(backup?.time)?new Date(backup.time).toLocaleString('ru-RU',{timeZone:'UTC'})+' UTC'+(now-backup.time>30*3600000?' · Просрочена':''):'Нет данных','Внешняя копия':backup?.restored?'Восстановление проверено':backup?.remote?'Проверьте восстановление':'Не подтверждена','TLS, дней':tls?Math.floor((tls-now)/86400000):'Нет данных'}}
 }
 return {settings,online,
 claim(data){
  const min=settings().minimum
  check(number(min)===0||number(data.build)>=number(min),426,'Обновите тестер до '+min)
 },
 started(job,data){
  const safe=x=>typeof x==='string'&&/^[0-9.]{3,30}$/.test(x)?x:null
  run('UPDATE diagnostic_jobs SET build=?,os=? WHERE job=?',safe(data.build),safe(data.windows),job)
 },
 issued(actor,job){
  run('DELETE FROM diagnostic_jobs WHERE stamp<?',clock()-30*86400000)
  if(get('SELECT actor FROM diagnostics WHERE actor=?',actor))run('INSERT INTO diagnostic_jobs VALUES(?,?,NULL,NULL,?)',job,actor,clock())
 },
 api(actor,data){
  if(data.action==='diagnostics'){
   if(data.enabled===true)run('INSERT OR IGNORE INTO diagnostics VALUES(?)',actor.id)
   if(data.enabled===false){run('DELETE FROM diagnostics WHERE actor=?',actor.id);run('DELETE FROM diagnostic_jobs WHERE actor=?',actor.id)}
   return {enabled:!!get('SELECT actor FROM diagnostics WHERE actor=?',actor.id)}
  }
  check(actor.admin,403)
  if(data.action==='save'){
   const next=data.settings
   check(next&&settings().revision===next.revision,409,'Обновите настройки')
   const clean={}
   for(const k of Object.keys(defaults)){
    check(k==='minimum'?number(next[k])>=0:typeof next[k]==='boolean')
    clean[k]=next[k]
   }
   if(number(clean.minimum)>0)check(number(clean.minimum)<=number(report().stats['Тестер']),400,'Минимум выше доступной версии')
   run('INSERT OR REPLACE INTO ops VALUES(1,?,?)',next.revision+1,JSON.stringify(clean))
   run('INSERT INTO activity VALUES(?,?,?,?,?)',randomUUID(),actor.id,'settings',String(next.revision+1),clock())
  }
  return report()
 }}
}
