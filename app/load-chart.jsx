import React from "react";
import {attachMinutes,localMinutes,localChartEligible} from "./passport-minutes.js";
import {bbLoadSummary} from "./tester-profile.js";


// dxFps counts verified frame pairs per active second, not scene FPS.
function SceneFps({values:v}){
  const valid=n=>Number.isFinite(n)&&n>=0;
  const mean=valid(v.sceneAvg)?v.sceneAvg:
    valid(v.sceneFrames)&&Number.isFinite(v.sceneElapsed)&&v.sceneElapsed>0?v.sceneFrames/v.sceneElapsed:null;
  const readings=[["Средний",mean],["Минимум",v.sceneMin],["Максимум",v.sceneMax]];
  if(!readings.some(([,n])=>valid(n)))return <p>FPS сцены DirectX 11 в отчёте не сохранён.</p>;
  return <section className="pp-fps" aria-label="FPS сцены DirectX 11">
    <strong>FPS сцены DirectX 11</strong>
    <div>{readings.map(([label,n])=><div key={label}>
      <span>{label}</span>
      <b>{valid(n)?n.toLocaleString("ru-RU",{maximumFractionDigits:2}):"—"}</b>
    </div>)}</div>
  </section>;
}

export function LoadChart({r}){
  const v=r.values, total=v.dxObservedSec;
  const avg=Number.isFinite(v.dxLoad)&&v.dxLoad>=0&&v.dxLoad<=100?v.dxLoad:null;
  const [chart,setChart]=React.useState(()=>localMinutes(r));
  const [error,setError]=React.useState("");
  React.useEffect(()=>{setChart(localMinutes(r));setError("")},[r]);
  const {minutes,source}=chart;
  async function restore(event){
    const file=event.target.files?.[0];
    event.target.value="";
    if(!file)return;
    try{
      if(file.size>32*1024*1024)throw Error("Выберите JSON до 32 МБ.");
      attachMinutes(r,JSON.parse(await file.text()));
      setChart(localMinutes(r));setError("");
    }catch(e){setError(e instanceof SyntaxError?"Выберите JSON тестера.":e.message)}
  }
  const time=n=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");
  const pct=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:1})+" %";

  const metrics=[["Средняя загрузка 3D",avg!=null&&pct(avg)],["Режим",["","Слабый","Стандартный","Интенсивный"][v.dxMode]],["Разрешение",v.dxWidth&&v.dxHeight?v.dxWidth+" × "+v.dxHeight:null],["Цель",["","40–60 %","70–85 %",v.dxAdaptive===1?"90–100 %":"90–95 %"][v.dxMode]],
    ["Этап 3D",Number.isFinite(v.renderSec)&&time(v.renderSec)],
    ["Время с замерами",Number.isFinite(total)&&time(total)],
    ["В цели",Number.isFinite(v.dxTargetSec)&&time(v.dxTargetSec)],
    ["Охлаждение",v.dxCoolingSec>0&&time(v.dxCoolingSec)],
    ["Пик за весь тест",Number.isFinite(r.peaks?.load)&&pct(r.peaks?.load)],
    ["Стресс-тест · средняя",Number.isFinite(v.stressLoad)&&pct(v.stressLoad)]].filter(([,n])=>n);
  return <>
    <b>Загрузка в 3D</b>
    {minutes.length?<figure className="bb-temperatures pp-minutes">
      <figcaption>Средняя загрузка за минуту, %</figcaption>
      <div className="pp-scroll" tabIndex={0} role="group" aria-label="Загрузка GPU по минутам">
        <div className="bb-bars" style={{minWidth:minutes.length*21}}>
          {minutes.map((value,i)=>{
            const label="Минута "+(i+1)+" · "+(value==null?"нет замеров":value+" %");
            return <div key={i} title={label} aria-label={label} role="img">
              <span>{value??"–"}</span>
              <i style={{height:(value??0)+"%"}}/>
            </div>;
          })}
        </div>
        <div className="bb-axis" style={{minWidth:minutes.length*21}}>
          {minutes.map((_,i)=><span key={i}>{i+1}</span>)}
        </div>
      </div>
      <small>Минуты 3D-теста{minutes.length>12?" · листайте вправо":""}
        {r.seconds===2700?" · последняя 30 с":""}{minutes.includes(null)?" · прочерк — нет замеров":""}</small>
      {source&&<small>{source}</small>}
    </figure>:localChartEligible(r)?<>
      <p>Поминутных замеров в браузере нет. Выберите исходный JSON один раз. После обновления страницы график загрузится автоматически.</p>
      <label className="pp-restore">Выбрать JSON тестера<input type="file" accept=".json,application/json" onChange={restore}/></label>
      {error&&<p role="alert">{error}</p>}
    </>:<p>В этом отчёте нет поминутных замеров.</p>}
    <SceneFps values={v}/>
    {avg!=null&&avg<[0,40,70,90][v.dxMode]&&<p>Загрузка ниже цели.{v.dxCoolingSamples>0?" Тестер снижал её для охлаждения.":""}</p>}
    <div className="pp-table">{metrics.map(([k,n])=><div key={k}><span>{k}</span><b>{n}</b></div>)}</div>
  </>;
}

export function LoadCriterion({r,topic}){
  const adaptive=topic==="adaptive";
  const load=bbLoadSummary(r), v=r.values;
  const limit=adaptive?70:90;
  const status=adaptive?load?.adaptive?.status:load?.status;
  const seconds=adaptive?v.dx70Sec:v.dxHighSec;
  const longest=adaptive?v.dx70LongestSec:v.dxLongestHighSec;
  const plan=r.seconds/2;
  const known=load?.measured&&Number.isFinite(seconds)&&Number.isFinite(longest);
  const passed=adaptive?load?.adaptive?.passed:status==="Подтверждена";
  const clock=t=>Math.floor(t/60)+":"+String(Math.floor(t%60)).padStart(2,"0");
  const checks=[
    ["При загрузке от "+limit+" %",seconds,plan*.8],
    ["Подряд",longest,60],
    ["Замеры датчика",v.dxObservedSec,plan*.9]
  ];
  const reason=r.state!=="completed"?"Тест не завершён.":
    r.errors?"При проверке обнаружены ошибки.":
    !known?"В отчёте недостаточно замеров.":
    v.dxObservedSec>plan?"Время замеров превышает длительность этапа.":
    v.dxObservedSec<plan*.9?"Датчик передавал данные меньше 90 % времени.":
    seconds<plan*.8?"Карта работала при загрузке от "+limit+" % меньше 80 % времени.":
    longest<60?"Загрузка не держалась на этом уровне минуту подряд.":
    passed?"Все условия выполнены.":
    v.displayResets?"Зафиксирован сброс видеодрайвера.":
    v.wheaEvents?"Windows зарегистрировала аппаратные ошибки.":
    v.thermalFlags?"Сработало ограничение по температуре.":"Проверка не прошла все условия профиля.";
  return <>
    <b>{adaptive?"Адаптивный тест":"Длительная нагрузка"}</b>
    <p><strong>{status||"Нет данных"}</strong> · {reason}</p>
    <div className="pp-table">
      <div><span>Время, мин:с</span><b>Факт / минимум</b></div>
      {checks.map(([name,value,min])=><div key={name}><span>{name}</span>
        <b>{known?clock(value):"—"} / {clock(min)}</b></div>)}
    </div>
    {!passed&&known&&r.state==="completed"&&!r.errors&&seconds<plan*.8&&<small>Само по себе это не означает поломку.</small>}
  </>;
}
