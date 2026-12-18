import {GuideArt,NotebookFlight} from "./particles";
import React,{useEffect,useRef,useState} from "react";
import {bbLevelDurations} from "./tester-profile.js";

const steps=[
 ["Подготовка","Сначала — питание","Выберите категорию «Ноутбуки» и нажмите «Проверить ноутбук». В готовом черновике нажмите «Открыть тестер». Ссылка откроет проверку всего ноутбука. Оставьте вкладку открытой для возврата паспорта.",
 "Сохраните работу, сделайте резервную копию важных файлов. Поставьте ноутбук на твёрдый стол, освободите вентиляцию и подключите исправный подходящий адаптер.",
 "Если корпус вздулся, кабель повреждён или пахнет гарью, не запускайте тест. Отключите питание, если это безопасно, и обратитесь в сервис.",
 "Выберите уровень Basic или Standard и типы дисков. Сверьте название модели в Windows. Похожий корпус в 3D служит только иллюстрацией."],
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
const diagrams={0:"Питание от сети",1:"Экран и клавиатура",3:"Накопитель M.2",7:"Ноутбук собран · паспорт",2:"Плата ноутбука · теплотрубки и две турбины",4:"Мобильный процессор · распаян на плате",5:"Модуль SO-DIMM · в некоторых моделях память распаяна",6:"Дискретная графика · чип и видеопамять на плате"};
const kinds=[[],[],["mb"],["ssd","hdd"],["cpu"],["ram"],["gpu"],[]];
const minutes=(k,l)=>bbLevelDurations[k][l]/60;
function cost(i,l){return kinds[i].map(k=>(i===3?k.toUpperCase()+" ":"")+minutes(k,l)+" мин").join(" · ")}

// Use the original journal models and motion for each diagnostic stage.
export function NotebookArt({stage=-1}){
 const model=[11,12,13,4,14,15,16][stage]??10;
 return <GuideArt passport={stage===7} modelId={model} shared/>;
}
export function NotebookGuide({go}){
 const position=useRef(0),refs=useRef([]),[active,set]=useState(0),[level,choose]=useState(1);
 const jump=i=>refs.current[i]?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
 useEffect(()=>{
  function sync(){
   const mobile=matchMedia("(max-width:800px)").matches;
   const anchor=mobile?54+Math.min(innerWidth*.625,innerHeight*.31)+54:64;
   const tops=refs.current.map(el=>el.getBoundingClientRect().top-anchor);
   const i=Math.max(0,tops.filter(y=>y<=0).length-1);
   const t=i===7?0:Math.min(1,Math.max(0,-tops[i]/(tops[i+1]-tops[i])));
   position.current=i+Math.max(0,Math.min(1,(t-.39)/.61));
   set(Math.round(position.current));
  }
  const resize=new ResizeObserver(sync);
  refs.current.forEach(el=>resize.observe(el));
  sync();window.addEventListener("scroll",sync,{passive:true});window.addEventListener("resize",sync);
  return ()=>{resize.disconnect();window.removeEventListener("scroll",sync);window.removeEventListener("resize",sync)};
 },[]);
 const total=["mb","ssd","cpu","ram","gpu"].reduce((t,k)=>t+minutes(k,level),8);
 return <article className="jr jr-guide nb-guide">
  <button className="jr-back" onClick={()=>go("hub")}>← Журнал ByteBridge</button>
  <div className="jr-cover"><div><span className="jr-label">Диагностика　/　Windows x64</span><h1>Как проверяется ноутбук</h1>
   <p>От осмотра корпуса до Hardware Passport. Прокрутите инструкцию, чтобы заглянуть внутрь типового ноутбука. Для проверки разбирать его не нужно.</p>
   <button className="jr-primary" onClick={()=>jump(0)}>Начать ↓</button></div><NotebookArt/></div>
  <div className="jr-bar" style={{"--read":(active+1)/steps.length}}>
   <button onClick={()=>go("hub")}>← Журнал</button>
   <select aria-label="Этап инструкции" value={active} onChange={e=>jump(+e.target.value)}>{steps.map(([name],i)=><option key={i} value={i}>{i+1} · {name}</option>)}</select>
   <select aria-label="Уровень проверки" value={level} onChange={e=>choose(+e.target.value)}><option value="0">Basic</option><option value="1">Standard</option></select>
  </div>
  <div className="nb-tour">
  <NotebookFlight position={position} stage={active} caption={diagrams[active]}/>
  <div className="nb-chapters">
  {steps.map(([topic,title,lead,...actions],i)=><section className="jr-step" key={i} ref={el=>refs.current[i]=el}>
   <div className="jr-text"><span className="jr-label">0{i+1} / 08　{topic}　{cost(i,level)}</span><h2>{title}</h2><p>{lead}</p>
   {i===0&&<p>С одним SSD по плану около {Math.floor(total/60)} ч {total%60} мин с паузами, без ручного осмотра. Измените уровень в меню выше, чтобы сравнить время.</p>}
   <ol>{actions.map(line=><li key={line}>{line}</li>)}</ol>
   {i<7?<button className="jr-next" onClick={()=>jump(i+1)}>{steps[i+1][0]} ↓</button>:<a className="jr-next" href="#passport/laptop0">Открыть демо-паспорт ↗</a>}</div>
  </section>)}
  </div></div>
 </article>
}
