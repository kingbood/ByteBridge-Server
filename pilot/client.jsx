import {handoff} from "./app/handoff.js"
import React,{useState,useEffect} from "react"
import {createRoot} from "react-dom/client"
import Shop from "./app/shop.jsx"
import {PublicBeta} from "./app/subscriptions.jsx"
import {TesterCard} from "./app/tester.jsx"
import {TesterLanding} from "./app/tester-landing.jsx"
import {TesterGuide} from "./app/tester-guide.jsx"
import {isPublicTester} from "./app/tester-download.js"
import Logo from "./app/logo.jsx"
import {Moon,Sun} from "lucide-react"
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
// The bundled market uses hash routes. Normalize direct product links before login.
const productPath=location.pathname.match(/^\/product\/([a-zA-Z0-9-]+)\/?$/)
if(productPath)history.replaceState(null,"","/"+location.search+"#product/"+productPath[1])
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
      if(r.done&&r.sellerListing===true&&/^[a-f0-9-]{36}$/.test(id)){
        // Preserve the initiating browser session. A prefilled seller listing
        // opens its passport. Only a new tester stub needs the editor.
        const dest=r.sellerDraft?"tester-draft/":"product/"
        history.replaceState(null,"","/#"+dest+id)
        try{window.focus()}catch{}
        location.reload()
      }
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
    handoff(action,"bytebridge://test/"+data.ticket,"/ByteBridge-Setup.exe?v=1.6.55","ByteBridge-"+data.ticket+".exe",onDownload)
  }
}
function Recovery({value}){
  return <section className="bb-rescue">
    <h1>Сохраните резервный код</h1>
    <p>Если забудете пароль, введите этот код при восстановлении. Он действует один раз. Никому его не отправляйте. Для администратора также нужен код из приложения.</p>
    <code dir="ltr">{value}</code>
    <p>Запишите код в менеджер паролей. После закрытия этой страницы он больше не появится.</p>
    <button className="primary" onClick={()=>location.reload()}>Код сохранён, продолжить</button>
  </section>
}
function Policy({notice={}}){
 return <details className="bb-terms"><summary>Условия беты и обработка данных</summary>
   {notice.operator&&<p>Оператор — {notice.operator}</p>}
   {notice.contact&&<p>Обращения и отзыв согласия — {notice.contact}</p>}
   {notice.retention&&<p>Хранение данных — {notice.retention}</p>}
   <p>Версия beta-1. Это закрытая проверка сервиса. Используйте псевдоним и вымышленные контакты. Не отправляйте товары и деньги, не публикуйте документы, серийные номера и чужие данные. Сообщайте о проблемах организатору, который пригласил вас.</p>
   <p>Чтобы дать доступ к сервису, проверить устройство и разобрать спор, организатор хранит логин, защищённый хеш пароля, настройки, объявления, фото, переписку, заказы, сведения о проверках и технические журналы. Браузер сохраняет сеанс и локальные настройки. Для диагностики с вашего разрешения передаются модель, аппаратный отпечаток и результаты тестера. Сбор статистики и журнал сбоев можно отдельно включить в профиле.</p>
   <p>Объявления и профиль видны участникам. Считайте паспорт по ссылке доступным любому получателю ссылки. Полные отчёты и обращения доступны администрации. Тест не гарантирует исправность устройства.</p>
   <p>Удалить профиль и отозвать согласие можно в разделе «Доступ» после закрытия заказов или через организатора. Профиль, объявления и связанные тестовые заказы будут удалены из рабочей базы. Копии могут остаться до плановой очистки резервных архивов. {(!notice.contact||!notice.operator||!notice.retention)&&'До регистрации уточните у организатора сроки хранения и контакты для обращений.'}</p>
 </details>
}
function OTP({required=false}){
  return <label>Код из приложения{required?'':' · только для администратора'}<input name="otp" autoComplete="one-time-code" inputMode="numeric" placeholder="6 цифр" pattern="[0-9]{6}" required={required}/></label>
}
function Login(){
  useEffect(()=>{
    const visit=()=>{if(isPublicTester(location.hash)||["#beta","#plans"].includes(location.hash))location.reload()}
    window.addEventListener("hashchange",visit)
    return ()=>window.removeEventListener("hashchange",visit)
  },[])
  const [policy,setPolicy]=useState({invite:true,registration:true})
  useEffect(()=>{request('/registration').then(setPolicy).catch(()=>{})},[])
  const [action,mode]=useState('login'),[busy,lock]=useState(false),[error,message]=useState(""),[code,save]=useState('')
  const [invitation]=useState(()=>/^#register\/([A-Za-z0-9_-]{24})$/.exec(location.hash)?.[1]||'')
  useEffect(()=>{
    // Keep an invitation out of HTTP requests, history and the signed-in URL.
    if(invitation)history.replaceState(null,"",location.pathname)
    if(policy.registration&&(invitation||location.hash==="#register"))mode("register")
  },[policy,invitation])
  const signup=action==='register',reset=action==='reset',device=/^#bb-device(?:\/[A-Z0-9]{8})?$/.test(location.hash)
  return <main className="bb-login">
    <article>
      <div className="bb-wordmark"><img width="42" src="/favicon.svg" alt=""/>ByteBridge</div>
      <div className="bb-mark">{policy.invite?"ЗАКРЫТАЯ БЕТА":"ЕДИНЫЙ АККАУНТ"}</div>
      {code?<Recovery value={code}/>:<>
      <h1>{signup?"Создать профиль":reset?"Восстановить доступ":"Вход в ByteBridge"}</h1>
      {device&&!reset&&<p>После входа сверьте код с экраном ByteBridge Tester и подтвердите подключение своего устройства.</p>}
      <p>{reset?"Введите код, который сохранили при регистрации. Если код потерян, свяжитесь с организатором приглашения.":"Проверяйте комплектующие и сравнивайте паспорта после получения. Заказы тестовые, оплаты нет."}</p>
      <form className="stack" key={action} onSubmit={async e=>{
        e.preventDefault()
        const data=Object.fromEntries(new FormData(e.currentTarget))
        lock(true)
        try{
          const reply=await request("/auth/"+action,data)
          if(reply.recovery)save(reply.recovery)
          else location.reload()
        }catch(e){message(e.message);lock(false)}
      }}>
        <label>Логин<input name="login" autoComplete="username" required pattern="[a-zA-Z0-9_]{3,30}" placeholder="Латиница, цифры и _"/></label>
        {reset&&<label>Резервный код<input name="recovery" type="password" autoComplete="off" required minLength={32} maxLength={32}/></label>}
        <label>{reset?"Новый пароль":"Пароль"}<input name="password" type="password" autoComplete={signup||reset?"new-password":"current-password"} required minLength={12} maxLength={160} placeholder="От 12 символов"/></label>
        {signup&&<label>Одноразовое приглашение{policy.invite?"":" (по желанию)"}<input name="invite" type="password" defaultValue={invitation} autoComplete="off" required={policy.invite}/></label>}
        <details className="bb-terms" open={error.includes("шестизначный")||undefined}><summary>Вход администратора</summary><OTP/></details>
        {signup&&<>
          <Policy notice={policy.notice}/>
          <label className="bb-tick"><input name="terms" type="checkbox" value="beta-1" required/>Принимаю условия закрытой беты</label>
          <label className="bb-tick"><input name="privacy" type="checkbox" value="beta-1" required/>Согласен на обработку данных для участия в бете</label>
        </>}
        {error&&<p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{signup?"Зарегистрироваться":reset?"Изменить пароль":"Войти"}</button>
      </form>
      <button className="link" disabled={busy||(!signup&&!reset&&!policy.registration)} onClick={()=>{mode(signup||reset?'login':'register');message("")}}>{signup||reset?"У меня есть профиль":!policy.registration?"Регистрация закрыта":policy.invite?"Регистрация по приглашению":"Зарегистрироваться"}</button>
      {!signup&&!reset&&<button className="link" disabled={busy} onClick={()=>{mode('reset');message('')}}>Забыли пароль?</button>}
      {!signup&&!reset&&<a className="tt-open" href="#tester">ByteBridge Tester · Скачать без входа →</a>}
      {!signup&&!reset&&<a className="tt-open" href="#beta">Программа первых участников →</a>}
      </>}
    </article>
    <aside><img src="/gpu-hero.webp" alt=""/><p>01 &nbsp; / &nbsp; Сверка устройства с паспортом</p></aside>
  </main>
}
function Access({admin,notice,close}){
  const [code,save]=useState(''),[remove,erase]=useState(false),[error,message]=useState(''),[busy,lock]=useState(false)
  return <main className="bb-pass bb-login"><article>
    {code?<Recovery value={code}/>:<>
    <button className="link" onClick={close} disabled={busy}>← На сайт</button>
    <h1>{remove?'Удалить аккаунт':'Доступ к аккаунту'}</h1>
    <p>{remove?'После удаления восстановить профиль, фотографии и тестовые заказы нельзя. Завершите все заказы и споры.':'Если вы потеряли резервный код, выпустите новый. Старый код и остальные сеансы станут недействительными.'}</p>
    <Policy notice={notice}/>
    <form key={String(remove)} onSubmit={async e=>{
      e.preventDefault()
      const data=Object.fromEntries(new FormData(e.currentTarget))
      lock(true)
      try{
        const reply=await request(remove?'/auth/delete':'/auth/recovery',{...data,confirm:data.confirm==='on'})
        if(reply.deleted){
          try{
            sessionStorage.clear()
            for(const lot of reply.lots)localStorage.removeItem('bb.nb.recovery.'+lot)
            for(const prefix of ['bytebridge.city.', 'bytebridge.cart.', 'bytebridge.builder.listings.v1.', 'bytebridge.account.'])
              localStorage.removeItem(prefix+reply.id)
          }catch{}
          location.replace('/')
          location.reload()
        }
        else save(reply.recovery)
      }catch(e){message(e.message);lock(false)}
    }}>
      <label>Текущий пароль<input name="password" type="password" autoComplete="current-password" required minLength={12} maxLength={160}/></label>
      {admin&&<OTP required/>}
      {remove&&<label className="bb-tick"><input type="checkbox" name="confirm" required/>Подтверждаю удаление аккаунта и данных</label>}
      {error&&<p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{remove?'Удалить навсегда':'Получить новый резервный код'}</button>
    </form>
    {!admin&&<button className="link" disabled={busy} onClick={()=>{erase(!remove);message('')}}>{remove?'Отмена':'Удалить аккаунт'}</button>}
    </>}
  </article></main>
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
function Market({admin,notice}){
  const [account,show]=useState(false)
  useEffect(()=>{
    for(const k of Object.keys(sessionStorage))if(k.startsWith("bb.poll."))track(k.slice(8),sessionStorage.getItem(k))
    const refresh=()=>window.dispatchEvent(new Event("bb-refresh"))
    window.addEventListener("focus",refresh)
    return ()=>window.removeEventListener("focus",refresh)
  },[])
  if(account)return <Access admin={admin} notice={notice} close={()=>show(false)}/>
  return <><div className="bb-status">ByteBridge · Без платежей <a href="/#membership">Подписка и услуги</a> <button onClick={()=>show(true)}>Доступ</button> <button onClick={async()=>{await request("/auth/logout",{});sessionStorage.clear();location.replace("/");location.reload()}}>Выйти</button></div><Shop/></>
}
// Public documentation and the generic installer only. Do not mount Shop,
// request account data or resume any pending jobs on these two guest routes.
function PublicTester(){
  const [route,show]=useState(location.hash)
  const [dark,theme]=useState(()=>{try{return localStorage.getItem("bytebridge.guide.theme")!=="light"}catch{return true}})
  useEffect(()=>{
    document.documentElement.classList.toggle("dark",dark)
    try{localStorage.setItem("bytebridge.guide.theme",dark?"dark":"light")}catch{}
  },[dark])
  useEffect(()=>{
    const visit=()=>{
      if(!isPublicTester(location.hash))return location.reload()
      show(location.hash)
      window.scrollTo(0,0)
    }
    window.addEventListener("hashchange",visit)
    return ()=>window.removeEventListener("hashchange",visit)
  },[])
  const guide=route==="#tester-guide"
  useEffect(()=>{document.title=guide?"Как проверить свой ПК — ByteBridge Tester":"ByteBridge Tester — бесплатная диагностика ПК для Windows"},[guide])
  const go=key=>{location.hash=key}
  return <div className="site tt-guest" data-screen={route.slice(1)}>
    <div className="wrap tt-guest-top">
      <a className="word" href="#tester"><Logo/><b><span className="brand-byte">Byte</span><span className="brand-bridge">Bridge</span></b></a>
      <button className="tt-toggle" aria-label={dark?"Светлая тема":"Тёмная тема"} onClick={()=>theme(!dark)}>
        {dark?<Sun size={20}/>:<Moon size={20}/>}
      </button>
      <a href="/">Войти</a>
    </div>
    <main className="wrap">{guide?<TesterGuide go={go} fromTester/>:<TesterLanding go={go} guest/>}</main>
  </div>
}
const certificate=location.hash.match(/^#certificate\/([a-f0-9-]{36})$/)?.[1]
if(certificate)app.render(<Certificate id={certificate}/>)
else if(isPublicTester(location.hash))app.render(<PublicTester/>)
else request("/auth/me").then(me=>app.render(<Market admin={me.admin} notice={me.notice}/>)).catch(()=>app.render(["#beta","#plans"].includes(location.hash)?<PublicBeta plans={location.hash==="#plans"}/>:<Login/>))
