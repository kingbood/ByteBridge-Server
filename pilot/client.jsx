import {handoff} from "./app/handoff.js"
import React,{useState,useEffect} from "react"
import {createRoot} from "react-dom/client"
import Shop from "./app/shop.jsx"
import {TesterCard} from "./app/tester.jsx"
const app=createRoot(document.getElementById("bytebridge"))
window.byteBridgeAsset=path=>path
window.byteBridgeFetch=async(path,init)=>{
  const response=await fetch(path,init)
  if(response.status===401&&path==="/api")app.render(<Login/>)
  return response
}
async function request(path,data){
  const res=await fetch(path,data?{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)}:{cache:"no-store"})
  const out=await res.json()
  if(!res.ok)throw Object.assign(Error(out.error||"Не удалось выполнить запрос"),{status:res.status})
  return out
}
const pending=new Map()
function track(id,job){
  pending.set(id,job)
  sessionStorage.setItem("bb.poll."+id,job)
  window.dispatchEvent(new Event("bb-job"))
  const poll=async()=>{
    if(pending.get(id)!==job)return
    let r
    try{r=await request("/jobs/"+job)}catch{return setTimeout(poll,12000)}
    if(pending.get(id)!==job)return
    if(r.done||r.expired){
      pending.delete(id);sessionStorage.removeItem("bb.poll."+id)
      window.dispatchEvent(new Event("bb-job"))
      window.dispatchEvent(new Event("bb-refresh"))
    }else setTimeout(poll,4500)
  }
  setTimeout(poll,3000)
}
window.bbPages={
  pilot:true,
  supported:k=>["gpu","cpu","ram","ssd","hdd","mb"].includes(k),
  waiting:id=>pending.has(id),
  async start(lot,action="auto",onDownload){
    const params={ref:lot.id,purpose:lot.recheck?"recheck":"sale"}
    let data
    try{data=await request("/jobs",params)}
    catch(e){
      if(e.status!==423)throw e
      const {active}=await request("/jobs/active",params)
      if(!active||!window.confirm(e.message+" Сначала остановите тест в приложении. Создать новое задание?"))return
      data=await request("/jobs",{...params,replace:active})
    }
    if(data.kind!==lot.cat)throw Error("Обновите страницу. Изменилась категория.")
    track(lot.id,data.job)
    handoff(action,"bytebridge://test/"+data.ticket,"/ByteBridge-Setup.exe?v=0.11.10","ByteBridge-"+data.ticket+".exe",onDownload)
  }
}
function Login(){
  const [policy,setPolicy]=useState({invite:true,registration:true})
  useEffect(()=>{request('/registration').then(setPolicy).catch(()=>{})},[])
  const [signup,mode]=useState(false),[busy,lock]=useState(false),[error,message]=useState("")
  return <main className="bb-login">
    <article>
      <div className="bb-wordmark"><img width="42" src="/favicon.svg" alt=""/>ByteBridge</div>
      <div className="bb-mark">ЗАКРЫТАЯ БЕТА</div>
      <h1>{signup?"Создать профиль":"Вход в ByteBridge"}</h1>
      <p>Проверяйте комплектующие и сравнивайте паспорта после получения. Заказы тестовые, оплаты нет.</p>
      <form className="stack" onSubmit={async e=>{
        e.preventDefault()
        const data=Object.fromEntries(new FormData(e.currentTarget))
        lock(true)
        try{await request("/auth/"+(signup?"register":"login"),data);location.reload()}
        catch(e){message(e.message);lock(false)}
      }}>
        <label>Логин<input name="login" autoComplete="username" required pattern="[a-zA-Z0-9_]{3,30}" placeholder="Латиница, цифры и _"/></label>
        <label>Пароль<input name="password" type="password" autoComplete={signup?"new-password":"current-password"} required minLength={12} maxLength={160} placeholder="От 12 символов"/></label>
        {signup&&<label>Одноразовое приглашение{policy.invite?"":" (по желанию)"}<input name="invite" type="password" autoComplete="off" required={policy.invite}/></label>}
        {error&&<p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{signup?"Зарегистрироваться":"Войти"}</button>
      </form>
      <button className="link" disabled={!policy.registration} onClick={()=>{mode(!signup);message("")}}>{signup?"У меня есть профиль":!policy.registration?"Регистрация закрыта":policy.invite?"Регистрация по приглашению":"Зарегистрироваться"}</button>
    </article>
    <aside><img src="/gpu-hero.webp" alt=""/><p>01 &nbsp; / &nbsp; Сверка устройства с паспортом</p></aside>
  </main>
}
function Certificate({id}){
  const [data,set]=useState(null)
  useEffect(()=>{
    const raw=b=>Uint8Array.from(atob(b),x=>x.charCodeAt(0))
    request("/passport/"+id).then(async v=>{
      const key=await crypto.subtle.importKey("spki",raw(v.publicKey),{name:"ECDSA",namedCurve:"P-256"},false,["verify"])
      const ok=await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,raw(v.signature),new TextEncoder().encode(v.payload))
      const report=JSON.parse(v.payload)
      if(!ok||report.id!==id||report.order)throw Error()
      set(report)
    }).catch(()=>set(false))
  },[id])
  return <main className="bb-pass">
    <div className="bb-wordmark"><img width="42" src="/favicon.svg" alt=""/>ByteBridge</div>
    {!data?<h2>{data===null?"Проверяем подпись…":"Паспорт недоступен или его подпись не подтверждена"}</h2>:<>
      <div className="bb-mark">ПОДПИСЬ СЕРВЕРА ПРОВЕРЕНА</div>
      <h1>{data.summary.model}</h1>
      <p>№ {data.id}</p>
      <p>{data.device?"Отпечаток экземпляра в объявлении · "+data.device.slice(0,20):"Уникальный идентификатор недоступен"}</p>
      <p>Контрольных пакетов · {data.ticks}. Паспорт фиксирует данные клиента. Подпись не доказывает физическое происхождение измерений.</p>
      <TesterCard p={{cat:data.summary.kind,id:data.lot,hardwareCheck:data.summary}}/>
      <a href={"/passport/"+id}>Подписанный отчёт в JSON</a>
      <a href={"/#product/"+data.lot} onClick={e=>{e.preventDefault();location.hash="product/"+data.lot;location.reload()}}>Перейти к объявлению</a>
    </>}
  </main>
}
function Market(){
  useEffect(()=>{
    for(const k of Object.keys(sessionStorage))if(k.startsWith("bb.poll."))track(k.slice(8),sessionStorage.getItem(k))
    const refresh=()=>window.dispatchEvent(new Event("bb-refresh"))
    window.addEventListener("focus",refresh)
    return ()=>window.removeEventListener("focus",refresh)
  },[])
  return <><div className="bb-status">Закрытая бета · Без платежей <button onClick={async()=>{await request("/auth/logout",{});sessionStorage.clear();location.replace("/");location.reload()}}>Выйти</button></div><Shop/></>
}
const certificate=location.hash.match(/^#certificate\/([a-f0-9-]{36})$/)?.[1]
if(certificate)app.render(<Certificate id={certificate}/>)
else request("/auth/me").then(()=>app.render(<Market/>)).catch(()=>app.render(<Login/>))
