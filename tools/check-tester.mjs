// Execute with node tools/check-tester.mjs. Only in-memory drafts and test keys.
import {packGpuTimeline,gpuTimeline} from "../app/gpu-timeline.js";
import {gzipSync} from "node:zlib";
import {measurementRows,bbValueLabels,peakTemperature} from "../app/tester-metrics.js";
import {bbGuide} from "../app/buyer-guide.js";
import {gpuStream} from "../pilot/ledger.mjs";
import {validGlRows,bbPlanTime,fpsMinutes,packRenderMinutes,renderMinutes,bbLoadSummary,bbLoadRows,validCycle} from "../app/tester-profile.js";
import {assessCondition} from "../app/condition.js";
import {evidence,stageReadings} from "../app/tester-evidence.js";
import {exampleCard} from "../app/passport-example.js";
import assert from "node:assert/strict";
import { testerPages } from "../app/tester-pages.js";

import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { handleRequest } from "../app/api/service.js";
import { rememberLaunch, exportKey } from "../app/notebook-identity.js";
async function checkPilotNotebook(report){
 const {open}=await import("../pilot/store.mjs");
 const {mkdtempSync,rmSync}=await import("node:fs");
 const {join}=await import("node:path"),{tmpdir}=await import("node:os");
 const dir=mkdtempSync(join(tmpdir(),"bb-nb-pilot-"));
 const {db,authority,DB}=open(dir);
 const req=async(actor,type,id,data={},status=200)=>{
   const response=await handleRequest(new Request("https://localhost/api",type?{method:"POST",
     headers:{"content-type":"application/json"},body:JSON.stringify({id,type,...data})}:{}),
     {BB_PILOT:authority,DB},{userId:actor});
   const result=await response.json();
   assert.equal(response.status,status,type+" "+(result.error||""));
   return result;
 };
 try{
   const created=await req("seller","create",null,{cat:"laptop",name:"Lenovo",beginLaptop:true,city:"Москва",price:23456});
   const lot=created.next,ticket=lot.replaceAll("-","");
   const info={...report.info,fingerprint:"0123456789abcdef".repeat(4)};
   const full=structuredClone({...report,ticket,info});
 const gpu=full.stages.find(s=>s.kind==="gpu");
 const t=gpu.seconds/2;
 Object.assign(gpu.values,{gpuProof:1,gpuShared:1,vramCheckedMiB:128,vramBufferMiB:128,vramSegments:8,
   vramHostWords:49152,dxLoad:50,dxObservedSec:t-1,dxTargetSec:t-1,dxLongestHighSec:0,dxHighSec:0,
   dxProfileSec:t-1,dxProfileLongestSec:t-1,sceneFrames:1200,sceneAvg:1200/t,
   gfxVersion:1,gfxSec:30,gfxPairs:600,gfxFps:40,gfxErrors:0,gfxIterations:96});
 for(const width of [640,1920,2560,3840]){
   Object.assign(gpu.values,{dxWidth:width,dxHeight:width*9/16,dxPixels:gpu.values.dxFrames*width*width*9/16});
   assert(validCycle(gpu));
 }
 gpu.elapsed+=16.75;
 gpu.finished+=16750;
 Object.assign(gpu.values,{dxWarmupSec:16.75,dxWarmupDraws:60,dxWarmupReady:1,dxFlowVersion:1,dxCalLoad:49.51});
   async function packet(raw,secret){
     const payload=Buffer.from(JSON.stringify(raw)),key=Buffer.from(await exportKey(lot,secret),"hex");
     return {schema:"bb-nb-export-1",payload:payload.toString("base64"),mac:createHmac("sha256",key).update(payload).digest("hex")};
   }
   const basic={...full,started:report.started-10000,finished:report.started-2000,schema:"bb-laptop-basic-1",stages:[],complete:false};
   // The fixture uses simulated hours. Move only the disposable server session's issuance time.
   db.prepare("UPDATE notebook_tokens SET issued=?").run(basic.started-100);
   const basicUpload={report:await packet(basic,created.session.secret)};
   await req("other","attachLaptop",lot,basicUpload,400);
   const draft=(await req("seller","attachLaptop",lot,basicUpload)).lots[0];
   assert.equal(draft.grade,null);
   await req("seller","confirmModel",lot,{token:draft.modelReview.token});
   await req("seller","publish",lot);
   await req("seller","attachLaptop",lot,basicUpload,400);
   const next=(await req("seller","beginLaptop",lot)).session.secret;
   await req("seller","attachLaptop",lot,{report:await packet(full,next)},400);
   db.prepare("UPDATE notebook_tokens SET issued=?").run(full.started-100);
   const wrong={...info,fingerprint:"fedcba9876543210".repeat(4)};
   await req("seller","attachLaptop",lot,{report:await packet({...full,info:wrong},next)},400);
   await req("seller","attachLaptop",lot,{report:await packet({...report,ticket,info},next)},400);
   await req("seller","attachLaptop",lot,{report:await packet(full,next)});
   const sale=(await req("buyer")).lots[0];
   assert(sale.notebookBound&&sale.laptopReport.complete&&!sale.invalidSignature);
   assert.equal(sale.laptopReport.stages.at(-1).values.dxWarmupSec,16.75);
   assert.equal(sale.laptopReport.stages.at(-1).values.dxFlowVersion,1);
   assert.equal(sale.laptopReport.stages.at(-1).values.dxCalLoad,49.51);
   assert.equal(sale.laptopReport.stages.at(-1).values.dxWidth,3840);
   assert(!JSON.stringify(sale).includes(info.fingerprint));
   const original=JSON.parse(db.prepare("SELECT data FROM lots WHERE id=?").get(lot).data);
   assert(!authority.validNotebook("seller",lot,{...original,name:"Other"}));
   const order=(await req("buyer","buy",lot)).next;
   await req("buyer","receive",order);
   for(const candidate of [wrong,info]){
     const secret=(await req("buyer","beginNotebookOrder",order)).session.secret;
     const proof=await packet({schema:"bb-nb-match-1",ticket,info:candidate,finished:Date.now()},secret);
     const answer=await req("buyer","finishNotebookOrder",order,{secret,report:proof});
     const result=answer.orders[0].notebookCheck;
     assert.equal(result.signed,true);
     assert(!Object.hasOwn(result,"orderSeal"));
     assert.equal(result.comparison,candidate===info?"MATCH":"UNCONFIRMED");
     await req("buyer","finishNotebookOrder",order,{secret,report:proof},400);
     await req("buyer","check",order,{confirm:true,reportId:result.id},candidate===info?200:400);
   }
   assert.equal((await req("buyer")).orders[0].state,"done");
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
}
async function checkBasic(report,notebookData,notebookGuide,normalize){
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("drizzle/0000_wandering_black_panther.sql", "utf8"));
db.exec(readFileSync("drizzle/0001_web_and_gpu.sql", "utf8"));
db.exec(readFileSync("drizzle/0002_moderation.sql", "utf8"));
db.exec(readFileSync("drizzle/0003_buyer_passports.sql", "utf8"));
db.exec(readFileSync("drizzle/0004_subscriptions.sql", "utf8"));
const env = {BB_PAGES:true,
  BB_ADMIN_ID: "a",
  DB: {
    prepare: (q) => ({
      bind: (...args) => {
        const s = db.prepare(q);
        return {
          first: () => s.get(...args),
          all: () => ({ results: s.all(...args) }),
          run: () => ({ meta: s.run(...args) }),
        };
      },
    }),
    batch: (ops) => ops.map((s) => s.run()),
  },
};
async function req(actor, type, id, params = {}, status = 200) {
  const r = await handleRequest(
    new Request(
      "https://localhost/api",
      type
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type, id, ...params }),
          }
        : {},
    ),
    env,
    actor ? { userId: actor } : null,
  );
  assert.equal(r.status, status, type);
  return r.json();
}

 const id=(await req("seller","create",null,{cat:"laptop",name:"asus",price:25000,city:"Москва"})).next;
 const secret="49".repeat(32);
 await rememberLaunch(id,secret);
 const key=Buffer.from(await exportKey(id,secret),"hex");
 const info={...report.info,maker:"ASUSTeK COMPUTER INC.",model:"X550CC",family:"",fingerprint:"0123456789abcdef".repeat(4)};
 const full={...report,info,ticket:id.replaceAll("-","")};
 const basic={...full,schema:"bb-laptop-basic-1",complete:false,stages:[],finished:full.finished-1000,
  info:{...info,online:false},inventory:{"Процессор":"Core i5"},manual:{...full.manual,charger:"unknown"}};
 const send=(data,user="seller",status=200)=>{
  const raw=Buffer.from(JSON.stringify(data));
  return req(user,"attachLaptop",id,{report:{schema:"bb-nb-export-1",payload:raw.toString("base64"),mac:createHmac("sha256",key).update(raw).digest("hex")}},status);
 };
 const lot=res=>res.lots.find(l=>l.id===id);
 for(const patch of [{ticket:"bad"},{finished:Date.now()-604800000},{complete:true},{score:97},{stages:full.stages}])
  assert.throws(()=>normalize({...basic,...patch},id));
 await send(basic,"other",400);
 await send({...basic,info:{...info,fingerprint:"0".repeat(64)}},"seller",400);
 const pending=lot(await send(basic));
 assert.equal(pending.state,"ready");
 assert.equal(pending.modelReview.declared,"asus");
 assert.equal(pending.modelReview.detected,"ASUS X550CC");
 assert.equal(pending.laptopReport.finished,basic.finished);
 const token=pending.modelReview.token;
 await req("seller","publish",id,{},400);
 await req("other","confirmModel",id,{token},403);
 await req("seller","confirmModel",id,{token:"stale"},409);
 const confirmed=lot(await req("seller","confirmModel",id,{token}));
 assert.equal(confirmed.name,"ASUS X550CC");
 assert.equal(confirmed.modelReview,undefined);
 assert.deepEqual(confirmed.laptopReport,pending.laptopReport);
 const live=lot(await req("seller","publish",id));
 assert.equal(live.state,"published");
 assert.equal(live.grade,null);
 const book=notebookData(live);
 assert.equal(book.rating.score,null);
 assert.equal(book.header.level,null);
 assert.equal(book.panels.manual.find(([k])=>k==="Зарядка")[1],"Не проверено");
 assert.equal(notebookGuide(live).title,"Стоит уточнить детали");
 assert.ok(!book.rows.some(([k])=>k==="Ошибки тестов"));
 await send({...full,info:{...info,fingerprint:"fedcba9876543210".repeat(4)}},"seller",400);
 await send({...full,complete:false},"seller",400);
 await send({...full,finished:basic.finished},"seller",400);
 assert.deepEqual(lot(await req("seller")),live);
 const updated=lot(await send(full));
 assert.equal(updated.state,"published");assert.equal(updated.id,id);
 assert.equal(updated.laptopReport.complete,true);
 assert.equal(updated.price,live.price);
 await send({...basic,finished:full.finished+1},"seller",400);
 db.close();
}
const values=new Map();
globalThis.localStorage={
  getItem:name=>values.get(name)??null,
  setItem:(name,value)=>values.set(name,value),
  removeItem:name=>values.delete(name)
};
globalThis.window={isSecureContext:true,dispatchEvent(){}};
globalThis.location=new URL("https://example.invalid/ByteBridge/#sell");
let download;
globalThis.document={body:{appendChild(){}},createElement:()=>({click(){download=this},remove(){}})};
const rows=new Map();
let writes=0;
const page=testerPages({
  refresh(){},locked:async fn=>fn(),persist:()=>writes++,
  one:(_, [id])=>rows.get(id)?.state==="draft" ? rows.get(id):undefined,
  run:(_, [data,state,id])=>Object.assign(rows.get(id),{state,data})
});
const issue=cat=>{
  const id=crypto.randomUUID();
  const row={cat,id,created:Date.now(),state:"draft",data:JSON.stringify({name:"Test only",cat,price:15000})};
  rows.set(id,row);
  page.start(row,"download");
  assert.equal(download.href,"https://example.invalid/ByteBridge/ByteBridge-Setup.exe?v=1.6.49");
  assert.match(download.download,/^ByteBridge-pages-[a-z]+-[0-9a-f]{32}-[0-9a-f]{64}\.exe$/);
  const fields=download.download.slice(0,-4).split("-");
  page.start(row,"open");
  assert.equal(download.href,"bytebridge://pages/"+fields.slice(2).join("/"));
  return {id,short:fields[3],key:fields[4],cat};
};
async function fixture(task,state="completed",values={},duration,level,raw=false){
  const {cat,key,short,buyer}=task,seconds=duration??{gpu:1200,cpu:900,ram:900,ssd:60,hdd:120,mb:0}[cat];
  const defaultValues={stopC:cat==="hdd"?48:cat==="ssd"?60:70,activeSec:462,tempSamples:905,
    ...Object.fromEntries(Array.from({length:cat==="gpu"?20:15},(_,i)=>["minute"+(i+1),42])),
    ...({gpu:{integerRuns:3,integerErrors:0,vramErrors:0,computeErrors:0,vramPatterns:12,vramSegments:4,vramHostWords:24576,dxFrames:600,dxPixels:138240000,dxWidth:640,dxHeight:360,dxFps:20,dxActiveSec:30,dxErrors:0,dxMode:1,vramSec:120,stressSec:240,renderSec:600,warmVramSec:120,benchSec:120,vramRounds:24,vramInitialRounds:12,vramWarmRounds:12,vramBufferMiB:64,gpuPreflightErrors:0,checkedGflops:312},
      cpu:{shaErrors:0,cpuFloatErrors:0,cpuIntegerChecks:256,cpuIntegerErrors:0,cpuFloatChecks:256,rampSec:30,stressSec:690,benchSec:180,sha256MiBs:123},ram:{fillSec:400,verifySec:400,ramPatterns:12,ramVerifiedMiB:1024,ramErrors:0,bufferMiB:64},ssd:{smartSamples:2,readErrors:0,readMaxMs:42,slowReads:0,readCoveragePct:.0128,sampleMiB:128,sampleReadMiBs:612},
      hdd:{smartSamples:2,readErrors:0,readMaxMs:42,slowReads:0,readCoveragePct:.0128,sampleMiB:256,sampleReadMiBs:120,pending:0,reallocated:0},mb:{pnpGroupErrors:0}})[cat]};
  const r={v:2,level,buyer,signed:true,identified:true,condition:{grade:"A"},grade:"A",stars:5,score:100,version:"0.8.0",kind:cat,seconds,model:"Test only",state,finished:Date.now(),reason:"Fixture",
    elapsed:seconds+(values.dxWarmupSec??0),passes:16,errors:state==="fault"?1:0,values:{...defaultValues,...values},peaks:{temp:42,...(values.dxMode===3&&values.dxLoad===93?{hotspot:52,memoryC:49}:{})},facts:{SMART:"Good",BIOS:"2.0","Опрошено устройств PnP":"16"},absent:[],missingCount:0};
  if(level&&["ssd","hdd"].includes(cat)){
    r.facts["Ёмкость, байт"]="1073741824";
    r.passes=values.readOps;
    r.elapsed=values.readSec+8;
  }
  if(raw)return {...r,started:new Date(r.finished-seconds*1000),finished:new Date(r.finished),plan:{kind:cat,seconds,level},samples:[r.peaks],results:r.values,missing:[]};
  const aes=await crypto.subtle.importKey("raw",Buffer.from(key,"hex"),"AES-GCM",false,["encrypt"]);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const result=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:Buffer.from((task.history?"bb-history1/":buyer?"bb-order1/":"bb1/")+short+"/"+cat)},aes,gzipSync(Buffer.from(JSON.stringify(r))));
  return "#bb-result/"+short+"."+Buffer.concat([iv,Buffer.from(result)]).toString("base64url");
}
const gpu=issue("gpu"),ram=issue("ram");
const valid=await fixture(gpu);
await assert.rejects(page.accept(valid.replace(gpu.short,ram.short)));
assert.equal(writes,0);
assert.equal(await page.accept(valid),gpu.id);
await assert.rejects(page.accept(valid));
assert.equal(rows.get(gpu.id).state,"ready");
assert.equal(JSON.parse(rows.get(gpu.id).data).price,15000);
assert.equal(JSON.parse(rows.get(gpu.id).data).hardwareCheck.signed,false);
for(const key of ["condition","grade","score","stars"])assert(!Object.hasOwn(JSON.parse(rows.get(gpu.id).data).hardwareCheck,key));
assert.equal(rows.get(ram.id).state,"draft");
assert.equal(await page.accept(await fixture(ram,"incomplete")),ram.id);
assert.equal(rows.get(ram.id).state,"draft");
assert.equal(JSON.parse(rows.get(ram.id).data).hardwareCheck.state,"incomplete");
for(const cat of ["ssd","hdd","mb","cpu","ram"]) {
  const x=issue(cat);
  assert.equal(await page.accept(await fixture(x)),x.id);
  assert.equal(rows.get(x.id).state,"ready");
}
for(const dxMode of [1,2,3])for(const seconds of [1200,1800]){
  for(const w of [640,960,1280,1600,1920,2560,3840]){
    const x=issue("gpu"),h=w*9/16;
    const values={dxMode,dxLoad:[0,50,78,93][dxMode],dxWidth:w,dxHeight:h,dxFrames:600,dxPixels:600*w*h,
      dxObservedSec:seconds*.45,dxHighSec:dxMode===3?seconds*.4:0,dxLongestHighSec:dxMode===3?60:0,
      dxTargetSec:seconds*.4,dxCoolingSec:27.58,
      vramSec:seconds*.1,stressSec:seconds*.2,renderSec:seconds*.5,warmVramSec:seconds*.1,benchSec:seconds*.1,
      tempSamples:seconds,...Object.fromEntries(Array.from({length:seconds/60},(_,i)=>["minute"+(i+1),42]))};
    await page.accept(await fixture(x,"completed",values,seconds));
    const report=JSON.parse(rows.get(x.id).data).hardwareCheck;
    assert.equal(report.seconds,seconds);assert.equal(report.values.dxWidth,w);assert.equal(report.values.dxHeight,h);assert.equal(report.values.dxMode,dxMode);
    assert.equal(bbLoadSummary(report).status,dxMode===3?"Подтверждена":"Не подтверждена");
    assert.equal(bbLoadRows(report)[0][1],(dxMode===3?(seconds===1200?"8":"12"):"0")+":00 из "+(seconds===1200?"10":"15")+":00");
    assert.equal(rows.get(x.id).state,"ready");
  }
}
for(const seconds of [120,600,900,901,2100])await assert.rejects(page.accept(await fixture(issue("gpu"),"completed",{},seconds)));
const bad=issue("gpu");
await page.accept(await fixture(bad,"fault"));
assert.equal(rows.get(bad.id).state,"draft");
const preflight=issue("gpu");
await assert.rejects(page.accept(await fixture(preflight,"completed",{gpuPreflightErrors:1})));
assert.equal(rows.get(preflight.id).state,"draft");
const expired=issue("cpu");
const entry="bytebridge.job.v1."+expired.short;
values.set(entry,JSON.stringify({...JSON.parse(values.get(entry)),issued:Date.now()-30*3600*1000}));
await assert.rejects(page.accept(await fixture(expired)));
assert.equal(writes,8+42);
// New counters are conditional. Earlier clients have no extension fields.
for(const [cat,values,stage,corrupt] of [
  ["cpu",{cpuFp64Checks:1728,cpuFp64Errors:0,workers:1,cpuAvxChecks:256,cpuAvx2Checks:256,cpuAvx512Checks:0,
    cpuFpuChecks:256,cpuVectorErrors:0},"AVX2 · сверено",
    [{cpuFp64Checks:0},{cpuFp64Checks:1800},{cpuFp64Checks:2880},{cpuFp64Errors:1},{ramInversions:0},
     {cpuVectorErrors:1},{cpuFpuChecks:511},{cpuAvxChecks:-256},{cpuAvx2Checks:0.5},{cpuAvx512Checks:512},
     {workers:2},{workers:0},{cpuFpuChecks:undefined}]],
  ["ram",{ramInversions:16,ramRestoredMiB:512},"Повторно сверено",
    [{ramInversions:14},{ramRestoredMiB:511}]],
  ["gpu",{vramRetentionRounds:2,vramHostCoverageKiB:96,gpuComputeUnits:8,gpuMemoryBusyPeakPct:100,
    gpuCorePeakMv:825,gpuPcieMaxGen:3,gpuPcieMaxWidth:16,gpuPciePeakGen:3,gpuPciePeakWidth:8,
    gpuMemoryBusBits:192,gpuVramPeakUsedMiB:2876.15,vramAddressRounds:4,vramWalkingRounds:4},"Проходов с кодом Грея",
    [{vramRetentionRounds:3},{vramHostCoverageKiB:97},{gpuComputeUnits:0},{gpuMemoryBusyPeakPct:101},
      {gpuPcieMaxGen:9},{gpuPcieMaxWidth:-1},{gpuCorePeakMv:3000},{gpuPciePeakGen:9},{gpuPciePeakWidth:33},
      {gpuPciePeakWidth:7},{gpuPciePeakWidth:32},{gpuPciePeakGen:4},{gpuMemoryBusBits:7},{gpuMemoryBusBits:0},{gpuVramPeakUsedMiB:-1},{vramAddressRounds:9},{vramWalkingRounds:-1},{vramWalkingRounds:undefined}]],
  ["ssd",{readOps:128,readIOPS:612,readMeanMs:1.63,readP50Ms:1.1,readP95Ms:2.55,readP99Ms:5.27,
    nvmeWarningMinutes:60,nvmeCriticalMinutes:1},"95 % чтений",
    [{readOps:127},{readIOPS:0},{readMeanMs:43},{readP50Ms:3},{readP99Ms:45},{nvmeCriticalMinutes:-1}]],
  ["hdd",{readOps:256,readIOPS:120,readMeanMs:8.33,readP50Ms:8,readP95Ms:14,readP99Ms:20,sataCrcRaw:6},
    "95 % чтений",[{sataCrcRaw:-1},{readP95Ms:21}]]
]){
  const x=issue(cat);
  assert.equal(await page.accept(await fixture(x,"completed",values)),x.id);
  const r=JSON.parse(rows.get(x.id).data).hardwareCheck;
  assert.equal(rows.get(x.id).state,"ready");
  const labels=measurementRows(r).map(([label])=>label);
  for(const [key,value] of Object.entries(values)){
    assert.equal(r.values[key],value);
    assert(labels.includes(bbValueLabels[key]),key);
  }
  assert(stageReadings(r).some(row=>!row.error&&row.text.includes(stage)),stage);
  if(cat==="cpu"){
    assert.equal(measurementRows(r).find(([label])=>label===bbValueLabels.cpuAvx512Checks)[1],"Пропущено");
    const failed={...r,values:{...r.values,cpuVectorErrors:1}};
    assert(stageReadings(failed).some(row=>row.error&&row.name==="Дополнительные вычисления CPU"));
  }
  for(const patch of corrupt)await assert.rejects(page.accept(await fixture(issue(cat),"completed",{...values,...patch})));
}
assert.equal(writes,8+42+5);
assert(!page.supported("psu"));
console.log("Passed Pages download, deep link, six profiles, wrong draft, expiry, replay, incomplete and faulty results.");

for(const invalid of [{dxMode:4},{dxMode:2},{dxMode:3,dxLoad:92},{dxLoad:101},{renderSec:599},{dxMode:undefined},{wheaEvents:1},{displayResets:1},{vramPatterns:11},{vramHostWords:512},{vramSegments:8},{dxFrames:59},{dxErrors:1},{dxWidth:320},{dxPixels:0},{dxActiveSec:601},{dxHresult:42},{renderSec:0},{slowdownFlags:1},{sensorLosses:1},{vramWarmRounds:0},{vramInitialRounds:7},{vramErrors:1},{integerErrors:1},{tempSamples:30},{stopC:41},{thermalFlags:1}]){
  const task=issue("gpu");
  await assert.rejects(page.accept(await fixture(task,"completed",invalid)));
  assert.equal(rows.get(task.id).state,"draft");
}
const sample=exampleCard(),summary=evidence(sample);
{
  const {bbCardData}=await import("../app/order-profile.js");
  assert.equal(bbLoadSummary(sample).status,"Нет данных");
  assert.deepEqual(bbLoadRows(sample),[]);
  const v={...sample.values,dxMode:3,dxLoad:93,dxObservedSec:540,dxHighSec:480,dxTargetSec:410,dxLongestHighSec:60,dxCoolingSec:5.25};
  const report=(patch={})=>({...sample,peaks:{...sample.peaks,hotspot:73,memoryC:70},values:{...v,...patch}});
  const limitedGpu={dxMode:2,dxLoad:78,dxPulseCount:0,dxHighSec:8,dxLongestHighSec:8,dxTargetSec:400,dx70Sec:480,dx70LongestSec:60};
  const adaptive=patch=>report({...limitedGpu,...patch});
  assert.deepEqual(bbLoadRows(adaptive({dx70Sec:479})).map(row=>row[2]),["adaptive","adaptive","sustained","sustained"]);
  assert.equal(bbLoadSummary(adaptive()).adaptive.status,"Подтверждён");
  const buyer=bbGuide({cat:"gpu"},adaptive(),assessCondition,bbLoadSummary,Date.now());
  assert(buyer.problems.some(x=>x.fact.includes("тест GPU · подтверждён")&&x.level===0));
  assert(!JSON.stringify(buyer).includes("90 % не подтверждена"));
  assert(!bbLoadRows(adaptive()).some(([k])=>k==="Длительная нагрузка"));
  assert(bbLoadSummary(adaptive()).details.includes("0:08"));
  assert(bbLoadRows(adaptive({dx70Sec:479})).some(([k,v])=>k==="Длительная нагрузка"&&v==="Не подтверждена"));
  assert(bbLoadSummary(adaptive({dx70Sec:479})).adaptive.effect.includes("90 % не подтверждена"));
  assert.equal(bbLoadSummary(adaptive()).status,"Не подтверждена");
  assert.equal(bbLoadRows(adaptive())[1][1],"8:00 из 10:00");
  for(const patch of [{dx70Sec:479.99},{dx70LongestSec:59.99},{dxObservedSec:539.99},{dx70Sec:8,dx70LongestSec:8,dxTargetSec:0},{thermalFlags:1}]){
    assert.notEqual(bbLoadSummary(adaptive(patch)).adaptive.status,"Подтверждён");
  }
  for(const patch of [{dx70Sec:541},{dx70LongestSec:481},{dx70Sec:407},{dx70LongestSec:undefined},{dxPulseCount:undefined}])
    assert.equal(validCycle(adaptive(patch)),false);
  assert.equal(assessCondition(adaptive()).score,assessCondition(adaptive({dx70Sec:479.99})).score);
  const full=report();
  assert.equal(bbLoadSummary(full).status,"Подтверждена");
  for(const partial of [{dxObservedSec:539.99},{dxHighSec:479.99},{dxLongestHighSec:59.99}]){
    assert.equal(validCycle(report(partial)),true);
    assert.notEqual(bbLoadSummary(report(partial)).status,"Подтверждена");
    assert.equal(assessCondition(full).score,assessCondition(report(partial)).score);
  }
  assert.equal(bbLoadSummary({...full,state:"incomplete"}).status,"Тест не завершён");
  for(const patch of [{dxObservedSec:undefined},{dxHighSec:-1},{dxHighSec:541},{dxTargetSec:481},{dxObservedSec:603},
    {dxLongestHighSec:481},{dxCoolingSec:601},{dxHighSec:490.001},{dxLoad:undefined},{dxMode:2,dxTargetSec:100}]){
    assert(!validCycle(report(patch)),JSON.stringify(patch));
    await assert.rejects(page.accept(await fixture(issue("gpu"),"completed",{dxMode:3,dxLoad:93,
      dxObservedSec:540,dxHighSec:480,dxTargetSec:410,dxLongestHighSec:60,dxCoolingSec:5.25,...patch})));
  }
  const noLoad=report({dxMode:1,dxLoad:undefined,dxObservedSec:undefined,dxHighSec:undefined,dxTargetSec:undefined,dxLongestHighSec:undefined});
  const missing=JSON.parse(JSON.stringify(noLoad));
  assert(validCycle(missing));
  assert.equal(bbLoadSummary(missing).status,"Нет данных");
  const compare=bbCardData(sample,full,{comparison:"MATCH"});
  assert.equal(compare.rows.length,22);
  assert.deepEqual(compare.rows.find(row=>row[0]==="GPU ≥ 90 %").slice(1),["—","Нет данных","480 с"]);
  const labels=compare.groups.flatMap(([,rows])=>rows.map(([key])=>key));
  for(const k of ["dxObservedSec","dxHighSec","dxTargetSec","dxLongestHighSec","dxCoolingSec"])assert(labels.includes(bbValueLabels[k]));
  assert.equal(bbCardData(full,report({dxHighSec:475}),{comparison:"MATCH"}).rows.find(r=>r[0]==="GPU ≥ 90 %")[2],"-5 с");
  console.log("DirectX load duration, missing samples, neutral scores and old/new comparisons passed.");
}
assert(summary.score>0&&summary.score<100);
assert.equal(summary.score,Math.round(100*summary.count/summary.checks.length));
assert.equal(evidence({...sample,elapsed:600}).score,null);
assert.equal(evidence({...sample,state:"fault"}).score,null);
assert.equal(evidence({...sample,state:"incomplete"}).score,null);
assert(!summary.checks.find(([k])=>k==="Тип памяти по данным устройства")[1]);
assert(summary.main.find(([k])=>k==="Буфер VRAM")[1].includes("16,67"));
assert.equal(evidence({...sample,values:{...sample.values,vramErrors:undefined}}).score,null);
console.log("Passed mandatory checks, explicit missing data, thermal limits and coverage calculation.");

for(const [cat,values] of [["cpu",{cpuIntegerErrors:1}],["cpu",{cpuIntegerChecks:1}],["ram",{ramPatterns:8}],["ram",{ramVerifiedMiB:1}],["ssd",{diskEvents:1}],["ssd",{readErrors:1}],["ssd",{smartSamples:1}],["hdd",{availableSpare:1,spareThreshold:5}]]){
  const task=issue(cat);
  await assert.rejects(page.accept(await fixture(task,"completed",values)));
  assert.equal(rows.get(task.id).state,"draft");
}
console.log("Passed extended profile omissions, corruption and sensor stops.");

{
  const task=issue("cpu");
  const proof={cpuEngine:2,workers:2,cpuPeakWorkers:2,cpuLowBatches:1,cpuHighBatches:1,
    cpuMixedMiB:64,cpuMixedChecks:16384,cpuCacheL1Checks:128,cpuCacheL2Checks:256,cpuCacheL3Checks:0,
    cpuCoreAvailable:1,cpuCoreComplete:1,cpuCoreErrors:0,cpuCoreSec:.08,cpuCoreBatches:4,
    cpuLogicalTotal:4,cpuLogicalTested:4,cpuPhysicalTotal:2,cpuPhysicalTested:2,cpuLogicalSkipped:0,
    cpuSse2Checks:512,cpuAvxChecks:0,cpuAvx2Checks:0,cpuAvx512Checks:0,cpuFpuChecks:512,cpuVectorErrors:0};
  const packet=patch=>fixture(task,"completed",{...proof,...patch},900,1);
  for(const delta of [{cpuEngine:1},{cpuPeakWorkers:0},{cpuPeakWorkers:3},{cpuHighBatches:0},{cpuLowBatches:undefined},
    {cpuMixedChecks:0},{cpuMixedMiB:-1},{cpuCacheL1Checks:-1},{cpuCacheL2Checks:.5},{cpuSse2Checks:256},
    {cpuCacheLevel:2},{cpuFocusedErrors:0},{cacheKiBPerWorker:16},{cpuBufferSweeps:4},{ramRequestedMiB:64},
    {cpuAvxChecks:512},{cpuLogicalTested:5},{cpuPhysicalTested:3},{cpuPhysicalTotal:5},{cpuCoreErrors:1},
    {cpuCoreComplete:2},{cpuCoreAvailable:0},{cpuCoreAvailable:-1},{cpuLogicalTested:3},{cpuPhysicalTested:1},
    {cpuLogicalSkipped:1},{cpuCoreSec:905},{cpuCoreBatches:3}])await assert.rejects(page.accept(await packet(delta)));
  await assert.rejects(page.accept(await fixture(task,"completed",proof)));
  const raw=await fixture(task,"completed",proof,900,1,true);
  for(const local of [{cpuWork:"cores"},{cacheLevel:2},{cacheKiB:256},{steady:true},{cpuThreads:1},
    {cpuProfile:"auto"},{localTask:"cpu"},{ramMiB:256}]){
    const file=new Blob([JSON.stringify({...raw,plan:{...raw.plan,...local}})]);
    await assert.rejects(page.importLocal(task.id,file),/стандартный отчёт/);
  }
  assert.equal(await page.accept(await packet({})),task.id);
  const r=JSON.parse(rows.get(task.id).data).hardwareCheck;
  assert(validCycle(r));
  assert(validCycle({...r,values:{...r.values,workers:3,cpuMixedMiB:31.875,cpuSse2Checks:768,cpuFpuChecks:0}}));
  assert(!validCycle({...r,values:{...r.values,cpuMixedMiB:31.876}}));
  assert(stageReadings(r).some(row=>row.text.includes("Логических процессоров 4 из 4")));
  assert(stageReadings(r).some(row=>row.text.includes("SSE2 · сверено")));
  const metrics=measurementRows(r);
  for(const name of Object.keys(proof))assert(metrics.some(([label])=>label===bbValueLabels[name]),name);
  const partial={...r,values:{...r.values,cpuCoreComplete:0,cpuLogicalTested:3,cpuPhysicalTested:1,cpuLogicalSkipped:1,
    cpuMixedMiB:0,cpuMixedChecks:0,cpuCacheL1Checks:0,cpuCacheL2Checks:0}};
  delete partial.values.cpuSse2Checks;
  assert(validCycle(partial));
  assert(stageReadings(partial).some(row=>row.text.includes("Проверена часть потоков")));
  const none={...r,values:{...partial.values,cpuCoreAvailable:0,cpuLogicalTotal:0,cpuLogicalTested:0,cpuLogicalSkipped:0,
    cpuPhysicalTotal:0,cpuPhysicalTested:0,cpuCoreBatches:0,cpuCoreSec:0}};
  assert(validCycle(none));
  assert(stageReadings(none).some(row=>row.text.includes("Проверка по ядрам недоступна")));
  assert(!validCycle({...none,values:{...none.values,cpuCoreComplete:1}}));
}

// 10 GiB available on a 16 GiB system. Sixteen passes through the same
// buffer are 128 GiB of comparisons but just 8 GiB of unique test data.
{
  const task=issue("ram");
  const proof={ramProof:1,availableRamMiB:10240,availableCommitMiB:13600,
    ramEccMode:5,ramWheaCorrected:0,ramWheaUncorrected:0,wheaEvents:0,
    ramRequestedPercent:80,ramPlannedMiB:8192,ramFilledMiB:8192,ramFirstReadMiB:8192,
    ramTargetMiB:8192,bufferMiB:8192,ramCheckedMiB:8192,ramCoveragePct:80,
    ramCompletedPatterns:12,ramMinMiB:1456,commitMinMiB:5200,ramLimit:0,
    ramInversions:16,ramVerifiedMiB:16*8192,ramRestoredMiB:8*8192};
  for(const delta of [{ramProof:undefined},{ramProof:2},{ramCompletedPatterns:10},{ramLimit:2},
    {ramEccMode:2},{ramWheaCorrected:1},{ramWheaUncorrected:1},{ramWheaCorrected:undefined},{wheaEvents:undefined},
    {ramRequestedPercent:90},{ramPlannedMiB:8000},{ramFilledMiB:1},{ramFirstReadMiB:0},
    {ramTargetMiB:8191},{ramCheckedMiB:8191},{ramCoveragePct:50},{ramCoveragePct:80.001},
    {ramMinMiB:255},{commitMinMiB:255},{availableCommitMiB:8575},{availableRamMiB:8192},
    {ramInversions:undefined},{ramRestoredMiB:undefined},{ramRequestedMiB:8192},{ramPatternStart:5}]){
    await assert.rejects(page.accept(await fixture(task,"completed",{...proof,...delta})));
    assert.equal(rows.get(task.id).state,"draft");
  }
  assert.equal(await page.accept(await fixture(task,"completed",proof)),task.id);
  const r=JSON.parse(rows.get(task.id).data).hardwareCheck;
  assert.equal(r.values.ramCoveragePct,80);
  r.facts["ОЗУ, МиБ"]="16384";
  assert(validCycle(r));
  assert(evidence(r).main.find(([k])=>k==="Буфер ОЗУ")[1].includes("50 %"));
  assert(stageReadings(r).some(s=>s.text.includes("От свободной ОЗУ 80 %")));
  const metrics=measurementRows(r);
  assert(metrics.some(([name,value])=>name===bbValueLabels.ramEccMode&&value==="Однобитная ECC"));
  for(const key of ["ramCheckedMiB","ramCoveragePct","ramCompletedPatterns","ramTargetMiB","ramLimit"])
    assert(metrics.some(([name])=>name===bbValueLabels[key]),key);
  const accepted=(bufferMiB,other={},total=16384)=>validCycle({...r,
    facts:{"ОЗУ, МиБ":String(total)},values:{...r.values,bufferMiB,ramCheckedMiB:bufferMiB,
      ramVerifiedMiB:16*bufferMiB,ramRestoredMiB:8*bufferMiB,
      ramPlannedMiB:bufferMiB,ramFilledMiB:bufferMiB,ramFirstReadMiB:bufferMiB,...other}});
  assert(accepted(4096,{ramCoveragePct:40,ramLimit:4}));
  assert(!accepted(4096,{ramCoveragePct:40,ramLimit:5}));
  assert(accepted(8192,{ramSeriesBase:0}));
  assert(accepted(8192,{ramSeriesBase:4,resumeCount:1}));
  for(const ramSeriesBase of [undefined,-2,0,1.5,3,6,16])
    assert(!accepted(8192,{ramSeriesBase,resumeCount:1}));
  assert(!accepted(8192,{ramSeriesBase:4}));
  assert(!accepted(4096,{ramCoveragePct:40,ramLimit:0}));
  assert(!accepted(4096,{ramCoveragePct:40,ramLimit:3}));
  assert(!accepted(4096,{ramCoveragePct:40,ramLimit:2,ramProof:undefined}));
  assert(!accepted(4097,{ramCoveragePct:40.01,ramLimit:2}));
  assert(!accepted(8192,{},4096));
  assert(accepted(128,{availableRamMiB:512,availableCommitMiB:512,ramTargetMiB:400,
    ramCoveragePct:25,ramLimit:1,ramMinMiB:256,commitMinMiB:256}));
  assert(accepted(131072,{availableRamMiB:262144,availableCommitMiB:262144,
    ramTargetMiB:131072,ramCoveragePct:50},262144));
  assert(!accepted(131088,{availableRamMiB:262144,availableCommitMiB:262144,
    ramTargetMiB:131088,ramCoveragePct:50.01},262144));
  const legacy=await fixture(task,"completed",{},900,0,true);
  assert(validCycle(legacy));
  assert(!validCycle({...legacy,values:{...legacy.values,bufferMiB:8192,ramVerifiedMiB:16*8192}}));
  const draft=issue("ram");
  const raw=await fixture(draft,"completed",proof,900,0,true);
  for(const local of [{localTask:"ram"},{ramMiB:8192},{ramPercent:80},{ramPattern:4},{ramThreads:2},{ramAutoTime:true}]){
    const file=new Blob([JSON.stringify({...raw,plan:{...raw.plan,...local}})]);
    await assert.rejects(page.importLocal(draft.id,file),/стандартный отчёт/);
  }
  const extra={ramEngine:2,ramWorkers:4,ramThreadLimit:8,ramStage:6,
    ramControllerDone:1,ramControllerMiB:8192,ramRetentionDone:1,ramRetentionMiB:8192};
  for(const [level,seconds,hold] of [[1,1800,10],[2,5400,30],[3,14400,60]]){
    const extended={...r,level,seconds,elapsed:seconds,values:{...r.values,...extra,tempSamples:seconds,
      ramHoldSec:hold,ramHoldTargetSec:hold}};
    assert(validCycle(extended));
    assert(stageReadings(extended).some(s=>s.text.includes("Пауза "+hold+" с")));
    const dynamic={...extended.values,ramReserveMiB:320,ramReservePeakMiB:384,ramPressure:0,ramLegacyMiB:240,
      availableRamMiB:629,availableCommitMiB:3985,ramTargetMiB:496,ramPlannedMiB:304,bufferMiB:304,
      ramFilledMiB:304,ramFirstReadMiB:304,ramCheckedMiB:304,ramControllerMiB:304,ramRetentionMiB:304,
      ramLimit:1,ramCoveragePct:48.33,ramMinMiB:338,commitMinMiB:3482,
      ramVerifiedMiB:304*r.passes,ramRestoredMiB:152*r.passes};
    assert(validCycle({...extended,values:dynamic}));
    assert(validCycle({...extended,values:{...dynamic,ramPressure:1,ramLimit:6}}));
    for(const delta of [{ramReserveMiB:128},{ramReserveMiB:336},{ramLegacyMiB:304},
      {ramReservePeakMiB:304},{ramPressure:1},{ramPressure:undefined},{ramLimit:6},{availableCommitMiB:660}])
      assert(!validCycle({...extended,values:{...dynamic,...delta}}),JSON.stringify(delta));
    for(const delta of [{ramProof:undefined},{ramEngine:undefined},{ramEngine:3},{ramStage:5},
      {ramControllerDone:0},{ramControllerMiB:8191},{ramRetentionDone:0},{ramRetentionMiB:0},
      {ramHoldTargetSec:hold+1},{ramHoldSec:hold-1},{ramWorkers:0},{ramWorkers:1.5},
      {ramThreadLimit:3},{ramThreadLimit:9}])
      assert(!validCycle({...extended,values:{...extended.values,...delta}}),JSON.stringify(delta));
  }
}
console.log("Passed measured RAM, legacy receipts, reserve, repeated passes and local-only RAM controls.");

{
  const {compare}=await import("../app/identity.js")
  const {bbSamePlan,bbOrderSuffix}=await import("../app/order-profile.js")
  const sale={...exampleCard(),unit:"ab".repeat(32)}
  Object.assign(sale.facts,{"PCI ID":"VEN_10DE&DEV_1234&SUBSYS_01234567",VBIOS:"100","Источник отпечатка":"UUID GPU"})
  assert.equal(bbOrderSuffix(sale,"/"),"/1200/2/640")
  assert.equal(compare(sale,sale).comparison,"MATCH")
  for(const change of [{dxMode:1},{dxWidth:1280,dxHeight:720},{renderSec:599},{dxHeight:480},{dxMode:undefined}]){
    const buyer={...sale,values:{...sale.values,...change}}
    assert(!bbSamePlan(sale,buyer))
    assert.equal(compare(sale,buyer).comparison,"PARTIAL MATCH")
  }
  assert(!bbSamePlan(sale,{...sale,seconds:1800,values:{...sale.values,renderSec:900}}))
  assert.equal(compare(sale,{...sale,unit:"cd".repeat(32)}).comparison,"MISMATCH")
  assert.equal(compare(sale,{...sale,state:"incomplete"}).comparison,"PARTIAL MATCH")
  assert.throws(()=>bbOrderSuffix(null,"-"))
  console.log("Pinned order GPU profile and independent instance comparison passed")
}

{
  const {bbCardData}=await import("../app/order-profile.js")
  const a=exampleCard(),b=structuredClone(a)
  b.peaks.temp+=3
  b.values.checkedGflops*=.9
  b.values.dxLoad-=2
  b.values.gpuCorePeakMv=945
  b.values.gpuMemoryBusyPeakPct=95
  b.values.gpuComputeUnits=24
  b.values.vramHostCoverageKiB=5376
  b.values.vramRetentionRounds=3
  b.values.gpuPcieMaxWidth=16
  b.values.gpuPcieMaxGen=4
  Object.assign(b.values,{gpuPciePeakGen:4,gpuPciePeakWidth:8,gpuMemoryBusBits:192,gpuVramPeakUsedMiB:4372.1,
    vramAddressRounds:5,vramWalkingRounds:4})
  delete b.values.vramBufferMiB
  a.unit=b.unit="ab".repeat(32)
  const card=bbCardData(a,b,{comparison:"MATCH"})
  assert.equal(card.rows.length,20)
  assert(card.groups.flatMap(([,rows])=>rows).length>32)
  assert(Buffer.byteLength(JSON.stringify(card))<=44900)
  const center=key=>card.rows.find(row=>row[0].startsWith(key))[2]
  for(const [group,key] of [["Видеопамять","gpuMemoryBusyPeakPct"],["Видеопамять","vramHostCoverageKiB"],
        ["Видеопамять","vramAddressRounds"],["Видеопамять","vramWalkingRounds"],["Видеопамять","gpuMemoryBusBits"],
        ["Видеопамять","gpuVramPeakUsedMiB"],["Графика и FPS","gpuPciePeakWidth"],["Графика и FPS","gpuPciePeakGen"],
        ["Пиковые показания датчиков","gpuCorePeakMv"],["Графика и FPS","gpuPcieMaxWidth"]]){
    const detail=card.groups.find(([name])=>name===group)[1].find(([name])=>name===bbValueLabels[key])
    assert.equal(detail[2],"Нет данных")
    assert.equal(detail[3],b.values[key].toLocaleString("ru-RU"))
  }
  assert.equal(center("Пик GPU"),"+3 °C")
  assert.equal(center("OpenCL"),"-10 %")
  assert.equal(center("Загрузка"),"-2 п.п.")
  assert.equal(center("Буфер"),"Нет данных")
  assert.equal(center("Отпечаток"),"Совпадает")
  assert(!JSON.stringify(card).includes(a.unit))
  assert.equal(bbCardData(a,b,{comparison:"UNVERIFIABLE"}).rows[0][2],"Нет данных")
  assert.equal(bbCardData(a,b,{comparison:"MISMATCH",differences:["Идентификатор экземпляра"]}).rows[0][2],"Разный")
  console.log("Comparison values, missing data and private identifiers passed")
}
{
  const {bbCardData}=await import("../app/order-profile.js")
  const a=exampleCard(),b=structuredClone(a)
  Object.assign(a.values,{sceneAvg:40,sceneMin:21,sceneMax:54})
  Object.assign(b.values,{sceneAvg:42,sceneMin:19,sceneMax:58})
  const card=bbCardData(a,b,{comparison:"MATCH"})
  assert.equal(card.rows.length,20)
  assert.deepEqual(card.rows.find(row=>row[0].startsWith("Средний FPS")).slice(1),["40","+5 %","42"])
  const all=card.groups.flatMap(g=>g[1])
  assert(all.some(r=>r[0].includes("Минута 20")))
  assert(all.some(r=>r[0].includes("Пар кадров в секунду")))
  assert(all.some(r=>r[0].includes("Сбросы видеодрайвера")))
  const legacy=exampleCard()
  delete legacy.values.sceneAvg
  assert.equal(bbCardData(legacy,b,{comparison:"MATCH"}).rows[12][2],"Нет данных")
  assert.equal(exampleCard().values.sceneAvg,exampleCard().values.sceneFrames/exampleCard().values.sceneElapsed)
  console.log("Scene FPS, pair rate, time series, and comparison details passed")
}

{
  const {bbApplyModel}=await import("../app/model-review.js")
  const lot={name:"RTX 2060"}
  bbApplyModel(lot,"NVIDIA GeForce GTX 1070","check1")
  assert.equal(lot.name,"NVIDIA GeForce GTX 1070")
  assert.deepEqual(lot.modelReview,{declared:"RTX 2060",detected:lot.name,token:"check1"})
  for(const name of ["rtx2060","GeForce RTX 2060"," NVIDIA® GeForce™ RTX-2060 "]){
    const same={name}
    bbApplyModel(same,"NVIDIA GeForce RTX 2060","check2")
    assert.equal(same.modelReview,undefined)
  }
  for(const name of ["RTX 2060 SUPER","RTX 2060 Ti","RTX 2060 12GB"]){
    const other={name}
    bbApplyModel(other,"GeForce RTX 2060","check3")
    assert.equal(other.modelReview.declared,name)
  }
  console.log("Model correction, aliases and GPU suffixes passed")
}

// Round-trip all ranked profiles through the encrypted Pages transport and
// pin the same plan in both buyer entry points. Disks can finish Pro early.
{
  const {bbLevelDurations,bbJobLifetime,bbLevelName,bbValidDuration}=await import("../app/tester-profile.js");
  const {bbCardData,bbSamePlan,bbOrderSuffix}=await import("../app/order-profile.js");
  const notebooks=[{},{}];
  for(const [kind,times] of Object.entries(bbLevelDurations)){
    for(const level of [1,2,3]){
      const seconds=times[level-1],disk=["ssd","hdd"].includes(kind),full=disk&&level===3;
      const readOps=full?1024:256;
      const metrics={
        gpu:{vramSec:seconds*.1,stressSec:seconds*.2,renderSec:seconds*.5,warmVramSec:seconds*.1,benchSec:seconds*.1,
          dxLoad:50,dxObservedSec:seconds*.45,dxHighSec:0,dxTargetSec:seconds*.4,dxLongestHighSec:0},
        cpu:{stressSec:seconds*.8-30,benchSec:seconds*.2},
        ram:{fillSec:seconds*.48,verifySec:seconds*.5},
        mb:{boardObservationSec:seconds,boardPnpScans:[0,6,41,121][level],boardPnpDevices:16,boardPnpAdded:2,boardPnpRemoved:1,boardPnpErrors:0}
      }[kind]??{readOps,readSec:full?6:seconds,readUniqueMiB:readOps,readIOPS:readOps/(full?6:seconds),
         readMeanMs:5,readP50Ms:1,readP95Ms:4,readP99Ms:5,readCoveragePct:full?100:25,
         ...full?{sampleMiB:undefined,sampleReadMiBs:undefined,extendedMiB:1024,extendedReadMiBs:170.67,extendedComplete:1}:
           {sampleMiB:readOps,sampleReadMiBs:readOps/seconds}};
      const params={...metrics,activeSec:seconds*.75,tempSamples:seconds};
      const issueReport=async (task,l,changes={})=>fixture(task,"completed",{...params,...changes},seconds,l);
      const task=issue(kind),slot="bytebridge.job.v1."+task.short;
      if(level===3){
        assert(bbJobLifetime(kind)>seconds*1000);
        assert.equal(bbJobLifetime(kind,false),86400000+bbJobLifetime(kind,true));
        values.set(slot,JSON.stringify({...JSON.parse(values.get(slot)),issued:Date.now()-seconds*1000}));
      }
      // A new receiver in the original browser must accept a resumed draft after a day.
      if(level===2)values.set(slot,JSON.stringify({...JSON.parse(values.get(slot)),issued:Date.now()-86400000}));
      await assert.rejects(page.accept(await issueReport(task,level%3+1)));
      await page.accept(await issueReport(task,level,level===2?{resumeCount:1}:{}));
      const sale=JSON.parse(rows.get(task.id).data).hardwareCheck;
      if(level===2)assert.equal(sale.values.resumeCount,1);
      if(level<=2){
        const {resumeCount,...values}=sale.values;
        notebooks[level-1][kind]={...sale,values,severity:"ok"};
      }
      assert.equal(sale.level,level);
      assert.equal(sale.seconds,seconds);
      assert(validCycle(sale));
      assert(!bbValidDuration({...sale,level:String(level)}));
      assert(!bbValidDuration({...sale,level:4}));
      assert(!bbSamePlan(sale,{...sale,level:0}));
      assert(bbSamePlan(sale,sale));
      assert(bbCardData(sale,sale,{comparison:"MATCH"}).rows.some(([key,x,mid])=>key==="Уровень"&&x===bbLevelName(level)&&mid==="Совпадает"));
      const suffix="/"+seconds+(kind==="gpu"?"/1/640/":"/0/0/")+level;
      assert.equal(bbOrderSuffix(sale,"/"),suffix);
      let buyerReport;
      const order={id:crypto.randomUUID(),created:Date.now(),cat:kind,recheck:true,saleRef:JSON.stringify(sale)};
      const checkout=testerPages({
        refresh(){},locked:async fn=>fn(),persist(){},one:()=>order,
        run:(sql,args)=>{if(sql.startsWith("INSERT INTO order_passports"))buyerReport=JSON.parse(args[2])}
      });
      checkout.start(order,"download");
      assert(download.download.endsWith(suffix.replaceAll("/","-")+".exe"));
      checkout.start(order,"open");
      assert(download.href.endsWith(suffix));
      const [short,key]=download.href.split("/").slice(4,6);
      const buyer={cat:kind,short,key,buyer:true};
      if(kind==="gpu")await assert.rejects(checkout.accept(await issueReport(buyer,level,{dxWidth:1280,dxHeight:720,dxPixels:552960000})),/Параметры проверки/);
      assert.equal(await checkout.accept(await issueReport(buyer,level)),"orders/"+order.id);
      assert.equal(buyerReport.summary.level,level);
      const corrupted=kind==="mb"?[{boardPnpScans:1},{wheaEvents:1},{boardPnpEvents:1},{boardPnpErrors:1}]:
        disk?[{readSec:0},{readUniqueMiB:0},{readCoveragePct:50},{extendedComplete:0},{readOps:1}]:
        kind==="gpu"?[{dxMode:undefined},{renderSec:seconds/2-1}]:[{tempSamples:1}];
      for(const changes of corrupted)assert(!validCycle({...sale,values:{...sale.values,...changes}}),kind+" "+JSON.stringify(changes));
    }
  }
  const {normalizeLaptop,inspection,laptopAdvice}=await import("../app/laptop.js");
  for(const group of notebooks){
    const id=crypto.randomUUID(),finished=Date.now(),started=finished-6*3600000;
    let clock=started;
    const stages=["mb","ssd","hdd","cpu","ram","gpu"].map(k=>({...group[k],finished:clock+=(group[k].elapsed+125)*1000}));
    const report={schema:"bb-laptop-1",started,finished,complete:true,stages,
      info:{maker:"Lenovo",model:"20L5",family:"ThinkPad T480",online:true,batteries:[{design:40000,full:37000}]},
      manual:Object.fromEntries(Object.keys(inspection).map(k=>[k,"ok"]))};
    const valid=normalizeLaptop(report,id);
    const {notebookGuide,notebookData}=await import("../app/notebook-passport.js");
    await checkBasic(report,notebookData,notebookGuide,normalizeLaptop);
    await checkPilotNotebook(report);
    const {gpuTarget}=await import("../app/tester-profile.js");
    assert.match(gpuTarget({dxMode:3,dxAdaptive:1}),/90–100/);
    assert.match(gpuTarget({dxMode:2,dxPulseCount:2}),/до 100/);
    assert.match(gpuTarget({dxMode:3}),/90–95/);
    const cooling={peakCpu:64,peakGpu:56,cpuStop:70,gpuStop:63};
    const paired=normalizeLaptop({...report,cooling},id);
    assert.deepEqual(paired.cooling,cooling);
    assert(notebookData({laptopReport:paired}).panels.gpu.some(row=>row[0]==="Длительная нагрузка"));
    assert.equal(notebookData({laptopReport:paired}).panels.cooling[2][1],"70 / 63 °C");
    for(const bad of [{cpuStop:71},{peakCpu:70},{peakGpu:63},{gpuStop:66},{cpuStop:null},{cpuStop:null,gpuStop:null}])
      assert.throws(()=>normalizeLaptop({...report,cooling:{...cooling,...bad}},id));
    assert.deepEqual(normalizeLaptop({...report,cooling:{peakCpu:58,peakGpu:54}},id).cooling,{peakCpu:58,peakGpu:54});
    const withMode=(dxMode,dxLoad,peaks={})=>({...report,stages:stages.map(s=>s.kind!=="gpu"?s:{...s,peaks:{...s.peaks,...peaks},values:{...s.values,dxMode,dxLoad,dxHighSec:dxMode===3?s.values.dxTargetSec:0}})});
    const limited=withMode(2,78);
    limited.stages.at(-1).values.dxPulseCount=2;
    const pulseReport=normalizeLaptop(limited,id);
    assert(notebookData({laptopReport:pulseReport}).panels.gpu.some(row=>String(row[1]).includes("попыток")));
    assert(notebookGuide({laptopReport:pulseReport}).problems.some(x=>x.fact.includes("нет данных")));
    const gpu=limited.stages.at(-1);
    Object.assign(gpu.values,{dx70Sec:gpu.seconds*.4,dx70LongestSec:60});
    const confirmed=normalizeLaptop(limited,id);
    assert(notebookGuide({laptopReport:confirmed}).problems.some(x=>x.fact.includes("тест GPU · подтверждён")));
    const data=notebookData({laptopReport:confirmed});
    assert(![...data.rows,...data.panels.gpu].some(([key])=>key.startsWith("Длительная нагрузка")));
    assert(!JSON.stringify(notebookGuide({laptopReport:confirmed})).includes("90 % не подтверждена"));
    assert(notebookData({laptopReport:confirmed}).rows.some(row=>row[1]==="Подтверждён"));
    limited.stages.at(-1).values.dxPulseCount=-1;
    assert.throws(()=>normalizeLaptop(limited,id));
    for(const mode of [1,2,3]){
      const laptopReport=normalizeLaptop(withMode(mode,[0,50,78,93][mode],{hotspot:52,memoryC:49}),id);
      assert.equal(notebookData({laptopReport}).rows.find(row=>row[0]==="Режим GPU")[1],["","Слабый","Стандартный","Интенсивный"][mode]);
    }
    for(const invalid of [withMode(4,93),withMode(3,93),withMode(2,101)])assert.throws(()=>normalizeLaptop(invalid,id));
    const laptopReport={...valid,manual:{...valid.manual,touchpad:"unknown"}};
    const advice=notebookGuide({laptopReport});
    assert.equal(advice.title,"Стоит уточнить детали");
    assert.match(advice.problems[0].question,/тачпада/);
    assert.doesNotMatch(advice.problems[0].question,/батаре/);
    assert.deepEqual(notebookData({laptopReport}).panels.manual.find(([k])=>k==="Тачпад"),["Тачпад","Не проверено"]);
    const stored={historyId:"laptop-"+valid.ticket,kind:"laptop",state:"completed",errors:0,finished,
      notebook:{...laptopReport,info:{...valid.info,fingerprint:"0123456789abcdef".repeat(4)}}};
    const {archive}=testerPages({one(sql){
      if(sql.includes("sqlite_master"))return {name:"bb_local_tests"};
      if(sql.includes("FROM bb_local_tests"))return {data:JSON.stringify(stored)};
    }});
    const draft={cat:"laptop",name:"Lenovo ThinkPad T480"};
    assert.equal(archive.prepare(draft,stored.historyId,true),id);
    assert.equal(draft.notebookPin.fingerprint,stored.notebook.info.fingerprint);
    assert.equal(draft.laptopReport.manual.touchpad,"unknown");
    assert.throws(()=>archive.prepare({...draft,name:"Lenovo ThinkPad T490"},stored.historyId,true));
    assert.throws(()=>archive.prepare(draft,"laptop-"+"a".repeat(32),true));
    assert.equal(archive.usable({...stored,finished:Date.now()-604800000}),false);
    assert.equal(valid.stages.length,6);
    assert(!valid.stages[0].signed);
    assert.equal(laptopAdvice(valid).battery[0],93);
    const {boardFields}=await import("../app/tester-profile.js");
    const healthy={...valid,stages:valid.stages.map(s=>s.kind==="mb"?{...s,facts:{...s.facts,...Object.fromEntries(boardFields.map(k=>[k+" · устройств","2"]))}}:s.kind==="ssd"?{...s,values:{...s.values,percentageUsed:0,mediaErrors:0}}:s)};
    const inspected=patch=>({...healthy,manual:{...healthy.manual,...patch}});
    const base=laptopAdvice(healthy);
    const interrupted=(r,count)=>({...r,stages:r.stages.map(s=>s.kind==="gpu"?{...s,values:{...s.values,resumeCount:count}}:s)});
    const paused=interrupted(healthy,1);
    assert.deepEqual(laptopAdvice(normalizeLaptop(interrupted(report,1),id)).resumed,["Видеокарта"]);
    assert.equal(laptopAdvice(paused).grade,base.grade);
    assert.equal(notebookGuide({laptopReport:paused}).title,"Стоит уточнить детали");
    assert.match(JSON.stringify(notebookGuide({laptopReport:paused}).problems),/с перерывами — Видеокарта/);
    for(const n of [0,-1,1.1])assert.throws(()=>normalizeLaptop(interrupted(report,n),id));
    assert.ok(base.grade);
    for(const k of Object.keys(inspection)){
      if(k==="charger"){
        for(const state of ["issue","unknown"])assert.throws(()=>normalizeLaptop({...report,manual:{...report.manual,charger:state}},id));
        continue;
      }
      const skipped=inspected({[k]:"unknown"});
      assert.equal(laptopAdvice(skipped).score,base.score);
      assert.equal(laptopAdvice(skipped).verdict,"Стоит уточнить детали");
      const broken=inspected({[k]:"issue"}),limit=k==="screen"?59:["keyboard","ports","wifi","hinges"].includes(k)?79:89;
      assert.equal(laptopAdvice(broken).score,Math.min(base.score,limit));
      assert.equal(notebookData({laptopReport:broken}).rating.grade,laptopAdvice(broken).grade);
      assert.equal(notebookGuide({laptopReport:broken}).title,"Нужна дополнительная проверка");
    }
    assert.equal(laptopAdvice(inspected({screen:"issue",mic:"issue",wifi:"unknown"})).score,Math.min(base.score,59));
    assert.equal(laptopAdvice({...healthy,info:{...healthy.info,batteries:[]}}).grade,null);
    assert.throws(()=>normalizeLaptop(valid,crypto.randomUUID()));
    assert.throws(()=>normalizeLaptop(valid,id,finished+604800000));
    assert.throws(()=>normalizeLaptop({...valid,complete:false},id));
    assert.throws(()=>normalizeLaptop({...valid,stages:stages.slice(1)},id));
    assert.throws(()=>normalizeLaptop({...valid,stages:stages.map(s=>({...s,errors:1}))},id));
  }
  console.log("Passed all 18 levels, encrypted reports, lock on buyer parameters, URI, download, expiry and incomplete evidence.");
}

// A file is editable, so only a local summary may be recovered.
{
  const job=issue("gpu");
  const raw=await fixture(job,"completed",{},1200,1,true);
  raw.unitHash="f".repeat(64);
  raw.facts["Серийный номер платы"]="PRIVATE";
  const file=patch=>new Blob([JSON.stringify({...raw,...patch})]);
  localStorage.removeItem("bytebridge.job.v1."+job.short);
  globalThis.confirm=()=>true;
  for(const patch of [{started:new Date(Date.now()-9*86400000),finished:new Date(Date.now()-8*86400000)},{state:"fault"},{errors:1},{plan:{...raw.plan,scenario:true}},{results:{}},{plan:{...raw.plan,kind:"ram"}}]){
    await assert.rejects(page.importLocal(job.id,file(patch)));
    assert.equal(rows.get(job.id).state,"draft");
  }
  globalThis.confirm=()=>false;
  assert.equal(await page.importLocal(job.id,file({})),false);
  globalThis.confirm=()=>true;
  await page.importLocal(job.id,file({}));
  const row=rows.get(job.id),r=JSON.parse(row.data).hardwareCheck;
  assert.equal(row.state,"ready");
  assert.ok(r.imported&&!r.signed&&!r.unit&&!r.grade&&!r.condition&&!row.data.includes("PRIVATE"));
  await assert.rejects(page.importLocal(job.id,file({})));
  const next=issue("gpu"),link=await fixture(next);
  assert.equal(await page.openResult(link),next.id);
  const count=writes;
  assert.equal(await page.openResult(link),next.id);
  assert.equal(writes,count);
  await assert.rejects(page.accept(link));
  console.log("Unsigned JSON recovery, cancellation, invalid files and repeat navigation passed.");
}

// Standalone summaries use a separate encryption context and never confer server trust.
{
  const job={...issue("gpu"),history:true};
  const items=new Map();
  const {archive}=testerPages({
    refresh(){},locked:async fn=>fn(),persist(){},
    one(sql,[id]){
      if(sql.includes("sqlite_master"))return {name:"bb_local_tests"};
      if(sql.includes("group_concat"))return {entries:JSON.stringify([...items.values()].map(JSON.parse))};
      if(items.has(id))return {data:items.get(id)};
    },
    run(sql,[id,data]){if(sql.startsWith("INSERT")&&!items.has(id))items.set(id,data)}
  });
  const original=globalThis.fetch,now=Date.now;
  const url="#bb-history/gpu/"+job.short+"/"+job.key;
  let link=await fixture({...job,history:false},"completed",{},1200,1);
  globalThis.fetch=async path=>new Response(path.endsWith("result")?link:"");
  try{
    await assert.rejects(archive.receive(url));
    link=await fixture(job,"completed",{},1200,1);
    await archive.receive(url);
    await archive.receive(url);
    const [report]=archive.list();
    assert.equal(items.size,1);
    assert.equal(report.signed,false);
    const data={cat:"gpu",name:report.model};
    assert.throws(()=>archive.prepare({cat:"cpu"},report.historyId));
    Date.now=()=>report.finished+604800000-1;
    archive.prepare(data,report.historyId);
    assert.equal(data.hardwareCheck.signed,false);
    Date.now=()=>report.finished+604800000;
    assert.throws(()=>archive.prepare(data,report.historyId));
    assert.equal(archive.list().length,1);
    assert.equal(archive.usable(report),false);
  }finally{globalThis.fetch=original;Date.now=now}
  console.log("Standalone handoff, replay, category and seven-day validity passed.");
}

// Cross-language fixtures shared with Checks/GpuLoadTests.cs.
{
  const sample=(sec,load,phase="render")=>({sec,load,phase});
  const values=packRenderMinutes([sample(359,99,"stress"),sample(360,0),sample(419,61),
    sample(420,null),sample(480,0),sample(481,99,"idle"),sample(780,100),sample(959,37),
    sample(960,99,"warmVram")],1200);
  assert.deepEqual(values,{dxMin0:32+128**2,dxMin1:101+38*128**2});
  assert.deepEqual(renderMinutes({values,seconds:1200}),[31,null,0,null,null,null,null,100,null,37]);
  for(const seconds of [1200,1800,2700,5400]){
    const all=Array.from({length:Math.ceil(seconds/120)},(_,i)=>sample(seconds*.3+i*60,100));
    const data=JSON.parse(JSON.stringify(packRenderMinutes(all,seconds)));
    assert.deepEqual(renderMinutes({values:data,seconds}),all.map(()=>100));
  }
  assert.deepEqual(renderMinutes({seconds:1200,values:{dxLoad:88}}),[]);
  assert.deepEqual(renderMinutes({seconds:1200,values:{dxMin0:2**49}}),[]);
}

// A chart supplement belongs to one local test and cannot renew a passport.
{
  const {localMinutes,attachMinutes}=await import("../app/passport-minutes.js");
  const savedStorage=globalThis.localStorage,savedBridge=globalThis.bbPages;
  const store=new Map();
  try{
    globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
    const r={kind:"gpu",model:"GeForce GT 720M",finished:1700000000000,version:"0.8.0",seconds:1200,
      elapsed:1200,passes:41,errors:0,state:"completed",signed:false,unit:"device",peaks:{temp:64},values:{dxMode:2,dxLoad:31.3}};
    const file={...r,finished:new Date(r.finished).toISOString(),plan:{kind:"gpu",seconds:1200},unitHash:r.unit,results:r.values,
      samples:[{sec:360,phase:"render",temp:64,load:30},{sec:420,phase:"render",temp:63,load:32.6}]};
    const copy=JSON.stringify(r);
    assert.deepEqual(localMinutes(r).minutes,[]);
    for(const patch of [{model:"Other"},{unitHash:"other"},{finished:new Date(r.finished+1).toISOString()},{samples:[]},{passes:42}]){
      assert.throws(()=>attachMinutes(r,{...file,...patch}));
    }
    assert.throws(()=>attachMinutes({...r,signed:true},file));
    attachMinutes(r,file);
    assert.equal(JSON.stringify(r),copy);
    assert.deepEqual(localMinutes(JSON.parse(copy)).minutes.slice(0,3),[30,33,null]);
    assert.deepEqual(localMinutes({...r,model:"Other"}).minutes,[]);
    assert.deepEqual(localMinutes({...r,signed:true}).minutes,[]);
    store.clear();
    globalThis.bbPages={archive:{list:()=>[{...r,values:{...r.values,dxMin0:31}}]}};
    assert.equal(localMinutes(r).minutes[0],30);
    assert.deepEqual(localMinutes({...r,finished:r.finished+1}).minutes,[]);
  }finally{globalThis.localStorage=savedStorage;globalThis.bbPages=savedBridge}
}

{
  const demo=exampleCard();
  assert.deepEqual(fpsMinutes(demo),[38,42,45,41,39,43,40,44,37,39]);
  for(const seconds of [1200,1800,2700,5400]){
    const values={dxFrames:seconds*10};
    for(let i=0;i<seconds/120;i++){
      const key="fpsBin"+Math.floor(i/3);
      values[key]=(values[key]||0)+Math.min(60,seconds/2-i*60)*20*2**(17*(i%3));
    }
    assert.deepEqual(fpsMinutes({seconds,values}),Array(Math.ceil(seconds/120)).fill(40));
    // Unverified workload draws must not inflate scene FPS.
    const continuous={...values,dxContinuous:1,dxStressDraws:999999};
    assert.deepEqual(fpsMinutes({seconds,values:continuous}),fpsMinutes({seconds,values}));
    values.dxFrames++;
    assert.deepEqual(fpsMinutes({seconds,values}),[]);
    values.fpsBin0=2**51;
    assert.deepEqual(fpsMinutes({seconds,values}),[]);
  }
  assert.deepEqual(fpsMinutes({seconds:1200,values:{dxFrames:1,sceneAvg:40}}),[]);
}


// New GPU proofs use the authenticated browser receiver rather than shell-sized URLs.
{
  const {gpuMeasuredGraphs,measuredLoadTimes,validGpuTimeline}=await import("../app/tester-profile.js");
  const x=issue("gpu");
  const proof={gpuProof:1,gpuShared:0,vramTotalMiB:2048,vramBufferMiB:1344,vramCheckedMiB:1344,
    vramCoveragePct:65.62,vramSegments:84,vramHostWords:24*84*256,
    dxMode:2,dxLoad:78,dxObservedSec:599,dxHighSec:0,dxTargetSec:599,dxLongestHighSec:0,
    dxProfileSec:599,dxProfileLongestSec:599,sceneFrames:1200,sceneAvg:2,
    gfxVersion:1,gfxSec:30,gfxPairs:600,gfxFps:40,gfxErrors:0,gfxIterations:96};
  for(let i=0;i<120;i++)proof["metric"+i]=Math.floor((Math.sin(i)+1)*1e14);
  const url=await fixture(x,"completed",proof);
  assert(url.length>1900&&url.length<16100);
  assert.equal(await page.accept(url),x.id);
  const accepted=JSON.parse(rows.get(x.id).data).hardwareCheck;
  assert.equal(accepted.values.gfxFps,40);
  const extraApi={
    vramInitialCheckedMiB:1344,vramWarmCheckedMiB:1344,vramInitialErrors:0,vramWarmErrors:0,
    dx12Available:1,dx12Checks:131072,dx12Errors:0,dx12Batches:2,dx12Sec:2.6,
    vkAvailable:1,vkApiMajor:1,vkApiMinor:3,vkBatches:1,vkChecks:131072,vkErrors:0,vkSec:1.7,
    rtChecks:65536,rtErrors:0,rtBatches:1,rtHits:32896,rtMisses:32640,rtSec:0.98
  };
  const apiReport=patch=>({...accepted,values:{...accepted.values,...extraApi,...patch}});
  assert(validCycle(apiReport()));
  assert.equal(assessCondition(apiReport()).score,assessCondition(accepted).score);
  for(const [key,n] of Object.entries(extraApi)){
    assert(measurementRows(apiReport()).some(([label])=>label===bbValueLabels[key]),key);
  }
  for(const key of ["dx12","rt","vk"]){
    const name=({dx12:"DirectX 12",rt:"Трассировка лучей DXR",vk:"Vulkan"})[key];
    assert(!stageReadings(accepted).some(row=>row.name===name));
    assert(stageReadings(apiReport()).some(row=>row.name===name&&!row.error));
    assert(stageReadings(apiReport({[key+"Errors"]:1})).some(row=>row.name===name&&row.error));
  }
  for(const invalid of [{dx12Errors:1},{rtErrors:1},{vkErrors:1},{vramInitialErrors:1},{vramWarmErrors:1},
      {dx12Checks:0},{vkChecks:.5},{rtErrors:undefined},{dx12Available:0},{vkAvailable:2},{vkBatches:0},
      {vkApiMinor:-1},{rtHits:0},{rtMisses:0},{rtMisses:32641},{rtFirstMismatch:0},{dx12Sec:-1},
      {vramInitialCheckedMiB:0},{vramWarmCheckedMiB:1343},{vramWarmCheckedMiB:undefined}]){
    assert(!validCycle(apiReport(invalid)),JSON.stringify(invalid));
    assert.equal(assessCondition(apiReport(invalid)).score,null);
  }
  const apiJob=issue("gpu");
  assert.equal(await page.accept(await fixture(apiJob,"completed",{...proof,...extraApi})),apiJob.id);
  const apiCard=JSON.parse(rows.get(apiJob.id).data).hardwareCheck;
  for(const [key,n] of Object.entries(extraApi))assert.equal(apiCard.values[key],n,key);
  const continuous={...accepted,values:{...accepted.values,dxContinuous:1,dxStressDraws:10000}};
  assert(validCycle(continuous));
  const two={...accepted,values:{...accepted.values,dualApi:1,glSec:600,glFrames:946,glVerified:1,glErrors:0,
    glObservedSec:599.77,glHighSec:599.77,glLongestHighSec:501.57,glLoad:99.99,glFps:3.15,glPeakC:88,glStopC:100,
    dxHighSec:596,dxLongestHighSec:370,dxTargetSec:0,dxLoad:99.99,stopC:100,computeStopC:73,dxStopC:100,glExtensionSec:607}};
  assert(validCycle(two));
  const monitored={...two,values:{...two.values,computeStopC:100,computePeakC:88,gpuTrackedStopC:100,gpuEmergencyC:105}};
  assert(validCycle(monitored));
  for(const delta of [{computePeakC:100},{computePeakC:undefined},{gpuEmergencyC:100},{gpuTrackedStopC:99},
    {computeStopC:101,gpuTrackedStopC:101},{computeStopC:77,gpuTrackedStopC:77,computePeakC:77}]){
    assert(!validCycle({...monitored,values:{...monitored.values,...delta}}));
  }
  assert(stageReadings(two).some(row=>!row.error&&row.name==="Стресс-тест OpenGL"));
  assert.equal(bbPlanTime(two),(two.seconds/60+10)+" мин");
  const transition=two.seconds*.8;
  const row=(phase,sec,load)=>({phase,sec:transition+sec,temp:80,load});
  const glSamples=[row("handoff",.3,7),row("gpuWarmup",1,81),...Array.from({length:601},(_,i)=>row("render",4+i,100))];
  const dualReport={plan:{seconds:two.seconds},results:{...two.values,dxWarmupSec:0},glSamples};
  assert(validGlRows(dualReport));
  // One short polling gap per second for 30 s out of every 150.
  // The graph retains 4/5 of the rows without flags, the actual clock 96%.
  {
    const trace=(api,start)=>({api,summary:{loadPct:{count:6001,average:100}},observedSec:576,
      loadPoints:Array.from({length:6001},(_,i)=>({sec:start+i/10,load:100,gap:i%1500<300&&i%10===1}))});
    const rows=start=>Array.from({length:601},(_,i)=>({phase:"render",temp:80,load:100,sec:start+i,
      gpuTelemetryGap:i>0&&(i-1)%150<30}));
    const full={...dualReport,plan:{seconds:1200},gpuTelemetry:trace("DirectX 11",0),glTelemetry:trace("OpenGL",4),
      samples:rows(360),glSamples:[{phase:"handoff",temp:80,sec:960.3},{phase:"gpuWarmup",sec:961,temp:80},...rows(964)],
      results:{...dualReport.results,dxLoad:100,dxRawLoad:100,glLoad:100,glWarmupSec:4,
        dxObservedSec:576,dxHighSec:576,dxProfileSec:576,dx99Sec:576,glObservedSec:576,glHighSec:576,gl99Sec:576,
        dxLongestHighSec:120.8,dxProfileLongestSec:120.8,glLongestHighSec:120.8}};
    assert(validGlRows(full));
    assert(!validGlRows({...full,glTelemetry:undefined}));
    assert(!validGlRows({...full,glTelemetry:undefined,gpuTelemetry:undefined}));
    for(const delta of [{dxHighSec:585},{glObservedSec:600},{dxRawLoad:undefined},{dx99Sec:500}])
      assert(!validGlRows({...full,results:{...full.results,...delta}}));
    for(const key of ["gpuTelemetry","glTelemetry"]){
      const samples=full[key].loadPoints;
      for(const delta of [{sec:0},{load:0},{load:null},{load:105},{gap:true}]){
        const copy=samples.slice();
        copy[3040]={...samples[3040],...delta};
        assert(!validGlRows({...full,[key]:{...full[key],loadPoints:copy}}));
      }
    }
  }
  const rested={...monitored,values:{...monitored.values,gpuRestPlanSec:60,gpuRestSec:60}};
  assert(validCycle(rested));
  assert.equal(bbPlanTime(rested),(two.seconds/60+11)+" мин");
  assert(stageReadings(rested).some(row=>row.name==="Отдых перед DirectX 11"));
  const pauseRows=Array.from({length:60},(_,i)=>({phase:"gpuRest",sec:two.seconds*.3+i,temp:88,load:0}));
  const fullReport={...dualReport,results:{...rested.values,dxWarmupSec:0},gpuRestSamples:pauseRows,
    samples:[{phase:"stress",sec:359},{phase:"render",sec:361},{phase:"warmVram",sec:961}]};
  assert(validGlRows(fullReport));
  const replay=gpuStream(fullReport,607,60);
  assert.deepEqual([replay[0].sec,replay[1].sec,replay[61].sec,replay[62].sec,replay.at(-1).sec],
    [359,two.seconds*.3,421,transition+60.3,1628]);
  for(const rows of [null,[],pauseRows.slice(0,40),pauseRows.filter((_,i)=>i<20||i>25),
      ...[{temp:100},{phase:"render"},{load:null}].map(delta=>pauseRows.map((s,i)=>i===1?{...s,...delta}:s))]){
    assert(!validGlRows({...fullReport,gpuRestSamples:rows}));
  }
  assert(!validCycle({...rested,values:{...rested.values,gpuRestSec:59}}));
  const trace={...dualReport,samples:[{phase:"gpuWarmup",sec:350,temp:63,load:0},
    ...Array.from({length:601},(_,i)=>({phase:"render",sec:360+i,temp:80.25,load:99.1})),
    {phase:"bench",sec:1190,temp:67}],glSamples:[{...glSamples[0],load:null,gpuTelemetryGap:true},
      ...glSamples.slice(1),{phase:"afterGl",sec:1600}]};
  const item={...two,values:{...two.values,dxWarmupSec:10},gpuChart:packGpuTimeline(trace)};
  const timeline=gpuTimeline(item);
  assert.deepEqual(timeline.starts,[0,10000,610300,611000,614000]);
  assert.equal(timeline.samples[0].load,0);
  assert.equal(timeline.samples[1].temp,80.3);
  assert.equal(timeline.samples[602].load,null);
  assert(timeline.samples[602].gap);
  assert.equal(timeline.ms,1214000);
  for(const gpuChart of ["1.!",item.gpuChart.slice(0,-100),null,"1."+"A".repeat(32004)])
    assert.equal(gpuTimeline({...item,gpuChart}),null);
  assert.equal(packGpuTimeline({...trace,glSamples:glSamples.slice(1)}),undefined);
  assert.equal(gpuTimeline({...item,kind:"cpu"}),null);
  assert.equal(gpuTimeline({...item,seconds:5400}),null);
  for(const rows of [glSamples.slice(1),glSamples.slice(0,-5),glSamples.map(s=>({...s,load:33})),glSamples.map(s=>({...s,temp:100})),glSamples.map(s=>({...s,gpuTelemetryGap:true}))])
    assert(!validGlRows({...dualReport,glSamples:rows}));
  for(const bad of [{glVerified:0},{glHighSec:479},{glErrors:1},{glObservedSec:0},{glPeakC:100},{glFrames:0},{dxHighSec:0},{dualApi:undefined}]){
    assert(!validCycle({...two,values:{...two.values,...bad}}));
  }
  assert(!validCycle({...continuous,values:{...continuous.values,sceneFrames:11200}}));
  const weak={...accepted,values:{...accepted.values,dxMode:1,dxLoad:50}};
  assert(validCycle(weak));
  assert.equal(assessCondition(weak).limited,true);
  assert.equal(assessCondition(weak).score,null);
  assert.equal(assessCondition(accepted).grade,"A");
  for(const invalid of [{gpuProof:undefined},{dxProfileSec:0},{dxProfileLongestSec:59},{dxObservedSec:539},{gfxIterations:88},
    {gfxPairs:599},{gfxFps:90},{gfxSec:29},{vramCheckedMiB:208},{vramCoveragePct:100},{vramTotalMiB:4096},
    {vramErrors:1},{dxErrors:1},{sensorLosses:1},{thermalFlags:1},{gfxErrors:1}]){
    const changed={...accepted,values:{...accepted.values,...invalid}};
    assert(!validCycle(changed),JSON.stringify(invalid));
    assert.equal(assessCondition(changed).score,null);
  }
  const short=Array.from({length:600},(_,i)=>({phase:"render",sec:360+i,temp:62,load:i%2?61:4.22,mhz:900}));
  const readings=measuredLoadTimes(short,2,proof,1200);
  assert.equal(readings.dxProfileSec,0);
  assert(!validCycle({...accepted,values:{...accepted.values,...readings,dxLoad:32.61}}));
  const graph=gpuMeasuredGraphs([{sec:810,phase:"render",mhz:900,temp:65.5},{sec:870,phase:"render",mhz:950.5,temp:61}],2700,proof);
  assert.equal(graph.mhzBin0,900+950*8192);
  assert.equal(graph.tBin2,66*256+61*256**2);

  // Scheduler diagnostics must survive the handoff but never count as
  // evidence of measured GPU utilization or a verified stress duration.
  const diagnostic={dxDutyAvg:.85,dxRiseCuts:4,dxHeatHolds:5,dxReserveSamples:6,dxPendingSec:510.4,
    dxFlowVersion:1,dxCalReady:1,dxCalLoad:91,dxCalIterations:96,dxCalBatch:2,dxCalLatencyMs:28.5,
    vramRequiredMiB:1024,vramProbeMiB:1344,vramPlannedMiB:1344,
    dxLoadPeak:99,dxPauseEvents:11,dxSensorGapSamples:0,dxLimitedSamples:0};
  const warm={...proof,...diagnostic,dxWarmupSec:60,dxWarmupDraws:60,dxWarmupReady:1,dxWidth:2560,dxHeight:1440,
    dxPixels:600*2560*1440,tempSamples:1260,minute21:42};
  const job=issue("gpu");
  await page.accept(await fixture(job,"completed",warm,1200,1));
  const warmed=JSON.parse(rows.get(job.id).data).hardwareCheck;
  assert.equal(warmed.elapsed,1260);
  for(const [key,value] of Object.entries(diagnostic))assert.equal(warmed.values[key],value,key);
  const belowThreshold={...warmed,values:{...warmed.values,dxLoad:16,dxProfileSec:0,dxProfileLongestSec:0,dxTargetSec:0}};
  assert(!validCycle(belowThreshold));
  assert.equal(assessCondition(belowThreshold).score,null);
  assert.equal(assessCondition(warmed).grade,"A");
  assert(validCycle({...warmed,values:{...warmed.values,dxCalLoad:14,dxCalReady:0,dxWarmupReady:0}}));
  // A probe cannot replace verified passes. Only dedicated GPUs with
  // a known total over 16 GiB qualify for the extended allocation.
  const withBuffer=(total,n,extra={})=>({...warmed,values:{...warmed.values,
    vramTotalMiB:total,vramCheckedMiB:n,vramBufferMiB:n,vramSegments:n/16,
    vramHostWords:24*(n/16)*256,vramCoveragePct:Math.floor(n*10000/total)/100,...extra}});
  const measured=(n,total,budget,extra={})=>withBuffer(total,n,{
    vramStepMiB:1,vramPlannedMiB:n,vramProbeMiB:n,videoBudgetMiB:budget,
    vramRequestedMiB:Math.ceil(.8*budget),vramBudgetCoveragePct:Math.floor(n*10000/budget)/100,
    vramSegments:Math.ceil(n/16),vramHostWords:24*Math.ceil(n/16)*256,...extra
  });
  assert(validCycle(measured(1354,2048,1691.4)));
  const sample=measured(1354,2048,1691.4,{dxPeakC:90,glPeakC:88,computePeakC:88});
  sample.peaks={...sample.peaks,temp:88};
  assert.equal(peakTemperature(sample),90);
  assert.equal(new Map(evidence(sample).main).get("Пик температуры"),"90 °C");
  assert.equal(peakTemperature({...sample,kind:"cpu"}),88);
  assert(validCycle(measured(19661,24576,24576)));
  for(const delta of [{vramBudgetCoveragePct:99},{vramRequestedMiB:1800},{vramStepMiB:0},{vramSegments:84},{vramSegments:86},{vramProbeMiB:1344},
     {vramWarmRounds:11},{vramInitialRounds:0},{vramErrors:1},{videoBudgetMiB:1500},
     {vramCheckedMiB:1353},{vramHostWords:24*84*256},{gpuShared:1}]){
    assert(!validCycle(measured(1354,2048,1691.4,delta)),JSON.stringify(delta));
  }
  assert(validCycle(withBuffer(24576,12288)));
  assert(validCycle(withBuffer(32768,16384)));
  for(const sample of [withBuffer(2048,816),withBuffer(16384,8208),withBuffer(32768,16400),
    withBuffer(24576,12272),withBuffer(undefined,12288),withBuffer(24576,12288,{gpuShared:1}),
    withBuffer(32768,16384,{vramSegments:512}),withBuffer(32768,16384,{vramErrors:1})]){
    assert(!validCycle(sample));
    assert.equal(assessCondition(sample).score,null);
  }
  assert(!validCycle({...warmed,elapsed:1200}));
  for(const invalid of [{dxWarmupSec:60.01},{dxWarmupSec:-1},{dxWarmupSec:59.999},
    {dxWarmupDraws:-1},{dxWarmupReady:2},{dxObservedSec:600.01}]){
    assert(!validCycle({...warmed,values:{...warmed.values,...invalid}}));
  }
  const render=sec=>({phase:"render",sec,load:95});
  const window=measuredLoadTimes([419,420,421,1019,1020,1021].map(render),2,warm,1200);
  assert.equal(window.dxProfileSec,2);
  assert.equal(window.dxHighSec,2);
  assert.equal(window.dxProfileLongestSec,1);
  assert.equal(measuredLoadTimes([418,421].map(render),2,warm,1200).dxObservedSec,0);
  const shifted=gpuMeasuredGraphs([
    {sec:869.5,phase:"gpuWarmup",load:100,mhz:1500,temp:69},
    {sec:870,phase:"render",load:77,mhz:900,temp:65.5},
    {sec:930,phase:"render",load:80,mhz:950.5,temp:61},
    {sec:2759,phase:"bench",temp:48}
  ],2700,warm);
  assert.equal(shifted.mhzBin0,900+950*8192);
  assert.equal(shifted.tBin7,48*256**3);
  assert.deepEqual(renderMinutes({values:shifted,seconds:2700}).slice(0,2),[77,80]);
  // The local JSON path must reject an early start and a lost sensor, even
  // with otherwise plausible summary counters and a successful final state.
  const draft=issue("gpu"),raw=await fixture(draft,"completed",warm,1200,1,true);
  raw.plan={...raw.plan,gpuMode:2,renderWidth:2560};
  raw.started=new Date(+raw.finished-1260000);
  raw.samples=Array.from({length:1261},(_,sec)=>{
    const phase=!sec?"idle":sec<120?"vram":sec<360?"stress":sec<420?"gpuWarmup":sec<1020?"render":sec<1140?"warmVram":"bench";
    return {phase,sec,temp:42,load:phase==="gpuWarmup"?100:78,mhz:910};
  });
  const attach=samples=>page.importLocal(draft.id,new Blob([JSON.stringify({...raw,samples})]));
  const leading=sec=>raw.samples.map(s=>s.sec===420?{...s,sec}:s);
  const checkClock=samples=>validGpuTimeline(samples,1200,warmed.values,1260);
  assert(checkClock(raw.samples));
  assert(checkClock(leading(419.990)));
  assert(!checkClock(leading(419.989)));
  assert(!checkClock(leading(419.990).map(s=>s.sec===421?{...s,sec:419.992}:s)));
  assert(!checkClock(raw.samples.map(s=>s.sec===1020?{...s,sec:1019.992}:s)));
  const edge=measuredLoadTimes([419.990,421,422].map(render),2,warm,1200);
  assert.equal(edge.dxObservedSec,2);
  assert.equal(edge.dxProfileSec,2);
  assert.equal(edge.dxHighSec,2);
  await assert.rejects(attach(leading(419.989)));
  for(const change of [{temp:null},{temp:70},{phase:"render"},{sec:396}]){
    await assert.rejects(attach(raw.samples.map(s=>s.sec===400?{...s,...change}:s)));
  }
  globalThis.confirm=()=>true;
  await attach(leading(419.990));
  const imported=JSON.parse(rows.get(draft.id).data).hardwareCheck;
  assert.deepEqual(renderMinutes(imported),Array(10).fill(78));
  assert.equal(imported.values.dxProfileSec,599);
  assert.equal(imported.values.dxHighSec,0);
}
