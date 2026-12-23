import {Operations,SystemPreview} from "./operations"
import Monetization from "./monetization"
import React from "react"
import Calibration from "./calibration/Panel"

const pages={
 overview:["Обзор","M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"],
 system:["Система","M3 4h18v13H3zM8 21h8M12 17v4"],
 subscriptions:["Подписки","M3 6h18v13H3zM3 10h18M7 15h4"],
 monetization:["Центр управления монетизацией","M4 5h16M4 12h16M4 19h16M9 3v4m6 3v4m-7 3v4"],
 lots:["Объявления","M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 5l9 5"],
 drafts:["Черновики","M14 3H4v18h16V11M9 12l10-10 3 3-10 10-4 1z"],
 categories:["Категории","M3 4h7l11 11-6 6L3 10zM7 8h.1"],
 deals:["Заказы","M3 4h2l3 12h11l2-9H6M9 20h1m8 0h1"],
 disputes:["Споры","M3 18V4h18v13H9l-6 4zM12 7v4m0 3h.1"],
 users:["Пользователи","M15 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 21v-2a8 6 0 0 1 16 0v2M19 4q6 4 0 7"],
 tests:["Проверки","M2 12h5l3-9 4 18 3-9h5"],
 calibration:["Калибровка","M3 19V5M3 19h18M6 14l5-6 4 4 6-8"],
 profiles:["Профили GPU","M3 6h18M3 17h18M8 3v6m8 5v6"],
 support:["Поддержка","M3 16v-5a9 9 0 0 1 18 0v6q0 4-9 4M3 11h4v6H3zM21 11h-4v6h4z"],
 analytics:["Аналитика","M4 20V9m8 11V3m8 17V6"],
 history:["Журнал","M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l4 2"],
 trash:["Корзина","M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"]
}
function Icon({id}){return <svg aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24"><path d={pages[id][1]}/></svg>}
const labels={trash:"Перенос в корзину",recover:"Восстановление",create:"Создание",edit:"Правка",hide:"Снятие с продажи",restore:"Возврат в продажу",block:"Изменение блокировки",badge:"Статус продавца",publish:"Публикация",rules:"Профиль проверки",support:"Обращение",reply:"Ответ поддержки",prefs:"Настройки",test:"Тест",buy:"Покупка",resolve:"Решение по спору",dispute:"Открытие спора",receive:"Получение",check:"Проверка",review:"Отзыв",question:"Вопрос",answer:"Ответ","duplicate-unit-review":"Повторный отпечаток"}
const date=t=>new Date(t).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'})
const draft=p=>['draft','ready'].includes(p.state)
function Trend({orders}){
 const days=Array.from({length:7},(_,i)=>{
  const d=new Date();d.setDate(d.getDate()+i-6)
  return [d.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'}),orders.filter(o=>new Date(o.created).toDateString()===d.toDateString()).length]
 })
 const max=Math.max(1,...days.map(x=>x[1]))
 return <div className="ad-bars">{days.map(([day,n])=><div key={day}><b>{n}</b><i style={{height:3+82*n/max}}/><small>{day}</small></div>)}</div>
}
function Confirm({item,close,submit,busy}){
 const ref=React.useRef(null)
 React.useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[])
 return <dialog className="ad-confirm" ref={ref} onCancel={close}>
  <h2>{item.title}?</h2><p>{item.lot.name}</p><p>{item.note}</p>
  <div className="ad-row"><button disabled={busy} onClick={close}>Отмена</button><button className="ad-primary" disabled={busy} onClick={submit}>{item.title}</button></div>
 </dialog>
}
export default function Admin({db,busy,update,open,all,cats,statuses,money,badges,tab,setTab,refresh,children}){
 const [q,query]=React.useState(''),[status,filter]=React.useState(''),[cat,category]=React.useState(''),[sort,order]=React.useState('new'),[limit,more]=React.useState(20),[pending,ask]=React.useState(null)
 const listings=db.lots.filter(p=>!draft(p)),drafts=db.lots.filter(draft),trash=db.trash||[],tickets=db.tickets||[]
 const active=listings.filter(p=>p.state==='published'&&!p.invalidSignature)
 const problems=db.orders.filter(o=>o.state==='dispute'),unread=tickets.filter(t=>!t.reply)
 const counts={disputes:problems.length,support:unread.length,drafts:drafts.length,trash:trash.length}
 const switchTo=(key,c='',st='')=>{setTab(key);category(c);filter(st);query('');more(20);order('new');window.scrollTo(0,0)}
 const names=new Map(db.members.map(m=>[m.id,m.name]))
 const products=new Map([...all,...trash].map(p=>[p.id,p.name]))
 const find=(...v)=>v.join(' ').toLowerCase().includes(q.trim().toLowerCase())
 const source={lots:listings,drafts,trash}[tab]
 const filtered=(source||[]).filter(p=>(!cat||p.cat===cat)&&(!status||p.state===status)&&find(p.id,p.name,p.city,p.sellerName,cats[p.cat]))
 filtered.sort((a,b)=>sort==='price'?b.price-a.price:sort==='old'?a.created-b.created:b.created-a.created)
 const datasets={users:'members',support:'tickets',tests:'checks',disputes:'orders',deals:'orders',history:'activity'}
 const key=datasets[tab]
 const state=p=>tab==='support'?(p.reply?'Закрыто':'Без ответа'):tab==='users'?(p.blocked?'Заблокирован':p.role==='admin'?'Администратор':'Активен'):tab==='tests'?(p.invalidSignature?'Ошибка подписи':p.result):tab==='history'?(labels[p.action]||p.action):statuses[p.state]
 const data=key?db[key].filter(x=>tab!=='disputes'||x.note||x.state==='dispute'):[]
 const matches=data.filter(x=>(!status||status===state(x))&&find(x.id,x.name,x.actor,names.get(x.actor),x.body,x.reply,x.note,x.ref,x.buyer,x.lot,products.get(x.lot||x.ref),state(x)))
 const count=source?filtered.length:matches.length
 const groups=Object.entries(cats).map(([k,name])=>({k,name,n:listings.filter(p=>p.cat===k).length,d:drafts.filter(p=>p.cat===k).length,a:active.filter(p=>p.cat===k).length})).sort((a,b)=>b.n-a.n||b.d-a.d)
 const pct=listings.length?Math.round(active.length*100/listings.length):0
 function confirm(lot,action,title,note){ask({lot,action,title,note})}
 async function submit(){
  const {lot,action}=pending
  await update(action,lot.id,action==="block"?{}:{expected:lot.state})
  ask(null)
 }
 const summary=[['lots','В продаже',active.length,'published'],['deals','Заказы',db.orders.length],['users','Пользователи',db.members.length],['disputes','Открытые споры',problems.length,statuses.dispute]]
 const log=rows=>rows.map(a=><div className="ad-event" key={a.id}><Icon id="history"/><div><b>{labels[a.action]||a.action}</b><small>{names.get(a.actor)||a.actor} · {products.get(a.ref)||a.ref||'Площадка'}</small></div><small>{date(a.created)}</small></div>)
 return <div className="ad-shell">
  <nav className="ad-nav" aria-label="Администрирование">
   <strong>ByteBridge <i>ADMIN</i></strong>
   {Object.entries(pages).filter(([k])=>db.pilot||!['subscriptions','monetization'].includes(k)).map(([k,[title]])=><button key={k} aria-current={tab===k?'page':undefined} onClick={()=>switchTo(k)}><Icon id={k}/>{title}{counts[k]>0&&<em>{counts[k]}</em>}</button>)}
  </nav>
  <div className="ad-main">
   <div className="ad-row"><div><small>{db.localDemo?'Демо · Данные этого браузера':'Управление площадкой'}</small><h1>{pages[tab][0]}</h1></div><button className="ad-btn" disabled={busy} onClick={refresh}>↻ Обновить</button></div>
   {tab==="system"&&(db.pilot?<Operations refresh={refresh}/>:<SystemPreview/>)}
   {db.pilot&&['subscriptions','monetization'].includes(tab)&&<Monetization key={tab} accounts={tab==='subscriptions'}/>}
   {tab==='calibration'&&<Calibration pilot={!!db.pilot} refreshKey={db}/>}
   {tab==='overview'&&<>
    <div className="ad-metrics">{summary.map(([k,title,n,st])=><button key={k} onClick={()=>switchTo(k,'',st)}><span><Icon id={k}/>{title}</span><b>{n}</b></button>)}</div>
    <div className="ad-split"><section><h2>Заказы за 7 дней</h2><Trend orders={db.orders}/></section>
     <section><h2>Объявления</h2><div className="ad-dist"><div style={{'--share':pct+'%'}}><b>{pct}%</b></div><div><b>{active.length} в продаже</b><small>Всего без черновиков · {listings.length}</small></div></div></section></div>
    <div className="ad-split"><section><h2>Последние действия</h2>{log(db.activity.slice(0,4))}{!db.activity.length&&<p>Действий пока нет</p>}<button className="ad-link" onClick={()=>switchTo('history')}>Весь журнал →</button></section>
     <section><h2>Требуют внимания</h2>{[['support','Без ответа',unread.length,'Без ответа'],['disputes','Открытые споры',problems.length,statuses.dispute],['tests','Ошибки подписи',db.checks.filter(x=>x.invalidSignature).length,'Ошибка подписи'],['profiles','Повторные отпечатки',db.duplicates?.length||0]].map(([k,title,n,st])=><button className="ad-task" key={k} onClick={()=>switchTo(k,'',st)}>{title}<b>{n} ›</b></button>)}</section></div>
   </>}
   {tab==='categories'&&<section><p>Выберите категорию, чтобы увидеть объявления или черновики.</p>{groups.map(g=><div className="ad-cat" key={g.k}><b>{g.name}</b><button onClick={()=>switchTo('lots',g.k)}>Объявления · {g.n}</button><button onClick={()=>switchTo('drafts',g.k)}>Черновики · {g.d}</button></div>)}</section>}
   {(source||key)&&<section>
    <div className="ad-filter">
     <input type="search" aria-label="Поиск по разделу" placeholder="Поиск по разделу" value={q} onChange={e=>{query(e.target.value);more(20)}}/>
     {source&&<select aria-label="Категория" value={cat} onChange={e=>{category(e.target.value);more(20)}}><option value="">Все категории</option>{groups.map(g=><option key={g.k} value={g.k}>{g.name}</option>)}</select>}
     <select aria-label="Статус" value={status} onChange={e=>{filter(e.target.value);more(20)}}><option value="">Все статусы</option>{[...new Set([status,...(source?source.map(p=>p.state):data.map(state))])].filter(Boolean).map(s=><option key={s} value={s}>{source?statuses[s]||s:s}</option>)}</select>
     {source&&<select aria-label="Сортировка" value={sort} onChange={e=>order(e.target.value)}><option value="new">Сначала новые</option><option value="old">Сначала старые</option><option value="price">Сначала дорогие</option></select>}
    </div>
    <div className="ad-row"><small>Найдено · {count}</small>{(q||status||cat)&&<button className="ad-link" onClick={()=>switchTo(tab)}>Сбросить фильтры</button>}</div>
    {tab==='trash'&&<p>Восстановленные товары остаются снятыми с продажи. Черновики возвращаются к своему этапу проверки.</p>}
    {!count?<div className="ad-empty"><Icon id={tab}/><b>{q||status||cat?'Совпадений нет':'Здесь пока пусто'}</b><small>{tab==='lots'?'Здесь появятся товары продавцов. Примеры каталога не учитываются.':tab==='drafts'?'Черновики появляются после сохранения формы продавцом.':'Попробуйте обновить данные или выбрать другой раздел.'}</small></div>:
     source?<><div className="ad-product ad-label"><span>Товар и продавец</span><span>Цена</span><span>Статус</span><span>Действия</span></div>
     {filtered.slice(0,limit).map(p=>{
      const locked=db.orders.some(o=>o.lot===p.id)||!['draft','ready','published','hidden'].includes(p.state)
      return <div key={p.id} className="ad-product">
       <div><button disabled={tab==='trash'} onClick={()=>open('lot',p.id)}>{p.photo&&<img src={p.photo} alt=""/>}{p.name}</button><small>{p.sellerName} · {p.city} · {date(p.created)}</small>
        <details><summary>Подробнее</summary><small>{cats[p.cat]} · {p.condition}<br/>{p.descr}<br/>ID {p.id}</small></details>
       </div>
       <b>{money(p.price)}</b><span className="ad-pill">{p.invalidSignature?'Ошибка подписи':statuses[p.state]||p.state}</span>
       <div className="ad-actions">{tab==='trash'?<button onClick={()=>confirm(p,'recover','Восстановить','Товар не будет опубликован автоматически.')}>Восстановить</button>:<>
       {p.state==='published'&&<button disabled={busy} onClick={()=>update('hide',p.id)}>Снять</button>}
       {p.state==='hidden'&&<button disabled={busy||p.invalidSignature} onClick={()=>confirm(p,'restore','Вернуть в продажу','Объявление станет доступно покупателям.')}>В продажу</button>}
       {locked?<small>Связано со сделкой</small>:<button className="ad-delete" disabled={busy} onClick={()=>confirm(p,'trash','Удалить','Запись исчезнет из каталога и кабинета продавца. Её можно восстановить из корзины.')}>Удалить</button>}</>}</div>
      </div>
     })}</>:tab==='users'?matches.slice(0,limit).map(m=><div key={m.id} className="ad-panel">
       <div><b>{m.name}</b><small>{state(m)} · {db.lots.filter(p=>p.seller===m.id).length} объявлений</small><small>{m.id}</small></div>
       <div className="ad-actions"><select aria-label={'Статус продавца '+m.name} disabled={busy} value={m.badge} onChange={e=>update('badge',m.id,{badge:e.target.value})}>{badges.map(x=><option key={x}>{x}</option>)}</select>
       {m.role!=='admin'&&<button disabled={busy} onClick={()=>confirm(m,'block',m.blocked?'Разблокировать':'Заблокировать',m.blocked?'Профиль снова получит доступ к площадке.':'Доступ к профилю будет закрыт. История сделок сохранится.')}>{m.blocked?'Разблокировать':'Заблокировать'}</button>}</div>
      </div>):tab==='deals'?matches.slice(0,limit).map(o=><div key={o.id} className="ad-order">
       <button onClick={()=>open('lot',o.lot)}>{products.get(o.lot)||o.lot}</button><span>{date(o.created)}</span><b>{money(all.find(p=>p.id===o.lot)?.price||0)}</b><span className="ad-pill">{statuses[o.state]}</span>
       <details><summary>Детали заказа</summary><p>Заказ {o.id} · Покупатель {names.get(o.buyer)||o.buyer}</p>{children({...db,orders:[o]})}</details>
      </div>):tab==='history'?log(matches.slice(0,limit)):children({...db,[key]:matches.slice(0,limit)})}
    {count>limit&&<button className="ad-btn" onClick={()=>more(limit+20)}>Показать ещё · {count-limit}</button>}
   </section>}
   {['profiles','analytics'].includes(tab)&&children(db)}
   {pending&&<Confirm item={pending} close={()=>ask(null)} busy={busy} submit={submit}/>}
  </div>
 </div>
}
