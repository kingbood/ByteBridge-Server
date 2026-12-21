import {gpuTimeline} from "./gpu-timeline.js";
import {assessCondition,gradeFor} from "./condition.js";
import {validCycle,currentTester} from "./tester-profile.js";
export const devices={mb:"Материнская плата",cpu:"Процессор",gpu:"Видеокарта",ssd:"SSD",hdd:"HDD",ram:"Оперативная память"};
export const inspection={charger:"Зарядка",screen:"Экран",keyboard:"Клавиши",touchpad:"Тачпад",camera:"Камера",mic:"Микрофон",speakers:"Динамики",ports:"Разъёмы",wifi:"Wi-Fi",bluetooth:"Bluetooth",hinges:"Петли"};
// The charger is a safety gate before load. Other reported faults cap the grade once.
const faultLimits={
 screen:[59,"Полосы или пятна могут мешать работе. Замена экрана бывает дорогой."],
 hinges:[79,"Люфт крышки может привести к повреждению корпуса или шлейфа экрана."],
 keyboard:[79,"Для набора текста может понадобиться внешняя клавиатура."],
 ports:[79,"Может не работать подключение монитора, накопителя или другой периферии."],
 wifi:[79,"Для доступа в интернет может потребоваться кабель или внешний адаптер."],
 touchpad:[89,"Для управления курсором может понадобиться мышь."],
 camera:[89,"Для видеозвонков может понадобиться отдельная камера."],
 mic:[89,"Собеседник может вас не слышать без гарнитуры."],
 speakers:[89,"Для прослушивания звука могут понадобиться наушники."],
 bluetooth:[89,"Беспроводные наушники или мышь могут не подключаться."]
};
const week=604800000;
export function normalizeLaptop(r,id,now=Date.now()){
 function check(ok){if(!ok)throw Error("Проверьте файл, привязку к объявлению и завершение всех этапов.");}
 const text=(s,n=96)=>{check(typeof s==="string"&&s.length<=n);return s.trim()};
 const {schema,ticket,started,finished,info}=r;
 const basic=schema==="bb-laptop-basic-1";
 if(basic){
  check(r.complete===false&&ticket===id.replaceAll("-","")&&Array.isArray(r.stages)&&!r.stages.length);
  check(!["grade","score","cooling"].some(k=>k in r)&&typeof info.online==="boolean"&&/^[a-f0-9]{64}$/.test(info.fingerprint));
 }else check(schema==="bb-laptop-1"&&r.complete===true&&(ticket==null||ticket===id.replaceAll("-","")));
 check(Number.isSafeInteger(started)&&Number.isSafeInteger(finished)&&started<finished&&finished<=now+60000&&now-finished<week);
 const maker=text(info.maker),model=text(info.model),family=text(info.family);
 check(maker&&(model||family)&&(basic||info.online===true)&&Array.isArray(info.batteries)&&info.batteries.length<=8);
 const batteries=info.batteries.map(({design,full})=>{
  check(Number.isSafeInteger(design)&&Number.isSafeInteger(full)&&design>0&&design<1e6&&full>0&&full<=design*1.25);
  return {design,full};
 });
 const manual=Object.fromEntries(Object.keys(inspection).map(k=>{
  check(["unknown","issue","ok"].includes(r.manual[k]));return [k,r.manual[k]];
 }));
 if(basic){
  const inventory={};
  for(const name of ["Плата","Процессор","ОЗУ по модулям","Графика","Накопители"]){
   if(r.inventory?.[name]!=null)inventory[name]=text(r.inventory[name],512);
  }
  return {schema,ticket,started,finished,info:{maker,model,family,batteries,online:info.online,fingerprint:text(info.fingerprint,64)},manual,inventory,stages:[],complete:false};
 }
 check(manual.charger==="ok"&&Array.isArray(r.stages)&&["mb,ssd,cpu,ram,gpu","mb,hdd,cpu,ram,gpu","mb,ssd,hdd,cpu,ram,gpu"].includes(r.stages.map(s=>s.kind).join(",")));
 let last=started;
 function fields(o,facts=false){
  check(o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length<=256);
  return Object.fromEntries(Object.entries(o).map(([k,v])=>{
   check(k.length<=100&&!/serial|серийн|__proto__|constructor/i.test(k)&&(facts?typeof v==="string"&&v.length<=156:Number.isFinite(v)));
   return [k,v];
  }));
 }
 const stages=r.stages.map((s,i)=>{
  const {v,kind,version,level,seconds,state,severity,errors,passes,elapsed,finished:end,missingCount}=s;
  check(v===2&&version===currentTester&&[1,2].includes(level)&&level===r.stages[0].level&&["ok","warning"].includes(severity));
  check(Number.isSafeInteger(end)&&end<=finished&&Number.isFinite(elapsed)&&end-last+2000>=(elapsed+(i?120:0))*1000);
  last=end;
  check(Number.isSafeInteger(missingCount)&&missingCount>=0);
  const stage={v,kind,version,level,seconds,state,severity,errors,passes,elapsed,finished:end,missingCount,model:text(s.model,98),values:fields(s.values),peaks:fields(s.peaks),facts:fields(s.facts,true)};
  check(Number.isSafeInteger(passes)&&passes>=0&&Object.values(stage.peaks).every(n=>n>=0));
  if("resumeCount" in stage.values)check(Number.isSafeInteger(stage.values.resumeCount)&&stage.values.resumeCount>0);
  check(validCycle(stage));
  if(s.gpuChart&&gpuTimeline({...stage,gpuChart:s.gpuChart}))stage.gpuChart=s.gpuChart;
  return stage;
 });
 let cooling;
 if(r.cooling!=null){
  const {peakCpu,peakGpu,cpuStop,gpuStop}=r.cooling;
  const legacy=cpuStop==null&&gpuStop==null;
  if(!legacy)check(Number.isInteger(cpuStop)&&cpuStop>=60&&cpuStop<=70&&Number.isInteger(gpuStop)&&gpuStop>=19&&gpuStop<=65);
  check(Number.isFinite(peakCpu)&&peakCpu>=5&&peakCpu<(legacy?60:cpuStop)&&Number.isFinite(peakGpu)&&peakGpu>=5&&peakGpu<(legacy?65:gpuStop));
  cooling=legacy?{peakCpu,peakGpu}:{peakCpu,peakGpu,cpuStop,gpuStop};
 }
 return {...(cooling?{cooling}:{}),schema,ticket:id.replaceAll("-",""),started,finished,info:{maker,model,family,batteries,online:true,...(info.fingerprint?{fingerprint:text(info.fingerprint,64)}:{})},manual,stages,complete:true};
}
export function laptopAdvice(r){
 const results=r.stages.map(assessCondition);
 const issues=[],unknown=[];
 for(const [k,name] of Object.entries(inspection)){
  if(r.manual[k]==="issue")issues.push(name);
  if(r.manual[k]==="unknown")unknown.push(name);
 }
 const battery=r.info.batteries.map(b=>Math.round(b.full*100/b.design));
 if(!battery.length)unknown.push("Ёмкость батареи");
 const weak=battery.some(n=>n<80);
 const graded=results.every(a=>a.grade&&Number.isFinite(a.score));
 const faults=Object.entries(faultLimits).filter(([k])=>r.manual[k]==="issue")
  .map(([k,[limit,effect]])=>({name:inspection[k],limit,effect})).sort((a,b)=>a.limit-b.limit);
 const score=r.complete&&graded&&results.length&&battery.length&&!weak&&r.manual.charger==="ok"
  ?Math.min(...results.map(a=>a.score),...faults.map(f=>f.limit)):null;
 const caution=r.stages.some((s,i)=>s.severity!=="ok"||results[i].borderline||results[i].confidence==="низкая"||results[i].score<80);
 const resumed=r.stages.filter(s=>s.values?.resumeCount>0).map(s=>devices[s.kind]);
 return {resumed,battery,issues,faults,unknown,results,score,grade:score==null?null:gradeFor(score).grade,
  verdict:issues.length?"Нужна дополнительная проверка":resumed.length||unknown.length||score==null||caution?"Стоит уточнить детали":"Можно рассмотреть покупку"};
}
