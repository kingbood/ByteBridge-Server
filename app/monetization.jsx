import React,{useEffect,useRef,useState} from "react"
import {badgeNumber,formatPrice} from "./subscriptions.js"
import {ServiceAdmin,ServiceStats} from "./service-admin.jsx"

const modes={closed:"Закрытая бета",public:"Публичная бета",release:"Полноценный релиз",custom:"Пользовательский режим"}
const access={off:"Выключено",all:"Для всех",plan:"По тарифу",group:"Для группы",admin:"Администраторы",paid:"Отдельная плата"}
const groups={founders:"Основатели",beta:"Участники беты",users:"Выбранные аккаунты",percent:"Доля аудитории"}
const sections={mode:"Режим проекта",subscription:"Управление монетизацией",plans:"Тарифы и цены",services:"Продвижения",bumps:"Поднятия",market:"Ограничения маркетплейса",tester:"Возможности тестера",founders:"Основатели ByteBridge",community:"Ранний доступ",feedback:"Развитие ByteBridge",analytics:"Аналитика",sales:"Статистика монетизации",history:"История изменений"}
const planFields={month:"В месяц, ₽",year:"В год, ₽",listings:"Объявления",photos:"Фото",videos:"Видео",devices:"Устройства",staff:"Сотрудники",bumps:"Поднятия за месяц",discount:"Скидка на продвижение, %",historyDays:"История, дней"}
const betaFields={capacity:"Участники",founderMax:"Номера основателей",founderDiscount:"Скидка новым основателям, %",days:"PRO в закрытой бете, дней",trialDays:"Открытая регистрация, дней",bumps:"Поднятия за месяц",promotions:"Продвижения за месяц"}
const prices={bump:"Поднятие, ₽",day1:"1 день, ₽",day3:"3 дня, ₽",day7:"7 дней, ₽"}
const state={TRIAL:"Пробный период",ACTIVE:"Активна",FREE:"Бесплатно",SUSPENDED:"Приостановлена",EXPIRED:"Истекла",CANCELLED:"До конца периода"}
const dt=n=>n?new Date(n).toLocaleString("ru-RU",{dateStyle:"short",timeStyle:"short"}):"—"
const entries=Object.entries
const historyLabels={admit:"Допуск",trial:"Пробный период",grant:"Назначение",extend:"Продление",revoke:"Отзыв",cancel:"Отмена продления",deactivate:"Отключение устройства",config:"Настройки",moderate:"Модерация",delegate:"Полномочия"}
const copy=obj=>structuredClone(obj)
async function post(action,data={}){
 const r=await fetch("/v1/subscriptions/admin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...data}),credentials:"same-origin",mode:"same-origin",cache:"no-store",redirect:"error"})
 const result=await r.json()
 if(!r.ok||result?.error)throw Error(result?.error||"Действие недоступно.")
 return result
}
function Select({label,values,value,onChange,disabled=false}){
 return <label>{label}<select disabled={disabled} value={value} onChange={e=>onChange(e.target.value)}>
  {entries(values).map(([v,name])=><option key={v} value={v}>{name}</option>)}</select></label>
}
function Num({label,value,onChange,money=false,disabled=false}){
 // Keep the text being entered intact when typing decimal roubles.
 const scale=money?100:1
 return <label>{label}<input type="number" disabled={disabled} min="0" step={1/scale}
  value={value===null?"":value/scale} onChange={e=>onChange(e.target.value===""?null:money?Math.round(e.target.valueAsNumber*100):e.target.valueAsNumber)}/></label>
}
function Log({rows}){
 return rows.length?rows.map(r=><details key={r.id}><summary>{dt(r.stamp??r.created)} · {historyLabels[r.action]||r.action} · {r.issuer||r.actor||"Система"}</summary>
  {r.reason&&<p>{r.reason}</p>}
  <pre>{JSON.stringify({аккаунт:r.actor,было:r.previous??r.before,стало:r.following??r.after},null,2)}</pre></details>):<p>Записей пока нет.</p>
}
const help={
 trialPro:"PRO при открытой регистрации и ручное назначение пробного PRO. Один раз на аккаунт.",
 trialBusiness:"Разрешает администратору назначить пробный BUSINESS.",betaPro:"Назначает PRO при вступлении в закрытую бету.",
 promoCodes:"Разрешает применить промокод без покупки.",planPage:"Показывает таблицу тарифов и индивидуальные цены.",
 testerLimits:"Если выключено, готовые функции с доступом по тарифу открываются всем авторизованным пользователям.",
 multiTest:"Параллельная нагрузка на несколько компонентов. Обычные комбинированные проверки остаются бесплатными.",
 multiGpu:"Одновременная проверка нескольких адаптеров. Ручной выбор одной видеокарты доступен всем.",
 queue:"Последовательный запуск подготовленных проверок без обязательного участия между этапами.",
 loops:"Повторы этапов и всей последовательности общей длительностью до 24 часов.",
 compare:"Сравнение локальных отчётов в тестере. Не влияет на проверку при покупке.",
 scenario:"Влияет на запуск новых сценариев. Базовые проверки и уже начатые задания сохраняются.",
 listingAnalytics:"Подробная разбивка статистики. Отчёт по активированному продвижению сохраняется независимо от тарифа.",
 freeBumps:"Разрешает поднятия в пределах месячной квоты.",freePromotion:"Разрешает продвижение в пределах тестовой квоты.",
 autoBumps:"Разрешает расписание поднятий из включённой квоты без списания денег.",limitVideos:"Проверяет число ссылок на видео по тарифу.",
 promotionDiscount:"Устанавливает право на скидку из действующего тарифа.",limitListings:"Проверяется при публикации и восстановлении объявления.",
 testQuotas:"Подставляет тестовое число поднятий вместо тарифного и задаёт аудиторию бесплатного продвижения в закрытой бете.",
 limitPhotos:"Применяется при создании и редактировании в пределах технических ограничений.",
 founderProgram:"Пауза останавливает новые выдачи и сохраняет действующие статусы.",founderAuto:"Резервирует следующий номер после подтверждения участия.",
 badges:"Управляет видимостью номеров в интерфейсах.",earlyAccess:"Задаёт аудиторию функций с отметкой BETA. Пользователь может отказаться.",
 feedback:"Разрешает предложения и сообщения об ошибках. Вложения передаются только с согласия."
}
const services=["testQuotas","paidBumps","freeBumps","autoBumps","paidPromotion","freePromotion","promotionDiscount"]
function Rules({list,draft,edit}){
 return list.map(({key,title,billing,oneTime,ready})=>{
  const r=draft.flags[key],change=patch=>edit(c=>Object.assign(c.flags[key],patch))
  const values={...access}
  if(!oneTime)delete values.paid
  return <div key={key} className="bm-line">
   <div><b>{title}</b><small>{ready?help[key]:billing?"Продажи заблокированы до проверки оплаты.":"Модуль ещё не готов. Доступ закрыт."}</small></div>
   {ready?<Select label="Доступ" values={values} value={r.mode} onChange={mode=>change({mode})}/>:<span className="bm-muted">Недоступно</span>}
   {ready&&r.mode==="group"&&<>
    <Select label="Аудитория" values={groups} value={r.audience} onChange={audience=>change({audience})}/>
    {r.audience==="percent"&&<Num label="Доля, %" value={r.percent} onChange={percent=>change({percent})}/>}
    {r.audience==="users"&&<label>Идентификаторы через пробел<input key={r.users.length?"list":"none"} defaultValue={r.users.join(" ")} onBlur={e=>change({users:e.target.value.split(/[,\s]+/).filter(Boolean)})}/></label>}
   </>}
   {ready&&key!=="earlyAccess"&&r.mode!=="off"&&<label className="bm-check"><input type="checkbox" checked={r.experimental} onChange={e=>change({experimental:e.target.checked})}/>BETA</label>}
  </div>
 })
}
function Plans({draft,flags,edit,run,promos}){
 const [tier,setTier]=useState("PRO"),p=draft.plans[tier]
 function promo(e){
  e.preventDefault()
  const data=Object.fromEntries(new FormData(e.target))
  run("promoCreate",{params:{...data,maxUses:+data.maxUses,discount:+data.discount,expiresAt:Date.parse(data.expiresAt)}})
 }
 return <>
  <div className="bm-chips">{Object.keys(draft.plans).map(k=><button key={k} aria-pressed={k===tier} onClick={()=>setTier(k)}>{k}</button>)}</div>
  <div className="bm-grid">{entries(planFields).map(([k,label])=>{
   const money=k==="month"||k==="year"
   return <Num key={k} label={label} money={money} disabled={money&&tier==="FREE"} value={p[k]} onChange={v=>edit(c=>{c.plans[tier][k]=v})}/>
  })}</div>
  <details><summary>Возможности тарифа {tier}</summary>
  <p>Эти права учитываются для функций в режиме «По тарифу».</p>
  <div className="bm-grid">{flags.filter(f=>f.ready).map(({key,title})=><label key={key} className="bm-check">
   <input type="checkbox" checked={p.features.includes(key)} onChange={e=>edit(c=>{
    c.plans[tier].features=e.target.checked?[...p.features,key]:p.features.filter(k=>k!==key)
   })}/>{title}</label>)}</div></details>
  <details><summary>Промокоды · {promos.length}</summary>
   <form onSubmit={promo} className="bm-grid"><label>Код<input name="code" required pattern="[a-zA-Z0-9_\-]{3,32}"/></label>
    <label>Тариф<select name="tier"><option>PRO</option><option>BUSINESS</option></select></label>
    <label>Скидка, %<input type="number" name="discount" min="1" max="100" required/></label>
    <label>Активаций<input type="number" name="maxUses" min="1" required/></label>
    <label>Действует до<input name="expiresAt" type="datetime-local" required/></label><button>Создать промокод</button></form>
   {promos.map(p=><div key={p.code} className="bm-line"><b>{p.code} · {p.tier} −{p.discount}%</b><span>{p.used} / {p.maxUses} · до {dt(p.expiresAt)}</span>
    {p.disabled?"Выключен":<button onClick={()=>run("promoDisable",{params:{code:p.code}})}>Отключить код</button>}</div>)}
  </details>
 </>
}

function Accounts({data,run,search,query,changeQuery}){
 const p=data.person
 return <>
  <form className="bm-line" onSubmit={e=>{e.preventDefault();search()}}>
   <label>Логин, имя или идентификатор<input type="search" value={query} onChange={e=>changeQuery(e.target.value)}/></label>
   <button>Найти</button>
  </form>
  <div className="bm-users"><div className="bm-list">{!data.users.length&&<p>Никого не найдено</p>}
   {data.users.map(u=><button key={u.id} onClick={()=>search(u.id)} aria-pressed={p?.id===u.id}>
    <b>{u.login}</b><small>{u.tier} · {u.admin?"Администратор":state[u.state]}</small></button>)}</div>
   <div>{p?<Person key={p.id} {...{p,data,run}}/>:<p>Выберите пользователя для просмотра прав, истории и устройств.</p>}</div>
  </div>
 </>
}
function Person({p,data,run}){
 const [tier,setTier]=useState("PRO"),[days,setDays]=useState(90),[term,choose]=useState("days"),[end,setEnd]=useState("")
 const [discount,setDiscount]=useState(p.personalDiscount),[reason,explain]=useState("")
 const row=data.users.find(u=>u.id===p.id),act=(a,params={})=>run(a,{target:p.id,params})
 const params={tier,...(term==="lifetime"?{lifetime:true}:term==="days"?{days}:{endsAt:Date.parse(end)})}
 const founder=data.founders.find(f=>f.actor===p.id)
 return <>
  <h2>{p.login} · {p.tier}</h2><small>{p.id}</small>
  <p>{state[p.state]} · {p.endsAt?dt(p.endsAt):"Без срока"} {p.founder&&(" · Основатель "+badgeNumber(p.founder.number))}</p>
  <div className="bm-grid">
   <Select label="Тариф" value={tier} onChange={setTier} values={{PRO:"PRO",BUSINESS:"BUSINESS"}}/>
   <Select label="Срок" value={term} onChange={choose} values={{days:"В днях",date:"До даты",lifetime:"Бессрочно"}}/>
   {term==="days"&&<Num label="Дни" value={days} onChange={setDays}/>}
   {term==="date"&&<label>Дата и время<input type="datetime-local" value={end} onChange={e=>setEnd(e.target.value)}/></label>}
  </div>
  <div className="bm-chips">
   <button className="bm-primary" onClick={()=>act("grant",params)}>Выдать {tier}</button>
   <button disabled={term==="lifetime"||p.trialUsed||data.config.flags[tier==="PRO"?"trialPro":"trialBusiness"].mode==="off"} onClick={()=>act("trial",params)}>Пробный период</button>
   {p.endsAt&&term==="days"&&<button onClick={()=>act("extend",{days})}>Продлить на {days} дн.</button>}
   {p.tier!=="FREE"&&<button onClick={()=>act("suspend")}>Приостановить</button>}
   {p.state==="SUSPENDED"&&<button onClick={()=>act("resume")}>Возобновить</button>}
   {p.endsAt&&["ACTIVE","TRIAL"].includes(p.state)&&<button onClick={()=>act("cancel")}>Сохранить до конца срока</button>}
   {!["FREE","EXPIRED"].includes(p.state)&&<button onClick={()=>confirm("Отозвать подписку "+p.login+" сейчас?")&&act("revoke")}>Отозвать</button>}
  </div>
  <details><summary>Скидка и участие</summary>
   <p>Постоянная скидка основателя {p.founder?.discount||0}%. Действует наибольшая скидка на PRO.</p>
   <div className="bm-line"><Num label="Персональная скидка, %" value={discount} onChange={setDiscount}/>
    <button onClick={()=>act("personalDiscount",{discount})}>Назначить скидку</button></div>
   {row&&!row.admin&&<>
    {!p.beta&&data.config.registration==="invite"&&<button onClick={()=>act("admit")}>Допустить в закрытую бету</button>}
    {p.beta&&!founder&&<button onClick={()=>act("founderGrant")}>Выдать номер основателя</button>}
    {founder&&<div className="bm-line"><label>Причина<input maxLength={300} value={reason} onChange={e=>explain(e.target.value)}/></label>
     <button disabled={!reason.trim()} onClick={()=>act(founder.revokedAt?"founderRestore":"founderRevoke",{reason})}>{founder.revokedAt?"Вернуть прежний номер":"Отозвать статус"}</button></div>}
   </>}
   {data.owner&&row?.admin&&<button onClick={()=>confirm("Изменить полномочия "+p.login+"?")&&run("delegate",{target:p.id,enabled:!row.manager})}>{row.manager?"Отозвать управление":"Доверить управление монетизацией"}</button>}
  </details>
  <details open><summary>Устройства · {p.usage.devices.used} из {p.usage.devices.limit}</summary>
   {p.devices.map(d=><div className="bm-line" key={d.id}><div>{d.label}<small>{dt(d.lastSeenAt)} · {d.enabled?"Активно":"Сверх лимита"}</small></div>
    <button onClick={()=>act("deactivate",{id:d.id})}>Отключить</button></div>)}
   <p>Поднятия {p.usage.bumps.used} / {p.usage.bumps.limit} · Продвижение {p.usage.promotions.used} / {p.usage.promotions.limit}. Новый период с {dt(p.usage.endsAt)}.</p>
  </details>
  <details><summary>История аккаунта</summary><Log rows={p.history}/></details>
 </>
}
function Founders({data,run,select}){
 const [kind,pick]=useState("participant")
 const b=data.beta
 return <>
  <p>Участники {b.used} из {b.capacity} · Свободно номеров {b.founderRemaining}. Приглашение до активации не занимает место.</p>
  <div className="bm-line"><Select label="Новое приглашение" values={{participant:"Участник",test:"Тестовый аккаунт",technical:"Технический аккаунт",bot:"Бот"}} value={kind} onChange={pick}/>
   <button onClick={()=>run("invite",{kind})}>Получить код</button></div>
  <details open><summary>Заявки и ожидание · {data.requests.length}</summary>
   {data.requests.map(r=><div className="bm-line" key={r.id}><div><b>{r.contact}</b><small>{{approved:"Приглашён",waiting:"В ожидании",pending:"Заявка"}[r.status]} · {dt(r.createdAt)}</small><p>{r.note}</p></div>
    <button disabled={!b.remaining&&data.config.registration==="invite"} onClick={()=>run("approve",{id:r.id})}>{r.status==="approved"?"Заменить код":"Одобрить"}</button>
    <button onClick={()=>confirm("Отклонить заявку и удалить контакт?")&&run("reject",{id:r.id})}>Отклонить</button></div>)}
  </details>
  <h2>Номера участников</h2>{data.founders.map(f=><div className="bm-line" key={f.number}>
   <div><b>{badgeNumber(f.number)} · {f.login||"Аккаунт удалён"}</b><small>{dt(f.joinedAt)} · {f.revokedAt?"Статус отозван":f.discount+"%"}</small></div>
   {f.actor&&<button onClick={()=>select(f.actor)}>Карточка аккаунта</button>}</div>)}
 </>
}
function Feedback({items,run}){
 return <>{!items.length&&<p>Предложений и сообщений пока нет.</p>}
 {items.map(f=><details key={f.id}>
  <summary>{f.kind==="idea"?"Предложение":"Ошибка"} · {dt(f.createdAt)} · {f.status}</summary>
  <p>{f.text}</p>
  {f.attached===1&&<button onClick={()=>run("report",{id:f.id})}>Открыть приложенный отчёт</button>}
  {f.kind==="idea"&&(f.original?<button onClick={()=>run("merge",{id:f.id,original:null})}>Отменить объединение</button>:
   <form className="bm-line" onSubmit={e=>{e.preventDefault();run("merge",{id:f.id,original:new FormData(e.target).get("original")})}}>
    <label>Основное предложение<select name="original" required defaultValue=""><option value="">Выберите совпадение</option>
     {items.filter(o=>o.kind==="idea"&&!o.original&&o.id!==f.id).map(o=><option key={o.id} value={o.id}>{o.text.slice(0,80)}</option>)}
    </select></label><button>Объединить</button>
   </form>)}
  {!f.original&&<form onSubmit={e=>{e.preventDefault();run("moderate",{id:f.id,...Object.fromEntries(new FormData(e.target))})}}>
   <label>Статус<select name="status" defaultValue={f.status}>{entries({review:"На рассмотрении",planned:"Запланировано",development:"В разработке",done:"Реализовано",rejected:"Отклонено"}).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
   <label>Ответ<textarea name="reply" defaultValue={f.reply||""} maxLength={2000}/></label>
   <small>Предложения со статусом «Запланировано», «В разработке» или «Реализовано» видны сообществу. Проверьте текст на личные данные.</small>
   <button>Сохранить ответ</button>
  </form>}
 </details>)}</>
}
function Expenses({monthly,run}){
 const [costs,edit]=useState(monthly.costs)
 const items={server:"Сервер",storage:"Хранилище",domain:"Домен",signing:"Подпись приложения",services:"Дополнительные сервисы",other:"Прочие расходы"}
 return <details><summary>Расходы проекта · {monthly.month}</summary>
  <p>Укажите фактические расходы за текущий месяц UTC в рублях. Отсутствие записи отображается прочерком.</p>
  <div className="bm-grid">{entries(items).map(([k,label])=><Num key={k} money label={label} value={costs[k]} onChange={v=>edit({...costs,[k]:v})}/>)}</div>
  <button onClick={()=>run("costs",{params:{month:monthly.month,version:monthly.version,costs}})}>Сохранить расходы</button>
 </details>
}
function Stats({metrics,monthly,run}){
 return <><h2>Аналитика развития ByteBridge</h2>
  <p>Отображены только подтверждённые события. Прочерк означает, что измерений нет. Тестовые операции и бесплатные назначения исключены из выручки.</p>
  <Expenses key={monthly.month+"-"+monthly.version} {...{monthly,run}}/>
  {entries({audience:"Аудитория",tester:"Тестер",market:"Маркетплейс",monetization:"Монетизация"}).map(([k,title])=>
   <details key={k} open={k==="audience"}><summary>{title}</summary>{entries(metrics[k]).map(([label,n])=>
    <div key={label} className="bm-line"><span>{label.replace(", коп.","")}</span><b>{n==null?"—":label.endsWith("коп.")?formatPrice(n):n}</b></div>)}</details>)}
 </>
}

function Review({preview,apply,close,flags}){
 const ref=useRef()
 useEffect(()=>{ref.current.showModal()},[])
 const names=Object.fromEntries(flags.map(f=>[f.key,f.title]))
 function label(field){
  const [group,a,b]=field.split(".")
  return group==="flags"?names[a]+" · "+({mode:"доступ",audience:"группа",experimental:"BETA",percent:"доля",users:"аккаунты"}[b]):
   group==="services"?({bumpIntervalHours:"Интервал поднятий, ч",promotedPercent:"Доля специальных мест, %",testMode:"Тестовый режим",durations:"Срок продвижения · вариант "+b+", ч"})[a]:
   group==="plans"?a+" · "+(planFields[b]||"Возможности"):
   ({...prices,...betaFields,mode:"Режим",registration:"Регистрация",businessApplication:"BUSINESS по заявке"})[a||group]||field
 }
 const display=(v,f)=>Array.isArray(v)?v.map(k=>names[k]||k).join(", ")||"—":typeof v==="boolean"?v?"Да":"Нет":
  f.startsWith("prices.")||/\.(year|month)$/.test(f)?formatPrice(v):
  ({...modes,...access,...groups,invite:"По приглашению",open:"Открытая"})[v]??String(v)
 return <dialog ref={ref} aria-label="Последствия изменений" onCancel={close}>
  <h2>Последствия изменений</h2>
  <b>{modes[preview.config.mode]} · Затронуто аккаунтов {preview.affected}</b>
  <p>{preview.at?"Запланировано на "+dt(preview.at):"Вступит в силу после подтверждения."} Подписки и сроки, номера, постоянные скидки, данные и текущие проверки сохранятся. Списаний не будет.</p>
  <div className="bm-diff">{preview.changedValues.map(({field,from,to})=>
   <div key={field} className="bm-line"><span>{label(field)}
    {field.startsWith("flags.")&&flags.some(f=>!f.ready&&f.key===field.split(".")[1])&&<small>Только настройка на будущее. Функция останется недоступной.</small>}
   </span><small>{display(from,field)} → <b>{display(to,field)}</b></small></div>)}</div>
  {!preview.changedValues.length&&<p>Изменений нет.</p>}
  <div className="bm-chips"><button onClick={close}>Назад</button>
   <button className="bm-primary" disabled={!preview.changedValues.length} onClick={apply}>{preview.at?"Подтвердить дату":"Подтвердить изменения"}</button></div>
 </dialog>
}

export default function Monetization({accounts}){
 const [data,set]=useState(null),[draft,setDraft]=useState(null),[source,from]=useState(null),[preview,review]=useState(null)
 const [tab,go]=useState(accounts?"accounts":"mode"),[busy,wait]=useState(false),[error,fail]=useState(""),[message,say]=useState("")
 const [query,changeQuery]=useState(""),[name,nameIt]=useState(""),[at,schedule]=useState("")
 const [invite,code]=useState(""),[report,show]=useState(null)
 const start=useRef(),lock=useRef(false)
 function reset(c,origin=null){setDraft(copy(c));from(origin);review(null)}
 async function run(action,params={}){
  if(lock.current)return
  lock.current=true;wait(true);say("");fail("");code("");show(null)
  try{
   if(action==="preview"){
    const value=await post("preview",params)
    review({...value,input:params});return
   }
   if(action!=="view"){
    const result=await post(action,params)
    if(result.invite)code(result.invite)
    if(action==="report"){show(result.report);return}
    say(action==="applyConfig"&&params.at?"Переключение запланировано.":"Изменения сохранены.")
   }
   const next=await post("view",action==="view"?params:{query,target:data?.person?.id})
   set(next)
   if(!source||action==="applyConfig"||!data||next.revision!==data.revision){
    if(source&&data&&action!=="applyConfig"&&next.revision!==data.revision)fail("Версия изменилась. Загружены актуальные настройки, проверьте их перед изменением.")
    reset(next.config);schedule("")
   }
   return true
  }catch(e){fail(e.message||"Не удалось сохранить изменения. Обновите данные.")}
  finally{
   wait(false);lock.current=false
   if(action!=="preview")start.current?.scrollIntoView({block:"start"})
  }
 }
 useEffect(()=>{run("view")},[])
 if(!data)return <section className="bm" ref={start} aria-live="polite">{error?<><p role="alert">{error}</p><button onClick={()=>run("view")}>Повторить запрос</button></>:"Загружаем настройки…"}</section>
 const {config,revision,stats,flags,beta,templates,schedule:pending}=data
 const search=target=>run("view",{query,target})
 const edit=fn=>{const next=copy(draft);fn(next);next.mode="custom";reset(next,{config:next})}
 const check=()=>run("preview",{...source,revision,...(at?{at:Date.parse(at)}:{})})
 const select=id=>{go("accounts");changeQuery("");run("view",{target:id,query:""})}
 const list=flags.filter(f=>services.includes(f.key)?tab===(f.key.endsWith("Bumps")?"bumps":"services"):tab===f.group)
 const cards={"Пользователи":stats.total,"Основатели":beta.founders+" / "+beta.founderMax,"Подписки PRO и BUSINESS":stats.PRO+stats.BUSINESS,"Пробные периоды":stats.trial,
  "Выручка за месяц":formatPrice(data.monthly.revenue),"Расходы за месяц":data.monthly.total===null?"—":formatPrice(data.monthly.total)}
 const numbers=(part,fields,money=false)=><div className="bm-grid">{entries(fields).map(([k,label])=>
  <Num key={k} {...{money,label}} value={draft[part][k]} disabled={k==="founderMax"&&beta.founderSlotsUsed>0} onChange={v=>edit(c=>{c[part][k]=v})}/>)}</div>
 return <section ref={start} className="bm">
  <fieldset disabled={busy}>
   <div className="bm-banner"><div><small>Текущий режим проекта · Версия {revision}</small>
    <strong>{modes[config.mode]}</strong></div><b>Платежи отключены</b>
    <button onClick={()=>run("view",{query,target:data.person?.id})}>Обновить данные</button></div>
   <div className="bm-cards">{entries(cards).map(([k,n])=><div key={k}><strong>{n}</strong><small>{k}</small></div>)}</div>
   <div role="status">{message&&<p>{message}</p>}</div>
   {error&&<p className="bm-error" role="alert">{error}</p>}
   {invite&&<div className="bm-notice"><b>Одноразовый код</b> <code>{invite}</code><p>Передайте его участнику лично. Повторно код не показывается.</p></div>}
   {report&&<div><button onClick={()=>show(null)}>Закрыть отчёт</button><pre>{JSON.stringify(report,null,2)}</pre></div>}
   {!accounts&&<div className="bm-chips">{entries(sections).map(([k,title])=>
    <button key={k} aria-pressed={tab===k} onClick={()=>{go(k);show(null);code("");say("")}}>{title}</button>)}</div>}
   <h2>{tab==="accounts"?"Подписки пользователей":sections[tab]}</h2>
   {tab==="accounts"&&<Accounts {...{data,run,search,query,changeQuery}}/>}
   {tab==="mode"&&<>
    <p>Выберите готовый набор или измените отдельные параметры. Переключение не зависит от заполнения беты.</p>
    <div className="bm-chips">{entries(modes).map(([k,label])=>
     <button key={k} aria-pressed={draft.mode===k} onClick={()=>k==="custom"?edit(()=>{}):reset(templates[k],{mode:k})}>{label}</button>)}</div>
    <div className="bm-grid"><Select label="Регистрация" values={{invite:"По приглашению",open:"Открытая"}} value={draft.registration} onChange={v=>edit(c=>{c.registration=v})}/>
     <label className="bm-check"><input type="checkbox" checked={draft.businessApplication} onChange={e=>edit(c=>{c.businessApplication=e.target.checked})}/>BUSINESS по заявке</label></div>
    <p>Количество номеров фиксируется после первой выдачи. Изменение процента действует только для новых основателей.</p>
    {numbers("beta",Object.fromEntries(entries(betaFields).slice(0,5)))}
    <details><summary>Мои наборы · {data.presets.length}</summary>
     <p>Чтобы дублировать набор, выберите его и сохраните под новым именем.</p>
     <div className="bm-chips">{data.presets.map(p=><button key={p.name} onClick={()=>reset(p.config,{preset:p.name})}>{p.name}</button>)}</div>
     <div className="bm-line"><label>Название<input value={name} onChange={e=>nameIt(e.target.value)} maxLength={60}/></label>
      <button disabled={!name.trim()} onClick={()=>run("savePreset",{name,config:draft})}>Сохранить набор</button></div>
    </details>
    <details><summary>Планирование · {pending.filter(x=>x.status==="pending").length}</summary>
     <p>Выберите набор и задайте дату перед предпросмотром. Изменения применятся при первом запросе после этой даты, если версия и полномочия сохранены.</p>
     {pending.map(s=><div className="bm-line" key={s.id}><span>{dt(s.at)} · {{pending:"Запланировано",applied:"Применено",cancelled:"Отменено",conflict:"Конфликт"}[s.status]}</span>
      {s.status==="pending"&&<button onClick={()=>run("cancelSchedule",{id:s.id})}>Отменить</button>}</div>)}
    </details>
   </>}
   {tab==="plans"&&<Plans {...{draft,flags,edit,run,promos:data.promos}}/>}
   {["services","bumps"].includes(tab)&&<ServiceAdmin key={tab} {...{tab,data,draft,edit,run,Num,select}}/>}
   {tab==="sales"&&<ServiceStats data={data}/>}
   {tab==="market"&&<p>Коммерческие ограничения действуют независимо от модерации, размера файлов и технических пределов.</p>}
   {tab==="community"&&<p>Отметьте экспериментальные функции в их разделах. Они доступны пересечению выбранной аудитории с ранним доступом. Отказ от экспериментов имеет приоритет.</p>}
   {!!list.length&&<Rules {...{list,draft,edit}}/>}
   {tab==="founders"&&<Founders {...{data,run,select}}/>}
   {tab==="feedback"&&<Feedback items={data.feedback} run={run}/>}
   {tab==="analytics"&&<Stats metrics={data.metrics} monthly={data.monthly} run={run}/>}
   {tab==="history"&&<>
    <p>Восстановление создаёт новую версию. История сохраняется.</p>
    {data.revisions.map(r=><div key={r.revision} className="bm-line"><span>Версия {r.revision} · {dt(r.stamp)} · {r.actor||"Система"}</span>
     {r.revision===revision?<b>Текущая</b>:<button onClick={()=>run("preview",{restore:r.revision,revision})}>Восстановить</button>}</div>)}
    <h2>Управление проектом</h2><Log rows={data.history.filter(r=>r.action!=="view")}/>
    <h2>Действия с подписками</h2><Log rows={data.timeline}/>
   </>}
   {source&&<div className="bm-save">
    <b>Черновик · {modes[draft.mode]}</b><label>Применить позже<input type="datetime-local" value={at} onChange={e=>schedule(e.target.value)}/></label>
    <button onClick={()=>{reset(config);schedule("")}}>Сбросить</button><button className="bm-primary" onClick={check}>Проверить изменения</button>
   </div>}
   {preview&&<Review {...{preview,flags}} close={()=>review(null)} apply={()=>{review(null);run("applyConfig",{...preview.input,confirm:true,confirmation:preview.confirmation})}}/>}
  </fieldset>
 </section>
}
