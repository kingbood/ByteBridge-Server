import {checkIdentity,readPacket} from "./notebook-identity.js";
import {normalizeLaptop} from "./laptop.js";

// The fingerprint is scoped to the original listing, the one-time key to the order.
export function notebookSnapshot(listing,lot){
 const info=listing.laptopReport?.info;
 checkIdentity(listing.name,info,listing.notebookPin);
 const {maker,model,family,fingerprint}=info;
 return {kind:"laptop",lot,name:listing.name,info:{maker,model,family,fingerprint}};
}
export async function launchDigest(secret){
 if(!/^[a-f0-9]{64}$/.test(secret))throw Error("Повторите запуск из заказа.");
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(secret));
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
}
export async function compareNotebook(sale,pending,{secret,report},now){
 if(!pending?.digest||pending.digest!==await launchDigest(secret)||now-pending.started>21600000)
  throw Error("Сеанс устарел. Откройте тестер из заказа ещё раз.");
 const r=await readPacket(report,sale.lot,secret);
 if(!Number.isSafeInteger(r.finished)||r.finished<pending.started-1000||Math.abs(now-r.finished)>300000)
  throw Error("Устаревший ответ. Запустите сверку заново.");
 const info=r.schema==="bb-nb-match-1"?r.info:normalizeLaptop(r,sale.lot,now).info;
 let comparison="MATCH";
 try{checkIdentity(sale.name,info,sale.info)}
 catch{comparison="UNCONFIRMED"}
 return {id:crypto.randomUUID(),comparison,finished:r.finished};
}
