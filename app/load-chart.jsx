import {StressConditions,GraphicsBenchmark} from "./gpu-details";
import React from "react";
import {GpuTimeline} from "./gpu-timeline.jsx";
import {attachMinutes,savedGpuTimeline,localMinutes,localChartEligible} from "./passport-minutes.js";
import {fpsMinutes,bbLoadSummary,gpuWarmupSeconds} from "./tester-profile.js";


// dxFps counts verified frame pairs per active second, not scene FPS.
function SceneFps({values:v}){
  const valid=n=>Number.isFinite(n)&&n>=0;
  const mean=valid(v.sceneAvg)?v.sceneAvg:
    valid(v.sceneFrames)&&Number.isFinite(v.sceneElapsed)&&v.sceneElapsed>0?v.sceneFrames/v.sceneElapsed:null;
  const readings=[["Средний","ср.",mean],["Минимум","мин.",v.sceneMin],["Максимум","макс.",v.sceneMax]];
  if(!readings.some(([,,n])=>valid(n)))return <>Нет данных</>;
  return <span className="pp-fps">{readings.map(([label,short,n])=>
    <span key={label}><abbr title={label}>{short}</abbr> <strong>{valid(n)?n.toLocaleString("ru-RU",{maximumFractionDigits:2}):"—"}</strong></span>
  )}</span>;
}

export function ClockHistory({r}){
  if(r.values.gpuProof!==1)return null;
  const minutes=Array.from({length:Math.max(0,Math.min(45,Math.ceil(r.seconds/120)))},(_,i)=>{
    const n=r.values["mhzBin"+Math.floor(i/4)];
    if(!Number.isSafeInteger(n)||n<0||n>=2**52)return null;
    return Math.floor(n/2**(13*(i%4)))%8192||null;
  });
  return minutes.some(Number.isFinite)?<MinuteChart minutes={minutes} r={r} mhz/>:
    <p>Замеров частоты GPU по минутам нет.</p>;
}

function CombinedChart({r,fallback}){
  const [revision,setRevision]=React.useState(0);
  const [error,setError]=React.useState("");
  const data=React.useMemo(()=>savedGpuTimeline(r),[r,revision]);
  if(data)return <GpuTimeline data={data}/>;
  async function restore(e){
    const file=e.target.files?.[0];
    e.target.value="";
    if(!file)return;
    try{
      if(file.size>32*1024*1024)throw Error("Выберите JSON до 32 МБ.");
      attachMinutes(r,JSON.parse(await file.text()));
      setRevision(n=>n+1);
    }catch(err){setError(err instanceof SyntaxError?"Выберите JSON тестера.":err.message)}
  }
  return <>
    <p>В сводке нет общего графика двух движков.</p>
    {localChartEligible(r)&&<label className="pp-restore">Добавить график из JSON этой проверки<input type="file" accept=".json,application/json" onChange={restore}/></label>}
    {error&&<p role="alert">{error}</p>}
    {fallback}
  </>;
}

export function TemperatureHistory({r,withLoad=false}){
  if(r.values.dualApi===1&&!withLoad)return <CombinedChart r={r} fallback={<TemperatureHistory r={r} withLoad/>}/>;
  if(withLoad&&savedGpuTimeline(r))return null;
  const total=r.seconds+(gpuWarmupSeconds(r.kind,r.values)||0);
  const minutes=Array.from({length:Math.max(0,Math.min(91,Math.ceil(total/60)))},(_,i)=>{
    const n=r.values["tBin"+Math.floor(i/6)];
    const peak=Number.isSafeInteger(n)&&n>=0&&n<2**48?Math.floor(n/256**(i%6))%256:null;
    return peak||r.values["minute"+(i+1)]||null;
  });
  return minutes.some(Number.isFinite)?<MinuteChart minutes={minutes} r={r} heat/>:
    <p>Замеров температуры GPU по минутам нет.</p>;
}

function MinuteChart({minutes,r,source,fps=false,mhz=false,heat=false}){
  const ceiling=heat?Math.max(1,...minutes,r.values.stopC||0):fps||mhz?Math.max(1,...minutes):100;
  const minWidth=minutes.length*(mhz?27:fps?(ceiling>=100?36:27):21);
  return <figure className="bb-temperatures pp-minutes">
      <figcaption>{heat?"Пик температуры GPU за минуту, °C":mhz?"Средняя частота GPU за минуту, МГц":fps?"Средний FPS за минуту":"Средняя загрузка за минуту, %"}</figcaption>
      <div className="pp-scroll" tabIndex={0} role="group" aria-label={heat?"Температура GPU по минутам":mhz?"Частота GPU по минутам":fps?"FPS по минутам":"Загрузка GPU по минутам"}>
        <div className="bb-bars" style={{minWidth:minWidth}}>
          {minutes.map((value,i)=>{
            const number=fps?value.toLocaleString("ru-RU",{maximumFractionDigits:2}):value;
            const label="Минута "+(i+1)+" · "+(value==null?"нет замеров":number+(heat?" °C":mhz?" МГц":fps?" FPS":" %"));
            return <div key={i} title={label} aria-label={label} role="img">
              <span>{fps?value.toLocaleString("ru-RU",{maximumFractionDigits:1}):heat&&value!=null?Math.round(value):value??"–"}</span>
              <i style={{height:100*(value??0)/ceiling+"%"}}/>
            </div>;
          })}
        </div>
        <div className="bb-axis" style={{minWidth:minWidth}}>
          {minutes.map((_,i)=><span key={i}>{i+1}</span>)}
        </div>
      </div>
      <small>{heat?"Минуты всего теста":"Минуты 3D-теста"}{heat&&r.values.dxWarmupSec>0?" с учётом прогрева":""}{minWidth>300?" · листайте вправо":""}
        {!heat&&r.seconds===2700?" · последняя 30 с":""}{minutes.includes(null)?" · прочерк — нет замеров":""}</small>
      {source&&<small>{source}</small>}
    </figure>;
}

function FpsRow({r}){
  const minutes=fpsMinutes(r);
  return <details className="pp-fps-row">
    <summary><span>FPS</span><SceneFps values={r.values}/></summary>
    {minutes.length?<MinuteChart minutes={minutes} r={r} fps/>:
      r.values.gpuProof===1?<p>Для графика нужны счётчики за каждую минуту и совпадение суммы пар с итогом 3D-этапа.</p>:
      <p>В отчёте нет полного набора замеров FPS по минутам. Для графика пройдите тест в версии 1.6.23 или новее.</p>}
  </details>;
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

  const metrics=[[v.dualApi?"DirectX 11 · средняя":"Средняя загрузка 3D",avg!=null&&pct(avg)],
    ["OpenGL · средняя",v.dualApi===1&&Number.isFinite(v.glLoad)&&pct(v.glLoad)],["FPS",<FpsRow key="fps" r={r}/>],["Режим",["","Слабый","Стандартный","Интенсивный"][v.dxMode]],["Разрешение",v.dxWidth&&v.dxHeight?v.dxWidth+" × "+v.dxHeight:null],["Цель",v.dualApi?"До 100 %":["","40–60 %","70–85 %",v.dxAdaptive===1?"90–100 %":"90–95 %"][v.dxMode]],
    [v.dualApi?"DirectX 11":"Этап 3D",Number.isFinite(v.renderSec)&&time(v.renderSec)],
    ["Время с замерами",v.gpuProof!==1&&Number.isFinite(total)&&time(total)],
    [v.dualApi?"DirectX от 90 %":v.dxWarmupSec>0?"В целевом диапазоне":"В цели",v.dualApi?time(v.dxHighSec):Number.isFinite(v.dxTargetSec)&&time(v.dxTargetSec)],
    ["Охлаждение",v.gpuProof!==1&&v.dxCoolingSec>0&&time(v.dxCoolingSec)],
    ["Пик за весь тест",Number.isFinite(r.peaks?.load)&&pct(Math.max(r.peaks.load,v.glLoadPeak??0))],
    [v.gpuProof===1?"OpenCL · средняя":"Стресс-тест · средняя",Number.isFinite(v.stressLoad)&&pct(v.stressLoad)]].filter(([,n])=>n);
  return <>
    <b>{v.dualApi?"DirectX 11 + OpenGL":v.gpuProof===1?"Стресс-тест · 3D":"Загрузка в 3D"}</b>
    {v.dualApi===1?<CombinedChart r={r} fallback={minutes.length?<MinuteChart minutes={minutes} r={r} source={source}/>:null}/>:
      minutes.length?<MinuteChart minutes={minutes} r={r} source={source}/>:localChartEligible(r)?<>
      <p>Поминутных замеров в браузере нет. Выберите исходный JSON один раз. После обновления страницы график загрузится автоматически.</p>
      <label className="pp-restore">Выбрать JSON тестера<input type="file" accept=".json,application/json" onChange={restore}/></label>
      {error&&<p role="alert">{error}</p>}
    </>:<p>В этом отчёте нет поминутных замеров.</p>}
    {v.gpuProof!==1&&avg!=null&&avg<[0,40,70,90][v.dxMode]&&<p>Загрузка ниже цели.{v.dxCoolingSamples>0?" Тестер снижал её для охлаждения.":""}</p>}
    <div className="pp-table">{metrics.map(([k,n])=>k==="FPS"?n:<div key={k}><span>{k}</span><b>{n}</b></div>)}</div>
    {v.gpuProof===1&&<>
      <StressConditions r={r}/>
      <ClockHistory r={r}/>
      <small>FPS стресс-теста учитывает только пары кадров со сверкой. {v.dxContinuous===1?
        <>Дополнительные отрисовки создают нагрузку и не входят в FPS.{Number.isSafeInteger(v.dxStressDraws)&&v.dxStressDraws>=0&&" Всего таких отрисовок — "+v.dxStressDraws.toLocaleString("ru-RU")+"."}</>:
        "Сложность сцены меняется в ходе нагрузки."}</small>
      <GraphicsBenchmark r={r}/>
    </>}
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
    v.dxObservedSec>plan+(v.gpuProof===1?2:0)?"Время замеров превышает длительность этапа.":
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
