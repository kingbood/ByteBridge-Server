import React,{useEffect,useRef,useState} from "react";
import {bbLevelDurations} from "./tester-profile.js";

const steps=[
 ["Подготовка","Сначала — питание","Создайте объявление в разделе «Ноутбуки» и нажмите «Открыть тестер». Оставьте вкладку открытой для возврата паспорта.",
 "Сохраните работу, сделайте резервную копию важных файлов. Поставьте ноутбук на твёрдый стол, освободите вентиляцию и подключите исправный подходящий адаптер.",
 "Если корпус вздулся, кабель повреждён или пахнет гарью, не запускайте тест. Отключите питание, если это безопасно, и обратитесь в сервис.",
 "Выберите тест всего ноутбука, уровень Basic или Standard и типы дисков. Сверьте название модели в Windows. Похожий корпус в 3D служит только иллюстрацией."],
 ["Осмотр","Что видно только вам","До запуска отметьте состояние зарядки, экрана, клавиатуры, тачпада, камеры, микрофона, динамиков, портов, Wi-Fi, Bluetooth и петель.",
 "Откройте белый и чёрный фон на весь экран. Ищите точки и полосы. Медленно измените угол крышки — изображение не должно пропадать.",
 "Наберите текст, проверьте жесты, сделайте запись со звуком и прослушайте её. Подключите флешку и наушники, проверьте беспроводную связь.",
 "Если что-то не проверили, так и отметьте. Для запуска нужно подтвердить исправность зарядки. Результаты осмотра попадут в паспорт со слов продавца."],
 ["Плата","Что видит Windows","Программа опрашивает систему и следит, не исчезают ли устройства и не сообщает ли Windows об ошибках подключения.",
 "Плата связывает накопитель, память и другие устройства. Если один из них теряет связь, это может выглядеть как внезапное зависание.",
 "Опрос не проверяет каждый контакт. Сверьте список устройств и попробуйте нужные вам порты при встрече."],
 ["Накопители","Читаем данные","Тестер читает данные с выбранного SSD или HDD и собирает доступные показатели состояния. Если выбраны оба типа, проверки идут по очереди.",
 "Откройте в паспорте этап диска. Смотрите на ошибки чтения, объём прочитанных данных и доступные предупреждения SMART. Высокая скорость сама по себе не доказывает исправность.",
 "Проверяется по одному диску каждого типа. Если внутри два SSD, уточните, какой прошёл проверку, и попросите отдельный отчёт о втором."],
 ["Процессор","Проверяем вычисления","Тестер нагружает процессор и сверяет результаты вычислений. Между этапами он даёт ноутбуку две минуты на охлаждение.",
 "Смотрите на ошибки, максимальную температуру и частоту под нагрузкой. Один краткий пик ещё не говорит о перегреве.",
 "Если после прогрева работа заметно замедляется, уточните, когда обслуживали охлаждение. При запахе гари или необычном треске сразу остановите тест."],
 ["Память","Записываем и сверяем","В доступную область оперативной памяти программа записывает контрольные значения, затем читает их и ищет несовпадения.",
 "Посмотрите объём, число проходов и ошибки. Область памяти, которую занимает Windows, может остаться вне проверки.",
 "Ошибки могут приводить к вылетам и потере работы. Если они повторяются, попросите продавца провести диагностику до сделки."],
 ["Графика","Под нагрузкой","Тестер проверяет видеопамять, вычисления и отрисовку в DirectX 11. В ноутбучном цикле используется слабый режим графической нагрузки.",
 "Сверьте название адаптера. Если в ноутбуке две видеокарты, результат одной нельзя переносить на вторую. Особенно важно проверить ту, на которой собираетесь играть.",
 "Ищите ошибки и пропуски измерений. Полосы, мерцание или вылет игры при прогреве — повод попросить повторную проверку."],
 ["Паспорт","Читаем результат","После полного цикла вернитесь к объявлению. Если автоматический возврат не сработал, прикрепите сохранённый JSON в течение семи дней.",
 "Откройте «Этапы и показатели» и «Не проверено». Итоговый балл берётся по самому слабому оценённому компоненту при выполнении всех условий.",
 "87% ёмкости означает, что при полном заряде батарея вмещает около 87% от исходного запаса энергии. Это не текущий заряд и не прогноз в часах.",
 "Если ёмкость ниже 80%, есть замечания или не хватает обязательных данных, класс может отсутствовать. Прочитайте рекомендации под паспортом и проверьте спорные пункты при встрече."]
];
const kinds=[[],[],["mb"],["ssd","hdd"],["cpu"],["ram"],["gpu"],[]];
const minutes=(k,l)=>bbLevelDurations[k][l]/60;
function cost(i,l){return kinds[i].map(k=>(i===3?k.toUpperCase()+" ":"")+minutes(k,l)+" мин").join(" · ")}

// Static particles in chassis coordinates. The display and deck share a hinge.
function cloud(){
 let seed=5;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 const dots=[[],[],[],[]];
 function rect(x,y,w,h,screen,color,density=1,fill=false){
  const count=(fill?w*h*.11:2*(w+h)*1.6)*density;
  for(let i=0;i<count;i++){
   let a=rand(),b=rand();
   if(!fill){if(rand()<w/(w+h))b=Math.round(b);else a=Math.round(a)}
   dots[rand()<.12?2:color].push([x+a*w+rand()*2-1,y+b*h+rand()*2-1,screen,rand()*1.7+.6]);
  }
 }
 for(const lid of [true,false]){
  const h=lid?240:262;
  rect(-210,0,420,h,lid,1,2);
  rect(-210,0,420,h,lid,0,.65,true);
 }
 rect(-199,11,398,215,true,1);
 rect(-6,230,12,4,true,3);
 for(let row=0;row<6;row++)for(let j=0;j<15;j++){
  if(row===5&&j>4&&j<10)continue;
  rect(-187+25*j,19+row*24,row===5&&j===4?146:21,19,false,1,.48);
 }
 rect(-82,174,144,72,false,2);
 rect(-210,262,420,9,false,1);
 return dots;
}
export function NotebookArt({stage=-1}){
 const ref=useRef(null);
 useEffect(()=>{
  const canvas=ref.current,ctx=canvas.getContext("2d");
  if(!ctx)return;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const dots=cloud(),palette=["#2263d4","#479afa","#dceeff","#ffad24"];
  let frame,visible=false,last=-1000;
  function paint(now){
   if(!visible||document.hidden)return;
   if(!reduced.matches)frame=requestAnimationFrame(paint);
   if(now-last<50)return;
   last=now;
   const t=reduced.matches?1:now*.001;
   const angle=.29+.13*Math.sin(t*.8),c=Math.cos(angle),s=Math.sin(angle);
   ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,720,390);
   const dot=(x,y,lid,size)=>{
    const depth=lid?-y*.22:y;
    ctx.fillRect(330+c*x+s*depth,246+.34*(depth*c-s*x)-(lid?y*.84:0),size,size);
   };
   dots.forEach((group,i)=>{
    ctx.fillStyle=palette[i];ctx.globalAlpha=i===0?.45:.92;
    for(const [x,y,lid,size] of group)dot(x,y,lid,size);
   });
   const step=stage<0?Math.floor(t/2.5)%steps.length:stage;
   const phase=t%2.5/2.5;
   // Particle diagrams on the panel, in the same perspective as its bezel.
   function line(x,y,u,v,col=3){
    ctx.fillStyle=palette[col];
    const n=Math.ceil(Math.hypot(u-x,v-y)*2);
    for(let i=0;i<=n;i++){
     const a=i/(n||1);
     dot(x+(u-x)*a+Math.sin(i*31)*1.7,118+y+(v-y)*a+Math.cos(i*13)*1.7,true,2.4);
    }
   }
   function box(x,y,w,h,col){line(x,y,x+w,y,col);line(x,y,x,y+h,col);line(x+w,y,x+w,y+h,col);line(x,y+h,x+w,y+h,col)}
   if(step===0){
    box(-97,-43,180,86,2);box(84,-15,13,30,2);
    for(let i=0;i<5;i++)if(i<=phase*5)for(let j=0;j<22;j++)line(i*33-85+j,-31,i*33-85+j,31);
   }else if(step===1){
    for(let j=0;j<5;j++)for(let i=0;i<9;i++)box(i*36-157,j*34-82,26,24,(i+j*9)===Math.floor(phase*45)?3:1);
    line(-175+phase*350,-90,-175+phase*350,90,2);
   }else if(step===2||step===4){
    box(-53,-53,106,106,2);box(-39,-39,78,78);
    for(let i=-4;i<=4;i++)for(const d of [-1,1]){
     line(d*53,i*11,d*156,i*15,1);line(i*11,d*53,i*11,d*81,1);
     const x=d*(55+phase*96);line(x,i*(11+4*phase),x+d*7,i*(11+4*phase),step===2?3:2);
    }
    if(step===4)for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)box(i*13-4,j*13-4,8,8,Math.sin(t*5+i+j)>0?3:1);
   }else if(step===3||step===5){
    box(-160,-45,320,90,2);
    for(let i=0;i<8;i++){box(i*38-149,-24,31,53,i<=phase*8?3:1)}
    for(let i=0;i<(step===5?65:9);i++){const x=step===5?-150+i*4.6:161;line(x,step===5?-45:i*8-32,x+(step===5?0:15),step===5?-56:i*8-32)}
   }else if(step===6){
    for(const x of [-76,76])for(let i=0;i<96;i++){
     const a=i*Math.PI/48;line(x+67*Math.cos(a),67*Math.sin(a),x+67*Math.cos(a+.07),67*Math.sin(a+.07),2);
     const b=t*3+Math.floor(i/8)*Math.PI/6;line(x+13*Math.cos(b),13*Math.sin(b),x+60*Math.cos(b+.18+i%8*.03),60*Math.sin(b+.18+i%8*.03),i%8===0?3:1);
    }
   }else{
    box(-73,-88,146,176,2);
    for(let i=0;i<5;i++)line(-50,63-i*20,15+25*Math.sin(i),63-i*20,1);
    line(-36,-43,-10,-65);line(-10,-65,39,-24);
    line(-70,85-170*phase,70,85-170*phase);
   }
  }
  function resume(){cancelAnimationFrame(frame);last=-1000;if(visible&&!document.hidden)frame=requestAnimationFrame(paint)}
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resume()});
  observer.observe(canvas);document.addEventListener("visibilitychange",resume);reduced.addEventListener("change",resume);
  return ()=>{visible=false;observer.disconnect();cancelAnimationFrame(frame);document.removeEventListener("visibilitychange",resume);reduced.removeEventListener("change",resume)};
 },[stage]);
 return <div className="jr-art" aria-hidden="true"><canvas ref={ref} width="1440" height="780"/></div>
}
export function NotebookGuide({go}){
 const refs=useRef([]),[active,set]=useState(0),[level,choose]=useState(1);
 const jump=i=>refs.current[i]?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
 useEffect(()=>{
  function sync(){set(Math.max(0,refs.current.filter(el=>el&&el.getBoundingClientRect().top<innerHeight*.45).length-1))}
  sync();window.addEventListener("scroll",sync,{passive:true});return ()=>window.removeEventListener("scroll",sync);
 },[]);
 const total=["mb","ssd","cpu","ram","gpu"].reduce((t,k)=>t+minutes(k,level),8);
 return <article className="jr jr-guide nb-guide">
  <button className="jr-back" onClick={()=>go("hub")}>← Журнал ByteBridge</button>
  <div className="jr-cover"><div><span className="jr-label">Диагностика　/　Windows x64</span><h1>Как проверяется ноутбук</h1>
   <p>От осмотра корпуса до Hardware Passport. Пройдите восемь шагов и узнайте, что можно проверить без разборки.</p>
   <button className="jr-primary" onClick={()=>jump(0)}>Начать ↓</button></div><NotebookArt/></div>
  <div className="jr-bar" style={{"--read":(active+1)/steps.length}}>
   <button onClick={()=>go("hub")}>← Журнал</button>
   <select aria-label="Этап инструкции" value={active} onChange={e=>jump(+e.target.value)}>{steps.map(([name],i)=><option key={i} value={i}>{i+1} · {name}</option>)}</select>
   <select aria-label="Уровень проверки" value={level} onChange={e=>choose(+e.target.value)}><option value="0">Basic</option><option value="1">Standard</option></select>
  </div>
  {steps.map(([topic,title,lead,...actions],i)=><section className="jr-step" key={i} ref={el=>refs.current[i]=el}>
   <NotebookArt stage={i}/><div className="jr-text"><span className="jr-label">0{i+1} / 08　{topic}　{cost(i,level)}</span><h2>{title}</h2><p>{lead}</p>
   {i===0&&<p>С одним SSD по плану около {Math.floor(total/60)} ч {total%60} мин с паузами, без ручного осмотра. Измените уровень в меню выше, чтобы сравнить время.</p>}
   <ol>{actions.map(line=><li key={line}>{line}</li>)}</ol>
   {i<7?<button className="jr-next" onClick={()=>jump(i+1)}>{steps[i+1][0]} ↓</button>:<a className="jr-next" href="#passport/laptop0">Открыть демо-паспорт ↗</a>}</div>
  </section>)}
 </article>
}
