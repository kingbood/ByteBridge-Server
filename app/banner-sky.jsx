import React,{useEffect,useRef} from "react";

// Hardware Tester, Scenes/scene.js stream(). Same seeded coordinates and clock.
// Cache the radial point shader in a sprite strip to avoid extra WebGL contexts.
const smooth=(a,b,x)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
function sprites(){
 const sheet=document.createElement("canvas");
 sheet.width=32*32;sheet.height=32;
 const c=sheet.getContext("2d"),image=c.createImageData(sheet.width,32);
 for(let i=0;i<32;i++)for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  const r=Math.hypot(x-15.5,y-15.5)/32,p=i/31;
  const a=1-.78*smooth(.06,.25,r)-.22*smooth(.09,.5,r);
  image.data.set([255*(.4+.55*p),255*(.69+.29*p),255,255*a],4*(y*sheet.width+i*32+x))
 }
 c.putImageData(image,0,0);
 return sheet;
}
let atlas;
export function BannerSky(){
 const ref=useRef(null);
 useEffect(()=>{
  const canvas=ref.current,ctx=canvas.getContext("2d"),motion=matchMedia("(prefers-reduced-motion: reduce)");
  if(!ctx)return;
  atlas??=sprites();
  let seed=762;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pts=Float32Array.from({length:6300},rand);
  let frame,density=1,count=0,last=0,clock=0,visible=false;
  function paint(now){
   if(!visible||document.hidden)return;
   if(!motion.matches)frame=requestAnimationFrame(paint);
   if(last&&now-last<15)return;
   if(last)clock+=Math.min(.13,(now-last)/1000);
   last=now;
   const w=canvas.width,h=canvas.height,t=clock*.18;

   ctx.clearRect(0,0,w,h);
   for(let i=0;i<count*3;i+=3){
    const s=pts[i+2],depth=s*83%1,bend=pts[i+1]-.5;
    const x=(pts[i]+t*(.034+.044*depth))%1*2.08-1.04;
    const drift=Math.sin(x*2.93-t+s*.5);
    let y=s>.6?.45*Math.cos(x*3.4+t*.57)-.08:.43*drift+.11*Math.sin(x*5.7+t*.74)-.05;
    y+=bend*(.18+.95*bend*bend+.19*depth)+.055*Math.cos(t+s*9);
    if(s>.83)y=1.65*bend+.085*drift;
    const glow=depth**3,pulse=.5+.5*Math.sin(t*2.1+s*187);
    const size=Math.max(1.8,Math.min(9,(2.3+glow*4.3+pulse*.5)*density));
    if(Math.abs(y)>=.86)continue;
    ctx.globalAlpha=(1-smooth(.62,.86,Math.abs(y)))*(.27+.43*glow+.13*pulse);
    ctx.drawImage(atlas,Math.round(pulse*31)*32,0,32,32,((1+x)*w-size)/2,((1-y)*h-size)/2,size,size)
   }
  }
  function resume(){
   cancelAnimationFrame(frame);last=0;
   if(visible&&!document.hidden)frame=requestAnimationFrame(paint)
  }
  const resize=new ResizeObserver(()=>{
   const d=Math.min(2,devicePixelRatio);
   const width=canvas.clientWidth,height=canvas.clientHeight;
   canvas.width=Math.round(width*d);canvas.height=Math.round(height*d);
   density=canvas.width/(width||1);
   count=width?Math.min(2100,Math.max(320,Math.round(canvas.width*canvas.height/(density*density*134)))):0;
   resume()
  });
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resume()});
  resize.observe(canvas);observer.observe(canvas);
  document.addEventListener("visibilitychange",resume);motion.addEventListener("change",resume);
  return ()=>{observer.disconnect();resize.disconnect();cancelAnimationFrame(frame);motion.removeEventListener("change",resume);document.removeEventListener("visibilitychange",resume)}
 },[]);
 return <canvas aria-hidden="true" className="promo-sky" ref={ref}/>;
}
