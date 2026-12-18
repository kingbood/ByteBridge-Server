// Versioned requirements for a new marketplace passport, independent of optional sensors.
export const gpuDurations=[900,1200,1800];
export const gpuWidths=[640,960,1280,1600,1920,2560,3840];
export const profiles={gpu:900,cpu:900,ram:900,ssd:60,hdd:120,mb:0};
export const memoryFields=/^(?:Модуль \d+|(?:Настроено|Паспортная скорость) \d+, MT\/s|SPD \d+ · [^, ]{1,24}, нс)$/u;
export const boardFields=["Устройства PCI / PCIe","Контроллеры SATA","USB","Сеть","Аудио"];
const integer=(n,min=0)=>Number.isSafeInteger(n)&&n>=min;
export const currentTester="0.8.0";
// Level is separate from DirectX intensity and from the BB-1 condition score.
// A missing level or numeric 0 refers only to the older fixed-duration profiles.
export const bbLevelDurations={
  gpu:[1200,2700,5400],cpu:[900,2700,5400],ram:[1800,5400,14400],
  ssd:[300,1200,86400],hdd:[900,3600,86400],mb:[300,1800,3600]
};
export const bbLevelName=level=>["Архив","Basic","Standard","Pro"][level??0]||"Неизвестно";
export function bbValidDuration(r){
  if(!r||!Object.hasOwn(profiles,r.kind))return false;
  if(r.level===undefined||r.level===0)
    return r.kind==="gpu"&&r.version===currentTester?gpuDurations.includes(r.seconds):r.seconds===profiles[r.kind];
  return r.version===currentTester&&[1,2,3].includes(r.level)&&r.seconds===bbLevelDurations[r.kind][r.level-1];
}
export function bbPlanTime(r){
  if(!r||!Number.isFinite(r.seconds))return "Нет данных";
  if(!r.seconds)return "Без нагрузки";
  const time=r.seconds%3600===0?r.seconds/3600+" ч":r.seconds/60+" мин";
  return r.level===3&&["ssd","hdd"].includes(r.kind)?"До "+time:time;
}
export function bbJobLifetime(kind,buyer=true){
  // Seller checkpoints can be resumed the next day, then a long drive scan can still run.
  return (buyer?0:86400000)+1000*(7200+(bbLevelDurations[kind]?.[2]||0));
}
function bbBoardCycle(r){
  const v=r.values;
  return v.boardObservationSec===r.seconds&&r.elapsed>=r.seconds&&r.elapsed<=r.seconds+20&&
    integer(v.boardPnpScans,[0,6,41,121][r.level])&&integer(v.boardPnpDevices,1)&&
    v.boardPnpDevices===Number(r.facts["Опрошено устройств PnP"])&&v.boardPnpErrors===0&&
    integer(v.boardPnpAdded)&&integer(v.boardPnpRemoved)&&(v.boardPnpEvents==null||v.boardPnpEvents===0);
}
function bbDiskCycle(r){
  const v=r.values, size=Number(r.facts["Ёмкость, байт"]),mib=1048576;
  if(!integer(size,16*mib)||size%512||!integer(v.readOps,1)||v.readOps!==r.passes||v.readErrors!==0||
    !Number.isFinite(v.readSec)||v.readSec<=0||v.readSec>r.seconds+20||v.readSec>r.elapsed+.15||
    !Number.isFinite(r.elapsed)||r.elapsed>r.seconds+20||v.writtenMiB!=null||v.fileReadMiBs!=null||
    !integer(v.slowReads)||v.slowReads>v.readOps||!(v.readMaxMs>=0)||!(v.readUniqueMiB>0))return false;
  if(v.readOps>=100&&![v.readP50Ms,v.readP95Ms,v.readP99Ms].every(Number.isFinite))return false;
  if(r.level===3)return v.sampleMiB==null&&v.sampleReadMiBs==null&&v.extendedComplete===1&&v.readCoveragePct===100&&
    v.extendedReadMiBs>0&&v.readOps===Math.ceil(size/mib)&&Math.abs(v.extendedMiB-size/mib)<=.000001&&
    Math.abs(v.readUniqueMiB-size/mib)<=.000001;
  const unique=Math.min(v.readOps,Math.floor(size/mib)-2);
  return v.extendedComplete==null&&v.extendedMiB==null&&v.extendedReadMiBs==null&&v.readSec>=r.seconds&&
    v.sampleMiB===v.readOps&&v.sampleReadMiBs>0&&v.readUniqueMiB===unique&&
    Math.abs(v.readCoveragePct-Math.min(99.999999,unique*mib*100/size))<=.000001;
}
// Old passports remain readable. Only the current client may complete a new job.
function extendedCycle(r){
  const k=r.kind,p=r.values;
  if(["wheaEvents","displayResets","diskEvents","thermalFlags","sensorLosses","slowdownFlags"].some(key=>p[key]!=null&&p[key]!==0))return false;
  if(p.throttleReads!=null&&(!integer(p.throttleReads,1)||p.thermalFlags!==0||
     p.powerFlags!=null&&(!integer(p.powerFlags)||p.powerFlags>p.throttleReads)))return false;
  if(k==="mb")return !r.level||bbBoardCycle(r);
  if(k==="ssd"||k==="hdd"){
    if(!integer(p.smartSamples,2)||p.availableSpare<p.spareThreshold||(!r.level&&p.extendedMiB!=null)||p.readFailureOffset!=null)return false;
    if(/nvme/i.test(r.facts["Интерфейс"])&&(!["availableSpare","spareThreshold","criticalWarning","mediaErrors","percentageUsed"].every(key=>Number.isFinite(p[key]))||
        !(p.availableSpare>0&&p.availableSpare<=100&&p.spareThreshold>=0&&p.spareThreshold<=100&&(p.availableSpare>p.spareThreshold||p.spareThreshold===100))))return false;
    if(r.level)return bbDiskCycle(r);
    if(p.sampleMiB==null)return k==="ssd"&&p.readErrors==null;
    return p.readErrors===0&&p.readMaxMs>=0&&integer(p.slowReads)&&p.readCoveragePct>=0&&p.readCoveragePct<=100;
  }
  const limits={gpu:{vramSec:180,stressSec:270,renderSec:225,warmVramSec:90,benchSec:135},cpu:{rampSec:30,stressSec:r.seconds*.8-30,benchSec:r.seconds*.2},ram:{fillSec:r.seconds,verifySec:r.seconds}}[k];
  if(k==="gpu"){
    if(p.dxMode!==undefined)Object.assign(limits,{vramSec:r.seconds*.1,stressSec:r.seconds*.2,renderSec:r.seconds*.5,warmVramSec:r.seconds*.1,benchSec:r.seconds*.1});
    else for(const key of Object.keys(limits))limits[key]*=r.seconds/900;
  }
  if(Object.entries(limits).some(([name,max])=>!(p[name]>0&&p[name]<=max+3)))return false;
  const total=Object.keys(limits).reduce((sum,name)=>sum+p[name],0);
  if(total>r.elapsed+.1)return false;
  if(k==="cpu")return p.cpuIntegerErrors===0&&integer(p.cpuIntegerChecks,64)&&p.cpuIntegerChecks===p.cpuFloatChecks&&p.cpuIntegerChecks===r.passes*16;
  if(k==="ram")return p.ramPatterns===12&&r.passes>=12&&p.ramVerifiedMiB===r.passes*p.bufferMiB;
  const perRound=p.vramSegments*256;
  return p.vramPatterns===12&&p.vramInitialRounds>=12&&p.vramWarmRounds>=12&&p.vramSegments===p.vramBufferMiB/16&&
    integer(p.vramHostWords,p.vramRounds*perRound)&&p.vramHostWords%256===0&&p.vramHostWords<(p.vramRounds+2)*perRound&&
    integer(p.dxFrames,60)&&gpuWidths.includes(p.dxWidth)&&p.dxHeight===p.dxWidth*9/16&&p.dxPixels===p.dxFrames*p.dxWidth*p.dxHeight&&
    (!r.level&&p.dxMode===undefined||[1,2,3].includes(p.dxMode)&&(r.level?bbValidDuration(r):[1200,1800].includes(r.seconds))&&p.renderSec>=r.seconds/2)&&
    (p.dxLoad===undefined||Number.isFinite(p.dxLoad)&&p.dxLoad>=0&&p.dxLoad<=100)&&
    (!(p.dxMode>1)||Number.isFinite(p.dxLoad))&&(p.dxMode!==3||r.peaks.hotspot>=5&&r.peaks.memoryC>=5)&&
    p.dxErrors===0&&p.dxHresult==null&&p.dxFps>0&&p.dxActiveSec>0&&p.dxActiveSec<=p.renderSec+.01;
}
// Optional extensions travel by literal name. Keep the 0.8 packed dictionary,
// minimum cycle and scoring unchanged for earlier reports.
// Missing duration fields in older reports never imply zero time under load.
const loadCounters=["dxObservedSec","dxHighSec","dxLongestHighSec","dxTargetSec"];
function bbValidLoadTimes(r){
  const v=r.values, has=k=>Object.hasOwn(v,k);
  if(has("dxAdaptive")&&(r.kind!=="gpu"||v.dxMode!==3||v.dxAdaptive!==1||!has("dxObservedSec")))return false;
  if(has("dxPulseCount")&&(r.kind!=="gpu"||v.dxMode!==2||!Number.isSafeInteger(v.dxPulseCount)||v.dxPulseCount<0||v.dxPulseCount>Math.ceil(r.seconds/60)))return false;
  if(has("dx70Sec")||has("dx70LongestSec")){
    if(!has("dxPulseCount")||!has("dxObservedSec")||!Number.isFinite(v.dx70Sec)||!Number.isFinite(v.dx70LongestSec)||
      v.dx70Sec>v.dxObservedSec||v.dx70LongestSec>v.dx70Sec||v.dx70LongestSec<v.dxLongestHighSec||
      v.dxTargetSec+v.dxHighSec>v.dx70Sec+.001)return false;
  }
  if(!loadCounters.some(has)&&!has("dxCoolingSec"))return true;
  if(r.kind!=="gpu"||!(r.level?bbValidDuration(r):[1200,1800].includes(r.seconds))||![1,2,3].includes(v.dxMode))return false;
  const time=n=>Number.isFinite(n)&&n>=0&&n<=v.renderSec+.01&&Math.abs(n*100-Math.round(n*100))<1e-6;
  if(has("dx70Sec")&&(!time(v.dx70Sec)||!time(v.dx70LongestSec)))return false;
  if(has("dxCoolingSec")&&!time(v.dxCoolingSec))return false;
  if(!loadCounters.some(has))return true;
  return loadCounters.every(k=>time(v[k]))&&Number.isFinite(v.dxLoad)&&v.dxLongestHighSec<=v.dxHighSec&&
    v.dxHighSec<=v.dxObservedSec&&v.dxTargetSec<=v.dxObservedSec&&
    (v.dxMode===3?v.dxTargetSec<=v.dxHighSec:v.dxTargetSec+v.dxHighSec<=v.dxObservedSec+.001);
}
export function bbLoadSummary(r){
  const v=r?.values;
  if(!v||r.kind!=="gpu"||!v.dxMode||!(r.level?bbValidDuration(r):[1200,1800].includes(r.seconds)))return null;
  const plan=r.seconds/2;
  const measured=Number.isFinite(v.dxObservedSec)&&v.dxObservedSec>0&&bbValidLoadTimes(r);
  const complete=r.state==="completed"&&r.errors===0;
  const status=!complete?"Тест не завершён":!measured?"Нет данных":
    v.dxObservedSec<plan*.9?"Мало замеров":
    v.dxObservedSec>plan?"Не подтверждена":
    v.dxHighSec>=plan*.8&&v.dxLongestHighSec>=60&&validCycle(r)?"Подтверждена":"Не подтверждена";
  const clock=t=>Math.floor(t/60)+":"+String(Math.floor(t%60)).padStart(2,"0");
  const high=measured?clock(v.dxHighSec)+" из "+clock(plan):"Нет данных";
  const details=measured?"Датчик передавал данные "+clock(v.dxObservedSec)+". Загрузка от 90 % держалась "+high+
    " по плану DirectX. Самый длинный отрезок без перерыва — "+clock(v.dxLongestHighSec)+
    ". В целевом диапазоне режима — "+clock(v.dxTargetSec)+".":"По средней загрузке нельзя определить, сколько времени карта работала при 90 % или выше.";
  const pulses=Number.isInteger(v.dxPulseCount)?(v.dxPulseCount?" Коротких попыток поднять нагрузку до 100% — "+v.dxPulseCount+". Достижение 100% не гарантировано.":" Условия для короткой пробы до 100% не выполнены.")+" Отсутствуют отдельные показания температуры.":"";
  let adaptive=null;
  if(v.dxMode===2&&Number.isInteger(v.dxPulseCount)){
    const known=measured&&Number.isFinite(v.dx70Sec);
    const passed=known&&complete&&r.severity!=="critical"&&!v.displayResets&&!v.wheaEvents&&
      v.dxObservedSec>=plan*.9&&v.dxObservedSec<=plan&&v.dx70Sec>=plan*.8&&v.dx70LongestSec>=60&&validCycle(r);
    const result=!complete?"Тест не завершён":!known?"Нет данных":passed?"Подтверждён":"Не подтверждён";
    const duration=known?clock(v.dx70Sec)+" из "+clock(plan):"Нет данных";
    const fact="Адаптивный стресс-тест GPU · "+result.toLowerCase()+". "+
      (known?"Загрузка от 70 % держалась "+duration+" (мин:с), дольше всего подряд — "+clock(v.dx70LongestSec)+".":"В отчёте нет замеров времени от 70 %.");
    const effect=passed?"Тестер подобрал нагрузку по доступным датчикам. В этом режиме проверка завершилась без ошибок.":
      "Часть температурных датчиков недоступна. "+(status==="Подтверждена"?"Длительная нагрузка от 90 % тоже подтверждена.":
      "Длительная нагрузка от 90 % не подтверждена. Коротких пиков для этого недостаточно. В тяжёлой игре нагрев может быть выше.");
    adaptive={passed,status:result,duration,fact,effect,question:"Попросите показать нужную игру после прогрева. Обратите внимание на рывки и искажения изображения."};
  }
  const rule=adaptive?" "+adaptive.fact+" Для подтверждения нужны завершённый тест без ошибок, замеры за 90 % этапа DirectX и загрузка от 70 % не менее 80 % планового времени этапа, включая минуту подряд.":"";
  return {status,high,adaptive,measured,details:details+pulses+rule+(v.dxCoolingSec>0?" Для охлаждения тестер снижал нагрузку на протяжении "+clock(v.dxCoolingSec)+".":"")};
}
export function bbLoadRows(r){
  const load=bbLoadSummary(r);
  return load&&(load.adaptive||Number.isFinite(r.values.dxObservedSec)||Number.isFinite(r.values.dxCoolingSec))?[
    ...(load.adaptive?[["Адаптивный стресс-тест",load.adaptive.status,"adaptive"],["GPU ≥ 70 % · мин:с",load.adaptive.duration,"adaptive"]]:[]),
    ...(load.adaptive?.passed?[]:[["GPU ≥ 90 % · мин:с",load.high,"sustained"],["Длительная нагрузка",load.status,"sustained"]])]:[];
}
export const bbLoadRule="Для подтверждения длительной нагрузки от 90 % нужны замеры за 90 % этапа DirectX и загрузка от 90 % не менее минуты подряд и 80 % этапа суммарно. Обе доли считаем от планового времени. Пропуски дольше двух секунд не учитываем. В слабом и стандартном режимах цель ниже. Отметка не влияет на балл.";
function bbExtraMeasurements(r){
  if(!bbValidLoadTimes(r))return false;
  const k=r.kind,p=r.values;
  const has=(...keys)=>keys.some(key=>Object.hasOwn(p,key));
  const uint=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  const range=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
  if(has("hotspotStopC","vramStopC")&&
      (k!=="gpu"||!uint(p.hotspotStopC,20,92)||!uint(p.vramStopC,20,88)||
       r.peaks?.hotspot>=p.hotspotStopC||r.peaks?.memoryC>=p.vramStopC))return false;
  if(has("cpuFp64Checks","cpuFp64Errors")&&
      (k!=="cpu"||!uint(p.cpuFp64Checks,576,r.passes*144)||p.cpuFp64Checks%576!==0||p.cpuFp64Errors!==0))return false;
  // The optional batch exposes a zero count for each skipped instruction set.
  const cpuCounts=["cpuAvxChecks","cpuAvx2Checks","cpuAvx512Checks","cpuFpuChecks"];
  if(has(...cpuCounts,"cpuVectorErrors")){
    if(k!=="cpu"||!uint(p.workers,1,32)||p.cpuVectorErrors!==0||
        cpuCounts.some(key=>!uint(p[key])||p[key]%(256*p.workers)!==0)||
        cpuCounts.reduce((sum,key)=>sum+p[key],0)>r.passes*64)return false;
  }
  if(has("ramInversions","ramRestoredMiB")&&
      (k!=="ram"||p.ramInversions!==r.passes||r.passes%2!==0||p.ramRestoredMiB!==r.passes/2*p.bufferMiB))return false;
  if(has("vramRetentionRounds","vramHostCoverageKiB")&&
      (k!=="gpu"||!uint(p.vramRetentionRounds,0,Math.floor(p.vramRounds/12))||
       !uint(p.vramHostCoverageKiB,1,Math.min(p.vramHostWords/256,p.vramBufferMiB*1024))))return false;
  if(has("vramAddressRounds","vramWalkingRounds")&&
      (k!=="gpu"||!uint(p.vramAddressRounds)||!uint(p.vramWalkingRounds)||
       p.vramAddressRounds+p.vramWalkingRounds>Math.floor(p.vramRounds/2)))return false;
  if(has("gpuVramPeakUsedMiB")&&(k!=="gpu"||!range(p.gpuVramPeakUsedMiB,0,1048576)))return false;
  for(const [key,max] of [["gpuComputeUnits",65536],["gpuPcieMaxGen",8],["gpuPcieMaxWidth",32],
                          ["gpuPciePeakGen",8],["gpuPciePeakWidth",32],["gpuMemoryBusBits",16384]])
    if(has(key)&&(k!=="gpu"||!uint(p[key],1,max)))return false;
  if(has("gpuMemoryBusBits")&&p.gpuMemoryBusBits%8!==0)return false;
  if(has("gpuPciePeakWidth")&&(![1,2,4,8,12,16,32].includes(p.gpuPciePeakWidth)||p.gpuPciePeakWidth>p.gpuPcieMaxWidth))return false;
  if(has("gpuPciePeakGen")&&p.gpuPciePeakGen>p.gpuPcieMaxGen)return false;
  if(has("gpuMemoryBusyPeakPct")&&(k!=="gpu"||!range(p.gpuMemoryBusyPeakPct,0,100)))return false;
  if(has("gpuCorePeakMv")&&(k!=="gpu"||!range(p.gpuCorePeakMv,1,2500)))return false;
  const disk=k==="ssd"||k==="hdd";
  for(const key of ["sataCrcRaw","nvmeWarningMinutes","nvmeCriticalMinutes"])
    if(has(key)&&(!disk||!uint(p[key])))return false;
  if(has("readOps","readMeanMs","readIOPS","readP50Ms","readP95Ms","readP99Ms")){
    if(!disk||!uint(p.readOps,1)||(r.level!==3&&p.readOps!==p.sampleMiB)||!Number.isFinite(p.readIOPS)||
       p.readIOPS<=0||!range(p.readMeanMs,0,p.readMaxMs))return false;
    if(has("readP50Ms","readP95Ms","readP99Ms")&&(p.readOps<100||
       !range(p.readP50Ms,0,p.readP95Ms)||!range(p.readP95Ms,0,p.readP99Ms)||!range(p.readP99Ms,0,p.readMaxMs)))return false;
  }
  return true;
}
export function validCycle(r){
  const k=r.kind,p=r.values,s=r.peaks,f=r.facts;
  if(![currentTester,"0.7.0"].includes(r.version)||!p||!s||!f||!bbValidDuration(r)||r.state!=="completed"||r.errors!==0||!r.model?.trim())return false;
  if(!bbExtraMeasurements(r)||(r.version===currentTester&&!extendedCycle(r)))return false;
  if(k==="mb")return !!f.BIOS && Number(f["Опрошено устройств PnP"])>0 && p.pnpGroupErrors===0;
  const max={gpu:80,cpu:82,ram:70,ssd:60,hdd:48}[k];
  if(!(p.stopC>5&&p.stopC<=max&&s.temp>=5&&s.temp<p.stopC)||s.hotspot>=92||s.memoryC>=(k==="ram"?65:88))return false;
  if(k==="ssd"||k==="hdd"){
    if(f.SMART!=="Good"||["criticalWarning","mediaErrors","pending","reallocated","uncorrectable"].some(x=>p[x]!=null&&p[x]!==0)||p.percentageUsed>=100)return false;
    if(r.level)return k!=="hdd"||p.pending===0&&p.reallocated===0;
    return k==="hdd"?p.pending===0&&p.reallocated===0&&p.sampleMiB===256&&p.sampleReadMiBs>0:
      (p.sampleMiB===128&&p.sampleReadMiBs>0||p.fileReadMiBs>0&&p.writtenMiB===64&&p.writeMiBs>0);
  }
  if(!(r.elapsed>=r.seconds&&r.elapsed<=r.seconds+5&&integer(r.passes,1)&&p.activeSec>0&&p.activeSec<=r.elapsed+.05&&integer(p.tempSamples,r.seconds/2)))return false;
  if(k==="gpu")return p.gpuPreflightErrors===0&&p.vramErrors===0&&p.computeErrors===0&&p.integerErrors===0&&
    integer(p.integerRuns,1)&&integer(p.vramInitialRounds,8)&&integer(p.vramWarmRounds,8)&&integer(p.vramRounds,p.vramInitialRounds+p.vramWarmRounds)&&
    p.vramBufferMiB>=32&&p.vramBufferMiB<=(r.version===currentTester?8192:2048)&&p.vramBufferMiB%16===0&&p.checkedGflops>0&&(p.thermalFlags==null||p.thermalFlags===0);
  if(k==="cpu")return p.sha256MiBs>0&&p.shaErrors===0&&p.cpuFloatErrors===0&&integer(p.cpuFloatChecks,1);
  return p.ramErrors===0&&r.passes>=8&&p.bufferMiB>=64&&p.bufferMiB<=4096;
}

export function gpuTarget(v){return v.dxMode===2&&Number.isInteger(v.dxPulseCount)?"Авто · 70–85%, короткие пробы до 100%":v.dxMode===3&&v.dxAdaptive===1?"Авто · цель 90–100%":gpuLoadTargets[v.dxMode]}
export const gpuLoadTargets=["","Слабый · цель 40–60%","Стандартный · цель 70–85%","Интенсивный · цель 90–95%"];

// Same active-time bins as Core/GpuLoadEvidence.cs. Seven 7-bit codes fit
// exactly in a JS number. Zero means no reading, code 1 means measured 0%.
export function packRenderMinutes(samples,seconds){
  const packed={};
  if(![1200,1800,2700,5400].includes(seconds))return packed;
  const bins=Array.from({length:Math.ceil(seconds/120)},()=>[0,0]);
  for(const s of samples){
    if(s?.phase!=="render"||!Number.isFinite(s.sec)||!Number.isFinite(s.load)||s.load<0||s.load>100)continue;
    const t=s.sec-seconds*3/10;
    if(t<0||t>=seconds/2)continue;
    const bin=bins[Math.floor(t/60)];
    bin[0]+=s.load;
    bin[1]++;
  }
  bins.forEach(([sum,n],i)=>{
    if(!n)return;
    const key="dxMin"+Math.floor(i/7);
    packed[key]=(packed[key]||0)+(Math.round(sum/n)+1)*128**(i%7);
  });
  return packed;
}
export function renderMinutes({values,seconds}){
  if(![1200,1800,2700,5400].includes(seconds))return [];
  const bins=Array.from({length:Math.ceil(seconds/120)},(_,i)=>{
    const block=values["dxMin"+Math.floor(i/7)];
    if(!Number.isSafeInteger(block)||block<0||block>=128**7)return null;
    const code=Math.floor(block/128**(i%7))%128;
    return code>=1&&code<=101?code-1:null;
  });
  return bins.some(Number.isFinite)?bins:[];
}

// Core/GpuLoadEvidence records one pair for every two rendered frames.
// Reject partial/legacy counters instead of interpolating the overall FPS.
export function fpsMinutes({seconds,values:v}){
  if(![1200,1800,2700,5400].includes(seconds)||!Number.isSafeInteger(v?.dxFrames)||v.dxFrames<=0)return [];
  const count=Math.ceil(seconds/120), result=[];
  let pairs=0;
  for(let i=0;i<count;i++){
    const block=v["fpsBin"+Math.floor(i/3)];
    if(!Number.isSafeInteger(block)||block<0||block>=2**51)return [];
    const n=Math.floor(block/2**(17*(i%3)))%131072;
    pairs+=n;
    result.push(2*n/Math.min(60,seconds/2-60*i));
  }
  return pairs===v.dxFrames?result:[];
}
