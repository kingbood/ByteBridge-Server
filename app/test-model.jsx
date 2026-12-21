import React,{useEffect,useRef,useState} from "react";
let engine;
function preview(){
 if(!engine)engine=new Promise((resolve,reject)=>{
  const script=document.createElement("script");
  script.src="./about/test-models.js?v=156";
  script.onerror=reject;
  script.onload=()=>{
   try{
    const host=document.createElement("div");
    host.className="test-model-renderer";host.inert=true;
    document.body.append(host);
    resolve(window.createTestPreview(host));
   }catch(e){reject(e)}
  };
  document.head.append(script);
 }).catch(e=>{engine=null;throw e});
 return engine;
}
export function TestModel({report,dark,onOpen}){
 const dragged=useRef(false);
 const ref=useRef(null);
 const [failed,fail]=useState(false);
 useEffect(()=>{
  const canvas=ref.current;
  if(!canvas)return;
  let live=true,frame,scene,start,x=0,y=0;
  function paint(){
   if(!scene||frame)return;
   frame=requestAnimationFrame(()=>{
    frame=0;
    try{scene.paint(canvas,report,dark,x,y)}catch{fail(true)}
   })
  }
  const observer=new IntersectionObserver(entries=>{
   if(!entries.some(e=>e.isIntersecting))return;
   observer.disconnect();
   preview().then(s=>{if(live){scene=s;paint()}}).catch(()=>{if(live)fail(true)});
  });
  observer.observe(canvas);
  canvas.onpointerdown=e=>{dragged.current=false;canvas.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY,x,y]};
  canvas.onlostpointercapture=()=>start=null;
  canvas.onpointermove=e=>{if(start){if(Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)dragged.current=true;x=start[2]+(e.clientX-start[0])*.018;y=start[3]+(e.clientY-start[1])*.018;paint()}};
  canvas.ondblclick=()=>{x=y=0;paint()};
  canvas.onkeydown=e=>{
   if(e.key==="Home")x=y=0;
   else if(e.key==="ArrowLeft"||e.key==="ArrowRight")x+=e.key==="ArrowLeft"?-.2:.2;
   else if(e.key==="ArrowUp"||e.key==="ArrowDown")y+=e.key==="ArrowUp"?-.2:.2;
   else return;
   e.preventDefault();paint()
  };
  return ()=>{live=false;observer.disconnect();cancelAnimationFrame(frame)};
 },[report,dark]);
 return <div className="picture test-model">{failed?<span>3D недоступно</span>:<>
  <canvas ref={ref} onClick={e=>{if(!dragged.current&&e.button===0)onOpen?.()}} tabIndex={0} aria-label={"3D-модель · "+report.model+". Вращайте мышью или стрелками."}/>
  <span>↔ 3D</span></>}</div>;
}
