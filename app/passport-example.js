import {packRenderMinutes} from "./tester-profile.js";
// Only for the built-in training listing. This object never enters a user's lot or a receipt.
export function exampleCard() {
  const values={vramBufferMiB:2048,gpuPreflightErrors:0,vramRounds:42,vramInitialRounds:20,vramWarmRounds:12,
    vramPatterns:12,vramSegments:128,vramHostWords:42*128*256,
    dxFrames:12240,dxErrors:0,dxWidth:640,dxHeight:360,dxPixels:12240*640*360,dxFps:72,dxActiveSec:170,
    sceneFrames:24480,sceneElapsed:600,sceneAvg:40.8,sceneMin:32,sceneMax:54,
    dxMode:2,dxLoad:78,vramSec:118,stressSec:238,renderSec:600,warmVramSec:118,benchSec:119,
    computeErrors:0,integerErrors:0,integerRuns:64,vramErrors:0,checkedGflops:8340,stopC:80,marginC:13,activeSec:609,
    tempSamples:1100,idleC:37,meanC:58.3,stressMhz:2430,stressLoad:74,stressWatts:163,thermalFlags:0,throttleReads:1100,
    clockChangePct:-0.62,sensorLosses:0,powerFlags:0,slowdownFlags:0,wheaEvents:0,displayResets:0,
    earlyRate:8280,lateRate:8210,rateChangePct:-0.85};
  [38,42,45,41,39,43,40,44,37,39].forEach((fps,i)=>{
    const key="fpsBin"+Math.floor(i/3);
    values[key]=(values[key]||0)+fps*30*2**(17*(i%3));
  });
  Object.assign(values,packRenderMinutes([62,74,79,83,86,80,74,81,84,77].map((load,i)=>({phase:"render",sec:360+60*i,load})),1200));
  [41,44,47,51,54,57,60,62,64,65,66,67,65,66,67,66,65,66,65,65].forEach((n,i)=>values["minute"+(i+1)]=n);
  return {version:"0.8.0",kind:"gpu",seconds:1200,model:"NVIDIA GeForce RTX 4070",elapsed:1200,errors:0,passes:4096,
    state:"completed",values,peaks:{temp:67,load:87,mhz:2505,memoryMhz:10501,watts:194,rpm:1610},
    facts:{"VRAM, МиБ":"12288","Память по справочнику NVIDIA (не замер)":"GDDR6 или GDDR6X","Предел NVIDIA, °C":"90","Шина памяти, бит":"192","Производитель":"NVIDIA",
      "Датчик температуры":"NVIDIA NVML","Контроль троттлинга":"NVIDIA NVML"},
    absent:["Hotspot","Температура видеопамяти","Точный тип памяти","Все микросхемы VRAM","Идентификатор экземпляра","Часы работы и процент деградации GPU","3DMark Time Spy"],missingCount:7};
}
