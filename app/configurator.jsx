import React from "react";
import {Box,Plus,Trash2,ChevronRight,Bookmark,BookOpen,RotateCcw,ShieldCheck,TriangleAlert,ArrowLeftRight} from "lucide-react";
import {cats,slots,examples,money} from "./parts.js";

export function Configurator({build,setBuild,summary,choose,open,go,Photo,Fps,dark,busy,buildSaved}){
 const {rows,count,issues,watts,total,unpriced,changes,unavailable}=summary;
 const complete=count===slots.length;
 const [budget,setBudget]=React.useState(()=>{try{return localStorage.getItem("bb.build.budget")||""}catch{return ""}});
 return <section className="pc-config">
  <div className="row flex"><h1>Конфигуратор ПК</h1>
   <div className="line"><button className="link" onClick={()=>setBuild(examples)}><RotateCcw size={16}/>Пример сборки</button>
   <button className="secondary" disabled={!count} onClick={()=>setBuild({})}>Очистить</button></div>
  </div>
  <div className="pc-columns">
   <div><div className="row"><h2>Моя сборка</h2><b>{count} из {slots.length}</b></div>
    <div className="pc-progress" aria-hidden="true">{slots.map(k=><i key={k} className={rows[k]?"filled":""}/>)}</div>
    {slots.map(k=>{
     const row=rows[k],v=build[k],available=v?.listingId&&!unavailable.includes(k);
     return <div key={k} className="pc-slot">
      <button className="pc-product" onClick={()=>available?open("lot",v.listingId):choose(k)}>
       <span className="thumb"><Photo dark={dark} p={{cat:k,img:row?.[3],photo:row?.photo}}/></span>
       <span><small>{cats[k]}</small><b>{row?.[0]||"Выбрать"}</b>
       {row&&<small>{unavailable.includes(k)?"Объявление недоступно":row[2]||"Характеристики уточняются"}</small>}</span>
       {row?<b>{row[1]!=null?money(row[1]):"—"}{changes.includes(k)&&<small>Было {money(v.price)}</small>}</b>:<Plus size={20}/>}
      </button>
      {row&&<div className="pc-edit">
       <button className="link" aria-label={"Заменить · "+cats[k]} onClick={()=>choose(k)}><ArrowLeftRight size={16}/>Заменить</button>
       <button aria-label={"Убрать · "+cats[k]} onClick={()=>{const next={...build};delete next[k];setBuild(next)}}><Trash2 size={17}/></button>
      </div>}
     </div>
    })}
   </div>
   <aside className="stack">
    <div className="stack pc-summary">
     <small>{unpriced?"Сумма известных цен":"Стоимость сборки"}</small><strong>{money(total)}</strong>
     <label className="pc-budget">Бюджет, ₽<input type="text" inputMode="numeric" placeholder="Без ограничения" value={budget} onChange={e=>{
      const value=e.target.value.replace(/[^0-9]/g,"").slice(0,9);
      setBudget(value);try{localStorage.setItem("bb.build.budget",value)}catch{}
     }}/></label>
     {Number(budget)>0&&<div aria-live="polite" className={total>Number(budget)?"notice warn":""}>{total>Number(budget)?"Сверх бюджета на ":"Осталось "}{money(Math.abs(Number(budget)-total))}{unpriced>0?" · без позиций с неизвестной ценой":""}</div>}
     {changes.length>0&&<small>Цены обновлены по объявлениям. Сохраните сборку ещё раз, чтобы зафиксировать новые цены.</small>}
     <div className={"notice "+(issues.length?"warn":"")} aria-live="polite">
      <div className="line">{issues.length?<TriangleAlert/>:<ShieldCheck/>}<b>{issues.length?"Проверьте совместимость":complete?"Явных конфликтов нет":"Сборка не завершена"}</b></div>
      {issues.map(t=><p key={t}>{t}</p>)}
      {!complete&&<p>Осталось выбрать {slots.length-count} из {slots.length}.</p>}
      {rows.case&&!rows.case[6]&&<p>Уточните допустимую высоту кулера для корпуса.</p>}
     </div>
     {watts&&<b>Блок питания от {watts} Вт</b>}
     <details><summary>Что проверяем</summary><p>Сокет, память, формат платы, длину видеокарты, высоту кулера и ориентировочную мощность с запасом 20%. Сверьте размеры конкретной версии, разъёмы, поддержку BIOS и охлаждение по спецификациям.</p></details>
     <button className="primary" disabled={busy||!count||(buildSaved&&!changes.length)} onClick={()=>open("save-build")}><Bookmark size={18}/>{buildSaved&&!changes.length?"Сохранено":"Сохранить сборку"}</button>
     <button className="secondary" onClick={()=>go("saved-builds")}>Сохранённые сборки <ChevronRight size={16}/></button>
     <button className="link" onClick={()=>choose("pc-guide")}><BookOpen size={18}/>Как собрать свой ПК</button>
     <button className="link" onClick={()=>choose("hub")}><Box size={17}/>Журнал ByteBridge</button>
    </div>
    {complete&&!issues.length&&rows.gpu[4]&&<Fps gpu={rows.gpu[4]}/>}
   </aside>
  </div>
 </section>
}
