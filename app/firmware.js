// Public descriptions are derived from measurements. Never display a tester-
// supplied verdict as if it were the result of a server-side catalog lookup.
export const firmwareFields=["VBIOS · Windows","VBIOS · NVAPI","VBIOS · SHA-256",
  "VBIOS · PCI Windows","VBIOS · PCI DXGI","VBIOS · источник образа"];
const flags=["vbiosPciMatch","vbiosSubsystemMatch","vbiosVersionMatch","vbiosStructureOk","vbiosChecksumOk","vbiosReferenceMatch"];
const digest=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
export function boardId(s){
  const match=typeof s==="string"&&s.trim().toUpperCase().match(/^VEN_([0-9A-F]{4})&DEV_([0-9A-F]{4})(?:&SUBSYS_([0-9A-F]{8}))?(?:&REV_[0-9A-F]{2})?$/);
  if(!match||[match[1],match[2]].some(n=>n==="0000"||n==="FFFF"))return null;
  const pci="VEN_"+match[1]+"&DEV_"+match[2];
  const sub=match[3]&&!["00000000","FFFFFFFF"].includes(match[3])?match[3]:null;
  return {vendor:match[1],pci,sub,full:sub?pci+"&SUBSYS_"+sub:pci};
}
const revision=s=>{
  if(typeof s!=="string")return null;
  const m=s.trim().toUpperCase().match(/^(?:VERSION\s+)?([0-9A-F]{1,4}(?:\.[0-9A-F]{1,4}){0,5}|113-[A-Z0-9]{3,20}-[A-Z0-9]{1,12})$/);
  return m&&/[1-9]/.test(m[1])?m[1]:null;
};
function observations(f){
  const primary=boardId(f["PCI ID"]);
  const ids=[primary,boardId(f["VBIOS · PCI Windows"]),boardId(f["VBIOS · PCI DXGI"])].filter(Boolean);
  const primaryVersion=["Windows","NVAPI"].includes(f["Источник VBIOS"])?null:f.VBIOS;
  const versions=[primaryVersion,f["VBIOS · Windows"],f["VBIOS · NVAPI"]].map(revision).filter(Boolean);
  const distinct=list=>new Set(list).size>1;
  const comparable=[true,false].map(part=>versions.filter(s=>s.startsWith("113-")===part)).filter(group=>group.length>1);
  const versionConflict=comparable.some(distinct);
  return {primary,versionConflict,versionKnown:comparable.length>0,pciConflict:distinct(ids.map(x=>x.pci))||
    primary&&f["PCI Vendor"]&&primary.vendor!==String(f["PCI Vendor"]).toUpperCase(),
    boardConflict:distinct(ids.map(x=>x.sub).filter(Boolean))};
}
export function validFirmware(r){
  const f=r.facts||{},v=r.values||{};
  const has=k=>Object.hasOwn(v,k);
  const present=firmwareFields.some(k=>Object.hasOwn(f,k))||flags.some(has)||has("vbiosImageBytes");
  if(!present)return true;
  if(r.kind!=="gpu"||flags.some(k=>has(k)&&![0,1].includes(v[k])))return false;
  const win=boardId(f["VBIOS · PCI Windows"]),dx=boardId(f["VBIOS · PCI DXGI"]);
  if(("VBIOS · PCI Windows" in f&&!win)||("VBIOS · PCI DXGI" in f&&!dx))return false;
  if(win&&dx&&(v.vbiosPciMatch!==Number(win.pci===dx.pci)||
     win.pci===dx.pci&&win.sub&&dx.sub&&v.vbiosSubsystemMatch!==Number(win.sub===dx.sub)))return false;
  if(has("vbiosSubsystemMatch")&&v.vbiosPciMatch!==1)return false;
  if(v.vbiosVersionMatch===1&&observations(f).versionConflict)return false;
  if(!has("vbiosImageBytes")&&!has("vbiosStructureOk")&&!has("vbiosChecksumOk")&&!has("vbiosReferenceMatch")&&
      !("VBIOS · SHA-256" in f)&&!("VBIOS · источник образа" in f))return true;
  if(!Number.isSafeInteger(v.vbiosImageBytes)||v.vbiosImageBytes<1||v.vbiosImageBytes>4194304||
     !has("vbiosStructureOk")||!digest(f["VBIOS · SHA-256"]))return false;
  if(v.vbiosStructureOk===1&&v.vbiosImageBytes<512||has("vbiosChecksumOk")&&v.vbiosStructureOk!==1)return false;
  if(has("vbiosReferenceMatch")&&(v.vbiosStructureOk!==1||v.vbiosChecksumOk===0))return false;
  return !("VBIOS · источник образа" in f)||f["VBIOS · источник образа"]==="ACPI VFCT"&&dx?.vendor==="1002"&&
    !!dx.sub&&win?.full===dx.full&&v.vbiosPciMatch===1&&v.vbiosSubsystemMatch===1;
}
export function cleanFirmwareFacts(f){
  const publicFacts={...f};
  for(const key of Object.keys(publicFacts)){
    if(/vbios|подлинност|оригинальност/iu.test(key)&&key!=="VBIOS"&&key!=="Источник VBIOS"&&!firmwareFields.includes(key))
      delete publicFacts[key];
  }
  for(const key of ["VBIOS · Windows","VBIOS · NVAPI"]){
    if(!revision(publicFacts[key]))delete publicFacts[key];
  }
  if(!["NVML","AMD ADL","Windows","NVAPI"].includes(publicFacts["Источник VBIOS"]))delete publicFacts["Источник VBIOS"];
  if(publicFacts.VBIOS&&!revision(publicFacts.VBIOS))delete publicFacts.VBIOS;
  return publicFacts;
}
export function firmwareStatus(report){
  const r=report||{},f=r.facts||{},v=r.values||{};
  const {primary,versionConflict,versionKnown,pciConflict,boardConflict}=observations(f);
  const win=boardId(f["VBIOS · PCI Windows"]),dx=boardId(f["VBIOS · PCI DXGI"]);
  const manufacturer=({"10DE":"NVIDIA","1002":"AMD","8086":"Intel"})[primary?.vendor]||null;
  const image=digest(f["VBIOS · SHA-256"])?f["VBIOS · SHA-256"]:null;
  const warnings=[];
  if(pciConflict||v.vbiosPciMatch===0)warnings.push("Различаются PCI ID");
  if(boardConflict||v.vbiosSubsystemMatch===0)warnings.push("Различаются идентификаторы платы SUBSYS");
  if(versionConflict||v.vbiosVersionMatch===0)warnings.push("Источники сообщают разные версии VBIOS");
  if(v.vbiosStructureOk===0)warnings.push("Структура образа или его совместимость не подтверждена");
  if(v.vbiosChecksumOk===0)warnings.push("Контрольная сумма раздела x86 не совпала");
  const usable=!!(image&&primary?.sub&&validFirmware(r)&&v.vbiosStructureOk===1&&v.vbiosChecksumOk!==0&&
    f["VBIOS · источник образа"]==="ACPI VFCT"&&!pciConflict&&!boardConflict);
  // Only the signed pilot summary can carry this server-created property.
  const ref=r.signed===true&&usable&&r.firmwareReference;
  const trusted=ref&&digest(ref.catalog)&&digest(ref.issuer)&&ref.digest===image&&ref.board===primary.full;
  const matched=trusted&&ref.status==="match";
  if(trusted&&ref.status==="different")warnings.push("Образ отличается от известных серверу образцов этой платы");
  else if(!matched&&v.vbiosReferenceMatch===0)warnings.push("Тестер сообщил о расхождении с локальным каталогом");
  if(matched&&ref.version&&revision(f.VBIOS)&&revision(ref.version)!==revision(f.VBIOS))warnings.push("Версия из драйвера отличается от версии эталона");
  return {manufacturer,primary,image,usable,warnings,version:revision(f.VBIOS),matched:!!matched,
    versionsAgree:versionKnown?Number(!versionConflict):null,
    pciAgree:dx&&win?Number(dx.pci===win.pci):null,
    subsystemAgree:dx?.sub&&win?.sub&&dx.pci===win.pci?Number(dx.sub===win.sub):null,
    status:matched?"Образ совпал с эталоном ByteBridge":"Подлинность не подтверждена",
    reference:matched?"Совпали плата, размер и SHA-256":
      trusted&&ref.status==="different"?"Образ отличается от эталонов":
      !image?"Нет доступного образа":!usable?"Недостаточно данных об образе":"Нет проверенного сервером эталона",
    model:matched?ref.model:null,referenceVersion:matched?ref.version:null,
    details:"Сервер сверяет сообщённые данные. Содержимое микросхемы напрямую не считано. Версию могло изменить официальное обновление. По VBIOS нельзя установить историю майнинга."};
}
