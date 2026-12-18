import React,{useEffect,useRef,useState} from "react";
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
 const r=p.laptopReport;
 return <section className="panel stack">
 {editable&&<details open={!r}><summary style={{cursor:"pointer"}}>{r?"Повторить проверку":"Проверка ноутбука"}</summary><div className="stack">
 <p>Разрешите браузеру локальное подключение и оставьте вкладку открытой. Тестер проверит плату, накопители, процессор, память и графику по очереди. Экран, клавиши и разъёмы нужно проверить вручную.</p>
 <button className="primary" disabled={busy} onClick={()=>{launchNotebook(p.id);retry(n=>n+1)}}>Открыть тестер</button>
 <a className="secondary" href="./ByteBridge-Setup.exe?v=1.5.2" download>Скачать тестер 1.5.2 · Windows x64</a>
 <label>Или загрузите JSON за последние 7 дней<input type="file" accept=".json" disabled={busy} onChange={async e=>{
  const file=e.target.files[0];e.target.value="";if(!file)return;
  try{if(file.size>100000)throw Error();await update("attachLaptop",p.id,{report:JSON.parse(await file.text())})}
  catch{toast("Не удалось прочитать отчёт ноутбука.")}
 }}/></label></div></details>}
 </section>
}
