// Versioned requirements for a new marketplace passport, independent of optional sensors.
export const gpuDurations=[900,1200,1800];
export const gpuWidths=[640,960,1280,1600,1920,2560,3840];
// The signed plan and the required DirectX duration exclude the extra warm-up.
// Only an explicit, bounded GPU extension may move the active clock.
export const gpuWarmupLimit=60;
export function gpuWarmupSeconds(kind,values){
  if(!Object.hasOwn(values??{},"dxWarmupSec"))return 0;
  const t=values.dxWarmupSec;
  return kind==="gpu"&&Number.isFinite(t)&&t>=0&&t<=gpuWarmupLimit&&
    Math.round(t*100)/100===t?t:NaN;
}
// Shared by the signed ledger and local raw-file import. Untrusted samples
// cannot move the render window, replace a phase, or hide lost sensors.
export function validGpuTimeline(samples,seconds,v,elapsed,trace){
  const warmup=gpuWarmupSeconds("gpu",v), total=seconds+warmup;
  if(![1200,1800,2700,5400].includes(seconds)||!Number.isFinite(warmup)||
     !Number.isFinite(elapsed)||elapsed<total||elapsed>total+3||!Array.isArray(samples)||
     samples.length>Math.ceil((total+3)/.75)+8||samples[0]?.phase!=="idle"||samples[0].sec!==0||
     !(samples.at(-1)?.sec>=total-3))return false;
  const start=seconds*.3+warmup,end=start+seconds/2;
  const windows=[
    ["vram",0,seconds*.1],["stress",seconds*.1,seconds*.3],
    ...(warmup?[["gpuWarmup",seconds*.3,start]]:[]),
    ["render",start,end+3],["warmVram",end,seconds*.9+warmup],["bench",seconds*.9+warmup,elapsed]
  ];
  let prev=0,phase=-1,idles=0,hot=v.dxMode===3,memory=hot;
  let first=Infinity,last=-Infinity,sum=0,count=0;
  for(const s of samples){
    if(!Number.isFinite(s?.sec)||s.sec<prev||s.sec-prev>=3.25||s.sec>elapsed+.006||
       !Number.isFinite(s.temp)||s.temp<5||s.temp>=v.stopC||
       (s.load!=null&&(!Number.isFinite(s.load)||s.load<0||s.load>101)))return false;
    prev=s.sec;
    hot||=s.hotspot!=null;
    memory||=s.memoryC!=null;
    if(hot&&(!Number.isFinite(s.hotspot)||s.hotspot<5||s.hotspot>=(v.hotspotStopC??92))||
       memory&&(!Number.isFinite(s.memoryC)||s.memoryC<5||s.memoryC>=(v.vramStopC??88)))return false;
    if(v.dualApi===1&&s.temp>=(["render","gpuWarmup"].includes(s.phase)?v.dxStopC:v.computeStopC))return false;
    if(s.phase==="idle"){idles++;continue}
    const index=windows.findIndex(([name])=>name===s.phase);
    // The leading render sample can precede the rounded-up warm-up duration
    // by one centisecond. Only that sample gets extra start tolerance.
    // measuredLoadTimes still clips credit to the exact scheduled window.
    const lead=warmup>0&&s.phase==="render"&&first===Infinity ? .0100001 : .006;
    if(index<0||index<phase||index>phase+1&&!(phase===1&&s.phase==="render"&&warmup<=3.25)||
       s.sec<windows[index][1]-lead||s.sec>windows[index][2]+.006)return false;
    phase=index;
    if(s.phase==="render"){
      if(s.load>100||s.load==null&&v.dxMode!==1)return false;
      if(s.load!=null){sum+=s.load;count++}
      first=Math.min(first,s.sec);
      last=s.sec;
    }
  }
  return phase===windows.length-1&&first<=start+3.25&&last>=end-3.25&&
    idles===1+(v.resumeCount??0)&&v.tempSamples===samples.length-idles&&
    count>0&&Math.abs(v.dxLoad-(v.dualApi===1&&trace?.loadPoints?v.dxRawLoad:sum/count))<=.0051;
}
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
  const seconds=r.seconds+(r.values?.dualApi===1?600+(r.values.gpuRestPlanSec||0):0);
  const time=seconds%3600===0?seconds/3600+" ч":seconds/60+" мин";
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
  const total=Object.keys(limits).reduce((sum,name)=>sum+p[name],gpuWarmupSeconds(k,p));
  if(total>r.elapsed+.1)return false;
  if(k==="cpu")return p.cpuIntegerErrors===0&&integer(p.cpuIntegerChecks,64)&&p.cpuIntegerChecks===p.cpuFloatChecks&&p.cpuIntegerChecks===r.passes*16;
  if(k==="ram")return p.ramPatterns===12&&r.passes>=12&&p.ramVerifiedMiB===r.passes*p.bufferMiB;
  // Older immutable receipts remain readable. A proof extension is atomic:
  // partial or unknown revisions cannot silently fall back to the legacy path.
  if(hasGpuProof(p)&&(!gpuLoadPassed(r)||!gpuMemoryPassed(r)||!gpuBenchPassed(r)||
     p.sceneFrames!==2*p.dxFrames||p.dxActiveSec<=0||!Number.isFinite(p.sceneAvg)||p.sceneAvg<=0))return false;
  const perRound=p.vramSegments*256;
  return p.vramPatterns===12&&p.vramInitialRounds>=12&&p.vramWarmRounds>=12&&validSegments(p)&&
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
  if(has("dxWarmupSec")&&(!Number.isFinite(gpuWarmupSeconds(r.kind,v))||v.gpuProof!==1||r.version!==currentTester||
     v.dxObservedSec>r.seconds/2))return false;
  if(has("dxWarmupReady")&&(!has("dxWarmupSec")||![0,1].includes(v.dxWarmupReady)))return false;
  if(has("dxWarmupDraws")&&(!has("dxWarmupSec")||!integer(v.dxWarmupDraws)))return false;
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
    v.dxObservedSec>plan+(v.gpuProof===1?2:0)?"Не подтверждена":
    v.dxHighSec>=plan*.8&&v.dxLongestHighSec>=60&&validCycle(r)?"Подтверждена":"Не подтверждена";
  const clock=t=>Math.floor(t/60)+":"+String(Math.floor(t%60)).padStart(2,"0");
  const high=measured?clock(v.dxHighSec)+" из "+clock(plan):"Нет данных";
  const details=measured?"Датчик передавал данные "+clock(v.dxObservedSec)+". Загрузка от 90 % держалась "+high+
    " по плану DirectX. Самый длинный отрезок без перерыва — "+clock(v.dxLongestHighSec)+
    (v.dualApi===1?". В OpenGL от 90 % — "+clock(v.glHighSec)+" из 10:00.":". В целевом диапазоне режима — "+clock(v.dxTargetSec)+"."):"По средней загрузке нельзя определить, сколько времени карта работала при 90 % или выше.";
  const pulses=Number.isInteger(v.dxPulseCount)?(v.dxPulseCount?" Коротких попыток поднять нагрузку до 100% — "+v.dxPulseCount+". Достижение 100% не гарантировано.":" Условия для короткой пробы до 100% не выполнены.")+" Отсутствуют отдельные показания температуры.":"";
  let adaptive=null;
  if(v.dxMode===2&&Number.isInteger(v.dxPulseCount)){
    const known=measured&&Number.isFinite(v.dx70Sec);
    const passed=known&&complete&&r.severity!=="critical"&&!v.displayResets&&!v.wheaEvents&&
      v.dxObservedSec>=plan*.9&&v.dxObservedSec<=plan+(v.gpuProof===1?2:0)&&v.dx70Sec>=plan*.8&&v.dx70LongestSec>=60&&validCycle(r);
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
// Both engines must supply their own measurements. Old signed profiles
// keep their original limits and do not inherit an OpenGL result.
export function dualGpuPassed(v,seconds){
  const n=seconds/2;
  if((v.gpuRestPlanSec!==undefined||v.gpuRestSec!==undefined)&&
     (v.gpuRestPlanSec!==60||v.gpuRestSec!==60))return false;
  return v.dualApi===1&&v.gpuProof===1&&[2,3].includes(v.dxMode)&&v.dxErrors===0&&
    v.dxObservedSec>=n*.9&&v.dxHighSec>=n*.8&&v.dxLongestHighSec>=60&&
    v.computeStopC>5&&v.dxStopC>5&&v.dxStopC<=100&&
    (v.gpuEmergencyC===105
      ?v.computeStopC===v.gpuTrackedStopC&&v.computeStopC<=v.dxStopC&&v.computePeakC>=5&&v.computePeakC<v.computeStopC
      :v.computeStopC<=80)&&
    v.stopC===Math.max(v.computeStopC,v.dxStopC)&&v.glStopC>5&&v.glStopC<=v.dxStopC&&
    v.glExtensionSec>=600&&v.glExtensionSec<=720&&v.glSec>=600&&v.glSec<=603&&
    v.glVerified===1&&v.glErrors===0&&integer(v.glFrames,60)&&v.glFps>0&&
    v.glObservedSec>=540&&v.glObservedSec<=600&&v.glHighSec>=480&&v.glHighSec<=v.glObservedSec&&
    v.glLongestHighSec>=60&&v.glLongestHighSec<=v.glHighSec&&
    v.glLoad>=0&&v.glLoad<=100&&v.glPeakC>=5&&v.glPeakC<v.glStopC&&
    (v.glHotspotC==null||v.glHotspotC>=5&&v.glHotspotC<v.hotspotStopC)&&
    (v.glMemoryC==null||v.glMemoryC>=5&&v.glMemoryC<v.vramStopC);
}
export function validGlRows(r){
  const v=r.results,rows=r.glSamples;
  if(!Array.isArray(rows)||rows[0]?.phase!=="handoff"||rows.length>1100||!dualGpuPassed(v,r.plan.seconds))return false;
  if(v.gpuRestSec===60){
    const pause=r.gpuRestSamples,start=r.plan.seconds*.3;
    if(!Array.isArray(pause)||pause.length<30||pause.length>85)return false;
    let prev=start-.005;
    for(const s of pause){
      if(s?.phase!=="gpuRest"||!Number.isFinite(s.sec)||s.sec<=prev||s.sec-prev>2||
         !Number.isFinite(s.temp)||s.temp<5||s.temp>=v.computeStopC||
         !Number.isFinite(s.load)||s.load<0||s.load>100||
         s.hotspot>=v.hotspotStopC||s.memoryC>=v.vramStopC)return false;
      prev=s.sec;
    }
    if(prev<start+58||prev>start+62)return false;
  }else if(r.gpuRestSamples!=null)return false;
  const dxEnd=r.plan.seconds*.8+v.dxWarmupSec;
  let prior=dxEnd,start=null,end=null,phase=-1,count=0,high=0,run=0,longest=0,last=null;
  for(const s of rows){
    const index=["handoff","gpuWarmup","render","afterGl"].indexOf(s?.phase)-1;
    if(index<phase||index>phase+1||!Number.isFinite(s.sec)||s.sec<prior||s.sec>dxEnd+v.glExtensionSec+3||
       !Number.isFinite(s.temp)||s.temp<5||s.temp>=v.glStopC||
       s.hotspot>=v.hotspotStopC||s.memoryC>=v.vramStopC)return false;
    phase=index;
    if(index===1){
      if(!Number.isFinite(s.load)||s.load<0||s.load>100||s.gpuCooling)return false;
      start??=s.sec;end=s.sec;
      const dt=s.sec-prior;
      if(last&&dt>0&&dt<=2&&!last.gpuTelemetryGap&&!s.gpuTelemetryGap){
        count+=dt;
        if(last.load>=90&&s.load>=90){high+=dt;run+=dt;longest=Math.max(longest,run)}else run=0;
      }else run=0;
      last=s;
    }
    prior=s.sec;
  }
  if(!(end-start>=599&&end-start<=603.1))return false;
  // Older exports have only graph rows. Never mix the two formats in one run.
  if(r.gpuTelemetry?.loadPoints===undefined&&r.glTelemetry?.loadPoints===undefined)
    return count>=540&&high>=480&&longest>=60;
  return validApiLoad(r,false)&&validApiLoad(r,true);
}

// Verify API-local timestamps against the displayed samples, then reproduce
// the tester's interval calculation from the original observations.
function validApiLoad(r,gl){
  const v=r.results,trace=gl?r.glTelemetry:r.gpuTelemetry,points=trace?.loadPoints;
  const duration=gl?600:r.plan.seconds/2,warm=gl?v.glWarmupSec:v.dxWarmupSec;
  const samples=gl?r.glSamples:r.samples,summary=trace?.summary?.loadPct;
  if(!Array.isArray(points)||!Array.isArray(samples)||!points.length||points.length>(duration+3)*30||
     !Number.isFinite(warm)||warm<0||warm>60||Math.round(warm*100)/100!==warm||
     trace.api!==(gl?"OpenGL":"DirectX 11")||!summary)return false;
  const rows=samples.filter(s=>s.phase==="render");
  if(!rows.length||!Number.isFinite(points[0]?.sec))return false;
  const offset=rows[0].sec-points[0].sec;
  let previous=-1,i=0,sum=0,n=0,gap=false;
  for(const p of points){
    if(!Number.isFinite(p?.sec)||p.sec<previous||p.sec<warm-.011||p.sec>warm+duration+3||
       typeof p.gap!=="boolean"||p.load!==null&&(!Number.isFinite(p.load)||p.load<0||p.load>100))return false;
    previous=p.sec;
    if(p.load!==null){sum+=p.load;n++}
    gap||=p.gap;
    const displayed=rows[i];
    if(displayed&&Math.abs(displayed.sec-offset-p.sec)<.00051){
      if(displayed.load!==p.load||(i>0||gap)&&gap!==!!displayed.gpuTelemetryGap)return false;
      i++;gap=false;
    }
  }
  if(i!==rows.length||!n||n!==summary.count||Math.abs(sum/n-summary.average)>.000006||
     !Number.isFinite(summary.average)||!Number.isFinite(gl?v.glLoad:v.dxRawLoad)||Math.abs(sum/n-(gl?v.glLoad:v.dxRawLoad))>.0051)return false;
  const times=measuredLoadTimes(points,v.dxMode,{...v,dxWarmupSec:warm},duration*2,true);
  const prefix=gl?"gl":"dx";
  return trace.observedSec===times.dxObservedSec&&
    ["ObservedSec","HighSec","LongestHighSec","99Sec"].every(k=>times["dx"+k]===v[prefix+k])&&
    (gl||Object.entries(times).every(([k,t])=>v[k]===t));
}
export function validCycle(r){
  const k=r.kind,p=r.values,s=r.peaks,f=r.facts;
  if(![currentTester,"0.7.0"].includes(r.version)||!p||!s||!f||!bbValidDuration(r)||r.state!=="completed"||r.errors!==0||!r.model?.trim())return false;
  if(!bbExtraMeasurements(r)||(r.version===currentTester&&!extendedCycle(r)))return false;
  if(k==="mb")return !!f.BIOS && Number(f["Опрошено устройств PnP"])>0 && p.pnpGroupErrors===0;
  const dual=k==="gpu"&&p.dualApi===1;
  if((dual||Object.keys(p).some(key=>key==="dualApi"||/^gl[A-Z]/.test(key)))&&(!dual||!dualGpuPassed(p,r.seconds)))return false;
  const max={gpu:dual?100:80,cpu:82,ram:70,ssd:60,hdd:48}[k];
  if(!(p.stopC>5&&p.stopC<=max&&s.temp>=5&&s.temp<p.stopC)||s.hotspot>=92||s.memoryC>=(k==="ram"?65:88))return false;
  if(k==="ssd"||k==="hdd"){
    if(f.SMART!=="Good"||["criticalWarning","mediaErrors","pending","reallocated","uncorrectable"].some(x=>p[x]!=null&&p[x]!==0)||p.percentageUsed>=100)return false;
    if(r.level)return k!=="hdd"||p.pending===0&&p.reallocated===0;
    return k==="hdd"?p.pending===0&&p.reallocated===0&&p.sampleMiB===256&&p.sampleReadMiBs>0:
      (p.sampleMiB===128&&p.sampleReadMiBs>0||p.fileReadMiBs>0&&p.writtenMiB===64&&p.writeMiBs>0);
  }
  const elapsedPlan=r.seconds+gpuWarmupSeconds(k,p);
  const grace=Object.hasOwn(p,"dxWarmupSec")?3:5;
  if(!(r.elapsed>=elapsedPlan&&r.elapsed<=elapsedPlan+grace&&integer(r.passes,1)&&p.activeSec>0&&p.activeSec<=r.elapsed+.05&&integer(p.tempSamples,Math.ceil(elapsedPlan/2))))return false;
  if(k==="gpu")return p.gpuPreflightErrors===0&&p.vramErrors===0&&p.computeErrors===0&&p.integerErrors===0&&
    integer(p.integerRuns,1)&&integer(p.vramInitialRounds,8)&&integer(p.vramWarmRounds,8)&&integer(p.vramRounds,p.vramInitialRounds+p.vramWarmRounds)&&
    p.vramBufferMiB>=32&&p.vramBufferMiB<=(r.version===currentTester?gpuBufferLimit(p):2048)&&(r.version===currentTester?validSegments(p):p.vramBufferMiB%16===0)&&p.checkedGflops>0&&(p.thermalFlags==null||p.thermalFlags===0);
  if(k==="cpu")return p.sha256MiBs>0&&p.shaErrors===0&&p.cpuFloatErrors===0&&integer(p.cpuFloatChecks,1);
  return p.ramErrors===0&&r.passes>=8&&p.bufferMiB>=64&&p.bufferMiB<=4096;
}

export function gpuTarget(v){return v.dualApi===1?"DirectX 11 + OpenGL · до 100%":v.dxMode===2&&Number.isInteger(v.dxPulseCount)?"Авто · 70–85%, короткие пробы до 100%":v.dxMode===3&&v.dxAdaptive===1?"Авто · цель 90–100%":gpuLoadTargets[v.dxMode]}
export const gpuLoadTargets=["","Слабый · цель 40–60%","Стандартный · цель 70–85%","Интенсивный · цель 90–95%"];

// Same active-time bins as Core/GpuLoadEvidence.cs. Seven 7-bit codes fit
// exactly in a JS number. Zero means no reading, code 1 means measured 0%.
export function packRenderMinutes(samples,seconds,values={}){
  const packed={};
  const start=seconds*.3+gpuWarmupSeconds("gpu",values);
  if(![1200,1800,2700,5400].includes(seconds)||!Number.isFinite(start))return packed;
  const bins=Array.from({length:Math.ceil(seconds/120)},()=>[0,0]);
  for(const s of samples){
    if(s?.phase!=="render"||!Number.isFinite(s.sec)||!Number.isFinite(s.load)||s.load<0||s.load>100)continue;
    const t=s.sec-start;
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

// Recompute duration evidence from the original sample stream, independently
// of the reported totals. Cooling is timed inside the tester, not in samples.
export function measuredLoadTimes(samples,mode,values={},duration=Infinity,apiClock=false){
  // Match Core/GpuLoadEvidence.cs. The old intensive profile stops at 95%.
  const [min,max]=[[0,0],[40,60],[70,85],[90,values.dxAdaptive===1?100:95]][mode];
  const warmup=gpuWarmupSeconds("gpu",values);
  const timed=Object.hasOwn(values,"dxWarmupSec");
  const from=timed?(apiClock?0:duration*300)+Math.round(warmup*1000):0;
  const to=timed?from+duration*500:Infinity;
  let prev=null,latest=-1,observed=0,high=0,streak=0,longest=0,target=0;
  let adaptive=0,run=0,best=0,full=0;
  for(const sample of samples){
    if(!Number.isFinite(sample.sec)||sample.sec<0||sample.sec>duration+warmup+3){
      prev=null;streak=run=0;continue;
    }
    const time=Math.round(sample.sec*1000),load=sample.load;
    latest=Math.max(latest,time);
    if(time<latest||(apiClock?sample.gap:sample.gpuTelemetryGap||sample.gpuCooling||sample.phase!=="render")||!Number.isFinite(load)||load<0||load>100){
      prev=null;streak=run=0;continue;
    }
    // Test the raw gap first. Clipping cannot turn a sensor outage into evidence.
    const dt=prev&&time-prev.time<=2000?Math.min(time,to)-Math.max(prev.time,from):0;
    if(dt>0){
      observed+=dt;
      if(load>=99&&prev.load>=99)full+=dt;
      if(load>=90&&prev.load>=90){
        high+=dt;streak+=dt;longest=Math.max(longest,streak);
      }else streak=0;
      if(load>=min&&prev.load>=min){
        adaptive+=dt;run+=dt;best=Math.max(best,run);
      }else run=0;
      if(load>=min&&load<=max&&prev.load>=min&&prev.load<=max)target+=dt;
    }else streak=run=0;
    prev={time,load};
  }
  const seconds=ms=>Math.floor(ms/10)/100;
  const totals={dxObservedSec:seconds(observed),dxHighSec:seconds(high),
    dxLongestHighSec:seconds(longest),dxTargetSec:seconds(target)};
  if(apiClock)totals.dx99Sec=seconds(full);
  // 1.6.18 has only dxPulseCount. Never certify it using inferred data.
  if(mode===2&&Object.hasOwn(values,'dx70Sec')){
    totals.dx70Sec=seconds(adaptive);
    totals.dx70LongestSec=seconds(best);
  }
  if(values.gpuProof===1){
    totals.dxProfileSec=seconds(adaptive);
    totals.dxProfileLongestSec=seconds(best);
  }
  return totals;
}

export const gpuFields=["Источник загрузки GPU","Источник модели","Источник PCI ID","Источник VBIOS","Источник объёма видеопамяти","Источник типа памяти","Источник PCIe","Память GPU","Глобальная память OpenCL, МиБ","OpenCL · драйвер","Датчик температуры","Контроль троттлинга","Direct3D","PCI Vendor","Память по справочнику NVIDIA (не замер)"];
const hasGpuProof=v=>["gpuProof","gfxVersion","gfxPairs","gfxFps","dxProfileSec","vramCheckedMiB","dxFlowVersion"].some(k=>Object.hasOwn(v,k));

// v6 is indicated by an explicit step and a measured allocation. Preserve all
// historical limits in its absence. A probe alone is never a successful test.
function measuredAllocation(v){
  return v.vramStepMiB===1&&v.gpuProof===1&&v.gpuShared===0&&integer(v.vramTotalMiB,32)&&
    (v.vramBudgetCoveragePct===undefined||v.vramBudgetCoveragePct===Math.floor(v.vramCheckedMiB*10000/v.videoBudgetMiB)/100)&&
    (v.vramRequestedMiB===undefined||(integer(v.vramRequestedMiB,32)&&
      v.vramRequestedMiB>=Math.ceil((v.videoBudgetMiB-.051)*.8)&&v.vramRequestedMiB<=Math.ceil((v.videoBudgetMiB+.051)*.8)))&&
    integer(v.vramBufferMiB,32)&&v.vramBufferMiB<=Math.ceil(v.vramTotalMiB*.8)&&
    v.vramProbeMiB===v.vramBufferMiB&&integer(v.vramPlannedMiB,v.vramBufferMiB)&&v.vramPlannedMiB<=32768&&
    Number.isFinite(v.videoBudgetMiB)&&v.videoBudgetMiB>=512&&
    v.vramPlannedMiB<=Math.min(Math.ceil((v.videoBudgetMiB+.051)*.8),Math.floor(v.videoBudgetMiB+.051-256));
}
function validSegments(v){
  return Object.hasOwn(v,"vramStepMiB") ?
    measuredAllocation(v)&&v.vramSegments===Math.ceil(v.vramBufferMiB/16):
    v.vramBufferMiB%16===0&&v.vramSegments===v.vramBufferMiB/16;
}
// Neither a calibration pass nor the allocation probe proves VRAM coverage.
function gpuBufferLimit(v){
  if(measuredAllocation(v))return 32768;
  return v.gpuProof===1&&v.gpuShared===0&&integer(v.vramTotalMiB,16385)?16384:8192;
}

export function gpuLoadPassed({values:v,seconds}){
  const plan=seconds/2;
  const {dxObservedSec:seen,dxProfileSec:met,dxProfileLongestSec:best}=v;
  const time=n=>Number.isFinite(n)&&n>=0&&Math.abs(n*100-Math.round(n*100))<1e-6;
  return v.gpuProof===1&&[1,2,3].includes(v.dxMode)&&[seen,met,best].every(time)&&
    seen>=plan*.9&&seen<=plan+(Object.hasOwn(v,"dxWarmupSec")?0:2)&&met>=plan*.8&&met<=seen&&best>=60&&best<=met&&
    best>=v.dxLongestHighSec&&met>=v.dxHighSec&&met>=v.dxTargetSec&&
    (v.dxMode===3?met===v.dxHighSec&&best===v.dxLongestHighSec:met+.001>=v.dxTargetSec+v.dxHighSec)&&
    (v.dx70Sec==null||v.dx70Sec===met&&v.dx70LongestSec===best)&&v.dxErrors===0&&v.dxFrames>=60;
}
export function gpuMemoryPassed({values:v,facts}){
  const {vramTotalMiB:total,vramCheckedMiB:checked,vramCoveragePct:pct}=v;
  if(v.gpuProof!==1||!integer(checked,32)||checked!==v.vramBufferMiB||checked>gpuBufferLimit(v)||!validSegments(v)||
     !integer(v.vramRounds,v.vramInitialRounds+v.vramWarmRounds)||
     v.vramErrors!==0||!integer(v.vramInitialRounds,12)||!integer(v.vramWarmRounds,12))return false;
  if(v.gpuShared===1)return checked>=128&&checked<=256&&total==null&&pct==null;
  return v.gpuShared===0&&integer(total,checked)&&checked*2>=total&&
    (facts?.["VRAM, МиБ"]==null||Number(facts["VRAM, МиБ"])===total)&&
    Number.isFinite(pct)&&pct===Math.floor(10000*checked/total)/100;
}
export function gpuBenchPassed({values:v}){
  const {gfxPairs:pairs,gfxSec:t,gfxFps:fps}=v;
  // Browser handoffs round durations and rates. Compare their rounding intervals.
  return v.gpuProof===1&&v.gfxVersion===1&&v.gfxErrors===0&&v.gfxIterations===96&&
    integer(pairs,30)&&Number.isFinite(t)&&t>=30&&t<=33&&Number.isFinite(fps)&&
    fps>=2*pairs/(t+.005)-.0051&&fps<=2*pairs/(t-.005)+.0051;
}

// Rebuild the public graphs from sensor samples in attestations and file imports.
// Match the tester’s midpoint-to-even clock and temperature rounding.
export function gpuMeasuredGraphs(samples,seconds,values){
  const warmup=gpuWarmupSeconds("gpu",values);
  const packed=packRenderMinutes(samples,seconds,values);
  if(values.gpuProof!==1||![1200,1800,2700,5400].includes(seconds)||!Number.isFinite(warmup))return packed;
  const nearest=n=>n%1===.5?Math.floor(n/2+.5)*2:Math.round(n);
  const clocks=Array.from({length:Math.ceil(seconds/120)},()=>[0,0]);
  const temps=Array(Math.ceil((seconds+warmup)/60)).fill(0);
  for(const s of samples){
    if(!Number.isFinite(s?.sec)||s.sec<0||s.sec>seconds+warmup||s.phase==="idle")continue;
    const i=Math.min(temps.length-1,Math.floor(s.sec/60));
    if(s.temp>0&&s.temp<=255)temps[i]=Math.max(temps[i],nearest(s.temp));
    const t=s.sec-(seconds*.3+warmup);
    if(s.phase==="render"&&t>=0&&t<seconds/2&&s.mhz>0&&s.mhz<=8191){
      const bin=clocks[Math.floor(t/60)];
      bin[0]+=s.mhz;bin[1]++;
    }
  }
  function put(prefix,i,size,bits,value){
    if(!value)return;
    const key=prefix+Math.floor(i/size);
    packed[key]=(packed[key]||0)+value*2**(bits*(i%size));
  }
  clocks.forEach(([sum,n],i)=>{if(n)put("mhzBin",i,4,13,nearest(sum/n))});
  if(seconds>1800)temps.forEach((v,i)=>put("tBin",i,6,8,v));
  return packed;
}
