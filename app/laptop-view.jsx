import {handoff} from "./handoff.js";
import {LaunchPanel} from "./tester";
import {parseReference,rememberLaunch,resumeTransports,checkIdentity,readPacket} from "./notebook-identity.js";
import React,{useEffect,useRef,useState} from "react";
const slot=id=>"bb.nb."+id;
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,"0")).join("");
const utf=s=>new TextEncoder().encode(s);
const pilot=()=>globalThis.bbPages?.pilot===true;
const tabReturnAllowed=()=>location.origin==="https://kingbood.github.io"||
 (pilot()&&window.top===window&&window.isSecureContext);
export function launchNotebook(id,save=true,issued){
 if(save&&pilot()&&!issued)return;
 const secret=issued||hex(crypto.getRandomValues(new Uint8Array(32)));
 sessionStorage.setItem(slot(id),secret);
 if(save)void rememberLaunch(id,secret).catch(()=>{});
 handoff("open","bytebridge://laptop/"+id.replaceAll("-","")+"/"+secret+(save?"":"/check"));
}
async function receive(id,secret,signal){
 const key=Uint8Array.from(secret.match(/../g),n=>parseInt(n,16));
 const hmac=await crypto.subtle.importKey("raw",key,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const proof=hex(await crypto.subtle.sign("HMAC",hmac,utf("bb-tab-v1/"+id)));
 const port=40000+parseInt(id.slice(0,4),16)%8000;
 const res=await fetch("http://127.0.0.1:"+port+"/bytebridge/result",{headers:{"X-ByteBridge-Job":proof},signal,referrerPolicy:"no-referrer",cache:"no-store",redirect:"error",credentials:"omit"});
 if(!res.ok)return;
 const data=await res.text();
 if(!data.startsWith("#laptop/")||data.length>190000)return;
 const bytes=Uint8Array.from(atob(data.slice(8)),c=>c.charCodeAt(0));
 const aes=await crypto.subtle.importKey("raw",key,"AES-GCM",false,["decrypt"]);
 const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData:utf("bb-laptop-1/"+id)},aes,bytes.slice(12));
 return JSON.parse(new TextDecoder().decode(clear));
}
export function NotebookCard({p,update,busy,toast,editable}){
 const ref=useRef(update);ref.current=update;
 const [waiting,wait]=useState(false);
 const [attempt,retry]=useState(0);
 const [message,status]=useState("");
 const lastReport=useRef({id:p.id,finished:p.laptopReport?.finished});
 const pin=p.notebookPin||p.laptopReport?.info;
 async function start(){
  const session=editable&&pilot()?(await update("beginLaptop",p.id))?.session:null;
  if(editable&&pilot()&&!session)return;
  status("Ждём ответ из тестера. Оставьте эту вкладку открытой.");
  launchNotebook(p.id,editable,session?.secret);retry(n=>n+1)
 }
 useEffect(()=>{
  if((!editable&&!pin?.fingerprint)||!tabReturnAllowed())return;
  const previous=lastReport.current;
  lastReport.current={id:p.id,finished:p.laptopReport?.finished};
  if(previous.id===p.id&&p.laptopReport?.finished&&previous.finished!==p.laptopReport.finished){
   sessionStorage.removeItem(slot(p.id));wait(false);status("");return;
  }
  const ticket=p.id.replaceAll("-","");
  const recovery=editable&&new URLSearchParams(location.search).get("bbResume")==="1"&&location.hash==="#product/"+p.id&&attempt===0;
  const secret=recovery?null:sessionStorage.getItem(slot(p.id));
  if(!secret&&!recovery)return;
  if(recovery)status("Получаем паспорт из тестера. Разрешите доступ к локальной сети. Если отчёт не появится, прикрепите JSON в исходном профиле браузера.");
  wait(true);
  const controller=new AbortController();
  let active=false;
  const poll=async()=>{
   if(active)return;
   active=true;
   try{
    let report;
    const tokens=recovery?await resumeTransports(p.id):[secret];
    for(const token of tokens){
     if(controller.signal.aborted)return;
     try{report=await receive(ticket,token,controller.signal)}catch{}
     if(report)break;
    }
    if(report&&!controller.signal.aborted){
     clearTimeout(limit);clearInterval(timer);wait(false);sessionStorage.removeItem(slot(p.id));
     try{
      const data=await readPacket(report,p.id,secret);
      if(recovery)history.replaceState(history.state,"",location.pathname+location.hash);
      if(recovery&&!["bb-laptop-1","bb-laptop-basic-1"].includes(data.schema))throw Error("Нужен паспорт ноутбука.");
      if(data.schema==="bb-nb-match-1"){
       if(!Number.isSafeInteger(data.finished)||Math.abs(Date.now()-data.finished)>300000)throw Error("Запустите сверку повторно.");
       checkIdentity(p.name,data.info,pin?.fingerprint?pin:null);
       if(editable&&!pin?.fingerprint){
        await rememberLaunch(p.id,secret);
        if(!await ref.current("pinLaptop",p.id,{report}))return status("Не удалось привязать экземпляр.");
        status("Модель совпала. Экземпляр закреплён за черновиком. Для полного теста снова откройте тестер с сайта.");
       }else status("Производитель, модель и отпечаток совпали с паспортом.");
      }else if(editable){
       if(!recovery)await rememberLaunch(p.id,secret);
       status("");
       const saved=await ref.current("attachLaptop",p.id,{report});
       if(saved?.lots?.find(item=>item.id===p.id)?.modelReview){
        toast("Паспорт получен. Подтвердите модель ноутбука.");
       }else if(saved&&recovery&&data.schema==="bb-laptop-basic-1"){
        toast("Базовый паспорт готов. Проверьте данные перед публикацией.");
        requestAnimationFrame(()=>document.querySelector(".rightcol .passport")?.scrollIntoView({block:"nearest"}));
       }
      }else status("Обновите ByteBridge Tester до версии 1.0 или новее и повторите сверку с сайта.");
     }catch(e){status("Сверка не пройдена. "+e.message)}
    }
   }catch{}finally{active=false}
  };
  const timer=setInterval(poll,5000);
  const limit=setTimeout(()=>{clearInterval(timer);wait(false);sessionStorage.removeItem(slot(p.id));status("Время ожидания истекло. Откройте тестер ещё раз.")},recovery?180000:editable?6*3600000:240000);
  if(recovery)void poll();
  return ()=>{clearTimeout(limit);clearInterval(timer);controller.abort()};
 },[p.id,editable,attempt,p.laptopReport?.finished]);
 useEffect(()=>{
  if(!editable||!p.modelReview)return;
  const frame=requestAnimationFrame(()=>document.querySelector(".bb-model-review")?.scrollIntoView({block:"center"}));
  return ()=>cancelAnimationFrame(frame);
 },[p.id,editable,p.modelReview?.token]);
 const r=p.laptopReport;
 if(!editable&&p.notebookBound)return <small>Сверка экземпляра доступна из заказа после получения. Сервер проверил итоговый отчёт, без непрерывного контроля этапов.</small>;
 if(!editable)return pin?.fingerprint?<div className="stack">
  <button className="secondary" onClick={start}>Сверить с паспортом без нагрузки</button>
  <small>Тестер автоматически сверит данные ноутбука с паспортом без нагрузки. Результат появится здесь.</small>
  <strong role="status">{message}</strong>
 </div>:null;
 const controls=<>
  <div className="bb-import">
   <button className="secondary" disabled={busy} onClick={e=>e.currentTarget.nextElementSibling.click()}>Прикрепить JSON</button>
   <input type="file" aria-label="Отчёт ноутбука" hidden accept=".json,application/json" disabled={busy} onChange={async e=>{
    const file=e.target.files[0];e.target.value="";if(!file)return;
    try{
     if(file.size>150000)throw Error();
     if(await update("attachLaptop",p.id,{report:JSON.parse(await file.text())})){
      sessionStorage.removeItem(slot(p.id));wait(false);retry(n=>n+1);status("")
     }
    }catch{toast("Не удалось прочитать отчёт ноутбука.")}
   }}/>
   <small>{pilot()?"Выберите JSON последнего запуска из этого объявления за последние 7 дней. Новый запуск отменяет предыдущий ключ.":"Выберите отчёт из этого черновика за последние 7 дней. Используйте тот же браузер и профиль."}</small>
  </div>
  <LaunchPanel notebook busy={busy} waiting={waiting} start={start} download={()=>{
   const link=document.createElement("a");link.href="./ByteBridge-Setup.exe?v=1.6.55";link.download="ByteBridge-Setup.exe";link.click()
  }}/>
  {pin?.fingerprint&&<small>Экземпляр закреплён. Новый отчёт должен совпасть с ним.</small>}
 </>;
 return <>
  {r?<details><summary>{r.complete?"Повторить проверку":"Пройти полную проверку"}</summary>
   {!r.complete&&<p>Запустите полный тест на этом же ноутбуке. После успешной проверки паспорт обновится здесь. Если тест прервётся, базовый паспорт сохранится.</p>}{controls}</details>:controls}
  {message&&(!waiting||message.startsWith("Получаем"))&&<strong role="status">{message}</strong>}
 </>
}


export function PortableNotebook({code}){
 const p=parseReference(code);
 if(!p)return <p role="alert">Ссылка для сверки повреждена. Скопируйте её заново из объявления.</p>;
 return <section className="panel stack" style={{maxWidth:580,margin:"30px auto",overflowWrap:"anywhere"}}>
 <span className="eyebrow">Сверка экземпляра · без нагрузки</span>
 <h1>{p.name}</h1>
 <p>Код модели · {p.notebookPin.model||p.notebookPin.family}</p>
 <b>Отпечаток · {p.notebookPin.fingerprint.slice(0,12).toUpperCase()}</b>
 <p>Сравните этот код с сохранённым паспортом. Используйте ссылку, которую вы сохранили до получения ноутбука. Данные в ссылке не подписаны сервером.</p>
 <NotebookCard p={p} editable={false}/>
 <a className="link" download href="./ByteBridge-Setup.exe?v=1.6.55">Скачать тестер для Windows x64</a>
 </section>
}

export function NotebookOrder({order,update,busy}){
 const {id,lot,state,notebookName,notebookCheck:result}=order;
 const key="bb.nb.order."+id;
 const [secret,setSecret]=useState(()=>sessionStorage.getItem(key));
 const [message,status]=useState("");
 const ref=useRef(update);ref.current=update;
 const ready=state==="received"&&!!notebookName;
 async function start(){
  const data=await update("beginNotebookOrder",id);
  if(!data?.session?.secret)return;
  const token=data.session.secret;
  sessionStorage.setItem(key,token);
  setSecret(token);
  status("");
  location.href="bytebridge://laptop/"+lot.replaceAll("-","")+"/"+token+"/check";
 }
 useEffect(()=>{
  if(!ready||!secret||!tabReturnAllowed())return;
  const controller=new AbortController();
  const ticket=lot.replaceAll("-","");
  let timer;
  function stop(){
   controller.abort();clearTimeout(timer);clearTimeout(limit);
  }
  function finish(msg){
   stop();
   if(sessionStorage.getItem(key)===secret){
    sessionStorage.removeItem(key);setSecret(null);status(msg);
   }
  }
  const limit=setTimeout(()=>finish("Ответ не получен. Запустите сверку ещё раз."),21600000);
  async function poll(){
   let report;
   try{report=await receive(ticket,secret,controller.signal)}catch{}
   if(controller.signal.aborted)return;
   if(!report){timer=setTimeout(poll,3000);return}
   const data=await ref.current("finishNotebookOrder",id,{secret,report});
   finish(data?"":"Ответ не подтверждён. Повторите сверку.");
  }
  timer=setTimeout(poll,1800);
  return stop;
 },[ready,secret,key,id,lot]);
 if(state==="ordered")return null;
 if(!notebookName)return <p>В этом заказе нет отпечатка ноутбука. Подтвердить совпадение по названию модели нельзя.</p>;
 const matched=result?.comparison==="MATCH";
 return <section className="stack">
  <h2>Сверка при получении</h2>
  <b>{notebookName}</b>
  {order.notebookCheckUnverified&&<small role="status">{ready?"Сервер не подтвердил подпись прошлой сверки. Повторите сверку без нагрузки. Полная диагностика заново не нужна.":"У прошлой сверки нет подтверждённой подписи. Статус заказа сохранён."}</small>}
  {result&&<><small>{result.signed?"Сервер подписал результат сверки для этого заказа.":"Локальная сверка без подписи сервера."}</small>
   <strong role="status">{matched?"Производитель, модель и аппаратный отпечаток совпали. Замена диска, памяти или другой детали может остаться незамеченной.":"Совпадение не подтверждено. Проверьте модель и повторите сверку. Если расхождение останется, свяжитесь с продавцом."}</strong></>}
  {ready&&<>
   <p>Откройте тестер на полученном ноутбуке. Он сравнит производителя, модель и аппаратный отпечаток с паспортом продавца. Это проверка на подмену без нагрузки. Оставьте вкладку открытой и разрешите доступ к локальной сети.</p>
   <small>Сверка не проверяет исправность. Для этого запустите полную диагностику в тестере. Если ссылка не открывается, <a className="link" href="./ByteBridge-Setup.exe?v=1.6.55" download>обновите ByteBridge Tester</a> и повторите сверку.</small>
   <button className="secondary" disabled={busy} onClick={start}>{secret?"Открыть тестер повторно":result?"Повторить сверку":"Сверить с паспортом без нагрузки"}</button>
   <span role="status">{secret?"Ждём ответ из тестера…":message}</span>
   {matched&&!secret&&<small>Если всё в порядке, подтвердите соответствие, чтобы завершить заказ. Если обнаружили проблему, откройте спор.</small>}
   {matched&&!secret&&<button className="primary" disabled={busy} onClick={()=>update("check",id,{confirm:true,reportId:result.id})}>Подтвердить соответствие</button>}
  </>}
 </section>
}
