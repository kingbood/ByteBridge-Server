import {gpu,software,model,poses} from "./cloud.js";

const {min,max,sin,cos,hypot,PI,random}=Math;
const clamp=x=>max(0,min(1,x));
const ease=x=>x*x*(3-2*x);
const low=navigator.deviceMemory<=4||innerWidth<700;
const pixel=()=>min(devicePixelRatio||1,low?1.4:1.75);
const motion=matchMedia("(prefers-reduced-motion: reduce)");
function size(canvas,ctx){
  const w=canvas.clientWidth,h=canvas.clientHeight,scale=pixel();
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  ctx.setTransform(scale,0,0,scale,0,0);
  return [w,h];
}
const paper=()=>!document.documentElement.classList.contains("dark");
function sky(){
  const light=paper();
  const cv=document.getElementById("sky"),ctx=cv.getContext("2d");
  const [w,h]=size(cv,ctx);
  for(let i=0;i<w*h/695;i++){
    const r=random()**5;
    ctx.fillStyle=random()<.17?(light?"#ae6014":"#ffcd8b"):(light?"#454950":"#9cc7ff");
    ctx.globalAlpha=.13+.53*r;
    ctx.beginPath();ctx.arc(random()*w,random()*h,.34+.82*r,0,PI*2);ctx.fill();
  }
}
// An inclined ring of grains surrounds the original, fully usable DOM passport.
function orbit(){
  const light=paper();
  const cv=document.getElementById("orbit"),ctx=cv.getContext("2d");
  const [w,h]=size(cv,ctx),radius=min(w*.38,h*.46,435);
  const clouds=Array.from({length:low?1400:2700},(_,i)=>({
    a:random()*PI*2,radius:1+(random()-.5)*random()**3*.62,layer:i%3,
    size:.4+random()**4*1.35,phase:random()*7
  }));
  const rings=[[-.69,1.14,.47],[.65,.99,.6],[-.23,.86,.94]];
  return (time,amount)=>{
    ctx.clearRect(0,0,w,h);
    ctx.save();ctx.translate(w*.5,h*.48);ctx.globalCompositeOperation=light?"source-over":"lighter";
    for(const [k,[tilt,rx,ry]] of rings.entries()){
      ctx.save();ctx.rotate(tilt+.045*sin(time*.43+k));
      ctx.globalAlpha=.23;ctx.lineWidth=.85;ctx.strokeStyle=light?(k===1?"#aa641e":"#42474e"):k===1?"#ffb151":"#6faaff";
      ctx.beginPath();ctx.ellipse(0,0,rx*radius,ry*radius,0,0,PI*2);ctx.stroke();
      for(const q of clouds){
        if(q.layer!==k)continue;
        const a=q.a+time*(k===1?-.083:.065),r=radius*q.radius*(1+amount*q.phase*.075);
        const x=cos(a)*r*rx,y=sin(a)*r*ry;
        ctx.fillStyle=light?(k===1?"#ad611a":q.phase>4?"#101318":"#575b61"):k===1?"#ffb955":q.phase>4?"#b9daff":"#4d97ff";
        ctx.globalAlpha=(.28+.32*(1+sin(q.phase+time*1.17)))*min(1,radius/300);
        ctx.fillRect(x,y,q.size,q.size);
      }
      const a=k*2.7+time*(k===1?-.18:.2),x=cos(a)*rx*radius,y=sin(a)*ry*radius;
      ctx.globalAlpha=.95;
      const halo=ctx.createRadialGradient(x,y,0,x,y,20);
      halo.addColorStop(0,"#fff");halo.addColorStop(.14,light?(k===1?"#bc782c":"#525760"):k===1?"#ffba61":"#6eaaff");halo.addColorStop(1,"transparent");
      ctx.fillStyle=halo;ctx.fillRect(x-20,y-20,40,40);ctx.restore();
    }
    ctx.restore();
  };
}

function sceneCloud(stage,changed){
  const which=+stage.dataset.model;
  const [pitch,yaw,roll,width,height]=poses[which];
  let canvas,engine,basic=false,inside=false,x=0,y=0,entry=performance.now(),duration=970;
  const v={power:0,mx:0,my:0,lagX:0,lagY:0};
  function shape(){
    const n=basic?.27:low?.49:1;
    engine.set(model(which,n,+(stage.dataset.lit||5)));
  }
  function resize(){
    v.w=stage.clientWidth;v.h=stage.clientHeight;
    v.pixel=basic?1:pixel();
    canvas.width=Math.round(v.w*v.pixel);canvas.height=Math.round(v.h*v.pixel);
    v.scale=min(v.w*.82/width,v.h*.86/height)*(which===0?.85:1);
    v.cx=v.w*.5;v.cy=v.h*.5;
    if(innerWidth<761)v.scale*=1.08;
    if(which===0){v.cx+=v.scale*16;v.cy+=v.scale*12}
    v.radius=Math.sqrt(3)*max(24,min(80,v.scale*19));
    v.pointSize=max(1.34,v.scale*.69+.65)*(basic?1.33:low?1.25:1);
    if(which===6)v.pointSize*=.85;
  }
  function create(fallback=false){
    canvas=document.createElement("canvas");
    stage.replaceChildren(canvas);
    let gl;
    if(!fallback){
      try{
        gl=canvas.getContext("webgl",{antialias:false,depth:false,stencil:false,alpha:true,powerPreference:"low-power"});
        if(gl)engine=gpu(canvas,gl);
      }catch{gl?.getExtension("WEBGL_lose_context")?.loseContext();return create(true)}
    }
    basic=!gl;
    if(basic)engine=software(canvas);
    else canvas.onwebglcontextlost=e=>{e.preventDefault();create(true);changed()};
    canvas.dataset.renderer=basic?"canvas":"webgl";
    canvas.onpointermove=e=>{
      const r=canvas.getBoundingClientRect();x=e.clientX-r.left;y=e.clientY-r.top;inside=true;
    };
    canvas.onpointerout=canvas.onpointercancel=()=>{inside=false};
    resize();shape();
  }
  create();
  return {
    resize,
    update(){shape();duration=530;entry=performance.now()},
    draw(time,now,dt,scatter,frozen){
      const on=inside&&!frozen;
      if(on){
        const gain=v.power?1-Math.exp(-dt/26):1;
        const dx=(v.mx-x)*gain,dy=(v.my-y)*gain;
        v.mx-=dx;v.my-=dy;v.lagX+=dx;v.lagY+=dy;
        const lag=v.power?Math.exp(-dt/76)*min(1,v.radius*.68/max(1,hypot(v.lagX,v.lagY))):0;
        v.lagX*=lag;v.lagY*=lag;
      }
      v.power+=((on?1:0)-v.power)*(1-Math.exp(-dt/(on?58:85)));
      if(frozen||(!on&&v.power<.003))v.power=v.lagX=v.lagY=0;
      v.time=time;
      v.burst=frozen?0:max(scatter,1-ease(clamp((now-entry)/duration)));
      v.pitch=pitch+.052*sin(time*.71)+v.power*(v.my/v.h-.5)*.24;
      v.yaw=yaw+.102*sin(time*.6)-v.power*(v.mx-v.cx)/v.w*.38;
      v.roll=roll+.028*sin(time*.5)+.095*v.burst;
      v.paper=paper();engine.draw(v);
    },
    dispose(){canvas.onwebglcontextlost=null;engine.dispose();canvas.remove()}
  };
}

export function animate(highlight){
  const scenes=[...document.querySelectorAll(".scene")].map(node=>({node,stage:node.querySelector(".stage")}));
  const button=document.getElementById("motion");
  let frozen=motion.matches,frame=0,last=0,t=0,dirty=true,layout=true,drawOrbit;
  const request=()=>{if(!frame&&!document.hidden)frame=requestAnimationFrame(paint)};
  const refresh=()=>{dirty=true;request()};
  const resize=()=>{layout=true;refresh()};
  function scroll(){
    const h=innerHeight;
    for(const [i,s] of scenes.entries()){
      const r=s.node.getBoundingClientRect(),distance=max(0,r.top,h-r.bottom);
      if(r.top<=h*.5&&r.bottom>h*.5)highlight(i);
      if(r.top>=h||r.bottom<=0){
        if(s.cloud){s.cloud.dispose();s.cloud=null}
        s.visible=false;continue;
      }
      s.visible=true;
      const d=frozen?0:clamp((distance/h-.1)/.82);
      s.node.style.setProperty("--shift",(r.top<0?-1:1)*d*49+"px");
      s.node.style.setProperty("--reveal",1-ease(d));
      s.burst=ease(clamp((distance/h-.16)/.78));
      if(s.stage&&!s.cloud)s.cloud=sceneCloud(s.stage,refresh);
    }
  }
  function paint(now){
    frame=0;
    if(document.hidden)return;
    const dt=min(70,now-last);
    if(!dirty&&dt<15)return request();
    last=now;
    if(layout){
      sky();drawOrbit=orbit();
      for(const s of scenes)s.cloud?.resize();
      layout=false;
    }
    if(dirty)scroll();
    dirty=false;
    if(!frozen)t+=dt/1000;
    if(scenes[0].visible)drawOrbit(t,scenes[0].burst);
    for(const s of scenes)if(s.visible&&s.cloud)s.cloud.draw(t,now,dt,s.burst,frozen);
    if(!frozen&&!document.querySelector("#drawer").open)request();
  }
  function state(){
    const label=frozen?"Включить анимацию":"Остановить анимацию";
    button.title=label;button.setAttribute("aria-label",label);
    button.querySelector("[data-icon=pause]").hidden=frozen;
    button.querySelector("[data-icon=play]").hidden=!frozen;
    refresh();
  }
  button.onclick=()=>{frozen=!frozen;state()};
  motion.onchange=()=>{frozen=motion.matches;state()};
  document.getElementById("drawer").addEventListener("close",refresh);
  document.addEventListener("visibilitychange",()=>{cancelAnimationFrame(frame);frame=0;refresh()});
  addEventListener("scroll",refresh,{passive:true});
  addEventListener("resize",resize);
  new MutationObserver(resize).observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
  new ResizeObserver(resize).observe(document.getElementById("sample"));
  document.fonts.ready.then(resize);
  state();
  return n=>{
    const s=scenes[1];
    if(+s.stage.dataset.lit===n)return;
    s.stage.dataset.lit=n;s.cloud?.update();refresh();
  };
}
