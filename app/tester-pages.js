import {packGpuTimeline,gpuTimeline} from "./gpu-timeline.js";
import {isNewListing} from "./api/market.js";
import {validGlRows,boardFields,validBoardEvidence} from "./tester-profile.js";
import {normalizeLaptop} from "./laptop.js";
import {checkIdentity,readPacket} from "./notebook-identity.js";
import {bbApplyModel} from "./model-review.js";
import {bbOrderSuffix,bbSendCard,bbSamePlan} from "./order-profile.js";
import {receiveTesterResult,clearAnswer,testerAnswered,resultTokenLimit} from "./tab-return.js";
import {handoff} from "./handoff.js";
import {assessCondition} from "./condition.js";
import {compare} from "./identity.js";
import {cleanFirmwareFacts,firmwareFields,validFirmware} from "./firmware.js";
import {seeds} from "./parts.js";
// Private handoff for the static GitHub Pages build. No trust is placed in
// reports from a seller-controlled computer. No Worker API accepts these.
import {gpuFields,measuredLoadTimes,gpuMeasuredGraphs,gpuWarmupSeconds,validGpuTimeline,profiles,bbJobLifetime,bbValidDuration,validCycle,fullCpuPlan,fullRamPlan,currentTester} from "./tester-profile.js";
// Append only, matching the compact metric order in Core/Pages.cs.
const metricNames="activeSec stopC tempSamples idleC meanC marginC stressLoad stressMhz stressWatts earlyRate lateRate rateChangePct clockChangePct thermalFlags throttleReads slowdownFlags powerFlags sensorLosses minTjMarginC wheaEvents displayResets diskEvents availableRamMiB availableCommitMiB gpuPreflightErrors vramBufferMiB vramSegments vramPatterns vramHostWords vramInitialRounds vramWarmRounds vramRounds vramErrors computeErrors integerErrors integerRuns checkedGflops dxWidth dxHeight dxFrames dxErrors dxPixels dxFps dxActiveSec dxHresult vramSec stressSec renderSec warmVramSec benchSec rampSec fillSec verifySec workers shaErrors sha256MiBs cpuFloatChecks cpuFloatErrors cpuIntegerChecks cpuIntegerErrors bufferMiB ramErrors ramPatterns ramVerifiedMiB smartSamples readCoveragePct sampleMiB sampleReadMiBs readErrors readMaxMs slowReads availableSpare spareThreshold unsafeShutdowns powerOnHours percentageUsed pending reallocated mediaErrors criticalWarning uncorrectable minute1 minute2 minute3 minute4 minute5 minute6 minute7 minute8 minute9 minute10 minute11 minute12 minute13 minute14 minute15".split(" ");
function expand(r){
  if(r?.packed==null)return;
  ensure(r.version===currentTester&&Array.isArray(r.packed)&&r.packed.length<=metricNames.length&&r.values&&typeof r.values==="object");
  r.packed.forEach((v,i)=>{
    if(v===null)return;
    const name=metricNames[i];
    ensure(Number.isFinite(v)&&!Object.hasOwn(r.values,name));
    r.values[name]=v;
  });
  delete r.packed;
}
async function unpack(data) {
  const bytes=new Uint8Array(data);
  if(bytes[0]!==31||bytes[1]!==139)return bytes;
  // Bound inflated data even when a local user controls both key and ciphertext.
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const output=new Uint8Array(65536);
  let length=0;
  try {
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      ensure(length+value.length<=output.length);
      output.set(value,length);length+=value.length;
    }
  }finally{await reader.cancel()}
  return output.subarray(0,length);
}
const keyOf = id => "bytebridge.job.v1." + id;
const hex = bytes => Array.from(bytes, b=>b.toString(16).padStart(2,"0")).join("");
const supported = kind => Object.hasOwn(profiles,kind);
const now = () => Date.now();
const sameProfile = "Откройте ссылку из отчёта в том же браузере и профиле, где создавали объявление. Если задание истекло, начните новую проверку.";
function pending(id) {
  const name=keyOf(id), job=JSON.parse(localStorage.getItem(name)||"null");
  if (job && (job.issued>now()+30000 || now()-job.issued>bbJobLifetime(job.kind,!!job.buyer))) {
    localStorage.removeItem(name);
    return null;
  }
  return job;
}
function ensure(condition,reason) {
  if(!condition)throw Error(reason || "Сводка проверки повреждена или не совпадает с заданием.");
}
export function testerPages({one,run,persist,refresh,locked}){
  const receive=(id,job)=>receiveTesterResult(id,job,hash=>bbOpenResult(hash,accept));
  receive();
  const read=id=>one("SELECT id,seller,created,state,data FROM lots WHERE id=? AND seller='local-preview' AND state='draft'",[id]);
  function order(id){
    const row=one("SELECT o.id,o.created,o.lot,p.saleRef FROM orders o LEFT JOIN order_passports p ON p.orderId=o.id WHERE o.id=? AND o.buyer='local-preview' AND o.state='received'",[id]);
    if(!row)return null;
    const sale=row.saleRef?JSON.parse(row.saleRef):null;
    return {...row,sale,kind:sale?.kind||seeds.find(p=>p.id===row.lot)?.cat};
  }
  const start=(listing,action="auto",onDownload)=>{
    const buyer=listing.recheck===true,mode=buyer?"order":"pages";
    const id=listing.id.replaceAll("-",""),kind=listing.cat;
    ensure(/^[a-f0-9]{32}$/.test(id)&&supported(kind),"Для этой категории нет проверки в клиенте.");
    ensure(window.isSecureContext && crypto.subtle && /^https?:$/.test(location.protocol),"Для запуска откройте сайт ByteBridge по HTTPS.");
    let job;
    try{
      const row=buyer?order(listing.id):read(listing.id);
      const current=!buyer&&row?JSON.parse(row.data):null;
      ensure(row&&row.created===listing.created&&!isNewListing(current)&&(buyer?row.kind:current.cat)===kind,"Обновите черновик.");
      const storage=localStorage;
      for(const entry of Object.keys(storage)){
        if(entry.startsWith(keyOf("")))pending(entry.slice(keyOf("").length));
      }
      job=pending(id);
      // Reusing an outstanding ticket lets a seller open an already installed
      // app if the browser renamed the installer or download was interrupted.
      if(!job || !!job.buyer!==buyer || job.kind!==kind || job.created!==listing.created || job.id!==listing.id || job.conditionEpoch!==current?.conditionEpoch || action==="replace"){
        job={buyer,id:listing.id,created:listing.created,kind,key:hex(crypto.getRandomValues(new Uint8Array(32))),issued:now(),conditionEpoch:current?.conditionEpoch};
        storage.setItem(keyOf(id),JSON.stringify(job));
      }
    }catch{throw Error("Не удалось сохранить задание. Проверьте свободное место и доступ к данным сайта, затем откройте черновик заново.");}
    clearAnswer();
    window.dispatchEvent(new Event("bb-job"));
    receive(id,job);
    const sale=buyer?order(listing.id)?.sale:null;
    const suffix=sep=>buyer&&(kind==="gpu"||sale?.level)?bbOrderSuffix(sale,sep):"";
    handoff(action,`bytebridge://${mode}/${kind}/${id}/${job.key}${suffix("/")}`,
      new URL("ByteBridge-Setup.exe?v=1.6.49",location.href).href,
      `ByteBridge-${mode}-${kind}-${id}-${job.key}${suffix("-")}.exe`,onDownload)
  };
  async function accept(hash){
    const match=/^#bb-result\/([a-f0-9]{32})\.([-_A-Za-z0-9]{40,52000})$/.exec(hash);
    ensure(match,"Некорректная ссылка возврата.");
    const [,id,token]=match;
    const job=pending(id);
    const tokenLimit=resultTokenLimit(job?.kind);
    ensure(job && token.length<=tokenLimit && job.id.replaceAll("-","")===id && supported(job.kind),sameProfile);
    let r;
    try{
      const key=await crypto.subtle.importKey("raw",Uint8Array.from(job.key.match(/../g),b=>parseInt(b,16)),"AES-GCM",false,["decrypt"]);
      const bytes=Uint8Array.from(atob(token.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));
      const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData:new TextEncoder().encode((job.buyer?"bb-order1/":"bb1/")+id+"/"+job.kind)},key,bytes.slice(12));
      r=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(await unpack(plain)));
    }catch{throw Error("Не удалось проверить одноразовый ключ отчёта. Вернитесь в исходный черновик.");}
    expand(r);
    validate(r,job);
    // This transport never carries a server certificate.
    r.signed=false;
    delete r.condition;
    delete r.calibration;
    delete r.grade;
    delete r.score;
    delete r.stars;
    delete r.identified;
    delete r.id;
    if((r.v===1||r.version!==currentTester)&&r.state==="completed"){
      r.state="incomplete";
      r.reason="Проверка из предыдущей версии. Скачайте актуальную версию тестера и пройдите проверку заново.";
    }
    return locked(()=>{
      refresh();
      ensure(pending(id)?.key===job.key,sameProfile);
      if(job.buyer){
        const row=order(job.id);
        ensure(r.buyer===true&&row&&row.created===job.created&&row.kind===r.kind,"Заказ недоступен для этой проверки.");
        if(r.state==="completed"&&(row.sale?.level||r.level))ensure(bbSamePlan(row.sale,r),"Параметры проверки отличаются от паспорта продавца. Откройте тестер из заказа.");
        const comparison=compare(row.sale,r);
        const result={id:crypto.randomUUID(),...comparison,summary:r};
        run("INSERT INTO order_passports(orderId,saleRef,buyerReport) VALUES(?,?,?) ON CONFLICT(orderId) DO UPDATE SET buyerReport=excluded.buyerReport",[job.id,row.saleRef||"null",JSON.stringify(result)]);
        if(comparison.comparison==="MISMATCH")run("UPDATE orders SET state='dispute',note=? WHERE id=? AND state='received'",["Расхождение с паспортом. "+comparison.differences.join(", "),job.id]);
        run("INSERT INTO checks VALUES(?,?,?,?,?)",[result.id,"local-preview",job.id,now(),comparison.comparison]);
        persist();localStorage.removeItem(keyOf(id));
        bbSendCard(job,hash,row.sale,r,comparison).catch(()=>{});
        return "orders/"+job.id;
      }
      ensure(!r.buyer);
      const row=read(job.id);
      ensure(row && row.created===job.created,"Черновик уже обработан или недоступен.");
      const data=JSON.parse(row.data);
      ensure(!isNewListing(data)&&job.conditionEpoch===data.conditionEpoch&&data.cat===r.kind && !data.reportId && data.hardwareCheck?.finished!==r.finished);
      // One writing transaction under the database lock. Mark a failed or
      // partial report visible on the draft but keep publication disabled.
      const state=r.state==="completed"&&r.errors===0?"ready":"draft";
      if(state==="ready")bbApplyModel(data,r.model,crypto.randomUUID());
      data.hardwareCheck=r;
      run("UPDATE lots SET data=?, state=? WHERE id=? AND seller='local-preview' AND state='draft' AND created=?",
        [JSON.stringify(data),state,row.id,row.created]);
      persist();
      localStorage.removeItem(keyOf(id));
      return row.id;
    });
  }
  return {testerAnswered,archive:bbHistory({one,run,persist,refresh,locked,read,validate,expand,unpack,keyOf}),openResult:hash=>bbOpenResult(hash,accept),resume:()=>receive(),importLocal:bbImportReport({read,run,locked,refresh,validate,persist,keyOf}),start,accept,supported,waiting:id=>{try{return !!pending(id.replaceAll("-",""))}catch{return false}}};
}
function admissibleCycle(r){
  const result=assessCondition({...r,signed:false,condition:null});
  return result.score!==null||result.limited===true;
}
function validate(r,job){
  const object=x=>x && typeof x==="object"&&!Array.isArray(x);
  const fields=(x,max,test)=>object(x)&&Object.keys(x).length<=max&&Object.entries(x).every(([k,v])=>k.length<=60&&test(v));
  const short=x=>typeof x==="string"&&x.length<=160;
  const count=x=>Number.isSafeInteger(x)&&x>=0;
  ensure(object(r)&&r.kind===job.kind&&((r.v===2&&[currentTester,"0.7.0"].includes(r.version)&&bbValidDuration(r))||(r.v===1&&!r.level&&r.seconds===({gpu:600,cpu:300,ram:600,ssd:60,hdd:120,mb:0})[r.kind]))&&short(r.model)&&short(r.reason));
  ensure(r.unit==null||typeof r.unit==="string"&&/^[a-f0-9]{64}$/.test(r.unit));
  ensure(count(r.finished)&&r.finished>=job.issued-30000&&r.finished<=now()+60000&&["completed","incomplete","fault"].includes(r.state));
  ensure(count(r.passes)&&count(r.errors)&&count(r.missingCount)&&Number.isFinite(r.elapsed)&&r.elapsed>=0&&r.elapsed<=r.seconds+300);
  ensure(fields(r.peaks,9,Number.isFinite)&&fields(r.values,["gpu","ssd","hdd","mb"].includes(r.kind)?256:128,Number.isFinite)&&fields(r.facts,96,short)&&Array.isArray(r.absent)&&r.absent.length<=r.missingCount&&r.absent.every(short));
  ensure(validBoardEvidence(r),"Не совпадают данные опроса платы или отметки о разъёмах.");
  // Neither a local JSON file nor the encrypted Pages handoff can supply a
  // signed server lookup or attest to a server-observed first checkpoint.
  delete r.firmwareReference;
  delete r.sessionBound;
  if(r.state==="completed")ensure(validFirmware(r),"Противоречивые данные VBIOS.");
  if(r.kind==="gpu")r.facts=cleanFirmwareFacts(r.facts);
  if(r.gpuChart!=null&&!gpuTimeline(r))delete r.gpuChart;
  if(Object.hasOwn(r.values,"dxWarmupSec"))ensure(r.elapsed<=r.seconds+gpuWarmupSeconds(r.kind,r.values)+5);
  if(r.state==="completed"){
    ensure(r.errors===0&&r.model.trim());
    if(r.kind==="gpu")ensure(r.v===2&&r.version===currentTester&&(r.level||[1200,1800].includes(r.seconds))&&[1,2,3].includes(r.values.dxMode),"Обновите ByteBridge Hardware Tester и повторите проверку GPU с выбранным уровнем.");
    if(r.v===2)ensure(validCycle(r)&&admissibleCycle(r),"В отчёте нет всех обязательных этапов или превышен порог остановки.");
    if(r.kind==="gpu"&&Object.hasOwn(r.values,"gpuPreflightErrors"))ensure(r.values.gpuPreflightErrors===0);
    if(["gpu","cpu","ram"].includes(r.kind))ensure(r.elapsed>=r.seconds-1&&Number.isFinite(r.peaks.temp));
  }
}

function bbImportReport({read,run,locked,refresh,validate,persist,keyOf}){
  return async function importLocal(id,file){
    const fail=message=>{throw Error(message)};
    if(!file.size||file.size>32*1024*1024)fail("Выберите JSON тестера размером до 32 МБ.");
    let x;
    try{x=JSON.parse(await file.text())}catch{fail("Не удалось прочитать JSON. Выберите сохранённый отчёт ByteBridge.")}
    const p=x?.plan,finished=Date.parse(x?.finished),started=Date.parse(x?.started);
    if(!p||!fullRamPlan(p)||!fullCpuPlan(p)||x.version!=="0.8.0"||p.scenario||p.localTask||p.localGpu||p.dxProbe||p.combined||p.localSensors||p.write||x.buyer||
      x.state!=="completed"||x.errors!==0||["critical","review"].includes(x.severity)||!Number.isFinite(started)||!(finished>=started)||
      !Array.isArray(x.samples)||!Array.isArray(x.missing)||!x.results||typeof x.results!=="object"||Array.isArray(x.results))
      fail("Нужен завершённый стандартный отчёт ByteBridge без ошибок. Сценарии и неполные тесты не подходят.");
    // Validate before filtering. Otherwise an unsupported port name or
    // non-numeric status might silently disappear from an imported file.
    if(!validBoardEvidence({kind:p.kind,state:x.state,values:x.results}))fail("Не совпадают данные опроса платы или отметки о разъёмах.");
    const peaks={},facts={},values={};
    for(const sample of x.samples){
      for(const field of ["temp","hotspot","memoryC","load","mhz","memoryMhz","watts","rpm","rate"]){
        if(field==="rate"&&(sample?.phase==="render"||sample?.phase==="gpuWarmup"))continue;
        const v=sample?.[field];
        if(Number.isFinite(v))peaks[field]=Math.max(peaks[field]??-Infinity,v);
      }
    }
    for(const [k,v] of Object.entries(x.results)){
      if(/^[a-zA-Z][a-zA-Z0-9_]{0,59}$/.test(k)&&!["constructor","prototype","readWorstOffset","ramFaultOffset","ramFaultBits","ramFaultPattern","cpuFaultWorker","cpuFaultElement"].includes(k)&&Number.isFinite(v))values[k]=v;
    }
    if(p.kind==="mb"){
      for(const field of ["Ревизия","Установленный процессор","Слоты RAM по SMBIOS",...boardFields.map(name=>name+" · устройств")])
        if(typeof x.facts?.[field]==="string")facts[field]=x.facts[field].slice(0,156);
      for(const group of boardFields){
        const key=group+" · ошибки PnP";
        if(Object.hasOwn(x.results,key))values[key]=x.results[key];
      }
    }
    const warmup=gpuWarmupSeconds(p.kind,x.results);
    if(!Number.isFinite(warmup)||!warmup&&x.samples.some(s=>s?.phase==="gpuWarmup"))
      fail("Неверные данные прогрева GPU.");
    if(p.kind==="gpu"){
      if(values.gpuProof===1){
        if(![1,2,3].includes(p.gpuMode)||p.gpuMode!==values.dxMode||values.dxWidth!==(p.renderWidth||640)||
          (Object.hasOwn(values,"dxWarmupSec")?
            !validGpuTimeline(x.samples,p.seconds,values,x.elapsed,x.gpuTelemetry)||finished-started+1500<x.elapsed*1000:
            x.samples.some(s=>!s||!Number.isFinite(s.sec)||!Number.isFinite(s.temp)||s.temp<5||s.temp>=values.stopC||
              s.phase==="render"&&(s.sec<p.seconds*.3-.001||s.sec>p.seconds*.8+3))))
          fail("Параметры или датчики GPU не совпадают с отчётом.");
        if(values.dualApi===1&&(!validGlRows(x)||finished-started+1500<(x.elapsed+values.glExtensionSec+(values.gpuRestSec||0))*1000))
          fail("Не подтверждены отдельные замеры OpenGL.");
        if(!(values.dualApi===1&&x.gpuTelemetry?.loadPoints)){
          const measured=measuredLoadTimes(x.samples,p.gpuMode,values,p.seconds);
          if(Object.entries(measured).some(([k,n])=>n!==values[k]))fail("Длительность нагрузки не совпадает с замерами.");
        }
      }
      for(const key of Object.keys(values))if(/^(?:dxMin|mhzBin|tBin)[0-9]+$/.test(key))delete values[key];
      Object.assign(values,gpuMeasuredGraphs(x.samples,p.seconds,values));
    }
    for(const k of [...gpuFields,...firmwareFields,"PCI ID","VRAM, МиБ","Тип видеопамяти","VBIOS","Ядра","Потоки","Сокет","Модулей","ОЗУ, МиБ","Ёмкость, байт","Интерфейс","SMART","Прошивка","HealthStatus Windows","BIOS","Опрошено устройств PnP","Производитель","Шина памяти, бит","Термозащита GPU","Установлено модулей","Настроено 1, MT/s"]){
      if(typeof x.facts?.[k]==="string")facts[k]=x.facts[k].slice(0,156);
    }
    if(Date.now()>=finished+604800000)fail("Срок паспорта истёк. Нужна новая проверка.");const r={v:2,version:x.version,kind:p.kind,level:p.level??0,seconds:p.seconds,model:x.model,finished,state:x.state,
      elapsed:x.elapsed,errors:x.errors,passes:x.passes,reason:"",values,peaks,facts,absent:[],missingCount:x.missing.length,
      ...(p.kind==="gpu"&&values.dualApi===1?{gpuChart:packGpuTimeline(x)}:{}),imported:true,signed:false,buyer:false,unit:null,truncated:true};
    return locked(()=>{
      refresh();
      const row=read(id);
      if(!row||row.state!=="draft")fail("Откройте свой черновик.");
      const data=JSON.parse(row.data);
    if(isNewListing(data)||data.cat!==p.kind||data.reportId)fail("Отчёт не подходит к категории объявления.");
      try{validate(r,{issued:started,kind:data.cat})}catch{fail("В файле нет всех обязательных этапов или показатели выходят за допустимые пределы.")}
      if(!confirm("Прикрепить отчёт "+r.model+" от "+new Date(finished).toLocaleString("ru-RU")+"? Покупатель увидит отметку «JSON без подтверждения». Данные сохранятся только в этом браузере."))return false;
      bbApplyModel(data,r.model,crypto.randomUUID());
      data.hardwareCheck=r;
      run("UPDATE lots SET data=?, state=? WHERE id=? AND seller='local-preview' AND state='draft' AND created=?",[JSON.stringify(data),"ready",row.id,row.created]);
      persist();
      localStorage.removeItem(keyOf(id.replaceAll("-","")));
      return true;
    });
  };
}

async function bbOpenResult(hash,accept){
  // A second visit only navigates to the already saved card. Never reapply a report.
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(hash));
  const signature=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
  const key="bb.lastReturn.v1";
  try{
    const last=JSON.parse(localStorage.getItem(key));
    if(last?.signature===signature&&/^(orders\/)?[a-f0-9-]{32,36}$/.test(last.id))return last.id;
  }catch{}
  const id=await accept(hash);
  try{localStorage.setItem(key,JSON.stringify({id,signature}))}catch{}
  return id;
}

// The static demo has one local identity. Never accept a client summary as a server signature.
function bbHistory({one,run,persist,refresh,locked,read,validate,expand,unpack,keyOf}){
  const ttl=7*86400000;
  const fresh=r=>Number.isSafeInteger(r?.finished)&&r.finished<=Date.now()+60000&&Date.now()<r.finished+ttl;
  const usable=r=>!r.detached&&fresh(r)&&r.state==="completed"&&r.errors===0;
  const exists=()=>one("SELECT name FROM sqlite_master WHERE type='table' AND name='bb_local_tests'",[])?.name==="bb_local_tests";
  function list(){
    if(!exists())return [];
    const result=one("SELECT '[' || group_concat(data,',') || ']' AS entries FROM bb_local_tests WHERE owner='local-preview'",[]);
    return JSON.parse(result.entries||"[]").sort((a,b)=>b.finished-a.finished);
  }
  function prepare(data,id,creating=false){
    if(isNewListing(data))throw Error("Для нового товара паспорт не нужен.");
    const row=exists()&&one("SELECT data FROM bb_local_tests WHERE owner='local-preview' AND id=?",[id]);
    if(!row||data.reportId)throw Error("Проверка недоступна.");
    const r=JSON.parse(row.data);
    if(!usable(r))throw Error("Паспорт недействителен. Пройдите новую проверку.");
    if(r.kind!==data.cat)throw Error("Выберите паспорт того же типа комплектующего.");
    if(r.kind==="laptop"){
      if(!creating||!/^laptop-[a-f0-9]{32}$/.test(id))throw Error("Создайте объявление из раздела «Мои тесты».");
      const ticket=id.slice(7);
      const uuid=ticket.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,"$1-$2-$3-$4-$5");
      if(one("SELECT id FROM lots WHERE id=? OR json_extract(data,'$.laptopReport.finished')=?",[uuid,r.finished]))throw Error("Паспорт уже прикреплён к объявлению.");
      const report=normalizeLaptop(r.notebook,ticket);
      if(report.ticket!==ticket||report.finished!==r.finished)throw Error("Паспорт не совпадает с проверкой.");
      checkIdentity(data.name,report.info);
      const {maker,model,family,fingerprint}=report.info;
      data.notebookPin={maker,model,family,fingerprint};
      data.laptopReport=report;
      return uuid;
    }
    validate(r,{kind:data.cat,issued:r.finished});
    bbApplyModel(data,r.model,crypto.randomUUID());
    data.hardwareCheck={...r,signed:false};
  }
  function attach(id,test){
    return locked(()=>{
      refresh();
      const row=read(id);
      if(!row)throw Error("Откройте свой черновик.");
      const data=JSON.parse(row.data);
      prepare(data,test);
      run("UPDATE lots SET data=?,state='ready' WHERE id=? AND seller='local-preview' AND state='draft' AND created=?",[JSON.stringify(data),id,row.created]);
      persist();
      localStorage.removeItem(keyOf(id.replaceAll("-","")));
    });
  }
  function renew(id){
    return locked(()=>{
      refresh();
      const row=one("SELECT data FROM lots WHERE id=? AND seller='local-preview' AND state='ready'",[id]);
      if(!row)throw Error("Обновите страницу объявления.");
      const data=JSON.parse(row.data);
      if(!data.hardwareCheck||data.reportId||fresh(data.hardwareCheck))throw Error("Паспорт ещё действует.");
      delete data.hardwareCheck;
      delete data.modelReview;
      run("UPDATE lots SET data=?,state='draft' WHERE id=? AND seller='local-preview' AND state='ready'",[JSON.stringify(data),id]);
      persist();
    });
  }
  async function receive(hash){
    const parts=/^#bb-history\/(gpu|cpu|ram|ssd|hdd|mb|laptop)\/([a-f0-9]{32})\/([a-f0-9]{64})$/.exec(hash);
    if(!parts)throw Error("Некорректный адрес передачи.");
    const [,kind,id,secret]=parts;
    const bytes=Uint8Array.from(secret.match(/../g),v=>parseInt(v,16));
    const encode=t=>new TextEncoder().encode(t);
    const macKey=await crypto.subtle.importKey("raw",bytes,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
    const mac=await crypto.subtle.sign("HMAC",macKey,encode("bb-tab-v1/"+id));
    const proof=Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,"0")).join("");
    const base="http://127.0.0.1:"+(40000+parseInt(id.slice(0,4),16)%8000)+"/bytebridge/";
    const request=(path,token)=>fetch(base+path,{credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",headers:{"X-ByteBridge-Job":token},signal:AbortSignal.timeout(45000)});
    const response=await request("result",proof);
    const laptop=kind==="laptop",prefix=laptop?"#laptop/":"#bb-result/"+id+".";
    const limit=laptop?190000:prefix.length+resultTokenLimit(kind);
    if(!response.ok||Number(response.headers.get("Content-Length"))>limit)throw Error("Тестер не ответил.");
    const fragment=await response.text();
    if(fragment.length>limit||!fragment.startsWith(prefix))throw Error("Неверная сводка.");
    const key=await crypto.subtle.importKey("raw",bytes,"AES-GCM",false,["decrypt","encrypt"]);
    let testId,normalized;
    if(laptop){
      const raw=Uint8Array.from(atob(fragment.slice(prefix.length)),c=>c.charCodeAt(0));
      const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:raw.slice(0,12),additionalData:encode("bb-laptop-1/"+id)},key,raw.slice(12));
      const packet=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(plain));
      const notebook=normalizeLaptop(await readPacket(packet,id,secret),id);
      if(!notebook.complete)throw Error("Базовый паспорт передаётся только из объявления.");
      const {maker,model,family}=notebook.info;
      const candidates=[family,model].filter(Boolean).flatMap(name=>[maker+" "+name,name]);
      const name=candidates.find(n=>{try{checkIdentity(n,notebook.info);return n.length<=180}catch{return false}});
      if(!name)throw Error("Не удалось проверить модель ноутбука.");
      testId="laptop-"+id;
      normalized={historyId:testId,kind,notebook,model:name,signed:false,buyer:false,state:"completed",errors:0,
        level:notebook.stages[0].level,finished:notebook.finished,elapsed:(notebook.finished-notebook.started)/1000};
    }else{
      if(!fragment.startsWith(prefix)||!/^[-_A-Za-z0-9]{40,52000}$/.test(fragment.slice(prefix.length)))throw Error("Неверная сводка.");
      const raw=Uint8Array.from(atob(fragment.slice(prefix.length).replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));
      const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:raw.slice(0,12),additionalData:encode("bb-history1/"+id+"/"+kind)},key,raw.slice(12));
      const r=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(await unpack(plain)));
      expand(r);
      validate(r,{kind,issued:r.finished});
      if(r.buyer||!r.level||r.version!=="0.8.0")throw Error("Нужен отчёт отдельной проверки.");
      testId=kind+"-"+r.finished;
      normalized={historyId:testId,signed:false,buyer:false};
      for(const k of ["v","version","kind","level","seconds","model","finished","state","elapsed","passes","errors","values","peaks","facts","reason","absent","missingCount","unit","truncated","gpuChart"])
        if(Object.hasOwn(r,k))normalized[k]=r[k];
    }
    await locked(()=>{
      refresh();
      run("CREATE TABLE IF NOT EXISTS bb_local_tests(id TEXT PRIMARY KEY,owner TEXT NOT NULL,data TEXT NOT NULL)",[]);
      run("INSERT OR IGNORE INTO bb_local_tests(id,owner,data) VALUES(?,'local-preview',?)",[testId,JSON.stringify(normalized)]);
      persist();
    });
    try{
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encode("bb-compare-v1/"+fragment)},key,encode('{"rows":[],"stored":true}'));
      await request("comparison",btoa(String.fromCharCode(...iv,...new Uint8Array(encrypted))));
    }catch{}
  }
  function detach(id,data){
    try{localStorage.removeItem(keyOf(id.replaceAll("-","")))}catch{}
    const old=data.hardwareCheck||data.laptopReport;
    if(!old||!Number.isFinite(old.finished))return;
    const historyId=data.laptopReport?"laptop-"+id.replaceAll("-",""):data.cat+"-"+old.finished;
    const report=data.laptopReport?{kind:"laptop",model:data.name,notebook:old,finished:old.finished}:old;
    run("CREATE TABLE IF NOT EXISTS bb_local_tests(id TEXT PRIMARY KEY,owner TEXT NOT NULL,data TEXT NOT NULL)",[]);
    run("INSERT OR IGNORE INTO bb_local_tests(id,owner,data) VALUES(?,'local-preview',?)",
      [historyId,JSON.stringify({...report,historyId,detached:true})]);
  }
  return {list,fresh,usable,prepare,attach,renew,receive,detach};
}
export async function bbReceiveStandalone(bridge,hash){
  const note=document.createElement("div");
  note.className="bb-result-banner";
  note.setAttribute("role","status");
  note.textContent="Получаем сводку из тестера. Разрешите доступ к локальной сети.";
  document.body.prepend(note);
  try{
    await bridge.archive.receive(hash);
    note.textContent="Проверка сохранена в «Мои тесты» в этом браузере.";
    setTimeout(()=>note.remove(),9000);
  }catch{
    note.setAttribute("role","alert");
    note.textContent="Не удалось сохранить тест. Оставьте тестер открытым, разрешите доступ к локальной сети и повторите сохранение в программе.";
  }
}
