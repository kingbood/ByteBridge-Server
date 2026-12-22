// Run with node --test tools/check-trust.mjs. Fixtures are in memory.
import assert from "node:assert/strict";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {generateKeyPairSync,sign,randomUUID} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {hash,ledger} from "../pilot/ledger.mjs";
import {sessionBinding} from "../pilot/device-binding.mjs";
import {firmwareLookup} from "../pilot/firmware.mjs";
import {compare,hasUnit} from "../app/identity.js";
import {firmwareStatus,validFirmware,cleanFirmwareFacts} from "../app/firmware.js";
import {trustGaps} from "../app/tester-evidence.js";

const pci="VEN_1002&DEV_67DF&SUBSYS_12341462",digest=hash("test image");
const gpu={kind:"gpu",version:"0.8.0",model:"Radeon RX",state:"completed",errors:0,seconds:1200,
  values:{dxMode:2,dxWidth:640,dxHeight:360,renderSec:600,vbiosPciMatch:1,vbiosSubsystemMatch:1,
    vbiosImageBytes:131072,vbiosStructureOk:1,vbiosChecksumOk:1,vbiosReferenceMatch:1},
  facts:{"Источник отпечатка":"Номер платы","PCI ID":pci,"VRAM, МиБ":"4096",VBIOS:"113-ABCDEF-001",
    "VBIOS · PCI DXGI":pci,"VBIOS · PCI Windows":pci,"VBIOS · SHA-256":digest,"VBIOS · источник образа":"ACPI VFCT"},
  unit:hash("unit")};
const withFacts=extra=>({...gpu,facts:{...gpu.facts,...extra}});
const withValues=extra=>({...gpu,values:{...gpu.values,...extra}});
const keys=()=>generateKeyPairSync("ec",{namedCurve:"prime256v1"});
const publicKey=pair=>pair.publicKey.export({format:"der",type:"spki"}).toString("base64");
function signed(pair,input,prefix=""){
  const bytes=Buffer.from(JSON.stringify(input));
  return {payload:bytes.toString("base64"),signature:sign("sha256",Buffer.concat([Buffer.from(prefix),bytes]),
    {key:pair.privateKey,dsaEncoding:"ieee-p1363"}).toString("base64")};
}

test("Device identity distinguishes missing, incompatible and conflicting identifiers",()=>{
  assert.equal(compare(gpu,gpu).comparison,"MATCH");
  assert.equal(compare(gpu,{...gpu,unit:hash("other")}).comparison,"MISMATCH");
  for(const other of [{...gpu,unit:null},{...gpu,unit:"0".repeat(64)},withFacts({"Источник отпечатка":undefined}),
    withFacts({"Источник отпечатка":"UUID GPU"}),withFacts({"Источник отпечатка":"Данные продавца"})])
    assert.equal(compare(gpu,other).comparison,"UNVERIFIABLE");
  for(const other of [withFacts({VBIOS:"113-ABCDEF-002"}),withFacts({"VBIOS · SHA-256":hash("updated")}),
    withFacts({"PCI ID":"VEN_1002&DEV_67DF"}),withValues({vbiosChecksumOk:0}),withValues({vbiosVersionMatch:0}),
    withValues({vbiosReferenceMatch:0}),withValues({vbiosPciMatch:0})])assert.equal(compare(gpu,other).comparison,"PARTIAL MATCH");
  const cpu={kind:"cpu",state:"completed",model:"same CPU",errors:0,unit:hash("not a real CPU serial"),facts:{"Ядра":"4","Потоки":"8"}};
  assert(!hasUnit(cpu));
  assert.equal(compare(cpu,cpu).comparison,"UNVERIFIABLE");
  assert(trustGaps({...cpu,identified:true,signed:true}).names.includes("Уникальный идентификатор экземпляра"));
  const ram={...cpu,kind:"ram",model:"ОЗУ",facts:{"ОЗУ, МиБ":"8192","Модулей":"2","Модуль 1":"A","Модуль 2":"B"}};
  assert.equal(compare(ram,{...ram,facts:{...ram.facts,"Модуль 1":"B","Модуль 2":"A"}}).comparison,"MATCH");
  assert.equal(compare(ram,{...ram,facts:{...ram.facts,"Модуль 2":"C"}}).comparison,"PARTIAL MATCH");
  assert.equal(compare(ram,{...ram,facts:{...ram.facts,"ОЗУ, МиБ":"16384"}}).comparison,"MISMATCH");
});

test("An unsigned file, checked structure or tester assertion cannot prove firmware authenticity",()=>{
  assert(validFirmware(gpu));
  for(const other of [withFacts({"VBIOS · SHA-256":"bad"}),withValues({vbiosStructureOk:0}),withValues({vbiosImageBytes:0}),
    withValues({vbiosChecksumOk:0}),withValues({vbiosReferenceMatch:3}),withFacts({"VBIOS · PCI Windows":pci.slice(0,-1)+"3"})])
    assert(!validFirmware(other));
  assert.equal(firmwareStatus(gpu).status,"Подлинность не подтверждена");
  assert.equal(firmwareStatus(withValues({vbiosVersionMatch:1})).versionsAgree,null);
  assert.equal(firmwareStatus(withFacts({"VBIOS · Windows":"113-ABCDEF-001"})).versionsAgree,1);
  assert.equal(firmwareStatus(withFacts({"VBIOS · Windows":"113-ABCDEF-002"})).versionsAgree,0);
  assert.equal(firmwareStatus({...gpu,signed:true}).matched,false);
  assert(!Object.hasOwn(cleanFirmwareFacts({"VBIOS · эталон":"Отлично","VBIOS · версии":"Оригинал"}),"VBIOS · эталон"));
  assert(trustGaps({...gpu,missingCount:3,absent:[]}).count>3);
});

test("A separate pinned catalog verifies board, reported image digest, size, signature and lifetime",()=>{
  const pair=keys(),pub=publicKey(pair),pin=hash(Buffer.from(pub,"base64"));
  const entry={pci,sha256:digest,bytes:131072,model:"Board A",manufacturer:"Vendor",version:gpu.facts.VBIOS,source:"https://vendor.example/firmware"};
  const make=items=>({publicKey:pub,...signed(pair,{schema:1,issued:1,expires:1000,entries:items},"ByteBridge/vbios/v1\0")});
  const packet=make([entry]),lookup=firmwareLookup(packet,pin);
  const proof=lookup(gpu,500);
  assert.equal(proof.status,"match");
  assert.equal(firmwareStatus({...gpu,signed:true,firmwareReference:proof}).matched,true);
  assert.equal(firmwareStatus({...gpu,signed:false,firmwareReference:proof}).matched,false);
  assert.equal(lookup(gpu,1000),null);
  assert.equal(lookup(withValues({vbiosImageBytes:262144}),500).status,"different");
  assert.equal(lookup(withFacts({"VBIOS · SHA-256":hash("other")}),500).status,"different");
  assert.equal(firmwareLookup(packet,hash("other"))(gpu,500),null);
  assert.equal(firmwareLookup({...packet,payload:make([]).payload},pin)(gpu,500),null);
  assert.equal(firmwareLookup(make([{...entry,pci:pci.slice(0,-1)+"3"}]),pin)(gpu,500),null);
  assert.equal(firmwareLookup(make([entry,entry]),pin)(gpu,500),null);
});

for(const mode of ["legacy","bound","resume"])test("Server session, first checkpoint and final report · "+mode,t=>{
  const bound=mode!=="legacy";
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  const migrations=new URL("../drizzle/",import.meta.url);
  for(const file of readdirSync(migrations).filter(f=>/^\d+_.*\.sql$/.test(f)).sort())
    db.exec(readFileSync(new URL(file,migrations),"utf8"));
  let now=Date.now();
  const authority=ledger(db,keys().privateKey,()=>now),pair=keys(),ref=randomUUID();
  const actor="seller",model="Процессор № 1",vendor="Test",unitHash=hash("invented processor id");
  db.prepare("INSERT INTO lots(id,seller,data,state,created) VALUES(?,?,?,?,?)")
    .run(ref,actor,JSON.stringify({name:model,cat:"cpu"}),"draft",now);
  const {ticket}=authority.issue(actor,{ref,purpose:"sale"});
  const {job,challenge}=authority.claim({ticket,publicKey:publicKey(pair),deviceProof:bound?1:undefined});
  assert.throws(()=>authority.claim({ticket,publicKey:publicKey(pair),deviceProof:1}));
  const plan={kind:"cpu",level:1,seconds:900,write:false};
  const facts={"Ядра":"4","Потоки":"8"};
  const first={plan,model,vendor,unitHash,facts},unitBinding=sessionBinding(challenge,first);
  assert.notEqual(unitBinding,sessionBinding(hash("other"),first));
  assert.notEqual(unitBinding,sessionBinding(challenge,{...first,facts:{...facts,"Потоки":"12"}}));
  const packet=data=>signed(pair,{job,...data});
  const send=data=>authority.receive(packet(data),true);
  const binding=hash("checkpoint"),samples=[],start=now;
  let seq=0,nonce=challenge,offset=0,pause=0;
  for(let sec=0;sec<=900;sec++){
    now=start+sec*1000+pause;
    samples.push({sec,temp:40,phase:!sec?"idle":sec<30?"ramp":sec<720?"stress":"bench"});
    if(sec%15)continue;
    const message={seq,nonce,binding,unitBinding:bound?unitBinding:undefined,samples:samples.slice(offset)};
    if(bound&&!seq)assert.throws(()=>send({...message,unitBinding:undefined}),{status:409});
    if(bound&&seq===1)assert.throws(()=>send({...message,unitBinding:hash("other")}),{status:409});
    nonce=send(message).nonce;
    if(!seq)assert.throws(()=>send(message),{status:409});
    seq++;offset=samples.length;
    if(mode==="resume"&&sec===15){
      pause=60000;now+=pause;
      const request={binding,unitBinding,resume:true,challenge,request:hash("restart"),offset,atSec:sec};
      assert.throws(()=>send({...request,unitBinding:hash("another machine")}),{status:409});
      const restart=send(request);
      assert.throws(()=>send(request),{status:409});
      nonce=restart.nonce;
      samples.push({...samples[0],sec});
    }
  }
  const results={stopC:82,sha256MiBs:100,shaErrors:0,cpuFloatErrors:0,cpuFloatChecks:16384,
    cpuIntegerChecks:16384,cpuIntegerErrors:0,rampSec:30,stressSec:690,benchSec:180,
    idleC:40,meanC:40,marginC:42,activeSec:450,tempSamples:900,
    ...Object.fromEntries(Array.from({length:15},(_,i)=>["minute"+(i+1),40]))};
  if(pause)results.resumeCount=1;
  const report={...first,version:"0.8.0",state:"completed",errors:0,passes:1024,elapsed:900,results,
    samples,reason:"",missing:[],configuration:hash("configuration"),snapshot:hash("snapshot"),
    started:new Date(start).toISOString(),finished:new Date(now).toISOString()};
  const submit=patch=>authority.receive(packet({challenge,seq,last:nonce,report:{...report,...patch}}),false);
  if(bound)for(const patch of [{unitHash:hash("other")},{model:"Other"},{vendor:"Another"},{facts:{...facts,"Ядра":"3"}}])
    assert.throws(()=>submit(patch),{status:409});
  const {id}=submit({});
  const receipt=authority.read(id).a;
  assert.equal(receipt.summary.sessionBound,bound);
  assert.equal(receipt.summary.identified,false);
  assert.equal(receipt.device,null);
  assert(!JSON.stringify(receipt).includes(unitHash));
  assert.equal(!!JSON.parse(db.prepare("SELECT evidence FROM attestations WHERE id=?").get(id).evidence).firstCheckpoint?.signature,bound);
  db.prepare("UPDATE attestations SET evidence='{}' WHERE id=?").run(id);
  assert.equal(authority.read(id),undefined);
});
