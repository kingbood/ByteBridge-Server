import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { createServer } from "node:net";
import { verifyPassport } from "./verify-passport.mjs";

// Local-only integration suite with a disposable signing key and new D1 database.
const dir = mkdtempSync(join(tmpdir(),"bytebridge-worker-"));
const keys = await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
const envFile = join(dir,".env");
const vars = ["BB_ADMIN_ID='moderator'"];
for (const [part,name] of [["privateKey","BB_SIGNING_JWK"],["publicKey","BB_VERIFY_JWK"]]) {
  vars.push(name + "='" + JSON.stringify(await crypto.subtle.exportKey("jwk",keys[part])) + "'");
}
writeFileSync(envFile,vars.join("\n"),{mode:0o600});
const options = { env:{...process.env,XDG_CONFIG_HOME:dir},stdio:"ignore" };
const wrangler = ["--import","./scripts/sites-env.mjs","./node_modules/wrangler/bin/wrangler.js"];
const args = ["--local","--config","dist/server/wrangler.json","--persist-to",dir];
for (const file of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort()) {
  execFileSync(process.execPath,[...wrangler,"d1","execute","DB",...args,"--file","drizzle/"+file],options);
}
const socket = createServer();
await new Promise(resolve=>socket.listen(0,"127.0.0.1",resolve));
const port = socket.address().port;
await new Promise(resolve=>socket.close(resolve));
const base = "http://127.0.0.1:" + port + "/api";
const worker = spawn(process.execPath,[...wrangler,"dev",...args,"--ip","127.0.0.1","--port",String(port),"--inspector-port","0","--env-file",envFile],options);
try {
  for (let i=0;i<80;i++) {
    if (worker.exitCode !== null) throw Error("Worker stopped before the test");
    if (await fetch(base).then(r=>r.status===401).catch(()=>false)) break;
    await sleep(250);
  }
  await check();
} finally {
  worker.kill("SIGTERM");
}
async function check() {
const send = async (id,type,fields={})=>{
 const r=await fetch(base,{method:type?"POST":"GET",headers:{"Content-Type":"application/json","oai-authenticated-user-id":id,"oai-authenticated-user-email":"dev@example.invalid"},body:type?JSON.stringify({type,...fields}):undefined});
 const j=await r.json();assert(r.ok,j.error);return j;
};
const lot=(await send("seller","create",{name:"GPU",city:"Москва",price:12500,cat:"gpu"})).next;
const test=async(actor,id,purpose,uuidHash)=>{
 const token=(await send(actor,"session",{id,purpose})).session.token;
 const fields={version:"0.1.0", vendor:"10DE",device:"2786",subsystem:"DEADBEEF",model:"NVIDIA GeForce RTX 4070",
  vramMiB:12288,uuidHash,bios:"A1.27",requested:15,elapsedMs:0,samples:0,peakC:null,
  memoryMHz:null,fanRpm:null,coreMHz:null,powerW:null,passes:0,errors:null,stable:null,benchmark:null,
  finished: Math.floor(Date.now()/1000),challenge:createHash("sha256").update(token).digest("hex")};
 const upload=()=>fetch(base+"/hardware",{method:"POST",headers:{authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(fields)});
 const responses=await Promise.all([upload(),upload()]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
 const result=await responses.find(r=>r.status===201).json();
 assert.equal(result.result,"INCOMPLETE");
 return result;
};
const report=await test("seller",lot,"sale","c".repeat(64));
await send("seller","confirmModel",{id:lot,token:report.id});
const p=(await send("seller","publish",{id:lot})).lots.find(p=>p.id===lot);
assert.equal(p.name,"NVIDIA GeForce RTX 4070");
assert.equal(p.grade,null);
const packet=await (await fetch(base+"/hardware?id="+report.id)).json();
assert.equal(packet.report.id,report.id);
const jwk=await crypto.subtle.exportKey("jwk",keys.publicKey);
assert.equal((await verifyPassport(packet,jwk,report.id)).id,report.id);
await assert.rejects(verifyPassport(packet,jwk,"other"));
await assert.rejects(verifyPassport({...packet,payload:packet.payload+" "},jwk,report.id));
await assert.rejects(verifyPassport({...packet,report:{...packet.report,grade:"A"}},jwk,report.id));
const packetFile=join(dir,"report.json"), keyFile=join(dir,"public.jwk");
writeFileSync(packetFile,JSON.stringify(packet));
writeFileSync(keyFile,JSON.stringify(jwk));
assert.match(execFileSync(process.execPath,["tools/verify-passport.mjs",packetFile,keyFile,report.id],{encoding:"utf8"}),/Подпись отчёта подтверждена/);
const order=(await send("buyer","buy",{id:lot})).next;
await send("buyer","receive",{id:order});
const verification=await test("buyer",order,"recheck","d".repeat(64));
assert.equal(verification.comparison,"MISMATCH");
const state=await send("buyer");
assert.equal(state.orders.find(o=>o.id===order).state,"dispute");
const resolved=await send("moderator","resolve",{id:order,kind:"confirmed_swap",note:"Проверка стенда"});
assert.equal(resolved.orders.find(o=>o.id===order).decision,"confirmed_swap");
assert.equal(resolved.lots.find(p=>p.id===lot).state,"withheld");
assert.equal((await fetch(base+"/hardware?id="+report.id)).status,404);
assert.equal((await fetch(base)).status,401);
console.log("Worker D1 verified simultaneous uploads, public passport, dispute and auth",report.id);
}
