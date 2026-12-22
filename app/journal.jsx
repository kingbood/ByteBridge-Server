import {NotebookArt} from "./notebook-guide";
import {Motion,Complete,Constellation,GuideArt,AssemblyCover} from "./particles";
import React,{useEffect,useRef,useState} from "react";
import credits from "./photo-credits.json";
import chapters from "./assembly.json";
const key="bb.assembly.completed.v1";
const pad=n=>String(n).padStart(2,"0");
const photo=id=>globalThis.byteBridgeAsset?.("/journal/"+id+".webp")||"/journal/"+id+".webp";
function Credit({id}){
 const [name,code,url]=credits[id],zero=code.startsWith("zero");
 const license=zero?"CC0":code==="pd"?"Public domain":"CC "+code.replace("/"," ").toUpperCase();
 const href=code==="pd"?url:"https://creativecommons.org/"+(zero?"publicdomain/":"licenses/")+code+"/";
 return <small className="jr-credit">Фото · <a href={url} target="_blank" rel="noopener noreferrer">{name}</a> · <a href={href} target="_blank" rel="noopener noreferrer">{license}</a></small>
}
function AssemblyIntro({start,label}){
 return <div className="jr-cover">
  <div><span className="jr-label">Практикум　/　{chapters.length} шагов</span>
  <h1>Как собрать<br/>свой ПК</h1>
  <p>От пустого корпуса до первого запуска. Разберёмся, куда вставить каждую деталь, как отличить похожие кабели и что проверить до включения.</p>
  <button className="jr-primary" onClick={start}>{label} <span aria-hidden="true">↓</span></button></div>
  <Constellation/>
 </div>
}
const guides=[
 {href:"#tester-guide",tag:"Самостоятельная диагностика",title:"Как проверить свой ПК",summary:"Выберите тест, задайте время и разберитесь, что означают проценты памяти и ошибки.",icon:"M3 5h18v13H3z M6 12h3l2-4 3 8 2-4h2 M9 21h6"},
 {href:"#pc-guide",tag:"Практикум",title:"Как собрать свой ПК",summary:"От пустого корпуса до первого запуска. Покажем, куда вставить каждую деталь и как подключить кабели.",icon:"M3 4h18v13H3z M8 21h8 M12 17v4 M9 8l-2 2 2 2 M15 8l2 2-2 2"},
 {href:"#notebook-guide",tag:"Диагностика",title:"Как проверяется ноутбук",summary:"Разберитесь, как осмотреть ноутбук, запустить проверку и прочитать результаты.",icon:"M4 5h16v12H4z M2 20h20"},
 {passport:true,href:"./method.html?v=guide14",tag:"Гид покупателя",title:"Как читать паспорт",summary:"Как оценить комплектующие и ноутбук по паспорту, понять износ батареи и узнать, что ещё стоит проверить.",icon:"M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6 M9 16h4"},
 {href:"./ByteBridge-3D.html?v=v6-guide#intro",tag:"Знакомство с тестером",title:"Как это работает",summary:"Посмотрите, как ByteBridge проверяет комплектующие и показывает результаты диагностики.",icon:"M2 5h20v13H2z M8 21h8 M12 18v3 M10 8.5l5 3-5 3z"}
];
export function Journal({go}){
 return <section className="jr"><div className="jr-mast"><h1>Журнал ByteBridge</h1><span>Сборка и диагностика</span></div>
 <div className="jr-cover jr-featured">
  <div><span className="jr-label">Гид покупателя　/　3 минуты</span>
   <h2>Для чего нужен ByteBridge</h2>
   <p>Почему новые детали дорожают, стоит ли бояться майнинга и как проверить покупку с рук? Разберёмся на примере двух одинаковых видеокарт с разницей в цене 6 000 ₽.</p>
   <button className="jr-primary" onClick={()=>go("why-bytebridge")}>Читать статью <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 16 16 4M5 4h11v11"/></svg></button>
  </div>
  <GuideArt nativeInk cycle/>
 </div>
 <h2 className="jr-heading">Ещё в журнале</h2>
 <div className="jr-cards">{guides.map(({href,tag,title,summary,icon,passport})=>
 <a key={href} href={href} onClick={e=>{if(href.startsWith("#")&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();go(href.slice(1))}}} target={href.startsWith("#")?"_self":"_blank"} rel="noopener noreferrer">
 {href==="#tester-guide"?<GuideArt nativeInk modelId={1}/>:href==="#pc-guide"?<AssemblyCover/>:href==="#notebook-guide"?<NotebookArt nativeInk/>:<GuideArt nativeInk passport={passport}/>}
 <span className="jr-label"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={icon}/></svg>{tag}</span>
 <strong>{title} <span aria-hidden="true"><svg width="0.8em" height="0.8em" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 16 16 4M5 4h11v11"/></svg></span></strong><span>{summary}</span>
 </a>)}</div></section>
}
function Photos({items}){
 const [current,select]=useState(0),dialog=useRef(null);
 const [id,caption]=items[current];
 function image(){return <img key={id} loading="lazy" src={photo(id)} alt={caption}/>}
 return <figure className="jr-photos">
 <button className="jr-photo" onClick={()=>dialog.current.showModal()} aria-label={"Увеличить фото. "+caption}>{image()}<span aria-hidden="true">⤢</span></button>
 {items.length>1&&<div className="jr-thumbs">{items.map(([n,c],i)=><button key={n} aria-label={c} title={c} aria-pressed={i===current} onClick={()=>select(i)}><img loading="lazy" src={photo(n)} alt=""/></button>)}</div>}
 <figcaption aria-live="polite">{caption}<Credit id={id}/></figcaption>
 <dialog className="jr-zoom" ref={dialog} aria-label={caption} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
 <button onClick={()=>dialog.current.close()} aria-label="Закрыть фото">×</button>{image()}<p>{caption}</p><Credit id={id}/></dialog>
 </figure>
}
function saved(){
 try{const a=JSON.parse(localStorage.getItem(key));if(Array.isArray(a))return chapters.map((_,i)=>i).filter(i=>a.includes(i))}catch{}
 return []
}
const problems=[
 ["Ничего не происходит","Проверьте розетку, сетевой кабель и выключатель блока питания. Перед проверкой внутри корпуса выключите блок и отсоедините сетевой кабель. Сверьте PWR SW со схемой платы, затем проверьте ATX и CPU. Не замыкайте контакты отвёрткой."],
 ["Вентиляторы работают, экран тёмный","Дождитесь окончания настройки памяти. Проверьте вход монитора и видеокабель. Посмотрите, какой индикатор платы остаётся включённым. CPU, DRAM, VGA и BOOT указывают на этап запуска. Расшифровку ищите в руководстве. На обесточенном ПК попробуйте одну планку в рекомендованном слоте."],
 ["В BIOS нет накопителя","Посмотрите список NVMe или SATA в BIOS. Новый пустой диск может не отображаться в списке загрузки. Уточните совместимость слота и общие линии с другими портами. Обесточьте ПК перед проверкой разъёмов."],
 ["Компьютер выключается или перегревается","Прекратите запуски. Отключите сеть и проверьте крепление охлаждения, снята ли плёнка с основания и подключены ли вентилятор и помпа. При повторном отключении обратитесь в сервис. Не разбирайте блок питания."]
];
export function Assembly({go,fromBuild=false}){
 const [done,setDone]=useState(saved),[active,setActive]=useState(0),[stored,setStored]=useState(true);
 const root=useRef(null),bar=useRef(null),refs=useRef([]),finish=useRef(null);
 const pending=chapters.findIndex((_,i)=>!done.includes(i));
 function jump(i){const el=refs.current[i]||finish.current;window.scrollTo({top:window.scrollY+el.getBoundingClientRect().top-bar.current.offsetHeight,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});el.focus({preventScroll:true})}
 function toggle(i){
 const list=done.includes(i)?done.filter(x=>x!==i):[...done,i];setDone(list);
 try{localStorage.setItem(key,JSON.stringify(list));setStored(true)}catch{setStored(false)}
 }
 useEffect(()=>{
 const node=root.current;let frame;
 function paint(){
 frame=0;let index=0;
 for(const [i,el] of [...refs.current,finish.current].entries()){
 const rect=el.getBoundingClientRect();
 if(rect.top<innerHeight*.42)index=i;
 el.classList.toggle("jr-visible",rect.top<innerHeight*.95&&rect.bottom>0)
 }
 setActive(index);
 const top=refs.current[0].getBoundingClientRect().top-80;
 const end=finish.current.getBoundingClientRect().top-80;
 bar.current.style.setProperty("--read",Math.min(1,Math.max(0,-top/Math.max(1,end-top))));
 }
 function update(){if(!frame)frame=requestAnimationFrame(paint)}
 node.classList.add("jr-ready");paint();window.addEventListener("scroll",update,{passive:true});window.addEventListener("resize",update);
 return ()=>{cancelAnimationFrame(frame);window.removeEventListener("scroll",update);window.removeEventListener("resize",update)}
 },[]);
 return <article ref={root} className="jr jr-guide">
 <button className="jr-back" onClick={()=>go(fromBuild?"build":"hub")}>← {fromBuild?"К конфигуратору":"Журнал ByteBridge"}</button>
 <AssemblyIntro start={()=>jump(pending<0?chapters.length:pending)} label={pending<0?"ПК в сборе":done.length?"Продолжить с шага "+(pending+1):"Начать сборку"}/>
 <div className="jr-bar" ref={bar}>
 <button onClick={()=>go(fromBuild?"build":"hub")}>← {fromBuild?"К сборке":"Журнал"}</button>
 <select aria-label="Перейти к разделу" value={active} onChange={e=>jump(Number(e.target.value))}>
 {chapters.map((s,i)=><option key={i} value={i}>{done.includes(i)?"✓ ":""}{pad(i+1)}　{s.topic}</option>)}
 <option value={chapters.length}>ПК в сборе и помощь</option></select>
 <span aria-live="polite">Готово {done.length} / {chapters.length}</span></div>
 <p className="jr-hint">{stored?"Отмечайте готовые шаги. Прогресс хранится в этом браузере.":"Хранилище недоступно. Отметки сохранятся только до закрытия страницы."} Нажимайте на подписи под схемой, чтобы посмотреть нужное действие. Схемы условные. Сверяйте разъёмы и крепления с инструкцией к вашей модели.</p>
 {chapters.map(({topic,title,photos,lead,actions,check},i)=><section key={topic} className="jr-step" ref={el=>refs.current[i]=el} tabIndex={-1} aria-labelledby={"jr"+i}>
 <Motion index={i}><Photos items={photos}/></Motion>
 <div className="jr-text"><span className="jr-label">{pad(i+1)} / {chapters.length}　{topic}</span><h2 id={"jr"+i}>{title}</h2><p>{lead}</p>
 <ol>{actions.map(line=><li key={line}>{line}</li>)}</ol>
 <label className="jr-check"><input type="checkbox" checked={done.includes(i)} onChange={()=>toggle(i)}/>{check}</label>
 <button className="jr-next" onClick={()=>jump(i+1)}>{i===chapters.length-1?"ПК в сборе":chapters[i+1].topic} ↓</button></div>
 </section>)}
 <section tabIndex={-1} className="jr-finish" ref={finish}>
 <Complete jump={jump}/><div className="jr-summary">
 <span className="jr-label">Проверка сборки　/　{done.length} из {chapters.length}</span>
 <h2>{pending<0?"Все шаги отмечены":"Что осталось проверить"}</h2>
 {pending>=0&&<button className="jr-back" onClick={()=>jump(pending)}>К шагу {pending+1} · {chapters[pending].topic} ↑</button>}
 <h3>Если что-то пошло не так</h3>
 {problems.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}
 <details><summary>Источники фотографий</summary><p>Фотографии с Wikimedia Commons показывают примеры разных сборок. Ссылки под снимками ведут к оригиналам и условиям использования. Файлы преобразованы в WebP, для части снимков уменьшен размер. Лицензия каждого снимка сохранена.</p>
 {Object.keys(credits).map(id=><Credit id={id} key={id}/>)}</details>
 <div className="jr-end"><button className="jr-primary" onClick={()=>go("build")}>К конфигуратору ↗</button><button className="jr-back" onClick={()=>go("hub")}>Все материалы</button></div>
 </div></section></article>
}
