import {bbLoadSummary} from "./tester-profile.js"
import {assessCondition} from "./condition.js"
import {bbPeakLabels,bbValueLabels} from "./tester-metrics.js"
export function bbSellerPlan(r){
  const v=r?.values
  if(r?.kind!=="gpu"||r.state!=="completed"||r.errors!==0||![1200,1800].includes(r.seconds)||
     ![1,2,3].includes(v?.dxMode)||![640,960,1280,1600,1920,2560,3840].includes(v.dxWidth)||
     v.dxHeight!==v.dxWidth*9/16||!(v.renderSec>=r.seconds/2))return null
  return {kind:"gpu",seconds:r.seconds,gpuMode:v.dxMode,renderWidth:v.dxWidth}
}
export function bbSamePlan(a,b){
  if(a?.kind!=="gpu"&&b?.kind!=="gpu")return true
  const p=bbSellerPlan(a),q=bbSellerPlan(b)
  return !!p&&!!q&&p.seconds===q.seconds&&p.gpuMode===q.gpuMode&&p.renderWidth===q.renderWidth
}
export function bbOrderSuffix(r,separator){
  const p=bbSellerPlan(r)
  if(!p)throw Error("В паспорте нет полного режима GPU. Нужна ручная сверка.")
  return ["",p.seconds,p.gpuMode,p.renderWidth].join(separator)
}
export function bbOrderInfo(r){
  const p=bbSellerPlan(r)
  return p?([null,"Щадящий","Стандартный","Интенсивный"][p.gpuMode]+" · "+p.renderWidth+" × "+p.renderWidth*9/16+" · "+p.seconds/60+" мин. Параметры продавца зафиксированы. Для сверки нужен тестер 0.11.9 или новее"):"В паспорте нет настроек GPU. Нужна ручная сверка"
}
export function bbCardData(a,b,v){
 if(b?.kind!=="gpu")return null
 const fmt=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:2})
 const num=(n,s="")=>Number.isFinite(n)?fmt(n)+s:null
 const delta=(x,y,s="",pct=false)=>{
   if(!Number.isFinite(x)||!Number.isFinite(y)||(pct&&!x))return null
   const d=Number(((y-x)*(pct?100/x:1)).toFixed(2))
   return (d>0?"+":"")+fmt(d)+s
 }
 const mode=r=>[null,"Щадящий","Стандартный","Интенсивный"][r?.values?.dxMode]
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
 const health=b.errors>0?"Обнаружены ошибки":b.state!=="completed"?"Проверка не завершена":!same?"Полная сверка не засчитана":"Тест завершён без ошибок"
 row("Отпечаток",known||different?"Сохранён":null,known||different?"Получен":null,known?"Совпадает":"Разный")
 row("Модель",a?.model,b.model)
 row("Видеопамять · МиБ",a?.facts?.["VRAM, МиБ"],b.facts?.["VRAM, МиБ"])
 row("Режим",mode(a),mode(b))
 row("Разрешение",size(a),size(b))
 row("Длительность",num(a?.seconds/60," мин"),num(b.seconds/60," мин"))
 row("DirectX 11",num(a?.values?.renderSec/60," мин"),num(b.values?.renderSec/60," мин"),delta(a?.values?.renderSec,b.values?.renderSec," с"))
 row("Ошибки VRAM",num(a?.values?.vramErrors),num(b.values?.vramErrors))
 const metric=(label,x,y,u,du=u,pct=false)=>row(label,num(x,u),num(y,u),delta(x,y,du,pct))
 metric("Пик GPU",a?.peaks?.temp,b.peaks?.temp," °C")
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
   metric("GPU ≥ 90 %",x.dxHighSec,y.dxHighSec," с")
   const loadStatus=r=>Number.isFinite(r?.values?.dxObservedSec)?bbLoadSummary(r)?.status:null
   row("Длительная нагрузка",loadStatus(a),loadStatus(b),"По замерам")
 }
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
 add(total,"Класс состояния",ra.grade,rb.grade)
 add(total,"Балл из 100",ra.score,rb.score)
 add(total,"Длительность, с",a?.elapsed,b.elapsed)
 add(total,"Пакеты FP32",a?.passes,b.passes)
 add(total,"Ошибки проверки",a?.errors,b.errors,true)
 const facts=detail("Характеристики и драйверы")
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
   const minute=/^minute(\d+)$/.exec(k)
   const group=minute?temps:/^(dx|scene|gpuPcie|gpuComputeUnits)/.test(k)?graphics:/^(vram|gpuMemoryBusyPeakPct|gpuVramPeakUsedMiB|gpuMemoryBusBits)/.test(k)?memory:k==="gpuCorePeakMv"?sensors:calc
   const label=minute?"Минута "+minute[1]+" · пик, °C":k==="earlyRate"?"Первая минута нагрузки, GFLOP/s":k==="lateRate"?"Последняя минута нагрузки, GFLOP/s":bbValueLabels[k]||k
   const display=n=>n==null?null:k==="dxMode"?["","Щадящий","Стандартный","Интенсивный"][n]:k==="dxHresult"?"0x"+(n>>>0).toString(16).padStart(8,"0"):k==="vramLimit"?["—","Свободная ОЗУ","Лимит Windows","Видеопамять","Общая память или неизвестный бюджет","Лимит тестера","Лимит OpenCL"][n]??n:n
   add(group,label,display(x[k]),display(y[k]),/errors|flags|resets|events|dxCooling$|gpuPcie|gpuComputeUnits|gpuMemoryBusBits/i.test(k))
 }
 const missed=detail("Ограничения проверки")
 add(missed,"Всего недоступных проверок",a?.missingCount,b.missingCount)
 for(const label of new Set([...(a?.absent||[]),...(b.absent||[])])){
   add(missed,label,a?.absent?.includes(label)?"Не проверено":null,b.absent?.includes(label)?"Не проверено":null)
 }
 return {status,health,rows,groups:groups.filter(g=>g[1].length)}
}
export function bbPassportView(h,data){
 if(!data)return null
 const el=(c,...children)=>h("div",{className:"bc-"+c},...children)
 const head=()=>el("head",el("label","Параметр"),el("left","Продавец"),el("mid","Сверка"),el("right","Покупатель"))
 const primary=["Отпечаток","Модель","Видеопамять · МиБ","Режим","Разрешение","Длительность","Ошибки VRAM","Пик GPU","Загрузка 3D","GPU ≥ 90 %","Средний FPS · сцена DirectX 11"]
 const short={"Видеопамять · МиБ":"VRAM, МиБ","Средний FPS · сцена DirectX 11":"Средний FPS"}
 const pair=([label,left,mid,right],i)=>{
   const errors=/ошиб/i.test(label)&&[left,right].some(n=>/^[1-9]/.test(n))
   const tone=errors||mid==="Разный"?"bad":mid==="Совпадает"||/^0(?: |$)/.test(mid)?"ok":""
   return h("div",{className:"bc-pair",key:i},
     el("label",short[label]||label),el("left",left),el("mid "+tone,mid),el("right",right))
 }
 const tone=data.status==="Экземпляр совпадает"?"ok":["Другой отпечаток","Есть расхождения"].includes(data.status)?"bad":""
 const extra=data.rows.filter(r=>!primary.includes(r[0]))
 return el("card",
   el("mast",el("logo",h("span",null,"HARDWARE"),h("span",null,"Passport")),
     el("status "+tone,data.status,el("health",data.health))),
   head(),...data.rows.filter(r=>primary.includes(r[0])).map(pair),
   h("details",{className:"bc-full"},
     h("summary",null,"Полное сравнение"),
     ...extra.map(pair),
   el("note","FPS измерен в тестовой сцене DirectX 11 со сверкой кадров. В играх частота кадров будет другой. В центре показана разница относительно продавца. Температура, загрузка, размер буфера и скорость зависят от компьютера и охлаждения. Эти отличия сами по себе не означают подмену."),
     el("note","Прочерк означает, что измерения нет. Если данные есть только в одном отчёте, сверить их нельзя."),
     ...(data.groups||[]).map(([name,rows])=>h("div",{className:"bc-group",key:name},el("title",name),head(),...rows.map(pair)))))
}
export function bbOrderTable(h,a,b,v){
 return bbPassportView(h,bbCardData(a,b,v))
}
export async function bbSendCard(job,fragment,a,b,v){
 if(location.origin!=="https://kingbood.github.io"||b.kind!=="gpu")return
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
 if(!full||payload.length>44900)payload=text.encode(JSON.stringify({status:data.status,health:data.health,rows:data.rows}))
 const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:text.encode("bb-compare-v1/"+fragment)},key,payload)
 const token=btoa(String.fromCharCode(...iv,...new Uint8Array(bytes)))
 const port=40000+parseInt(id.slice(0,4),16)%8000
 const response=await fetch("http://127.0.0.1:"+port+"/bytebridge/comparison",{keepalive:true,headers:{"X-ByteBridge-Job":token},credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(8000)})
 if(response.status===200&&response.headers.get("content-length")==="0")await response.text()
}
