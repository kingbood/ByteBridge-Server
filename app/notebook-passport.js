import {devices,deviceLabels,inspection,laptopAdvice,stagePlan,stageDuration} from "./laptop.js";
import {gradeFor} from "./condition.js";
import {measurementRows,duration,peakTemperature} from "./tester-metrics.js";
import {firmwareStatus} from "./firmware.js";
import {boardPorts,boardOverview,boardScope,inventoryScope,boardNotice} from "./board-evidence.js";
import {bbLevelDurations,bbLevelName,gpuTarget,bbLoadSummary} from "./tester-profile.js";

const number=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:2});
const probeNames={colors:"Цвета на экране",keys:"Разные клавиши",clicks:"Кнопки указателя",movement:"Движение указателя",audio:"Запуск звуковых каналов"};
function manualProbes(probes){
 const rows=[];
 for(const [k,label] of Object.entries(probeNames)){
  const n=probes?.[k];
  if(!(n>0))continue;
  const value=k==="movement"?"Зафиксировано":k==="keys"?String(n):n+" из "+(k==="colors"?5:2);
  rows.push([label,value]);
 }
 return rows;
}
function batteryRows(b){
 const rows=[["Проектная ёмкость",number(b.design)],["При полном заряде",number(b.full)]];
 if(!["cycles","remaining","percent","voltage","rate","charging","discharging"].some(k=>Object.hasOwn(b,k)))return rows;
 const value=(n,unit)=>n==null?"Нет данных":number(n)+" "+unit;
 rows.push(["Заряд при опросе",value(b.percent,"%")],["Остаток энергии",value(b.remaining,"мВт·ч")],
  ["Циклы зарядки",b.cycles?number(b.cycles):"Нет подтверждённых данных"],
  ["Напряжение",value(b.voltage,"мВ")],["Мощность батареи",value(b.rate,"мВт")],
  ["Состояние",b.charging?"Заряжается":b.discharging?"Разряжается":
   b.charging===false&&b.discharging===false?"Без заряда и разряда":"Нет данных"]);
 return rows;
}
function deviceRows(info,stages){
 const rows=[];
 if(!info?.devices||!Object.keys(info.devices).length)return rows;
 for(const [k,label] of Object.entries(deviceLabels)){
  const n=info.devices[k];
  const tested=stages.filter(s=>s.kind===k).length;
  let value=n==null?"Нет данных":n===0?"Windows не обнаружила":String(n);
  if(n>0&&["ssd","hdd"].includes(k))value+=" · под нагрузкой "+tested+" из "+n;
  if(k==="battery"&&n>info.batteries.length)value+=" · ёмкость известна для "+info.batteries.length;
  rows.push([label,value]);
 }
 rows.push(["Что означают числа","Это сведения Windows. Среди устройств могут быть внешние и виртуальные. Программа могла не распознать часть устройств. Обнаружение не подтверждает исправность."]);
 return rows;
}

// Illustrative data only, kept separate from the import and verification paths.
const samples=[
 [8,16,8,3250,96,48,93],[4,8,0,12450,87,46,87],[6,12,4,7300,90,50,84],
 [2,4,0,2480,95,42,90],[8,12,4,3180,96,48,94],[4,8,0,7240,90,51,89],
 [6,12,4,4510,94,52,86],[4,8,0,3750,95,44,92],[6,12,4,4160,94,50,91],[4,8,2,11700,85,49,85]
];
export function notebookData(p){
 if(p.invalidSignature)return null;
 const r=p.laptopReport;
 const n=!r&&p.seller==="demo"&&p.demo&&p.exampleNotebook;
 if(!r&&!n)return null;
 const [cores,threads,vram,hours,life,diskC,points]=n?samples[p.index]:[];
 const a=r&&laptopAdvice(r);
 const battery=a?a.battery:[n.battery];
 const score=a?a.score:n.battery<80?null:points;
 const rating={version:n?"Учебный пример":"BB-2",score,...gradeFor(score)};
 const rows=[],panels={};
 const add=(name,value,key)=>rows.push([name,value||"Нет данных",key]);
 const info=r?.info;
 const basic=r?.schema==="bb-laptop-basic-1";
 add("Модель",info?[info.maker,info.family||info.model].join(" "):p.name,"identity");
 add("Экран",n?n.screen:{ok:"Проверен вручную",issue:"Есть проблема",unknown:"Не проверен"}[r.manual.screen],"manual");
 panels.identity=info?[["Производитель",info.maker],["Семейство",info.family||"—"],["Код модели",info.model||"—"],["Питание",info.online?"От сети":"Сеть не подтверждена"],basic?["Проверка","Без нагрузки"]:["Весь цикл с паузами",duration((r.finished-r.started)/1000)]]:[["Ноутбук",p.name],["Экран",n.screen],["Питание","От сети"]];
 if(info){
  add("Отпечаток",p.notebookBound?"Сверка из заказа":info.fingerprint?info.fingerprint.slice(0,12).toUpperCase():"Нет данных","identity");
  panels.identity.push(["Привязка",p.notebookBound?"Сервер проверил итоговый отчёт из тестера. Отдельные замеры не передавались в реальном времени. После получения сверьте ноутбук из заказа.":info.fingerprint?"Локальный отпечаток для этого объявления. Сверьте устройство при встрече.":"Старый отчёт без отпечатка"]);
  panels.identity.push(["Границы сверки","Отпечаток относится к ноутбуку. Замена диска, памяти или другой детали может остаться незамеченной."]);
 }
 const stages=r?.stages||[
  ["mb","Системная плата",null,[["Ошибки устройств Windows",0],["Опрос платы","Завершён"]]],
  ["ssd",n.ssd+" ГБ",diskC,[["Наработка",hours+" ч"],["Остаток ресурса",life+"%"],["Ошибки чтения",0]]],
  ["cpu",n.cpu,n.cpuC,[["Ядра",cores],["Потоки",threads],["Ошибки вычислений",0]]],
  ["ram",n.ram+" ГБ",null,[["Тип","DDR4"],["Ошибки памяти",0]]],
  ["gpu",n.gpu,n.gpuC,[["Видеопамять",vram?vram+" ГБ":"Общая с ОЗУ"],["Рендеринг","DirectX 11"],["Ошибки видеопамяти",0]]]
 ].map(([kind,model,temp,extra])=>({kind,model,peaks:{temp},extra,seconds:bbLevelDurations[kind][1],errors:0,missingCount:0}));
 panels.condition=[["Итог",score==null?"Без класса":score+"/100"]];
 if(score==null){
  const missing=stages.filter((s,i)=>a&&(!a.results[i].grade||!Number.isFinite(a.results[i].score))).map(s=>devices[s.kind]);
  const reasons=[];
  if(missing.length)reasons.push("Без оценки по этапам — "+missing.join(", ")+". Откройте «Этапы и показатели» и проверьте причины.");
  if(!battery.length)reasons.push("Не удалось узнать ёмкость батареи. Проверьте её в Windows.");
  else if(battery.some(v=>v<80))reasons.push("У батареи осталось менее 80% исходной ёмкости. Уточните время работы и стоимость замены.");
  rating.reason=reasons.join(" ")||"Откройте показатели этапов, чтобы уточнить результаты.";
 }
 if(a?.resumed.length){
  add("С перерывами",a.resumed.join(", "),"condition");
  panels.condition.push(["Нагрузка с перерывами",a.resumed.join(", ")+" · за время паузы ноутбук мог остыть"]);
 }
 for(const {name,limit} of a?.faults||[])panels.condition.push([name,"Не выше "+gradeFor(limit).grade+" · "+limit+"/100"]);
 if(a?.unknown.some(label=>Object.values(inspection).includes(label)))panels.condition.push(["Непроверенные функции","Без снижения оценки"]);
 if(!battery.length||battery.some(v=>v<80))panels.condition.push(["Без класса",battery.length?"Осталось менее 80% ёмкости батареи":"Ёмкость батареи неизвестна"]);
 panels.missing=[];
 const planned=stages.reduce((sum,s)=>sum+stagePlan(s),0);
 const pauses=Math.max(0,stages.length-1)*120;
 panels.all=[["Режим","По очереди, по одному устройству каждого типа"],
  ["Уровень",bbLevelName(stages[0]?.level||2)],["Этапы по плану",duration(planned)],
  ["Паузы между этапами",duration(pauses)],["Сумма по плану",duration(planned+pauses)+" · без осмотра и подготовки"]];
 if(r&&!basic)panels.all.push(["Переданные данные","Сводка этапов, пики и счётчики. Подробный журнал измерений остаётся в тестере."]);
 if(r?.cooling){
  const {peakCpu,peakGpu}=r.cooling;
  add("Проба CPU + GPU",Math.round(peakCpu)+" / "+Math.round(peakGpu)+" °C","cooling");
  panels.cooling=[["Пик процессора",peakCpu.toFixed(1)+" °C"],["Пик графики",peakGpu.toFixed(1)+" °C"],
   ["Условия","Короткая совместная проба до 10 секунд. Не влияет на класс и не показывает нагрев в долгой игре."]];
  if(r.cooling.cpuStop&&r.cooling.gpuStop)panels.cooling.splice(2,0,["Пороги остановки CPU / GPU",r.cooling.cpuStop+" / "+r.cooling.gpuStop+" °C"]);
  panels.all.push(...panels.cooling.slice(0,2).map(([label,v])=>[label+" · вместе",v]));
 }else if(r)panels.all.push(["Совместная проба","Нет результата · не влияет на класс"]);
 for(const [i,s] of stages.entries()){
  const k=s.kind,label=devices[k],result=a?.results[i];
  const mark=result?.grade?result.grade+" · "+result.score+"/100":n?(k==="cpu"?points:Math.max(points,95))+"/100":"Без класса";
  const temp=peakTemperature(s);
  const size=s.facts?.["ОЗУ, МиБ"],bytes=s.facts?.["Ёмкость, байт"];
  const description=k==="ram"&&size>0?Number(size)/1024+" ГиБ":["hdd","ssd"].includes(k)&&bytes>0?Math.round(Number(bytes)/1e9)+" ГБ":s.model;
  add(label,n&&k==="mb"?"Опрос Windows":description,k);
  const ports=boardPorts(s);
  if(boardNotice(s))panels.condition.push(["Периферия и драйверы",boardNotice(s)]);
  if(ports?.rows.length){
    add("Разъёмы платы",boardOverview(s),k);
    if(ports.failed.length)panels.condition.push(["Отмечены неисправности вручную",ports.failed.map(p=>p.label).join(", ")]);
  }
  if(["cpu","gpu","ssd","hdd"].includes(k))add("Пик "+k.toUpperCase(),temp==null?null:temp+" °C",k);
  panels.condition.push([label,mark]);
  const load=r&&k==="gpu"?bbLoadSummary(s):null;
  const firmware=r&&k==="gpu"?firmwareStatus(s):null;
  if(r&&k==="gpu"){
   if(s.values?.dualApi===1)add("OpenGL · средняя загрузка",s.values.glLoad+" %",k);
   add("Режим GPU",gpuTarget(s.values).split(" · ")[0],k);
   if(load?.adaptive)add("Адаптивный стресс-тест GPU",load.adaptive.status,"adaptive");
   if(load&&!load.adaptive?.passed)add("Длительная нагрузка GPU",load.status,"sustained");
  }
  if(s.missingCount)panels.missing.push([label,s.missingCount+" пропусков в отчёте"]);
  panels[k]=[["Устройство",s.model],["План",duration(stagePlan(s))],["Оценка",mark],
   ...(n?[...(temp==null?[]:[["Пик температуры",temp+" °C"]]),...s.extra]:
   [["Длительность",duration(stageDuration(s))],["Статус",s.severity==="ok"?"Завершено":"Предупреждение"],["Ошибки",s.errors],
    ...(firmware?[["Подлинность VBIOS",firmware.status],["Сверка с эталоном",firmware.reference],...firmware.warnings.map(w=>["Обратите внимание",w])]:[]),
    ...(k==="gpu"?[["Режим DirectX 11",gpuTarget(s.values)],["Разрешение 3D",s.values.dxWidth+" × "+s.values.dxHeight]]:[]),
    ...(k==="mb"?[["Сведения прошивки",inventoryScope],["Разъёмы платы",ports?.rows.length?boardScope:"Отметок нет"]]:[]),
    ...(boardNotice(s)?[["Периферия и драйверы",boardNotice(s)]]:[]),
    ...(load?.adaptive?[["Адаптивный стресс-тест",load.adaptive.status],["GPU ≥ 70 % · мин:с",load.adaptive.duration]]:[]),
    ...(load?[["GPU ≥ 90 % · мин:с",load.high],...(load.adaptive?.passed?[]:[["Длительная нагрузка",load.status]]),["Как измеряли",load.details]]:[]),
   ...(result.reason||result.advice?[["Оценка BB-2",result.reason||result.advice]]:[]),...measurementRows(s,key=>!["dxMode","dxWidth","dxHeight","Длительность","Ошибки сверки"].includes(key))])];
 }
 const pct=fn=>battery.map(v=>number(fn(v))+"%").join(" · ");
 add("Ёмкость батареи",pct(v=>v),"battery");
 add("Износ батареи",pct(v=>Math.max(0,100-v)),"battery");
 panels.battery=battery.flatMap((v,i)=>[["Батарея "+(i+1),number(v)+"% от исходной"],...(info?batteryRows(info.batteries[i]):[])]);
 if(!battery.length)panels.battery.push(["Ёмкость","Нет данных контроллера. Износ неизвестен."]);
 panels.battery.push(["Источник",n?"Учебные значения":"Ёмкости указаны в единицах контроллера Windows. Заряд показывает запас энергии в момент опроса. Время автономной работы не измерялось."]);
 panels.manual=Object.entries(inspection).map(([k,label])=>[label,n?"Работает":{ok:"Работает",unknown:"Не проверено",issue:"Есть проблема"}[r.manual[k]]]);
 const detected=deviceRows(info,stages);
 if(detected.length){
  panels.devices=detected;
  add("Устройства Windows","Сведения об обнаружении","devices");
 }
 for(const label of a?.unknown||[])panels.missing.push([label,"Нет данных"]);
 if(basic){
  rating.version="Без нагрузки";
  rating.reason="Нагрев и стабильность под нагрузкой не проверялись.";
  panels.condition=[["Итог","Без оценки · проверка без нагрузки"]];
  panels.all=[["Источник","Сведения Windows без нагрузочных тестов"]];
  for(const [key,value] of Object.entries(r.inventory)){
   add(key,value,"all");panels.all.push([key,value]);
  }
 }else add("Ошибки тестов",String(stages.reduce((sum,s)=>sum+s.errors,0)),"all");
 add("Осмотр продавцом",a?.issues.length?"Есть проблемы":panels.manual.filter(([,v])=>v==="Работает").length+" из "+panels.manual.length,"manual");
 const probes=manualProbes(r?.inspectionTests);
 if(probes.length)panels.manual.push(["Действия в тестере","Это счётчики действий. Могли использоваться внешняя клавиатура или мышь. Видимость цветов и слышимость звука оценивает человек."],...probes);
 const header={kind:"laptop",signed:p.notebookBound===true,level:basic?null:r?.stages[0].level||2,seconds:planned+pauses,missingCount:stages.reduce((sum,s)=>sum+s.missingCount,0)+(a?.unknown.length||0)};
 return {rows,panels,header,rating,example:!!n,stages};
}

const effects={mb:"Встроенные устройства могут отключаться.",cpu:"При длительной работе программы могут замедляться или зависать.",ram:"Сбои памяти могут привести к потере несохранённой работы.",ssd:"При сбоях чтения файлы могут стать недоступны.",hdd:"При сбоях чтения файлы могут стать недоступны.",gpu:"В играх возможны полосы на экране и вылеты."};
export function notebookGuide(p){
 if(p.invalidSignature)return {title:"Подлинность отчёта не подтверждена",tone:"bad",problems:[{
  fact:"Подпись отчёта не прошла проверку.",effect:"На эти данные нельзя опираться.",question:"Попросите новую проверку из объявления."}]};
 const r=p.laptopReport,a=r&&laptopAdvice(r),n=!r&&p.seller==="demo"&&p.demo&&p.exampleNotebook;
 const problems=[];
 const add=(fact,effect,question)=>problems.push({fact,effect,question});
 if(r?.schema==="bb-laptop-basic-1"){
  add("Базовый паспорт без оценки. Нагрузочных тестов не было.","По сведениям Windows нельзя понять, перегревается ли ноутбук и как он работает при длительной нагрузке.","Попросите полный тест, если датчики доступны. При встрече сверьте ноутбук с паспортом из заказа и проверьте его в обычной работе.");
  if(r.manual.charger==="issue")add("Продавец отметил проблему с зарядкой.","Ноутбук может выключиться при разряде батареи.","Уточните причину и стоимость ремонта. Не подключайте повреждённое зарядное устройство.");
  if(/предупреждение Windows|неисправности/.test(r.inventory.Накопители||""))add("Windows предупреждает о состоянии накопителя.","Возможна потеря файлов.","Уточните состояние диска и стоимость его замены.");
 }
 for(const {name,effect} of a?.faults||[])add(name+" · продавец отметил проблему.",effect,"Попросите показать неисправность и узнайте стоимость ремонта.");
 if(a?.resumed.length)add("Проверка с перерывами — "+a.resumed.join(", ")+".","За время паузы ноутбук мог остыть. При длительной непрерывной нагрузке нагрев и сбои могут проявиться позже.","Если планируете долго играть или работать под нагрузкой, попросите продавца повторить указанные этапы без перерыва.");
 if(a?.unknown.length){
  const checks={
   charger:"Подключите зарядку и убедитесь, что заряд растёт.",
   screen:"Откройте однотонные изображения и проверьте экран на пятна и полосы.",
   keyboard:"Нажмите каждую клавишу в текстовом редакторе.",
   touchpad:"Проведите пальцем по всей поверхности тачпада, проверьте нажатия и прокрутку двумя пальцами.",
   camera:"Откройте камеру и проверьте изображение.",
   mic:"Запишите и прослушайте короткое голосовое сообщение.",
   speakers:"Включите запись и послушайте оба динамика.",
   ports:"Подключите устройства к нужным разъёмам.",
   wifi:"Подключитесь к Wi-Fi и откройте несколько страниц.",
   bluetooth:"Подключите наушники или мышь по Bluetooth.",
   hinges:"Плавно откройте крышку и убедитесь, что она держит угол без люфта."
  };
  const prompts=Object.keys(inspection).filter(k=>r.manual[k]==="unknown").map(k=>checks[k]);
  if(!a.battery.length)prompts.push("Попросите отчёт Windows о ёмкости батареи.");
  add("Нет данных — "+a.unknown.join(", ")+".","Без проверки можно пропустить неисправность.",prompts.join(" "));
 }
 const weak=(a?.battery||[n?.battery]).filter(v=>v<80);
 if(weak.length)add("Осталось "+Math.min(...weak)+"% исходной ёмкости батареи.","Без розетки ноутбук может работать заметно меньше.","Проверьте работу без зарядки и узнайте стоимость новой батареи.");
 r?.stages.forEach((s,i)=>{
  const adaptive=s.kind==="gpu"&&bbLoadSummary(s)?.adaptive;
  if(adaptive)add(adaptive.fact,adaptive.effect,adaptive.question);
  const v=a.results[i];
  const ports=boardPorts(s);
  if(ports?.failed.length)add("По повторной ручной проверке не работают — "+ports.failed.map(p=>p.label).join(", ")+".","Часть функций может быть недоступна.","Попросите показать их при получении.");
  if(boardNotice(s))add(boardNotice(s),"Часть периферии или программных компонентов может не работать.","Сверьте предупреждения в диспетчере устройств и проверьте нужные функции.");
  else if(s.severity!=="ok"||!v.grade||v.score<80||v.borderline||v.confidence==="низкая")
   add(devices[s.kind]+" · "+(v.reason||v.advice||"Нужна повторная проверка."),effects[s.kind],"Откройте показатели этапа и попросите повторить тест при вас.");
 });
 if(!n&&!r)add("Нет отчёта.","Состояние ноутбука неизвестно.","Попросите пройти диагностику.");
 if(n)add("При проверке процессор нагрелся до "+n.cpuC+" °C, графика — до "+n.gpuC+" °C.","Пиковая температура сама по себе не доказывает перегрев. При недостаточном охлаждении скорость может падать.",n.tip);
 if(r?.schema!=="bb-laptop-basic-1")add("Осмотр отмечает продавец. Тестер проверяет по одному устройству каждого типа.","Второй диск или другая видеокарта могут остаться без проверки.","Сверьте конфигурацию в Windows. Проверьте экран на однотонном фоне, петли, порты и все клавиши.");
 const title=problems.some(p=>p.fact.startsWith("Windows предупреждает"))?"Нужна дополнительная проверка":a?.verdict||(n&&!weak.length?"Можно рассмотреть покупку":"Стоит уточнить детали");
 return {title,tone:a?.issues.length?"bad":title.startsWith("Можно")?"ok":"review",problems};
}
