import {bbSamePlan} from "./order-profile.js";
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
export const hasUnit=r=>typeof r?.unit==="string"&&/^[0-9a-f]{64}$/.test(r.unit)&&new Set(r.unit).size>1;
export function compare(before,after) {
  const differences=[],changes=[],missing=[];
  const out=(comparison,message)=>({comparison,message,differences,changes,missing});
  if(!before||before.state!=="completed"||before.errors!==0||!before.model)
    return out("UNVERIFIABLE","Нет полного исходного паспорта продавца.");
  if(!after?.model||!Object.hasOwn(fields,before.kind))return out("UNVERIFIABLE","Не удалось определить устройство.");
  const a=before.facts||{},b=after.facts||{};
  if(before.kind!==after.kind)differences.push("Категория");
  // Older NVIDIA reports used UUID only. A board serial is a different namespace.
  const source=r=>r.facts?.["Источник отпечатка"]||"UUID GPU";
  const comparable=before.kind!=="gpu"||source(before)===source(after);
  if(comparable&&hasUnit(before)&&hasUnit(after)){
    if(before.unit!==after.unit)differences.push("Идентификатор экземпляра");
  }else missing.push("Идентификатор экземпляра");
  const pci=v=>norm(v).match(/VEN_[0-9A-F]{4}&DEV_[0-9A-F]{4}/)?.[0];
  const samePCI=pci(a["PCI ID"])&&pci(a["PCI ID"])===pci(b["PCI ID"]);
  if(model(before.model)!==model(after.model))(samePCI?changes:differences).push("Модель");
  for(const field of fields[before.kind]){
    let x=norm(a[field]),y=norm(b[field]);
    if(field==="PCI ID"){
      if(!pci(x)||!pci(y)){missing.push(field);continue}
      if(pci(x)!==pci(y))differences.push("PCI Vendor / Device");
      else if(x!==y)changes.push("PCI Subsystem");
      else if(!/SUBSYS_(?!00000000)[0-9A-F]{8}/.test(x))missing.push("PCI Subsystem");
    }else if(!x||!y){
      if(field!=="Тип видеопамяти"||x||y)missing.push(field);
    }else if(x!==y){
      if(field==="VRAM, МиБ"&&Math.abs(Number(x)-Number(y))>128)differences.push(field);
      else if(["Ёмкость, байт","Модулей","Ядра","Потоки"].includes(field))differences.push(field);
      else changes.push(field);
    }
  }
  if(differences.length)return out("MISMATCH","Обнаружены расхождения. Спор открыт для проверки обеих сторон.");
  if(!comparable||!hasUnit(before)||!hasUnit(after))return out("UNVERIFIABLE","Нельзя отличить два экземпляра одной модели. Нужна ручная сверка.");
  if(before.kind==="gpu"&&after.state==="completed"&&!bbSamePlan(before,after))changes.push("Условия проверки GPU");
  if(after.state!=="completed"||after.errors!==0)missing.push("Успешная повторная проверка");
  if(missing.length||changes.length)return out("PARTIAL MATCH","Идентификатор совпал, часть параметров изменилась или недоступна.");
  return out("MATCH","Идентификатор экземпляра и стабильные признаки совпали. Оцените также состояние товара.");
}
