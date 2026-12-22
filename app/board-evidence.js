import {boardFamilies,boardPortKey,validBoardEvidence,boardAdvisoriesOnly} from "./tester-profile.js";

const names={
  UsbA:"USB-A",UsbC:"USB-C",Hdmi:"HDMI",Dp:"DisplayPort",Vga:"VGA",Dvi:"DVI",Lan:"Ethernet",
  Audio:"Аудиовыход",Mic:"Микрофон",Card:"Кардридер",Ps2:"PS/2",Wifi:"Wi-Fi",Bt:"Bluetooth",
  Sata:"SATA",M2:"M.2",Pcie:"PCIe",Dimm:"Слот ОЗУ",Fan:"Вентилятор",Front:"Передняя панель",Power:"Питание"
};
const status=["Нет отметки","Отсутствует","Нечем проверить","Windows видит подключение",
  "Работу проверили вручную","Не работает по повторной ручной проверке","Результат неясен"];
export const boardLabels={
  mbFormat:"Тип компьютера",mbDetectedFormat:"Тип по данным системы",mbFirmware:"Режим загрузки",mbSecureBoot:"Безопасная загрузка",mbTpmVersion:"Версия TPM",
  mbPnpBlocking:"PnP · блокирующих замечаний, пик",mbPnpAdvisories:"PnP · замечаний вне наблюдаемых групп, пик",
  mbPnpCode24:"PnP · код 24 вне групп, пик",mbPnpCode28:"PnP · код 28 вне групп, пик",
  mbSmbiosMajor:"Версия SMBIOS · основная",mbSmbiosMinor:"Версия SMBIOS · дополнительная",
  mbSlotRecords:"SMBIOS · записей о слотах",mbSlotsAvailable:"SMBIOS · свободных слотов",mbSlotsInUse:"SMBIOS · занятых слотов",
  mbConnectorRecords:"SMBIOS · записей о разъёмах",mbExternalConnectors:"SMBIOS · записей о внешних разъёмах",
  mbMemorySlots:"SMBIOS · позиции памяти",mbOnboardDevices:"SMBIOS · встроенные устройства",
  mbOnboardEnabled:"SMBIOS · включено встроенных устройств",mbPciDevices:"Устройства PCI в Windows",
  mbUsbControllers:"Контроллеры USB в Windows",
  mbPortCount:"Позиций в списке",mbPortAbsent:"Указано отсутствие",mbPortUnavailable:"Нечем проверить",
  mbPortDetected:"Только обнаружены в Windows",mbPortPassed:"Работу проверили вручную",
  mbPortFailed:"Неисправности по ручной проверке",mbPortUncertain:"Результат неясен"
};
export function boardValue(key,n){
  if(!Number.isSafeInteger(n))return "Нет данных";
  switch(key){
    case "mbDetectedFormat":
    case "mbFormat":return ["Не определён","ПК","Ноутбук"][n]??"Нет данных";
    case "mbFirmware":return [null,"BIOS","UEFI"][n]??"Нет данных";
    case "mbSecureBoot":return ["Отключена","Включена"][n]??"Нет данных";
    case "mbTpmVersion":return ({12:"1.2",20:"2.0"})[n]??"Нет данных";
    default:return n.toLocaleString("ru-RU");
  }
}

// Indices refer to the user's list. There is no physical mapping between a
// Windows controller and a particular external socket on the device.
export function boardPorts(r){
  const v=r?.values;
  if(r?.kind!=="mb"||v?.mbPortVersion!==1||!validBoardEvidence(r))return null;
  const rows=[];
  for(const [key,code] of Object.entries(v)){
    const match=boardPortKey.exec(key);
    if(!match)continue;
    const [,family,n]=match;
    rows.push({key,code,label:names[family]+" № "+n,text:status[code],order:boardFamilies.indexOf(family)*32+Number(n)});
  }
  rows.sort((a,b)=>a.order-b.order);
  const failed=rows.filter(p=>p.code===5);
  return {rows,failed,passed:v.mbPortPassed,detected:v.mbPortDetected,unavailable:v.mbPortUnavailable,
    absent:v.mbPortAbsent,uncertain:v.mbPortUncertain};
}

export const boardScope="Список составил участник проверки. Номер указывает позицию в его списке. Windows может заметить подключение, но работу разъёма проверяет человек. Отметка о неисправности означает, что он повторил проверку с исправным устройством или кабелем. Сервер не наблюдает этот осмотр.";
export const inventoryScope="SMBIOS описывает конфигурацию, которую сообщает прошивка. Число записей и контроллеров не показывает, сколько физических разъёмов на плате и какие из них работают.";
export function boardOverview(r){
  const ports=boardPorts(r);
  return !ports?.rows.length?"Нет отметок":ports.failed.length?"Не работают · "+ports.failed.length:
    ports.passed?"Работают · "+ports.passed:"Работа не проверена";
}
export function boardInventory(r){
  if(r?.kind!=="mb")return [];
  const v=r.values||{},rows=[];
  const add=key=>{if(Number.isFinite(v[key]))rows.push([boardLabels[key],boardValue(key,v[key])])};
  for(const key of ["mbFormat","mbDetectedFormat","mbFirmware","mbSecureBoot","mbTpmVersion"])add(key);
  if(Number.isInteger(v.mbSmbiosMajor)&&Number.isInteger(v.mbSmbiosMinor))
    rows.push(["Версия SMBIOS",v.mbSmbiosMajor+"."+v.mbSmbiosMinor]);
  else {add("mbSmbiosMajor");add("mbSmbiosMinor")}
  for(const key of ["mbSlotRecords","mbSlotsAvailable","mbSlotsInUse","mbConnectorRecords","mbExternalConnectors",
    "mbMemorySlots","mbOnboardDevices","mbOnboardEnabled","mbPciDevices","mbUsbControllers"])add(key);
  return rows;
}

export function boardNotice(r){
  if(!boardAdvisoriesOnly(r))return "";
  const v=r.values;
  const codes=[v.mbPnpCode24>0&&"код 24 · до "+v.mbPnpCode24,v.mbPnpCode28>0&&"код 28 · до "+v.mbPnpCode28].filter(Boolean).join(", ");
  return "Замечания Windows по периферии или драйверам — до "+v.mbPnpAdvisories+" за один опрос ("+codes+"). По данным тестера, они вне наблюдаемых групп платы и не снижают её балл.";
}
