import {assessCondition} from "./condition.js"
import {firmwareStatus} from "./firmware.js"
import {diskSmart,diskLife,diskRead,diskNumber} from "./disk-evidence.js"
import {boardPorts,boardNotice} from "./board-evidence.js"
import {bbLoadSummary,bbLevelName,bbPlanTime,bbValidDuration,profiles,gpuWidths} from "./tester-profile.js"
import {peakTemperature,bbPeakLabels,bbValueLabels,measurementRows,duration} from "./tester-metrics.js"
export function bbSellerPlan(r){
  if(!r||!Object.hasOwn(profiles,r.kind)||r.state!=="completed"||r.errors!==0)return null
  const {kind,seconds,level,values:v}=r
  const ranked=level!==undefined&&level!==0
  if(ranked&&!bbValidDuration(r))return null
  if(kind!=="gpu")return ranked?{kind,seconds,gpuMode:0,renderWidth:0,level}:
    seconds===profiles[kind]?{kind,seconds}:null
  if((!ranked&&![1200,1800].includes(seconds))||![1,2,3].includes(v?.dxMode)||
      !gpuWidths.includes(v.dxWidth)||v.dxHeight!==v.dxWidth*9/16||!(v.renderSec>=seconds/2))return null
  return {kind,seconds,gpuMode:v.dxMode,renderWidth:v.dxWidth,...(ranked?{level}:{})}
}
export function bbSamePlan(a,b){
  if(a?.kind!=="gpu"&&b?.kind!=="gpu"&&!a?.level&&!b?.level)return true
  const p=bbSellerPlan(a),q=bbSellerPlan(b)
  return !!p&&!!q&&p.kind===q.kind&&p.level===q.level&&p.seconds===q.seconds&&p.gpuMode===q.gpuMode&&p.renderWidth===q.renderWidth
}
export function bbOrderSuffix(r,separator){
  const p=bbSellerPlan(r)
  if(!p)throw Error("В паспорте нет полного плана. Нужна ручная сверка.")
  if(!p.level&&p.kind!=="gpu")return ""
  return ["",p.seconds,p.gpuMode,p.renderWidth,...(p.level?[p.level]:[])].join(separator)
}
export function bbOrderInfo(r){
  const p=bbSellerPlan(r)
  if(!p)return "В паспорте нет плана проверки. Нужна ручная сверка"
  const info=[p.level?bbLevelName(p.level):"Архивный профиль"]
  if(p.kind==="gpu")info.push(["","Слабый","Стандартный","Интенсивный"][p.gpuMode],p.renderWidth+" × "+p.renderWidth*9/16)
  return [...info,bbPlanTime(p)].join(" · ")+". Параметры продавца зафиксированы"
}
export function bbCardData(a,b,v){
 if(!b||!Object.hasOwn(profiles,b.kind))return null
 const fmt=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:2})
 const num=(n,s="")=>Number.isFinite(n)?fmt(n)+s:null
 const delta=(x,y,s="",pct=false)=>{
   if(!Number.isFinite(x)||!Number.isFinite(y)||(pct&&!x))return null
   const d=Number(((y-x)*(pct?100/x:1)).toFixed(2))
   return (d>0?"+":"")+fmt(d)+s
 }
 const mode=r=>[null,"Слабый","Стандартный","Интенсивный"][r?.values?.dxMode]
 const size=r=>r?.values?.dxWidth&&r.values.dxHeight?r.values.dxWidth+" × "+r.values.dxHeight:null
 const rows=[]
 function row(label,x,y,mid=undefined){
   const ok=x!=null&&y!=null
   rows.push([label,x??"—",!ok?"Нет данных":mid===undefined?(x===y?"Совпадает":"Отличается"):mid??"—",y??"—"])
 }
 const known=["MATCH","PARTIAL MATCH"].includes(v.comparison)
 const different=v.differences?.includes("Идентификатор экземпляра")
 const same=bbSamePlan(a,b)
 const status=different?"Другой отпечаток":v.comparison==="MISMATCH"?"Есть расхождения":!known?"Экземпляр не подтверждён":!same||v.comparison!=="MATCH"?"Частичное совпадение":"Экземпляр совпадает"
 const disk=["ssd","hdd"].includes(b.kind)
 const portsA=boardPorts(a),portsB=boardPorts(b)
 const faults=portsA?.failed.length||portsB?.failed.length
 const health=b.errors>0||disk&&(b.values?.disk4kErrors>0||b.values?.readErrors>0)?"Обнаружены ошибки":
   disk&&diskSmart(b).warning?"Есть предупреждение о состоянии диска":b.state!=="completed"?"Проверка не завершена":
   faults?"Есть ручные отметки о неисправностях":!same?"Полная сверка не засчитана":
   boardNotice(a)||boardNotice(b)?"Есть замечания по периферии или драйверам":"Тест завершён без ошибок"
 row("Отпечаток",known||different?"Сохранён":null,known||different?"Получен":null,known?"Совпадает":"Разный")
 row("Модель",a?.model,b.model)
 const kind=b.kind
 const level=r=>r?bbLevelName(r.level):null
 if(kind!=="gpu"){
   row("Уровень",level(a),level(b))
   row("План",a?bbPlanTime(a):null,bbPlanTime(b))
   const rating=r=>{const c=assessCondition(r);return c.grade?c.grade+" · "+c.score+"/100":"Без оценки"}
   row("Класс и балл",a?rating(a):null,rating(b),a&&assessCondition(a).version!==assessCondition(b).version?"Разные методики":undefined)
   row("Время проверки",a?duration(a.elapsed):null,duration(b.elapsed),delta(a?.elapsed,b.elapsed," с"))
   const reading=(title,key,unit="",exact=false)=>{
     const x=a?.values?.[key],y=b.values?.[key]
     row(title,num(x,unit),num(y,unit),exact?undefined:delta(x,y,unit))
   }
   if(kind==="cpu"){
     row("Ядра",a?.facts?.["Ядра"],b.facts?.["Ядра"])
     reading("SHA-256","sha256MiBs"," МиБ/с")
     reading("Ошибки FP32","cpuFloatErrors","",true)
     reading("Ошибки FP64","cpuFp64Errors","",true)
   }else if(kind==="ram"){
     row("ОЗУ, МиБ",a?.facts?.["ОЗУ, МиБ"],b.facts?.["ОЗУ, МиБ"])
     reading("Буфер","bufferMiB"," МиБ")
     if(a?.values?.ramProof===1||b.values.ramProof===1){
       reading("Проверено без повторов","ramCheckedMiB"," МиБ")
       reading("От свободной ОЗУ","ramCoveragePct"," %",true)
     }
     row("Проходы",num(a?.passes),num(b.passes),delta(a?.passes,b.passes))
     reading("Ошибки ОЗУ","ramErrors","",true)
   }else if(kind==="mb"){
     row("BIOS",a?.facts?.BIOS,b.facts?.BIOS)
     reading("Опросы PnP","boardPnpScans")
     reading("Устройства","boardPnpDevices")
     reading("Ошибки в группах PnP","pnpGroupErrors","",true)
     reading("Замечания PnP · общий пик","boardPnpErrors","",true)
     if(boardNotice(a)||boardNotice(b))reading("Вне групп платы · пик","mbPnpAdvisories","",true)
     if(portsA||portsB){
       const count=ports=>ports?.rows.length?num(ports.failed.length):null
       row("Не работают · вручную",count(portsA),count(portsB))
       const left=new Map(portsA?.rows.map(p=>[p.key,p])),right=new Map(portsB?.rows.map(p=>[p.key,p]))
       const keys=[...new Set([...(portsA?.failed||[]),...(portsB?.failed||[])].map(p=>p.key))]
       // Core/Pages.cs accepts at most 32 primary rows. Keep every failure
       // in the short card even when the optional detail groups are omitted.
       if(keys.length>16){
         for(let i=0;i<keys.length;i+=8){
           const labels=side=>keys.slice(i,i+8).map(k=>side.get(k)).filter(p=>p?.code===5).map(p=>p.label).join(", ")||null
           row("Не работают · список "+(i/8+1),labels(left),labels(right),"Сверьте вручную")
         }
       }else for(const key of keys){
         const x=left.get(key),y=right.get(key)
         row((x||y).label,x?.text,y?.text,x?.code===y?.code?"Обе отметки":"Нужна сверка")
       }
     }
   }else{
     const smartA=diskSmart(a),smartB=diskSmart(b),readA=diskRead(a),readB=diskRead(b)
     const status=smart=>smart.status==="Нет данных"?null:smart.status
     row("SMART",status(smartA),status(smartB))
     const bound=r=>r?.values?.smartBinding===2?"Сверен":r?.values?.smartBinding===1?"Не сверен":null
     row("Сверка номера с Windows",bound(a),bound(b),a?.values?.smartBinding===2&&b.values?.smartBinding===2?"Обе проверки":"Не подтверждена")
     if(kind==="ssd"){
       const lifeA=diskLife(a),lifeB=diskLife(b)
       const lifeText=life=>life?(life.remaining?"Осталось ":"Использовано ")+life.percent+" %":null
       row("Ресурс SSD",lifeText(lifeA),lifeText(lifeB),lifeA?.label!==lifeB?.label?"Разные показатели":undefined)
     }
     row("Охват",readA.coverage,readB.coverage)
     const unique=read=>read.unique>0?diskNumber(read.unique)+" МиБ":null
     row("Без повторов",unique(readA),unique(readB))
     const rate=r=>r?.values?.extendedReadMiBs??r?.values?.sampleReadMiBs
     row("Чтение",num(rate(a)," МиБ/с"),num(rate(b)," МиБ/с"),delta(rate(a),rate(b)," МиБ/с"))
     if(readA.fourK||readB.fourK)reading("4 КиБ","disk4kIOPS"," оп/с")
     reading("Задержка p99","readP99Ms"," мс")
     reading("Ошибки чтения","readErrors","",true)
   }
   if(kind!=="mb")row(kind==="ram"?"Пик CPU":"Пик температуры",num(a?.peaks?.temp," °C"),num(b.peaks?.temp," °C"),delta(a?.peaks?.temp,b.peaks?.temp," °C"))
   const details=r=>new Map(r?measurementRows(r,key=>!/серийн|serial|uuid|unitHash/i.test(key)):[])
   const left=details(a),right=details(b)
   const all=[...new Set([...left.keys(),...right.keys()])].map(key=>{
      const x=left.get(key),y=right.get(key)
      return [key,x??"—",x==null||y==null?"Нет данных":x===y?"Совпадает":"Отличается",y??"—"]
   })
   return {kind,status,health,rows,groups:[["Все показатели",all]]}
 }
 row("Видеопамять · МиБ",a?.facts?.["VRAM, МиБ"],b.facts?.["VRAM, МиБ"])
 row("Режим",mode(a),mode(b))
 row("Разрешение",size(a),size(b))
 row("Длительность",num(a?.seconds/60," мин"),num(b.seconds/60," мин"))
 row("DirectX 11",num(a?.values?.renderSec/60," мин"),num(b.values?.renderSec/60," мин"),delta(a?.values?.renderSec,b.values?.renderSec," с"))
 row("Ошибки VRAM",num(a?.values?.vramErrors),num(b.values?.vramErrors))
 const metric=(label,x,y,u,du=u,pct=false)=>row(label,num(x,u),num(y,u),delta(x,y,du,pct))
 metric("Пик GPU",peakTemperature(a),peakTemperature(b)," °C")
 metric("Загрузка 3D",a?.values?.dxLoad,b.values?.dxLoad," %"," п.п.")
 metric("Буфер VRAM",a?.values?.vramBufferMiB,b.values?.vramBufferMiB," МиБ")
 metric("OpenCL · GFLOP/s",a?.values?.checkedGflops,b.values?.checkedGflops,""," %",true)
 const x=a?.values||{},y=b.values||{}
 metric("Средний FPS · сцена DirectX 11",x.sceneAvg,y.sceneAvg,""," %",true)
 metric("Минимальный FPS · сцена",x.sceneMin,y.sceneMin,""," %",true)
 metric("Максимальный FPS · сцена",x.sceneMax,y.sceneMax,""," %",true)
 metric("Частота GPU · пик",a?.peaks?.mhz,b.peaks?.mhz," МГц")
 metric("Мощность GPU · пик",a?.peaks?.watts,b.peaks?.watts," Вт")
 row("Ошибки DirectX",num(x.dxErrors),num(y.dxErrors))
 row("Ошибки FP32",num(x.computeErrors),num(y.computeErrors))
 row("Ошибки целых чисел",num(x.integerErrors),num(y.integerErrors))
 if(Number.isFinite(x.dxObservedSec)||Number.isFinite(y.dxObservedSec)){
   const adaptive=r=>bbLoadSummary(r)?.adaptive?.status;
   if(adaptive(a)||adaptive(b))row("Адаптивный стресс-тест",adaptive(a),adaptive(b),"По замерам")
   metric("GPU ≥ 90 %",x.dxHighSec,y.dxHighSec," с")
   const loadStatus=r=>{
     const load=bbLoadSummary(r)
     return load?.adaptive?.passed?"Адаптивный тест пройден":Number.isFinite(r?.values?.dxObservedSec)?load?.status:null
   }
   row(adaptive(a)||adaptive(b)?"Результат нагрузки":"Длительная нагрузка",loadStatus(a),loadStatus(b),"По замерам")
 }
 if(a?.level||b.level)row("Уровень",level(a),level(b))
 const groups=[]
 const detail=(name)=>{const entries=[];groups.push([name,entries]);return entries}
 const add=(list,label,left,right,exact=false)=>{
   const numbers=Number.isFinite(left)&&Number.isFinite(right)
   const show=n=>typeof n==="number"?num(n):n==null||n===""?null:String(n)
   const l=show(left),r=show(right)
   list.push([label,l??"—",l==null||r==null?"Нет данных":numbers&&!exact?delta(left,right):l===r?"Совпадает":"Отличается",r??"—"])
 }
 const total=detail("Итоги проверки")
 const rate=r=>r?assessCondition(r):{}
 const ra=rate(a),rb=rate(b)
 add(total,"Модель",a?.model,b.model)
 add(total,"Методика",ra.version,rb.version)
 if(ra.version&&rb.version&&ra.version!==rb.version){
   total.push(["Класс состояния",ra.grade??"—","Разные методики",rb.grade??"—"])
   total.push(["Балл из 100",ra.score??"—","Разные методики",rb.score??"—"])
 }else{
   add(total,"Класс состояния",ra.grade,rb.grade)
   add(total,"Балл из 100",ra.score,rb.score)
 }
 add(total,"Длительность, с",a?.elapsed,b.elapsed)
 add(total,"Пакеты FP32",a?.passes,b.passes)
 add(total,"Ошибки проверки",a?.errors,b.errors,true)
 const facts=detail("Характеристики и драйверы")
 const fwA=firmwareStatus(a),fwB=firmwareStatus(b)
 facts.push(["VBIOS · эталон",fwA.status,fwA.matched&&fwB.matched?
   (fwA.image===fwB.image?"Совпадает образ":"Разные образы"):"Сверка не подтверждена",fwB.status])
 const keys=(u,w)=>[...new Set([...Object.keys(u||{}),...Object.keys(w||{})])].sort((a,b)=>a.localeCompare(b,"ru",{numeric:true}))
 for(const key of keys(a?.facts,b.facts)){
   if(/серийн|serial|uuid|unitHash/i.test(key))continue
   add(facts,key,a?.facts?.[key],b.facts?.[key],true)
 }
 const sensors=detail("Пиковые показания датчиков")
 for(const key of keys(a?.peaks,b.peaks)){
   add(sensors,key==="rate"?"OpenCL, GFLOP/s":bbPeakLabels[key]||key,a?.peaks?.[key],b.peaks?.[key])
 }
 const graphics=detail("Графика и FPS"),memory=detail("Видеопамять"),calc=detail("Вычисления и стабильность"),temps=detail("Температура по минутам")
 for(const k of keys(x,y)){
   if(k==="vbiosReferenceMatch")continue
   const minute=/^minute(\d+)$/.exec(k)
   const group=minute?temps:/^(dx|scene|gpuPcie|gpuComputeUnits)/.test(k)?graphics:/^(vram|gpuMemoryBusyPeakPct|gpuVramPeakUsedMiB|gpuMemoryBusBits)/.test(k)?memory:k==="gpuCorePeakMv"?sensors:calc
   const label=minute?"Минута "+minute[1]+" · пик, °C":k==="earlyRate"?"Первая минута нагрузки, GFLOP/s":k==="lateRate"?"Последняя минута нагрузки, GFLOP/s":bbValueLabels[k]||k
   const display=n=>n==null?null:k==="dxMode"?["","Слабый","Стандартный","Интенсивный"][n]:k==="dxHresult"?"0x"+(n>>>0).toString(16).padStart(8,"0"):k==="vramLimit"?["—","Свободная ОЗУ","Лимит Windows","Видеопамять","Общая память или неизвестный бюджет","Лимит тестера","Лимит OpenCL"][n]??n:n
   add(group,label,display(x[k]),display(y[k]),/errors|flags|resets|events|dxCooling$|gpuPcie|gpuComputeUnits|gpuMemoryBusBits/i.test(k))
 }
 const missed=detail("Ограничения проверки")
 add(missed,"Всего недоступных проверок",a?.missingCount,b.missingCount)
 for(const label of new Set([...(a?.absent||[]),...(b.absent||[])])){
   add(missed,label,a?.absent?.includes(label)?"Не проверено":null,b.absent?.includes(label)?"Не проверено":null)
 }
 return {kind,status,health,rows,groups:groups.filter(g=>g[1].length)}
}
export function bbPassportView(h,data){
 if(!data)return null
 const el=(c,...children)=>h("div",{className:"bc-"+c},...children)
 const head=()=>el("head",el("label","Параметр"),el("left","Продавец"),el("mid","Сверка"),el("right","Покупатель"))
 const gpu=!data.kind||data.kind==="gpu"
 const primary=gpu?["Отпечаток","Модель","Уровень","Видеопамять · МиБ","Режим","Разрешение","Длительность","Ошибки VRAM","Пик GPU","Загрузка 3D","GPU ≥ 90 %","Средний FPS · сцена DirectX 11"]:data.rows.map(r=>r[0])
 const short={"Видеопамять · МиБ":"VRAM, МиБ","Средний FPS · сцена DirectX 11":"Средний FPS"}
 const pair=([label,left,mid,right],i)=>{
   const errors=/ошиб/i.test(label)&&[left,right].some(n=>/^[1-9]/.test(n))
   const manual=data.kind==="mb"&&[left,right].some(value=>/^Не работает по повторной/.test(value))
   const tone=errors||manual||mid==="Разный"?"bad":mid==="Совпадает"||/^0(?: |$)/.test(mid)?"ok":""
   return h("div",{className:"bc-pair",key:i},
     el("label",short[label]||label),el("left",left),el("mid "+tone,mid),el("right",right))
 }
 const tone=data.status==="Экземпляр совпадает"?"ok":["Другой отпечаток","Есть расхождения"].includes(data.status)?"bad":""
 const extra=data.rows.filter(r=>!primary.includes(r[0]))
 return el("card",
   el("mast",el("logo",h("span",null,"HARDWARE"),h("span",null,"Passport")),
     el("status "+tone,data.status,el("health",data.health))),
   data.kind==="mb"&&el("note","Номера разъёмов указали участники. Сверьте их по расположению на плате. Ручные отметки о неисправности показываются отдельно от совпадения экземпляра."),
   head(),...data.rows.filter(r=>primary.includes(r[0])).map(pair),
   h("details",{className:"bc-full"},
     h("summary",null,"Полное сравнение"),
     ...extra.map(pair),
   gpu&&el("note","FPS измерен в тестовой сцене DirectX 11 со сверкой кадров. В играх частота кадров будет другой. В центре показана разница относительно продавца. Температура, загрузка, размер буфера и скорость зависят от компьютера и охлаждения. Эти отличия сами по себе не означают подмену."),
     el("note","Прочерк означает, что измерения нет. Если данные есть только в одном отчёте, сверить их нельзя."),
     ...(data.groups||[]).map(([name,rows])=>h("div",{className:"bc-group",key:name},el("title",name),head(),...rows.map(pair)))))
}
export function bbOrderTable(h,a,b,v){
 return bbPassportView(h,bbCardData(a,b,v))
}
export async function bbSendCard(job,fragment,a,b,v){
 if(location.origin!=="https://kingbood.github.io")return
 const id=job.id.replaceAll("-","")
 const data=bbCardData(a,b,v)
 const text=new TextEncoder()
 const key=await crypto.subtle.importKey("raw",Uint8Array.from(job.key.match(/../g),n=>parseInt(n,16)),"AES-GCM",false,["encrypt"])
 const iv=crypto.getRandomValues(new Uint8Array(12))
 let full=false
 try{
   full=sessionStorage.getItem("bb.card.v2")===fragment.slice(-24)
   if(full)sessionStorage.removeItem("bb.card.v2")
 }catch{}
 let payload=text.encode(JSON.stringify(data))
 if(!full||payload.length>44900)payload=text.encode(JSON.stringify({kind:data.kind,status:data.status,health:data.health,rows:data.rows}))
 const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:text.encode("bb-compare-v1/"+fragment)},key,payload)
 const token=btoa(String.fromCharCode(...iv,...new Uint8Array(bytes)))
 const port=40000+parseInt(id.slice(0,4),16)%8000
 const response=await fetch("http://127.0.0.1:"+port+"/bytebridge/comparison",{keepalive:true,headers:{"X-ByteBridge-Job":token},credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(8000)})
 if(response.status===200&&response.headers.get("content-length")==="0")await response.text()
}
