import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {generateKeyPairSync,sign,randomUUID,randomBytes} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {boardFields,boardFamilies,validBoardEvidence,validCycle} from "../app/tester-profile.js";
import {boardPorts,boardInventory} from "../app/board-evidence.js";
import {measurementRows} from "../app/tester-metrics.js";
import {evidence,stageReadings,trustGaps} from "../app/tester-evidence.js";
import {assessCondition,assessLegacyCondition} from "../app/condition.js";
import {bbCardData} from "../app/order-profile.js";
import {bbGuide} from "../app/buyer-guide.js";
import {notebookData,notebookGuide} from "../app/notebook-passport.js";
import {inspection,laptopAdvice,normalizeLaptop} from "../app/laptop.js";
import {testerPages} from "../app/tester-pages.js";
import {resultTokenLimit} from "../app/tab-return.js";
import {hash,ledger} from "../pilot/ledger.mjs";
import {sessionBinding} from "../pilot/device-binding.mjs";

const facts={BIOS:"2.0","Опрошено устройств PnP":"60","Ревизия":"A",
  ...Object.fromEntries(boardFields.map(label=>[label+" · устройств","2"]))};
const base={boardObservationSec:300,boardPnpScans:6,boardPnpDevices:60,boardPnpAdded:0,
  boardPnpRemoved:0,boardPnpErrors:0,pnpGroupErrors:0,boardPnpEvents:0,wheaEvents:0};
const inventory={mbFormat:1,mbFirmware:2,mbSecureBoot:0,mbTpmVersion:20,mbSmbiosMajor:3,mbSmbiosMinor:2,
  mbSlotRecords:3,mbSlotsAvailable:2,mbSlotsInUse:1,mbConnectorRecords:14,mbExternalConnectors:12,
  mbMemorySlots:4,mbOnboardDevices:3,mbOnboardEnabled:2,mbPciDevices:4,mbUsbControllers:3};
const fixture=(extra={})=>({kind:"mb",version:"0.8.0",v:2,model:"Board A",state:"completed",level:1,
  elapsed:300,seconds:300,errors:0,passes:0,peaks:{},facts,values:{...base,...extra},
  finished:Date.now(),reason:"",missingCount:0,absent:[]});
function marks(entries){
  const out={...inventory,mbPortVersion:1,mbPortCount:entries.length};
  const groups=["Absent","Unavailable","Detected","Passed","Failed","Uncertain"];
  for(const name of groups)out["mbPort"+name]=0;
  for(const [key,n] of entries){
    out["mbPort"+key]=n;
    out["mbPort"+groups[n-1]]++;
  }
  return out;
}
const sample=marks([["UsbA1",1],["UsbC2",2],["M21",3],["Hdmi1",4],["Pcie32",5],["Lan1",6]]);
const advisories={boardPnpErrors:2,mbPnpBlocking:0,mbPnpAdvisories:2,mbPnpCode24:1,mbPnpCode28:1};
const many=n=>marks(Array.from({length:n},(_,i)=>[boardFamilies[Math.floor(i/32)]+(1+i%32),5]));

test("Validate independent inventory, full manual schema and legacy reports",()=>{
  for(const values of [{},{mbFormat:0},inventory,marks([]),sample,many(64),marks(boardFamilies.map(f=>[f+"1",4]))])
    assert.ok(validCycle(fixture(values)));
  assert.ok(!validCycle(fixture(many(65))));
  for(const key of Object.keys(sample).filter(k=>k.startsWith("mbPort")||k==="mbFormat")){
    const r=fixture(sample);delete r.values[key];
    assert.equal(validBoardEvidence(r),false,key);
  }
  for(const change of [{mbFormat:-1},{mbFormat:3},{mbFirmware:0},{mbTpmVersion:2},{mbSecureBoot:1.5},
    {mbSlotsAvailable:3},{mbExternalConnectors:15},{mbOnboardEnabled:4},{mbSmbiosMajor:256},
    {mbPortVersion:2},{mbPortFailed:0},{mbPortPassed:0},{mbPortDetected:2},{mbPortUncertain:0},
    {mbPortCount:5},{mbPortPcie32:4},{mbPortPcie32:"5"},{mbPortPcie32:7},{mbPortPcie32:0},{mbPortPcie32:4.5}])
    assert.equal(validCycle(fixture({...sample,...change})),false,JSON.stringify(change));
  for(const key of ["UsbA01","UsbA0","UsbA33","USB1","Unknown1","UsbA1 ","UsbA1\n","Usba2","Hdmi-1"]){
    assert.equal(validCycle(fixture(marks([[key,4]]))),false,key);
  }
  assert.ok(!validBoardEvidence({...fixture(sample),kind:"cpu"}));
  assert.ok(!validBoardEvidence(fixture({mbPortFailed:1})));
});

test("Only repeated manual faults affect either grade. Automated evidence gates are unchanged",()=>{
  for(const score of [assessLegacyCondition,assessCondition]){
    const start=score(fixture()).score;
    assert.equal(start,score===assessCondition?100:85);
    for(const n of [1,2,3,4,6])assert.equal(score(fixture(marks([["UsbC1",n]]))).score,start);
    for(const count of [0,1,2,4,5,6,64])assert.equal(score(fixture(many(count))).score,start-Math.min(50,count*10));
    for(const key of ["wheaEvents","boardPnpErrors","boardPnpEvents","pnpGroupErrors"])
      assert.equal(score(fixture({...sample,[key]:1})).score,null,key);
  }
});

test("A complete notebook counts a detailed fault once and keeps the separate manual cap",()=>{
  const finished=Date.now(),started=finished-5000000,id=randomUUID();
  const manual=Object.fromEntries(Object.keys(inspection).map(k=>[k,"ok"]));
  const stage=(kind,seconds,values,facts={},passes=16)=>({...fixture(),kind,model:kind,seconds,elapsed:seconds,
    peaks:{temp:40},passes,facts,values:{stopC:70,activeSec:seconds*.75,tempSamples:seconds,
      ...Object.fromEntries(Array.from({length:Math.min(30,seconds/60)},(_,i)=>["minute"+(i+1),40])),...values}});
  const other=[
    stage("ssd",300,{stopC:60,smartSamples:2,percentageUsed:0,mediaErrors:0,readErrors:0,readMaxMs:10,
      slowReads:0,readOps:256,readSec:300,readUniqueMiB:256,readIOPS:256/300,readMeanMs:5,readP50Ms:1,
      readP95Ms:4,readP99Ms:5,readCoveragePct:25,sampleMiB:256,sampleReadMiBs:256/300},
      {SMART:"Good","Ёмкость, байт":"1073741824"},256),
    stage("cpu",900,{shaErrors:0,cpuFloatErrors:0,cpuIntegerChecks:256,cpuIntegerErrors:0,cpuFloatChecks:256,
      rampSec:30,stressSec:690,benchSec:180,sha256MiBs:123}),
    stage("ram",1800,{fillSec:864,verifySec:900,ramPatterns:12,ramVerifiedMiB:1024,ramErrors:0,bufferMiB:64}),
    stage("gpu",1200,{integerRuns:3,integerErrors:0,vramErrors:0,computeErrors:0,vramPatterns:12,vramSegments:4,
      vramHostWords:24576,dxFrames:600,dxPixels:138240000,dxWidth:640,dxHeight:360,dxFps:20,dxActiveSec:30,
      dxErrors:0,dxMode:1,vramSec:120,stressSec:240,renderSec:600,warmVramSec:120,benchSec:120,vramRounds:24,
      vramInitialRounds:12,vramWarmRounds:12,vramBufferMiB:64,gpuPreflightErrors:0,checkedGflops:312,
      dxLoad:50,dxObservedSec:540,dxHighSec:0,dxTargetSec:480,dxLongestHighSec:0})
  ];
  function report(details,patch={}){
    let end=started;
    const board=fixture(details.mbPortVersion?{...details,mbFormat:2}:details);
    const stages=[board,...other].map((s,i)=>({...s,severity:"ok",finished:end+=(s.elapsed+(i?120:0))*1000}));
    return normalizeLaptop({schema:"bb-laptop-1",started,finished,stages,complete:true,
      manual:{...manual,ports:"issue",...patch},info:{maker:"Test",model:"Notebook",family:"",online:true,
        batteries:[{design:55,full:55}]}},id);
  }
  const detailed=report(many(1)),result=laptopAdvice(detailed);
  assert.equal(result.score,90);
  assert.ok(result.issues.includes("Разъёмы"));
  assert.equal(result.faults.length,0);
  assert.equal(notebookData({laptopReport:detailed}).rating.score,90);
  assert.equal(laptopAdvice(report(many(2))).score,80);
  assert.equal(laptopAdvice(report(many(1),{screen:"issue"})).score,59);
  assert.equal(laptopAdvice(report({})).score,79);
  assert.equal(laptopAdvice(report(marks([["UsbA1",4]]))).score,79);
  assert.equal(laptopAdvice(report(marks([["UsbA1",2]]),{ports:"unknown"})).score,100);
});

test("Inventory, manual statuses, evidence gaps and ownership of the claims stay separate",()=>{
  const r=fixture(sample),p=boardPorts(r);
  assert.equal(p.failed[0].label,"PCIe № 32");
  assert.match(p.failed[0].text,/вручную|ручной/);
  assert.equal(new Map(boardInventory(r)).get("Версия SMBIOS"),"3.2");
  const rows=new Map(measurementRows(r));
  assert.equal(rows.get("Безопасная загрузка"),"Отключена");
  assert.equal(rows.get("Версия TPM"),"2.0");
  assert.equal(rows.get("Режим загрузки"),"UEFI");
  assert.match(rows.get("M.2 № 1"),/Windows/);
  assert.match(rows.get("USB-C № 2"),/Нечем/);
  assert.match(rows.get("HDMI № 1"),/вручную/);
  const gaps=trustGaps(r).names.join(" ");
  assert.match(gaps,/USB-C/);assert.match(gaps,/M\.2/);assert.match(gaps,/Ethernet/);
  assert.doesNotMatch(gaps,/USB-A|HDMI|PCIe/);
  assert.match(evidence(r).note,/Число записей/);
  assert.ok(stageReadings(r).some(row=>row.error&&row.text.includes("PCIe № 32")));
  const guide=bbGuide({cat:"mb"},r,assessCondition,null,Date.now());
  assert.ok(guide.problems.some(p=>p.level===2&&p.fact.includes("PCIe № 32")));
  const auto=fixture({boardPnpEvents:1});
  assert.equal(boardPorts(auto),null);
  assert.equal(stageReadings(auto).find(s=>s.name==="Разъёмы и функции").error,false);
});

test("A reported failure remains visible on either side of an order, independently of identity",()=>{
  for(const [a,b] of [[fixture(sample),fixture()],[fixture(),fixture(sample)],[fixture(sample),fixture(sample)]]){
    const card=bbCardData(a,b,{comparison:"MATCH"});
    assert.match(card.health,/неисправностях/);
    assert.ok(card.rows.find(r=>r[0]==="PCIe № 32").some(text=>text.includes("ручной")));
    assert.ok(card.groups[0][1].some(row=>row[0]==="M.2 № 1"));
    assert.equal(card.status,"Экземпляр совпадает");
  }
  const left=fixture({...many(64),...advisories});
  const right=fixture(marks(Array.from({length:64},(_,i)=>[boardFamilies[2+Math.floor(i/32)]+(1+i%32),5])));
  const card=bbCardData(left,right,{comparison:"MATCH"});
  assert.ok(card.rows.length<=32);
  const report=JSON.stringify(card.rows);
  for(const p of [...boardPorts(left).failed,...boardPorts(right).failed])assert.ok(report.includes(p.label));
});

test("Only complete peripheral-only PnP evidence for codes 24 and 28 can pass",()=>{
  const good={...marks([]),...advisories};
  const r=fixture(good);
  assert.ok(validCycle(r));
  assert.equal(assessLegacyCondition(r).score,85);
  assert.equal(assessCondition(r).score,100);
  assert.equal(assessCondition(fixture({...good,mbPnpCode28:2})).score,100); // peaks can occur at different polls
  assert.equal(assessCondition(fixture({...sample,...advisories})).score,90);
  assert.ok(!validCycle(fixture(advisories)));
  assert.ok(!validCycle(fixture({boardPnpErrors:2})));
  for(const key of Object.keys(advisories)){
    const report=fixture(good);delete report.values[key];
    assert.equal(validCycle(report),false,key);
  }
  for(const patch of [{boardPnpErrors:1},{mbPnpBlocking:1},{mbPnpCode28:0},{mbPnpCode24:3},{mbPnpCode24:-1},
    {mbPnpAdvisories:1},{mbPnpCode28:1.5},{mbPnpCode31:2},{pnpGroupErrors:1},{wheaEvents:1},{boardPnpEvents:1}]){
    const report=fixture({...good,...patch});
    assert.equal(validCycle(report),false,JSON.stringify(patch));
    assert.equal(assessCondition(report).score,null,JSON.stringify(patch));
  }
  assert.match(stageReadings(r).find(s=>s.name==="Периферия и драйверы").text,/код 24.*код 28/);
  assert.equal(stageReadings(r).some(s=>s.error),false);
  assert.match(bbCardData(fixture(),r,{comparison:"MATCH"}).health,/периферии/);
  const advice=bbGuide({cat:"mb"},r,assessCondition,null,Date.now());
  assert.ok(advice.problems.some(p=>p.fact.includes("периферии")));
  const book={laptopReport:{stages:[{...r,severity:"warning"}],started:r.finished-300000,finished:r.finished,complete:true,
    manual:Object.fromEntries(Object.keys(inspection).map(k=>[k,"ok"])),info:{maker:"Test",model:"Notebook",batteries:[{design:55,full:55}]}}};
  assert.equal(notebookData(book).rating.score,100);
  assert.ok(notebookGuide(book).problems.some(p=>p.fact.includes("код 24")));
});

test("Pages accepts the enlarged encrypted summary and rejects malformed marks before JSON filtering",async t=>{
  assert.equal(resultTokenLimit("mb"),8040);
  assert.equal(resultTokenLimit("cpu"),1760);
  const id=randomUUID(),short=id.replaceAll("-",""),key=randomBytes(32);
  const row={id,state:"draft",created:Date.now(),data:JSON.stringify({name:"Board A",cat:"mb"})};
  const job=JSON.stringify({id,kind:"mb",issued:row.created,created:row.created,key:key.toString("hex")});
  const previous=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:()=>job,removeItem(){}}});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,"localStorage",previous);else delete globalThis.localStorage});
  const page=testerPages({refresh(){},locked:fn=>fn(),one:()=>row,persist(){},run:(_,args)=>row.data=args[0]});
  const r=fixture({...many(64),...advisories,...Object.fromEntries(Array.from({length:64},(_,i)=>["extra"+i,i]))});
  async function packet(x){
    const aes=await crypto.subtle.importKey("raw",key,"AES-GCM",false,["encrypt"]);
    const iv=randomBytes(12);
    const result=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:Buffer.from("bb1/"+short+"/mb")},aes,Buffer.from(JSON.stringify(x)));
    return "#bb-result/"+short+"."+Buffer.concat([iv,Buffer.from(result)]).toString("base64url");
  }
  const url=await packet(r);
  assert.ok(url.length>1900&&url.length<8040);
  await assert.rejects(page.accept(await packet({...r,state:"incomplete",values:{...r.values,mbPortFailed:0}})),/разъёмах/);
  await assert.rejects(page.accept(await packet({...r,values:{...r.values,...Object.fromEntries(Array.from({length:257},(_,i)=>["n"+i,1]))}})));
  assert.equal(await page.accept(url),id);
  assert.equal(JSON.parse(row.data).hardwareCheck.values.mbPortFailed,64);
  const x={...r,plan:{kind:"mb",level:1,seconds:300},started:new Date(r.finished-300000).toISOString(),
    finished:new Date(r.finished).toISOString(),missing:[],samples:[],results:{...r.values,mbPortUsbA1:"5"}};
  await assert.rejects(page.importLocal(id,new Blob([JSON.stringify(x)])),/разъёмах/);
  globalThis.confirm=()=>true;
  t.after(()=>{delete globalThis.confirm});
  const raw={...x,results:r.values};
  assert.equal(await page.importLocal(id,new Blob([JSON.stringify(raw)])),true);
  const imported=JSON.parse(row.data).hardwareCheck;
  assert.equal(imported.imported,true);
  assert.equal(imported.signed,false);
  assert.equal(assessCondition(imported).score,50);
});

test("Signed session checks individual marks before accepting a completed motherboard report",t=>{
  const db=new DatabaseSync(":memory:");t.after(()=>db.close());
  const migrations=new URL("../drizzle/",import.meta.url);
  for(const file of readdirSync(migrations).filter(f=>/^\d+_.*\.sql$/.test(f)).sort())
    db.exec(readFileSync(new URL(file,migrations),"utf8"));
  const keys=()=>generateKeyPairSync("ec",{namedCurve:"prime256v1"});
  const start=Date.now(),pair=keys(),ref=randomUUID(),actor="seller";
  let now=start;
  const authority=ledger(db,keys().privateKey,()=>now);
  db.prepare("INSERT INTO lots(id,seller,data,state,created) VALUES(?,?,?,?,?)").run(ref,actor,JSON.stringify({name:"Board A",cat:"mb"}),"draft",start);
  const {ticket}=authority.issue(actor,{ref,purpose:"sale"});
  const publicKey=pair.publicKey.export({format:"der",type:"spki"}).toString("base64");
  const {job,challenge}=authority.claim({ticket,publicKey,deviceProof:1});
  const packet=data=>{
    const input=Buffer.from(JSON.stringify({job,...data}));
    return {payload:input.toString("base64"),signature:sign("sha256",input,{key:pair.privateKey,dsaEncoding:"ieee-p1363"}).toString("base64")};
  };
  const first={plan:{kind:"mb",level:1,seconds:300,write:false},model:"Board A",vendor:"Test",unitHash:hash("unit"),facts};
  const unitBinding=sessionBinding(challenge,first),samples=[];
  let seq=0,nonce=challenge;
  for(let sec=0;sec<=300;sec+=15){
    now=start+sec*1000;
    const row={sec,phase:"pnp"};samples.push(row);
    nonce=authority.receive(packet({seq:seq++,nonce,binding:hash("checkpoint"),unitBinding,samples:[row]}),true).nonce;
  }
  const submit=results=>authority.receive(packet({challenge,seq,last:nonce,report:{
    ...first,version:"0.8.0",state:"completed",errors:0,passes:0,elapsed:300,results,samples,
    reason:"",missing:[],configuration:hash("configuration"),snapshot:hash("snapshot"),
    started:new Date(start).toISOString(),finished:new Date(now).toISOString()}}),false);
  assert.throws(()=>submit({...base,...sample,mbPortFailed:0}),{status:400});
  assert.throws(()=>submit({...base,...sample,...advisories,mbPnpBlocking:1}),{status:400});
  assert.throws(()=>submit({...base,...sample,...advisories,mbPnpCode28:0}),{status:400});
  const {id}=submit({...base,...sample,...advisories});
  const {summary}=authority.read(id).a;
  assert.ok(summary.sessionBound);
  assert.equal(summary.values.mbPortPcie32,5);
  assert.equal(summary.values.boardPnpErrors,2);
  assert.equal(summary.condition.score,90);
});
