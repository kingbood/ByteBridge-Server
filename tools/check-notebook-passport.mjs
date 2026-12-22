// Local profile and authenticated handoff checks. No device or network access.
import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHmac,randomUUID} from "node:crypto";
import {handleRequest} from "../app/api/service.js";
import {open} from "../pilot/store.mjs";
import {inspection,normalizeLaptop,laptopAdvice,stagePlan} from "../app/laptop.js";
import {notebookData,notebookGuide} from "../app/notebook-passport.js";
import {bindNotebook,exportKey} from "../app/notebook-identity.js";
import {bbLevelDurations,boardFields,currentTester,validCycle} from "../app/tester-profile.js";

const id=randomUUID(),ticket=id.replaceAll("-",""),now=Date.now();
const serial="0123456789abcdef".repeat(4);
const manual=Object.fromEntries(Object.keys(inspection).map(k=>[k,"ok"]));
const info={maker:"Lenovo",model:"20L5",family:"ThinkPad T480",online:true,
  fingerprint:serial,batteries:[{design:40000,full:37000}]};
const battery={...info.batteries[0],cycles:233,remaining:18500,percent:50,voltage:11750,
  rate:-8150,charging:false,discharging:true};
const devices={camera:1,keyboard:2,touchpad:null,wifi:1,bluetooth:0,audio:2,battery:1,screen:1,ssd:2,hdd:0};
const inspectionTests={colors:5,keys:67,clicks:2,movement:1,audio:1};
const base=()=>structuredClone({schema:"bb-laptop-basic-1",ticket,started:now-60000,finished:now,complete:false,
  manual,info,inventory:{Процессор:"CPU"},stages:[]});
const normalize=r=>normalizeLaptop(r,id,now);
const card=r=>notebookData({laptopReport:normalize(r)});
const extend=r=>structuredClone({...r,inspectionTests,info:{...r.info,batteries:[battery],devices}});

function full(level=1,disk="ssd"){
 const report={...base(),schema:"bb-laptop-1",complete:true,started:now-22000000};
 let clock=report.started;
 const seconds=k=>bbLevelDurations[k][level-1];
 function add(kind,values,facts={},passes=16,extra=0){
  const n=seconds(kind);
  const stage={v:2,version:currentTester,kind,model:kind,level,seconds:n,state:"completed",severity:"ok",
   errors:0,passes,elapsed:n+(values.dxWarmupSec||0),missingCount:0,peaks:kind==="mb"?{}:{temp:40},facts,
   values:{stopC:70,activeSec:n*.75,tempSamples:n,
    ...Object.fromEntries(Array.from({length:Math.min(30,n/60)},(_,i)=>["minute"+(i+1),40])),...values}};
  stage.finished=clock+=(stage.elapsed+extra+(report.stages.length?120:0))*1000;
  assert.ok(validCycle(stage),kind+" level "+level);
  report.stages.push(stage);
 }
 add("mb",{mbFormat:2,boardObservationSec:seconds("mb"),boardPnpScans:level===1?6:41,
    boardPnpDevices:60,boardPnpAdded:0,boardPnpRemoved:0,boardPnpErrors:0,pnpGroupErrors:0,
    boardPnpEvents:0,wheaEvents:0},{BIOS:"2.0","Опрошено устройств PnP":"60",
    ...Object.fromEntries(boardFields.map(label=>[label+" · устройств","2"]))},0);
 for(const kind of disk==="both"?["ssd","hdd"]:[disk]){
  const n=seconds(kind);
  add(kind,{stopC:kind==="ssd"?60:48,smartSamples:n,readOps:256,readErrors:0,readMaxMs:10,slowReads:0,
   readSec:n,readUniqueMiB:256,readIOPS:256/n,readMeanMs:5,readP50Ms:1,readP95Ms:4,readP99Ms:5,
   readCoveragePct:25,sampleMiB:256,sampleReadMiBs:256/n,
   ...kind==="ssd"?{percentageUsed:0,mediaErrors:0}:{pending:0,reallocated:0}},
   {SMART:"Good","Ёмкость, байт":"1073741824"},256);
 }
 add("cpu",{shaErrors:0,cpuFloatErrors:0,cpuIntegerChecks:256,cpuIntegerErrors:0,cpuFloatChecks:256,
   rampSec:30,stressSec:seconds("cpu")*.8-30,benchSec:seconds("cpu")*.2,sha256MiBs:123,
   cpuEngine:2,workers:4,cpuPeakWorkers:4,cpuLowBatches:12,cpuHighBatches:12,cpuMixedMiB:1,cpuMixedChecks:100,
   cpuLogicalTotal:4,cpuLogicalTested:4,cpuPhysicalTotal:2,cpuPhysicalTested:2,cpuCoreAvailable:1,
   cpuCoreComplete:1,cpuCoreErrors:0,cpuCacheL1Checks:100,cpuCacheL2Checks:50,cpuCacheL3Checks:30});
 const hold=level===1?10:30;
 add("ram",{fillSec:seconds("ram")*.48,verifySec:seconds("ram")*.50,ramPatterns:12,ramVerifiedMiB:25600,
   ramErrors:0,bufferMiB:1600,ramProof:1,ramEngine:2,ramStage:6,ramWorkers:2,ramThreadLimit:4,
   ramControllerDone:1,ramRetentionDone:1,ramControllerMiB:1600,ramRetentionMiB:1600,ramHoldSec:hold,
   ramHoldTargetSec:hold,ramInversions:16,ramRestoredMiB:12800,ramCompletedPatterns:12,ramMinMiB:400,commitMinMiB:1000,
   availableRamMiB:2000,availableCommitMiB:3000,ramCoveragePct:80,ramTargetMiB:1600,ramCheckedMiB:1600,ramLimit:0});
 const g=seconds("gpu"),t=g/2;
 add("gpu",{integerRuns:3,integerErrors:0,vramErrors:0,computeErrors:0,vramPatterns:12,vramSegments:8,
   vramHostWords:49152,dxFrames:600,dxPixels:138240000,dxWidth:640,dxHeight:360,dxFps:20,dxActiveSec:30,
   dxErrors:0,dxMode:2,vramSec:g*.1,stressSec:g*.2,renderSec:t,warmVramSec:g*.1,benchSec:g*.1,vramRounds:24,
   vramInitialRounds:12,vramWarmRounds:12,vramBufferMiB:128,gpuPreflightErrors:0,checkedGflops:312,
   gpuProof:1,gpuShared:1,vramCheckedMiB:128,vramInitialCheckedMiB:128,vramWarmCheckedMiB:128,
   dxLoad:99,dxObservedSec:t-1,dxTargetSec:0,dxLongestHighSec:t-1,dxHighSec:t-1,
   dxProfileSec:t-1,dxProfileLongestSec:t-1,sceneFrames:1200,sceneAvg:1200/t,
   gfxVersion:1,gfxSec:30,gfxPairs:600,gfxFps:40,gfxErrors:0,gfxIterations:96,
   dualApi:1,glSec:600,glFrames:946,glVerified:1,glErrors:0,glObservedSec:599.77,glHighSec:599.77,
   glLongestHighSec:501.57,glLoad:99.99,glFps:3.15,glPeakC:78,glStopC:100,stopC:100,computeStopC:73,dxStopC:100,
   glExtensionSec:607,gpuRestSec:60,gpuRestPlanSec:60,dxWarmupSec:16.75,dxWarmupReady:1,
   hotspotStopC:81,vramStopC:77},{},16,667);
 return report;
}

test("No-load, Basic and Standard preserve public optional data without modifying scores",()=>{
 for(const r of [base(),full(),full(2,"hdd"),full(2,"both")]){
  const raw=extend(r),stored=normalize(raw);
  assert.deepEqual(stored.info.batteries,[battery]);
  assert.deepEqual(stored.info.devices,devices);
  assert.deepEqual(stored.inspectionTests,inspectionTests);
  assert.deepEqual(normalize(stored),stored);
  const data=card(raw);
  assert.equal(card(r).rating.score,data.rating.score);
  assert.equal(data.header.level,r.complete?r.stages[0].level:null);
  assert.ok(data.panels.devices.some(([label,text])=>label==="Тачпады"&&text==="Нет данных"));
  assert.ok(data.panels.devices.some(([label,text])=>label==="Адаптеры Bluetooth"&&text==="Windows не обнаружила"));
  assert.ok(data.panels.battery.some(([label,text])=>label==="Заряд при опросе"&&text==="50 %"));
  assert.ok(data.panels.battery.some(([label,text])=>label==="Состояние"&&text==="Разряжается"));
  assert.ok(data.panels.manual.some(([label,text])=>label==="Разные клавиши"&&text==="67"));
  assert.deepEqual(data.rows.find(([k])=>k==="Осмотр продавцом"),card(r).rows.find(([k])=>k==="Осмотр продавцом"));
 }
});

test("Incomplete, zero and unavailable readings do not declare a passed test",()=>{
 const r=base();
 r.manual.keyboard="unknown";
 r.info.devices={camera:null,keyboard:0};
 r.inspectionTests={keys:15,audio:0,movement:0};
 Object.assign(r.info.batteries[0],{cycles:0,rate:null,charging:null,remaining:0,percent:0});
 const d=card(r);
 assert.equal(d.rating.score,null);
 assert.equal(d.panels.manual.find(([k])=>k==="Клавиши")[1],"Не проверено");
 assert.ok(!d.panels.manual.some(([k])=>k==="Запуск звуковых каналов"||k==="Движение указателя"));
 assert.match(d.panels.battery.find(([k])=>k==="Циклы зарядки")[1],/Нет/);
 assert.equal(d.panels.battery.find(([k])=>k==="Заряд при опросе")[1],"0 %");
 assert.ok(!d.panels.all.some(([k])=>k==="Уровень"));
});

test("Counters reject malformed, inconsistent or non-numeric data from either schema",()=>{
 for(const raw of [base(),full()]){
  const r=extend(raw);
  for(const delta of [{cycles:-1},{cycles:1000001},{remaining:-1},{remaining:37001},{percent:101},
   {voltage:0},{voltage:100001},{rate:-500001},{charging:1},{charging:true},{discharging:"false"},
   {rate:1},{percent:65},{percent:.5}]){
   assert.throws(()=>normalize({...r,info:{...r.info,batteries:[{...battery,...delta}]}}),JSON.stringify(delta));
  }
  for(const bad of [{camera:-1},{ssd:256},{screen:true},{wifi:.5},[],"invalid"])
   assert.throws(()=>normalize({...r,info:{...r.info,devices:bad}}));
  for(const bad of [{keys:161},{colors:6},{movement:2},{audio:3},{keys:null},{clicks:-1},{clicks:2.1},{accepted:1},[]])
   assert.throws(()=>normalize({...r,inspectionTests:bad}));
  const known=normalize({...r,info:{...r.info,devices:{...devices,serial:"private"}}});
  assert.ok(!Object.hasOwn(known.info.devices,"serial"));
 }
});

test("The full timeline includes GPU warm-up once, OpenGL, rest and inter-device pauses",()=>{
 for(const level of [1,2]){
  const r=full(level),d=card(r);
  assert.equal(d.header.seconds,r.stages.reduce((s,n)=>s+n.seconds,0)+660+(r.stages.length-1)*120);
  assert.equal(stagePlan(r.stages.at(-1)),(level===1?1200:2700)+660);
  assert.equal(d.rows.find(([k])=>k==="Пик GPU")[1],"78 °C");
  assert.match(d.panels.gpu.find(([k])=>k==="Подлинность VBIOS")[1],/не подтверждена/);
  const tamper=change=>{const x=structuredClone(r);change(x.stages.at(-1),x.stages);assert.throws(()=>normalize(x))};
  tamper(gpu=>gpu.finished-=60000);
  tamper(gpu=>gpu.finished-=607000);
  tamper(gpu=>gpu.peaks.hotspot=81);
  tamper(gpu=>gpu.values.vramWarmCheckedMiB=64);
  tamper(gpu=>gpu.values.vbiosReferenceMatch=1);
  tamper((_,stages)=>stages[0].level=0);
  tamper((_,stages)=>stages[1].values.readSec=59);
  tamper((_,stages)=>stages[2].values.cpuHighBatches=0);
  tamper((_,stages)=>stages[3].values.ramHoldSec=5);
  tamper((_,stages)=>stages[3].level=3);
 }
});

test("The 80% class threshold uses capacity and never the current charge or rounding",()=>{
 const r=full();
 assert.notEqual(card(r).rating.grade,null);
 r.info.batteries=[{design:10000,full:7999,percent:100}];
 assert.equal(card(r).rating.grade,null);
 assert.equal(laptopAdvice(r).battery[0],79.99);
 r.info.batteries=[{design:10000,full:8000,percent:0}];
 assert.notEqual(card(r).rating.grade,null);
 r.info.batteries.push({design:10000,full:7999});
 assert.equal(card(r).rating.grade,null);
 assert.equal(notebookData({laptopReport:r,invalidSignature:true}),null);
 assert.equal(notebookGuide({laptopReport:r,invalidSignature:true}).tone,"bad");
});

test("The original authenticated packet binds the same chassis and optional observations",async()=>{
 const secret="49".repeat(32);
 const key=Buffer.from(await exportKey(id,secret),"hex");
 const packet=r=>{
  const payload=Buffer.from(JSON.stringify(r));
  return {schema:"bb-nb-export-1",payload:payload.toString("base64"),mac:createHmac("sha256",key).update(payload).digest("hex")};
 };
 const draft={name:"Lenovo ThinkPad T480"};
 const call=data=>bindNotebook(draft,data,id,now,false,normalizeLaptop,false,{secret,issued:now-23000000});
 const first=extend(base()),last=extend(full(2));
 first.started=now-23000000;first.finished=now-22500000;
 await call(packet(first));
 const changed=structuredClone(last);
 changed.inspectionTests.keys++;
 await assert.rejects(call({...packet(last),payload:packet(changed).payload}));
 changed.info.fingerprint="fedcba9876543210".repeat(4);
 await assert.rejects(call(packet(changed)));
 assert.equal(draft.laptopReport.complete,false);
 await call(packet(last));
 assert.equal(draft.laptopReport.complete,true);
 assert.deepEqual(draft.laptopReport.inspectionTests,inspectionTests);
 assert.equal(draft.laptopReport.info.batteries[0].rate,-8150);
 assert.ok(draft.laptopReport.stages.every(s=>!s.signed));
});

test("Pilot verifies the signed chassis report, challenge and result before confirming the order",async t=>{
 const dir=mkdtempSync(join(tmpdir(),"bb-nb-order-"));
 const {db,authority,DB}=open(dir);
 t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})});
 const request=async(actor,type,id,data={},expected=200)=>{
  const res=await handleRequest(new Request("https://localhost/api",type?{method:"POST",
    headers:{"content-type":"application/json"},body:JSON.stringify({id,type,...data})}:{}),
    {BB_PILOT:authority,DB},{userId:actor});
  const body=await res.json();
  assert.equal(res.status,expected,type+" "+JSON.stringify(body.error||""));
  return body;
 };
 const created=await request("seller","create",null,{cat:"laptop",name:"Lenovo ThinkPad T480",
   beginLaptop:true,city:"Москва",price:25000});
 const lot=created.next,ticket=lot.replaceAll("-","");
 const packet=async(raw,secret)=>{
  const payload=Buffer.from(JSON.stringify({...raw,ticket})),key=Buffer.from(await exportKey(lot,secret),"hex");
  return {schema:"bb-nb-export-1",payload:payload.toString("base64"),mac:createHmac("sha256",key).update(payload).digest("hex")};
 };
 const r=extend(full(2,"both"));
 db.prepare("UPDATE notebook_tokens SET issued=?").run(r.started-100);
 await request("seller","attachLaptop",lot,{report:await packet(r,created.session.secret)});
 await request("seller","publish",lot);
 const sale=(await request("buyer")).lots[0];
 assert.ok(sale.notebookBound&&sale.laptopReport.complete&&sale.grade);
 assert.deepEqual(sale.laptopReport.inspectionTests,inspectionTests);
 assert.ok(!JSON.stringify(sale).includes(serial));
 const original=db.prepare("SELECT data FROM lots WHERE id=?").get(lot).data;
 const changed=JSON.parse(original);
 changed.laptopReport.info.batteries[0].cycles++;
 db.prepare("UPDATE lots SET data=? WHERE id=?").run(JSON.stringify(changed),lot);
 const tampered=(await request("buyer")).lots[0];
 assert.equal(tampered.invalidSignature,true);
 assert.equal(tampered.grade,null);
 assert.equal(tampered.laptopReport,undefined);
 await request("buyer","buy",lot,{},400);
 db.prepare("UPDATE lots SET data=? WHERE id=?").run(original,lot);
 const order=(await request("buyer","buy",lot)).next;
 await request("buyer","receive",order);
 const read=()=>db.prepare("SELECT * FROM order_passports WHERE orderId=?").get(order);
 const replace=data=>db.prepare("UPDATE order_passports SET buyerReport=? WHERE orderId=?").run(JSON.stringify(data),order);
 const begin=async()=>{
  const secret=(await request("buyer","beginNotebookOrder",order)).session.secret;
  return {secret,report:await packet({schema:"bb-nb-match-1",info,finished:Date.now()},secret)};
 };
 const first=await begin();
 replace({...JSON.parse(read().buyerReport),started:Date.now()-4000});
 await request("buyer","finishNotebookOrder",order,first,400);
 const next=await begin();
 const completed=(await request("buyer","finishNotebookOrder",order,next)).orders[0].notebookCheck;
 assert.ok(completed.signed&&completed.comparison==="MATCH"&&!completed.orderSeal);
 const proof=JSON.parse(read().buyerReport),confirm={confirm:true,reportId:completed.id};
 const row=db.prepare("SELECT * FROM orders WHERE id=?").get(order);
 assert.ok(authority.validNotebookOrder(row,read().saleRef,proof));
 for(const change of [{id:randomUUID()},{buyer:"other"},{lot:randomUUID()}])
  assert.equal(authority.validNotebookOrder({...row,...change},read().saleRef,proof),false);
 const ref=read().saleRef,other=JSON.stringify({...JSON.parse(ref),name:"Other"});
 assert.equal(authority.validNotebookOrder(row,other,proof),false);
 db.prepare("UPDATE order_passports SET saleRef=? WHERE orderId=?").run(other,order);
 await request("buyer","beginNotebookOrder",order,{},400);
 await request("buyer","check",order,confirm,400);
 db.prepare("UPDATE order_passports SET saleRef=? WHERE orderId=?").run(ref,order);
 for(const change of [{finished:proof.finished-1},{orderSeal:undefined}]){
  replace({...proof,...change});
  const o=(await request("buyer")).orders[0];
  assert.ok(o.notebookCheckUnverified&&!o.notebookCheck);
  await request("buyer","check",order,confirm,400);
 }
 const last=(await request("buyer","finishNotebookOrder",order,await begin())).orders[0].notebookCheck;
 await request("buyer","check",order,confirm,400);
 await request("buyer","check",order,{confirm:true,reportId:last.id});
 replace({...proof,orderSeal:undefined});
 const legacy=(await request("buyer")).orders[0];
 assert.equal(legacy.state,"done");
 assert.ok(legacy.notebookCheckUnverified);
});
