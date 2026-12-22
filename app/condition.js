import {currentTester,validCycle,boardFields,profiles,bbLoadSummary,gpuWarmupSeconds,boardAdvisoriesOnly} from "./tester-profile.js";
import {diskLife} from "./disk-evidence.js";

// BB-1 describes one run. Never accept a seller's grade or score.
// Check the reported safety limits against the profile requirements. Keep the rules identical for Pages, the API and signed receipts.
const version="BB-1";
const fmt=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:2});
const missing=reason=>({version,score:null,grade:null,stars:null,reason,steps:[]});
const positive=n=>Number.isFinite(n)&&n>0;
const count=n=>Number.isSafeInteger(n)&&n>=0;
// Called only after validCycle has matched the summary to each individual
// mark. Only repeat-checked manual faults count, regardless of inventory size.
const portPenalty=r=>r.kind==="mb"&&r.values.mbPortVersion===1?Math.min(50,r.values.mbPortFailed*10):0;
const portLabel=r=>"Не работают по повторной ручной проверке · "+r.values.mbPortFailed+" (по 10 баллов, максимум 50)";
export const gradeBands=[[90,"A",5],[80,"B",4],[60,"C",3],[40,"D",2],[0,"F",1]];
export function gradeFor(score){
  if(!Number.isInteger(score)||score<0||score>100)return {grade:null,stars:null};
  const [,grade,stars]=gradeBands.find(([min])=>score>=min);
  return {grade,stars};
}

export function assessLegacyCondition(r){
  const {kind:k,values:v,peaks:p,facts:f}=r||{};
  if(!Object.hasOwn(profiles,k)||![currentTester,"0.7.0"].includes(r.version)||r.v===1)
    return missing("Нужен отчёт поддерживаемого профиля тестера.");
  if(r.state==="fault"||r.errors>0)
    return missing("Есть ошибки сверки. Причину нужно выяснить до повторной проверки.");
  if(r.state!=="completed")return missing("Проверка прервана. Для оценки нужен полный цикл.");
  const invalid=missing("Данные неполны или противоречат друг другу. Повторите проверку.");
  if(!v||!p||!f||typeof r.model!=="string"||!validCycle(r)||
    !count(r.passes)||p.load>101||v.stressLoad<0||v.stressLoad>101||
    !Number.isFinite(r.elapsed)||r.elapsed<0||r.elapsed>r.seconds+gpuWarmupSeconds(k,v)+(r.level&&["ssd","hdd","mb"].includes(k)?20:5)||
    Object.values(v).some(n=>!Number.isFinite(n))||Object.values(p).some(n=>!Number.isFinite(n)||n<0))return invalid;
  const steps=[];
  let total=100,limit=100;
  const deduct=(label,points=0)=>{total-=points;steps.push([label,points?"−"+points:"✓"])};
  const cap=(label,n)=>{limit=Math.min(limit,n);steps.push([label,"до "+n])};
  function heat(name,margin){
    const d=Math.round(margin*100)/100;
    deduct(name+" "+fmt(d)+" °C",d>=15?0:d>=10?6:d>=5?16:30);
  }
  function area(label,size,capacity){
    const percent=100*size/capacity;
    if(!positive(capacity)){cap(label+" · общий объём неизвестен",79);return}
    const text=label+" · буфер "+fmt(percent)+" % от объёма";
    if(percent<5)cap(text,79);
    else if(percent<10)cap(text,89);
    else deduct(text);
  }
  if(k==="gpu"||k==="cpu"||k==="ram"){
    if(!positive(r.elapsed)||!positive(p.temp)||!positive(v.stopC)||
       (v.marginC!=null&&Math.abs(v.stopC-p.temp-v.marginC)>.051))return invalid;
    if(v.activeSec<r.elapsed/4)cap("Активная нагрузка меньше четверти цикла",79);
    if(k==="ram"){
      const capacity=Number(f["ОЗУ, МиБ"]);
      if(!count(v.bufferMiB)||("ОЗУ, МиБ" in f&&(!count(capacity)||capacity<v.bufferMiB)))return invalid;
      deduct("Проходы без ошибок · "+fmt(r.passes));
      area("ОЗУ",v.bufferMiB,capacity);
      if(p.memoryC==null)cap("Температура модулей неизвестна",89);
      else if(p.memoryC<5)return invalid;
      else heat("Запас DIMM",65-p.memoryC);
    }else{
      let margin=v.stopC-p.temp;
      if(k==="gpu"){
        const capacity=Number(f["VRAM, МиБ"]);
        if("VRAM, МиБ" in f&&(!count(capacity)||capacity<v.vramBufferMiB))return invalid;
        deduct("VRAM до и после прогрева, FP32 и целые числа без ошибок");
        if(r.version===currentTester)deduct("Direct3D 11 · "+fmt(v.dxFrames)+" пар кадров без ошибок");
        area("VRAM",v.vramBufferMiB,capacity);
        if(p.hotspot!=null)margin=Math.min(margin,(v.hotspotStopC??92)-p.hotspot);
        if(p.memoryC!=null)margin=Math.min(margin,(v.vramStopC??88)-p.memoryC);
      }else deduct(r.version===currentTester?"SHA-256, FP32 и целые числа без ошибок":"SHA-256 и FP32 без ошибок");
      heat(k==="gpu"?"Минимальный запас GPU":"Запас CPU",margin);
      const change=v.rateChangePct;
      if(change==null||v.earlyRate==null||v.lateRate==null)cap("Нет сравнения скорости по двум минутам",89);
      else {
        // Both medians and the percentage are independently rounded to 0.01.
        const {earlyRate:a,lateRate:b}=v;
        if(!positive(a)||!positive(b)||change<-100||
          change<100*((b-.005)/(a+.005)-1)-.0051||
          (a>.005&&change>100*((b+.005)/(a-.005)-1)+.0051))return invalid;
        deduct("Изменение скорости · "+(change>0?"+":"")+fmt(change)+" %",change>=-5?0:change>=-10?8:change>=-20?20:35);
      }
    }
  }else if(k==="ssd"||k==="hdd"){
    if(!positive(r.elapsed)||!positive(v.stopC)||!positive(p.temp)||v.readFailureOffset!=null||r.elapsed>r.seconds+(r.level?20:0))return invalid;
    const direct=r.level||v.sampleMiB===(k==="ssd"?128:256)&&positive(v.sampleReadMiBs);
    if(!direct&&(v.sampleMiB!=null||v.sampleReadMiBs!=null))return invalid;
    if(direct)deduct("SMART в норме · прочитано "+fmt(r.level?v.readUniqueMiB:v.sampleMiB)+" МиБ");
    else cap("Проверен только файл 64 МиБ",79);
    heat("Запас накопителя",v.stopC-p.temp);
    if(k==="ssd"){
      if(v.percentageUsed==null)cap("Доля использованного ресурса неизвестна",89);
      else if(!count(v.percentageUsed))return invalid;
      else deduct("Использовано ресурса · "+v.percentageUsed+" %",Math.round(.6*v.percentageUsed));
      if(v.mediaErrors==null)cap("Нет счётчика ошибок носителя",89);
      if(/nvme/i.test(f["Интерфейс"])&&v.criticalWarning==null)cap("Нет флагов предупреждений NVMe",89);
    }else{
      deduct("Нет переназначенных и ожидающих секторов");
      if(v.uncorrectable==null)cap("Нет счётчика неисправимых секторов",89);
      else deduct("Неисправимых секторов по SMART нет");
    }
  }else{
    const devices=Number(f["Опрошено устройств PnP"]);
    if(!count(devices)||!devices||!String(f.BIOS).trim()||
      Object.entries(v).some(([key,n])=>key.endsWith(" · ошибки PnP")&&n!==0))return invalid;
    deduct("BIOS прочитан, ошибок групп PnP нет");
    cap("Windows не проверяет контакты, слоты и питание",85);
    const groups=boardFields.map(name=>f[name+" · устройств"]);
    if(groups.some(n=>n!=null&&(!count(Number(n))||Number(n)>devices)))return invalid;
    if(groups.some(n=>n==null||String(n).trim()==="")||!(Number(groups[0])>0&&Number(groups[2])>0))
      cap("Неполная сводка групп или не видны PCI и USB вместе",75);
  }
  const penalty=portPenalty(r);
  if(penalty)steps.push([portLabel(r),"−"+penalty]);
  // BB-1 has a pre-existing motherboard cap. Deduct from the capped
  // result so the first reported fault always costs the same ten points.
  const score=Math.max(0,Math.min(total,limit)-penalty);
  return {version,score,...gradeFor(score),steps};
}

// BB-2 is a deterministic assessment of this cycle only. Neither an earlier
// grade nor data from other sellers enters the result. Retain the BB-1 gate
// (including its consistency checks) but discard its points and score caps.
export function assessCondition(r){
  const steps=[];
  let checks=0,passed=0,total=100;
  const coverage=()=>checks ? Math.round(100*passed/checks) : 0;
  const unavailable=reason=>({
    version:"BB-2",score:null,grade:null,stars:null,reason,steps,
    coverage:coverage(),confidence:"низкая",borderline:false,advice:""
  });
  const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  if(!record(r)||!record(r.values)||!record(r.peaks)||!record(r.facts)||
    Object.values(r.facts).some(x=>x!=null&&typeof x==="object")||
    typeof r.kind!=="string"||r.invalidSignature)
    return unavailable("Нет подходящего отчёта, чтобы присвоить класс.");
  const {kind:k,values:v,peaks:p,facts:f}=r;
  const advisories=boardAdvisoriesOnly(r);
  if(r.state==="fault"||r.errors!==0||r.severity==="critical"||r.severity==="review"||
    v.boardPnpErrors!=null&&v.boardPnpErrors!==0&&!advisories||
    ["wheaEvents","displayResets","thermalFlags","sensorLosses","slowdownFlags","diskEvents",
     "readErrors","mbPnpBlocking","boardPnpEvents","dxErrors","cpuIntegerErrors",
     "dx12Errors","rtErrors","vkErrors","vramInitialErrors","vramWarmErrors",
     "cpuFp64Errors","cpuVectorErrors","cpuFloatErrors","shaErrors","ramErrors",
     "gpuPreflightErrors","vramErrors","computeErrors","integerErrors","pnpGroupErrors",
     "criticalWarning","mediaErrors","pending","reallocated","uncorrectable"].some(key=>v[key]!=null&&v[key]!==0))
    return unavailable("Есть ошибки или предупреждения. Сначала выясните причину, не повышайте нагрузку.");
  const gate=assessLegacyCondition(r);
  if(r.signed===true&&r.condition?.version==="BB-1")return gate;
  if(gate.score===null)return unavailable(gate.reason.startsWith("Данные")
    ?"Показания неполны или противоречат друг другу. Проверьте отчёт и условия измерения.":gate.reason);

  // Equal-weight diagnostic criteria, distinct from the inventory field count.
  const criterion=(label,found,measurement)=>{
    checks++;
    if(found)passed++;
    steps.push([label,measurement??(found?"✓":"нет")]);
  };
  const deduct=(label,points)=>{
    total-=points;
    steps.push([label,points?"−"+points:"0"]);
  };
  const stress=["gpu","cpu","ram"].includes(k);
  const disk=k==="ssd"||k==="hdd";
  let reason="",warm=false,weak=false;
  const limited=message=>{reason ||= message};
  criterion(advisories||portPenalty(r)?"Автоматический цикл без блокирующих ошибок":"Полный цикл без ошибок",true);
  criterion("Уровень Standard или Pro",r.level>=2);
  if(stress){
    criterion("Под нагрузкой не менее четверти цикла",v.activeSec>=r.elapsed/4);
    if(v.activeSec<r.elapsed/4)limited("Под нагрузкой прошло меньше четверти цикла. Для оценки стабильности данных недостаточно.");
  }
  if(k==="gpu"||k==="ram"){
    const gpu=k==="gpu",size=gpu?v.vramBufferMiB:v.bufferMiB;
    const capacity=Number(f[gpu?"VRAM, МиБ":"ОЗУ, МиБ"]);
    criterion(gpu?"Проверка VRAM до и после прогрева":"Сверка данных ОЗУ",true);
    criterion("Известен общий объём памяти",positive(capacity));
    criterion("Размер блока не менее 10 % памяти",positive(capacity)&&size>=capacity/10);
    if(positive(capacity)&&size<capacity/100)
      limited("Блок теста меньше 1 % объёма памяти. Общий охват по одному блоку неизвестен.");
  }
  if(k==="gpu"||k==="cpu"){
    criterion("Вычисления без расхождений",true);
    criterion("Измерялось тепловое ограничение",v.throttleReads>0&&v.thermalFlags===0);
    if(k==="gpu"){
      if(v.gpuProof===1&&v.dxMode===1)
        limited("Слабый режим проверяет работу при умеренной нагрузке. Для класса состояния нужна подтверждённая высокая нагрузка.");
      criterion("Проверены кадры DirectX",r.version===currentTester);
      criterion("Есть показания горячей точки",p.hotspot>=5);
      criterion("Есть температура видеопамяти",p.memoryC>=5);
      const load=bbLoadSummary(r);
      weak=load?.status!=="Подтверждена";
      // Preserve coverage and confidence. Show the measured duration for adaptive runs.
      if(v.gpuProof===1){
        weak=v.dxMode===1;
        criterion("Высокая нагрузка выбранного режима",!weak);
        criterion("Графический бенчмарк DX11 · 30 с",true);
      }else if(load?.adaptive?.passed)criterion("Время при загрузке от 90 % (мин:с)",!weak,load.high);
      else criterion("Подтверждена длительная загрузка от 90 %",!weak);
    }else{
      criterion("Целочисленная проверка",v.cpuIntegerChecks>0);
      criterion("Вычисления двойной точности",v.cpuFp64Checks>0);
    }
    const compared=positive(v.earlyRate)&&positive(v.lateRate)&&Number.isFinite(v.rateChangePct);
    criterion("Сравнение скорости до и после прогрева",compared);
    if(compared)deduct("Изменение скорости "+fmt(v.rateChangePct)+" %",
      Math.min(45,Math.max(0,Math.round(-v.rateChangePct-5))));
  }
  if(k!=="mb"){
    // CPU temperature reported during a RAM test protects the host, not the DIMMs.
    const probes=k==="ram"?[["память",65,p.memoryC]]:[["основной датчик",v.stopC,p.temp]];
    if(k==="gpu"&&v.dualApi===1)probes.push(["OpenGL · ядро",v.glStopC,v.glPeakC],
      ["OpenGL · горячая точка",v.hotspotStopC,v.glHotspotC],["OpenGL · память",v.vramStopC,v.glMemoryC],
      ["DirectX · ядро",v.dxStopC,v.dxPeakC],["OpenCL · ядро",v.computeStopC,v.computePeakC]);
    if(k==="gpu")probes.push(["горячая точка",v.hotspotStopC??92,p.hotspot],["видеопамять",v.vramStopC??88,p.memoryC]);
    const measured=probes.filter(([, ,t])=>t>=5);
    criterion("Температура проверяемой детали",measured.length>0);
    if(measured.length){
      const [name,limit,temp]=measured.sort(([,a,b],[,c,d])=>(a-b)-(c-d))[0];
      const margin=Math.round((limit-temp)*100)/100;
      warm=margin<5;
      deduct("Запас "+fmt(margin)+" °C до порога "+fmt(limit)+" °C · "+name,
        Math.min(15,Math.max(0,Math.round(15-margin))));
    }
  }
  if(disk){
    const direct=!!r.level||positive(v.sampleMiB);
    criterion("Проверено состояние SMART",true);
    criterion("Чтение с диска напрямую",direct);
    criterion("Полное чтение накопителя",r.level===3);
    weak=r.level!==3;
    if(!direct)limited("Проверен только файл. Для оценки диска нужны результаты прямого чтения.");
    if(k==="ssd"){
      const life=diskLife(r);
      criterion("Известен износ SSD",!!life);
      criterion("Известны ошибки носителя",v.mediaErrors===0||v.uncorrectable===0);
      if(!life&&v.mediaErrors==null&&v.uncorrectable==null)
        limited("Неизвестны и износ SSD, и счётчики ошибок носителя.");
      if(life?.remaining)deduct(life.label+" "+life.percent+" %",Math.round(.6*(100-life.percent)));
      else if(life)deduct("Использованный ресурс записи "+life.percent+" %",Math.round(.6*life.percent));
    }else{
      criterion("Ожидающие и заменённые секторы проверены",true);
      criterion("Известны неисправимые ошибки",v.uncorrectable===0);
    }
  }
  if(k==="mb"){
    const groups=boardFields.map(name=>f[name+" · устройств"]);
    const detailed=groups.every(n=>n!=null&&String(n).trim())&&Number(groups[0])>0&&Number(groups[2])>0;
    criterion("Опрос устройств во времени",!!r.level);
    criterion("Сводка групп с PCI и USB",detailed);
    criterion(advisories?"Только замечания вне наблюдаемых групп PnP":"Ошибок подключённых устройств нет",v.boardPnpErrors===0||advisories);
    if(portPenalty(r))deduct(portLabel(r),portPenalty(r));
    if(!r.level||!detailed)limited("Нужны наблюдение за устройствами во времени и сведения обо всех группах, включая PCI и USB.");
    weak=true;
  }
  if(reason)return {...unavailable(reason),limited:true};
  const score=Math.max(0,total);
  const borderline=gradeBands.some(([min])=>min>0&&Math.abs(score-min)<=2);
  const scope=coverage();
  const robust=scope>=90&&!weak&&!warm&&!borderline&&r.signed===true&&!r.truncated&&r.level>=2;
  const confidence=scope<60?"низкая":robust?"высокая":"средняя";
  const advice=[];
  if(advisories)advice.push("Есть замечания Windows по периферии или драйверам. Балл платы не снижен.");
  if(k==="mb")advice.push(v.mbPortCount>0?
    "Ручные отметки участника показаны отдельно. Из них на балл влияют только неисправности при повторной проверке. Сверьте нужные разъёмы при получении.":
    "Класс относится к наблюдению Windows. Проверьте нужные разъёмы вручную.");
  if(warm)advice.push("Малый запас до остановки. Сначала проверьте охлаждение, не увеличивайте нагрузку.");
  if(borderline)advice.push("Результат близок к границе классов. Сравните с другим безопасным замером в тех же условиях.");
  return {version:"BB-2",score,...gradeFor(score),steps,coverage:scope,confidence,borderline,advice:advice.join(" ")};
}
