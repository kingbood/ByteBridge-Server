import React from 'react'
async function call(data){
 const r=await fetch('/operations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const out=await r.json()
 if(!r.ok)throw Error(out.error)
 return out
}
export function Diagnostics(){
 const [on,set]=React.useState(null),[error,notify]=React.useState('')
 async function change(enabled){
  try{set((await call({action:'diagnostics',enabled})).enabled);notify('')}catch(e){notify(e.message)}
 }
 React.useEffect(()=>{change()},[])
 return <details className="panel"><summary>Журнал сбоев · {on===null?'…':on?'Включён':'Выключен'}</summary>
 <p>Разрешить администрации видеть в журнале будущие неуспешные проверки за 30 дней. Включает модель, версию Windows, драйвер, датчики, этап и причину остановки. Отключение убирает записи из журнала. Исходные отчёты сделки сохраняются отдельно.</p>
 <button className="secondary" onClick={()=>change(on==null?undefined:!on)}>{on===null?'Обновить':on?'Отключить журнал':'Разрешить журнал сбоев'}</button>{error}</details>
}
const labels={demo:'Показывать демонстрационные товары',registration:'Разрешить регистрацию по правилам центра монетизации',publishing:'Разрешить создание и публикацию',maintenance:'Технические работы · закрыть доступ участникам'}
export function Operations({refresh}){
 const [report,set]=React.useState(),[draft,edit]=React.useState(),[note,say]=React.useState(''),[busy,lock]=React.useState(false)
 async function load(save=false){
  lock(true)
  try{
   const next=await call(save?{action:'save',settings:draft}:{action:'status'})
   set(next);edit(next.settings);say(save?'Сохранено':'')
   if(save)refresh()
  }catch(e){say(e.message)}finally{lock(false)}
 }
 React.useEffect(()=>{load()},[])
 return <section className="cal"><div className="ad-row"><b>Пилот · 0.10.0</b><button className="ad-btn" disabled={busy} onClick={()=>load()}>Обновить показатели</button></div>
 {report&&<><div className="cal-grid">{Object.entries(report.stats).map(([k,v])=><article key={k}><small>{k}</small><b>{v}</b></article>)}</div>
 <h2>Доступ к площадке</h2>
 {Object.entries(labels).map(([k,title])=><label key={k} className="line"><input style={{width:20,height:20}} type="checkbox" checked={draft[k]} onChange={e=>edit({...draft,[k]:e.target.checked})}/>{title}</label>)}
 <label>Минимальная версия тестера для новых заданий · 0.0.0 снимает ограничение<input value={draft.minimum} onChange={e=>edit({...draft,minimum:e.target.value})}/></label>
 <button className="ad-btn" disabled={busy} onClick={()=>load(true)}>Сохранить настройки</button></>}
 <b role="status">{note}</b>
 {report&&<><h2>Журнал сбоев</h2><small>До 100 остановок за 30 дней при согласии участника. Показаны только полученные отчёты.</small>
 {!report.errors.length&&<p>Записей пока нет</p>}
 {report.errors.map((e,i)=><article key={i}><b>{e.model} · {e.phase||'Этап неизвестен'}</b><small>{new Date(e.stamp).toLocaleString('ru-RU')} · Windows {e.os||'—'} · Драйвер {e.driver||'—'} · Тестер {e.build||'—'}</small><p>{e.reason}</p><small>Метрики · {e.sensors||'—'}</small></article>)}</>}
 </section>
}
export function SystemPreview(){
 return <section className="cal"><h2>Пилот · 0.10.0</h2>
  <p className="cal-note">Это локальная демонстрация GitHub Pages. Показатели и изменение настроек доступны администратору после подключения сервера.</p>
  <div className="cal-grid">{['Процессор','Память','Свободно на диске','Проверки','Активны за 5 мин','Сбои за сутки','Копии','Сертификат HTTPS'].map(t=><article key={t}><small>{t}</small><b>—</b></article>)}</div>
  <h2>Начальные настройки пилота</h2>{Object.entries(labels).map(([k,title])=><div key={k} className="ad-row">{title}<b>{['registration','invite','publishing'].includes(k)?'Да':'Нет'}</b></div>)}
  <p>Ограничение по версии изначально выключено. Журнал сбоев заполняется только с согласия участника.</p>
 </section>
}
