import {gpuTimeline,packGpuTimeline} from "./gpu-timeline.js";
import {validGlRows,validGpuTimeline,packRenderMinutes,renderMinutes} from "./tester-profile.js";

// Display-only supplement. Never change the original evidence, expiry or grade.
export function localChartEligible(r){
  return r?.kind==="gpu"&&r.signed===false&&!r.buyer&&r.state==="completed"&&
    Number.isSafeInteger(r.finished)&&Number.isFinite(r.values?.dxLoad)&&!globalThis.bbPages?.pilot;
}
function identity(r){
  const v=r.values;
  return JSON.stringify([r.finished,r.model,r.version,r.seconds,r.level||0,r.passes,r.errors,
    r.unit||null,v.dxMode,v.dxWidth,v.dxHeight,v.dxFrames,v.dxLoad,v.dxObservedSec,v.dxHighSec,r.peaks?.temp,
    ...(v.dxWarmupSec==null?[]:[v.dxWarmupSec])]);
}
export function savedGpuTimeline(r){
  const original=gpuTimeline(r);
  if(original||r.values?.dualApi!==1||!localChartEligible(r))return original;
  try{
    const saved=JSON.parse(localStorage.getItem(cacheKey(r)));
    if(saved?.identity===identity(r))return gpuTimeline({...r,gpuChart:saved.gpuChart});
  }catch{}
  return null;
}
const cacheKey=r=>"bb:gpu-minutes:1:"+r.finished;
export function localMinutes(r){
  const original=renderMinutes(r);
  if(original.length||!localChartEligible(r))return {minutes:original};
  try{
    const archive=globalThis.bbPages?.archive?.list()||[];
    for(const entry of archive){
      const other=entry.kind==="laptop"?entry.notebook?.stages?.find(s=>s.kind==="gpu"):entry;
      if(other?.kind!=="gpu"||other.buyer||other.finished!==r.finished||identity(other)!==identity(r))continue;
      const minutes=renderMinutes(other);
      if(minutes.length)return {minutes,source:"Из «Моих тестов»"};
    }
  }catch{}
  try{
    const saved=JSON.parse(localStorage.getItem(cacheKey(r)));
    if(saved?.identity===identity(r)&&saved.values){
      const minutes=renderMinutes({seconds:r.seconds,values:saved.values});
      if(minutes.length)return {minutes,source:"Из JSON · только в этом браузере"};
    }
  }catch{}
  return {minutes:[]};
}
export function attachMinutes(r,file){
  const plan=file?.plan, v=file?.results;
  if(!localChartEligible(r)||!plan||plan.kind!=="gpu"||plan.scenario||plan.dxProbe||plan.combined||
    file.buyer||file.version!==r.version||Date.parse(file.finished)!==r.finished||file.model!==r.model||
    plan.seconds!==r.seconds||(plan.level||0)!==(r.level||0)||file.state!==r.state||
    file.errors!==r.errors||file.passes!==r.passes||!v||!Array.isArray(file.samples)||v.dxWarmupSec!==r.values.dxWarmupSec||
    (r.unit&&file.unitHash!==r.unit)||!Number.isFinite(file.elapsed)||Math.abs(file.elapsed-r.elapsed)>.051||
    ["dxMode","dxWidth","dxHeight","dxFrames","dxLoad","dxObservedSec","dxHighSec","dx70Sec","dxTargetSec","dxErrors"]
      .some(k=>r.values[k]!=null&&(!Number.isFinite(v[k])||Math.abs(r.values[k]-v[k])>.0051)))
    throw Error("Нужен исходный JSON именно этой проверки.");
  let sum=0,count=0,peak=-Infinity;
  for(const s of file.samples){
    if(Number.isFinite(s?.temp))peak=Math.max(peak,s.temp);
    if(s?.phase!=="render"||s.load==null)continue;
    if(!Number.isFinite(s.load)||s.load<0||s.load>100||!Number.isFinite(s.sec))throw Error("Некорректные замеры 3D.");
    sum+=s.load;count++;
  }
  const values=packRenderMinutes(file.samples,r.seconds,v);
  if(!count||!Object.keys(values).length)throw Error("В файле нет замеров загрузки 3D.");
  if(Math.abs((v.dualApi===1&&file.gpuTelemetry?.loadPoints?v.dxRawLoad:sum/count)-r.values.dxLoad)>.01||Math.abs(peak-r.peaks?.temp)>.01)
    throw Error("Замеры не совпадают с паспортом.");
  let gpuChart;
  if(r.values.dualApi===1){
    const same=["glFrames","glLoad","glHighSec","glPeakC","glSec","glExtensionSec"].every(k=>
      Number.isFinite(v[k])&&Math.abs(v[k]-r.values[k])<=.0051);
    gpuChart=packGpuTimeline(file);
    if(!same||!validGpuTimeline(file.samples,r.seconds,v,file.elapsed,file.gpuTelemetry)||!validGlRows(file)||!gpuTimeline({...r,gpuChart}))
      throw Error("Замеры двух движков не совпадают с паспортом.");
  }
  try{localStorage.setItem(cacheKey(r),JSON.stringify({identity:identity(r),values,gpuChart}))}
  catch{throw Error("Браузер не разрешил сохранить график.")}
}
