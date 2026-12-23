import React,{createContext,useCallback,useContext,useEffect,useRef,useState} from "react";
import {ArrowRight,ChevronLeft,KeyRound,Monitor,MessageSquare,RefreshCw,X} from "lucide-react";
import {Pro} from "./pro";
import {Sun,Moon} from "lucide-react";
import Logo from "./logo";
import {ServiceProvider,ServiceOverview,RenewalChoice} from "./listing-services.jsx";
import {offerFor} from "./listing-services.js";
import {badgeNumber,deviceCode,enabled,formatDate,formatPrice,reportAttachment,seatCount,serverLink,subscriptionRequest} from "./subscriptions.js";

const Rights=createContext({});
export const useSubscription=()=>useContext(Rights);
const rightsNames={
  scenario:"Конструктор сценариев",queue:"Очередь испытаний",multiTest:"MULTI TEST",multiGpu:"MULTI-GPU",
  compare:"Сравнение результатов",loops:"Циклические испытания",cloudHistory:"Облачная история",pdf:"PDF-отчёты",
  earlyAccess:"Ранний доступ",feedback:"Развитие ByteBridge",
};
const experimentalNames={
  ...rightsNames,planPage:"Тарифы",promoCodes:"Промокоды",freeBumps:"Квота поднятий",freePromotion:"Квота продвижения",
  promotionDiscount:"Скидка на продвижение",limitListings:"Количество объявлений",limitPhotos:"Количество фото",
  founderProgram:"Программа основателей",badges:"Значки основателей",betaPro:"Пробный PRO в бете",
};
const stateNames={TRIAL:"Пробный период",ACTIVE:"Активна",FREE:"Бесплатный доступ",EXPIRED:"Срок истёк",CANCELLED:"Продление отключено",SUSPENDED:"Доступ приостановлен"};
function Period({data}){
  if(data.state==="EXPIRED")return <p>Подписка завершилась {formatDate(data.endsAt)}. Бесплатный доступ сохранён.</p>;
  if(data.state==="SUSPENDED")return <p>Профессиональный доступ приостановлен.</p>;
  return <p>{stateNames[data.state]} · {data.endsAt?"до "+formatDate(data.endsAt):"без ограничения срока"}</p>;
}
function useRecord(action,identity) {
  const [record,set]=useState(null), [tick,repeat]=useState(0);
  const refresh=useCallback(()=>repeat(i=>i+1),[]);
  useEffect(()=>{
    if(!identity)return;
    const signal=new AbortController();
    const timeout=setTimeout(()=>{signal.abort();set({identity,error:"Сервис не ответил вовремя."})},15000);
    subscriptionRequest(action,{},signal.signal).then(data=>{
      if(!signal.signal.aborted)set({identity,data});
    }).catch(e=>{if(!signal.signal.aborted)set({identity,error:e.message})}).finally(()=>clearTimeout(timeout));
    return ()=>{clearTimeout(timeout);signal.abort()};
  },[action,identity,tick]);
  useEffect(()=>{
    if(!identity)return;
    function sync(){if(document.visibilityState!=="hidden")refresh()}
    const timer=setInterval(sync,60000);
    window.addEventListener("focus",sync);
    window.addEventListener("bb-refresh",sync);
    window.addEventListener("bb-listings-changed",sync);
    document.addEventListener("visibilitychange",sync);
    return ()=>{
      clearInterval(timer);window.removeEventListener("focus",sync);
      window.removeEventListener("bb-refresh",sync);
      window.removeEventListener("bb-listings-changed",sync);
      document.removeEventListener("visibilitychange",sync);
    };
  },[identity,refresh]);
  return {...(record?.identity===identity?record:null),refresh};
}
export function SubscriptionProvider({db,children}){
  const record=useRecord("me",db.pilot&&db.me.id);
  return <Rights.Provider value={record}><ServiceProvider db={db} record={record}>{children}</ServiceProvider></Rights.Provider>;
}
function useAction(refresh){
  const [result,set]=useState({}),pending=useRef(false);
  async function run(action,body,notice){
    if(pending.current)return false;
    pending.current=true;
    set({busy:true});
    const request=new AbortController(),timeout=setTimeout(()=>request.abort(),25000);
    try{
      const payload=await subscriptionRequest(action,typeof body==="function"?await body():body,request.signal);
      set({payload,notice:typeof notice==="function"?notice(payload):notice});
      refresh?.();return true;
    }catch(error){set({error:request.signal.aborted?"Ответ не получен. Проверьте результат перед повтором.":error.message});return false}
    finally{clearTimeout(timeout);pending.current=false}
  }
  return {...result,run};
}
function Message({action}){
  if(action.busy)return <p role="status">Отправляем запрос…</p>;
  if(action.error)return <p role="alert">{action.error}</p>;
  return action.notice?<p className="bb-sub-success" role="status">{action.notice}</p>:null;
}
function Missing({record}){
  return record.error?<div className="bb-sub-retry"><p role="alert">{record.error}</p>
    <button className="link" onClick={record.refresh}><RefreshCw size={16}/>Повторить запрос</button></div>
    :<p role="status">Получаем данные ByteBridge…</p>;
}
function Disconnected({route="beta"}){
  const link=serverLink(document.querySelector('meta[name="bytebridge-account-origin"]')?.content,route);
  return <section className="bb-sub bb-sub-panel">
    <strong>{route==="beta"?"Программа первых участников":"Аккаунт ByteBridge"}</strong>
    <p>{link?"Профиль, заявки и подключение тестера доступны на сайте с авторизацией.":"Сервер программы не подключён к этой демонстрационной версии. Сведения о местах и подача заявок доступны на сайте с авторизацией."}</p>
    {link&&<a href={link} className="primary" rel="noreferrer">Перейти на сайт ByteBridge <ArrowRight size={17}/></a>}
  </section>;
}
const tooltip="Один из первых участников ByteBridge. Статус не подтверждает надёжность продавца, не даёт прав администратора и не гарантирует исправность товара.";
function Emblem(){
  return <svg className="bb-sub-medal" viewBox="0 0 56 60" aria-hidden="true">
    <path d="M28 1 52 15v29L28 59 4 44V15z" fill="#0b477e" stroke="#ffdb83" strokeWidth="1.5"/>
    <path d="m28 6 19 11v24L28 53 9 41V17z" fill="#126cba" stroke="#73bfff"/>
    <path d="M20 17h9a6 6 0 1 1 0 12h-9zm0 12h10a6.5 6.5 0 1 1 0 13H20zm4-9v19" fill="none" stroke="white" strokeWidth="3.3" strokeLinejoin="round"/>
    <path d="m42 3 2.4 7.6L52 13l-7.6 2.5L42 23l-2.4-7.5L32 13l7.6-2.4z" fill="#ffdb83" stroke="#133d68"/>
  </svg>;
}
export function FounderBadge({id,number,expanded=false}){
  const {data}=useContext(Rights);
  const actor=data?.actor?.id??data?.actor;
  const code=badgeNumber(number??(id===actor?data?.founder?.number:data?.additionalFounders?.[id]));
  if(!enabled(data,"badges")||!code)return null;
  return <span className={"bb-sub-badge"+(expanded?" bb-sub-expanded":"")} title={tooltip} aria-label={"Основатель ByteBridge "+code+". "+tooltip}>
    <Emblem/><span>Основатель{expanded?" ByteBridge":""} {code}</span>
  </span>;
}
function RightsList({data,experimental=false}){
  const rights=(experimental?data.experimental:data.features)?.filter(key=>enabled(data,key)&&
    (rightsNames[key]||data.experimental?.includes(key)&&experimentalNames[key]));
  if(!rights?.length)return null;
  return <ul className="bb-sub-chips">{rights.map(key=><li key={key}>{experimentalNames[key]}{data.experimental?.includes(key)&&<em>BETA</em>}</li>)}</ul>;
}
function FounderCard({data}){
  const f=data.founder;
  if(!f)return null;
  const days=data.state==="TRIAL"&&data.tier==="PRO"&&data.endsAt>0?Math.max(0,Math.ceil((data.endsAt-Date.now())/86400000)):0;
  return <section className="bb-sub-founder">
    <div className="bb-sub-lockup">{enabled(data,"badges")&&<Emblem/>}<div><small>ОСНОВАТЕЛЬ BYTEBRIDGE</small>
      <h2>Вы — один из первых {data.founderMax}</h2></div></div>
    <p>Участник <strong>{badgeNumber(f.number)}</strong> из {data.founderMax} · С {formatDate(f.joinedAt)}</p>
    <div className="bb-sub-facts"><span>Пожизненная скидка на PRO<strong>{f.discount}%</strong></span>
      {days>0&&<span>Дней бесплатного PRO<strong>{days}</strong></span>}</div>
    {enabled(data,"earlyAccess")&&!data.optout&&<><p>Ранний доступ к новым возможностям</p><RightsList data={data} experimental/></>}
  </section>;
}
export function ProfileBenefits({pilot,go}){
  const record=useContext(Rights),data=record.data;
  if(!pilot)return <button className="link" onClick={()=>go("beta")}>Программа первых участников ByteBridge <ArrowRight size={16}/></button>;
  return <section className="bb-sub bb-sub-profile" aria-label="Подписка и статус">
    <div className="bb-sub-panel">
      <small>ЕДИНЫЙ ТАРИФ</small>
      {data?<><h2>ByteBridge {data.tier}</h2><Period data={data}/></>:<Missing record={record}/>}
      <button className="link" onClick={()=>go("membership")}>Подписка и услуги <ArrowRight size={16}/></button>
      {enabled(data,"planPage")&&<button className="link" onClick={()=>go("plans")}>Тарифы ByteBridge <ArrowRight size={16}/></button>}
      {data&&enabled(data,"feedback")&&<button className="link" onClick={()=>go("development")}><MessageSquare size={16}/>Развитие ByteBridge</button>}
      <button className="link" onClick={()=>go("beta")}>Программа первых участников <ArrowRight size={16}/></button>
    </div>
    {data?.founder&&<FounderCard data={data}/>}
  </section>;
}
function CodeConfirmation({route,go,account}){
  const record=useContext(Rights),action=useAction(record.refresh);
  const [value,setValue]=useState(deviceCode(route));
  const code=value.toUpperCase().replace(/[- ]/g,"");
  return <section className="bb-sub bb-sub-panel bb-sub-device">
    <KeyRound size={32}/><h1>Вход в ByteBridge Tester</h1>
    {action.payload?<><Message action={action}/><button className="primary" onClick={()=>go("membership")}>Подписка и устройства</button></>:
      <form className="bb-sub-form" onSubmit={async e=>{
        e.preventDefault();
        if(!/^[A-Z0-9]{8}$/.test(code)||!account.id)return;
        if(await action.run("confirm",{userCode:code},"Доступ подтверждён. Вернитесь в окно тестера."))
          history.replaceState(null,"",location.pathname+location.search+"#bb-device");
      }}>
        <p>Аккаунт <strong>{account.name}</strong>. Подтверждайте только вход, который вы сами начали на этом компьютере.</p>
        <label>Сверьте код с экраном тестера<input value={value} onChange={e=>setValue(e.target.value.toUpperCase())} placeholder="8 символов" autoComplete="off" autoCapitalize="characters" spellCheck="false" maxLength={10} required/></label>
        <p>Доступ позволит приложению узнать ваш тариф и подключить устройство. Отчёты и запущенные проверки не передаются.</p>
        <Message action={action}/>
        <div><button className="primary" disabled={!account.id||!/^[A-Z0-9]{8}$/.test(code)||action.busy}>Подтвердить вход</button>
        <button type="button" className="link" disabled={action.busy} onClick={()=>go("profile")}>Отмена</button></div>
      </form>}
  </section>;
}
const proModes=[["multiTest","MULTI TEST"],["multiGpu","MULTI-GPU"],["queue","Очередь испытаний"],["loops","Повторы до 24 ч"],["compare","Сравнение отчётов"]];
const deviceAllowance=p=>p.features?.some(k=>k==="scenario"||proModes.some(([key])=>k===key))&&p.devices?p.devices:"—";
function TesterBenefits({plan}){
  const scenario=plan.features?.includes("scenario");
  return <section className="ls-tester" aria-label="Возможности тестера">
    <div className="ls-tester-lockup" role="heading" aria-level="4" aria-label="Byte Bridge Tester">
      <span className="ls-tester-type">
        <span className="passport-hardware">Byte <span>Bridge</span></span>
        <span className="passport-digital">Tester</span>
      </span>
    </div>
    <div><span>Локальные проверки</span><b>Без лимита</b></div>
    <div><span>Проверка для продажи</span><b>Включена</b></div>
    <div><span>Конструктор сценариев</span><b>{scenario?"Включён":"—"}</b></div>
    <div><span>Выбор видеокарты</span><b>Включён</b></div>
    {proModes.map(([key,title])=><div key={key}><span>{title}</span><b>{plan.features?.includes(key)?"BETA":"—"}</b></div>)}
    <div><span>ПК с активацией PRO</span><b>{deviceAllowance(plan)}</b></div>
  </section>;
}
function PlanTable({data,expanded=false}){
  const [period,choose]=useState("month");
  if(!enabled(data,"planPage")||!data.plans)return null;
  const tiers=["FREE","PRO","BUSINESS"].filter(name=>data.plans[name]);
  const periods=[["month","В месяц"],["year","В год"]];
  if(period==="year")periods.reverse();
  return <section className="bb-sub-plans" aria-label="Тарифы ByteBridge">
    <div className="ls-period">
      {!expanded&&<h2>Тарифы ByteBridge</h2>}
      <div role="group" aria-label="Период подписки" className="ls-tabs">
        <button aria-pressed={period==="month"} onClick={()=>choose("month")}>Месяц</button>
        <button aria-pressed={period==="year"} onClick={()=>choose("year")}>Год</button>
      </div>
    </div>
    <div className="bb-sub-grid">{tiers.map(name=>{
      const plan=data.plans[name];if(!plan)return null;
      const price=offerFor(data,name);
      const current=name===data.tier,discounted=price.month<plan.month||price.year<plan.year;
      const caption=discounted?(name==="PRO"&&data.founder&&data.founder.discount===price.discount?"Скидка основателя":"Ваша скидка"):
        {FREE:"Бесплатно и бессрочно",PRO:"Индивидуальный тариф",BUSINESS:"Для большого каталога"}[name];
      return <article className="passport passport-gloss bb-tariff" data-recommended={name==="PRO"||undefined} key={name} aria-label={"Тариф "+name} aria-current={current||undefined}>
        <div className="bb-tier-title">
          <h3 className="passport-wordmark"><span className="passport-hardware">{name}</span></h3>
          {current&&<span className="sample">Текущий</span>}</div>
        <div className="passid"><span>{caption}</span>{discounted&&price.discount>0&&<b>−{price.discount}%</b>}</div>
        <div className="scores">{periods.map(([key,title])=>
          <div key={key} data-period={key} data-selected={period===key}><small>{title}{price[key]<plan[key]&&<s aria-label={"Базовая цена "+formatPrice(plan[key])}>{formatPrice(plan[key])}</s>}</small>
            <strong className={formatPrice(price[key]).length>9?"bb-large-price":undefined}>{formatPrice(price[key])}</strong>
          </div>)}</div>
        <p className="ls-saving">{price.annualSavings>0?"Экономия за год · "+formatPrice(price.annualSavings):name==="FREE"?"Локальные проверки без лимита":"Без автоматических списаний"}</p>
        <dl>{[["Активные объявления",plan.listings],["Поднятия за месяц",plan.bumps],["Фото в объявлении",plan.photos],["Видео в объявлении",plan.videos],["Скидка на продвижение",plan.discount+"%"],["Автоподнятие",plan.features?.includes("autoBumps")?"По расписанию":"—"]].map(([label,n])=>
          <div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}</dl>
        <TesterBenefits plan={plan}/>
      </article>
    })}</div>
    <p>В карточках указаны стандартные условия. В закрытой бете лимит объявлений отключён, участникам доступны готовые профессиональные функции тестера. Квоты услуг указаны в профиле. Покупки и списания отключены.</p>
    {!expanded&&<a className="link" href="/#plans">Сравнение и условия <ArrowRight size={16}/></a>}
  </section>;
}

function Comparison({data,tiers}){
  const values=tiers.map(name=>data.plans[name]);
  const rows=[
    ["Объявления в продаже",p=>p.listings],["Фотографии",p=>p.photos],["Видео",p=>p.videos],
    ["Поднятия за месяц",p=>p.bumps],["Скидка на продвижение",p=>p.discount+"%"],
    ["Автоподнятие",p=>p.features?.includes("autoBumps")?"По тарифу":"—"],
    ["Локальная диагностика",()=>"Без лимита"],
    ["Проверки для продажи и паспорт",()=>"Да"],
    ["Локальные отчёты и история",()=>"Да"],
    ["Выбор отдельной GPU",()=>"Да"],
    ...proModes.map(([key,label])=>[label,p=>p.features?.includes(key)?"BETA":"—"]),
    ["ПК с активацией PRO",deviceAllowance],
    ["Конструктор сценариев",p=>p.features?.includes("scenario")?"По тарифу":"—"],
    ["Облачная история · скоро",p=>p.features?.includes("cloudHistory")&&p.historyDays?p.historyDays+" дн.":"—"]
  ];
  return <section className="bb-sub-panel ls-comparison">
    <h2>Сравнение возможностей</h2>
    <table className="ls-table">
      <thead><tr><th scope="col">Возможности</th>{tiers.map(name=><th key={name} scope="col">{name}</th>)}</tr></thead>
      <tbody>{rows.map(([label,render])=><tr key={label}>
        <th scope="row">{label}</th>{values.map((p,i)=><td key={tiers[i]}>{render(p)}</td>)}
      </tr>)}</tbody>
    </table>
    <p>Показаны базовые условия. Для участников беты действуют настройки программы и технические ограничения файлов.</p>
  </section>;
}
function PlansTheme(){
  const [dark,setDark]=useState(()=>document.documentElement.classList.contains("dark"));
  function toggle(){
    document.documentElement.classList.toggle("dark",!dark);
    try{localStorage.setItem("bytebridge.guide.theme",dark?"light":"dark")}catch{}
    setDark(!dark);
  }
  return <button className="bb-theme" aria-label={dark?"Светлая тема":"Тёмная тема"} onClick={toggle}>
    {dark?<Sun size={20}/>:<Moon size={20}/>}
  </button>;
}
function Plans({record,go,preview=false}){
  const rates=useRef(null);
  const jump=()=>{rates.current?.focus({preventScroll:true});rates.current?.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"})};
  const data=record.data;
  if(!data)return <Missing record={record}/>;
  if(!enabled(data,"planPage")||!data.plans)return <p>Страница тарифов временно недоступна.</p>;
  const tiers=["FREE","PRO","BUSINESS"].filter(name=>data.plans[name]);
  const quotes=data.services?.quotes;
  const prices=data.prices;
  return <div className="bb-sub bb-sub-view ls-plans">
    {go?<button className="link" onClick={()=>go(preview?"profile":"membership")}><ChevronLeft size={16}/>{preview?"Мой профиль":"Подписка и услуги"}</button>:
      <div className="bb-sub-nav"><a className="word" href="/"><Logo/><b>Byte<span>Bridge</span></b></a><PlansTheme/>{!preview&&<a href="/">Войти</a>}</div>}
    {data.plans.PRO&&<Pro plan={data.plans.PRO} onPlans={jump}/>}
    <div className="ls-head" ref={rates} tabIndex={-1}>
      <div><h2>Подписки ByteBridge</h2>
        <p>{preview?"Предпросмотр условий закрытой беты. Оплата отключена.":"Выберите период и сравните условия для площадки и тестера."}</p></div>
      {data.tier&&<div className="ls-now"><small>ВАШ ТАРИФ</small><strong>{data.tier}</strong><Period data={data}/></div>}
    </div>
    <PlanTable data={data} expanded/>
    <div className="bb-sub-pair">
      <section className="bb-sub-panel"><h2>Для продавцов</h2>
        <p>Следите за откликом на объявления. Поднятие обновляет позицию в сортировке по актуальности. Продвижение даёт дополнительные показы среди подходящих товаров.</p>
        <p>Включённые поднятия обновляются каждый расчётный месяц, включая годовую подписку.</p>
        {go&&!preview&&<button className="link" onClick={()=>go("seller")}>Мои объявления <ArrowRight size={16}/></button>}
      </section>
      <section className="bb-sub-panel"><h2>ByteBridge Tester</h2>
        <p>На всех тарифах можно проверять комплектующие без входа и интернета, хранить отчёты на компьютере и проходить проверку для продажи. Подписка не меняет нагрузку и параметры тестов.</p>
        <p>В сборке 1.6.55 для закрытой беты можно выбрать GPU бесплатно. MULTI TEST проверяет несколько компонентов вместе. MULTI-GPU запускает нагрузку на нескольких совместимых видеокартах. Доступность зависит от драйвера, датчиков и свободной памяти.</p>
        <p>В конструкторе можно задать порядок и паузы, повторять этапы и сравнивать отчёты. Лимит ПК относится только к активации функций PRO на одном аккаунте. Бесплатные проверки доступны на любом числе компьютеров.</p>
        <a className="link" href="/#tester">ByteBridge Tester <ArrowRight size={16}/></a>
      </section>
    </div>
    <Comparison data={data} tiers={tiers}/>
    {prices&&<section className="bb-sub-panel ls-rates"><h2>Стоимость услуг</h2>
      <p>Дополнительное поднятие · {formatPrice(prices.bump)}. Оплата отключена. Для беты используются бесплатные квоты.</p>
      <div className="ls-totals">{quotes?.length?quotes.map(q=>
        <span key={q.days}>{q.durationHours} ч продвижения<b>{q.total<q.base&&<s>{formatPrice(q.base)}</s>} {formatPrice(q.total)}</b></span>):
        [1,3,7].map(key=>
          <span key={key}>{data.durations?.[key]?data.durations[key]+" ч продвижения":"Продвижение"}<b>{formatPrice(prices["day"+key])}</b></span>)}</div>
      <p>Продление увеличивает срок продвижения. Число показов и продажа не гарантируются.</p>
    </section>}
    <section className="bb-sub-panel ls-faq"><h2>Частые вопросы</h2>
      <details><summary>Когда я начну платить?</summary><p>Покупки отключены. После бесплатного периода активируется FREE без списаний.</p></details>
      <details><summary>Что будет с моими объявлениями?</summary><p>Объявления сохранятся до конца текущего срока. При снижении лимита можно выбрать приоритетные объявления в разделе «Подписка и услуги».</p></details>
      <details><summary>Какая скидка действует для основателя?</summary><p>Персональная скидка сохраняется на PRO и после окончания пробного периода. При наличии нескольких скидок на подписку применяется лучшая. На продвижение действует отдельная скидка тарифа.</p></details>
      <details><summary>Что ещё готовится для тестера?</summary><p>Планируются облачная история и PDF-отчёты. Эти функции пока недоступны на всех тарифах.</p></details>
      <details><summary>Что произойдёт при окончании PRO?</summary><p>Уже начатая проверка завершится. Сохранённые сценарии, локальная история и отчёты останутся на компьютере. Для запуска нового сценария нужен действующий доступ к конструктору.</p></details>
      <details><summary>Как подключить компьютер?</summary><p>Войдите в ByteBridge Tester и подтвердите код на сайте. Управление устройствами доступно в личном кабинете.</p></details>
    </section>
  </div>;
}

function Quotas({data}){
  const u=data.usage;
  if(!u)return null;
  const rows=[["listings","Активные объявления"],["bumps","Поднятия за период","freeBumps"],["promotions","Продвижения за период","freePromotion"],["devices","Подключённые устройства"]];
  return <section className="bb-sub-panel">
    <h2>Квоты аккаунта</h2>
    {u.endsAt>0&&<p>Расчётный период до {formatDate(u.endsAt)}</p>}
    <dl>{rows.map(([key,label,flag])=>{
      const metric=u[key];
      if(!metric||flag&&!enabled(data,flag))return null;
      return <div key={key}><dt>{label}</dt><dd>{metric.used}{metric.limit!=null&&" из "+metric.limit}</dd></div>;
    })}</dl>
    {u.listings?.limit===null&&<p>Предельное количество объявлений по тарифу сейчас не применяется.</p>}
    <p>Локальные проверки оборудования бесплатны и не расходуют квоты.</p>
  </section>;
}
function Membership({go,children}){
  const record=useContext(Rights),data=record.data;
  const action=useAction(record.refresh);
  const [selected,select]=useState(null);
  if(!data)return <Missing record={record}/>;
  return <div className="bb-sub bb-sub-view">
    <button className="link" onClick={()=>go("profile")}><ChevronLeft size={16}/>Личный кабинет</button>
    <h1>Подписка и услуги</h1>
    <div className="bb-sub-pair">
      <section className="bb-sub-panel">
        <small>ТАРИФ МАРКЕТПЛЕЙСА И ТЕСТЕРА</small>
        <h2>ByteBridge {data.tier}</h2>
        <Period data={data}/>
        <RightsList data={data}/>
        {enabled(data,"planPage")&&<button className="link" onClick={()=>go("plans")}>Сравнить тарифы <ArrowRight size={16}/></button>}
      </section>
      <Quotas data={data}/>
    </div>
    {data.founder&&<FounderCard data={data}/>}
    <RenewalChoice/>
    <ServiceOverview go={go}/>
    <Message action={action}/>
    <section className="bb-sub-panel">
      <h2>Устройства ByteBridge Tester</h2>
      <p>Подтвердите код из приложения для входа. Удаление устройства не затронет сохранённые результаты и уже запущенные тесты.</p>
      {data.devices?.map(device=><div key={device.id} className="bb-sub-row">
        <Monitor size={18}/><strong>{device.label||"Компьютер"}{device.enabled===false&&" · Вне лимита тарифа"}</strong>
        {selected===device.id?<><button disabled={action.busy} className="link" onClick={async()=>{
          if(await action.run("deactivate",{targetId:device.id},"Устройство отключено."))select(null);
        }}>Подтвердить отключение</button>
        <button className="link" onClick={()=>select(null)}>Отмена</button></>:
        <button className="link" onClick={()=>select(device.id)}><X size={15}/>Отключить</button>}
      </div>)}
      <button className="secondary" onClick={()=>go("bb-device")}>Ввести код из тестера</button>
    </section>
    {(data.optout||enabled(data,"earlyAccess")||data.experimental?.length>0)&&<section className="bb-sub-panel">
      <h2>Ранний доступ</h2>
      <p>Экспериментальные функции отмечены меткой BETA. Стандартные испытания для объявлений останутся прежними.</p>
      <label className="bb-sub-tick"><input type="checkbox" checked={!data.optout} disabled={action.busy} onChange={e=>{
        action.run("optout",{optout:!e.target.checked},"Выбор сохранён.");
      }}/>Участвовать в тестировании новых функций</label>
    </section>}
    {enabled(data,"promoCodes")&&<form className="bb-sub-form bb-sub-panel" onSubmit={async e=>{
      e.preventDefault();const form=e.currentTarget;
      if(await action.run("redeem",{code:form.elements.code.value.trim()},"Промокод принят."))form.reset();
    }}>
      <label>Промокод<input name="code" autoComplete="off" maxLength={64} required/></label>
      <button className="secondary" disabled={action.busy}>Применить</button></form>}
    <PlanTable data={data}/>
    {data.businessApplication&&<details className="bb-sub-panel">
      <summary>Заявка на BUSINESS</summary>
      <p>Напишите в поддержку, что хотите подключить BUSINESS, и укажите нужное число устройств. Ответ появится здесь и в личном кабинете. Платёжные данные не нужны.</p>
      {children}
    </details>}
  </div>;
}
const statusNames={review:"На рассмотрении",planned:"Запланировано",development:"В разработке",done:"Реализовано",rejected:"Отклонено"};
function Development(){
  const record=useContext(Rights),data=record.data;
  const action=useAction(record.refresh);
  const [attach,choose]=useState(false),[bug,setBug]=useState(false);
  if(!data)return <Missing record={record}/>;
  if(!enabled(data,"feedback"))return <p>Раздел развития сейчас недоступен.</p>;
  return <div className="bb-sub bb-sub-view">
    <h1>Развитие ByteBridge</h1>
    <form className="bb-sub-panel bb-sub-form" onSubmit={async e=>{
      e.preventDefault();const form=e.currentTarget;
      const fields=new FormData(form);
      if(await action.run("feedback",async()=>({
        kind:fields.get("kind"),text:fields.get("text").trim(),
        ...await reportAttachment(fields.get("report"),fields.has("consent"))
      }),"Спасибо! Сообщение передано на рассмотрение.")){
        form.reset();choose(false);setBug(false);
      }
    }}>
      <label>Тип сообщения<select name="kind" onChange={e=>{setBug(e.target.value==="bug");choose(false)}}>
        <option value="idea">Предложение</option><option value="bug">Сообщение об ошибке</option>
      </select></label>
      <label>{bug?"Что произошло и как повторить ошибку?":"Что можно улучшить?"}
        <textarea required minLength={3} maxLength={4000} rows="4" name="text"/>
      </label>
      {bug?<><label>Приложить отчёт по желанию · JSON до 96 КиБ
        <input type="file" name="report" accept=".json,application/json" onChange={e=>{choose(!!e.target.files?.length);if(e.target.form.elements.consent)e.target.form.elements.consent.checked=false}}/>
      </label>
      {attach&&<label className="bb-sub-tick"><input name="consent" type="checkbox" required/>
        Я проверил файл и разрешаю отправить этот отчёт команде ByteBridge. В нём могут быть сведения об оборудовании и личные данные.</label>}</>:
      <p>После проверки предложение могут увидеть другие участники. Не указывайте личные данные.</p>}
      <Message action={action}/><button className="primary" disabled={action.busy}>Отправить</button>
    </form>
    <h2>Предложения и мои обращения</h2>
    {!data.feedback?.length&&<p>Пока нет сообщений.</p>}
    {data.feedback?.map(item=><article key={item.id} className="bb-sub-panel">
      <small>{item.kind==="bug"?"Ошибка":"Предложение"} · {formatDate(item.createdAt)} · {statusNames[item.status]||"На рассмотрении"}</small>
      <p>{item.text}</p>
      {!!item.merged&&<small>Объединено с похожим предложением. Статус и ответ общие.</small>}
      {item.reply&&<p><strong>Команда ByteBridge</strong> · {item.reply}</p>}
    </article>)}
  </div>;
}
export function SubscriptionRoute({db,screen,go,children}){
  const record=useSubscription();
  if(screen==="beta")return <BetaPage pilot={db.pilot} go={go}/>;
  if(screen==="plans"){
    if(db.pilot)return <Plans record={record} go={go}/>;
    return typeof __BB_PLAN_PREVIEW__!=="undefined"&&__BB_PLAN_PREVIEW__?<Plans record={{data:__BB_PLAN_PREVIEW__}} go={go} preview/>:<Disconnected route="membership"/>;
  }
  if(!["membership","development","bb-device"].includes(screen)&&!screen.startsWith("bb-device/"))return null;
  if(!db.pilot)return <Disconnected route={screen.startsWith("bb-device")?"bb-device":"membership"}/>;
  if(!db.me.id)return <p role="status">Загружаем профиль…</p>;
  if(screen==="membership")return <Membership go={go}>{children}</Membership>;
  if(screen==="development")return <Development/>;
  return <CodeConfirmation key={screen} route={screen} go={go} account={db.me}/>;
}
function BetaApplication({waiting,refresh}){
  const action=useAction(refresh);
  const heading=waiting?"Список ожидания публичной беты":"Заявка на участие";
  return <section className="bb-sub-panel">
    <h2>{heading}</h2>
    {waiting&&<p>Все места в закрытой бете заняты. Оставьте контакт, чтобы узнать об открытии следующего этапа.</p>}
    <Message action={action}/>
    {!action.payload&&<form className="bb-sub-form" onSubmit={async e=>{
      e.preventDefault();const form=e.currentTarget;
      await action.run("apply",{contact:form.elements.contact.value.trim(),note:form.elements.note.value.trim()},
        response=>response.waiting?"Вы в списке ожидания публичной беты.":"Заявка принята. Дождитесь ответа команды ByteBridge.");
    }}>
      <label>Как с вами связаться?<input name="contact" autoComplete="off" placeholder="Эл. почта, телефон или мессенджер" minLength={3} maxLength={160} required/></label>
      <label>Комментарий по желанию<textarea rows="3" maxLength={1000} name="note"/></label>
      <label className="bb-sub-tick"><input type="checkbox" required/>Разрешаю ByteBridge использовать эти данные для связи по моей заявке.</label>
      <button className="primary" disabled={action.busy}>{waiting?"Встать в очередь":"Подать заявку"}<ArrowRight size={17}/></button>
    </form>}
  </section>;
}
export function BetaPage({pilot,go}){
  const member=useContext(Rights),record=useRecord("status",pilot),data=record.data;
  const seats=seatCount(data);
  const guest=!go;
  const open=data?.registration==="open";
  if(!pilot)return <Disconnected/>;
  return <div className="bb-sub bb-sub-view">
    {guest&&<div className="bb-sub-nav"><a className="word" href="/"><Logo/><b>Byte<span>Bridge</span></b></a><a href="/">Войти</a></div>}
    {!data?<Missing record={record}/>:!seats?<p role="alert">Сведения о местах недоступны.</p>:<>
      <section className="bb-sub-hero">
        <div>
          <small>{open?"ОТКРЫТАЯ РЕГИСТРАЦИЯ":"ЗАКРЫТАЯ БЕТА"}</small>
          <h1>{open?"Присоединяйся к ByteBridge":seats.waiting?"Первые участники ByteBridge":"Стань одним из первых "+seats.capacity+" участников ByteBridge"}</h1>
          <p>Помоги нам создать новую площадку для покупки, продажи и диагностики компьютерных комплектующих.</p>
        </div>
        {!open&&<div className="bb-sub-seat">
          <Emblem/>
          <strong>{seats.used} из {seats.capacity}</strong>
          <span>Уже присоединились</span>
          <progress aria-label="Заполнение программы" value={seats.used} max={seats.capacity||1}/>
          <p>Осталось мест · {seats.remaining}</p>
        </div>}
      </section>
      <div className="bb-sub-pair">
        <section className="bb-sub-panel">
          <h2>Что можно проверить</h2>
          <h3>Маркетплейс</h3>
          <p>Создавайте объявления, общайтесь и сравнивайте паспорта комплектующих. В бете не отправляйте товары и не переводите деньги.</p>
          <h3>ByteBridge Tester</h3>
          <p>Диагностика процессора, видеокарты, ОЗУ и накопителей. Локальные проверки бесплатны без подключения к сети.</p>
          {!open&&<><h3>Для первых участников</h3>
          {data.founderOpen&&<p>После подтверждения участия выдаётся персональный номер основателя и пожизненная скидка <strong>{data.founderDiscount}% на PRO</strong>. Статус не подтверждает надёжность продавца.</p>}
          {data.autoPro&&!seats.waiting&&<p><strong>PRO на {data.days} дней</strong>. Без привязки карты и автосписаний. После пробного периода доступен FREE.</p>}
          <p>Заявка не занимает место. Дождитесь приглашения и завершите регистрацию.</p></>}
        </section>
        {guest&&!data.registrationEnabled?<section className="bb-sub-panel"><h2>Приём заявок приостановлен</h2></section>:
        guest&&!open?<BetaApplication waiting={seats.waiting} refresh={record.refresh}/>:guest?
          <section className="bb-sub-panel"><h2>Создать профиль</h2><a href="/#register" className="primary">Перейти к регистрации</a></section>:
          member.data?.founder?<FounderCard data={member.data}/>:<section className="bb-sub-panel"><h2>Ваш профиль</h2>
            <button className="secondary" onClick={()=>go("membership")}>Проверить условия участия</button></section>}
      </div>
      <PlanTable data={guest?data:member.data}/>
    </>}
  </div>;
}
export function PublicBeta({plans=false}){
  const record=useRecord("status",plans);
  useEffect(()=>{
    const leave=()=>{if(location.hash!==(plans?"#plans":"#beta"))location.reload()};
    window.addEventListener("hashchange",leave);
    return ()=>window.removeEventListener("hashchange",leave);
  },[plans]);
  return <main className="wrap">{plans?<Plans record={record}/>:<BetaPage pilot/>}</main>;
}
