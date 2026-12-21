// Display-only, never used for grading. Same five-byte record as Core/GpuTimeline.cs.
// Time delta in ms, two deci-units (1023 = unavailable), stage and gap flag.
// The two raw arrays use the same clock through the last GL sample. Later VRAM
// readings resume the original profile clock and must never enter this graph.
const phases=["gpuWarmup","render","handoff","gpuWarmup","render"];
const maximum=4800;
const unavailable=1023;
const encode=(value,max)=>Number.isFinite(value)&&value>=0&&value<=max?Math.round(value*10):unavailable;
export function packGpuTimeline(r){
  if(r?.results?.dualApi!==1||!Array.isArray(r.samples)||!Array.isArray(r.glSamples))return;
  const bytes=[];
  let previous=null,stage=-1;
  for(const [gl,rows] of [[false,r.samples],[true,r.glSamples]]){
    for(const s of rows){
      const code=gl?phases.indexOf(s?.phase,2):phases.indexOf(s?.phase);
      if(code<0||(!gl&&code>1))continue;
      const at=Math.round(s.sec*1000),dt=at-(previous??at);
      if(!Number.isFinite(s.sec)||!Number.isSafeInteger(at)||dt<0||dt>65535||
         code<stage||code>stage+1||bytes.length>=maximum*5)return;
      const heat=encode(s.temp,100),load=encode(s.load,100);
      bytes.push(dt&255,dt>>8,heat&255,load&255,(heat>>8)|((load>>8)<<2)|(code<<4)|(s.gpuTelemetryGap?128:0));
      previous=at;stage=code;
    }
  }
  if(stage===4)return "1."+btoa(String.fromCharCode(...bytes));
}
export function gpuTimeline(r){
  const token=r?.gpuChart;
  if(r?.kind!=="gpu"||r.values?.dualApi!==1||typeof token!=="string"||
     !token.startsWith("1.")||token.length>32002||!Number.isFinite(r.seconds))return null;
  let raw;
  try{raw=atob(token.slice(2))}catch{return null}
  if(raw.length%5)return null;
  let ms=0,stage=-1;
  const samples=[],starts=[];
  for(let i=0;i<raw.length;i+=5){
    const dt=raw.charCodeAt(i)+256*raw.charCodeAt(i+1), flags=raw.charCodeAt(i+4);
    const code=(flags>>4)&7;
    const heat=raw.charCodeAt(i+2)+((flags&3)<<8);
    const load=raw.charCodeAt(i+3)+((flags&12)<<6);
    if((!i&&dt)||code>4||code<stage||code>stage+1||
       (heat>1000&&heat!==unavailable)||(load>1000&&load!==unavailable))return null;
    ms+=dt;
    if(ms>1000*(r.seconds/2+790))return null;
    if(code!==stage)starts[code]=ms;
    samples.push({ms,code,temp:heat===unavailable?null:heat/10,load:load===unavailable?null:load/10,
      gap:!!(flags&128)||dt>2000});
    stage=code;
  }
  if(stage!==4||!ms)return null;
  if(r.state==="completed"&&(Math.abs(starts[1]-r.values.dxWarmupSec*1000)>1500||
     starts[2]-starts[1]<r.seconds*500-1500||starts[2]-starts[1]>r.seconds*500+30000||
     Math.abs(ms-starts[4]-600000)>3500))return null;
  return {samples,starts,ms};
}
