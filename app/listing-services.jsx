import React,{createContext,useContext,useEffect,useRef,useState} from "react";
import {ArrowUp,BarChart3,CalendarDays,ChevronRight,Clock,RefreshCw,Sparkles,X} from "lucide-react";
import {enabled,formatPrice,subscriptionRequest} from "./subscriptions.js";
import {allowance,dateTime,dayCount,duration,keepOptions,projectedRuns,scheduleLabel,sources,utc,weekdays} from "./listing-services.js";

const Services=createContext(null);
const actions={promotion:"Продвинуть",bump:"Поднять",auto:"Автоподнятие",stats:"Статистика"};
const activity={promotion:"Продвижение",bump:"Поднятие",credit:"Начислены поднятия"};

export function ServiceProvider({db,record,children}){
  const [dialog,open]=useState(null);
  const data=db.pilot&&db.me.id?record.data:null;
  const mine=db.pilot&&db.me.id?db.lots.filter(p=>p.seller===db.me.id):[];
  const item=dialog&&mine.find(p=>p.id===dialog.lot);
  const show=(lot,tab)=>open({lot,tab});
  return <Services.Provider value={{data,mine,show,refresh:record.refresh}}>
    {children}
    {item&&<ServiceDialog key={item.id} item={item} initial={dialog.tab} close={()=>open(null)}/>}
  </Services.Provider>;
}
function useClock(){
  const [now,set]=useState(Date.now);
  useEffect(()=>{
    const update=()=>set(Date.now());
    const id=setInterval(update,15000);
    window.addEventListener("focus",update);
    return ()=>{clearInterval(id);window.removeEventListener("focus",update)};
  },[]);
  return now;
}
function TimeLeft({end}){
  const now=useClock();
  return <time dateTime={new Date(end).toISOString()}>до {dateTime(end)} · {now<end?"осталось "+duration(end-now):"срок истёк"}</time>;
}
export function SellerButtons({p}){
  const {data,show}=useContext(Services);
  if(!data?.services)return null;
  const live=p.state==="published"&&!p.invalidSignature;
  const active=data.services.active.some(row=>row.lot===p.id&&row.endsAt>Date.now());
  return <div className="ls-actions" role="group" aria-label={"Услуги для "+p.name}>
    {live&&<><button onClick={()=>show(p.id,"promotion")}><Sparkles size={14}/>{active?"Продлить":"Продвинуть"}</button>
      <button onClick={()=>show(p.id,"bump")}><ArrowUp size={14}/>Поднять</button></>}
    <button onClick={()=>show(p.id,"stats")}><BarChart3 size={14}/>Статистика</button>
  </div>;
}
export function ListingLimits({go,seller=false}){
  const {data}=useContext(Services);
  const listing=data?.usage?.listings;
  if(!listing)return null;
  const full=listing.limit!=null&&listing.used>=listing.limit;
  if(!seller&&!full)return null;
  return <div className="bb-sub ls-limit">
    <div><strong>В продаже · {listing.used}{listing.limit!=null?" из "+listing.limit:""}</strong>
      {full&&<p>Лимит активных объявлений исчерпан. Чтобы опубликовать новое, освободите место или сравните условия тарифов. Черновики и проданные товары места не занимают.</p>}
    </div>
    {enabled(data,"planPage")&&<button type="button" className="link" onClick={()=>go("plans")}>Сравнить тарифы <ChevronRight size={16}/></button>}
    {seller&&<button className="link" type="button" onClick={()=>go("membership")}>Подписка и услуги <ChevronRight size={16}/></button>}
  </div>;
}

export function RenewalChoice(){
  const {data}=useContext(Services);
  const options=keepOptions(data?.usage);
  if(!options)return null;
  return <PriorityForm key={JSON.stringify([options.limit,options.slots.map(s=>s.lot).sort()])} {...options}/>;
}
function PriorityForm({limit,slots,selected}){
  const {mine,refresh}=useContext(Services);
  const [chosen,pick]=useState(selected),[error,fail]=useState(""),[busy,wait]=useState(false);
  const [saved,done]=useState(false);
  async function save(){
    if(chosen.length>limit||busy)return;
    wait(true);fail("");
    try{
      await subscriptionRequest("keep",{lots:chosen},AbortSignal.timeout(20000));
      done(true);refresh();
    }catch(e){fail(e.message)}finally{wait(false)}
  }
  return <details className="bb-sub ls-priority">
    <summary>Оставить активными после смены тарифа · {chosen.length} из {limit}</summary>
    <p>Выберите объявления для продления в пределах нового лимита. Остальные останутся доступны до конца текущего срока. Этот выбор ничего не удалит.</p>
    <div className="ls-scroll">{slots.map(slot=>{
      const checked=chosen.includes(slot.lot);
      return <label className="bb-sub-tick" key={slot.lot}>
        <input type="checkbox" checked={checked} disabled={busy||!checked&&chosen.length>=limit}
          onChange={()=>{done(false);pick(checked?chosen.filter(id=>id!==slot.lot):[...chosen,slot.lot])}}/>
        <span>{mine.find(p=>p.id===slot.lot)?.name||slot.lot}{slot.endsAt&&<small> · до {dateTime(slot.endsAt)}</small>}</span>
      </label>;
    })}</div>
    {error&&<p role="alert">{error}</p>}
    {saved&&<p role="status">Приоритет сохранён.</p>}
    <button type="button" className="secondary" onClick={save} disabled={busy||chosen.length>limit}>Сохранить выбор</button>
  </details>;
}
function Activity({history,mine}){
  if(!history?.length)return <p>Услугами пока не пользовались.</p>;
  return <div className="ls-scroll">{history.map(row=>
    <div key={row.id} className="ls-row">
      <div><b>{activity[row.kind]}{row.durationHours?" · "+row.durationHours+" ч":row.days?" · "+dayCount(row.days):row.count?" · "+row.count:""}</b>
        {row.lot&&mine&&<p>{mine.find(p=>p.id===row.lot)?.name||"Объявление недоступно"}</p>}
        <small>{dateTime(row.created)} · {sources[row.source]||row.source}</small></div>
      {row.amount!=null&&<b>{formatPrice(row.amount)}</b>}
    </div>
  )}</div>;
}

export function ServiceOverview({go}){
  const {data,mine,show}=useContext(Services);
  const services=data?.services;
  const [lot,select]=useState("");
  if(!services)return null;
  const active=services.active,listing=id=>mine.find(p=>p.id===id);
  const available=mine.filter(p=>p.state==="published"&&!p.invalidSignature);
  const selected=available.find(p=>p.id===lot)||available[0];
  return <section className="bb-sub-panel ls-summary">
    <h2>Услуги для объявлений</h2>
    <div className="ls-totals">
      <span>Осталось поднятий<b>{services.usage.bumps.remaining}</b></span>
      <span>Дополнительные поднятия<b>{services.credits}</b></span>
      <span>Скидка на продвижение<b>{services.discount}%</b></span>
      <span>Активные продвижения<b>{active.length}</b></span>
    </div>
    {!!active.length&&<div>{active.map(a=><div key={a.id} className="ls-row">
      <div><b>{listing(a.lot)?.name||"Объявление недоступно"}</b><p><TimeLeft end={a.endsAt}/></p></div>
      {listing(a.lot)&&<button className="link" onClick={()=>show(a.lot,"promotion")}>Результаты и продление</button>}
    </div>)}</div>}
    {!!services.schedules.length&&<div><h3>Расписание поднятий</h3>{services.schedules.map(a=>
      <div key={a.lot} className="ls-row">
        <div><b>{listing(a.lot)?.name||"Объявление недоступно"}</b><p>{scheduleLabel(a)}</p><p>{a.reason||(a.nextAt?"Ближайшее поднятие · "+dateTime(a.nextAt):"Приостановлено")}</p></div>
        {listing(a.lot)&&<button className="link" onClick={()=>show(a.lot,"auto")}>Настроить</button>}
      </div>)}</div>}
    {selected&&<div className="ls-pick">
      <label>Выберите объявление<select value={selected.id} onChange={e=>select(e.target.value)}>
        {available.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <SellerButtons p={selected}/>
      {enabled(data,"autoBumps")&&<button className="link" onClick={()=>show(selected.id,"auto")}><CalendarDays size={16}/>Автоподнятие</button>}
    </div>}
    <details><summary>История услуг · {services.history.length}</summary><Activity history={services.history} mine={mine}/></details>
    <button className="link" onClick={()=>go("seller")}>Мои объявления <ChevronRight size={16}/></button>
  </section>;
}

function useDetail(action,lot){
  const [record,set]=useState({}),[n,ping]=useState(0);
  useEffect(()=>{
    if(!lot)return;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),20000);
    let running=true;
    subscriptionRequest(action,{lot},controller.signal).then(data=>{
      if(running)set({data});
    }).catch(e=>{if(running)set({error:controller.signal.aborted?"Ответ не получен вовремя.":e.message})})
    .finally(()=>clearTimeout(timeout));
    return ()=>{running=false;clearTimeout(timeout);controller.abort()};
  },[action,lot,n]);
  return {...record,reload:()=>{set({});ping(n=>n+1)},replace:data=>set({data})};
}
function Pending({query}){
  return query.error?<div><p role="alert">{query.error}</p>
    <button className="link" onClick={query.reload}><RefreshCw size={15}/>Повторить запрос</button></div>:<p role="status">Загружаем данные…</p>;
}
function ServiceDialog({item,initial,close}){
  const [tab,switchTo]=useState(initial),[busy,wait]=useState(false),[notice,say]=useState(""),[error,fail]=useState("");
  const ref=useRef(),pending=useRef(null),lock=useRef(false);
  const detail=useDetail("services",item.id);
  const stats=useDetail("listingstats",tab==="stats"||tab==="promotion"&&detail.data?.active?item.id:null);
  const data=detail.data;
  useEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();
    const leave=()=>dialog.close();
    window.addEventListener("popstate",leave);
    return ()=>{window.removeEventListener("popstate",leave);dialog.close()};
  },[]);
  async function send(action,fields){
    if(lock.current)return;
    lock.current=true;wait(true);say("");fail("");
    try{
      const payload={lot:item.id,...fields};
      if(action==="boost"){
        // Retrying an uncertain outcome sends exactly the same idempotency key.
        const selection=JSON.stringify(payload);
        if(pending.current?.selection!==selection)pending.current={selection,id:crypto.randomUUID()};
        payload.request=pending.current.id;
      }
      const result=await subscriptionRequest(action,payload,AbortSignal.timeout(25000));
      pending.current=null;
      detail.replace(result);
      if(action==="boost")stats.reload();
      window.dispatchEvent(new Event("bb-refresh"));
      say(action==="schedule"?fields.status==="off"?"Расписание отключено.":fields.status==="paused"?"Расписание приостановлено.":"Расписание сохранено.":
        fields.kind==="promotion"?"Продвижение активировано без оплаты.":"Объявление поднято без оплаты.");
    }catch(e){fail(e.name==="TimeoutError"?"Сервер не подтвердил операцию. Проверьте историю или повторите тот же запрос.":e.message)}
    finally{lock.current=false;wait(false)}
  }
  const live=item.state==="published"&&!item.invalidSignature;
  const tabs=Object.keys(actions).filter(k=>k==="stats"||k===initial||
    (k==="auto"?data?.auto||data?.controls?.auto:live));
  return <dialog ref={ref} className="bb-sub ls-dialog" aria-label="Услуги объявления" onClose={close} onCancel={e=>{if(lock.current)e.preventDefault()}}>
    <div className="ls-dialog-head"><div><small>МОИ ОБЪЯВЛЕНИЯ</small><h2>{item.name}</h2></div>
      <button className="link" aria-label="Закрыть" disabled={busy} onClick={close}><X size={20}/></button></div>
    <div role="group" aria-label="Выбор услуги" className="ls-tabs ls-choice">{tabs.map(key=>
      <button key={key} disabled={busy} aria-pressed={tab===key} onClick={()=>{switchTo(key);say("");fail("")}}>{actions[key]}</button>)}
    </div>
    {busy&&<p role="status">Отправляем запрос…</p>}
    {error&&<p role="alert">{error}</p>}
    {notice&&<p className="bb-sub-success" role="status">{notice}</p>}
    {tab==="stats"?<Statistics query={stats}/>:!data?<Pending query={detail}/>:<>
      {tab==="promotion"&&<Promote {...{data,busy,send,stats}}/>}
      {tab==="bump"&&<Bump {...{data,busy,send}} reload={detail.reload}/>}
      {tab==="auto"&&<Schedule {...{data,busy,send}}/>}
    </>}
    {tab!=="stats"&&data&&<details><summary>История услуг</summary><Activity history={data.history}/></details>}
  </dialog>;
}
function QuotaHint({data,kind}){
  const source=allowance(data,kind);
  const metric=data.usage[kind==="promotion"?"promotions":"bumps"];
  return <div className="ls-info">
    <strong>{kind==="promotion"?"Продвижения":"Поднятия"} · осталось {metric.remaining} из {metric.limit}</strong>
    {data.usage.endsAt&&<p>Обновление квоты · {dateTime(data.usage.endsAt)}</p>}
    {source==="credit"&&<p>Будет использовано дополнительное поднятие. Осталось {data.credits}.</p>}
    {source==="test"&&<p>Тестовая операция без оплаты и расходования квоты.</p>}
    {source==="included"&&<p>При подтверждении из квоты спишется одна услуга. Оплата не потребуется.</p>}
    {!source&&<p>{data.controls[kind+"Reason"]||"Сейчас нет доступных квот. Покупки отключены."}</p>}
  </div>;
}
function Promote({data,busy,send,stats}){
  const [selected,pick]=useState(data.quotes[0]?.days);
  const quote=data.quotes.find(q=>q.days===selected);
  const source=allowance(data,"promotion");
  return <>
    {data.active&&<section className="ls-active">
      <h3>Продвижение активно</h3>
      <TimeLeft end={data.active.endsAt}/>
      {stats.data?.current?<MetricTable columns={[["С начала продвижения",stats.data.current]]}/>:!stats.data&&<Pending query={stats}/>}
    </section>}
    <p>Дополнительные показы в подходящих категориях и на главной странице. Число просмотров и продажа не гарантируются.</p>
    <div className="ls-packages" role="group" aria-label="Срок продвижения">
      {data.quotes.map(q=><button key={q.days} aria-pressed={q.days===selected} disabled={busy} onClick={()=>pick(q.days)}>
        <span className="ls-day">{q.durationHours%24?q.durationHours+' Ч':dayCount(q.durationHours/24).toUpperCase()}</span>
        {q.total<q.base&&<span><s>{formatPrice(q.base)}</s> · −{q.discount}%</span>}
        <strong>{formatPrice(q.total)}</strong>
        <span>{q.durationHours===24?"Для быстрого привлечения внимания":formatPrice(q.perDay)+" в день"}</span>
        {q.savingPercent>0&&<b>Экономия {q.savingPercent}%</b>}
      </button>)}
    </div>
    {quote&&<p><b>{quote.durationHours} ч</b> · с {dateTime(quote.startsAt)} до {dateTime(quote.endsAt)}. {data.active&&"Продление увеличивает срок без усиления приоритета."}</p>}
    <p>Цены указаны для сравнения. Покупки и списания денег отключены.</p>
    <QuotaHint data={data} kind="promotion"/>
    {source&&quote&&<button className="primary" disabled={busy} onClick={()=>send("boost",{kind:"promotion",days:quote.days})}>
      {data.active?"Продлить":"Продвинуть"} {source==="test"?"в тестовом режиме":"за счёт квоты"}
    </button>}
  </>;
}
function Bump({data,busy,send,reload}){
  const now=useClock(),next=data.bump.nextAt;
  const source=allowance(data,"bump");
  const waiting=next&&next>now;
  return <>
    <h3>Разовое поднятие</h3>
    <p>Объявление поднимется в выдаче по актуальности. Дата публикации сохранится. Интервал между поднятиями одного товара · {data.bump.intervalHours} ч.</p>
    {waiting&&<p><Clock size={16}/> Доступно через {duration(next-now)} · {dateTime(next)}</p>}
    {next&&!waiting&&<button className="link" onClick={reload}>Проверить доступность</button>}
    <QuotaHint data={data} kind="bump"/>
    <p>Дополнительное поднятие · {formatPrice(data.bump.price)}. Покупки отключены. Неиспользованные поднятия за месяц не переносятся.</p>
    {source&&!waiting&&<button className="primary" disabled={busy} onClick={()=>send("boost",{kind:"bump"})}>
      {source==="test"?"Поднять в тестовом режиме":"Использовать поднятие"}
    </button>}
  </>;
}

function Schedule({data,busy,send}){
  const current=data.auto;
  const {data:account}=useContext(Services);
  const [selected,pick]=useState(current?.weekdays||[]);
  const [time,setTime]=useState(current?.time||"");
  const offset=current?.offset??-new Date().getTimezoneOffset();
  const draft={weekdays:selected,time,offset};
  const slots=projectedRuns(draft,data,Date.now(),account?.endsAt);
  const remaining=data.usage.bumps.remaining;
  const canEdit=data.controls.auto&&!busy;
  return <>
    <h3>Автоподнятие</h3>
    <p>Планируйте поднятия для этого объявления. Учитываются только включённые поднятия общего расчётного месяца. При исчерпании квоты или окончании подписки расписание приостанавливается. Платных покупок не будет.</p>
    {current&&<div className="ls-info">
      <b>{current.status==="paused"?"Приостановлено":"Расписание"} · {scheduleLabel(current)}</b>
      {current.reason&&<p>{current.reason}</p>}
      {current.nextAt&&<p>Следующее поднятие · {dateTime(current.nextAt)}</p>}
      <p>Запланировано до обновления квоты · {current.planned}</p>
    </div>}
    {!data.controls.auto&&<p>{data.controls.autoReason||"Управление расписанием сейчас недоступно."}</p>}
    <div role="group" aria-label="Дни недели" className="ls-tabs">{weekdays.map((label,i)=>
      <button key={i} disabled={!canEdit} aria-pressed={selected.includes(i+1)}
        onClick={()=>pick(selected.includes(i+1)?selected.filter(day=>day!==i+1):[...selected,i+1].sort())}>{label}</button>)}
    </div>
    <label>Время поднятия · {utc(offset)}
      <input type="time" required value={time} onChange={e=>setTime(e.target.value)} disabled={!canEdit}/>
    </label>
    {slots!=null&&!!selected.length&&<p>До конца расчётного месяца или подписки по этому графику запланировано поднятий · {slots}. Остаток на все объявления · {remaining}. При текущем остатке доступно до {Math.min(slots,remaining)}.</p>}
    <div className="ls-tabs">
      {data.controls.auto&&<button className="primary" disabled={!canEdit||!selected.length||slots===null} onClick={()=>send("schedule",{...draft,status:"active"})}>{current?.status==="paused"?"Возобновить":"Сохранить расписание"}</button>}
      {current?.status==="active"&&<button disabled={busy} onClick={()=>send("schedule",{status:"paused"})}>Приостановить</button>}
      {current&&<button disabled={busy} onClick={()=>send("schedule",{status:"off"})}>Отключить</button>}
    </div>
  </>;
}

const metrics={impressions:"Показы",clicks:"Переходы",uniqueViews:"Уникальные просмотры",favorites:"В избранное",dialogs:"Начатые диалоги",ctr:"CTR"};
function MetricTable({columns}){
  return <table className="ls-table">
    <thead><tr><th scope="col">Показатель</th>{columns.map(([label])=><th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{Object.entries(metrics).map(([key,title])=><tr key={key}>
      <th scope="row">{title}</th>
      {columns.map(([label,m])=><td key={label}>{m?.[key]==null?"—":m[key].toLocaleString("ru-RU")+(key==="ctr"?"%":"")}</td>)}
    </tr>)}</tbody>
  </table>;
}
function Statistics({query}){
  if(!query.data)return <Pending query={query}/>;
  const {organic,promoted,total,spend,bumps,comparison}=query.data;
  return <>
    <h3>Результаты объявления</h3>
    {query.data.basic?<MetricTable columns={[["Всего",total]]}/>:<>
    <p>В «Промо» учтены показы и отклики от продвижения. Визиты владельца исключены. CTR показывает долю показов с переходом.</p>
    <MetricTable columns={[["Обычные",organic],["Промо",promoted],["Всего",total]]}/>
    <h3>Эффект продвижения</h3>
    {comparison?<><p>Сравниваем равные интервалы по {duration(comparison.durationMs)}.</p>
      <MetricTable columns={[["До начала",comparison.before],["Во время",comparison.during]]}/></>:
      <p>Пока недостаточно данных для сравнения до и во время продвижения.</p>}
    </>}
    <strong>Расходы на продвижение · {formatPrice(spend)}</strong>
    <details><summary>История поднятий · {bumps.length}</summary>
      {!bumps.length?<p>Поднятий пока не было.</p>:bumps.map((row,i)=><div className="ls-row" key={i}>
        <span>{dateTime(row.created)}</span><b>{sources[row.source]||row.source}</b>
      </div>)}
    </details>
    <button className="link" onClick={query.reload}><RefreshCw size={15}/>Обновить статистику</button>
  </>;
}
