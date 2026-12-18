import React from "react";
import {bbLoadSummary} from "./tester-profile.js";

// The report records cumulative times, not a series of instantaneous loads.
export function LoadChart({r}){
  const v=r.values, total=v.dxObservedSec, high=v.dxHighSec, mid=v.dx70Sec;
  const avg=Number.isFinite(v.dxLoad)&&v.dxLoad>=0&&v.dxLoad<=100?v.dxLoad:null;
  const timed=Number.isFinite(total)&&total>0&&Number.isFinite(high)&&high>=0&&high<=total;
  const split=timed&&Number.isFinite(mid)&&mid>=high&&mid<=total;
  const time=n=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");
  const pct=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:1})+" %";
  const parts=split?[["До 70 %",total-mid],["70–89,9 %",mid-high],["От 90 %",high]]:
    timed?[["До 90 %",total-high],["От 90 %",high]]:[];
  const colors=["#84caff","#ffd16a","#88e5bd"];
  let offset=0;
  const stops=parts.map(([,n],i)=>{
    const start=offset;
    offset+=n*100/total;
    return colors[i]+" "+start+"% "+offset+"%";
  });
  const load=bbLoadSummary(r);
  const metrics=[["Режим",["","Слабый","Стандартный","Интенсивный"][v.dxMode]],["Разрешение",v.dxWidth&&v.dxHeight?v.dxWidth+" × "+v.dxHeight:null],["Цель",["","40–60 %","70–85 %",v.dxAdaptive===1?"90–100 %":"90–95 %"][v.dxMode]],
    ["Этап 3D",Number.isFinite(v.renderSec)&&time(v.renderSec)],
    ["Время с замерами",timed&&time(total)],
    ["В цели",Number.isFinite(v.dxTargetSec)&&time(v.dxTargetSec)],
    ["Охлаждение",v.dxCoolingSec>0&&time(v.dxCoolingSec)],
    ["Пик за весь тест",Number.isFinite(r.peaks?.load)&&pct(r.peaks?.load)],
    ["Стресс-тест · средняя",Number.isFinite(v.stressLoad)&&pct(v.stressLoad)]].filter(([,n])=>n);
  return <>
    <b>Загрузка в 3D</b>
    {avg!=null||timed?<div className="pp-chart">
      <div className="pp-ring" style={{background:"conic-gradient("+(timed?stops.join(","):"#84caff 0 "+avg+"%,#ffffff24 "+avg+"% 100%")+")"}}>
        <div><strong>{avg==null?"—":pct(avg)}</strong>в среднем</div>
      </div>
      <div>{timed?<><strong>Время · мин:с</strong>{parts.map(([k,n],i)=><div className="pp-key" key={k}>
        <i style={{background:colors[i]}}/>{k}<b>{time(n)}</b></div>)}</>:<>Средняя загрузка GPU<br/>DirectX 11</>}</div>
    </div>:<p>Нет замеров загрузки.</p>}
    {avg!=null&&avg<[0,40,70,90][v.dxMode]&&<p>Загрузка ниже цели.{v.dxCoolingSamples>0?" Тестер снижал её для охлаждения.":""}</p>}
    {load?.adaptive&&<p>Адаптивный тест · {load.adaptive.status}</p>}
    <div className="pp-table">{metrics.map(([k,n])=><div key={k}><span>{k}</span><b>{n}</b></div>)}</div>
  </>;
}
