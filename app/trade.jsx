import React from "react";
import { conditions, isNewListing } from "./api/market";
import { money } from "./parts";
import {FounderBadge} from "./subscriptions.jsx";

export function DiagnosticFilters({ value, change }) {
  const field = (key) => ({ value: value[key] || "", onChange: e => change({ ...value, [key]: e.target.value }) });
  return <details className="advanced-filters">
    <summary>Состояние и проверка{Object.values(value).filter(Boolean).length ? " · " + Object.values(value).filter(Boolean).length : ""}</summary>
    <div className="stack">
      <label>Состояние со слов продавца<select {...field("condition")}><option value="">Любое</option>{conditions.map(v => <option key={v}>{v}</option>)}</select></label>
      <label>Температура до, °C<input type="number" min="0" max="200" {...field("maxTemp")} placeholder="Например, 75" /></label>
      <label>Память от, ГБ<input type="number" min="0" {...field("memory")} placeholder="Например, 12" /></label>
      <label>Последняя проверка с<input type="date" {...field("since")} /></label>
      <label>Паспорт<select {...field("passport")}><option value="">Любой</option><option value="report">Есть отчёт клиента</option><option value="example">Демопример</option><option value="none">Без измерений</option></select></label>
      <label>Результат тестов<select {...field("test")}><option value="">Любой</option><option value="PASS">Пройдены</option><option value="FAIL">Есть ошибки</option><option value="INCOMPLETE">Неполный отчёт</option><option value="untested">Без проверки</option><option value="demo">Демопример</option></select></label>
      <small>В фильтрах по температуре и объёму пропускаем товары без этих данных.</small>
      <button className="link" onClick={() => change({})}>Сбросить параметры проверки</button>
    </div>
  </details>;
}
export function ListingCondition({draft, change, existing}) {
  const fresh=isNewListing(draft);
  const switching=existing&&isNewListing(existing)!==fresh;
  return <>
    <label>Состояние товара
      <select value={draft.condition||conditions[0]} onChange={e=>{
        const condition=e.target.value;
        const next={...draft,condition};
        if(fresh!==isNewListing(next)){
          delete next.testId;
          if(existing?.testerDraft&&!existing.hardwareCheck)next.name="";
        }
        change(next);
      }}>{conditions.map(item=><option key={item}>{item}</option>)}</select>
    </label>
    <small role="status">{fresh?"Упаковку можно оставить закрытой. Покупатель увидит, что состояние указал продавец и проверки не было.":
      "Для товара с пробегом, в том числе «Как новое», перед публикацией нужна проверка."}</small>
    {switching&&<small role="status">{existing.state==="published"?"При сохранении объявление снимется с публикации. ":""}
      {fresh?"Прежняя проверка будет отвязана от объявления.":"Сохраните изменения и пройдите проверку перед публикацией."}
    </small>}
  </>;
}
export function ListingContact({ draft, change }) {
  return <>
    {globalThis.bbPages?.pilot?<small>Для связи используйте сообщения на сайте. Не указывайте телефон и адрес. На фотографиях закройте серийные номера, коды и личные данные.</small>:<label>Номер для звонков · по желанию<input type="tel" value={draft.phone || ""} maxLength={30} onChange={e => change({...draft, phone: e.target.value})} placeholder="+7…" />
      <small>Указанный здесь номер будет виден посетителям объявления.</small></label>}
  </>;
}
export function MessageForm({ label, submit, busy }) {
  return <form className="stack" onSubmit={async e => {
    e.preventDefault();
    const form = e.currentTarget;
    if (await submit({ text: form.elements.body.value })) form.reset();
  }}>
    <label>{label}<textarea name="body" maxLength={800} required /></label>
    <button className="primary" disabled={busy}>Отправить</button>
  </form>;
}
export function Correspondence({ db, update, busy, open, seller }) {
  const lots = db.lots.filter(p => (p.seller === db.me.id) === seller);
  const items = (db.questions || []).filter(q => lots.some(p => p.id === q.lot));
  if (!items.length) return null;
  return <section className="panel order"><h2>{seller ? "Вопросы покупателей" : "Переписка с продавцами"}</h2>
    {items.map(q => <article key={q.id} className="entry stack">
      <button className="link" onClick={() => open("lot", q.lot)}>{lots.find(p => p.id === q.lot)?.name}</button>
      <p><FounderBadge id={q.mine?db.me.id:null} number={q.buyerFounder}/>{q.body}</p>
      {q.answer ? <p><FounderBadge id={lots.find(p=>p.id===q.lot)?.seller}/>Ответ продавца · {q.answer}</p> : seller ? <MessageForm label="Ответить покупателю" busy={busy} submit={data => update("answer", q.id, data)} /> : <small>Ожидает ответа</small>}
    </article>)}
  </section>;
}
export function Review({ order, update, busy }) {
  if (order.reviewed) return <small>Ваша оценка продавца · {order.reviewed} из 5</small>;
  return <details><summary>Оставить отзыв</summary><form className="stack" onSubmit={e => {
    e.preventDefault();
    const form = e.currentTarget.elements;
    update("review", order.id, { stars: Number(form.rating.value), text: form.body.value });
  }}>
    <label>Оценка<select name="rating">{[5,4,3,2,1].map(n => <option key={n}>{n}</option>)}</select></label>
    <label>Публичный отзыв о продавце<textarea name="body" required maxLength={800} /></label>
    <button disabled={busy} className="primary">Оставить отзыв</button>
  </form></details>;
}
export function Stats({ db, all }) {
  const amounts = db.orders.filter(o => o.state === "done").map(o => all.find(p => p.id === o.lot)?.price || 0);
  const total = amounts.reduce((sum, price) => sum + price, 0);
  const stats = [
    ["Участники",db.members.length],["Продавцы",new Set(db.lots.map(l => l.seller)).size],["Покупатели",new Set(db.orders.map(o => o.buyer)).size],
    ["Проверки",db.checks.length],["В продаже",db.lots.filter(p => p.state==="published").length],["Заказы",db.orders.length],
    ["Открытые споры",db.orders.filter(o => o.state==="dispute").length],["Завершённые сделки",amounts.length],
    ["Доля завершённых заказов",db.orders.length ? Math.round(amounts.length / db.orders.length * 100) + "%" : "—"],
    ["Тестовый оборот",money(total)],["Средний чек",amounts.length ? money(Math.round(total / amounts.length)) : "—"],["Комиссия", "0%"],
  ];
  return <><h2>Показатели площадки</h2><p>Финансовые показатели рассчитаны по тестовым сделкам. Списаний и выплат нет.</p>
    <div className="admin-stats">{stats.map(([name,value]) => <div key={name}><small>{name}</small><strong>{value}</strong></div>)}</div></>;
}

export function Support({ db, busy, update, admin=false }) {
  const tickets = (db.tickets || []).filter(t => admin || t.actor === db.me.id);
  return <section className="support-section stack">
    <h2>{admin ? "Обращения пользователей" : "Связаться с поддержкой"}</h2>
    {db.localDemo && <small>Демо в этом браузере. Внешней отправки нет. Посмотреть обе стороны можно через раздел администратора.</small>}
    {!admin && <MessageForm label="Опишите вопрос без паролей и платёжных данных" submit={data => update("support","",data)} busy={busy} />}
    {admin && !tickets.length && <p>Пока нет обращений</p>}
    {tickets.map(t => <article className="entry stack" key={t.id}>
      <small>{admin && db.members.find(m => m.id === t.actor)?.name} · {new Date(t.created).toLocaleString("ru-RU")}</small>
      <p>{t.body}</p>
      {t.reply ? <p><b>Поддержка</b> · {t.reply}</p> : admin ?
        <MessageForm label="Ваш ответ" submit={data => update("reply",t.id,data)} busy={busy} /> : <small>Принято, ждёт ответа</small>}
    </article>)}
  </section>;
}
export function TestProfiles({ db, busy, update }) {
  return <section className="stack">
    <h2>Профили GPU</h2>
    <p>{db.hardwareEnabled ? "Приём отчётов включён" : "Серверные ключи не подключены"} · Проверки буфера по 16 МиБ</p>
    <small>Меняется минимальная длительность для оценки. Без калибровки и достаточных данных класс A–C не присваивается. Правила применяются к следующим отчётам.</small>
    {db.rules.map(rule => <form key={rule.key + rule.seconds + rule.enabled} className="entry stack" onSubmit={e => {
      e.preventDefault();
      const f = e.currentTarget.elements;
      update("rules",rule.key,{enabled:f.enabled.checked,seconds:Number(f.seconds.value)});
    }}>
      <h3>{rule.name}</h3>
      <label className="account-toggle">Принимать отчёты<input type="checkbox" name="enabled" defaultChecked={rule.enabled}/></label>
      <label>Минимум для оценки<select name="seconds" defaultValue={rule.seconds}><option value="60">60 секунд</option><option value="120">120 секунд</option></select></label>
      <button className="secondary" disabled={busy}>Сохранить версию</button>
    </form>)}
    <h3>Повторные идентификаторы</h3>
    <p>Совпадение может означать перепродажу. Для вывода о подмене нужны дополнительные доказательства.</p>
    {db.duplicates.length ? db.duplicates.map(d => <div key={d.deviceId} className="entry">{d.deviceId} · {d.n} объявлений</div>) : <small>Совпадений нет</small>}
    <h3>Изменения правил</h3>
    {db.versions.map(v => <small key={v.id}>{new Date(v.created).toLocaleString("ru-RU")} · {v.model} · {v.enabled ? v.seconds+" с" : "остановлен"}</small>)}
  </section>;
}
