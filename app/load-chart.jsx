import React from "react";
import {bbLoadSummary,renderMinutes} from "./tester-profile.js";


export function LoadChart({r}){
  const v=r.values, total=v.dxObservedSec;
  const avg=Number.isFinite(v.dxLoad)&&v.dxLoad>=0&&v.dxLoad<=100?v.dxLoad:null;
  const minutes=renderMinutes(r);
  const time=n=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");
  const pct=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:1})+" %";
  const load=bbLoadSummary(r);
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
    </figure>:<p>В этом отчёте нет поминутных замеров.</p>}
    {avg!=null&&avg<[0,40,70,90][v.dxMode]&&<p>Загрузка ниже цели.{v.dxCoolingSamples>0?" Тестер снижал её для охлаждения.":""}</p>}
    {load?.adaptive&&<p>Адаптивный тест · {load.adaptive.status}</p>}
    <div className="pp-table">{metrics.map(([k,n])=><div key={k}><span>{k}</span><b>{n}</b></div>)}</div>
  </>;
}
