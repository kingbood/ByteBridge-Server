import {bbSamePlan} from "./order-profile.js";
import {boardId,firmwareStatus} from "./firmware.js";
// Inputs are private normalized summaries, never user-edited listing fields.
// Driver versions, temperature, clocks, speed, host CPU and bus slot can change.
const norm=v=>String(v??"").normalize("NFKC").trim().toUpperCase().replace(/\s+/g," ");
const model=v=>norm(v).replace(/^(NVIDIA |AMD )/,"").replace(/^GEFORCE /,"");
const fields={
  gpu:["PCI ID","VRAM, МиБ","VBIOS","Тип видеопамяти"],
  cpu:["Ядра","Потоки"],ram:["Модулей"],mb:["Ревизия","BIOS"],
  ssd:["Ёмкость, байт","Прошивка"],hdd:["Ёмкость, байт","Прошивка"]
};
export function identity(r) {
  return [r.kind,model(r.model),...(fields[r.kind]||[]).map(k=>norm(r.facts?.[k]))];
}
// The CPU worker has no per-processor serial. A CPU model, CPUID or host
// board ID cannot distinguish two examples of the same processor.
export function unitSource(r){
  if(r?.kind==="gpu"){
    const source=r.facts?.["Источник отпечатка"];
    if(source==="UUID GPU"||source==="Номер платы")return source;
    return source==null&&r.version==="0.7.0"?"UUID GPU":null;
  }
  return ({ssd:"Серийный номер накопителя",hdd:"Серийный номер накопителя",
    ram:"Комплект модулей",mb:"Серийный номер платы"})[r?.kind]||null;
}
export const hasUnit=r=>!!unitSource(r)&&typeof r?.unit==="string"&&/^[0-9a-f]{64}$/.test(r.unit)&&new Set(r.unit).size>1;
export const unitReported=r=>!!unitSource(r)&&(r.signed===true?r.identified===true:hasUnit(r));
function modules(r){
  const f=r.facts||{},count=Number(f["Модулей"]);
  if(!Number.isInteger(count)||count<=0||count>96)return null;
  const rows=Array.from({length:count},(_,i)=>norm(f["Модуль "+(i+1)]));
  return rows.every(x=>x&&!x.endsWith("…"))?rows.sort():null;
}
export function compare(before,after) {
  const differences=[],changes=[],missing=[];
  const out=(comparison,message)=>({comparison,message,differences,changes,missing});
  if(!before||before.state!=="completed"||before.errors!==0||!before.model)
    return out("UNVERIFIABLE","Нет полного исходного паспорта продавца.");
  if(!after?.model||!Object.hasOwn(fields,before.kind))return out("UNVERIFIABLE","Не удалось определить устройство.");
  const a=before.facts||{},b=after.facts||{};
  if(before.kind!==after.kind)differences.push("Категория");
  const comparable=before.kind===after.kind&&unitSource(before)===unitSource(after);
  if(comparable&&hasUnit(before)&&hasUnit(after)){
    if(before.unit!==after.unit)differences.push("Идентификатор экземпляра");
  }else missing.push("Идентификатор экземпляра");
  const pci=v=>boardId(v)?.pci;
  const samePCI=pci(a["PCI ID"])&&pci(a["PCI ID"])===pci(b["PCI ID"]);
  if(model(before.model)!==model(after.model))(samePCI?changes:differences).push("Модель");
  for(const field of fields[before.kind]){
    let x=norm(a[field]),y=norm(b[field]);
    if(field==="PCI ID"){
      if(!pci(x)||!pci(y)){missing.push(field);continue}
      if(pci(x)!==pci(y))differences.push("PCI Vendor / Device");
      else if(!boardId(x).sub||!boardId(y).sub)missing.push("PCI Subsystem");
      else if(boardId(x).sub!==boardId(y).sub)changes.push("PCI Subsystem");
    }else if(!x||!y){
      if(field!=="Тип видеопамяти"||x||y)missing.push(field);
    }else if(x!==y){
      if(field==="VRAM, МиБ"&&Math.abs(Number(x)-Number(y))>128)differences.push(field);
      else if(["Ёмкость, байт","Модулей","Ядра","Потоки"].includes(field))differences.push(field);
      else changes.push(field);
    }
  }
  if(before.kind==="gpu"&&after.kind==="gpu"){
    const left=firmwareStatus(before),right=firmwareStatus(after);
    if(left.image&&right.image&&left.image!==right.image)changes.push("SHA-256 образа VBIOS");
    else if(!!left.image!==!!right.image)missing.push("Повторная сверка образа VBIOS");
    for(const warning of new Set([...left.warnings,...right.warnings]))changes.push(warning);
  }
  if(before.kind==="ram"&&after.kind==="ram"){
    const left=modules(before),right=modules(after);
    if(!left||!right)missing.push("Состав комплекта ОЗУ");
    else if(JSON.stringify(left)!==JSON.stringify(right))changes.push("Маркировка модулей ОЗУ");
    if(!(Number(a["ОЗУ, МиБ"])>0&&Number(b["ОЗУ, МиБ"])>0))missing.push("ОЗУ, МиБ");
    else if(Number(a["ОЗУ, МиБ"])!==Number(b["ОЗУ, МиБ"]))differences.push("ОЗУ, МиБ");
  }
  if(differences.length)return out("MISMATCH","Обнаружены расхождения. Спор открыт для проверки обеих сторон.");
  if(!comparable||!hasUnit(before)||!hasUnit(after))return out("UNVERIFIABLE","Нельзя отличить два экземпляра одной модели. Нужна ручная сверка.");
  if(after.state==="completed"&&!bbSamePlan(before,after))changes.push("Условия проверки");
  if(after.state!=="completed"||after.errors!==0)missing.push("Успешная повторная проверка");
  if(missing.length||changes.length)return out("PARTIAL MATCH",changes.some(s=>s.includes("VBIOS"))?
    "Отпечаток совпал. Сведения о VBIOS различаются. Возможна официальная смена прошивки, нужна ручная сверка.":
    "Идентификатор совпал, часть параметров изменилась или недоступна.");
  return out("MATCH","Идентификатор экземпляра и стабильные признаки совпали. Оцените также состояние товара.");
}
