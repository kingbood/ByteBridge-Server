import test from "node:test";
import assert from "node:assert/strict";
import {createHmac,randomBytes} from "node:crypto";
import {notebookSnapshot,launchDigest,compareNotebook} from "../app/notebook-order.js";
import {exportKey} from "../app/notebook-identity.js";
import {cities,cityKey,searchCities} from "../app/city-search.js";

test("order binds the original laptop and rejects a different unit or launch",async()=>{
 const lot=crypto.randomUUID(),secret=randomBytes(32).toString("hex"),now=Date.now();
 const info={maker:"Lenovo",model:"T480",family:"ThinkPad T480",fingerprint:randomBytes(32).toString("hex")};
 const sale=notebookSnapshot({name:"Lenovo ThinkPad T480",laptopReport:{info}},lot);
 const pending={digest:await launchDigest(secret),started:now-5000};
 const key=Buffer.from(await exportKey(lot,secret),"hex");
 function packet(device,finished=now){
  const payload=Buffer.from(JSON.stringify({ticket:lot.replaceAll("-",""),schema:"bb-nb-match-1",info:device,finished}));
  return {secret,report:{schema:"bb-nb-export-1",payload:payload.toString("base64"),mac:createHmac("sha256",key).update(payload).digest("hex")}};
 }
 const match=packet(info);
 assert.equal((await compareNotebook(sale,pending,match,now)).comparison,"MATCH");
 for(const changes of [{model:"T490"},{maker:"Asus"},{fingerprint:null},{fingerprint:randomBytes(32).toString("hex")}]){
  assert.equal((await compareNotebook(sale,pending,packet({...info,...changes}),now)).comparison,"UNCONFIRMED");
 }
 info.fingerprint=randomBytes(32).toString("hex");
 assert.notEqual(sale.info.fingerprint,info.fingerprint);
 await assert.rejects(compareNotebook(sale,pending,packet(info,now-300000),now));
 await assert.rejects(compareNotebook(sale,pending,{...match,secret:randomBytes(32).toString("hex")},now));
 await assert.rejects(compareNotebook(sale,pending,{...match,report:{...match.report,mac:"0".repeat(64)}},now));
});
test("shared city index preserves regions and listing limits",()=>{
 assert.ok(cities.length>=1262);
 assert.equal(new Set(cities.map(c=>cityKey(c.value))).size,cities.length);
 assert.ok(cities.every(c=>c.value.length<=60));
 for(const name of ["Симферополь","Ялта","Луганск","Мариуполь","Мелитополь","Херсон","Бугры"])
  assert.equal(searchCities(name)[0].city,name);
 assert.equal(searchCities("Донецк").filter(c=>c.city==="Донецк").length,2);
});
