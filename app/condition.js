import {currentTester,validCycle,boardFields,profiles} from "./tester-profile.js";

// BB-1 describes one run. Never accept a seller's grade or score.
// Check the reported safety limits against the profile requirements. Keep the rules identical for Pages, the API and signed receipts.
const version="BB-1";
const fmt=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:2});
const missing=reason=>({version,score:null,grade:null,stars:null,reason,steps:[]});
const positive=n=>Number.isFinite(n)&&n>0;
const count=n=>Number.isSafeInteger(n)&&n>=0;
export const gradeBands=[[90,"A",5],[80,"B",4],[60,"C",3],[40,"D",2],[0,"F",1]];
export function gradeFor(score){
  if(!Number.isInteger(score)||score<0||score>100)return {grade:null,stars:null};
  const [,grade,stars]=gradeBands.find(([min])=>score>=min);
  return {grade,stars};
}

export function assessCondition(r){
  const {kind:k,values:v,peaks:p,facts:f}=r||{};
  if(!Object.hasOwn(profiles,k)||![currentTester,"0.7.0"].includes(r.version)||r.v===1)
    return missing("Нужен отчёт поддерживаемого профиля тестера.");
  if(r.state==="fault"||r.errors>0)
    return missing("Есть ошибки сверки. Причину нужно выяснить до повторной проверки.");
  if(r.state!=="completed")return missing("Проверка прервана. Для оценки нужен полный цикл.");
  const invalid=missing("Данные неполны или противоречат друг другу. Повторите проверку.");
  if(!v||!p||!f||typeof r.model!=="string"||!validCycle(r)||
    !count(r.passes)||p.load>101||v.stressLoad<0||v.stressLoad>101||
    !Number.isFinite(r.elapsed)||r.elapsed<0||r.elapsed>r.seconds+(r.level&&["ssd","hdd","mb"].includes(k)?20:5)||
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
  const score=Math.max(0,Math.min(total,limit));
  return {version,score,...gradeFor(score),steps};
}
