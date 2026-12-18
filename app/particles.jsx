import {model as source,poses,gpu,software} from "../public/about/cloud.js";
let pool;
function engine(){
 if(pool)return pool;
 let el=document.createElement("canvas"),driver;
 try{
 const gl=el.getContext("webgl",{antialias:false,depth:false,stencil:false,alpha:true,powerPreference:"low-power"});
 if(gl)driver=gpu(el,gl)
 }catch{}
 const basic=!driver;
 if(basic){el=document.createElement("canvas");driver=software(el)}
 el.onwebglcontextlost=()=>{pool=null};
 pool={el,driver,basic};return pool
}
function stamp(ctx,points,options){
 const {el,driver,basic}=engine();
 const w=ctx.canvas.width,h=ctx.canvas.height;
 if(el.width!==w||el.height!==h){el.width=w;el.height=h}
 driver.set(points);
 driver.draw({w,h,pixel:1,cx:w/2,cy:h/2,scale:1,time:0,burst:0,pitch:0,yaw:0,roll:0,power:0,mx:0,my:0,radius:100,lagX:0,lagY:0,...options,pointSize:options.pointSize*(basic?1.27:1)});
 ctx.drawImage(el,0,0)
}
const paperMode=()=>!document.documentElement.classList.contains("dark");
function watchTheme(refresh){
 const observer=new MutationObserver(refresh);
 observer.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
 return ()=>observer.disconnect()
}
// Keep the canvas aspect ratio and avoid rendering unused pixels on phones.
function compactCanvas(canvas,w,h){
 const small=matchMedia("(max-width:800px)").matches;
 const width=small?Math.min(w,Math.max(420,Math.round(canvas.clientWidth*1.5))):w;
 canvas.width=width;canvas.height=Math.round(h*width/w);
 return small
}
export function Constellation(){
 const ref=useRef(null);
 useEffect(()=>{
 const canvas=ref.current,small=compactCanvas(canvas,840,840),size=canvas.width;
 const media=matchMedia("(prefers-reduced-motion: reduce)");
 const parts=[[4,.16,.244,.31],[1,.566,.147,.25],[5,.887,.234,.29],[0,.556,.554,.58],[3,.208,.817,.32],[2,.838,.88,.36]];
 const gl=canvas.getContext("webgl",{antialias:false,depth:false,stencil:false,alpha:true,powerPreference:"low-power"});
 let driver,clouds,frame,last=-500,x=-300,y=-300,shown=false;
 // Six models share a single surface. Keep their static buffers across frames.
 function init(){
 driver=gl?gpu(canvas,gl):null;
 clouds=parts.map(([id,,,weight])=>{
 const points=source(id,(gl?(small?.32:.52):(small?.09:.15))*weight*1.35);
 if(driver)return points;
 const layer=software(canvas);layer.set(points);return layer
 })
 }
 const move=e=>{const box=canvas.getBoundingClientRect();x=(e.clientX-box.left)*size/box.width;y=(e.clientY-box.top)*size/box.height};
 const leave=()=>{x=y=-300};
 function tick(ms){
 if(!shown||document.hidden)return;
 if(ms-last>=15||media.matches){
 if(!clouds)init();
 last=ms;
 const time=media.matches?0:ms*.001,paper=paperMode();
 parts.forEach(([id,u,v,weight],i)=>{
 const [pitch,yaw,roll,width]=poses[id];
 if(driver)driver.set(clouds[i]);
 (driver||clouds[i]).draw({w:size,h:size,pixel:1,overlay:i>0,paper,time,burst:0,lagX:0,lagY:0,
 pitch:pitch+.052*Math.sin(time*.71+i),yaw:yaw+.08*Math.sin(time*.48+i),roll:roll+.028*Math.sin(time*.5),
 scale:size*weight/width,cx:size*u,cy:size*v,pointSize:gl?(small?1.8:2.1):2.4,power:media.matches?0:1,mx:x,my:y,radius:size*.155})
 })
 }
 if(!media.matches)frame=requestAnimationFrame(tick)
 }
 function refresh(){cancelAnimationFrame(frame);last=-500;if(shown)frame=requestAnimationFrame(tick)}
 function lost(e){e.preventDefault();cancelAnimationFrame(frame)}
 function restored(){clouds=null;refresh()}
 const obs=new IntersectionObserver(([entry])=>{shown=entry.isIntersecting;refresh()});
 const stopTheme=watchTheme(refresh);
 obs.observe(canvas);canvas.addEventListener("pointermove",move);canvas.addEventListener("pointerleave",leave);
 canvas.addEventListener("webglcontextlost",lost);canvas.addEventListener("webglcontextrestored",restored);
 document.addEventListener("visibilitychange",refresh);media.addEventListener("change",refresh);
 return ()=>{stopTheme();obs.disconnect();cancelAnimationFrame(frame);driver?.dispose();
 document.removeEventListener("visibilitychange",refresh);media.removeEventListener("change",refresh);
 canvas.removeEventListener("webglcontextlost",lost);canvas.removeEventListener("webglcontextrestored",restored);
 canvas.removeEventListener("pointermove",move);canvas.removeEventListener("pointerleave",leave)}
 },[]);
 return <canvas className="jr-sky" width="840" height="840" ref={ref} aria-label="Видеокарта, процессор, плата, память, SSD и жёсткий диск из частиц" role="img"/>
}
import React,{useEffect,useRef,useState} from "react";
const cues=[
 ["Найдите сокет процессора на плате","Сверьте форму сокета и модель процессора","Проверьте тип памяти и длину видеокарты"],
 ["Положите отключённый корпус на бок","Освободите крепления боковой панели","Поднимите панель и уберите её в сторону"],
 ["Откройте рамку сокета. Найдите треугольник","Совместите угол с меткой и опустите процессор","Закройте рамку и зафиксируйте рычаг"],
 ["Найдите разъём M.2 и стойку под длину SSD","Вставьте накопитель под углом около 30°","Опустите свободный край и закрепите его"],
 ["Откройте защёлки A2 и B2 по схеме платы","Совместите вырез первой планки с ключом","Вставьте вторую планку. Проверьте защёлки"],
 ["Снимите плёнку. Проверьте термопасту","Опустите кулер на процессор, закрепите крест-накрест","Подключите вентилятор к CPU_FAN"],
 ["Оставьте стойки только под отверстиями платы","Совместите порты и опустите плату на стойки","Закрутите винты без чрезмерного усилия"],
 ["Найдите отсек и вентиляционную решётку","Вставьте отключённый блок вентилятором к решётке","Закрепите блок четырьмя винтами сзади"],
 ["Сверьте ключи и защёлки. Сеть отключена","Вставьте широкий ATX 24-pin до фиксации","Установите CPU 4+4 в гнездо питания процессора"],
 ["Найдите PWR SW по схеме F_PANEL","Подключите кнопку включения к её паре контактов","К SATA-диску подведите данные и питание"],
 ["Определите направление по стрелке на рамке","Спереди вентилятор втягивает прохладный воздух","Сзади вентилятор выводит нагретый воздух"],
 ["Откройте фиксатор основного слота PCIe x16","Опустите карту до фиксации и прикрутите планку","Вставьте кабель от БП. Здесь показан PCIe 6+2"],
 ["Проверьте крепления. Уберите инструменты","Подключите монитор к выходу видеокарты","Только теперь подайте питание и нажмите Power"],
 ["При включении нажимайте Del или F2","Сверьте модель CPU и объём памяти","Проверьте диск, обороты и температуру"],
 ["Подключите установочную флешку","В меню загрузки выберите UEFI USB","Сверьте целевой диск перед установкой"]
];
// Coordinates in the motherboard plane. Z points out of the board.
function model(i){
 let seed=714,group,parts=[];
 function asset(id,density,place){
 const a=source(id,density);group.assets??=[];
 for(let n=0;n<a.length;n+=8){
 const p=place(a[n],a[n+1],a[n+2]);if(!p)continue;
 if(i===15){group.axes??=[];group.axes.push(a[n+3])}
 group.assets.push(a[n+4],a[n+5],a[n+6],a[n+7]);
 group.points.push(...p,-group.assets.length)
 }
 }
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 function add(move=()=>[0,0,0],pivot=0){group={move,pivot,points:[]};parts.push(group)}
 function dot(x,y,z,c){group.points.push(x,y,z,c*4+Math.floor(rand()*4))}
 function box(x,y,z,w,h,d,c=0){
 const count=Math.ceil((w*h+w*d+h*d)*.64);
 for(let j=0;j<count;j++){
 let a=rand(),b=rand(),e=rand(),s=rand()*(w*h+w*d+h*d);
 if(s<w*h)e=1;else if(s<w*h+w*d)b=1;else a=0;
 if(rand()<.16){if(e===1)b=Math.round(b);else e=Math.round(e)}
 dot(x+w*a,y+h*b,z+d*e,c)
 }}
 function wire(a,b,c=1,r=2){
 for(let j=0;j<Math.hypot(...a.map((x,k)=>x-b[k]))*r*3;j++){
 const t=rand();dot(...a.map((x,k)=>x+(b[k]-x)*t+(rand()-.5)*r),c)
 }}
 function fan(x,y,z,r,flat=false){
 for(let k=0;k<r*r*4;k++){
 let a=rand()*6.283,l=Math.sqrt(rand()),u=Math.cos(a)*r*l,v=Math.sin(a)*r*l;
 if(l>.25&&l<.94&&Math.sin(a*9+3*l)<-.34)continue;
 dot(x+u,flat?y+v:y,flat?z:z+v,l<.24||l>.94?3:1)
 }}
 function board(full=true){
 asset(3,i===15?.26:.41,(x,y,z)=>[x*1.36+110,115-y*1.17,z*.64+3]);
 for(let x of [6,224])for(let y of [6,218])box(x,y,4,6,6,1,3)
 if(i===2)box(52,25,10,66,66,2,2);
 if(i===4)for(let j of [1,3])box(145+j*13,12,4,6,117,6,2)
 if(i===11)box(24,152,4,163,8,7,2)
 if(i===8){box(217,28,4,13,85,11,2);box(45,0,4,32,12,11,2)}
 if(i===9)box(194,213,4,24,9,5,2)
 if(full)asset(1,.084,(x,y,z)=>[85+x*.44,58-y*.44,14+z*.22])
 }
 function gpu(){
 asset(0,.60,(x,y,z)=>[121+x,169+z,69+y*.89]);
 box(184,143,116,28,12,4,2)
 }
 function plug(x,y,z,w,h=12,len=50){
 box(x,y,z,w,h,17,1);box(x+w*.35,y+h,z+4,w*.3,3,10,3);
 for(let j=0;j<8;j++){
 const X=x+(j+.5)*w/8;
 wire([X,y+6,z+17],[X,y+6,z+len],j%2?0:2,2.7)
 }}
 function shell(){
 box(-15,-12,-12,292,273,5);box(-15,-12,-8,292,4,75);box(272,-12,-8,5,273,75)
 for(let x of [7,225])for(let y of [7,219])box(x,y,-7,5,5,7,2)
 }
 function drop(height,p=0){add(t=>[0,0,height*(1-t[p])])}
 add()
 switch(i){
 case 15:{
 // Open side view. Origin of the board is (42,38) in the final viewport.
 group.id=0; box(-28,-28,0,320,8,7,3);box(-28,300,0,320,8,7,3)
 for(let x of [-28,284])box(x,-26,0,8,326,8,3)
 for(let x of [-23,288])for(let y of [-22,303]){box(x,y,4,4,4,83,1);box(x-1,y-1,86,6,6,3,2)}
 for(let y of [-22,303])box(-23,y,86,312,4,3,1)
 add();group.id=1; board(false)
 for(let j=0;j<12;j++){
 wire([87,68+j*2,6],[110+j,100+j*2,6],1,1.4)
 wire([110+j,100+j*2,6],[196,100+j*2,6],1,1.4)
 }
 add();group.id=2;asset(1,.52,(x,y,z)=>[85+x*.44,58-y*.44,14+z*.32])
 add();group.id=4;for(let j of [0,1])asset(2,.34,(u,v,z)=>v>0?[161+j*26+(v-34)*.32,70+(u-10)*.52,29+(z+16)*.5]:null)
 add();group.id=5;asset(4,.42,(x,y,z)=>[86-x*.40,129+y*.33,13+z*.5])
 add();group.id=6;group.card=true;asset(0,1.35,(x,y,z)=>[x,y,z])
 // The rear plate is visible when inspection turns the card away from the viewer.
 add();group.id=6;group.card=true;group.back=true;
 box(-114,-51,-18,228,102,2,0)
 for(const x of [-111,110])wire([x,-49,-19],[x,49,-19],1,2)
 for(const y of [-49,49])wire([-111,y,-19],[110,y,-19],1,2)
 for(const x of [-105,-74,-22,35,102])for(const y of [-42,42])box(x,y,-20,4,4,1,3)
 for(let k=0;k<11;k++)wire([46+k*5,-27,-20],[60+k*5,25,-20],k%3?1:3,2)
 for(let k=0;k<6;k++){
 wire([-104,-31+k*5,-19],[-52,-31+k*5,-19],1,1.7)
 wire([-52,-31+k*5,-19],[-26,-5+k*5,-19],2,1.5)
 }
 for(const x of [-22,22])for(const y of [-22,22])box(x,y,-21,5,5,2,2)
 add();group.id=7; box(-17,236,4,159,61,44);box(-13,240,48,149,52,2,1)
 for(let j=0;j<8;j++)box(-6,245+5*j,51,95,2,1,3)
 for(let j=0;j<4;j++)box(102+j*9,247,52,6,37,5,2)
 for(let x of [-12,133])for(let y of [239,289])box(x,y,53,4,4,3,3)
 const atx={id:8,points:[],pivot:0,move:()=>[0,0,0]},power={...atx,power:true,id:6,points:[]};parts.push(atx,power); for(let j=0;j<6;j++){
 group=atx; wire([126,260+j*4,56],[224+j*4,260+j*4,56],1,3)
 wire([224+j*4,260+j*4,56],[225+j*4,63+j*4,56],1,3)
 group=power; wire([206+j*3,153,99],[206+j*3,251+j*3,40],2,3)
 wire([206+j*3,251+j*3,40],[108,251+j*3,40],2,3)
 wire([108,251+j*3,40],[108,261,53],2,3)
 }
 box(204,146,98,22,13,6); group=atx;box(210,33,60,22,78,15,1)
 for(let j=0;j<12;j++)for(let k=0;k<2;k++){
 box(211+k*11,34+j*6,75,9,5,3,3);box(213+k*11,35+j*6,78,5,3,1,2)
 }
 for(let j=0;j<6;j++)wire([225+j*4,63+j*4,56],[221,63+j*4,77],1,3)
 for(let y of [46,139,232]){
 add();group.id=9;group.front=y;
 asset(0,.52,(x,y,z)=>Math.hypot(x-56,y)<50&&z>10?[x,y,z]:null)
 add();group.id=9;for(let side of [-40,40])box(253,y+side,5,21,2,80,1)
 }
 add();group.id=3; for(let j=0;j<8;j++)box(40,12+11*j,19,90,2,9,0)
 add(); group.id=3;group.rotor=true;asset(0,1.6,(x,y,z)=>Math.hypot(x-56,y)<50&&z>10?[x,y,z]:null)
 add();group.id=10;box(194,213,5,24,10,14,1)
 for(let j=0;j<5;j++)for(let k=0;k<2;k++)box(195+j*5,214+k*5,19,2,2,7,2)
 box(265,220,1,19,24,13,1)
 for(let j=0;j<2200;j++){const a=rand()*6.283;dot(274+8*Math.cos(a),232+8*Math.sin(a),15,3)}
 for(let j=0;j<4;j++)wire([195+j*6,222,15],[271,233+j*2,15],3,2)
 break}

 case 0:case 2:
 board(false);
 if(i===2){box(51,25,12,9,8,2,2);drop(84);asset(1,.22,(x,y,z)=>[85+x*.44,58-y*.44,14+z*.28]);box(52,25,18,8,8,2,2)
 add(t=>[0,0,0,1.34*(1-t[1])],48)
 for(let x of [48,117])box(x,21,21,5,75,3,3)
 for(let y of [21,91])box(48,y,21,74,5,3,3)
 }else{add(t=>[0,0,48-35*t[0]]);box(52,25,0,66,66,5,3);drop(72,1);box(158,12,10,6,117,27,1);add();gpu()}
 break;
 case 1:shell();add(t=>[0,0,70*t[0]+35*t[1]]);box(-15,-12,70,292,273,3,1);break;
 case 3:box(0,0,0,208,92,4);box(14,20,4,18,53,14,1);box(172,44,4,7,7,7,2);
 add(t=>[30*(1-t[0]),0,0,.52*(1-t[1])],25)
 asset(4,.59,(x,y,z)=>[103-x*.65,47+y*.60,13+z*.54])
 drop(85,1);box(171,43,15,9,9,4,3);break;
 case 4:board();for(let j of [0,1]){
 drop(87,j);let x=158+j*26;asset(2,.23,(u,v,z)=>v>0?[x+3-(z+16)*.5,70+(u-10)*.52,25+(v-34)*.57]:null)
 }break;
 case 5:board();box(80,51,16,10,10,2,3);box(119,4,4,18,7,6,2)
 drop(72);for(let z=18;z<76;z+=5)box(39,14,z,92,92,2,3)
 box(39,14,76,92,92,6);asset(0,.52,(x,y,z)=>Math.hypot(x-56,y)<50&&z>10?[85+(x-56)*.91,60+y*.91,82+z*.5]:null)
 drop(43,1);box(119,4,10,18,7,11,1);wire([128,8,21],[128,8,65],2);wire([128,8,65],[113,15,82],2);break;
 case 6:shell();drop(90);board()
 drop(126,1);for(let x of [6,224])for(let y of [6,218])box(x,y,5,7,7,5,3);break;
 case 7:shell();for(let j=0;j<10;j++)box(3,120+j*12,-6,140,4,1,1)
 add(t=>[75*(1-t[0]),0,0]);box(-10,113,-5,154,141,84);box(-14,155,17,4,43,28,3)
 for(let j=0;j<12;j++)box(-12,117+j*11,0,2,3,72,1)
 add(t=>[-50*(1-t[1]),0,0]);for(let y of [119,243])for(let z of [1,70])box(-19,y,z,8,6,6,2);break;
 case 8:board();drop(85);box(216,28,15,14,85,18,1);for(let n=0;n<12;n++)wire([223,32+n*7,33],[223,32+n*7,72],n%2?0:2,3);drop(85,1);plug(45,0,15,32);break;
 case 9:board();box(250,126,0,90,128,16,3);drop(80);plug(196,213,9,8,8)
 add(t=>[0,48*(1-t[1]),0]);for(let [x,w] of [[256,20],[287,43]]){box(x,254,5,w,13,8,2);wire([x+8,267,9],[x+8,316,9],1,6)}break;
 case 10:case 12:
 for(let x of [0,246]){box(x,44,0,7,110,112);for(let j=0;j<5000;j++){
 let a=rand()*6.28,r=rand()*53;dot(x-1,99+r*Math.sin(a),56+r*Math.cos(a),r<12||r>49?3:1)}}
 box(0,44,-4,253,110,4)
 if(i===10){for(let j=0;j<2;j++){add(t=>[-145*t[j],0,0]);for(let z of [30,58,86]){
 let x=j?105:300;wire([x,99,z],[x-49,99,z],2,4);for(let k of [-1,1])wire([x-49,99,z],[x-37,99,z+k*9],2,3)}}}
 else{gpu();add(t=>[-59*(1-t[0]),0,0]);box(-22,141,52,26,15,10,2);wire([-22,148,57],[-81,148,57],1,6);add(t=>[0,0,0]);box(241,150,90,10,4,10,2)}
 break;
 case 11:board();drop(76);gpu();add(t=>[0,0,76*(1-t[0])+60*(1-t[1])]);plug(184,145,117,28,12,43);
 for(let j=0;j<8;j++){
 const x=186+j*3.5;
 for(let m=0;m<14;m++){
 const path=q=>[x+105*q,151+q*33,160+38*q-95*q*q];
 wire(path(m/14),path((m+1)/14),j%2?1:2,1.5)
 }}
 break;
 default:
 box(0,2,0,230,10,150);box(8,13,9,214,1,132,1);box(102,0,-28,26,10,28);box(65,-5,-32,102,34,4)
 for(let j=0;j<3;j++){box(26,15,107-j*35,65,2,14,3);box(110,15,107-j*35,65+j*8,2,14,0)}
 add(t=>[0,0,-35*(t[0]+t[1])]);box(14,18,104,197,2,3,2)
 if(i===14){add(t=>[-49*(1-t[0]),0,0]);box(-56,0,26,47,14,16,1);box(-9,2,29,9,10,10,3)}
 }
 return parts
}
function raster(ctx){
 const {width:w,height:h}=ctx.canvas,frame=ctx.createImageData(w,h),a=frame.data;
 return (points,pointSize,paper)=>{
 a.fill(0);
 for(let i=0;i<points.length;i+=8){
 const x=Math.floor(points[i]+w/2),y=Math.floor(h/2-points[i+1]);
 const radius=Math.max(1.05,pointSize*(.43+.58*points[i+7])),r=Math.ceil(radius);
 if(x<r||y<r||x>=w-r||y>=h-r)continue;
 let red=points[i+4],green=points[i+5],blue=points[i+6];
 if(paper){
 const l=Math.max(.045,.47-.27*green-.16*blue),warm=Math.max(0,Math.min(1,red-blue));
 red=l+.83*warm;green=l+.012+.31*warm;blue=l+.035-.28*warm
 }
 const inv=1/(radius*radius);
 for(let v=1-r;v<r;v++)for(let u=1-r;u<r;u++){
 const alpha=1-(u*u+v*v)*inv;
 if(alpha<=0)continue;
 const n=4*((y+v)*w+x+u);
 if(paper){
 if(a[n+3]>alpha*255)continue;
 a[n]=red*255;a[n+1]=green*255;a[n+2]=blue*255;a[n+3]=alpha*255
 }else{
 a[n]+=red*224*alpha;a[n+1]+=green*224*alpha;a[n+2]+=blue*224*alpha;a[n+3]+=alpha*240
 }
 }}
 ctx.putImageData(frame,0,0)
 }
}
function renderer(canvas,index){
 const small=compactCanvas(canvas,840,580);
 const ctx=canvas.getContext("2d"),W=canvas.width,H=canvas.height;

 const groups=model(index),a=index>12?.09:index===10||index===12?.68:.41,b=index>12?.12:index===11?.44:.64;
 const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
 const basic=small||engine().basic,paint=basic?raster(ctx):null;
 const output=new Float32Array(groups.reduce((sum,g)=>sum+g.points.length*2,0));
 const palette=[[.09,.22,.52],[.21,.49,1],[1,.59,.19],[.77,.88,1]];
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,k,dx,dy;
 function render(p,measure=false){
 const ease=v=>v<0?0:v>1?1:v*v*(3-2*v);
 const time=[ease((p-.08)/.37),ease((p-.55)/.37)];
 let out=0;
 for(const {points:s,move,pivot,assets} of groups){
 const [tx,ty,tz,r=0]=move(time),cr=Math.cos(r),sr=Math.sin(r);
 for(let n=0;n<s.length;n+=4){
 const x=pivot+(s[n]-pivot)*cr+tx,y=s[n+1]+ty,z=s[n+2]+tz+(s[n]-pivot)*sr;
 const v=y*ca-x*sa;
 let X=x*ca+y*sa,Y=v*sb-z*cb;
 if(measure){x0=Math.min(x0,X);x1=Math.max(x1,X);y0=Math.min(y0,Y);y1=Math.max(y1,Y);continue}
 const h=s[n+3],orig=h<0,seed=orig?assets[-h-1]:(n*.618033989)%1;
 if(basic&&n%12!==0)continue;
 if(!orig&&seed>.68&&h<8)continue;
 const l=orig?1:(.31+.075*(h%4)+.44*seed);
 const c=palette[h>>2];
 output[out++]=X*k+dx-W*.5;output[out++]=H*.5-(Y*k+dy);output[out++]=0;output[out++]=0;
 for(let j=0;j<3;j++)output[out++]=(orig?assets[-h-4+j]:c[j])*l;
 output[out++]=seed;
 }}
 if(!measure){
 const points=output.subarray(0,out),paper=paperMode();
 if(paint)paint(points,small?1.95:2.45,paper);
 else{ctx.clearRect(0,0,W,H);stamp(ctx,points,{paper,pointSize:2.4,time:p*9})}
 if(index===13||index===14){
 ctx.save();ctx.translate(dx+20*k,dy-112*k);ctx.rotate(-.011)
 ctx.font="bold "+Math.round(W*31/840)+"px monospace";ctx.fillStyle="#fff";
 const labels=index===13?["DEL / F2","CPU + RAM","SSD • CPU_FAN"]:["USB","UEFI USB","SSD"]
 labels.forEach((v,n)=>{ctx.fillStyle=n===(p<.26?0:p<.71?1:2)?(paper?"#985008":"#ffa800"):paper?"#24272d":"white";ctx.fillText(v,0,n*35*k)})
 ctx.restore()
 }
 }
 }
 for(let p of [0,.5,1])render(p,true);
 k=Math.min((W-60)/(x1-x0),(H-45)/(y1-y0));dx=(W-(x1+x0)*k)/2;dy=(H-(y1+y0)*k)/2;
 return p=>render(p,false)
}
export function Motion({index,children}){
 const ref=useRef(null),[photo,setPhoto]=useState(false),[playing,play]=useState(true),[step,set]=useState(0);
 const active=useRef(0),value=useRef(0),draw=useRef(null),visible=useRef(false),raf=useRef(0);
 function seek(p){value.current=p;const cue=p<.26?0:p<.71?1:2;if(cue!==active.current){active.current=cue;set(cue)}if(visible.current)draw.current?.(p)}
 useEffect(()=>{if(matchMedia("(prefers-reduced-motion: reduce)").matches)play(false)},[]);
 useEffect(()=>{
 if(photo){draw.current=null;return}
 const el=ref.current;
 let last=0;
 function tick(now){
 if(!last)last=now;
 if(now-last>=15){seek((value.current+Math.min(now-last,250)/9300)%1);last=now}
 raf.current=requestAnimationFrame(tick)
 }
 const obs=new IntersectionObserver(([entry])=>{
 visible.current=entry.isIntersecting&&entry.intersectionRatio>=.3;
 cancelAnimationFrame(raf.current);
 if(!visible.current){draw.current=null;last=0;return}
 draw.current??=renderer(el,index);draw.current(value.current);
 if(playing)raf.current=requestAnimationFrame(tick)
 },{threshold:[0,.3]});
 obs.observe(el);
 const stopTheme=watchTheme(()=>{if(visible.current)draw.current?.(value.current)});
 return ()=>{obs.disconnect();stopTheme();cancelAnimationFrame(raf.current);visible.current=false}
 },[playing,photo,index]);
 function select(p){seek(p)}

 return <div className="jr-demo">
 <div className="jr-tabs"><button aria-pressed={!photo} onClick={()=>setPhoto(false)}>Схема 3D</button><button aria-pressed={photo} onClick={()=>setPhoto(true)}>Фото деталей</button></div>
 {photo?children:<>
 <canvas ref={ref} width="840" height="580" role="img" aria-label={cues[index].join(". ")}/>
 <div className="jr-cues">{cues[index].map((c,n)=><button key={c} aria-pressed={n===step} onClick={()=>select(n/2)}><b>0{n+1}</b>{c}</button>)}</div>
 </>}
 </div>
}
const details=[
 [25,16,1,"Корпус","Удерживает детали и направляет воздух. Плата прикручена к стойкам, чтобы её контакты не касались металла.","Подготовить корпус"],
 [62,144,6,"Материнская плата","Связывает процессор, память, накопители и видеокарту. Порты слева выходят на заднюю стенку корпуса.","Показать крепление платы"],
 [127,94,2,"Процессор","Под кулером в сокете находится процессор. Он выполняет команды программ. На увеличенной схеме охлаждение скрыто, чтобы было видно чип.","Показать установку процессора"],
 [91,61,5,"Кулер","Основание отводит тепло от процессора к рёбрам радиатора. Вентилятор продувает их. Его провод идёт к CPU_FAN.","Показать установку кулера"],
 [216,103,4,"Оперативная память","Две вертикальные планки справа от процессора хранят данные открытых программ, пока компьютер включён.","Показать установку памяти"],
 [135,166,3,"SSD M.2","Тонкая плата лежит параллельно материнской плате. Здесь хранятся система и файлы даже после выключения.","Показать установку SSD"],
 [154,210,11,"Видеокарта","Стоит в длинном разъёме PCIe и закреплена слева на корпусе. Обрабатывает графику и передаёт изображение на монитор. Золотым показано дополнительное питание.","Показать установку видеокарты"],
 [104,301,7,"Блок питания","Преобразует сетевое напряжение и питает компоненты по отдельным кабелям. Не разбирайте его даже после отключения.","Показать монтаж блока питания"],
 [269,95,8,"Питание платы","Широкий разъём ATX питает плату, отдельный кабель CPU подключается рядом с процессором. Устанавливайте их только при отключённой сети.","Разобрать подключение питания"],
 [309,180,10,"Вентиляторы корпуса","В этой сборке воздух поступает через переднюю стенку справа и уходит через заднюю. Направление потока подскажут стрелки на рамках.","Показать движение воздуха"],
 [243,254,9,"Передняя панель","Тонкие провода от кнопок и индикаторов идут к группе контактов внизу платы. Расположение зависит от модели.","Подключить кнопки корпуса"]
];
// Look-at point, magnification, pitch, yaw and roll in board coordinates.
const overview=[138,142,32,1,0,0,0];
const views=[
 [130,138,26,1.02,.37,.45,-.04],[109,95,6,1.5,.27,-.32,-.13],
 [85,58,18,4.5,.37,.31,-.17],[85,56,35,3.35,.42,-.22,.11],
 [174,70,26,2.58,.22,-.43,.78],[86,129,15,3.24,.42,.18,-.31],
 [105,174,64,1.54,.87,-.16,.11],[62,265,36,1.92,.34,.31,-.14],
 [225,138,58,1.59,.23,-.52,.17],[265,138,45,1.26,.05,1.09,-.09],
 [233,222,16,3.1,.51,-.24,-.21]
];
const captions=[
 "Голубые частицы показывают путь воздуха от передней панели к задней.",
 "Световые импульсы показывают обмен данными между процессором, памятью и слотами платы.",
 "Подсветка показывает, как разные участки чипа участвуют в вычислениях.",
 "Лопасти прогоняют воздух через рёбра радиатора и отводят тепло.",
 "Подсветка микросхем показывает обращение к разным участкам памяти.",
 "Импульсы идут от контроллера к микросхемам памяти и обратно.",
 "Два вентилятора обдувают радиатор, который отводит тепло от графического чипа.",
 "Световые импульсы показывают, как питание расходится по кабелям.",
 "Проследите путь питания от блока внизу к широкому разъёму платы.",
 "Вентиляторы забирают воздух снаружи и направляют его внутрь корпуса.",
 "Импульс от кнопки включения поступает на контакты платы."
];
// Each group leaves the chassis along its own path, around its mounting point.
// Offset XYZ, pitch and roll, followed by its insertion delay in seconds.
const spread=[
 [0,0,0,0,0,0],[-162,-54,5,.06,-.14,.15],
 [-67,-132,16,.22,.21,.76],[127,-122,10,.26,.23,1.53],
 [105,-36,12,.09,.75,1.17],[-198,80,5,.28,-.38,1.08],
 [-92,136,18,.54,.17,2.1],[183,66,-10,.18,-.21,.52],
 [0,0,0,0,0,2.52],[161,-2,0,.03,.04,1.84],[0,0,0,0,0,2.64]
];
function assemblyPose(group,origin,s,phase){
 const [x,y,z,rx,rz,delay]=spread[group.id];
 const ease=u=>{u=Math.min(1,Math.max(0,u));return u*u*(3-2*u)};
 const amount=1-ease((phase-.48-delay)/1.9)+ease((phase-7.85+delay*.35)/1.78);
 const a=rx*amount,b=rz*amount,arc=Math.sin(amount*Math.PI);
 const fade=group.id===0?.85:group.power||group.id===8||group.id===10?1:.13;
 return {amount,origin,light:1-fade*amount,
 dx:x*amount,dy:y*amount+amount*6*Math.sin(s*1.6+group.id),dz:z*amount+arc*48,
 ca:Math.cos(a),sa:Math.sin(a),cb:Math.cos(b),sb:Math.sin(b),scatter:arc*arc*13}
}
export function AssemblyCover(){
 const ref=useRef(null);
 useEffect(()=>{
 const canvas=ref.current,media=matchMedia("(prefers-reduced-motion: reduce)");
 let animate=false,visible=false,frame,clock=0,previous=null,draw;
 function tick(now){
 if(!visible||document.hidden)return;
 if(previous===null||now-previous>=15){
 if(previous!==null)clock+=Math.min(now-previous,140);
 previous=now;
 draw??=flight(canvas,true);
 draw(clock,-1,media.matches,{matrix:null})
 }
 if(animate&&!media.matches)frame=requestAnimationFrame(tick)
 }
 function resume(){cancelAnimationFrame(frame);previous=null;if(visible&&!document.hidden)frame=requestAnimationFrame(tick)}
 function lost(e){e.preventDefault();cancelAnimationFrame(frame)}
 function restored(){draw=null;resume()}
 const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;animate=entry.intersectionRatio>=.4;resume()},{threshold:[0,.4]});
 const stopTheme=watchTheme(resume);observer.observe(canvas);
 canvas.addEventListener("webglcontextlost",lost);canvas.addEventListener("webglcontextrestored",restored);
 document.addEventListener("visibilitychange",resume);media.addEventListener("change",resume);
 return ()=>{stopTheme();observer.disconnect();cancelAnimationFrame(frame);canvas.removeEventListener("webglcontextlost",lost);canvas.removeEventListener("webglcontextrestored",restored);document.removeEventListener("visibilitychange",resume);media.removeEventListener("change",resume);draw?.dispose()}
 },[]);
 return <canvas className="jr-assembly-art" width="864" height="648" ref={ref} role="img" aria-label="Детали компьютера собираются в корпус и разлетаются в стороны"/>
}
function flight(canvas,cover=false){
 const small=compactCanvas(canvas,cover?864:900,cover?648:900);
 const gl=canvas.getContext("webgl",{antialias:false,depth:false,stencil:false,alpha:true,powerPreference:"low-power"});
 const driver=gl?gpu(canvas,gl):null,basic=!driver;
 const ctx=basic?canvas.getContext("2d"):null;
 const size=canvas.width,height=canvas.height,blit=basic?raster(ctx):null;
 // Software mode writes a single image per frame, avoiding thousands of CSS color parses.
 function paint(points,pointSize,time){
 if(driver){
 driver.set(points);
 driver.draw({paper:paperMode(),w:size,h:height,pixel:1,cx:size/2,cy:height/2,scale:1,time,burst:0,pitch:0,yaw:0,roll:0,power:0,mx:0,my:0,radius:100,lagX:0,lagY:0,pointSize});
 return
 }
 blit(points,pointSize,paperMode())
 }
 const groups=model(15);
 // Keep the model's sample order stable while animating and turning the camera.
 for(const group of groups){
  group.points=Float32Array.from(group.points);
  if(group.assets)group.assets=Float32Array.from(group.assets);
  if(group.axes)group.axes=Float32Array.from(group.axes);
  if(cover&&!small&&!basic){
   // The cover always uses the same samples. Keep original indices for scatter and fan axes.
   const indices=[],limit=group.id===2||group.id===3||group.card?8:12;
   for(let n=0;n<group.points.length;n+=4)
    if(group.points[n+3]>=0||n%20<limit)indices.push(n);
   group.indices=Uint32Array.from(indices)
  }
 }
 const buf=new Float32Array(groups.reduce((a,g)=>a+g.points.length*2,30000));
 const palette=[[.09,.22,.52],[.21,.49,1],[1,.59,.19],[.77,.88,1]];
 const home=[...overview,...views.map(()=>0)];
 let from=home,to=home,current=home,start=0,last=-2;
 // Inspection centers and scales keep the whole part in view during a turn.
 const framing=[
 [132,140,43,.65],[110,114,10,.94],[85,58,18,3.15],[85,56,32,3.05],
 [174,70,26,2.4],[86,129,15,3.05],[105,174,57,1.08],[62,265,36,1.72],
 [184,166,58,1.15],[265,138,45,1.09],[237,222,16,3.12]
 ];
 function draw(now,id,reduce,rotation){
 if(last!==id){
 from=current;to=[...(views[id]||overview),...views.map((_,j)=>Number(j===id))];start=now;last=id
 }
 const t=reduce?1:Math.min(1,(now-start)/1480),mix=t*t*(3-2*t);
 current=to.map((v,j)=>from[j]+(v-from[j])*mix);
 const phase=reduce?6:(now/1000)%10;
 if(cover){
 const smooth=v=>.5-.5*Math.cos(Math.PI*Math.min(1,Math.max(0,v)));
 const joined=smooth((phase-2.5)/2.3)-smooth((phase-6.64)/1.94);
 current=[139,146,36,.38+.195*joined,.12+.08*joined,.14+.24*joined,.055*Math.sin(phase*Math.PI/5),...home.slice(7)]
 }
 const matrix=rotation.matrix;
 const inspect=matrix?(reduce?1:Math.min(1,Math.max(0,(now-rotation.started)/260))):0;
 const [cx,cy,cz,zoom,pitch,yaw,roll]=inspect?current.map((v,k)=>k<4?v+(framing[id][k]-v)*inspect:v):current;
 const sec=reduce?0:now/1000,cp=Math.cos(pitch),sp=Math.sin(pitch),ca=Math.cos(yaw),sa=Math.sin(yaw),cr=Math.cos(roll),sr=Math.sin(roll);
 const overviewWeight=1-current.slice(7).reduce((a,b)=>a+b,0);
 const scale=canvas.width/360*zoom;
 // Project the card normal to fade the far side of the transparent point cloud.
 const nx=.45*sa,ny=.893*cp-.45*ca*sp,nz=.893*sp+.45*ca*cp;
 const facing=matrix?(nx*cr-ny*sr)*matrix[2]+(nx*sr+ny*cr)*matrix[6]+nz*matrix[10]:nz;
 const rear=inspect*Math.min(1,Math.max(0,.5-2*facing));
 let out=0;
 function project(x,y,z){
 x-=cx;y-=cy;z-=cz;
 const u=x*ca+z*sa,v=y*cp-(z*ca-x*sa)*sp;
 let X=u*cr-v*sr,Y=u*sr+v*cr,Z=y*sp+(z*ca-x*sa)*cp;
 if(matrix){
 const a=X,b=Y;
 X=a*matrix[0]+b*matrix[4]+Z*matrix[8];
 Y=a*matrix[1]+b*matrix[5]+Z*matrix[9];
 Z=a*matrix[2]+b*matrix[6]+Z*matrix[10]
 }
 const f=scale*760/(760-Z);
 const px=X*f,py=Y*f;
 if(Math.abs(px)>canvas.width/2+5||Math.abs(py)>canvas.height/2+5)return false;
 buf[out++]=px;buf[out++]=-py;buf[out++]=0;buf[out++]=0;return true
 }
 for(const g of groups){
 const {id:j,points:s,assets}=g;
 const pose=cover?assemblyPose(g,framing[j],sec,phase):null;
 const focus=current[7+j];
 let light=.36+.64*overviewWeight+1.05*focus;
 if(j===1||j===3||j===7||j===8)light+=focus*.64;
 if(j===1)light+=.31*current[7];
 if(j===3)light*=1-current[9];
 if(j===8||g.power)light+=current[14]*.63;
 if(j===9)light+=current[7]*.65;
 if(inspect&&(j!==id||g.power))light*=1-inspect;
 if(g.card)light*=g.back?rear:1-.88*rear;
 if(pose){
 light*=pose.light;
 if(j===2)light*=.09+.91*assemblyPose({id:3},null,sec,phase).amount;
 if(j===3||j===4||j===2||j===9)light*=.78;
 }
 if(light<.01)continue;
 const spin=sec*(j===6?1.95:j===3?2.45:1.55),cos=Math.cos(spin),sin=Math.sin(spin);
 const stride=small?(cover?24:focus>.1?8:12):basic?12:4;
 const indices=g.indices;
 for(let k=0,end=indices?indices.length:s.length;k<end;k+=indices?1:stride){
 const n=indices?indices[k]:k;
 let x=s[n],y=s[n+1],z=s[n+2];
 const h=s[n+3],orig=h<0,seed=orig?assets[-h-1]:(n*.618033989)%1;

 if(seed>Math.min(1,light*1.25)||(!orig&&seed>.7&&h<8))continue;
 const axis=g.axes?.[n/4];
 if(axis){
 const dx=x-axis;
 x=axis+dx*cos-y*sin;y=y*cos+dx*sin
 }
 if(g.card){
 const v=y;y=174-v*.45+z*.893;z=57+v*.893+z*.45;x+=105
 }else if(g.rotor){x=85+(x-56)*.91;y=56+y*.91;z=32+z*.5}
 else if(g.front){const u=x;x=265+z*.4;y=g.front+y*.78;z=45+(u-56)*.78}
 if(cover&&j===0)x+=(x+28)*.047;
 if(cover&&j===9)x-=7;
 if(pose&&pose.amount>0){
 const ox=pose.origin[0],oy=pose.origin[1],oz=pose.origin[2];
 const u=x-ox,v=(y-oy)*pose.ca-(z-oz)*pose.sa;
 z=oz+(y-oy)*pose.sa+(z-oz)*pose.ca+pose.dz;
 x=ox+u*pose.cb-v*pose.sb+pose.dx;
 y=oy+u*pose.sb+v*pose.cb+pose.dy;
 if(seed<.19){
 x+=pose.scatter*((n%67)/16-2);y+=pose.scatter*((n%83)/21-2)
 }
 }
 if(!project(x,y,z))continue;
 let pulse=0;
 if(focus>.01||g.power||j===8){
 let phase;
 if(j===1)phase=Math.hypot(x-85,y-58)/86-sec*.73;
 if(j===2)phase=Math.floor((x-65)/18)*.47+Math.floor((y-38)/18)*.24-sec*.62;
 if(j===4)phase=Math.floor(y/14)/8+(x>175?.45:0)-sec*.7;
 if(j===5)phase=(x-38)/100-(.5-.5*Math.cos(sec*2.7));
 if(j===7)phase=x/148-sec*.68;
 if(j===8||g.power)phase=(x-y)/127-sec*.89;
 if(j===10)phase=(271-x)/114-sec*.67;
 if(phase!==undefined)pulse=Math.max(0,1-7*Math.abs(phase-Math.round(phase)))*(focus+(j===8||g.power?.25+current[14]:0))
 }
 const l=light*(orig?1:.31+.075*(h%4)+.44*seed);
 for(let c=0;c<3;c++)buf[out++]=(orig?assets[-h-4+c]:palette[h>>2][c])*l+pulse*(c===0?.97:c===1?.59:.12);
 buf[out++]=seed
 }}
 const airflow=current[7]+current[16];
 if(airflow>.01)for(let i=0;i<2000;i++){
 const u=(sec*.35+i*.6180339)%1;
 if(!project(302-u*334,44+(i%3)*87+12*Math.sin(i+u*7)-u*35,44+27*Math.cos(i*13+u*4)))continue;
 const glow=airflow*Math.sin(u*Math.PI);
 buf[out++]=.29*glow;buf[out++]=.85*glow;buf[out++]=glow;buf[out++]=i%10/10
 }
 paint(buf.subarray(0,out),small?(cover?2.06:Math.max(2.16,(2.58+1.28*(zoom-1)+.72*(1-overviewWeight))*size/900)):(cover?1.82:(2.58+1.28*(zoom-1)+.72*(1-overviewWeight))*size/1080)*(basic?1.32:1),sec)
 }
 draw.dispose=()=>driver?.dispose();
 return draw
}
export function Complete({jump}){
 const [id,pick]=useState(-1),ref=useRef(null),chosen=details[id],scene=useRef(null);
 useEffect(()=>{
 const el=ref.current,media=matchMedia("(prefers-reduced-motion: reduce)");
 const rotation={matrix:null,started:0};
 let drag=null;
 function rotate(dx,dy){
 const distance=Math.hypot(dx,dy);
 if(!distance)return;
 if(!rotation.matrix)rotation.started=performance.now();
 // Compose about screen axes so dragging stays intuitive even upside down.
 const delta=new DOMMatrix().rotateAxisAngleSelf(-dy,dx,0,distance);
 rotation.matrix=delta.multiply(new DOMMatrix(rotation.matrix||undefined)).toFloat64Array();
 if(media.matches)refresh()
 }
 function down(e){
 if(id<0||drag||!e.isPrimary||e.button!==0)return;
 el.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,x:e.clientX,y:e.clientY};
 el.classList.add("jr-grabbing")
 }
 function move(e){
 if(!drag||drag.id!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 const sensitivity=360/el.clientWidth;
 rotate(dx*sensitivity,dy*sensitivity);
 drag.x=e.clientX;drag.y=e.clientY
 }
 function stop(e){
 if(!drag||(e&&drag.id!==e.pointerId))return;
 const pointer=drag.id;drag=null;
 if(el.hasPointerCapture(pointer))el.releasePointerCapture(pointer);
 el.classList.remove("jr-grabbing")
 }
 function reset(){stop();rotation.matrix=null;refresh()}
 function keys(e){
 const dir={ArrowLeft:[-15,0],ArrowRight:[15,0],ArrowUp:[0,-15],ArrowDown:[0,15]}[e.key];
 if(id<0||(!dir&&e.key!=="Home"))return;
 e.preventDefault();if(dir)rotate(...dir);else reset()
 }
 const events={pointerdown:down,pointermove:move,pointerup:stop,pointercancel:stop,lostpointercapture:stop,keydown:keys};
 const resetButton=el.parentElement.querySelector(".jr-reset");
 resetButton?.addEventListener("click",reset);
 for(const [name,handler] of Object.entries(events))el.addEventListener(name,handler);
 let frame,prev=-1000,visible=false;
 function tick(now){
 if(!visible)return;
 if(now-prev>=15||media.matches){
 scene.current??=flight(el);scene.current(now,id,media.matches,rotation);prev=now
 }
 if(!media.matches)frame=requestAnimationFrame(tick)
 }
 function refresh(){cancelAnimationFrame(frame);prev=-1000;if(visible)frame=requestAnimationFrame(tick)}
 const obs=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh()});
 function lost(e){e.preventDefault();cancelAnimationFrame(frame)}
 function restored(){scene.current=null;refresh()}
 el.addEventListener("webglcontextlost",lost);el.addEventListener("webglcontextrestored",restored);
 const stopTheme=watchTheme(refresh);obs.observe(el);media.addEventListener("change",refresh);
 return ()=>{stopTheme();stop();resetButton?.removeEventListener("click",reset);
 for(const [name,handler] of Object.entries(events))el.removeEventListener(name,handler);
 visible=false;obs.disconnect();el.removeEventListener("webglcontextlost",lost);el.removeEventListener("webglcontextrestored",restored);media.removeEventListener("change",refresh);cancelAnimationFrame(frame)}
 },[id]);
 return <div className="jr-complete" onKeyDown={e=>{if(e.key==="Escape")pick(-1)}}>
 <div className="jr-pc">
 <canvas width="900" height="900" ref={ref} className={chosen?"jr-turn":""} tabIndex={chosen?0:undefined} aria-label={chosen?chosen[3]+". Вращайте перетаскиванием или стрелками. Home сбрасывает ракурс.":"Собранный компьютер со снятой боковой панелью"} role="img"/>
 {!chosen&&details.map(([x,y,,name],n)=><button key={name} className="jr-pin" style={{left:x/3.6+"%",top:y/3.6+"%"}} title={name} aria-label={name} onClick={()=>pick(n)}>+</button>)}
 {chosen&&<button className="jr-reset" aria-label="Сбросить ракурс" title="Сбросить ракурс">↺</button>}
 {chosen&&<button className="jr-out" onClick={()=>pick(-1)}>− Весь ПК</button>}
 </div>
 <div aria-live="polite"><span className="jr-label">{chosen?"Обзор 360°　/　Потяните для вращения":"ПК в сборе　/　Вид сбоку"}</span>
 <h2>{chosen?chosen[3]:"Что внутри ПК"}</h2>
 <p>{chosen?chosen[4]:"Нажмите на плюс, чтобы рассмотреть деталь, узнать, за что она отвечает, и посмотреть её установку."}</p>
 {chosen&&<p className="jr-explain">{captions[id]} <small>Условная схема работы</small></p>}
 <select aria-label="Деталь компьютера" value={id} onChange={e=>pick(+e.target.value)}><option value="-1">Весь компьютер</option>{details.map((d,n)=><option key={n} value={n}>{d[3]}</option>)}</select>
 {chosen&&<button className="jr-primary" onClick={()=>jump(chosen[2])}>{chosen[5]} ↑</button>}</div>
 </div>
}

// Sample the passport typography into the same point format as the hardware meshes.
export const guidePalette={blue:"#368cff",ice:"#b6ddff",gold:"#ffac39"};
export function cloudLayer(ctx,points,z,amount){
 const {width:w,height:h}=ctx.canvas;
 const pixels=ctx.getImageData(0,0,w,h).data;
 for(let i=0;i<pixels.length;i+=4){
 if(pixels[i+3]<90||Math.random()>amount)continue;
 const x=i/4%w,y=Math.floor(i/(w*4));
 const spread=Math.random()<.04?7:.8;
 const l=(.4+Math.random()*.86)/255;
 points.push((x-w/2)/2+(Math.random()-.5)*spread,(h/2-y)/2+(Math.random()-.5)*spread,z+Math.random(),0,pixels[i]*l,pixels[i+1]*l,pixels[i+2]*l,Math.random())
 }
 ctx.save();ctx.resetTransform();ctx.clearRect(0,0,w,h);ctx.restore()
 }
function passportCloud(basic){
 const paper=document.createElement("canvas");
 paper.width=520;paper.height=460;
 const ctx=paper.getContext("2d",{willReadFrequently:true});
 const points=[],{blue,ice,gold}=guidePalette;
 function box(x,y,w,h,r,color,width){
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.stroke()
 }
 const layer=(z,amount)=>cloudLayer(ctx,points,z,amount);
 for(let z=-10;z<0;z+=3){box(12,12,496,436,35,blue,4);layer(z,basic?.09:.19)}
 box(12,12,496,436,35,ice,5);box(22,22,476,416,27,blue,3);
 box(45,235,430,89,16,blue,4);
 for(let i=0;i<2;i++)for(let row=0;row<2;row++){
 const x=51+i*220,y=347+row*42;
 ctx.fillStyle=blue;ctx.fillRect(x,y,82+row*26,6);
 ctx.fillStyle=ice;ctx.fillRect(x,y+14,175-i*38,8)
 }
 layer(1,basic?.22:.42);
 ctx.fillStyle=ice;ctx.font="117px Anton, sans-serif";ctx.fillText("HARDWARE",42,154,414);
 ctx.fillStyle=gold;ctx.font='700 67px "Pixelify Sans", monospace';ctx.fillText("Passport",192,207,277);
 ctx.fillStyle=ice;ctx.font="57px Anton, sans-serif";ctx.fillText("A",66,304);ctx.fillText("96",145,304);
 for(let star=0;star<5;star++){
 ctx.beginPath();
 for(let j=0;j<10;j++){const a=j*Math.PI/5-Math.PI/2,r=j%2?10:21;ctx.lineTo(253+45*star+r*Math.cos(a),280+r*Math.sin(a))}
 ctx.fillStyle=gold;ctx.fill()
 }
 layer(4,basic?.24:.5);
 return new Float32Array(points)
}
// One particle keeps its colour, depth and motion continuous across the loop.
function coverSequence(basic){
 const states=[source(0,basic?.31:.84),passportCloud(basic),source(8,basic?.31:.84)];
 const poses=[[.35,-.34,.16,226],[.13,-.31,.105,300],[.52,-.36,.27,250]];
 const count=basic?12000:34000;
 const points=new Float32Array(count*8),arc=new Float32Array(count*3);
 // Sample all parts of each model and vary the flight path and start time.
 const clouds=states.map(data=>{
  const out=new Float32Array(points.length);
  for(let n=0;n<count;n++){
   const k=Math.floor(n*data.length/(8*count))*8;
   for(let j=0;j<8;j++)out[n*8+j]=data[k+j];
   out[n*8+7]=n*.61803398875%1;
  }
  return out;
 });
 for(let n=0;n<count;n++){
  const theta=n*2.39996;
  arc[n*3]=Math.cos(theta)*62;
  arc[n*3+1]=Math.sin(theta)*39;
  arc[n*3+2]=Math.sin(n*17.3)*48;
 }
 function sequence(t,options){
  const phase=t%12,from=Math.floor(phase/4),to=(from+1)%3;
  const u=Math.max(0,(phase%4-2.45)/1.55),ease=u*u*(3-2*u);
  const a=clouds[from],b=clouds[to];
  if(u>0){
   // Resolve the moving fan blades before interpolating to or from the GPU.
   const cos=Math.cos(options.time*.58),sin=Math.sin(options.time*.58);
   for(let i=0,k=0;i<points.length;i+=8,k+=3){
    const seed=a[i+7],v=Math.min(1,Math.max(0,(u-seed*.24)/.76));
    const f=v*v*(3-2*v),lift=4*f*(1-f);
    let x=a[i],y=a[i+1],X=b[i],Y=b[i+1];
    const fan=a[i+3]||b[i+3];
    if(fan){
     const s=fan>0?sin:-sin,dx=(from===0?x:X)-fan,dy=from===0?y:Y;
     const rx=dx*cos-dy*s+fan,ry=dy*cos+dx*s;
     if(from===0){x=rx;y=ry}else{X=rx;Y=ry}
    }
    points[i]=x+(X-x)*f+arc[k]*lift;
    points[i+1]=y+(Y-y)*f+arc[k+1]*lift;
    points[i+2]=a[i+2]+(b[i+2]-a[i+2])*f+arc[k+2]*lift;
    for(let j=4;j<7;j++)points[i+j]=a[i+j]+(b[i+j]-a[i+j])*f;
    points[i+7]=seed;
   }
  }
  const pose=j=>poses[from][j]*(1-ease)+poses[to][j]*ease;
  options.pitch=pose(0)+.06*Math.sin(t*.8);
  options.yaw=pose(1)+.15*Math.sin(t*.86);
  options.roll=pose(2)+.03*Math.cos(t);
  options.scale=options.h/pose(3);
  sequence.moving=u>0;
  return u>0?points:a;
 }
 return sequence
}
export function GuideArt({nativeInk=false,cycle=false,passport,modelId=0,shared=false,art,chapter=0,paused=false,preview=false,active=false}){
 const host=useRef(null),controls=useRef(null),hover=useRef(false);
 hover.current=active;
 useEffect(()=>{controls.current?.(chapter,paused)},[chapter,paused]);
 useEffect(()=>{
 const node=host.current,reduce=matchMedia("(prefers-reduced-motion: reduce)");
 let visible=false,frame,last=-1000,driver,canvas,basic,disposed=false,ready=!passport&&!cycle;
 let current=chapter,requested=chapter,still=paused,progress=0,clock=0;

 const compact=nativeInk&&matchMedia("(max-width:800px)").matches;
 let sequence,previousPoints,animate=true;
 const clouds=[];
 function scene(i){return clouds[i]??=art(i,basic)}
 function init(fallback=false){
 clouds.length=0;previousPoints=null;
 canvas=document.createElement("canvas");node.replaceChildren(canvas);
 canvas.width=compact?576:preview?560:960;canvas.height=compact?312:preview?420:art?720:520;
 if(!fallback)try{
 const gl=canvas.getContext("webgl",{antialias:false,depth:false,stencil:false,alpha:true,powerPreference:"low-power"});
 if(gl)driver=gpu(canvas,gl)
 }catch{driver=null}
 basic=!driver;
 if(basic){
 canvas=document.createElement("canvas");node.replaceChildren(canvas);
 if(shared&&!nativeInk){canvas.width=960;canvas.height=520}
 else{canvas.width=640;canvas.height=art?480:347}
 driver=software(canvas)
 }else canvas.onwebglcontextlost=()=>{
 if(disposed)return;
 driver=null;init(true);restart()
 };
 if(cycle)sequence=coverSequence(basic);
 else driver.set(art?scene(current):passport?passportCloud(basic):source(modelId,basic?(shared&&!nativeInk?.31:.35):compact?.53:.84))
 }
 function draw(now){
 if(!visible||disposed||!ready||document.hidden)return;
 if(!driver)init();
 if(now-last>=15){
 const dt=Math.min(now-last,100);
 if(cycle)clock=reduce.matches?0:clock+(last<0?0:now-last);
 last=now;
 let burst=0;
 if(art){
  if(!still)clock+=dt*(preview&&hover.current?2.3:1);
  progress=still?1:Math.min(1,progress+dt/500);
  if(current!==requested&&(still||progress===1)){
   current=requested;driver.set(scene(current));progress=still?1:0;
  }
  burst=current!==requested?progress:1-progress;
  // Fade the expanding cloud before it reaches the canvas, then reveal
  // the complete silhouette as the points settle. Works with both renderers.
  const radius=(84-36*Math.min(1,burst*3)).toFixed(1)+"%";
  if(canvas.style.getPropertyValue("--cloud-radius")!==radius)
   canvas.style.setProperty("--cloud-radius",radius);
 }
 const t=art||cycle?clock/1000:reduce.matches?0:now/1000,w=canvas.width,h=canvas.height;
 const pose=poses[modelId];
 const motion=passport||modelId===0?{}:modelId>=13?{
 scale:h/([240,220,213,241][modelId-13]),
 pitch:.46+.13*Math.sin(t*.8),yaw:-.34+.28*Math.sin(t*.79),
 roll:.24+.06*Math.cos(t*.74)
 }:modelId>=10?{
 scale:h/(modelId===12?304:271),cy:h*(.50+.014*Math.sin(t*1.35)),
 pitch:(modelId===12?.59:.31)+.063*Math.sin(t*.8),
 yaw:-.4+.22*Math.sin(t*.79),roll:.08+.035*Math.cos(t)
 }:{
 scale:h/(pose[4]*1.4),pitch:pose[0]+.075*Math.sin(t*.8),
 yaw:pose[1]+.21*Math.sin(t*.79),roll:pose[2]+.035*Math.cos(t)
 };
 const options={paper:paperMode(),w,h,pixel:1,cx:w*.50,cy:h*(.51+.014*Math.sin(t*1.35)),scale:passport?h/300:h/226,
 pitch:passport?.13+.07*Math.sin(t):.35+.06*Math.sin(t*.8),
 yaw:passport?-.31+.25*Math.sin(t*.79):-.34+.12*Math.sin(t*.86),
 roll:passport?.105+.035*Math.cos(t):.16+.025*Math.cos(t),
 ...motion,...(art?{scale:h/340}:{}),time:t*2.35,pointSize:preview?1.8:basic?(shared&&!nativeInk?1.98*1.27:1.98):compact?1.97:2.55,burst,mx:0,my:0,power:0,radius:100,lagX:0,lagY:0};
 if(sequence){
 const points=sequence(clock/1000,options);
 // Morph frames share one mutable array. Resting models are immutable.
 if(sequence.moving||points!==previousPoints)driver.set(points,sequence.moving);
 previousPoints=points
 }
 driver.draw(options)
 }
 if(animate&&(art?!still:!reduce.matches))frame=requestAnimationFrame(draw)
 }
 function restart(){cancelAnimationFrame(frame);last=-1000;if(!disposed&&visible&&ready)frame=requestAnimationFrame(draw)}
 if(art)controls.current=(next,frozen)=>{
  if(next!==requested)progress=0;
  requested=next;still=frozen;restart()
 };
 if(passport||cycle)Promise.allSettled([document.fonts.load("117px Anton"),document.fonts.load('700 67px "Pixelify Sans"')]).then(()=>{ready=true;restart()});
 // Keep a full-detail still when only an edge of a journal card is visible.
 const obs=new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting;
  animate=!nativeInk||entry.intersectionRatio>=.4;
  restart()
 },{threshold:nativeInk?[0,.4]:0});
 const theme=new MutationObserver(restart);
 theme?.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
 obs.observe(node);reduce.addEventListener("change",restart);document.addEventListener("visibilitychange",restart);
 return ()=>{theme?.disconnect();controls.current=null;disposed=true;obs.disconnect();cancelAnimationFrame(frame);reduce.removeEventListener("change",restart);document.removeEventListener("visibilitychange",restart);driver?.dispose();node.replaceChildren()}
 },[passport,modelId,shared,art,preview,cycle,nativeInk]);
 return <span className="jr-art" data-ink="native" ref={host} aria-hidden="true"/>
}

import {assembly} from "./notebook-flight";
// Use the same WebGL buffers, fan animation and pointer field as the assembly guide.
function storyPainter(scenes,draw,basic){
 const cache=new Map();
 return (current,time,mouse)=>{
  const left=Math.floor(current),mix=current-left;
  let overlay=false;
  for(const [index,weight] of [[left,1-mix],[left+1,mix]]){
   if(weight<=0)continue;
   const id=scenes[index],paper=id==="passport";
   if(!cache.has(id))cache.set(id,paper?passportCloud(basic):source(id,basic?.31:.84));
   const [pitch,yaw,roll,,height]=paper?[.13,-.31,.1,0,240]:poses[id];
   const burst=(1-weight)*.78;
   draw(cache.get(id),{overlay,opacity:weight,scale:600/(height*1.35),pitch:pitch+.06*Math.sin(time)+mouse.tilt,
    yaw:yaw+.17*Math.sin(.85*time)+mouse.turn,roll:roll+.03*Math.cos(time),time:time*2.35,
    pointSize:2.55,burst,mx:mouse.x,my:mouse.y,power:mouse.power,radius:122});
   overlay=true;
  }
 }
}
export function NotebookFlight({position,stage,caption,scenes}){
 const ref=useRef(null);
 useEffect(()=>{
  const canvas=ref.current;
  let driver,previous,basic;
  function init(){
   const gl=canvas.getContext("webgl",{antialias:false,depth:false,stencil:false,alpha:true,powerPreference:"low-power"});
   basic=!gl;driver=gl?gpu(canvas,gl):software(canvas);
   previous=null;render=null
  }
  function draw(points,options){
   if(points!==previous)driver.set(points,!scenes);
   previous=points;
   driver.draw({w:960,h:600,cx:480,cy:300,pixel:1,power:0,mx:0,my:0,lagX:0,lagY:0,radius:100,burst:0,
    paper:paperMode(),...options,pointSize:options.pointSize*(basic?1.27:1)})
  }
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let visible=false,raf,last=-1,render,current;
  const mouse={x:0,y:0,power:0,turn:0,tilt:0};
  const surface=canvas.parentElement;
  function move(e){
   if(reduced.matches)return;
   const r=canvas.getBoundingClientRect();
   const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
   Object.assign(mouse,{x:x*960,y:y*600,power:1,turn:(x-.5)*.8,tilt:(y-.5)*.45});
  }
  function leave(){mouse.power=mouse.turn=mouse.tilt=0}
  if(scenes){
   surface.addEventListener("pointermove",move);
   surface.addEventListener("pointerleave",leave);
   surface.addEventListener("pointercancel",leave);
  }
  function paint(now){
   if(!visible||document.hidden)return;
   if(!reduced.matches)raf=requestAnimationFrame(paint);
   if(!driver)init();
   if(last>=0&&now-last<15&&!reduced.matches)return;
   // Settle on a complete object even when the reader stops between chapters.
   const target=scenes?Math.round(position.current):position.current;
   if(last<0||reduced.matches)current=reduced.matches?Math.round(target):target;
   else current+=(target-current)*(1-Math.exp(-(now-last)/105));
   if(Math.abs(target-current)<.00001)current=target;
   last=now;
   render??=scenes?storyPainter(scenes,draw,basic):assembly(basic);
   const time=reduced.matches?0:now/1000;
   if(scenes)return render(Math.abs(target-current)<.01?target:current,time,mouse);
   const {points,field,pitch,yaw,roll}=render(current,time);
   draw(points,{scale:canvas.height/field,pitch:pitch+.025*Math.sin(time),yaw:yaw+.055*Math.sin(.85*time),roll,time,pointSize:2.55});
  }
  function resume(){
   cancelAnimationFrame(raf);last=-1;
   if(visible&&!document.hidden)raf=requestAnimationFrame(paint);
  }
  function sync(){if(reduced.matches)resume()}
  const stopTheme=watchTheme(resume);
  function lost(e){e.preventDefault();cancelAnimationFrame(raf)}
  function restore(){driver=null;resume()}
  canvas.addEventListener("webglcontextlost",lost);
  canvas.addEventListener("webglcontextrestored",restore);
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resume()});
  observer.observe(canvas);
  document.addEventListener("visibilitychange",resume);
  reduced.addEventListener("change",resume);
  window.addEventListener("scroll",sync,{passive:true});
  window.addEventListener("resize",sync);
  return ()=>{
   surface.removeEventListener("pointermove",move);
   surface.removeEventListener("pointerleave",leave);
   surface.removeEventListener("pointercancel",leave);
   canvas.removeEventListener("webglcontextlost",lost);
   canvas.removeEventListener("webglcontextrestored",restore);
   stopTheme();observer.disconnect();cancelAnimationFrame(raf);driver?.dispose();
   document.removeEventListener("visibilitychange",resume);
   reduced.removeEventListener("change",resume);
   window.removeEventListener("scroll",sync);
   window.removeEventListener("resize",sync);
  };
 },[position,scenes]);
 return <div className="nb-figure"><div className="jr-art" data-ink="native"><canvas ref={ref} width="960" height="600" role="img" aria-label={caption}/></div>
 <small><b>0{stage+1} / 0{scenes?.length??8}</b>　{caption}</small></div>
}
