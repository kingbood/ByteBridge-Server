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
export function bbOrderTable(h,a,b,verdict){
  if(b.kind!=="gpu")return null
  const fmt=(n,unit="")=>Number.isFinite(n)?Number(n.toFixed(2)).toLocaleString("ru-RU")+unit:"—"
  const rows=[
    ["Режим",r=>[null,"Щадящий","Стандартный","Интенсивный"][r.values?.dxMode]],
    ["Разрешение",r=>r.values?.dxWidth&&r.values.dxWidth+" × "+r.values.dxHeight],
    ["План",r=>fmt(r.seconds/60," мин")],
    ["DirectX 11",r=>fmt(r.values?.renderSec/60," мин")],
    ["Пик GPU",r=>fmt(r.peaks?.temp," °C")],
    ["Проверено VRAM",r=>fmt(r.values?.vramBufferMiB," МиБ")],
    ["Ошибки VRAM",r=>fmt(r.values?.vramErrors)],
    ["OpenCL, GFLOP/s",r=>fmt(r.values?.checkedGflops)]
  ]
  const same=bbSamePlan(a,b)
  return h("div",null,
    h("p",null,h("b",null,"Экземпляр · "),verdict.differences?.includes("Идентификатор экземпляра")?"отпечатки различаются":
      verdict.comparison==="MATCH"||verdict.comparison==="PARTIAL MATCH"?"отпечатки совпадают":"совпадение не подтверждено"),
    h("p",null,h("b",null,"Состояние · "),b.errors>0?"обнаружены ошибки":b.state!=="completed"?"проверка не завершена":
      same?"тест завершён без ошибок":"условия различаются или данных недостаточно. Полная сверка не засчитана."),
    h("div",{className:"bb-diff",style:{overflowWrap:"anywhere"}},
      ...["Показатель","Продавец","Покупатель"].map(t=>h("b",{key:t},t)),
      ...rows.flatMap(([label,get])=>[label,a&&get(a),get(b)].map((t,i)=>h("span",{key:label+i},t??"—")))),
    h("small",null,"Температура и скорость зависят от охлаждения и компьютера. Прочерк означает отсутствие данных."))
}
