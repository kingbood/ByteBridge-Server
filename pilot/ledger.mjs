import {packGpuTimeline} from "../app/gpu-timeline.js"
import {isNewListing} from "../app/api/market.js"
import {bbApplyModel} from "../app/model-review.js";
import {bbSellerPlan,bbSamePlan,bbCardData} from "../app/order-profile.js"
import {calibration} from "./calibration.mjs"
import {unpackPhotos,packPhotos} from "../app/photos.js"
import {createHash,createHmac,createPublicKey,randomBytes,randomUUID,sign,verify} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {compare,identity,hasUnit} from '../app/identity.js'
import {cleanFirmwareFacts,firmwareFields,validFirmware} from '../app/firmware.js'
import {sessionBinding} from './device-binding.mjs'
import {assessCondition} from '../app/condition.js'
import {validBoardEvidence} from '../app/tester-profile.js'
import {validGlRows,gpuFields,measuredLoadTimes,gpuMeasuredGraphs,gpuWarmupSeconds,gpuWarmupLimit,validGpuTimeline,profiles,bbLevelDurations,gpuWidths,validCycle,fullCpuPlan,fullRamPlan,memoryFields,boardFields} from '../app/tester-profile.js'
export {profiles}
// A four-hour memory test reports up to 19,202 sensor records. Keep
// checkpoints small even though the final signed envelope can be larger.
export const reportBytes=12*1024*1024
const disk=k=>k==='ssd'||k==='hdd'
// Tickets and live checkpoints precede the signed final plan. Only GPU
// checkpoints may need the extra minute. validate() binds the actual value.
const longest=k=>Math.max(...bbLevelDurations[k])+(k==='gpu'?gpuWarmupLimit+780:0)
const sampleCap=seconds=>Math.min(19210,Math.ceil(seconds/.75)+8)
export const hash=s=>createHash('sha256').update(s).digest('hex')
const token=(n=32)=>randomBytes(n).toString('hex')
const format='ieee-p1363'
const object=x=>x&&typeof x==='object'&&!Array.isArray(x)
const bound=(s,n)=>typeof s==='string'&&s.length<=n
const validKey=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
export function requireThat(ok,status=400,message='Проверка отклонена'){
  if(!ok)throw Object.assign(Error(message),{status})
}
const check=requireThat
function parseKey(s){
  check(bound(s,180))
  try{
    const k=createPublicKey({key:Buffer.from(s,'base64'),format:'der',type:'spki'})
    check(k.asymmetricKeyType==='ec'&&k.asymmetricKeyDetails.namedCurve==='prime256v1')
    return k
  }catch{check(false)}
}
const fields=['temp','hotspot','memoryC','load','mhz','memoryMhz','watts','rpm','rate']
const displayFields=[...gpuFields,'PCI ID','PCI Vendor','VRAM, МиБ','Тип видеопамяти','VBIOS','OpenCL · драйвер','Глобальная память OpenCL, МиБ','Ядра','Потоки','Сокет','Модулей','Настроено 1, MT/s','Ёмкость, байт','Интерфейс','Прошивка','SMART','Ревизия','BIOS','Слоты RAM по SMBIOS','Установлено модулей','Шина памяти, бит','Порог драйвера NVML, °C','Предел NVIDIA, °C','Память по справочнику NVIDIA (не замер)',
  'Производитель','Источник отпечатка','Серийный номер платы','Частота WMI, МГц','Кэш L2, КиБ','Кэш L3, КиБ','ОЗУ, МиБ','Опрошено устройств PnP',
  'Датчик температуры','Термозащита GPU','Контроль троттлинга','Direct3D','Direct3D · первое расхождение','VRAM · место расхождения','Память GPU','PawnIO','Термодатчики DIMM','Установленный процессор','HealthStatus Windows',...boardFields,...boardFields.map(k=>k+' · устройств')]
function checkSamples(samples,seconds,grace=5){
  check(Array.isArray(samples)&&samples.length<=sampleCap(seconds+grace))
  let t=-1
  for(const s of samples){
    check(object(s)&&Number.isFinite(s.sec)&&s.sec>=0&&s.sec>=t&&s.sec<=seconds+grace&&bound(s.phase,24))
    check(fields.every(k=>s[k]==null||Number.isFinite(s[k])&&s[k]>=0&&s[k]<=1e9))
    check(s.load==null||s.load<=101)
    t=s.sec
  }
}
// Pro disk reports retain the hottest observation of each 24 s block, at
// the original timestamp. Its checkpoint can arrive one block later. All
// other profiles retain the original wall-clock tolerance.
function checkpointGap(kind,level){
  if(disk(kind)&&level)return level===3?70:23
  return 20
}
function onTime(kind,level,sec,now,first,previous,at){
  const slack=disk(kind)&&level===3?30000:0
  const delta=sec-previous
  return delta>=14&&delta<=checkpointGap(kind,level)&&
    Math.abs(now-at-delta*1000)<9000+slack&&Math.abs(now-first-sec*1000)<10000+slack
}
export {measuredLoadTimes}
// A level is explicit, never inferred from duration. GPU 1200 and CPU 900
// also appear in older signed reports. Do not silently upgrade those.
function reportPlan(r,j,seller){
  const plan=r?.plan
  check(object(plan)&&plan.kind===j.kind&&[false,undefined].includes(plan.dxProbe)&&fullCpuPlan(plan)&&fullRamPlan(plan))
  const level=plan.level===undefined?0:plan.level
  check(Number.isInteger(level)&&level>=0&&level<=3&&(r.level===undefined||r.level===level))
  if(level)check(plan.write===false&&plan.seconds===bbLevelDurations[j.kind][level-1])
  else check(j.kind==='gpu'?[1200,1800].includes(plan.seconds):plan.seconds===profiles[j.kind])
  if(j.kind==='gpu'){
    check([1,2,3].includes(plan.gpuMode)&&gpuWidths.includes(!level&&plan.renderWidth===undefined?640:plan.renderWidth))
    if(r.state==='completed')check(r.results?.dxWidth===(plan.renderWidth??640)&&r.results?.dxMode===plan.gpuMode)
  }else check([0,undefined].includes(plan.gpuMode)&&[0,undefined].includes(plan.renderWidth))
  if(seller&&(seller.level||level)){
    const locked=bbSellerPlan(seller)
    check(locked&&locked.level===level&&locked.seconds===plan.seconds&&
      (j.kind!=='gpu'||locked.gpuMode===plan.gpuMode&&locked.renderWidth===(plan.renderWidth??640)),
      409,'Уровень и параметры сверки должны совпадать с паспортом продавца')
  }
  return {...j,level,seconds:plan.seconds}
}
// Live checkpoints use elapsed wall time. The signed report keeps the
// OpenCL/DX profile clock unchanged and records the two extensions separately.
export function gpuStream(r,extra,pause){
  const shift=(rows,t)=>rows.map(s=>({...s,sec:Math.round(s.sec*1000+t*1000)/1000}))
  return [
    ...r.samples.filter(s=>["idle","vram","stress"].includes(s.phase)),
    ...(r.gpuRestSamples||[]),
    ...shift(r.samples.filter(s=>["gpuWarmup","render"].includes(s.phase)),pause),
    ...shift(r.glSamples||[],pause),
    ...shift(r.samples.filter(s=>["warmVram","bench"].includes(s.phase)),extra+pause)
  ]
}
function validate(r,j,now){
  const grace=(disk(j.kind)||j.kind==='mb')&&j.level?20:5
  const warmup=gpuWarmupSeconds(j.kind,r?.results)
  const total=j.seconds+warmup
  check([false,undefined].includes(r?.plan?.scenario)&&[false,undefined].includes(r?.plan?.localSensors))
  check(r?.version==='0.8.0'&&[false,undefined].includes(r.plan?.extended)&&[false,undefined].includes(r.plan?.combined)&&r.plan?.kind===j.kind&&r.plan.seconds===j.seconds&&typeof r.plan.write==='boolean'&&(!r.plan.write||j.kind==='ssd'))
  check(['completed','incomplete','fault'].includes(r.state)&&bound(r.model,512)&&bound(r.vendor,128)&&bound(r.reason,2048))
  check([r.passes,r.errors].every(n=>Number.isSafeInteger(n)&&n>=0)&&Number.isFinite(r.elapsed)&&r.elapsed>=0&&r.elapsed<=total+grace)
  check(object(r.facts)&&Object.keys(r.facts).length<=1024&&Object.entries(r.facts).every(([k,v])=>k.length<=128&&bound(v,512)))
  check(object(r.results)&&Object.keys(r.results).length<=1024&&Object.entries(r.results).every(([k,v])=>k.length<=128&&Number.isFinite(v)))
  check(validBoardEvidence({kind:j.kind,state:r.state,values:r.results}),400,'Не совпадают данные опроса платы или отметки о разъёмах')
  check(Array.isArray(r.missing)&&r.missing.length<256&&r.missing.every(s=>bound(s,512)))
  check(r.unitHash==null||validKey(r.unitHash))
  const start=Date.parse(r.started),end=Date.parse(r.finished)
  check(start>=j.claimed-120000&&end>=start&&Math.abs(now-end)<=120000&&end-start+1500>=r.elapsed*1000)
  check(now-j.claimed+1500>=r.elapsed*1000)
  checkSamples(r.samples,total,grace)
  if(r.state!=='completed')return
  const p=r.results,k=j.kind
  check(validFirmware({kind:k,values:p,facts:r.facts}),400,'Неполные или противоречивые данные VBIOS')
  check(!r.errors&&r.model.trim()&&validKey(r.configuration)&&validKey(r.snapshot))
  const peaks={}
  for(const sample of r.samples)for(const field of fields)if(Number.isFinite(sample[field]))peaks[field]=Math.max(peaks[field]??0,sample[field])
  check(validCycle({...r,values:p,kind:k,seconds:j.seconds,level:j.level,peaks}))
  if(k==='mb'){
    check(r.facts.BIOS)
    if(!j.level)check(r.samples.length===0)
    else {
      check(r.elapsed>=j.seconds&&r.samples[0]?.sec===0&&r.samples.at(-1)?.sec===j.seconds&&
        p.boardPnpScans===[0,6,41,121][j.level])
      check(r.samples.every((s,i)=>s.phase==='pnp'&&fields.every(f=>s[f]==null)&&
        (!i||(s.sec>r.samples[i-1].sec||j.points.has(i))&&s.sec-r.samples[i-1].sec<=20)))
    }
    return
  }
  if(k==="gpu"&&p.dualApi===1)check(validGlRows(r)&&end-start+1500>=(r.elapsed+p.glExtensionSec+(p.gpuRestSec||0))*1000);
  const limit={gpu:p.dualApi===1?100:80,cpu:82,ram:70,ssd:60,hdd:48}[k]
  if(Object.hasOwn(p,'hotspotStopC')||Object.hasOwn(p,'vramStopC'))
    check(k==='gpu'&&Number.isInteger(p.hotspotStopC)&&p.hotspotStopC>=20&&p.hotspotStopC<=92&&
          Number.isInteger(p.vramStopC)&&p.vramStopC>=20&&p.vramStopC<=88)
  check(p.stopC>5&&p.stopC<=limit&&r.samples.length>=2)
  let prev=-1
  for(const s of r.samples){
    check(s.temp>=5&&s.temp<p.stopC&&(s.hotspot==null||s.hotspot<(p.hotspotStopC??92))&&(s.memoryC==null||s.memoryC<(k==='ram'?65:(p.vramStopC??88))))
    if(['gpu','cpu','ram'].includes(k))check(s.sec-prev<3.25)
    prev=s.sec
  }
  check(r.samples[0].temp<p.stopC-8)
  if(['gpu','cpu','ram'].includes(k)){
    check(r.elapsed>=total&&prev>=total-3&&r.passes>0&&r.samples.length>total/2)
    check(r.samples[0].sec===0&&r.samples[0].phase==='idle'&&p.activeSec>0&&p.activeSec<=r.elapsed+.05)
    const active=r.samples.filter((s,i)=>i&&!j.points.has(i))
    check(p.tempSamples===active.length)
    const near=(name,n)=>check(Number.isFinite(p[name])&&Math.abs(n-p[name])<=.0051)
    near('idleC',r.samples[0].temp)
    near('meanC',active.reduce((a,s)=>a+s.temp,0)/active.length)
    near('marginC',p.stopC-peaks.temp)
    if(k==='gpu'){
      check(p.gpuProof===1,400,'Для новой проверки GPU обновите тестер и пройдите полный цикл.')
      if(Object.hasOwn(p,'dxWarmupSec'))check(validGpuTimeline(r.samples,j.seconds,p,r.elapsed,r.gpuTelemetry))
      const render=active.filter(s=>s.phase==='render')
      check(render.length>0&&render[0].sec<=j.seconds*.3+warmup+3.25&&render.at(-1).sec>=j.seconds*.8+warmup-3.25)
      if(p.dxMode===3)check(r.samples.every(s=>s.hotspot>=5&&s.memoryC>=5))
      const loads=render.map(s=>s.load).filter(Number.isFinite)
      check(loads.every(n=>n>=0&&n<=100)&&(p.dxMode===1||loads.length===render.length))
      const full=p.dualApi===1&&r.gpuTelemetry?.loadPoints
      if(loads.length)near('dxLoad',full?p.dxRawLoad:loads.reduce((a,b)=>a+b,0)/loads.length)
      else check(p.dxLoad==null)
      // validCycle requires the whole duration set if any of it is present.
      if("dxObservedSec" in p&&!full){
        const durations=measuredLoadTimes(r.samples,p.dxMode,p,j.seconds)
        check(durations.dxObservedSec>0&&Object.entries(durations).every(([key,value])=>p[key]===value))
      }
    }
    const stress=active.filter(s=>s.phase==='stress')
    for(const [key,field] of [['stressLoad','load'],['stressMhz','mhz'],['stressWatts','watts']]){
      const numbers=stress.map(s=>s[field]).filter(Number.isFinite)
      if(numbers.length)near(key,numbers.reduce((a,b)=>a+b,0)/numbers.length)
      else check(p[key]==null)
    }
    const median=a=>{a.sort((x,y)=>x-y);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2}
    const early=stress.filter(s=>s.sec<stress[0].sec+60&&s.rate>0).map(s=>s.rate)
    const late=stress.filter(s=>s.sec>stress.at(-1).sec-60&&s.rate>0).map(s=>s.rate)
    if(early.length>=20&&late.length>=20){
      const start=median(early),end=median(late)
      near('earlyRate',start);near('lateRate',end);near('rateChangePct',(end/start-1)*100)
    }else check(p.earlyRate==null&&p.lateRate==null&&p.rateChangePct==null)
    const startClocks=stress.filter(s=>s.sec<stress[0].sec+60&&s.mhz>0).map(s=>s.mhz)
    const endClocks=stress.filter(s=>s.sec>stress.at(-1).sec-60&&s.mhz>0).map(s=>s.mhz)
    if(startClocks.length>=20&&endClocks.length>=20)near('clockChangePct',(median(endClocks)/median(startClocks)-1)*100)
    else check(p.clockChangePct==null)
    for(let i=0;i<Math.min(j.seconds===1800&&warmup?31:30,Math.ceil(total/60));i++){
      const rows=active.filter(s=>s.sec>=60*i&&(s.sec<60*(i+1)||i===Math.ceil(total/60)-1))
      check(rows.length>0&&Math.abs(Math.max(...rows.map(s=>s.temp))-p['minute'+(i+1)])<.051)
    }
    // Both raw-file import and the live ledger check the extended GPU schedule above.
    if(k==='gpu'&&Object.hasOwn(p,'dxWarmupSec'))return
    const phases={gpu:['vram','stress','render','warmVram','bench'],cpu:['ramp','stress','bench'],ram:['fill','verify']}[k]
    check(phases.every(q=>r.samples.some(s=>s.phase===q)))
    const edges=k==='gpu'?[.1,.3,.8,.9].map(t=>t*j.seconds):[30,.8*j.seconds]
    for(const s of active){
      if(k==='ram')check(phases.includes(s.phase))
      else if(s.sec>0){
        const i=edges.filter(edge=>s.sec>=edge).length
        check(s.phase===phases[i]||(k==="gpu"&&s.phase==="render"&&s.sec>=edges[2]&&s.sec<=edges[2]+3)||edges.some((b,j)=>Math.abs(s.sec-b)<.002&&[phases[j],phases[j+1]].includes(s.phase)))
      }
    }
  }
  if(disk(k)){
    check(r.facts.SMART==='Good'&&['criticalWarning','mediaErrors','pending','reallocated','uncorrectable'].every(v=>p[v]==null||p[v]===0))
    check((p.percentageUsed??0)<100)
    if(k==='hdd')check(p.pending===0&&p.reallocated===0)
    if(j.level){
      const pro=j.level===3
      check(r.samples[0].phase==='smart'&&r.samples[0].sec<=3&&Math.abs(prev-r.elapsed)<=.002)
      check(r.samples.slice(1).every((s,i)=>s.phase===(j.points.has(i+1)?'smart':pro?'extended':'read')&&s.sec-r.samples[i].sec<=(pro?55:7)))
      check(p.smartSamples>=r.samples.length&&(pro||p.smartSamples===r.samples.length)&&
        p.smartSamples>=p.readSec/6&&p.smartSamples<=Math.ceil(r.elapsed)+3+j.points.size)
      check(p.readOps===r.passes&&p.readSec>0&&p.readSec<=r.elapsed+.002&&r.elapsed-p.readSec<=15.01)
      if(pro)check(p.extendedComplete===1&&p.readCoveragePct===100&&p.readSec<=j.seconds)
      else check(p.readSec>=j.seconds)
      return
    }
    check(p.smartSamples===r.samples.length)
    if(k==='hdd')check(p.sampleMiB===256)
    else check(p.sampleMiB===128||p.fileReadMiBs>0)
    if(r.plan.write)check(p.writtenMiB===64&&p.writeMiBs>0)
  }
}
const localDiagnostics=new Set(['readWorstOffset','ramFaultOffset','ramFaultBits','ramFaultPattern','cpuFaultWorker','cpuFaultElement'])
function summary(r,j,id,now,live){
  const values=Object.fromEntries(Object.entries(r.results).filter(([key])=>!localDiagnostics.has(key)))
  if(j.kind==="gpu"){
    for(const key of Object.keys(values))if(/^(?:dxMin|mhzBin|tBin)[0-9]+$/.test(key))delete values[key]
    Object.assign(values,gpuMeasuredGraphs(r.samples,j.seconds,values))
  }
  const peaks={}
  for(const s of r.samples)for(const k of fields)if(!((s.phase==="render"||s.phase==="gpuWarmup")&&k==="rate")&&Number.isFinite(s[k]))peaks[k]=Math.max(peaks[k]??0,s[k])
  const incomplete=!live&&r.state==='completed'
  const facts=j.kind==='gpu'?cleanFirmwareFacts(r.facts):r.facts
  const identified=hasUnit({kind:j.kind,version:r.version,facts,unit:r.unitHash})
  return {id,...(j.kind==="gpu"&&values.dualApi===1?{gpuChart:packGpuTimeline(r)}:{}),signed:true,identified,version:r.version,kind:j.kind,model:r.model,seconds:j.seconds,...(j.level?{level:j.level}:{}),elapsed:r.elapsed,
    state:incomplete?'incomplete':r.state,reason:incomplete?'Не получены все контрольные замеры. Нужна ручная проверка.':r.reason,
    finished:now,passes:r.passes,errors:r.errors,values,peaks,absent:r.missing,missingCount:r.missing.length,
    facts:Object.fromEntries(Object.entries(facts).filter(([k])=>{
      if(k==="Серийный номер платы")return r.facts[k]==="Прочитан и скрыт"
      if(j.kind==='mb'&&j.level&&boardFields.includes(k))return false
      return displayFields.includes(k)||memoryFields.test(k)||j.kind==='gpu'&&firmwareFields.includes(k)
    }))}
}
export function ledger(db,key,clock=Date.now,lookupFirmware=()=>null){
  const photoUrl=(lot,value)=>packPhotos(unpackPhotos(value).map(src=>'/photos/'+lot+'?v='+hash(src).slice(0,20)))
  db.function('bb_photo_url',{deterministic:true},photoUrl)
  const pub=createPublicKey(key),get=(q,...p)=>db.prepare(q).get(...p),run=(q,...p)=>db.prepare(q).run(...p)
  const pepper=createHmac('sha256',key.export({type:'pkcs8',format:'der'})).update('ByteBridge/private-unit-index/v1').digest()
  const audit=(actor,what,id)=>run('INSERT INTO activity VALUES(?,?,?,?,?)',randomUUID(),actor,what,id,clock())
  db.exec(`
   CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, actor TEXT, lot TEXT, ord TEXT, sale TEXT, kind TEXT, seconds INTEGER,
    ticket TEXT UNIQUE, issued INTEGER, expires INTEGER, claimed INTEGER, pub TEXT, challenge TEXT, nonce TEXT, seq INTEGER DEFAULT 0,
    lastAt INTEGER,lastSec REAL, received TEXT);
   CREATE TABLE IF NOT EXISTS issued_units(token TEXT NOT NULL,lot TEXT NOT NULL,report TEXT PRIMARY KEY);
   CREATE INDEX IF NOT EXISTS unit_lot ON issued_units(token,lot);
   CREATE TABLE IF NOT EXISTS recovery_ticks(job TEXT,seq INTEGER,sec REAL,PRIMARY KEY(job,seq));
   CREATE TABLE IF NOT EXISTS recovery_keys(job TEXT PRIMARY KEY,binding TEXT,paused REAL DEFAULT 0);
   CREATE TABLE IF NOT EXISTS device_bindings(job TEXT PRIMARY KEY,digest TEXT,proof TEXT);
   CREATE TABLE IF NOT EXISTS recovery_breaks(job TEXT,request TEXT,stamp INTEGER,atSec REAL,offset INTEGER,seq INTEGER,discarded TEXT,proof TEXT,PRIMARY KEY(job,request));
   CREATE TABLE IF NOT EXISTS ticks(job TEXT,seq INTEGER,stamp INTEGER,digest TEXT,count INTEGER,PRIMARY KEY(job,seq));
   CREATE TABLE IF NOT EXISTS attestations(id TEXT PRIMARY KEY,job TEXT UNIQUE,lot TEXT,ord TEXT,actor TEXT,stamp INTEGER,
    payload TEXT,signature TEXT,evidence TEXT,requestHash TEXT,sampleHash TEXT UNIQUE);
   CREATE INDEX IF NOT EXISTS report_lot ON attestations(lot,ord,stamp);
   CREATE INDEX IF NOT EXISTS job_owner ON jobs(actor,lot,ord);`)
  function read(id){
    const row=get('SELECT * FROM attestations WHERE id=?',id)
    if(!row)return
    try{
      if(!verify('sha256',Buffer.from(row.payload),{key:pub,dsaEncoding:format},Buffer.from(row.signature,'base64')))return
      const a=JSON.parse(row.payload)
      if(a.id!==id||a.job!==row.job||a.lot!==row.lot||a.order!==row.ord||a.actorHash!==hash(row.actor)||a.stamp!==row.stamp||hash(row.evidence)!==a.evidenceHash)return
      const raw=JSON.parse(row.evidence)
      return {a,unit:raw.report.unitHash,payload:row.payload,signature:row.signature}
    }catch{return}
  }
  const cal=calibration(db,{clock,read,audit,pepper,check})
  function validListing(lot,d){
    if(isNewListing(d))return false
    const s=d.hardwareCheck,record=s&&typeof s.id==='string'&&read(s.id)
    return !!record&&record.a.lot===lot&&!record.a.order&&equal(s,record.a.summary)&&d.cat===s.kind&&
      (s.state!=='completed'||d.name===s.model)
  }
  function validSale(lot,pin){
    const l=get('SELECT * FROM lots WHERE id=?',lot)
    if(!l)return false
    const d=JSON.parse(l.data)
    return validListing(lot,d)&&(pin===undefined||pin===d.hardwareCheck.id)&&d.hardwareCheck.state==='completed'&&read(d.hardwareCheck.id).a.actorHash===hash(l.seller)
  }
  function validOrder(order,pin,latest){
    const receipt=read(latest.id)?.a
    const last=get('SELECT id FROM attestations WHERE ord=? ORDER BY rowid DESC LIMIT 1',order.id)
    return !!receipt&&last?.id===receipt.id&&receipt.order===order.id&&receipt.lot===order.lot&&receipt.actorHash===hash(order.buyer)&&
      receipt.original===pin.saleRef&&equal(latest,{...receipt.verdict,id:receipt.id,summary:receipt.summary})&&validSale(order.lot,pin.saleRef)
  }
  function validConfirmation(order,pin,latest){
    const active=get('SELECT 1 FROM jobs WHERE ord=? AND received IS NULL AND expires>?',order.id,clock())
    if(active||!validOrder(order,pin,latest))return false
    // Keep old signatures readable, but apply the current comparison rules
    // when a past MATCH is about to authorize a transaction.
    const seller=read(pin.saleRef),buyer=read(latest.id)
    return !!seller&&!!buyer&&bbSamePlan(seller.a.summary,latest.summary)&&
      compare({...seller.a.summary,unit:seller.unit},{...buyer.a.summary,unit:buyer.unit}).comparison==='MATCH'
  }
  function target(actor,ref,purpose){
    check(purpose==='sale'||purpose==='recheck')
    const buyer=purpose==='recheck'
    const row=buyer?get(`SELECT l.*,p.saleRef FROM orders o JOIN lots l ON l.id=o.lot JOIN order_passports p ON p.orderId=o.id
      WHERE o.id=? AND o.buyer=? AND o.state='received' AND l.state='reserved'`,ref,actor):
      get("SELECT * FROM lots WHERE id=? AND seller=? AND state='draft'",ref,actor)
    check(row&&!get('SELECT blocked FROM members WHERE id=?',actor)?.blocked,403)
    const d=JSON.parse(row.data)
    check(!isNewListing(d)&&Object.hasOwn(profiles,d.cat))
    if(buyer)check(row.saleRef===d.hardwareCheck?.id&&validSale(row.id),409,'Исходный паспорт не подтверждён')
    return {lot:row.id,ord:buyer?ref:null,sale:row.saleRef??null,kind:d.cat}
  }
  function current(j){
    check(j&&j.claimed&&!j.received&&j.expires>clock(),409)
    const t=target(j.actor,j.ord||j.lot,j.ord?'recheck':'sale')
    check(t.lot===j.lot&&t.sale===j.sale&&t.kind===j.kind,409)
  }
  function issue(actor,{ref,purpose,replace}){
    check(typeof ref==='string'&&ref.length===36)
    const {lot,ord,sale,kind}=target(actor,ref,purpose)
    const now=clock(),ticket=token(24),job=randomUUID()
    check(get('SELECT count(*) n FROM jobs WHERE actor=? AND issued>?',actor,now-60000).n<8,429)
    const active=get('SELECT id FROM jobs WHERE actor=? AND lot=? AND ord IS ? AND received IS NULL AND claimed IS NOT NULL AND expires>?',actor,lot,ord,now)
    check(!active||replace===active.id,423,'Тестер уже получил задание. При повторном запуске результат текущей проверки не сохранится.')
    run('UPDATE jobs SET ticket=NULL,expires=0 WHERE actor=? AND lot=? AND ord IS ? AND received IS NULL',actor,lot,ord)
    run('INSERT INTO jobs(id,actor,lot,ord,sale,kind,seconds,ticket,issued,expires) VALUES(?,?,?,?,?,?,?,?,?,?)',
      job,actor,lot,ord,sale,kind,kind==="gpu"?1200:profiles[kind],hash(ticket),now,now+900000)
    cal.issue(actor,job,ord)
    audit(actor,'tester-'+purpose,ref)
    return {ticket,job,kind,expires:now+900000}
  }
  function claim({ticket,publicKey,build,deviceProof}){
    check(deviceProof===undefined||deviceProof===1)
    check(typeof ticket==='string'&&/^[a-f0-9]{48}$/.test(ticket))
    parseKey(publicKey)
    const now=clock(),nonce=token()
    const j=get("UPDATE jobs SET claimed=?,challenge=?,nonce=?,pub=?,ticket=NULL WHERE ticket=? AND expires>? AND claimed IS NULL RETURNING *",
       now,nonce,nonce,publicKey,hash(ticket),now)
    current(j)
    if(deviceProof===1)run('INSERT INTO device_bindings(job) VALUES(?)',j.id)
    const seller=j.ord?read(j.sale).a.summary:null
    const sellerPlan=seller&&(j.kind==='gpu'||seller.level)?bbSellerPlan(seller):undefined
    check(sellerPlan!==null,409,"В паспорте нет параметров проверки")
    // Unclaimed tickets still expire after 15 min. The native client chooses
    // a level after claiming, so allow a full run plus 15 min for setup.
    const duration=seller?(sellerPlan?.seconds??j.seconds)+(j.kind==='gpu'?gpuWarmupLimit+780:0):longest(j.kind)
    run('UPDATE jobs SET expires=? WHERE id=?',now+(duration+900)*1000,j.id)
    cal.claim(j.id,build)
    return {job:j.id,listing:j.ord||j.lot,purpose:j.ord?'recheck':'sale',kind:j.kind,sellerPlan,seconds:sellerPlan?.seconds??j.seconds,live:true,challenge:nonce}
  }
  // Match the listing's passportId and use the assessment already calculated by the server.
  function passportFace(j,s){
    if(j.ord||s.state!=='completed')return {}
    const code=j.kind.toUpperCase()+'-'+new Date(s.finished).getUTCFullYear()+'-'+j.lot.replaceAll('-','').slice(0,12).toUpperCase()
    const {grade,score,stars}=s.condition||{}
    // The local catalogue and the service can have different revisions.
    // Only the independently looked up reference may label a signed card.
    const ref=s.firmwareReference?.status
    const firmware=j.kind==="gpu"?{vbios:["match","different"].includes(ref)?ref:"unknown"}:{}
    return {face:{code,finished:s.finished,grade,score,stars,sessionBound:s.sessionBound===true,...firmware}}
  }
  function receive({payload,signature},tick){
    check(bound(payload,tick?65536:reportBytes)&&bound(signature,96))
    const bytes=Buffer.from(payload,'base64')
    let m
    try{m=JSON.parse(bytes.toString())}catch{check(false)}
    check(typeof m?.job==='string'&&m.job.length===36)
    let j=get('SELECT * FROM jobs WHERE id=?',m.job)
    const now=clock()
    check(j?.pub&&verify('sha256',bytes,{key:parseKey(j.pub),dsaEncoding:format},Buffer.from(signature,'base64')),403)
    if(!tick&&j.received){
      const old=get('SELECT requestHash FROM attestations WHERE id=?',j.received)
      check(old?.requestHash===hash(bytes)&&read(j.received),409)
      const previous=read(j.received).a.summary
      return {id:j.received,duplicate:true,state:previous.state,...passportFace(j,previous)}
    }
    current(j)
    const recovery=get('SELECT * FROM recovery_keys WHERE job=?',j.id)
    const commitment=get('SELECT * FROM device_bindings WHERE job=?',j.id)
    if(tick&&commitment){
      check(validKey(m.unitBinding)&&(!commitment.digest||commitment.digest===m.unitBinding),409,
        'Устройство или профиль изменились после первого контрольного замера')
    }
    // Signed resume rotates the chain's nonce. The worker restores only a safe
    // checkpoint for the same plan and device. An uncommitted tail (e.g. hot
    // VRAM that must be repeated) is archived, never credited as active time.
    if(tick&&m.resume===true){
      check(recovery&&m.binding===recovery.binding&&m.challenge===j.challenge&&validKey(m.request),409)
      check(Number.isSafeInteger(m.offset)&&m.offset>0&&Number.isFinite(m.atSec)&&m.atSec>0&&m.atSec<longest(j.kind))
      check(!get('SELECT 1 FROM recovery_breaks WHERE job=? AND request=?',j.id,m.request),409)
      const prior=db.prepare('SELECT * FROM recovery_breaks WHERE job=? ORDER BY rowid').all(j.id)
      check(prior.length<5&&(!prior.length||m.offset>=prior.at(-1).offset),409)
      const rows=db.prepare('SELECT t.*,r.sec FROM ticks t JOIN recovery_ticks r USING(job,seq) WHERE t.job=? ORDER BY t.seq').all(j.id)
      let count=0,seq=0
      for(const row of rows){
        if(count+row.count>m.offset)break
        count+=row.count;seq++
      }
      const last=rows[seq-1],first=rows[0]
      check(last&&m.offset-count<60&&m.atSec>=last.sec-.001&&m.atSec-last.sec<=checkpointGap(j.kind,3),409)
      const paused=Math.max(recovery.paused,now-first.stamp-Math.round(m.atSec*1000))
      check(now-paused>=last.stamp-1000&&now-paused>=first.stamp+m.atSec*1000-1500,409)
      const nonce=token()
      run('INSERT INTO recovery_breaks VALUES(?,?,?,?,?,?,?,?)',j.id,m.request,now,m.atSec,m.offset,seq,
        JSON.stringify(rows.slice(seq)),JSON.stringify({payload,signature}))
      run('DELETE FROM ticks WHERE job=? AND seq>=?',j.id,seq)
      run('DELETE FROM recovery_ticks WHERE job=? AND seq>=?',j.id,seq)
      run('UPDATE recovery_keys SET paused=? WHERE job=?',paused,j.id)
      run('UPDATE jobs SET nonce=?,seq=?,lastAt=?,lastSec=? WHERE id=?',nonce,seq,last.stamp,last.sec,j.id)
      return {nonce,count,seq,lastSec:last.sec}
    }
    const activeNow=now-(recovery?.paused||0)
    if(tick){
      check(m.seq===j.seq&&m.nonce===j.nonce&&m.samples?.length>0&&m.samples.length<64,409)
      checkSamples(m.samples,longest(j.kind),20)
      const sec=m.samples.at(-1).sec
      check(sec*1000<=activeNow-j.claimed+1200)
      if(j.seq===0)check(m.samples.length===1&&sec<4)
      else {
        const first=get('SELECT stamp FROM ticks WHERE job=? AND seq=0',j.id).stamp
        check(m.samples[0].sec>=j.lastSec&&onTime(j.kind,3,sec,activeNow,first,j.lastSec,j.lastAt))
      }
      const nonce=token()
      if(!j.seq&&commitment)run('UPDATE device_bindings SET digest=?,proof=? WHERE job=?',
        m.unitBinding,JSON.stringify({payload,signature}),j.id)
      if(!j.seq&&m.binding!=null){
        check(validKey(m.binding))
        run('INSERT INTO recovery_keys(job,binding) VALUES(?,?)',j.id,m.binding)
        run('UPDATE jobs SET expires=expires+86400000 WHERE id=?',j.id)
      }
      if(recovery||m.binding!=null){
        check(!recovery||m.binding===recovery.binding,409)
        run('INSERT INTO recovery_ticks VALUES(?,?,?)',j.id,j.seq,sec)
      }
      run('INSERT INTO ticks VALUES(?,?,?,?,?)',j.id,j.seq,activeNow,hash(JSON.stringify(m.samples)),m.samples.length)
      run('UPDATE jobs SET nonce=?,seq=seq+1,lastAt=?,lastSec=? WHERE id=?',nonce,activeNow,sec,j.id)
      return {nonce}
    }
    check(m.challenge===j.challenge,409)
    const r=m.report
    const before=j.ord?read(j.sale):null
    j=reportPlan(r,j,before?.a.summary)
    if(commitment&&r.state==='completed'&&!(j.kind==='mb'&&!j.level)){
      check(commitment.digest&&commitment.digest===sessionBinding(j.challenge,r),409,
        'Идентификаторы или параметры в итоге не совпадают с первым замером')
    }
    const breaks=db.prepare('SELECT * FROM recovery_breaks WHERE job=? ORDER BY rowid').all(j.id)
    const points=new Map(breaks.map(b=>[b.offset,b.atSec]))
    if(r?.state==='completed'){
      check((r.results?.resumeCount??0)===points.size,409)
      for(const [index,at] of points){
        const row=r.samples?.[index]
        check(row&&row.phase===(disk(j.kind)?'smart':j.kind==='mb'?'pnp':'idle')&&
          Math.abs(row.sec-at)<=(disk(j.kind)?3.1:.002),409)
      }
    }
    validate(r,{...j,points},now)
    const ticks=db.prepare('SELECT seq,stamp,digest,count FROM ticks WHERE job=? ORDER BY seq').all(j.id)
    // GL uses a separate evidence clock. Replay the exact live ordering
    // including the handoff, without giving its time to the DirectX stage.
    const dual=j.kind==="gpu"&&r.results.dualApi===1
    const extra=dual?r.results.glExtensionSec||0:0
    const pause=r.results.gpuRestSec??0
    check(Number.isFinite(pause)&&pause>=0&&pause<=60&&(!pause||dual))
    if(r.gpuRestSamples!=null){
      check(dual)
      checkSamples(r.gpuRestSamples,longest(j.kind))
    }
    const elapsed=r.elapsed+extra+pause
    const stream=dual&&(extra||r.gpuRestSamples)?gpuStream(r,extra,pause):r.samples
    let offset=0,lastSec=0,lastAt=0
    for(const t of ticks){
      const chunk=stream.slice(offset,offset+t.count)
      check(hash(JSON.stringify(chunk))===t.digest,409)
      const sec=chunk.at(-1).sec
      // The exact profile is signed in the final report. Reapply the tighter
      // timing limits for ordinary jobs to every checkpoint before signing.
      if(offset)check(onTime(j.kind,j.level,sec,t.stamp,ticks[0].stamp,lastSec,lastAt),409)
      lastSec=sec;lastAt=t.stamp
      offset+=t.count
    }
    const live=j.kind==='mb'&&!j.level||(m.last===j.nonce&&m.seq===j.seq&&ticks.length>0&&elapsed>=j.lastSec-.5&&
      elapsed-j.lastSec<checkpointGap(j.kind,j.level)&&activeNow-ticks[0].stamp>=elapsed*1000-10000&&activeNow-j.lastAt<=120000)
    const id=randomUUID(),s=summary(r,j,id,now,live)
    s.sessionBound=!!(commitment?.digest&&live&&s.state==='completed'&&sessionBinding(j.challenge,r)===commitment.digest)
    const ref=lookupFirmware(s,now)
    if(ref)s.firmwareReference=ref
    s.condition=assessCondition(s)
    cal.attach(j.id,s,r.plan.write)
    if(s.state==='completed')check(s.condition.score!==null||s.condition.limited===true,400,'Некорректные данные для оценки состояния')
    // Stable ordering makes deduplication independent of JSON key order and null omission.
    const samplesHash=hash(JSON.stringify(r.samples.map(s=>[s.sec,s.phase,...fields.map(k=>s[k]??null)])))
    const dedupe=s.state==='completed'&&r.samples.length>=8?samplesHash:null
    if(dedupe)check(!get('SELECT id FROM attestations WHERE sampleHash=?',dedupe),409,'Повтор набора измерений')
    const verdict=j.ord?compare({...before.a.summary,unit:before.unit},{...s,unit:r.unitHash}):null
    const evidence=JSON.stringify({report:r,ticks,...(breaks.length?{breaks}:{}),challenge:j.challenge,clientKey:j.pub,
      ...(commitment?.proof?{firstCheckpoint:JSON.parse(commitment.proof)}:{}),proof:signature,body:payload})
    const device=s.identified?hash(JSON.stringify([j.lot,j.kind,r.unitHash])):null
    const receipt={schema:1,id,job:j.id,actorHash:hash(j.actor),lot:j.lot,order:j.ord,original:j.sale,stamp:now,
      device,configuration:hash(JSON.stringify(identity(s))),health:hash(JSON.stringify([samplesHash,r.results,r.errors])),
      evidenceHash:hash(evidence),summary:s,verdict,live,ticks:ticks.length,source:j.ord?'buyer-controlled':'seller-controlled'}
    const text=JSON.stringify(receipt)
    const seal=sign('sha256',Buffer.from(text),{key,dsaEncoding:format}).toString('base64')
    run('INSERT INTO attestations VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,j.id,j.lot,j.ord,j.actor,now,text,seal,evidence,hash(bytes),dedupe)
    run('UPDATE jobs SET received=?,seconds=? WHERE id=?',id,j.seconds,j.id)
    if(!j.ord){
      const target=get("SELECT data FROM lots WHERE id=? AND state='draft'",j.lot)
      check(target,409,'Черновик недоступен')
      const d=JSON.parse(target.data)
      if(s.state==='completed'&&s.identified){
        const index=createHmac('sha256',pepper).update(j.kind+'|'+r.unitHash).digest('hex')
        if(get('SELECT 1 FROM issued_units WHERE token=? AND lot<>?',index,j.lot))audit(j.actor,'duplicate-unit-review',j.lot)
        run('INSERT INTO issued_units VALUES(?,?,?)',index,j.lot,id)
      }
      d.hardwareCheck=s
      if(s.state==='completed'){
        if(d.testerDraft&&!d.price){
          d.name=s.model
          if(!d.descr)d.descr='Проверено в ByteBridge. Модель — '+s.model+'. Характеристики и результаты доступны в паспорте.'
        }
        bbApplyModel(d,s.model,id)
      }
      run('UPDATE lots SET data=?,state=? WHERE id=?',JSON.stringify(d),s.state==='completed'?'ready':'draft',j.lot)
    }else{
      run('UPDATE order_passports SET buyerReport=? WHERE orderId=?',JSON.stringify({...verdict,id,summary:s}),j.ord)
      if(verdict.comparison==='MISMATCH'){
        run("UPDATE orders SET state='dispute',note=? WHERE id=?",'Расхождение с паспортом. '+verdict.differences.join(', '),j.ord)
        audit(j.actor,'auto-dispute',j.ord)
      }
    }
    run('INSERT INTO checks VALUES(?,?,?,?,?)',id,j.actor,j.ord||j.lot,now,verdict?.comparison||s.state)
    audit(j.actor,'tester-report',id)
    const answer={id,state:s.state,comparison:verdict?.comparison,...passportFace(j,s)}
    if(j.ord){
      answer.card=bbCardData(before.a.summary,s,verdict)
      // The Windows bridge limits its acknowledgement to 64 KiB.
      if(Buffer.byteLength(JSON.stringify(answer))>65536)delete answer.card.groups
      if(Buffer.byteLength(JSON.stringify(answer))>65536)delete answer.card
    }
    return answer
  }
  function passport(id){
    const record=read(id),a=record?.a
    check(a&&!a.order&&validSale(a.lot)&&get(`SELECT 1 FROM lots l JOIN members m ON l.seller=m.id WHERE l.id=? AND m.blocked=0
      AND l.state IN ('published','reserved','sold') AND json_extract(l.data,'$.hardwareCheck.id')=?`,a.lot,id),404)
    return {payload:record.payload,signature:record.signature,publicKey:pub.export({type:'spki',format:'der'}).toString('base64')}
  }
  return {cal,issue,claim,receive,passport,photoUrl,validListing,validSale,validOrder,validConfirmation,read,supports:k=>Object.hasOwn(profiles,k)}
}
