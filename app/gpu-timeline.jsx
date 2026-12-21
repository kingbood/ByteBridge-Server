import React,{useMemo,useState} from "react";

const names=["Прогрев","DirectX 11","Переход к OpenGL","Подготовка OpenGL","OpenGL"];
const time=ms=>[Math.floor(ms/60000),Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,"0")).join(":");
const reading=(n,unit)=>n==null?"—":n.toLocaleString("ru-RU",{maximumFractionDigits:1})+unit;

// SVG geometry stays fixed when moving the cursor. A missing channel breaks
// just its own line. No smoothing, synthetic zeroes or interpolated readings.
function path({samples,ms},key){
  let d="",pen=false;
  for(const s of samples){
    if(s[key]==null){pen=false;continue}
    const join=pen&&!s.gap;
    d+=(join?"L":"M")+(1000*s.ms/ms).toFixed(2)+" "+(100-s[key]).toFixed(1)+(join?"":"h0");
    pen=true;
  }
  return d;
}
function nearest(rows,at){
  let a=0,b=rows.length-1;
  while(a<b){
    const mid=(a+b)>>1;
    if(rows[mid].ms<at)a=mid+1;else b=mid;
  }
  return a&&at-rows[a-1].ms<rows[a].ms-at?a-1:a;
}

export function GpuTimeline({data}){
  const {samples,ms,starts}=data;
  const [picked,pick]=useState(null);
  const last=samples.length-1,index=Math.min(last,picked??last);
  const point=samples[index],percent=t=>100*t/ms+"%";
  const paths=useMemo(()=>({temp:path(data,"temp"),load:path(data,"load")}),[data]);
  function move(e){
    if(e.pointerType==="touch"&&e.type==="pointermove"&&!e.buttons)return;
    const rect=e.currentTarget.getBoundingClientRect();
    pick(nearest(samples,ms*(e.clientX-rect.left)/rect.width));
  }
  function key(e){
    const steps={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageUp:10,PageDown:-10,Home:-last,End:last};
    if(!Object.hasOwn(steps,e.key))return;
    e.preventDefault();
    pick(Math.max(0,Math.min(last,index+steps[e.key])));
  }
  const clock=time(point.ms)+"."+String(point.ms%1000).padStart(3,"0");
  const phase=names[point.code],heat=reading(point.temp," °C"),load=reading(point.load," %");
  return <figure className="pp-timeline">
    <figcaption><span>{phase}</span><b>{clock}</b></figcaption>
    <div className="pp-trace-values">
      <span className="heat">Температура <b>{heat}</b></span>
      <span className="load">Загрузка <b>{load}</b></span>
    </div>
    <div className="pp-trace-area">
      <div className="pp-trace-phases">
        <span style={{left:percent(starts[1]),width:percent(starts[2]-starts[1])}}>DirectX 11</span>
        <span style={{left:percent(starts[4]),right:0}}>OpenGL</span>
      </div>
      <div className="pp-trace-plot" role="slider" tabIndex={0} aria-label="Температура и загрузка GPU по времени"
        aria-valuemin={0} aria-valuemax={last} aria-valuenow={index} aria-valuetext={phase+" · "+clock+" · "+heat+" · "+load}
        onKeyDown={key} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);move(e)}}
        onPointerMove={move}>
        {[0,25,50,75,100].map(n=><span key={n} className="pp-trace-grid" style={{bottom:n+"%"}}><i>{n}</i></span>)}
        {[1,4].map(k=><span key={k} className="pp-trace-start" style={{left:percent(starts[k])}}/>)}
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          {["load","temp"].map(k=><path key={k} d={paths[k]} className={k==="temp"?"heat":"load"} vectorEffect="non-scaling-stroke"/>)}
        </svg>
        <span className="pp-trace-cursor" style={{left:percent(point.ms)}}>
          {["load","temp"].map(k=>point[k]!=null&&<i key={k} className={k==="temp"?"heat":"load"} style={{bottom:point[k]+"%"}}/>)}
        </span>
      </div>
      <div className="pp-trace-times">{[0,1,2,3,4].map(i=><span key={i}>{time(i*ms/4)}</span>)}</div>
    </div>
    <div className="pp-trace-nav">
      <button type="button" aria-label="Предыдущий замер" disabled={!index} onClick={()=>pick(index-1)}>‹</button>
      <span>{point.gap?"Пропуск перед замером":"Выберите точку на графике"}</span>
      <button type="button" aria-label="Следующий замер" disabled={index===last} onClick={()=>pick(index+1)}>›</button>
    </div>
  </figure>;
}
