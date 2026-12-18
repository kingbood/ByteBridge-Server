import {model} from "../public/about/cloud.js";

const clamp=x=>Math.max(0,Math.min(1,x));
function ease(x){x=clamp(x);return x*x*(3-2*x)}
// Camera target, vertical field in model units and three viewing angles.
// Keep the processor and graphics package soldered to the PCB throughout.
const shots=[
 [0,60,0,275,.32,-.4,.08],
 [0,55,0,277,.52,-.21,.04],
 [0,3,-4,184,1.05,-.21,.13],
 [48,5,26,54,1.22,-.12,.19],
 [-27,3,-4,45,1.14,.18,-.12],
 [-23,5,28,49,1.31,-.16,.19],
 [31,3,-4,51,1.20,-.16,.12],
 [0,60,0,275,.32,-.4,.08]
];
function camera(p){
 const i=Math.min(6,Math.floor(p)),a=shots[i],b=shots[i+1];
 const t=ease((p-i-.08)/.84);
 // Pull back between close-ups so the path across the board remains visible.
 const lift=Math.sin(t*Math.PI)*(i===6?136:i===1?144:i>=3?65:0);
 const view=a.map((v,k)=>v+(b[k]-v)*t);
 view[3]+=lift;
 return view;
}
export function assembly(basic){
 const parts=[];
 function part(name,id,layer,scale,x,y,z,density){
  const points=model(id,density*(basic?.28:1),5,layer);
  const external=name==="lid"||name==="deck"||name==="ready";
  for(let n=0;n<points.length;n+=8){
   const u=points[n],v=points[n+1],w=points[n+2];
   points[n]=x+scale*u;
   points[n+1]=y+scale*(external?v:w);
   points[n+2]=z+scale*(external?w:-v);
   points[n+3]*=scale;
  }
  parts.push({name,points});
 }
 part("lid",11,"lid",1,0,57,0,.81);
 part("ready",10,"lid",1,0,57,0,.81);
 part("deck",10,"deck",1,0,57,0,.68);
 part("bottom",17,"",1,0,-6,17,.6);
 part("battery",17,"battery",1,0,0,72,.72);
 part("board",13,"pcb",.8,0,0,0,.72);
 part("cooler",13,"cooler",.8,0,2,0,.66);
 part("ssd",4,"",.27,48,3,26,.76);
 part("cpu",14,"",.19,-27,1,-4,.86);
 part("ram",15,"",.25,-23,3,28,.76);
 part("gpu",16,"chip",.3,39,1,-4,1.05);
 const out=new Float32Array(parts.reduce((n,a)=>n+a.points.length,0));
 let cached,previousP;
 return function frame(p,time){
  // The GPU still animates the camera. Only moving parts change the geometry.
  if(cached&&p===previousP)return cached;
  previousP=p;cached=null;
  let moving=false;
  const [x,y,z,field,pitch,yaw,roll]=camera(p);
  const open=ease((p-1.05)/.75)*(1-ease((p-6.28)/.66));
  const split=Math.sin(open*Math.PI);
  const lift=ease((p-2.1)/.67)*(1-ease((p-6.03)/.49));
  const focus=["","","board","ssd","cpu","ram","gpu",""];
  const spin=Math.sin(time*2.7),cos=Math.cos(time*2.7);
  let count=0;
  for(const {name,points:a} of parts){
   const shell=["deck","lid","ready","bottom"].includes(name);
   const detail=ease((p-2.08)/.63)*(1-ease((p-6.1)/.48));
   const proximity=ease(1-Math.abs(p-focus.indexOf(name)));
   let light=shell?1-ease((open-.43)/.56):ease(open*2.7);
   if((name==="ready"&&p<4)||(name==="lid"&&p>=4))continue;
   if(name==="cooler")light*=1-lift;
   if(!shell)light*=1-.57*split;
   if(["ssd","cpu","ram","gpu"].includes(name))light*=.16+1.23*proximity;
   if(name!=="cooler"&&!shell)light*=1-detail*(1-proximity)*.9;
   if(light<.01)continue;
   const dy=name==="deck"?open*124:name==="bottom"?-open*99:name==="cooler"?lift*54:name==="battery"?-split*22:0;
   const dz=(name==="lid"||name==="ready")?-open*125:name==="deck"?open*25:0;
   for(let j=0;j<a.length;j+=8){
    let u=a[j],w=a[j+2];
    const axis=a[j+3];
    if(axis){
     moving=true;
     const s=axis>0?spin:-spin;
     const r=u-axis;
     u=axis+r*cos+w*s;w=w*cos-r*s;
    }
    out[count++]=u-x;out[count++]=a[j+1]+dy-y;out[count++]=w+dz-z;out[count++]=0;
    out[count++]=a[j+4]*light;out[count++]=a[j+5]*light;out[count++]=a[j+6]*light;out[count++]=a[j+7];
   }
  }
  const result={points:out.subarray(0,count),field:field+100*split,pitch,yaw,roll};
  if(!moving)cached=result;
  return result;
 };
}
