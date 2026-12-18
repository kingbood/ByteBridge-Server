import React,{useEffect,useRef,useState} from "react";
import {devices,laptopAdvice,inspection} from "./laptop.js";
import {measurementRows} from "./tester-metrics.js";

const slot=id=>"bb.nb."+id;
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,"0")).join("");
const utf=s=>new TextEncoder().encode(s);
export function launchNotebook(id){
 const secret=hex(crypto.getRandomValues(new Uint8Array(32)));
 sessionStorage.setItem(slot(id),secret);
 location.href="bytebridge://laptop/"+id.replaceAll("-","")+"/"+secret;
}
async function receive(id,secret,signal){
 const key=Uint8Array.from(secret.match(/../g),n=>parseInt(n,16));
 const hmac=await crypto.subtle.importKey("raw",key,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const proof=hex(await crypto.subtle.sign("HMAC",hmac,utf("bb-tab-v1/"+id)));
 const port=40000+parseInt(id.slice(0,4),16)%8000;
 const res=await fetch("http://127.0.0.1:"+port+"/bytebridge/result",{headers:{"X-ByteBridge-Job":proof},signal,referrerPolicy:"no-referrer",cache:"no-store",redirect:"error",credentials:"omit"});
 if(!res.ok)return;
 const data=await res.text();
 if(!data.startsWith("#laptop/")||data.length>90000)return;
 const bytes=Uint8Array.from(atob(data.slice(8)),c=>c.charCodeAt(0));
 const aes=await crypto.subtle.importKey("raw",key,"AES-GCM",false,["decrypt"]);
 const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData:utf("bb-laptop-1/"+id)},aes,bytes.slice(12));
 return JSON.parse(new TextDecoder().decode(clear));
}
export function NotebookCard({p,update,busy,toast,editable}){
 const ref=useRef(update);ref.current=update;
 const [attempt,retry]=useState(0);
 useEffect(()=>{
  if(!editable||location.origin!=="https://kingbood.github.io")return;
  const secret=sessionStorage.getItem(slot(p.id));
  if(!secret)return;
  const controller=new AbortController();
  let active=false;
  const timer=setInterval(async()=>{
   if(active)return;
   active=true;
   try{
    const report=await receive(p.id.replaceAll("-",""),secret,controller.signal);
    if(report&&!controller.signal.aborted){
     clearInterval(timer);sessionStorage.removeItem(slot(p.id));
     await ref.current("attachLaptop",p.id,{report});
    }
   }catch{}finally{active=false}
  },5000);
  const limit=setTimeout(()=>clearInterval(timer),6*3600000);
  return ()=>{clearTimeout(limit);clearInterval(timer);controller.abort()};
 },[p.id,editable,attempt]);
 if(p.seller==="demo"&&p.demo&&p.exampleNotebook){
  const n=p.exampleNotebook;
  return <section className="panel stack">
   <h2>Паспорт ноутбука</h2>
   <strong>Демонстрационные данные</strong>
   <small>Пример заполнения паспорта. Этот ноутбук не проходил диагностику.</small>
   <dl style={{display:"grid",gap:"8px 14px",gridTemplateColumns:"auto 1fr"}}>
    {[["Экран",n.screen],["Процессор",n.cpu+" · "+n.cpuC+" °C"],["Графика",n.gpu+" · "+n.gpuC+" °C"],["ОЗУ",n.ram+" ГБ"],["SSD",n.ssd===1024?"1 ТБ":n.ssd+" ГБ"],["Ёмкость батареи",n.battery+"% от исходной"]].map(([label,value])=><React.Fragment key={label}><dt>{label}</dt><dd style={{margin:0}}>{value}</dd></React.Fragment>)}
   </dl>
   <a className="secondary" href={"./laptops.html#"+n.modelId} target="_blank" rel="noopener noreferrer">Посмотреть в 3D ↗</a>
   <h3>На что обратить внимание</h3>
   <p>{n.tip}</p>
  </section>
 }
 const r=p.laptopReport;
 const a=r&&laptopAdvice(r);
 return <section className="panel stack">
 {editable&&<details open={!r}><summary style={{cursor:"pointer"}}>{r?"Повторить проверку":"Проверка ноутбука"}</summary><div className="stack">
 <p>Разрешите браузеру локальное подключение и оставьте вкладку открытой. Тестер проверит плату, накопители, процессор, память и графику по очереди. Экран, клавиши и разъёмы нужно проверить вручную.</p>
 <button className="primary" disabled={busy} onClick={()=>{launchNotebook(p.id);retry(n=>n+1)}}>Открыть тестер</button>
 <a className="secondary" href="./ByteBridge-Setup.exe?v=1.5.1" download>Скачать тестер 1.5.1 · Windows x64</a>
 <label>Или загрузите JSON за последние 7 дней<input type="file" accept=".json" disabled={busy} onChange={async e=>{
  const file=e.target.files[0];e.target.value="";if(!file)return;
  try{if(file.size>100000)throw Error();await update("attachLaptop",p.id,{report:JSON.parse(await file.text())})}
  catch{toast("Не удалось прочитать отчёт ноутбука.")}
 }}/></label></div></details>}
 {r&&<>
 <h2>Паспорт ноутбука</h2>
 <b>{r.info.maker} {r.info.family||r.info.model}</b>
 <small>{r.stages[0].level===2?"Standard":"Basic"} · {new Date(r.finished).toLocaleString("ru-RU")} · локальный отчёт без цифровой подписи</small>
 {r.stages.map((s,i)=><details key={s.kind}>
 <summary style={{cursor:"pointer"}}>{devices[s.kind]} · {a.results[i].grade||"без оценки"}</summary>
 <b>{s.model}</b>
 {measurementRows(s).map(([k,v],j)=><p key={j}>{k} · {v}</p>)}
 <p>{a.results[i].reason||a.results[i].advice}</p>
 </details>)}
 <p>Остаточная ёмкость батареи · {a.battery.map(n=>n+"%").join(", ")||"нет данных"}</p>
 <details>
 <summary style={{cursor:"pointer"}}>Осмотр продавцом</summary>
 {Object.entries(inspection).map(([k,label])=><p key={k}>{label} · {{ok:"работает",unknown:"не проверено",issue:"есть проблема"}[r.manual[k]]}</p>)}
 </details>
 {a.grade&&<p>Итог по худшей оценке компонентов · {a.grade}</p>}
 <h3>На что обратить внимание</h3><b>{a.verdict}</b>
 {a.issues.length>0&&<p>Продавец отметил проблему — {a.issues.join(", ")}. Проверьте при встрече и уточните стоимость ремонта.</p>}
 {a.unknown.length>0&&<p>Нет данных — {a.unknown.join(", ")}. Попросите показать эти функции в работе.</p>}
 {a.battery.some(n=>n<80)&&<p>Время работы от батареи может быть заметно короче. Уточните стоимость замены и проверьте работу без зарядки.</p>}
 {r.stages.map((s,i)=>s.severity!=="ok"||!a.results[i].grade||a.results[i].score<80||a.results[i].borderline||a.results[i].confidence==="низкая"?<p key={s.kind}>{devices[s.kind]} · {a.results[i].reason||a.results[i].advice||"Уточните причину предупреждения и попросите повторный тест."}</p>:null)}
 <p>Осмотр выполнен со слов продавца. Тест охватывает по одному устройству выбранного типа. Сверьте конфигурацию, проверьте экран на однотонном фоне и петли при открытии крышки.</p>
 </>}
 </section>
}
