import {bbApplyModel} from "./model-review.js";
class NotebookNameMismatch extends Error {}
const enc=s=>new TextEncoder().encode(s);
const hex=a=>Array.from(new Uint8Array(a),v=>v.toString(16).padStart(2,"0")).join("");
const bytes=s=>Uint8Array.from(s.match(/../g),c=>parseInt(c,16));
const slot=id=>"bb.nb.recovery."+id;
const week=604800000;
const hmac=(s,purpose)=>crypto.subtle.importKey("raw",bytes(s),{name:"HMAC",hash:"SHA-256"},false,[purpose]);
export async function exportKey(id,secret){
 const key=await hmac(secret,"sign");
 return hex(await crypto.subtle.sign("HMAC",key,enc("bb-nb-export/"+id.replaceAll("-",""))));
}
export async function rememberLaunch(id,secret){
 const key=await exportKey(id,secret);
 const entries=keys(id).filter(e=>e.key!==key).slice(0,7);
 localStorage.setItem(slot(id),JSON.stringify([{key,expires:Date.now()+week+86400000},...entries]));
}
function keys(id){
 try{return JSON.parse(localStorage.getItem(slot(id))||"[]").filter(e=>e.expires>Date.now()&&/^[a-f0-9]{64}$/.test(e.key)).slice(0,8)}
 catch{return []}
}
export async function readPacket(packet,id,secret){
 if(packet?.schema!=="bb-nb-export-1")throw Error("Для привязки запустите тестер 1.5.3 или новее из этого объявления.");
 const {payload,mac}=packet;
 if(typeof payload!=="string"||payload.length>135000||!/^[a-f0-9]{64}$/.test(mac))throw Error("Повреждён файл отчёта.");
 const data=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
 const list=secret?[{key:await exportKey(id,secret)}]:keys(id);
 for(const {key} of list){
  if(!await crypto.subtle.verify("HMAC",await hmac(key,"verify"),bytes(mac),data))continue;
  const r=JSON.parse(new TextDecoder().decode(data));
  if(r.ticket!==id.replaceAll("-",""))break;
  return r;
 }
 throw Error("Файл изменён или создан для другого запуска. Используйте исходный JSON из этого черновика и тот же браузер.");
}
const clean=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[^a-z0-9а-яё]/g,"");
const aliases={hewlettpackard:"hp",hpinc:"hp",dellinc:"dell",asustekcomputerinc:"asus",asustekcomputer:"asus",microstarinternationalcoltd:"msi",lenovogrouplimited:"lenovo",acerincorporated:"acer",samsungelectronicscoltd:"samsung",appleinc:"apple",gigabytetechnologycoltd:"gigabyte"};
const vendor=v=>aliases[clean(v)]||clean(v);
const strip=(name,brand)=>name.startsWith(brand)?name.slice(brand.length):name;
export function checkIdentity(name,info,previous){
 const maker=vendor(info?.maker);
 const bad=/^(systemproductname|systemmanufacturer|defaultstring|tobefilledbyoem|unknown|notapplicable|none|oem|notebook|laptop|invalid|0+)$/;
 if(!maker||bad.test(maker)||!/^[a-f0-9]{64}$/.test(info?.fingerprint)||new Set(info.fingerprint).size<5)
  throw Error("Недостаточно данных для сверки экземпляра.");
 const models=[info.model,info.family].map(clean).map(m=>strip(strip(m,clean(info.maker)),maker)).filter(m=>m.length>=3&&!bad.test(m)&&m!==maker);
 if(!models.length)throw Error("Не удалось подтвердить модель ноутбука.");
 const typed=clean(name);
 const prefix=[clean(info.maker),maker,...Object.keys(aliases).filter(a=>aliases[a]===maker)].filter(Boolean).sort((a,b)=>b.length-a.length).find(a=>typed.startsWith(a));
 if(!prefix||!models.includes(typed.slice(prefix.length)))
  throw new NotebookNameMismatch("Название не совпало. Тестер определил «"+maker.toUpperCase()+" "+(info.family||info.model)+"». Сверьте маркировку и исправьте название в черновике.");
 if(previous&&(vendor(previous.maker)!==maker||clean(previous.model)!==clean(info.model)||clean(previous.family)!==clean(info.family)||previous.fingerprint!==info.fingerprint))
  throw Error("Экземпляр не совпал с привязанным ноутбуком. Исходный паспорт сохранён.");
 return true;
}
export async function bindNotebook(listing,packet,id,now,quick,normalize,allowReview=false,session){
 const r=await readPacket(packet,id,session?.secret);
 if(session&&(!Number.isSafeInteger(r.finished)||r.finished<session.issued-60000||(!quick&&r.started<session.issued-60000)))
  throw Error("Отчёт был создан до запуска проверки. Повторите проверку из объявления.");
 const previous=listing.notebookPin||listing.laptopReport?.info;
 if(quick&&(r.schema!=="bb-nb-match-1"||!Number.isSafeInteger(r.finished)||Math.abs(now-r.finished)>300000))throw Error("Повторите сверку из этого черновика.");
 const report=quick?null:normalize(r,id,now);
 const info=quick?r.info:report.info;
 try{checkIdentity(listing.name,info,previous?.fingerprint?previous:null)}
 catch(error){
  // Correct only the first unbound draft. Never turn a device mismatch into a name review.
  if(!(error instanceof NotebookNameMismatch)||!allowReview||quick||previous)throw error;
  const brand=vendor(info.maker).toUpperCase();
  const detected=[info.family,info.model].filter(Boolean).flatMap(model=>[model,brand+" "+model])
   .find(name=>{
    if(name.length>180||/[\x00-\x1f]/.test(name))return false;
    try{return checkIdentity(name,info)}catch{return false}
   });
  if(!detected)throw error;
  bbApplyModel(listing,detected,crypto.randomUUID());
 }
 const {maker,model,family,fingerprint}=info;
 listing.notebookPin={maker,model,family,fingerprint};
 if(!quick)listing.laptopReport=report;
}

// A portable reference is an untrusted comparison target, never a listing or a launch key.
export function referenceFor(p){
 const {maker,model,family,fingerprint}=p.notebookPin;
 const data=JSON.stringify([p.id,p.name,maker,model,family,fingerprint]);
 return btoa(String.fromCharCode(...enc(data))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
}
export function parseReference(code){
 if(!/^[A-Za-z0-9_-]{1,3500}$/.test(code))return null;
 try{
  const data=Uint8Array.from(atob(code.replaceAll("-","+").replaceAll("_","/")),x=>x.charCodeAt(0));
  const values=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(data));
  if(!Array.isArray(values)||values.length!==6||!values.every(v=>typeof v==="string"&&v.length<=180&&!/[\x00-\x1f]/.test(v)))return null;
  const [id,name,maker,model,family,fingerprint]=values;
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id))return null;
  const notebookPin={maker,model,family,fingerprint};
  checkIdentity(name,notebookPin);
  return {id,name,notebookPin,portable:true};
 }catch{return null}
}
// The transport key cannot sign reports. Validate the original packet separately.
export async function resumeTransports(id){
 const ticket=id.replaceAll("-","");
 if(!/^[a-f0-9]{32}$/.test(ticket))return [];
 return Promise.all(keys(id).map(async({key})=>
  hex(await crypto.subtle.digest("SHA-256",enc("bb-nb-resume-v1/"+ticket+"/"+key)))));
}
