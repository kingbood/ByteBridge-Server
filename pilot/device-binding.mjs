import {createHash} from "node:crypto";

// Base64 each UTF-8 field separately. Empty slots are significant. Unlike
// JSON this has identical bytes for JS and .NET Unicode and escaping rules.
const fields=["Источник отпечатка","PCI ID","VBIOS","VBIOS · SHA-256","Ёмкость, байт","Прошивка",
  "ОЗУ, МиБ","Модулей","Ядра","Потоки","Ревизия","BIOS"];
const hash=s=>createHash("sha256").update(s).digest("hex");
export function sessionBinding(challenge,r){
  const parts=[r.plan.kind,r.plan.level??0,r.plan.seconds,r.model,r.vendor,r.unitHash,...fields.map(k=>r.facts?.[k])];
  const stamp=hash(parts.map(s=>Buffer.from(String(s??""),"utf8").toString("base64")).join("."));
  return hash("ByteBridge/device/v1/"+challenge+"/"+stamp);
}
