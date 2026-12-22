import {CardSources,MemoryResult} from "./gpu-details";
import {firmwareStatus} from "./firmware.js";
import {diskLife} from "./disk-evidence.js";
import {boardOverview,boardPorts,boardNotice} from "./board-evidence.js";
import {trustGaps} from "./tester-evidence.js";
import {unitReported} from "./identity.js";
import {LoadChart,LoadCriterion,TemperatureHistory} from "./load-chart";
import {RecoveryLink} from "./recovery-link";
import React, { useId, useState } from "react";
import { Star, Copy, ChevronDown } from "lucide-react";
import { assessCondition } from "./condition.js";
import { metrics, checkedTime, passportId, passportGuide } from "./passport";
import { duration } from "./tester-metrics";
import { gpuBenchPassed,gpuLoadPassed,currentTester, bbLoadRows, bbLevelName, bbPlanTime } from "./tester-profile.js";

function summaryRows(r,data){
  const values=Object.fromEntries(data.main);
  const model=(r.model||"Нет данных").replace(/^(?:NVIDIA )?GeForce /i,"");
  const field=(name,label=name)=>[label,values[name]??r.facts[name]??"Нет данных"];
  const rows=[["Модель",model]];
  const peak=field("Пик температуры");
  const volume=Number(r.facts["Ёмкость, байт"]);
  const num=n=>Number.isFinite(n)?n.toLocaleString("ru-RU"):"Нет данных";
  switch(r.kind){
    case "gpu": return [...rows,["Цикл GPU",duration(r.seconds||r.elapsed)],
      ...(r.values.dxMode?[["Режим 3D",["","Слабый","Стандартный","Интенсивный"][r.values.dxMode],"render"],["Загрузка 3D · средняя",Number.isFinite(r.values.dxLoad)?r.values.dxLoad.toLocaleString("ru-RU",{maximumFractionDigits:1})+" %":"Нет данных","render"]]:[]),
      ["Разрешение 3D",r.values.dxWidth&&r.values.dxHeight?r.values.dxWidth+" × "+r.values.dxHeight:"Нет данных","render"],
      ["Время DirectX 11",r.values.renderSec?duration(r.values.renderSec):"Нет данных","render"],
      ...(r.values.gpuProof===1?[
        ["Нагрузка режима",gpuLoadPassed(r)?"Подтверждена":"Не подтверждена","profile"],
        ["Бенчмарк 3D",gpuBenchPassed(r)?num(r.values.gfxFps)+" FPS":"Не подтверждён","benchmark"]
      ]:bbLoadRows(r)),
      field("Видеопамять"),field("Тип памяти"),field("Пик температуры","Температура GPU"),field("Ошибки VRAM","Ошибки памяти"),
      field("Буфер VRAM"),r.version===currentTester?[...field("DirectX 11","DirectX 11 · 3D"),"render"]:field("Проходы до / после прогрева","Проходы до / после"),
      field("ByteBridge OpenCL"),field("Ошибки FP32 / целых чисел","Ошибки FP32 / целых")];
    case "cpu": return [...rows,field("Ядра / потоки"),field("Сокет"),["Частота · пик",r.peaks.mhz>0?num(r.peaks.mhz)+" МГц":"Нет данных"],
      peak,field("Запас до остановки"),field("Скорость SHA-256"),field("Ошибки SHA-256 / FP32"),
      r.version===currentTester?["Целые · ошибки",num(r.values.cpuIntegerErrors)]:["Сверки FP32",num(r.values.cpuFloatChecks)],
      ["Стресс-тест",duration(r.elapsed)]];
    case "ram": return [...rows,field("Модулей"),field("Буфер ОЗУ"),field("Полных проходов"),field("Ошибки ОЗУ"),field("Пик DIMM"),
      field("Пик CPU"),field("Запас до остановки"),field("Настроено 1, MT/s","Модуль 1 · MT/s"),["Стресс-тест",duration(r.elapsed)]];
    case "mb": return [...rows,...data.main.slice(0,8).map(([label,value])=>[
      ({"Установленный процессор":"Процессор","Слоты RAM по SMBIOS":"Слоты ОЗУ","Опрошено устройств PnP":"Устройства PnP","Ошибки групп PnP":"Ошибки в группах PnP"})[label]||label,value
    ]),["Проверка портов",boardOverview(r),"ports"],...data.main.slice(8).map(([label,value])=>[label,value,/PnP|групп платы/.test(label)?"ports":"board"])];
    default: return [...rows,["Объём",volume>0?num(Math.round(volume/1e9))+" ГБ":"Нет данных"],
      field("SMART"),field("Наработка"),peak,field("Интерфейс"),field("Охват диска"),field("Без повторов"),
      ...(r.kind==="ssd"?[field(diskLife(r)?.label??"Ресурс SSD"),field("Ошибки носителя")]:
      [field("Переназначенные секторы","Переназначено"),["Ожидают / сбойные",num(r.values.pending)+" / "+num(r.values.uncorrectable)]]),
      [...field("Скорость чтения","Чтение без пауз"),"read"],[...field("4 КиБ"),"read"],[...field("Задержка p99"),"read"],
      ["Сверка номера с Windows",r.values.smartBinding===2?"Подтверждена":"Не подтверждена","identity"]];
  }
}

// A topic for each cell in the same order as the compact rows above.
const topics={
  gpu:["identity","cycle","vram","type","heat","vramErrors","buffer","passes","speed","compute"],
  cpu:["identity","processor","processor","speed","heat","heat","speed","compute","compute","cycle"],
  ram:["identity","modules","buffer","passes","ramErrors","heat","heat","heat","modules","cycle"],
  mb:["identity","identity","identity","identity","board","board","board","ports","ports","ports"],
  ssd:["identity","disk","smart","smart","heat","disk","read","read","wear","smart"],
  hdd:["identity","disk","smart","smart","heat","disk","read","read","smart","smart"]
};

import {notebookData} from "./notebook-passport.js";
import {devices} from "./laptop.js";
function NotebookDetails({book,topic}){
 const {panels,example,stages}=book;
 const gpu=stages.find(stage=>stage.kind==="gpu");
 if(gpu&&(topic==="adaptive"||topic==="sustained"))return <LoadCriterion r={gpu} topic={topic}/>;
 const table=k=><>
  {k==="gpu"&&gpu?.values&&<LoadChart r={gpu}/>}
  {k==="gpu"&&gpu?.values?.gpuProof===1&&<>
    <TemperatureHistory r={gpu} withLoad/>
    <details><summary>Карта и источники</summary><CardSources r={gpu}/></details>
    <details><summary>Проверка видеопамяти</summary><MemoryResult r={gpu}/></details>
  </>}
  <div className="pp-table">{panels[k].filter(([label])=>label!=="Как измеряли").map(([label,value],i)=><div key={i}><span>{label}</span><b>{value}</b></div>)}</div></>;
 return <>
  {example&&<b>Демонстрационные данные</b>}
  {topic==="condition"&&book.header.level!=null&&<p>Учитываем слабейший компонент и неисправности. Для класса нужны все оценки и ёмкость батарей от 80%. Пропуски осмотра балл не снижают.</p>}
  {topic==="missing"&&book.header.level!=null&&<p>По одному устройству каждого типа. Экран и разъёмы проверяет продавец.</p>}
  {table(topic)}
  {topic==="all"&&[...stages.map(s=>s.kind),"battery",...(panels.devices?["devices"]:[]),"manual"].map(k=><details key={k}><summary style={{cursor:"pointer",paddingBlock:8}}>{devices[k]||({battery:"Батарея",devices:"Устройства Windows",manual:"Осмотр продавцом"})[k]}</summary>{table(k)}</details>)}
 </>;
}
// Resolve each topic before reordering the compact fields.
function withTopics(fields,r){
  return fields.map(([name,value,topic],i)=>{
    const index=r?.kind==="gpu"&&i>1?i-(fields.length-topics.gpu.length):i;
    return [name,value,topic||topics[r?.kind]?.[index]];
  });
}

function Fields({fields,control,panel}){
  return fields.map(([name,value,topic],i)=><React.Fragment key={name}>
    <button type="button" className="pp-field" style={{order:2*i}} {...control(i)} aria-label={name+" · "+value}>
      <span>{name==="Адаптивный стресс-тест"?"Адаптивный тест":name}</span><b>{value}</b><ChevronDown aria-hidden="true" size={14}/>
    </button>
    {panel(i,topic,name)}
  </React.Fragment>);
}

// Only restore the open 3D panel on an actual page reload in the same tab.
function useReloadChart(r,fields,active,setActive){
  const key="bb:open-gpu-chart";
  const index=fields.findIndex(([label])=>label==="Загрузка 3D · средняя");
  React.useEffect(()=>{
    if(index<0||r?.kind!=="gpu")return;
    const token=JSON.stringify([location.hash,r.finished,r.model,r.seconds]);
    function save(){
      try{
        if(active===index)sessionStorage.setItem(key,token);
        else sessionStorage.removeItem(key);
      }catch{}
    }
    const restore=requestAnimationFrame(()=>{try{
      if(performance.getEntriesByType("navigation")[0]?.type==="reload"&&sessionStorage.getItem(key)===token){
        sessionStorage.removeItem(key);
        setActive(index);
      }
    }catch{}});
    window.addEventListener("pagehide",save);
    return ()=>{cancelAnimationFrame(restore);window.removeEventListener("pagehide",save)};
  },[active,index,r?.kind,r?.finished,r?.model,r?.seconds,setActive]);
}

function boardDisclosure(r){
  const ports=boardPorts(r);
  const manual=ports?.failed.length?"Участник отметил неисправности · "+ports.failed.length:
    ports?.rows.length?"Опрос Windows и отметки участника":"Без ручных отметок о разъёмах";
  return boardNotice(r)?manual+". Есть замечания по периферии или драйверам":manual;
}

function Readings({fields,r,detail,example,ok,notebook}){
  const rating=notebook?.rating??assessCondition(r);
  const [active,setActive]=useState(null);
  const id=useId();
  useReloadChart(r,fields,active,setActive);
  const toggle=(i,button)=>{
    setActive(prev=>prev===i?null:i);
    requestAnimationFrame(()=>{
      if(!button.isConnected)return;
      const rect=button.getBoundingClientRect();
      if(rect.top<0||rect.bottom>innerHeight-80)button.scrollIntoView({block:"center"});
    });
  };
  const control=i=>({"aria-expanded":active===i,"aria-controls":id+"-"+i,onClick:e=>toggle(i,e.currentTarget)});
  const panel=(i,topic,name)=>(
    <div key={i+"panel"} id={id+"-"+i} style={typeof i==="number"?{order:2*(i-i%2)+3}:undefined} className="pp-panel" hidden={active!==i}
         role="region" aria-label={name}>
      {active===i&&(topic==="condition"&&!notebook?<Calculation kind={r.kind} rating={rating} example={example}/>:detail(topic))}
    </div>
  );
  return <>
    {notebook&&!rating.grade?<div style={{fontSize:13,lineHeight:1.45,paddingBlock:8}}>
      <b>{r.level?"Без общей оценки":"Базовый паспорт · без оценки"}</b><div>{rating.reason}</div>
    </div>:<Scores {...rating} label={notebook&&example?"Демо-балл":<>Балл<br/>теста</>} control={control("condition")}/>}
    <RatingSummary rating={rating} control={control("condition")}/>
    {panel("condition","condition","Расчёт оценки состояния")}
    <div className="pp-fields">
      {ok&&!!r.level&&<button type="button" className="pp-field bb-level" {...control("all")}>
        <span>Уровень проверки</span><b>{bbLevelName(r.level)} · {bbPlanTime(r)}</b><ChevronDown aria-hidden="true" size={14}/>
      </button>}
      <Fields fields={withTopics(fields,r)} control={control} panel={panel}/>
    </div>
    <small className="passport-disclosure" role="status">
      {notebook?(example?"Демонстрационные данные · ноутбук не проходил проверку.":r.signed?"Сервер подписал итоговый отчёт из тестера. Осмотр со слов продавца. Отдельные этапы без онлайн-контроля.":"Локальный отчёт без подписи сервера · осмотр со слов продавца."):example?"Демо · расчёт по учебным данным.":<>
        {ok?(r.kind==="mb"?boardDisclosure(r):r.values.gpuProof===1?"Профиль пройден":"Ошибок не выявлено"):
          (r.state==="fault"?"Обнаружена ошибка. ":"Проверка не завершена. ")+(r.reason||"")}
        {!ok&&<RecoveryLink report={r}/>}
        {r.signed?" · Подпись сервера":" · Без подписи сервера"}
        {!unitReported(r)&&<><br/>Экземпляр не идентифицирован</>}
        {r.kind==="gpu"&&<><br/>VBIOS · {firmwareStatus(r).status}</>}
      </>}
    </small>
    <div className="pp-actions">
      <button type="button" {...control("all")}>Этапы и показатели<ChevronDown size={13} aria-hidden="true"/></button>
      <button type="button" {...control("missing")}>Не проверено · {notebook||example?r.missingCount:trustGaps(r).count}<ChevronDown size={13} aria-hidden="true"/></button>
    </div>
    {panel("all","all","Этапы и показатели")}
    {panel("missing","missing","Не проверено")}
  </>;
}

function Scores({grade,score,stars,label,control}){
  return <div className={"scores"+(control?" pp-rating":"")}>
    <div><small>Класс состояния</small><strong>{grade||"—"}</strong></div>
    <div><small>{label}</small><strong>{score??"—"}{score!=null&&<em>/100</em>}</strong></div>
    <div>
      <small>Оценка состояния</small>
      <span className="stars" aria-label={stars?stars+" из 5":"Без оценки"}>
        {[1,2,3,4,5].map(i=><Star key={i} size={19} aria-hidden="true" fill={i<=stars?"currentColor":"none"}/>)}
      </span>
    </div>
    {control&&<button type="button" className="pp-rating-toggle" {...control}
      aria-label={grade?"Как рассчитан класс "+grade+", "+score+" из 100, звёзд "+stars+" из 5":"Почему нет оценки"}
      title={grade?"Как рассчитана оценка":"Почему нет оценки"}><ChevronDown size={14} aria-hidden="true"/></button>}
  </div>;
}

function RatingSummary({rating,control}){
  const {version,coverage,confidence,borderline,grade}=rating;
  return <button type="button" className="bb-rating-summary" {...control}
    style={{display:"block",width:"100%",background:"none",border:0,padding:"7px 0 2px",color:"inherit",textAlign:"left",fontSize:12,lineHeight:1.4,cursor:"pointer"}}>
    <b>{version}</b>{coverage!=null&&<> · Охват критериев {coverage}% · Уверенность {confidence}</>}
    <br/><span style={{textDecoration:"underline",textUnderlineOffset:2}}>{!grade?"Почему нет класса":borderline?"На границе классов · посмотреть расчёт":"Как рассчитан класс"}</span>
  </button>;
}

function Calculation({kind,rating,example}){
  const {score,grade,stars,steps,reason,version}=rating;
  return <>
    <b>{grade?"Расчёт оценки":"Без оценки"} · <span className="pp-code">{version}</span></b>
    {version==="BB-2"&&<p>Охват показывает долю выполненных критериев проверки. Уверенность учитывает условия теста. Это не вероятность поломки.</p>}
    {rating.advice&&<p>{rating.advice}</p>}
    {reason?<><p>{reason}</p>{steps.length>0&&<div className="pp-table pp-steps">{steps.map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}</div>}</>:<>
      <div className="pp-table pp-steps">
        <div><span>{example?"Учебный пример":kind==="mb"?"Исходная оценка платы":"Полный цикл без ошибок"}</span><b>100</b></div>
        {steps.map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}
        <div><span>Класс {grade} · {"★".repeat(stars)}</span><b>{score}/100</b></div>
      </div>
      {steps.some(([,v])=>v.startsWith("до "))&&<p>После вычетов применяется самый низкий из указанных пределов.</p>}
      <p>Оценка относится к условиям этой проверки. По ней нельзя предсказать срок службы.</p>
    </>}
    <a className="bb-preview" href={passportGuide(kind)} target="_blank" rel="noopener noreferrer">{version==="BB-1"?"Справка о новой методике BB-2":"Шкала и правила расчёта"}</a>
  </>;
}

const priority={
  gpu:["Видеопамять","Температура GPU","Ошибки памяти","Ошибки сверки","Тип памяти","Частота ядра","Загрузка 3D · средняя","Цикл GPU","Нагрузка режима","Бенчмарк 3D","Адаптивный стресс-тест","Длительная нагрузка","Стресс-тест"],
  cpu:["Температура","Пик температуры","Ошибки вычислений","Ошибки SHA-256 / FP32","Стресс-тест","Троттлинг","Сокет","Ядра / потоки","Конфигурация","Запас до остановки"],
  laptop:["Ёмкость батареи","Осмотр продавцом","Ошибки тестов","Экран","Пик CPU","Пик GPU","Процессор","Видеокарта","Оперативная память","SSD"],
  ram:["Ошибки ОЗУ","Ошибки памяти","Объём","Буфер ОЗУ","Полных проходов","Модулей","Пик DIMM","Стресс-тест"],
  mb:["Проверка портов","Пик замечаний PnP","Вне групп платы","Ошибки в группах PnP","Устройства PnP","Тип компьютера","Режим загрузки","Сокет","Процессор","Температура VRM"],
  ssd:["SMART","Ресурс SMART","Остаток по SMART E7","Остаток по SMART","Ресурс SSD","Использовано ресурса","Ошибки носителя","Ошибки данных","Объём","Охват диска","Наработка","Пик температуры","Температура"],
  hdd:["SMART","Ожидают / сбойные","Переназначено","Нестабильные секторы","Переназначенные секторы","Объём","Охват диска","Наработка","Пик температуры","Температура"]
};
function LegacyInfo({name,value,fields}){
  const heat=/температур/i.test(name);
  const hint=heat?"Нагрев зависит от нагрузки и охлаждения. Уточните длительность теста.":
    /ошибк|сектор/i.test(name)?"Если значение выше нуля, запросите повторную проверку.":
    /час|наработк|деградац/i.test(name)?"Этот показатель не предсказывает оставшийся срок службы.":
    /серийн|модель/i.test(name)?"Сверьте маркировку на устройстве перед покупкой.":
    /не провер|нет данных/i.test(String(value))?"Результата нет. Уточните у продавца.":
    "Сверьте характеристику с данными производителя.";
  const related=fields.filter(([k])=>k!==name&&(heat?/троттлинг|стресс-тест|время нагрузки/i.test(k):k==="Модель"));
  return <><b>{name}</b><div className="pp-table">{[[name,value],...related].map(([k,v])=>
    <div key={k}><span>{k}</span><b>{v}</b></div>)}</div><p>{hint}</p></>;
}

function Brief({p,r,fields,example,notebook,ok,score,stars,grade,detail}){
  const [active,setActive]=useState(null);
  const id=useId();
  const control=i=>({"aria-expanded":active===i,"aria-controls":id+"-"+i,
    onClick:()=>setActive(old=>old===i?null:i)});
  const rating=notebook?.rating??(r?assessCondition(r):{grade:p.report?grade:p.grade,score,stars});
  const byName=new Map(withTopics(fields,r).map(row=>[row[0],row]));
  if(r?.level&&!notebook)byName.set("Проверка",["Проверка",bbLevelName(r.level)+" · "+bbPlanTime(r),"all"]);
  if(r?.kind==="gpu"&&r.peaks.mhz>0)byName.set("Частота ядра",["Частота · пик",Math.round(r.peaks.mhz)+" МГц","speed"]);
  const names=new Set(["Модель",...(priority[p.cat]||[]),"Проверка",...byName.keys()]);
  const rows=[...names].map(name=>byName.get(name)).filter(row=>row&&row[0]!=="Серийный номер"&&row[0]!=="Отпечаток");
  const visible=(r?rows:fields).slice(0,10);
  useReloadChart(r,visible,active,setActive);
  const demo=example||(!r&&!p.report&&p.seller==="demo");
  const note=demo?"Демо · состояние устройства не подтверждено.":
    notebook?(r.signed?"Подписана сводка · осмотр продавца":"Без подписи сервера · осмотр продавца"):
    !r?(p.report?"Стендовая проверка 16 МиБ":"Устройство не проверено"):
    (!ok||r.severity==="critical"?(r.state==="fault"||r.severity==="critical"?"Обнаружены проблемы":"Тест не завершён"):
    r.kind==="mb"?boardDisclosure(r):r.severity==="warning"?"Есть замечания":r.values.gpuProof===1?"Профиль пройден":"Ошибок не выявлено")+
    (r.signed?" · Подпись сервера":" · Без подписи сервера");
  return <>
    {notebook&&!rating.grade?<b className="pp-basic">{r.level?"Без общей оценки":"Базовый паспорт · без нагрузки и оценки"}</b>:
      <Scores {...rating} label={demo?"Демо-балл":p.report?"Балл стенда":"Балл теста"}/>}
    <div className="pp-fields">
      <Fields fields={visible} control={control} panel={(i,topic,name)=>
        <div className="pp-panel" role="region" aria-label={name} id={id+"-"+i}
          hidden={active!==i} style={{order:2*(i-i%2)+3}}>
          {active===i&&(r&&topic?detail(topic):<LegacyInfo name={name} value={visible[i][1]} fields={fields}/>)}
        </div>}/>
    </div>
    <small className="passport-disclosure">{note}{r?.values?.resumeCount>0||byName.has("С перерывами")?" · С перерывами":""}</small>
  </>;
}

export function PassportFace({p,toast,r,data,ok,example,detail,failure}){
  const card=React.useRef(null),id=useId();
  const [listing,setListing]=useState(false);
  const [opened,open]=useState(null);
  React.useLayoutEffect(()=>{
    setListing(!!card.current.closest(".product-detail"));
  },[p.id]);
  const compact=listing&&opened!==p.id;
  const notebook=p.cat==="laptop"?notebookData(p):null;
  if(notebook){
    r=notebook.header;example=notebook.example;ok=true;
    detail=topic=><NotebookDetails book={notebook} topic={topic}/>;
  }
  const legacy = !r || example;
  const { score, stars, grade, rows, hours, degradation } = !r ? metrics(p) : {};
  const code=passportId(p)||"№ "+p.id.slice(0,8).toUpperCase();
  const [copied,setCopied]=useState(false);
  async function copyId(){
    try{
      await navigator.clipboard.writeText(code);
      if(toast)toast("Скопировано");
      else {setCopied(true);setTimeout(()=>setCopied(false),1500)}
    }catch{toast?.(code)}
  }
  const number = new Intl.NumberFormat("ru-RU");
  const stamp = checkedTime(p);
  const date = stamp
    ? new Intl.DateTimeFormat("ru-RU", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Europe/Moscow",
      }).format(stamp) + " МСК"
    : "Дата недоступна";
  const fields=notebook?notebook.rows:r?summaryRows(r,data):[...rows,
    ["Часы работы",hours===null?"Нет данных":number.format(hours)+" ч"],
    ["Деградация",degradation===null?"Нет данных":number.format(degradation)+" %"]];
  const tag=legacy?(p.report?"Стенд":"Демо"):r.signed?"Подписан":r.imported?"JSON без подтверждения":"Локальный";
  return (
    <section ref={card} className={"passport passport-gloss"+(compact?" pp-brief":"")}>
      <div className="passport-topline"><span>BYTEBRIDGE / DEVICE IDENTITY</span><span className="sample">{tag}</span></div>
      <h2 className="passport-wordmark" aria-label="Hardware Passport — цифровой паспорт">
        <span className="passport-hardware" aria-hidden="true">Hardware</span>
        <span className="passport-digital" aria-hidden="true">Passport</span>
      </h2>
      <div className="row flex passid">
        <button
          onClick={copyId}
          title="Скопировать ID"
        >
          {copied?"Скопировано":code} <Copy size={14} />
        </button>
        <span>{legacy?(p.report?"Проверено ":"Демо от "):""}{date}</span>
      </div>
      {failure&&<div className="test-failure" role="status"><b>Проверка не пройдена</b>{failure}</div>}
      <div id={id} className="pp-body">
      {compact?<Brief key={p.id} {...{detail,p,r,fields,example,notebook,ok,score,stars,grade}}/>:<>
      {r?.values?.resumeCount>0&&<small className="passport-disclosure">Проверка с перерывами. Время простоя исключено из длительности нагрузки.</small>}
      {!r&&<Scores grade={p.report?grade:p.grade} score={score} stars={stars} label={p.report?"Балл стенда":"Демо-балл"}/>}
      {r?<Readings notebook={notebook} fields={fields} r={r} detail={detail} example={example} ok={ok}/>:<>
      <dl>
        {fields.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
      </dl>
      <small className="passport-disclosure">
        {p.report ? "Стендовая проверка 16 МиБ. Устройство не сертифицировано." : p.seller === "demo"
          ? "Пример результатов. Фактическое состояние устройства не подтверждено."
          : "Оборудование не тестировалось. Класс не присвоен."}
      </small>
      </>}
      </>}
      </div>
    {listing&&(r||fields.length>10)&&<button type="button" className="pp-expand" aria-expanded={!compact} aria-controls={id}
      onClick={event=>{
        const trigger=event.currentTarget;
        open(compact?p.id:null);
        requestAnimationFrame(()=>{
          if(!card.current)return;
          if(!compact&&card.current.getBoundingClientRect().top<0)card.current.scrollIntoView({block:"start"});
          if(compact&&trigger.getBoundingClientRect().top>innerHeight)card.current.querySelector(".scores,dl")?.scrollIntoView({block:"center"});
        });
      }}>{compact?"Развернуть паспорт":"Свернуть паспорт"}<ChevronDown size={16} aria-hidden="true"/></button>}
    </section>
  );
}
