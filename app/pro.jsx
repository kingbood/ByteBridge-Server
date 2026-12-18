import {BannerSky} from "./banner-sky";
import {GuideArt,cloudLayer,guidePalette} from "./particles";
import React,{useRef,useState} from "react";
import {Send,Ticket,Copy,Gift,Truck,Megaphone,ShieldCheck,ArrowUpRight,ArrowRight,Check,Layers3,ChartNoAxesCombined,Users,Diamond,Pause,Play} from "lucide-react";

const proChapters=[
 [Diamond,"BB Pro","Ваш магазин на ByteBridge","От первой партии видеокарт до сотен объявлений. Ведите каталог, следите за продажами и работайте вместе в одном кабинете."],
 [Layers3,"Каталог","Вся партия за один раз","Привезли 20 одинаковых видеокарт? Загрузите объявления пакетом и обновляйте остатки в одном месте. У каждого экземпляра останется свой паспорт."],
 [ChartNoAxesCombined,"Аналитика","Что приносит продажи?","Сравните просмотры, обращения и продажи. Так проще увидеть, какие объявления стоит продвигать, а где пора поменять фото или цену."],
 [Users,"Команда","Один магазин на всю команду","Мастер проверяет технику, менеджер публикует объявления, а вы следите за результатами. У каждого свой вход в общий кабинет."],
];

const benefits=[
 [Gift,"Бонусы","Хорошая сделка сближает","После получения товара и подтверждения совпадения с паспортом каждому участнику планируем начислять по 300 байт-баксов."],
 [Truck,"Покупателю","Меньше трат на доставку","Потратьте бонус на следующую доставку. Если она стоит 600 ₽, с 300 байт-баксами останется заплатить 300 ₽."],
 [Megaphone,"Продавцу","Больше внимания к товару","Используйте бонус для продвижения следующего объявления. Например, из 400 ₽ можно покрыть бонусами 200 ₽, а 100 байт-баксов оставить на потом."],
 [ShieldCheck,"Условия","30 дней на бонус","За одну сделку каждый получит бонус один раз. В течение 30 дней им можно покрыть до половины стоимости услуги. Бонусы нельзя вывести или внести за товар в качестве предоплаты."],
];

const invitations=[
 [Send,"Друзья","Позвать своих","Друг ищет видеокарту или продаёт старый ноутбук? Покажите ему ByteBridge и расскажите, как проверить технику до покупки."],
 [Ticket,"Код","Ваше приглашение","После запуска программы вы сможете отправить другу свой код. Пока можно скопировать демо-код и посмотреть, как будет работать приглашение."],
 [ShieldCheck,"Сделка","Первая сделка","Для бонуса другу нужно будет завершить первую подтверждённую сделку. За одну только регистрацию бонус не предусмотрен."],
 [Gift,"Бонусы","По 200 каждому","Планируем начислить вам и другу по 200 байт-баксов. Дату запуска и полные условия опубликуем отдельно."],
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
 if(index===8){
  // A folded paper plane and its dotted flight path.
  for(let i=0;i<180;i++){
   const t=i/180;
   if(i%18<10)rect(-207+139*t+29*Math.sin(t*8),75+40*Math.sin(t*5),3,3,1,gold,1,true)
  }
  layer(-10,.65);
  const nose=[170,-118],wing=[-158,-21],fold=[-46,23],tail=[-36,112],tip=[65,128];
  function face(vertices,color,z,density){
   path([...vertices,vertices[0]],color,3);c.fillStyle=color;c.fill();layer(z,density)
  }
  face([nose,wing,fold],blue,-5,.105);
  face([nose,fold,tail],gold,0,.24);
  face([nose,[-12,43],tip],blue,5,.16);
  path([wing,nose,tip,[-12,43],tail,fold,wing],white,3);
  path([fold,nose,[-12,43]],gold,3);
  path([tail,[13,75]],gold,3)
 }else if(index===9){
  for(let i=-12;i<=0;i+=4){
   rect(-164,-90,328,180,18,i?blue:white,4);layer(i,.24)
  }
  for(let i=-75;i<80;i+=19)rect(72,i,4,11,2,blue,1,true);
  for(let i=0;i<13;i++)rect(92+4*i,-56,i%3?1:3,112,0,gold,1,true);
  c.fillStyle=white;c.font="bold 19px sans-serif";c.fillText("BYTEBRIDGE",-133,-36);
  c.fillStyle=gold;c.font="900 59px sans-serif";c.fillText("BB-2K",-133,38,182)
 }else if(index===10){
  for(const sign of [-1,1]){
   c.save();c.translate(sign*89,sign*-23);c.scale(.87,1);
   for(let z=-20;z<0;z+=4){
    rect(-92+z*.5,-92,184,184,92,blue,4);layer(z,.35)
   }
   rect(-92,-92,184,184,92,gold,6);rect(-79,-79,158,158,79,white,2);
   c.font="900 52px sans-serif";c.fillStyle=gold;c.textAlign="center";c.fillText("+200",0,16,134);
   layer(3,.51);c.restore();
  }
 }else if(index===4){
  // Separate sides, lid and ribbon so the edges have depth as the gift turns.
  for(let z=-25;z<=0;z+=4){
   rect(-123,-28,246,144,8,blue,2);
   rect(-139,-60,278,40,7,blue,2);
   layer(z,.16)
  }
  rect(-123,-28,246,144,8,blue,1,true);
  rect(-139,-60,278,40,7,blue,1,true);layer(0,.044);
  rect(-123,-28,246,144,8,white,3);
  rect(-139,-60,278,40,7,white,3);
  rect(-114,-12,228,118,4,blue,2);layer(1,.38);
  rect(-19,-59,38,174,3,gold,1,true);
  rect(-19,-59,38,174,3,white,2);
  for(const sign of [-1,1]){
   c.save();c.scale(sign,1);
   c.beginPath();c.moveTo(0,-62);c.bezierCurveTo(35,-160,119,-123,72,-78);c.quadraticCurveTo(52,-58,0,-62);
   c.strokeStyle=gold;c.lineWidth=12;c.stroke();
   c.strokeStyle=white;c.lineWidth=2;c.stroke();c.restore();
  }
  layer(5,.32);
  rect(-16,-76,32,24,8,gold,1,true);
  for(const x of [-77,77]){
   c.save();c.translate(x,50);c.textAlign="center";c.fillStyle=white;
   c.font="900 33px sans-serif";c.fillText("+300",0,10);c.restore();
  }
  layer(8,.58)
 }else if(index===5){
  rect(-134,-95,210,152,12,blue,1,true);layer(-9,.055);
  rect(-134,-95,210,152,12,white,4);
  path([[76,-52],[131,-52],[167,0],[167,57],[76,57]],blue,6);
  path([[96,-37],[122,-37],[143,-5],[96,-5],[96,-37]],white,3);
  for(let i=0;i<3;i++)path([[-195+i*9,-45+i*27],[-93+i*9,-45+i*27]],gold,5)
  path([[-38,-19],[-14,6],[36,-47]],gold,11);
  layer(0,.42);
  for(const x of [-68,115]){
   rect(x-32,31,64,64,32,white,6);rect(x-14,49,28,28,14,gold,1,true)
  }
 }else if(index===6){
  path([[-85,14],[-58,107],[-16,107],[-39,14]],gold,10);
  rect(-147,-60,121,86,24,blue,1,true);layer(-7,.13);
  rect(-147,-60,121,86,24,white,5);
  path([[-31,-58],[80,-112],[80,77],[-31,25],[-31,-58]],blue,7);
  for(let k=0;k<15;k++)path([[-29,-56+5.6*k],[80,-108+13*k]],blue,2);
  rect(70,-128,24,222,10,gold,1,true);
  for(let k=-1;k<=1;k++)path([[132,-16+k*41],[184-Math.abs(k)*12,-16+k*75]],gold,8)
 }else if(index===7){
  for(let z=-14;z<=0;z+=3){
   path([[0,-133],[117,-90],[112,12],[93,60],[55,101],[0,132],[-55,101],[-93,60],[-112,12],[-117,-90],[0,-133]],z===0?white:blue,5);
   layer(z,.32)
  }
  rect(-72,-78,144,144,72,blue,4);
  path([[-42,-5],[-10,27],[47,-34]],gold,16)
 }else if(index===0){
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

const rewardShape=(index,basic)=>shape(index+4,basic);

const invitationShape=(index,basic)=>shape([8,9,7,10][index],basic);

export function ProfileBanner({bonus=false,invite=false,onClick}){
 const [active,highlight]=useState(false);
 const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
 return <button className={"profile-promo "+(invite?"promo-invite":bonus?"promo-bonus":"promo-pro")} onClick={onClick}
  onPointerEnter={()=>highlight(true)} onPointerLeave={()=>highlight(false)}
  onFocus={()=>highlight(true)} onBlur={()=>highlight(false)}>
  <BannerSky/>
  <span className="promo-text">
   <small>{invite?"Для друзей":bonus?"Выгодно обоим":"BB Pro"}</small>
   <strong>{invite?<>Позвать<br/>своих</>:bonus?<>Хорошая сделка<br/>сближает</>:<>Работайте<br/>масштабнее</>}</strong>
   <span>{invite?"Бонусы за первую сделку друга":bonus?"По 300 байт-баксов покупателю и продавцу":"Для магазинов, мастеров и команд"}</span>
   <em>{invite?"Как пригласить":bonus?"Условия акции":"Открыть BB Pro"} <ArrowUpRight size={17}/></em>
  </span>
  <GuideArt passport art={invite?invitationShape:bonus?rewardShape:shape} paused={reduced} preview active={active}/>
 </button>
}

export function Pro({interested,toggle,bonus=false,go,invite=false,referral,copy}){
 const chapters=invite?invitations:bonus?benefits:proChapters;
 const [chapter,set]=useState(0),[paused,pause]=useState(()=>matchMedia("(prefers-reduced-motion: reduce)").matches);
 const [,,heading,description]=chapters[chapter];
 const touch=useRef(null);
 return <section className={"bb-pro-show"+(invite?" invite-show":bonus?" bonus-show":"")} aria-label={invite?"Позвать своих":bonus?"Выгодно обоим":"Презентация ByteBridge Pro"}>
  <div className="pro-stage">
   <div className="pro-copy">
    <div className="pro-meta">{invite?"Для друзей":bonus?"Выгодно обоим":"BB PRO"} <i/> 0{chapter+1} / 04</div>
    <div aria-live="polite" key={chapter}><h1>{heading}</h1><p>{description}</p></div>
    <button className="pro-next" onClick={()=>set((chapter+1)%4)}>{chapter===3?"К началу":chapter===0?(bonus||invite?"Как это работает":"Смотреть возможности"):"Дальше"} <ArrowRight size={18}/></button>
   </div>
   <div className="pro-scene" onTouchStart={e=>touch.current=e.touches[0].clientX} onTouchEnd={e=>{
    const dx=e.changedTouches[0].clientX-touch.current;
    if(Math.abs(dx)>50)set((chapter+(dx<0?1:3))%4)
   }}>
    <GuideArt passport art={invite?invitationShape:bonus?rewardShape:shape} chapter={chapter} paused={paused}/>
    <button aria-label={paused?"Включить анимацию":"Приостановить анимацию"} onClick={()=>pause(!paused)}>{paused?<Play size={16}/>:<Pause size={16}/>}</button>
   </div>
  </div>
  <div className="pro-tabs">{chapters.map(([Icon,title],i)=><button key={title} aria-pressed={i===chapter} onClick={()=>set(i)}><Icon size={18}/>{title}</button>)}</div>
  {invite?<div className="invite-details">
   <div><small>Демо-код приглашения</small><code>{referral}</code></div>
   <button onClick={()=>copy(referral)}><Copy size={17}/>Скопировать код</button>
   <p>Программа готовится к запуску. Приглашения пока не учитываются, бонусы не начисляются.</p>
  </div>:bonus?<div className="bonus-details">
   <p>Акция готовится к запуску. Бонусы пока не начисляются.</p>
   <div><strong>1 байт-бакс</strong><small>1 ₽ скидки</small></div>
   <div><strong>До 50%</strong><small>стоимости услуги</small></div>
   <div><strong>30 дней</strong><small>с начисления</small></div>
   <div className="bonus-actions"><button onClick={()=>go("catalog")}>Найти комплектующее <ArrowRight size={17}/></button>
    <button onClick={()=>go("sell")}>Выставить своё <ArrowUpRight size={17}/></button></div>
  </div>:<><div className="pro-offer">
   <div><small>Планируемая цена</small><strong>1 000 ₽ <span>/ месяц</span></strong></div>
   <div><b>0% комиссии на старте</b><small>BB Pro готовится к запуску.</small></div>
   <button aria-pressed={interested} onClick={toggle}>{interested?<><Check size={18}/>Интерес отмечен</>:<>Мне интересен Pro <ArrowRight size={18}/></>}</button>
  </div>
  <p className="pro-note">{interested?"Выбор сохранён. Нажмите ещё раз, чтобы отменить.":"Выбор сохраняется только в этом браузере."} Без подписки и списаний.</p></>}
 </section>
}
