import {GuideArt,cloudLayer,guidePalette} from "./particles";
import React,{useRef,useState} from "react";
import {ArrowRight,Check,Layers3,ChartNoAxesCombined,Users,Diamond,Pause,Play} from "lucide-react";

const chapters=[
 [Diamond,"BB Pro","Ваш магазин на ByteBridge","От первой партии видеокарт до сотен объявлений. Ведите каталог, следите за продажами и работайте вместе в одном кабинете."],
 [Layers3,"Каталог","Вся партия за один раз","Привезли 20 одинаковых видеокарт? Загрузите объявления пакетом и обновляйте остатки в одном месте. У каждого экземпляра останется свой паспорт."],
 [ChartNoAxesCombined,"Аналитика","Что приносит продажи?","Сравните просмотры, обращения и продажи. Так проще увидеть, какие объявления стоит продвигать, а где пора поменять фото или цену."],
 [Users,"Команда","Один магазин на всю команду","Мастер проверяет технику, менеджер публикует объявления, а вы следите за результатами. У каждого свой вход в общий кабинет."],
];

// Use the journal passport sampler for every depth layer.
function shape(index,basic){
 const mask=document.createElement("canvas");
 mask.width=880;mask.height=660;
 const c=mask.getContext("2d",{willReadFrequently:true});
 c.scale(2,2);c.translate(220,165);c.lineJoin=c.lineCap="round";
 const {gold,ice:white,blue}=guidePalette,points=[];
 const layer=(z,n)=>cloudLayer(c,points,z,n*(basic ? .48 : 1));
 function rect(x,y,w,h,r,color,line=2,fill=false){
  c.beginPath();c.roundRect(x,y,w,h,r);c.lineWidth=line;
  if(fill){c.fillStyle=color;c.fill()}else{c.strokeStyle=color;c.stroke()}
 }
 function path(points,color,width){
  c.beginPath();c.lineWidth=width;c.strokeStyle=color;
  points.forEach(([x,y])=>c.lineTo(x,y));c.stroke();
 }
 if(index===0){
  for(let z=-10;z<0;z+=3){rect(-178,-110,356,220,17,blue,2);layer(z,.19)}
  rect(-178,-110,356,220,17,blue,1,true);layer(0,.012);
  rect(-178,-110,356,220,17,white,2);
  rect(-172,-104,344,208,13,blue,1);layer(1,.42);
  for(let i=0;i<32;i++){
   c.beginPath();c.moveTo(-168,56+i*1.35);c.bezierCurveTo(25,160-i*2,75,-40+i*3,168,-82+i*4);
   c.strokeStyle=i%5?blue:gold;c.lineWidth=.85;c.stroke()
  }
  c.fillStyle=white;c.font="900 51px sans-serif";c.fillText("BB",-147,0);
  c.fillStyle=gold;c.fillText("PRO",-56,0);layer(4,.5);
  for(let i=0;i<3;i++)rect(95+i*14,-77,9,13+i*7,3,gold,1,true);
  c.fillStyle=gold;c.font="bold 13px sans-serif";c.fillText("BYTEBRIDGE",-144,-65)
 }else if(index===1){
  for(let i=2;i>=0;i--){
   c.save();c.translate(i*46-46,38-i*38);

   rect(-118,-86,236,172,14,i?blue:white,3);
   rect(-98,-64,196,85,10,gold,3);
   for(const x of [-47,47]){
    c.save();c.translate(x,-21);
    rect(-33,-33,66,66,33,white,2);
    for(let b=0;b<10;b++){c.rotate(Math.PI/5);path([[0,0],[9,9],[26,7]],gold,6)}
    c.restore()
   }
   rect(-97,40,128,8,4,white,1,true);rect(-97,57,84,5,2,blue,1,true);
   if(i){
    c.globalCompositeOperation="destination-out";
    rect(-161,-56,238,180,14,white,1,true);
   }
   c.restore();layer(8-i*8,.33);
  }
 }else if(index===2){
  [42,88,64,126,180].forEach((h,i)=>{
   let x=i*63-153;
   rect(x,113-h,44,h,5,i===4?gold:blue,1,true);
   rect(x,113-h,44,h,5,white,2);
  })
  layer(-6,.13);
  path([[-136,27],[-70,-22],[-10,1],[142,-108]],gold,6);
  path([[95,-110],[142,-108],[135,-62]],white,6)
 }else{
  for(const x of [-110,110,0]){
   c.save();c.translate(x,x?12:-9);if(x)c.scale(.74,.74);
   rect(-48,-108,96,96,48,x?blue:gold,1,true);
   rect(-48,-108,96,96,48,white,2);

   rect(-80,6,160,103,[70,70,15,15],x?blue:gold,5);
   for(let i=0;i<6;i++)rect(-63,22+i*12,126,72-i*12,30,x?blue:gold,1);
   c.restore();layer(x?-14:9,.19)
  }
 }
 layer(3,.34);
 return new Float32Array(points)
}

export function Pro({interested,toggle}){
 const [chapter,set]=useState(0),[paused,pause]=useState(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
 const [,,heading,copy]=chapters[chapter];
 const touch=useRef(null);
 return <section className="bb-pro-show" aria-label="Презентация ByteBridge Pro">
  <div className="pro-stage">
   <div className="pro-copy">
    <div className="pro-meta">BB PRO <i/> 0{chapter+1} / 04</div>
    <div aria-live="polite" key={chapter}><h1>{heading}</h1><p>{copy}</p></div>
    <button className="pro-next" onClick={()=>set((chapter+1)%4)}>{chapter===3?"К началу":chapter===0?"Смотреть возможности":"Дальше"} <ArrowRight size={18}/></button>
   </div>
   <div className="pro-scene" onTouchStart={e=>touch.current=e.touches[0].clientX} onTouchEnd={e=>{
    const dx=e.changedTouches[0].clientX-touch.current;
    if(Math.abs(dx)>50)set((chapter+(dx<0?1:3))%4)
   }}>
    <GuideArt passport art={shape} chapter={chapter} paused={paused}/>
    <button aria-label={paused?"Включить анимацию":"Приостановить анимацию"} onClick={()=>pause(!paused)}>{paused?<Play size={16}/>:<Pause size={16}/>}</button>
   </div>
  </div>
  <div className="pro-tabs">{chapters.map(([Icon,title],i)=><button key={title} aria-pressed={i===chapter} onClick={()=>set(i)}><Icon size={18}/>{title}</button>)}</div>
  <div className="pro-offer">
   <div><small>Планируемая цена</small><strong>1 000 ₽ <span>/ месяц</span></strong></div>
   <div><b>0% комиссии на старте</b><small>BB Pro готовится к запуску.</small></div>
   <button aria-pressed={interested} onClick={toggle}>{interested?<><Check size={18}/>Интерес отмечен</>:<>Мне интересен Pro <ArrowRight size={18}/></>}</button>
  </div>
  <p className="pro-note">{interested?"Выбор сохранён. Нажмите ещё раз, чтобы отменить.":"Выбор сохраняется только в этом браузере."} Без подписки и списаний.</p>
 </section>
}
