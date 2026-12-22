import {test} from "node:test";
import assert from "node:assert/strict";
import {currentTester,validCycle} from "../app/tester-profile.js";
import {assessCondition,assessLegacyCondition} from "../app/condition.js";
import {measurementRows} from "../app/tester-metrics.js";
import {stageReadings,evidence,trustGaps} from "../app/tester-evidence.js";
import {diskSmart,diskRead,diskLife} from "../app/disk-evidence.js";
import {bbCardData} from "../app/order-profile.js";
import {bbGuide} from "../app/buyer-guide.js";

const now=Date.now();
function fixture(){
  const values={
    smartSource:1,smartBinding:2,smartSamples:301,ataLifeRemainingPct:80,ataKingstonE7:1,
    diskReadVersion:2,diskSectorBytes:512,diskQueueDepth:1,diskStartC:28,diskEndC:32,diskPeakC:33,stopC:60,
    disk4kErrors:0,disk4kOps:1024,disk4kSec:16,disk4kIOPS:256,disk4kMiBs:1,disk4kMaxMs:49,
    disk4kP50Ms:1,disk4kP95Ms:5,disk4kP99Ms:9,
    readErrors:0,readIOPS:100,readSec:300,readIoSec:160,readWallMiBs:53.33,
    readOps:16000,readUniqueMiB:16000,readCoveragePct:25,readAreas:16,sampleMiB:16000,sampleReadMiBs:100,
    readMeanMs:10,readP50Ms:9,readP95Ms:10,readP99Ms:12,readP999Ms:15,readMaxMs:40,
    readOver50Ms:0,slowReads:0,readOver1000Ms:0
  };
  for(let i=0;i<16;i++){values["area"+i+"Ops"]=1000;values["area"+i+"MaxMs"]=40}
  return {version:currentTester,kind:"ssd",model:"KINGSTON SA400S37120G",state:"completed",errors:0,passes:16000,
    level:1,seconds:300,elapsed:301,values,facts:{SMART:"Good","Ёмкость, байт":String(64000*1048576),"Интерфейс":"SATA"},
    peaks:{temp:33},absent:[],missingCount:0,finished:now,signed:true,identified:true,sessionBound:true};
}
const advice=r=>bbGuide({cat:r.kind},r,assessCondition,null,now).problems.map(p=>p.fact).join(" ");

test("SA400 E7 is remaining life, not NVMe use. BB-2 deducts for the used portion only",()=>{
  const r=fixture();
  const before=JSON.stringify(r);
  assert.ok(validCycle(r));
  assert.equal(assessCondition(r).score,88);
  assert.equal(assessCondition({...r,condition:{version:"BB-1"}}).score,assessLegacyCondition(r).score);
  assert.equal(new Map(evidence(r).main).get("Остаток по SMART E7"),"80 %");
  assert.match(stageReadings(r)[0].text,/E7 80 %/);
  assert.doesNotMatch(advice(r),/неизвестен|от 250 мс/);
  assert.doesNotMatch(JSON.stringify(measurementRows(r)),/NVMe|Использовано ресурса/);
  assert.equal(JSON.stringify(r),before);
  delete r.values.ataKingstonE7;
  assert.equal(diskLife(r).label,"Остаток по SMART");
  r.values.ataLifeRemainingPct=8;
  assert.match(advice(r),/8 %/);
  assert.equal(assessCondition(r).score,45);
});

test("Warnings do not erase missing life or turn unknown data into zero errors",()=>{
  const r=fixture();
  delete r.values.ataLifeRemainingPct;
  delete r.values.ataKingstonE7;
  r.values.windowsPredictFailure=0;
  assert.equal(assessCondition(r).limited,true);
  r.values.windowsPredictFailure=1;
  r.values.smartBinding=1;
  r.state="incomplete";
  assert.equal(new Map(evidence(r).main).get("Ресурс SSD"),"Неизвестен");
  assert.equal(new Map(evidence(r).main).get("Ошибки носителя"),"Нет данных");
  assert.match(advice(r),/прогноз отказа/);
  assert.match(advice(r),/Ресурс SSD неизвестен/);
  assert.match(advice(r),/номер не сверен/);
  assert.ok(stageReadings(r)[0].error);
  assert.match(trustGaps(r).names.join(" "),/Сверка серийного номера/);
  assert.match(trustGaps(r).names.join(" "),/ресурс SSD/);
  assert.equal(diskSmart({...r,values:{sataCrcRaw:7}}).warning,false);
  assert.equal(diskSmart({...r,values:{sataCrcRaw:7,sataCrcRawDelta:1}}).warning,true);
});

test("Read coverage and random 4 KiB QD1 probe stay separate, including in comparisons",()=>{
  const a=fixture(),b=fixture();
  a.values.readCoveragePct=99.999999;
  b.values.readCoveragePct=.000001;
  assert.match(JSON.stringify(measurementRows(a)),/99,999999/);
  assert.match(JSON.stringify(measurementRows(b)),/0,000001/);
  assert.equal(diskRead(a).full,false);
  assert.match(trustGaps(a).names.join(" "),/всего доступного диапазона/);
  assert.equal(new Map(evidence(a).main).get("Без повторов"),(16000).toLocaleString("ru-RU")+" МиБ");
  const random=stageReadings(a).find(row=>row.name.includes("4 КиБ"));
  assert.match(random.text,/256 оп/);
  assert.match(random.text,/9 мс/);
  assert.match(random.text,/исключено из охвата/);
  assert.ok(stageReadings(a).some(row=>row.text.includes("12 мс")&&row.text.includes("53,33 МиБ/с")));
  const card=bbCardData(a,b,{comparison:"MATCH"});
  assert.deepEqual(card.rows.find(row=>row[0]==="Охват"),["Охват","99,999999 %","Отличается","0,000001 %"]);
  assert.ok(card.rows.some(row=>row[0]==="4 КиБ"&&row[1]==="256 оп/с"));
  a.values.disk4kErrors=1;
  assert.ok(stageReadings(a).some(row=>row.name.includes("4 КиБ")&&row.error));
  assert.match(advice(a),/ошибках чтения/);
});

test("NVMe and archive calculations retain percentageUsed semantics",()=>{
  const r=fixture();
  r.facts["Интерфейс"]="NVMe";
  delete r.values.ataLifeRemainingPct;
  delete r.values.ataKingstonE7;
  Object.assign(r.values,{smartSource:3,percentageUsed:20,mediaErrors:0,criticalWarning:0,availableSpare:100,spareThreshold:10});
  assert.ok(validCycle(r));
  assert.equal(assessCondition(r).score,88);
  assert.equal(new Map(evidence(r).main).get("Использовано ресурса"),"20 %");
  assert.equal(diskLife({...r,values:{ataLifeRemainingPct:55,smartSource:3}}),null);
  const archive={...r,version:"0.7.0",level:0,seconds:60,elapsed:60,passes:128,
    values:{stopC:60,percentageUsed:20,mediaErrors:0,criticalWarning:0,sampleMiB:128,sampleReadMiBs:450}};
  assert.equal(assessCondition(archive).score,88);
  assert.equal(assessLegacyCondition(archive).score,88);
  assert.match(trustGaps(archive).names.join(" "),/4 КиБ/);
  assert.doesNotMatch(JSON.stringify(stageReadings(archive)),/Случайное чтение/);
});

test("Only a successfully finished whole-address read confirms full coverage",()=>{
  const r=fixture();
  r.level=3;r.seconds=86400;r.facts["Ёмкость, байт"]=String(16000*1048576);
  delete r.values.sampleMiB;
  delete r.values.sampleReadMiBs;
  Object.assign(r.values,{extendedComplete:1,readCoveragePct:100,extendedMiB:16000,extendedReadMiBs:100});
  assert.ok(validCycle(r));
  assert.ok(diskRead(r).full);
  assert.ok(stageReadings(r).some(row=>row.name==="Полное чтение"));
  assert.doesNotMatch(trustGaps(r).names.join(" "),/всего доступного диапазона/);
  r.values.extendedComplete=0;
  assert.equal(diskRead(r).full,false);
  assert.match(advice(r),/Полное чтение не подтверждено/);
  assert.doesNotMatch(stageReadings(r).map(row=>row.name).join(" "),/Выборочное чтение/);
});

test("HDD has its own sector counters and never exposes a fabricated SSD life",()=>{
  const r=fixture();
  r.kind="hdd";r.model="HDD";
  r.values={pending:2,reallocated:0,uncorrectable:0,smartSource:1,smartBinding:2};
  r.facts.SMART="Caution";r.state="incomplete";
  const main=new Map(evidence(r).main);
  assert.equal(main.get("Нестабильные секторы"),"2");
  assert.equal(main.get("SMART"),"Есть предупреждение");
  assert.doesNotMatch(JSON.stringify(stageReadings(r)),/SSD|NVMe/);
  assert.match(advice(r),/Нестабильных/);
});
