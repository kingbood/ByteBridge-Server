// Never synthesize one controller's SMART attributes from another's.
// In particular E7 is meaningful only when the tester decoded the SA400
// indicator. The conversion to used percent is for the BB-2 score only.
export function diskLife(r){
  if(r?.kind!=="ssd")return null;
  const v=r.values||{};
  if(Number.isInteger(v.percentageUsed)&&v.percentageUsed>=0)
    return {label:"Использовано ресурса",percent:v.percentageUsed,remaining:false};
  if(isNvme(r)||!Number.isInteger(v.ataLifeRemainingPct)||v.ataLifeRemainingPct<0||v.ataLifeRemainingPct>100)return null;
  return {label:v.ataKingstonE7===1?"Остаток по SMART E7":"Остаток по SMART",percent:v.ataLifeRemainingPct,remaining:true};
}

export function isNvme(r){
  return [2,3].includes(r?.values?.smartSource)||/nvme/i.test(r?.facts?.["Интерфейс"]||"");
}

export function diskSmart(r){
  const v=r?.values||{},f=r?.facts||{};
  const reserve=Number.isFinite(v.availableSpare)&&Number.isFinite(v.spareThreshold)&&
    (v.availableSpare<v.spareThreshold||v.availableSpare===v.spareThreshold&&v.spareThreshold<100);
  const warning=["Caution","Bad"].includes(f.SMART)||[1,2].includes(Number(f["HealthStatus Windows"]))||
    v.percentageUsed>=100||v.ataLifeRemainingPct===0||reserve||
    ["mediaErrors","criticalWarning","pending","reallocated","uncorrectable","windowsPredictFailure",
      "sataCrcRawDelta","ataSpinRetriesDelta","ataReallocationEventsDelta","nvmeCriticalMinutesDelta","nvmeWarningMinutesDelta"]
      .some(key=>v[key]>0);
  const status=warning?"Есть предупреждение":f.SMART==="Good"?"Без предупреждений":"Нет данных";
  const source=({1:"SMART · DiskInfoToolkit",2:"NVMe · DiskInfoToolkit",3:"NVMe · журнал 02h контроллера"})[v.smartSource];
  const binding=v.smartBinding===2?"Серийный номер сверен с Windows":
    v.smartBinding===1?"Сверены номер диска, шина и объём. Серийный номер не подтверждён":"Сверка с Windows не подтверждена";
  return {status,warning,source,binding};
}

// Preserve the six decimals in the wire format, especially 99.999999 vs 100.
export function diskNumber(n){
  return Number.isFinite(n)?n.toLocaleString("ru-RU",{maximumFractionDigits:6}):"Нет данных";
}

export function diskRead(r){
  const v=r?.values||{};
  const unique=v.readUniqueMiB??(!r?.level?v.sampleMiB:undefined);
  const coverage=Number.isFinite(v.readCoveragePct)?diskNumber(v.readCoveragePct)+" %":null;
  const full=v.extendedComplete===1&&v.readCoveragePct===100&&v.readErrors===0&&v.readFailureOffset==null&&unique>0;
  const direct=v.readOps>0||unique>0;
  const fourK=v.disk4kOps>0&&v.disk4kErrors===0&&v.disk4kIOPS>0;
  return {unique,coverage,full,direct,fourK};
}
