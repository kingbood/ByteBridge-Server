import React from 'react'
import {references} from './refs.js'
import {weights,kinds,units,aggregate,compareRun,round} from './stats.js'
import {request} from './Consent'
import {gradeFor} from '../condition.js'
const fmt=n=>n==null?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:2})
const demoKey='bb.lab.example.v1'
const fixture=()=>aggregate(['0.9.2','0.9.3'].flatMap((build,v)=>Array.from({length:44},(_,i)=>({
 key:'sample'+v,model:'RTX 4070 · пример',kind:'gpu',build,profile:'Учебный профиль · 640 × 360',actor:i%8,unit:String(i%41),
 temp:61+i*7%11+v,speed:i===40?88:21+i*3%7+v,reason:i>41?'Прервано':null
}))))
function Chart({data,title,unit,color}){
 if(!data)return <article><b>{title}</b><p>Нет сопоставимых данных</p></article>
 const bins=Array(12).fill(0)
 const diff=data.max-data.min
 for(const val of data.values)bins[diff?Math.max(0,Math.min(11,Math.floor((val-data.min)*12/diff))):6]++
 const max=Math.max(...bins)
 return <article><small>{title} · медиана</small><h2>{fmt(data.median)} {unit}</h2>
  <div className="cal-bars" aria-label="Распределение по 12 интервалам">{bins.map((n,i)=><i key={i} style={{height:(n*100/max)+'%',background:color}} title={fmt(data.min+i*diff/12)+' — '+fmt(data.min+(i+1)*diff/12)+' · '+n+' экз.'}/>)}</div>
  <div className="cal-line"><small>{fmt(data.min)}</small><b>P10–P90 · {fmt(data.p10)}–{fmt(data.p90)}</b><small>{fmt(data.max)}</small></div>
 </article>
}
function Simulator(){
 const [kind,pick]=React.useState('gpu'),[values,set]=React.useState({}),[fault,flag]=React.useState('none')
 const parts=Object.entries(weights[kind])
 const complete=parts.every(([k])=>values[k]!==''&&Number.isInteger(+values[k])&&+values[k]>=0&&+values[k]<=100)
 const score=fault==='repeat'?0:fault!=='none'||!complete?null:Math.round(parts.reduce((n,[k,w])=>n+values[k]*w/100,0))
 const result=gradeFor(score)
 return <div><h2>Проверка методики</h2><p>Лабораторный пример. Введите результат каждого этапа от 0 до 100. Пропущенный этап не даёт итогового балла. В паспортах продолжает действовать BB-1.</p>
  <div className="cal-tools"><select value={kind} aria-label="Компонент" onChange={e=>{pick(e.target.value);set({});flag('none')}}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
   <select value={fault} aria-label="Итог испытания" onChange={e=>flag(e.target.value)}><option value="none">Полный цикл</option><option value="stop">Остановка или перегрев</option><option value="once">Ошибка · нужна перепроверка</option><option value="repeat">Критическая ошибка подтверждена</option></select></div>
  {parts.map(([k,w])=><label className="cal-step" key={k}>{k}<small>Вес {w}%</small><input type="number" min="0" max="100" placeholder="—" value={values[k]??''} onChange={e=>set({...values,[k]:e.target.value})}/></label>)}
  <article><h2>{score===null?'Без оценки':result.grade+' · '+score+'/100 · '+'★'.repeat(result.stars)}</h2>
   <small>{fault==='repeat'?'Только для подтверждённого сбоя. Два сбоя на одном ПК сами по себе не доказывают дефект детали.':'Сумма результатов с учётом весов, округлённая до целого.'}</small></article>
 </div>
}
function Editor({g,save,latest,busy,demo}){
 const [min,setMin]=React.useState(latest?.minPercent??(g.speed?.median?Math.max(50,Math.floor(100*g.speed.p10/g.speed.median)):90))
 const [max,setMax]=React.useState(latest?.maxTemp??Math.ceil(g.temp?.p90||70))
 const [speed,run]=React.useState(g.speed?.median??''),[temp,heat]=React.useState(g.temp?.median??''),[note,write]=React.useState('')
 const invalid=!(+min>=50&&+min<=100&&+max>=20&&+max<=110&&Number.isInteger(+max)&&Number.isInteger(+min))
 const preview=g.speed&&g.temp&&!invalid&&compareRun(+speed,+temp,{minPercent:+min,maxTemp:+max,median:g.speed.median,tempMedian:g.temp.median})
 return <article><h2>Пороги для сравнения</h2>
  <p>Предложение по P10 скорости и P90 температуры. Пороги отмечают отклонения в следующих отчётах участников. Они не меняют класс, частоты или защиту от перегрева.</p>
  <div className="cal-inputs">{[['Минимум, % медианы',min,setMin,50,100],['Максимум, °C',max,setMax,20,110],['Замер, '+units[g.kind],speed,run,0],['Замер, °C',temp,heat,0]].map(([k,v,fn,a,b])=><label key={k}>{k}<input type="number" min={a} max={b} step={b?1:'any'} value={v} onChange={e=>fn(e.target.value)}/></label>)}</div>
  <p aria-live="polite">{invalid?'Укажите целые пороги 50–100% и 20–110 °C.':preview?fmt(preview.percent)+'% от медианы · '+fmt(preview.delta)+' °C к медиане · '+(preview.low?'Скорость ниже порога. ':'')+(preview.hot?'Температура выше порога.':'')+(!preview.hot&&!preview.low?'В пределах порогов':''):'Для примера нужны скорость и температура.'}</p>
  {g.blocks.length?<small>Утверждение закрыто · {g.blocks.join(' · ')}</small>:
   <form onSubmit={e=>{e.preventDefault();save({action:'approve',key:g.key,revision:latest?.revision||0,digest:g.digest,note,minPercent:+min,maxTemp:+max})}}>
    <label>Основание решения<input value={note} minLength={5} maxLength={240} required onChange={e=>write(e.target.value)} placeholder="Условия стенда и результаты проверки"/></label>
    <button className="ad-primary" disabled={busy||invalid||note.trim().length<5}>{demo?'Сохранить учебную версию':'Утвердить для новых отчётов'}</button>
   </form>}
 </article>
}
function Analysis({groups,history,save,busy,demo}){
 const [key,select]=React.useState('')
 const g=groups.find(g=>g.key===key)||groups[0]
 if(!g)return <article><h2>Пока нет измерений</h2><p>Статистика появится после проверок участников пилота, давших согласие в личном кабинете. Покупательские сверки не используются.</p></article>
 const latest=history.find(r=>r.key===g.key)
 return <>
 <select aria-label="Модель и версия тестера" value={g.key} onChange={e=>select(e.target.value)}>{groups.map((c,i)=><option value={c.key} key={c.key}>{i+1}. {c.model} · {c.build} · {c.profile}</option>)}</select>
 <p>{g.profile} · {g.level}</p>
 <div className="cal-grid">{[['Прогонов',g.runs],['Разных экземпляров',g.distinct],['В расчёте',g.n],['Выбросов',g.outliers.length]].map(([k,v])=><article key={k}><small>{k}</small><h2>{v}</h2></article>)}</div>
 <div className="cal-pair"><Chart title={g.kind==='mb'?'Инвентаризация':'Скорость'} data={g.speed} unit={units[g.kind]} color="var(--ad)"/><Chart title="Пиковая температура" data={g.temp} unit="°C" color="var(--ad-orange)"/></div>
 <small>В расчёте одна медиана на экземпляр. Между P10 и P90 лежат центральные 80% значений. Участников в выборке · {g.sources}.</small>
 {g.exploratory&&<details><summary>Прогоны без уникального номера · {g.exploratory.count}</summary>
 <p>Один экземпляр мог участвовать несколько раз. Показаны отдельные прогоны, они не участвуют в утверждении порогов.</p>
 <div className="cal-pair"><Chart title="Прогоны" unit={units[g.kind]} data={g.exploratory.speed} color="var(--ad)"/><Chart title="Температура" unit="°C" data={g.exploratory.temp} color="var(--ad-orange)"/></div></details>}
 <details><summary>Аномалии и исключения · {g.outliers.length+Object.values(g.ignored).reduce((a,b)=>a+b,0)}</summary>
 {Object.entries(g.ignored).map(([k,v])=><p key={k}>{k} · {v}</p>)}
 {g.outliers.map((x,i)=><p key={i}>Выброс {i+1} · {fmt(x.speed)} {units[g.kind]} · {fmt(x.temp)} °C</p>)}
 <p>Повторные ошибки одного типа · {g.repeated}. Требуется проверка на стенде.</p></details>
 <details><summary>Сравнить версии тестера</summary>
 {groups.filter(c=>c.kind===g.kind&&c.model===g.model&&c.profile===g.profile).map(c=><p key={c.key}>{c.build} · {c.n} экз. · {fmt(c.speed?.median)} {units[c.kind]} · {fmt(c.temp?.median)} °C</p>)}
 <small>Сравниваем только один профиль. Набор устройств может отличаться.</small></details>
 {latest?.active&&<b>Действует версия № {latest.revision} · {latest.minPercent}% · {latest.maxTemp} °C</b>}
 {g.kind!=='mb'&&<Editor key={g.key+':'+latest?.revision} {...{g,latest,save,busy,demo}}/>}
 </>
}
export default function Calibration({pilot,refreshKey}){
 const [tab,go]=React.useState('Справочник'),[kind,cat]=React.useState(''),[q,search]=React.useState(''),[example,toggle]=React.useState(!pilot)
 const [live,set]=React.useState({groups:[],history:[]}),[history,store]=React.useState(()=>{try{return JSON.parse(localStorage.getItem(demoKey)||'[]')}catch{return []}})
 const [busy,lock]=React.useState(false),[error,notify]=React.useState('')
 const demo=!pilot||example,groups=React.useMemo(fixture,[])
 async function save(data){
  lock(true);notify('')
  try{
   if(data.action==='list'||!demo)set(await request(data))
   else {
    const next=[{...data,revision:(history[0]?.revision||0)+1,active:data.action==='approve',model:groups[0].model,stamp:Date.now()},...history]
    localStorage.setItem(demoKey,JSON.stringify(next));store(next)
   }
   if(data.action!=='list')go('История')
  }catch(e){notify(e.message)}finally{lock(false)}
 }
 React.useEffect(()=>{if(pilot)save({action:'list'})},[pilot,refreshKey])
 const rows=references.filter(r=>(!kind||r.kind===kind)&&r.model.toLowerCase().includes(q.trim().toLowerCase()))
 const log=demo?history:live.history
 return <section className="cal">
 <div className="cal-tabs">{['Справочник','Измерения','Расчёт класса','История'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>go(t)}>{t}</button>)}</div>
 {error&&<p role="alert">{error}</p>}
 {tab==='Справочник'?<>
  <h2>Характеристики производителей</h2>
  <p>Паспортные пределы не задают нормальную рабочую температуру. У партнёрских плат и ноутбуков характеристики могут отличаться.</p>
  <div className="cal-tools"><input type="search" aria-label="Найти модель" placeholder="Например, RTX 4070" value={q} onChange={e=>search(e.target.value)}/><select aria-label="Тип комплектующего" value={kind} onChange={e=>cat(e.target.value)}><option value="">Все категории</option>{Object.entries(kinds).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></div>
  <small>Найдено · {rows.length} из {references.length}</small>
  {rows.map(r=><div key={r.model} className="cal-ref"><div><b>{r.model}</b><small>{r.spec}</small></div><a target="_blank" rel="noopener noreferrer" href={r.source}>Источник ↗</a></div>)}
 </>:tab==='Расчёт класса'?<Simulator/>:<>
 {pilot&&<button className="ad-btn" disabled={busy} onClick={()=>toggle(!example)}>{example?'Вернуться к данным пилота':'Посмотреть учебный пример'}</button>}
 {demo&&<p className="cal-note">Учебные данные · Все измерения и номера сборок в примере условные. Решения сохраняются только в этом браузере.</p>}
 {tab==='Измерения'?<Analysis key={String(demo)} groups={demo?groups:live.groups} history={log} {...{save,busy,demo}}/>:!log.length?<p>Нет сохранённых версий.</p>:log.map((r,i)=><article key={r.revision}>
 <b>№ {r.revision} · {r.model} · {r.active?'Утверждено':'Отключено'}</b>
 <small>{new Date(r.stamp).toLocaleString('ru-RU')} {r.active&&' · '+r.minPercent+'% · '+r.maxTemp+' °C'} {r.build&&' · '+r.build+' · '+r.n+' экз.'}</small>
 <p>{r.note}</p>
 {r.active&&!log.slice(0,i).some(x=>x.key===r.key)&&<button disabled={busy} className="ad-btn" onClick={()=>{const note=window.prompt('Причина отключения для новых отчётов (от 5 символов)');if(note?.trim().length>=5)save({action:'retire',key:r.key,revision:r.revision,note})}}>Отключить версию</button>}
 </article>)}
 </>}
 </section>
}
