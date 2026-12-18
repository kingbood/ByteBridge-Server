import assert from "node:assert/strict";
import {assessCondition,assessLegacyCondition} from "../app/condition.js";
import {exampleCard} from "../app/passport-example.js";
import {metrics} from "../app/passport.js";
import {compareListings} from "../app/catalog.js";
import {boardFields,profiles} from "../app/tester-profile.js";

const gpu=exampleCard();
function sample(kind,values,facts={},peaks={}){
  return {version:"0.7.0",kind,model:"Fixture",state:"completed",errors:0,passes:128,seconds:profiles[kind],
    elapsed:profiles[kind],values,facts,peaks,absent:[],missingCount:0};
}
const base={tempSamples:900,activeSec:500};
const cpu=sample("cpu",{...base,stopC:82,shaErrors:0,cpuFloatErrors:0,sha256MiBs:200,cpuFloatChecks:100,earlyRate:100,lateRate:100,rateChangePct:0},{},{temp:55});
const ram=sample("ram",{...base,stopC:70,bufferMiB:2048,ramErrors:0},{"ОЗУ, МиБ":"8192"},{temp:66,memoryC:40});
const ssd=sample("ssd",{stopC:60,percentageUsed:0,mediaErrors:0,criticalWarning:0,sampleMiB:128,sampleReadMiBs:450},{SMART:"Good","Интерфейс":"NVMe"},{temp:38});
const hdd=sample("hdd",{stopC:48,pending:0,reallocated:0,uncorrectable:0,sampleMiB:256,sampleReadMiBs:100},{SMART:"Good"},{temp:32});
const mb=sample("mb",{pnpGroupErrors:0},{BIOS:"F12","Опрошено устройств PnP":"60",...Object.fromEntries(boardFields.map(k=>[k+" · устройств","2"]))});
const alter=(r,patch)=>({...r,values:{...r.values,...patch}});
const omit=(r,...names)=>({...r,values:Object.fromEntries(Object.entries(r.values).filter(([k])=>!names.includes(k)))});
const rate=(r,delta)=>alter(r,{earlyRate:100,lateRate:100+delta,rateChangePct:delta});
// Retain the original boundary matrix for reproducible BB-1 scores.
const score=(r,n)=>{
  const a=assessLegacyCondition(r);
  assert.equal(a.score,n,JSON.stringify([r.kind,a,n]));
  assert.equal(a.version,"BB-1");
  if(n===null){
    assert.equal(a.grade,null);assert.equal(a.stars,null);
    // BB-2 must not turn a rejected cycle or unsafe measurement into a class.
    const rejected=assessCondition(r);
    assert.equal(rejected.score,null);
    assert.equal(rejected.grade,null);
    assert.equal(rejected.stars,null);
  }
  else {
    const stars=n>=90?5:n>=80?4:n>=60?3:n>=40?2:1;
    assert.equal(a.stars,stars);assert.equal(a.grade,"FDCBA"[stars-1]);assert(a.steps.length>0);
  }
};
for(const [r,n] of [[gpu,94],[cpu,100],[ram,100],[ssd,100],[hdd,100],[mb,85]]){
  score(r,n);
  score({...r,grade:"F",stars:1,score:1,condition:{grade:"F",score:1}},n);
  for(const patch of [{v:1},{version:"0.6.1"},{errors:1},{model:""},{state:"fault"},{state:"incomplete"},{kind:"psu"},{seconds:350}])score({...r,...patch},null);
}
for(const patch of [{vramWarmRounds:7},{vramErrors:1},{computeErrors:1},{thermalFlags:1},{integerErrors:1},{rateChangePct:11},{marginC:50}])
  score(alter(gpu,patch),null);
score({...gpu,peaks:{...gpu.peaks,hotspot:91}},70);
const protectedGpu=alter(gpu,{hotspotStopC:86,vramStopC:82});
score({...protectedGpu,peaks:{...gpu.peaks,hotspot:85}},70);
score({...protectedGpu,peaks:{...gpu.peaks,memoryC:81}},70);
score({...protectedGpu,peaks:{...gpu.peaks,hotspot:86}},null);
score({...protectedGpu,peaks:{...gpu.peaks,memoryC:82}},null);
score(alter(gpu,{hotspotStopC:86}),null);
score(alter(protectedGpu,{hotspotStopC:95}),null);
score(alter(protectedGpu,{vramStopC:89}),null);
score({...gpu,peaks:{...gpu.peaks,memoryC:88}},null);
const configured=(n)=>alter(gpu,{vramBufferMiB:n,vramSegments:n/16,vramHostWords:gpu.values.vramRounds*(n/16)*256});
score(configured(32),79);
score(configured(1024),89);
score(omit(gpu,"earlyRate","lateRate","rateChangePct"),89);
for(const [d,n] of [[5,100],[-5,100],[-5.01,92],[-10,92],[-10.01,80],[-20,80],[-20.01,65]])score(rate(cpu,d),n);
for(const [t,n] of [[67,100],[67.01,94],[72,94],[72.01,84],[77,84],[77.01,70],[82,null]])
  score({...cpu,peaks:{temp:t}},n);
score(rate({...cpu,peaks:{temp:80}},-20),50);
score(rate({...cpu,peaks:{temp:80}},-21),35);
score(alter(cpu,{activeSec:120}),79);
score(alter(cpu,{shaErrors:1}),null);
score(alter(cpu,{cpuFloatErrors:1}),null);
score({...ram,peaks:{temp:55}},89);
score({...ram,passes:7},null);
score(alter(ram,{ramErrors:1}),null);
score({...ram,peaks:{temp:50,memoryC:64}},70);
score(alter(ram,{bufferMiB:64}),79);
score({...ram,facts:{"ОЗУ, МиБ":"1024"}},null);
for(const [usage,n] of [[-1,null],[16,90],[18,89],[33,80],[35,79],[66,60],[68,59],[99,41],[100,null]])score(alter(ssd,{percentageUsed:usage}),n);
// Exact D/F boundary, independent of any previous label in a saved summary.
const warm={...ssd,peaks:{temp:53}};
score(alter(warm,{percentageUsed:74}),40);
score(alter(warm,{percentageUsed:75}),39);
const legacy={grade:"D",score:0,model:"Fixture"};
assert.equal(metrics({report:legacy}).grade,"F");
assert.equal(legacy.grade,"D");
score(omit(ssd,"percentageUsed"),89);
score(omit(ssd,"criticalWarning"),89);
score(alter(omit(ssd,"sampleReadMiBs","sampleMiB"),{writtenMiB:64,writeMiBs:105,fileReadMiBs:201}),79);
for(const key of ["mediaErrors","criticalWarning","readFailureOffset"])score(alter(ssd,{[key]:1}),null);
for(const key of ["uncorrectable","pending","reallocated"])score(alter(hdd,{[key]:1}),null);
score(omit(hdd,"uncorrectable"),89);
score(omit(hdd,"reallocated"),null);
score(alter(hdd,{sampleMiB:255}),null);
score(alter(hdd,{readErrorRateRaw:2345678,powerOnHours:30000}),100);
score({...mb,facts:{...mb.facts,"USB · устройств":"0"}},75);
score(alter(mb,{"USB · ошибки PnP":1}),null);
score(alter(mb,{pnpGroupErrors:1}),null);
const lot=r=>({hardwareCheck:r,cat:r.kind,grade:"F"});
assert.equal(metrics(lot(gpu)).score,98);
assert.equal(metrics({...lot(gpu),invalidSignature:true}).score,null);
assert.equal(metrics({...lot(gpu),cat:"ram"}).score,null);
assert(compareListings("rating")(lot(gpu),lot(configured(32)))<0);

// BB-2 rates the observations separately from their completeness.
function current(r,n){
  const result=assessCondition(r);
  assert.equal(result.version,"BB-2");
  assert.equal(result.score,n,JSON.stringify([r.kind,result,n]));
  if(n===null){
    assert.equal(result.grade,null);
    assert.equal(result.stars,null);
    assert(result.reason);
    return result;
  }
  const stars=n>=90?5:n>=80?4:n>=60?3:n>=40?2:1;
  assert.equal(result.grade,"FDCBA"[stars-1]);
  assert.equal(result.stars,stars);
  assert(Number.isInteger(result.coverage)&&result.coverage>=0&&result.coverage<=100);
  assert.match(result.confidence,/^(низкая|средняя|высокая)$/i);
  assert.equal(result.borderline,[40,60,80,90].some(edge=>Math.abs(edge-n)<=2));
  assert(result.steps.length>0);
  return result;
}
const board={...alter(mb,{boardObservationSec:300,boardPnpScans:6,boardPnpDevices:60,boardPnpAdded:0,
  boardPnpRemoved:0,boardPnpErrors:0}),version:"0.8.0",level:1,seconds:300,elapsed:300};
for(const [r,n] of [[gpu,98],[cpu,100],[ram,100],[ssd,100],[hdd,100],[board,100]]){
  const result=current(r,n);
  const spoof={score:1,grade:"F",stars:1,confidence:"высокая",coverage:100,borderline:true};
  assert.deepEqual(assessCondition({...r,...spoof,condition:spoof}),result);
  current({...r,severity:"critical"},null);
  current({...r,values:{...r.values,activeSec:NaN}},null);
}
current(mb,null);
current({...board,facts:{...board.facts,"USB · устройств":"0"}},null);
current(alter(board,{boardPnpErrors:1}),null);
current(alter(board,{boardPnpEvents:1}),null);
current(alter(board,{boardPnpScans:5}),null);
assert.notEqual(current(board,100).confidence,"высокая");
current(alter(cpu,{activeSec:120}),null);
current(alter(ram,{bufferMiB:64}),null);
current(configured(32),null);
current(alter(omit(ssd,"sampleReadMiBs","sampleMiB"),{writtenMiB:64,writeMiBs:105,fileReadMiBs:201}),null);
for(const [full,partial] of [
  [gpu,configured(1024)],
  [gpu,omit(gpu,"earlyRate","lateRate","rateChangePct")],
  [ram,{...ram,peaks:{temp:ram.peaks.temp}}],
  [ssd,omit(ssd,"percentageUsed")],
  [hdd,omit(hdd,"uncorrectable")]
]){
  const complete=assessCondition(full);
  const limited=current(partial,complete.score);
  assert(limited.coverage<complete.coverage,JSON.stringify([full.kind,limited,complete]));
}
// A small difference in sensor readings must not cause a large score jump.
for(const [t,n] of [[67,100],[67.01,100],[72,95],[72.01,95],[77,90],[77.01,90],[82,null]])
  current({...cpu,peaks:{temp:t}},n);
for(const [d,n] of [[5,100],[-5,100],[-5.01,100],[-10,95],[-10.01,95],[-20,85],[-20.01,85],[-50,55]])
  current(rate(cpu,d),n);
current({...protectedGpu,peaks:{...gpu.peaks,hotspot:85}},86);
current({...protectedGpu,peaks:{...gpu.peaks,memoryC:81}},86);
for(const [usage,n] of [[16,90],[18,89],[33,80],[35,79],[66,60],[68,59],[99,41],[100,null]])
  current(alter(ssd,{percentageUsed:usage}),n);
current(alter(warm,{percentageUsed:87}),40);
current(alter(warm,{percentageUsed:89}),39);
// A signed historical receipt retains its method, never its seller-provided points.
const archived={...gpu,signed:true,condition:{version:"BB-1",score:1,grade:"F"}};
assert.deepEqual(assessCondition(archived),assessLegacyCondition(gpu));
current({...archived,signed:false},98);
current({...archived,invalidSignature:true},null);
current({...archived,severity:"critical"},null);
const standard={...alter(cpu,{activeSec:2200,tempSamples:2600,rampSec:30,stressSec:2130,benchSec:540,
  cpuIntegerChecks:2048,cpuFloatChecks:2048,cpuIntegerErrors:0,cpuFp64Checks:576,cpuFp64Errors:0,
  throttleReads:2200,thermalFlags:0}),signed:true,version:"0.8.0",level:2,seconds:2700,elapsed:2700};
assert.equal(current(standard,100).confidence,"высокая");
for(const report of [{...standard,signed:false},{...standard,truncated:true}]){
  assert.notEqual(current(report,100).confidence,"высокая");
}
const borderline=current(rate(standard,-15),90);
assert.notEqual(borderline.confidence,"высокая");
assert.match(borderline.advice,/границ/i);
const nearLimit=current({...standard,peaks:{temp:81}},86);
assert.notEqual(nearLimit.confidence,"высокая");
assert.match(nearLimit.advice,/охлаждени/i);
current({...standard,peaks:{temp:82}},null);
current(alter(standard,{sensorLosses:1}),null);
current(alter(standard,{cpuVectorErrors:1}),null);
current(alter(standard,{thermalFlags:1}),null);
console.log("Passed BB-1 regression and BB-2 scoring, evidence, safety, and boundary tests for six profiles.");
