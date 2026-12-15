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
 return {status,health,rows}
}
export function bbPassportView(h,data){
 if(!data)return null
 const el=(c,...children)=>h("div",{className:"bc-"+c},...children)
 return el("card",
   el("brand","BYTEBRIDGE / СВЕРКА GPU"),
   el("logo",h("span",null,"HARDWARE"),h("span",null,"Passport")),
   el("status",data.status,el("health",data.health)),
   el("head",el("left","Продавец"),el("mid","Сверка"),el("right","Покупатель")),
   ...data.rows.map(([label,left,mid,right])=>h("div",{className:"bc-pair",key:label},
     el("label",label),el("row",el("left",left),el("mid",mid),el("right",right)))),
   el("note","В центре показана разница относительно продавца. Температура, загрузка, размер буфера и скорость зависят от компьютера и охлаждения. Эти отличия сами по себе не означают подмену."))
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
 const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:text.encode("bb-compare-v1/"+fragment)},key,text.encode(JSON.stringify(data)))
 const token=btoa(String.fromCharCode(...iv,...new Uint8Array(bytes)))
 const port=40000+parseInt(id.slice(0,4),16)%8000
 const response=await fetch("http://127.0.0.1:"+port+"/bytebridge/comparison",{keepalive:true,headers:{"X-ByteBridge-Job":token},credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(8000)})
 if(response.status===200&&response.headers.get("content-length")==="0")await response.text()
}
