import React,{useState} from "react"
import {formatPrice} from "./subscriptions.js"

const when=t=>new Date(t).toLocaleString("ru-RU",{dateStyle:"short",timeStyle:"short"})
const variants=[1,3,7]
const sources={quota:"Квота",included:"По тарифу",beta:"Квота беты",admin:"Администратор",test:"Тест",credit:"Подарочное",auto:"По расписанию",gift:"Подарок"}
const labels={credit:"Выдача поднятий",bump:"Поднятие",promotion:"Продвижение"}
const titles={impressions:"Показы",clicks:"Переходы",uniqueViews:"Уникальные зрители",favorites:"В избранное",dialogs:"Начатые диалоги",ctr:"CTR"}
export function ServiceStats({data}){
 const {services,traffic,stats,metrics}=data
 const sums=metrics.monetization
 return <section className="bm-service">
   <h2>Статистика монетизации</h2>
   <p>За всё время. Учитываются только подтверждённые платежи без возвратов. Тестовые операции, выдачи и квоты не приносят выручку.</p>
   <div className="bm-cards">{["Подписки","Продвижение","Поднятия","Общая выручка"].map(k=>
     <div key={k}><strong>{formatPrice(sums[k+", коп."])}</strong><small>{k}</small></div>)}</div>
   <h3>Действующие тарифы</h3>
   <div className="bm-cards">{["FREE","PRO","BUSINESS"].map(k=><div key={k}><strong>{stats[k]}</strong><small>{k}</small></div>)}</div>
   <h3>Активации продвижения по вариантам</h3>
   <p>Включая бесплатные и ручные выдачи. Число активаций не означает число покупок.</p>
   {variants.map(day=><div className="bm-line" key={day}><span>Вариант {day} · сейчас {data.config.services.durations[day]} ч</span><b>{services.popularity.find(r=>r.days===day)?.count??0}</b></div>)}
   <h3>Эффективность объявлений</h3>
   <div className="bm-metrics"><b>Показатель</b><b>Обычные</b><b>Продвижение</b>
    {Object.entries(titles).map(([field,title])=><React.Fragment key={field}><span>{title}</span>
      {[traffic.organic,traffic.promoted].map((r,i)=><b key={i}>{r[field]==null?"—":r[field].toLocaleString("ru-RU",{maximumFractionDigits:2})+(field==="ctr"?"%":"")}</b>)}</React.Fragment>)}
   </div>
 </section>
}
export function ServiceAdmin({data,tab,edit,draft,run,Num}){
 const promo=tab==="services"
 const [target,setTarget]=useState(data.person?.id||""),[lot,setLot]=useState(""),[count,setCount]=useState(1),[days,setDays]=useState(1)
 const [confirm,setConfirm]=useState(null)
 const s=draft.services,config=data.config.services
 const field=(k,label)=><Num label={label} value={s[k]} onChange={v=>edit(c=>{c.services[k]=v})}/>
 const history=data.services.history.filter(r=>promo?r.kind==="promotion":r.kind!=="promotion")
 const [filter,search]=useState("")
 const lots=data.listings.filter(l=>[l.name,l.login,l.id].join(" ").toLowerCase().includes(filter.trim().toLowerCase()))
 const chosen=lots.find(x=>x.id===lot)
 const prepare=kind=>setConfirm({kind,request:crypto.randomUUID(),...(kind==="credit"?{target,count}:{lot,...(kind==="promotion"?{days}:{})})})
 const names=Object.fromEntries(data.users.map(u=>[u.id,u.login]))
 return <section className="bm-service">
  <h2>{promo?"Продвижения":"Поднятия"}</h2>
  <p>{promo?"Продвижение работает только в подходящей выдаче. Продление добавляет часы к текущему сроку.":"Поднятие меняет позицию по актуальности. Дата публикации сохраняется. Расписание расходует только включённые поднятия."}</p>
  <div className="bm-cards"><div><strong>{promo?data.services.active:data.services.bumps}</strong><small>{promo?"Активно сейчас":"Поднятий за всё время"}</small></div>
    {!promo&&<div><strong>{data.services.scheduled}</strong><small>Активных расписаний</small></div>}</div>
  {promo?<>{variants.map(day=><div key={day} className="bm-grid">
    <Num label={"Вариант "+day+" · цена, ₽"} money value={draft.prices["day"+day]} onChange={v=>edit(c=>{c.prices["day"+day]=v})}/>
    <Num label="Длительность, ч" value={s.durations[day]} onChange={v=>edit(c=>{c.services.durations[day]=v})}/>
  </div>)}
  <div className="bm-grid">{field("promotedPercent","Специальные позиции, 0–20%")}
   <Num label="Квота беты за месяц" value={draft.beta.promotions} onChange={v=>edit(c=>{c.beta.promotions=v})}/></div>
  </>:<div className="bm-grid">
   <Num label="Дополнительное поднятие, ₽" value={draft.prices.bump} money onChange={v=>edit(c=>{c.prices.bump=v})}/>
   {field("bumpIntervalHours","Между поднятиями одного товара, ч")}
   <Num label="Квота беты за месяц" value={draft.beta.bumps} onChange={v=>edit(c=>{c.beta.bumps=v})}/>
  </div>}
  <div className="bm-grid">{["FREE","PRO","BUSINESS"].map(k=><Num key={k} label={k+(promo?" · скидка, %":" · за месяц")} value={draft.plans[k][promo?"discount":"bumps"]} onChange={v=>edit(c=>{c.plans[k][promo?"discount":"bumps"]=v})}/>)}</div>
  <label className="bm-check"><input type="checkbox" checked={s.testMode} onChange={e=>edit(c=>{c.services.testMode=e.target.checked})}/>Тестовый режим обеих услуг</label>
  <p>Только для управляющих монетизацией. Разрешает тест без оплаты после окончания квоты. Реальные списания отключены.</p>
  <h3>Ручная выдача без оплаты</h3>
  <p>Используются сохранённые настройки. В списке до 200 последних публикаций. Для другого продавца выберите его в разделе подписок.</p>
  <fieldset disabled={!!confirm}>
   {!promo&&<><div className="bm-grid"><label>Получатель<select value={target} onChange={e=>setTarget(e.target.value)}><option value="">Выберите аккаунт</option>
    {data.users.filter(x=>!x.blocked).map(x=><option key={x.id} value={x.id}>{x.login}</option>)}</select></label>
    <Num label="Количество до сброса квоты" value={count} onChange={setCount}/></div>
    <button disabled={!target||!Number.isInteger(count)||count<1||count>1000} onClick={()=>prepare("credit")}>Выдать поднятия</button></>}
   <label>Поиск по названию или продавцу<input value={filter} onChange={e=>{search(e.target.value);setLot("")}}/></label>
   <div className="bm-grid"><label>Опубликованное объявление<select value={lot} onChange={e=>setLot(e.target.value)}>
    <option value="">Выберите объявление</option>{lots.map(x=><option key={x.id} value={x.id}>{x.login} · {x.name}</option>)}</select></label>
    {promo&&<label>Срок<select value={days} onChange={e=>setDays(+e.target.value)}>{variants.map(d=><option key={d} value={d}>{config.durations[d]} ч</option>)}</select></label>}
   </div>
   <button disabled={!chosen} onClick={()=>prepare(promo?"promotion":"bump")}>{promo?"Активировать или продлить":"Поднять сейчас"}</button>
  </fieldset>
  {confirm&&<div className="bm-notice"><p>{labels[confirm.kind]} · {confirm.kind==="credit"?names[target]+" × "+count:chosen?.login+" · "+chosen?.name+(promo?" · "+config.durations[days]+" ч":"")}</p>
   <button onClick={()=>setConfirm(null)}>Отмена</button>
   <button className="bm-primary" onClick={async()=>{if(await run("service",confirm))setConfirm(null)}}>Подтвердить выдачу</button></div>}
  <h3>История операций</h3>
  {!history.length&&<p>Операций пока нет.</p>}
  {history.map(x=><details key={x.id}><summary>{when(x.created)} · {labels[x.kind]} · {names[x.actor]||x.actor||"Аккаунт удалён"}</summary>
    <p>{sources[x.source]||x.source} · {x.lot||x.count+" шт."}{x.endsAt?" · до "+when(x.endsAt):""} · {formatPrice(x.amount)}</p>
    <p>Инициатор · {names[x.issuer]||x.issuer||"Система"}</p></details>)}
 </section>
}
