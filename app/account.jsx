import {devices,inspection,laptopAdvice} from "./laptop";
import {TestModel} from "./test-model";
import {Pro,ProfileBanner} from "./pro";
import {Diagnostics} from "./operations"
import {CalibrationConsent} from "./calibration/Consent"
import { Support } from "./trade";
import React, { useState, useSyncExternalStore } from "react";
import {
  ArrowLeft, Bell, Bookmark, Box, CalendarClock,
  ChevronRight, CircleHelp, CreditCard, Heart, LayoutDashboard,
  Mail, Phone, QrCode, Settings2, ShieldCheck, Sparkles,
  Star, Store, TrendingUp, Truck, UserRound, Users,
} from "lucide-react";
import { money } from "./parts";

const initial = {
  balance: 0, transactions: [], reservations: [], reviews: [], rated: [],
  contacts: { phone: "", social: "", address: "" },
  notifications: { orders: true, deals: false, newsletter: false },
  pro: false,
};
const accountEvent = "bytebridge:account";
const memoryAccounts = new Map();
function subscribe(notify) {
  window.addEventListener("storage", notify);
  window.addEventListener(accountEvent, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(accountEvent, notify);
  };
}
function readAccount(key) {
  try { return localStorage.getItem(key) ?? memoryAccounts.get(key) ?? null; }
  catch { return memoryAccounts.get(key) ?? null; }
}
function parseAccount(raw) {
  try {
    const saved = JSON.parse(raw);
    return saved ? { ...initial, ...saved, contacts: { ...initial.contacts, ...saved.contacts }, notifications: { ...initial.notifications, ...saved.notifications } } : initial;
  } catch { return initial; }
}
export function useAccount(userId) {
  const key = "bytebridge.account." + userId;
  const raw = useSyncExternalStore(subscribe, () => readAccount(key), () => null);
  const setData = (update) => {
    if (!userId) return;
    const previous = parseAccount(readAccount(key));
    const value = JSON.stringify(typeof update === "function" ? update(previous) : update);
    try { localStorage.setItem(key, value); }
    catch { memoryAccounts.set(key, value); }
    window.dispatchEvent(new Event(accountEvent));
  };
  return [parseAccount(raw), setData, Boolean(userId)];
}
function Row({ icon: Icon, title, caption, value, onClick }) {
  return <button className="account-row" onClick={onClick}><span className="account-row-icon"><Icon size={20} /></span><span className="account-row-copy"><strong>{title}</strong>{caption && <small>{caption}</small>}</span>{value !== undefined && <span className="account-row-value">{value}</span>}<ChevronRight size={17} /></button>;
}
function Group({ title, children }) {
  return <section className="account-section"><h2>{title}</h2><div className="account-group">{children}</div></section>;
}
const sections = {
  wallet: "BB Кошелёк", installments: "Покупки по графику", qr: "Оплата по QR",
  reservations: "Резерв до покупки", offers: "Бонус за доверие", notifications: "Уведомления и подборки",
  delivery: "Маршрут доставки", tests: "Мои тесты", sales: "Моя статистика", invite: "Позвать своих",
  received: "Рейтинг и доверие", reviews: "Мои отзывы", awaiting: "Ожидают отзыва", contacts: "Контакты и адреса",
  pro: "ByteBridge Pro", help: "Центр поддержки", identity: "Данные профиля",
};
function ProfilePhoto({name,avatar,save,toast}){
  const [loading,setLoading]=React.useState(false);
  async function pick(event){
    const file=event.target.files?.[0];
    event.target.value="";
    if(!file)return;
    if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>12*1024*1024)return toast("Выберите JPG, PNG или WebP до 12 МБ");
    setLoading(true);
    let image;
    try{
      image=await createImageBitmap(file);
      const canvas=document.createElement("canvas");
      canvas.width=canvas.height=256;
      const side=Math.min(image.width,image.height);
      canvas.getContext("2d").drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,256,256);
      const photo=canvas.toDataURL("image/webp",0.86);
      save({avatar:photo});
    }catch{toast("Не удалось открыть фото. Попробуйте другое изображение.")}
    finally{image?.close();setLoading(false)}
  }
  return <label className="account-avatar" title="Добавить или заменить фото">
    {avatar?<img alt="" src={avatar}/>:name.slice(0,2).toUpperCase()}
    <span aria-hidden="true">{loading?"…":"+"}</span>
    <input type="file" aria-label="Добавить или заменить фото профиля" disabled={loading} accept="image/jpeg,image/png,image/webp" onChange={pick}/>
  </label>
}

const testDate=t=>new Date(t).toLocaleString("ru-RU",{dateStyle:"medium",timeStyle:"short"});
function ArchiveCard({report:r,create,dark}){
  const archive=globalThis.bbPages.archive;
  const usable=archive.usable(r);
  const notebook=r.notebook;
  const info=!archive.fresh(r)?"Срок истёк. Для публикации нужен новый тест.":!usable?"Проверка не пройдена. Публикация недоступна.":"Для публикации до "+testDate(r.finished+604800000);
  const metrics=[["Температура",r.peaks?.temp," °C"],["Нагрузка",r.peaks?.load,"%"],["Видеопамять",r.facts?.["VRAM, МиБ"]," МиБ"],["Разрешение",r.values?.dxWidth?r.values.dxWidth+" × "+r.values.dxHeight:null,""],["Ошибки",r.errors,""]];
  return <article className="card">
    <TestModel report={r} dark={dark}/>
    <div className="seller-card-status" data-state={usable?"passed":"warn"}>{!archive.fresh(r)?"Срок истёк":usable?(notebook?"Паспорт готов":"Проверка пройдена"):"Не пройдена"}</div>
    <h3>{r.model||"Проверка"}</h3>
    <div className="bb-saved-test">
      <small>{["","Basic","Standard","Pro"][r.level]} · {Math.round(r.elapsed/60)} мин</small>
      <small>{testDate(r.finished)}</small>
      <span>{info}</span>
      <details><summary>Результаты проверки</summary>
        <small>Локальный отчёт без подписи сервера</small>
        {notebook&&<>
          {notebook.stages.map(s=><div key={s.kind}>{devices[s.kind]} · {s.model}{s.peaks.temp!=null?" · "+s.peaks.temp+" °C":""}</div>)}
          <b>Осмотр продавцом</b>
          {Object.entries(inspection).map(([k,label])=><div key={k}>{label} · {{ok:"Работает",unknown:"Не проверено",issue:"Есть проблема"}[notebook.manual[k]]}</div>)}
          <b>{laptopAdvice(notebook).verdict}</b>
        </>}
        {r.reason&&<p>{r.reason}</p>}
        {metrics.filter(x=>x[1]!=null).map(([label,value,unit])=><div key={label}>{label} · {value}{unit}</div>)}
        {Object.entries(r.facts||{}).filter(([k])=>k!=="VRAM, МиБ").map(([k,v])=><div key={k}>{k} · {v}</div>)}
      </details>
      {usable&&<button className="secondary" onClick={()=>create(r)}>Создать объявление</button>}
    </div>
  </article>
}
function bbMyTests(own,orders,products){
  const entries=(globalThis.bbPages?.archive?.list()||[]).map(report=>({id:report.historyId,report,standalone:true}));
  const linked=new Set(own.filter(p=>p.laptopReport&&!p.invalidSignature).map(p=>p.id.replaceAll("-","")));
  for(const p of own){
    const report=p.hardwareCheck||p.laptopReport;
    if(report&&!p.invalidSignature)entries.push({id:p.id,report,p});
  }
  for(const o of orders){
    const p=products.find(item=>item.id===o.lot);
    const report=o.buyerReport?.summary||o.notebookCheck;
    if(report&&!o.invalidSignature)entries.push({id:o.id,report,p,order:true,comparison:o.buyerReport?.comparison||o.notebookCheck?.comparison});
  }
  return entries.filter(e=>!e.standalone||!linked.has(e.report.notebook?.ticket)).sort((a,b)=>b.report.finished-a.report.finished);
}
function TestCards({tests,open,go,create,dark,ProductCard}){
  if(!tests.length)return <p>{globalThis.bbPages?.pilot?"Запустите тест из объявления или заказа. После передачи отчёта он появится здесь.":"Здесь появятся результаты из тестера, объявлений и заказов."}</p>;
  return <div className="cards test-cards">{tests.map(({id,report:r,p,order,comparison,standalone})=>{
    if(standalone)return <ArchiveCard key={id} report={r} create={create} dark={dark}/>;
    const outcome=order&&comparison&&!r.state?(comparison==="MATCH"?"Экземпляр совпадает":"Совпадение не подтверждено"):
      r.schema==="bb-laptop-basic-1"?"Базовый паспорт · без оценки":r.complete?"Паспорт ноутбука":r.state!=="completed"||r.errors?"Проверка не пройдена":order?
      (comparison==="MATCH"?"Экземпляр совпадает":comparison==="MISMATCH"?"Есть расхождения":"Совпадение не подтверждено"):
      r.imported?"JSON без подтверждения":r.signed?"Подписанный отчёт":"Локальный отчёт";
    const text=[order?"Заказ":"Объявление",["","Basic","Standard","Pro"][r.level],r.elapsed>0?Math.round(r.elapsed/60)+" мин":""].filter(Boolean).join(" · ");
    return <ProductCard key={(order?"order":"lot")+id} p={p||{name:r.model,cat:r.kind}} dark={dark}
      status={order&&comparison!=="MATCH"||r.errors||r.state&&r.state!=="completed"?"warn":"report"} label={outcome}
      onClick={()=>order?go("orders/"+id):open("lot",id)}>
      <h3>{r.model||p?.name||"Проверка оборудования"}</h3>
      <small>{text}</small>
      {r.finished&&<small className="town">{testDate(r.finished)}</small>}
    </ProductCard>
  })}</div>
}

export default function Account({ProductCard,Photo,dark,createFromTest, db, update, products, go, open, save, busy, prefs, toast }) {
  const [view, setView] = useState(()=>{const b=globalThis.bbPages;if(!b?.showTests)return "";b.showTests=false;return "tests"});
  const [data, setData, ready] = useAccount(db.me.id);
  const [amount, setAmount] = useState("1000");
  const [installment, setInstallment] = useState("4000");
  const [selected, setSelected] = useState("");
  const [deposit, setDeposit] = useState("10");
  const [reviewText, setReviewText] = useState("");
  const [reviewStars, setReviewStars] = useState(5);
  const navigate = (next) => { setView(next); window.scrollTo(0, 0); };
  const patch = (change) => setData((previous) => ({ ...previous, ...change }));
  const buyerOrders = db.orders.filter((order) => order.buyer === db.me.id);
  const completed = buyerOrders.filter((order) => order.state === "done");
  const own = db.lots.filter((lot) => lot.seller === db.me.id);
  const myTests=bbMyTests(own,buyerOrders,products);
  const sold = own.filter(lot => db.orders.some(o => o.lot===lot.id && o.state==="done"));
  const profile = db.me.profile;
  const ratingText = profile?.rating?.toLocaleString("ru-RU",{minimumFractionDigits:1, maximumFractionDigits:1});
  const sampleProfile = db.localDemo && !profile;
  const service = profile?.orders ? Math.round(profile.sales * 100 / profile.orders) + "%" : "—";
  const redeemed = buyerOrders.length ? Math.round(completed.length * 100 / buyerOrders.length) + "%" : "—";
  const eligible = products.filter((p) => p.state === "published" && p.seller !== db.me.id);
  const pending = Array.from({ length: 13 }, (_, index) => ({ id: "sample-" + index, name: "Участник сделки " + (index + 1) })).filter((item) => !data.rated.includes(item.id));
  const product = eligible.find((p) => p.id === selected);
  const installmentCents = Math.round(Number(installment) * 100);
  const part = Math.floor(installmentCents / 4);
  const referral = "BB-" + (db.me.id || "FRIEND").replace(/[^a-z0-9]/gi, "").slice(0, 10).toUpperCase();
  if (db.pilot&&!db.me.id) return <p role="status">Загружаем кабинет…</p>;
  if (!db.me.id) return <section className="account-page"><h1>Ваш ByteBridge</h1><p>Войдите, чтобы управлять покупками, объявлениями и профилем.</p><a className="primary" href="/signin-with-chatgpt?return_to=%2F%23profile" target="_top">Войти в профиль</a></section>;
  if (!ready) return <p role="status">Загружаем кабинет…</p>;
  const copy = async (value) => { try { await navigator.clipboard.writeText(value); toast("Скопировано"); } catch { toast(value); } };
  const demoNotice = db.pilot ? null : <p className="account-demo"><ShieldCheck size={15} /> Прототип сервиса. Финансы, брони, отзывы и бонусы демонстрационные. Настройки сохраняются в этом браузере.</p>;
  return <div className="account-page">
    {db.pilot&&!view&&<CalibrationConsent/>}
    {db.pilot&&!view&&<Diagnostics/>}
    <div className="account-toolbar">
      {view ? <button className="link" onClick={() => navigate("")}><ArrowLeft size={17} />В кабинет</button> : <span className="account-eyebrow">ВАШ BYTEBRIDGE</span>}
      <div className="line">{!db.pilot&&<button aria-label="Уведомления профиля" onClick={() => navigate("notifications")}><Bell size={21} /></button>}<button aria-label="Настройки профиля" onClick={() => navigate("identity")}><Settings2 size={21} /></button></div>
    </div>
    {["pro","offers","invite"].includes(view)?<Pro key={view} invite={view==="invite"} referral={referral} copy={copy} bonus={view==="offers"} go={go} interested={data.pro} toggle={()=>patch({pro:!data.pro})}/>:view ? <>
      <h1>{sections[view]}</h1>
      {demoNotice}
      <section className={view==="tests"?"account-tests":"account-detail panel stack"}>
        {view === "wallet" && <>
          <div className="account-wallet account-wallet-large"><span>Демо-баланс кошелька</span><strong>{money(data.balance)}</strong><small>Средства в удержании: 0 ₽</small></div>
          <form className="stack" onSubmit={(event) => {
            event.preventDefault();
            const sum = Number(amount);
            if (!Number.isInteger(sum) || sum < 100 || sum > 100000 || data.balance + sum > 1000000) return toast("Укажите сумму от 100 до 100 000 ₽. Лимит демобаланса — 1 000 000 ₽.");
            setData((previous) => ({ ...previous, balance: previous.balance + sum, transactions: [{ id: crypto.randomUUID(), amount: sum, date: Date.now() }, ...previous.transactions].slice(0, 50) }));
            toast("Демо-баланс пополнен");
          }}><label>Сумма, ₽<input type="number" min="100" max="100000" step="1" required value={amount} onChange={(e) => setAmount(e.target.value)} /></label><button className="primary bb-fund">Пополнить в деморежиме</button></form>
          <h2>Как будет работать эскроу</h2><ol className="account-steps"><li>Покупатель оплачивает заказ, сумма удерживается до завершения сделки.</li><li>Продавец отправляет товар, покупатель сверяет его с паспортом.</li><li>После подтверждения деньги перечисляются продавцу. При споре средства остаются в удержании до решения.</li></ol>
          <h2>История демопополнений</h2>{data.transactions.length ? data.transactions.map((transaction) => <div className="account-record" key={transaction.id}><span>{new Date(transaction.date).toLocaleDateString("ru-RU")}</span><strong>+{money(transaction.amount)}</strong></div>) : <p>Операций пока нет.</p>}
        </>}
        {view === "installments" && <>
          <p>Планируем оплату частями через финансового партнёра. Доступность, условия и итоговую стоимость покажем перед оформлением.</p>
          <label>Цена покупки, ₽<input type="number" min="100" max="1000000" step="1" value={installment} onChange={(e) => setInstallment(e.target.value)} /></label>
          {Number.isInteger(Number(installment)) && Number(installment) >= 100 && Number(installment) <= 1000000 ? <><h2>Пример из четырёх платежей</h2><div className="account-payments">{[0, 1, 2, 3].map((index) => <div key={index}><small>{index ? "Платёж " + (index + 1) : "При покупке"}</small><strong>{money((index === 3 ? installmentCents - part * 3 : part) / 100)}</strong></div>)}</div><p>Расчёт показывает только деление суммы. Финансирование и договор пока не оформляются.</p></> : <p role="status">Введите цену от 100 до 1 000 000 ₽.</p>}
          <button className="secondary" onClick={() => go("orders")}>Мои заказы</button>
        </>}
        {view === "qr" && <>
          <QrCode size={64} className="account-blue" /><h2>Оплата одним сканированием</h2><p>Здесь появится оплата через QR после подключения платёжного провайдера. Сначала вы увидите продавца, номер заказа и сумму, затем подтвердите платёж.</p><button className="secondary" onClick={() => go("orders")}>Выбрать заказ</button>
        </>}
        {view === "reservations" && <>
          <p>Продавец подтверждает срок резерва и сумму предоплаты. Перед платёжным подтверждением покупатель увидит условия возврата и срок действия брони.</p>
          <form className="stack" onSubmit={(event) => {
            event.preventDefault();
            if (!product || !["10", "20", "30"].includes(deposit)) return;
            if (data.reservations.some((r) => r.lot === product.id && r.state !== "cancelled")) return toast("Этот товар уже есть в демобронях");
            const reservation = { id: crypto.randomUUID(), lot: product.id, name: product.name, price: product.price, deposit: Math.round(product.price * Number(deposit) / 100), state: "requested" };
            setData((previous) => ({ ...previous, reservations: [reservation, ...previous.reservations] }));
            toast("Демозаявка на бронь создана");
          }}><label>Товар<select required value={selected} onChange={(e) => setSelected(e.target.value)}><option value="">Выберите объявление</option>{eligible.map((p) => <option value={p.id} key={p.id}>{p.name} · {money(p.price)}</option>)}</select></label><label>Предоплата по согласованию<select value={deposit} onChange={(e) => setDeposit(e.target.value)}><option value="10">10%</option><option value="20">20%</option><option value="30">30%</option></select></label>{product && <strong>Пример предоплаты: {money(Math.round(product.price * Number(deposit) / 100))}</strong>}<button className="primary" disabled={!product}>Создать демозаявку</button></form>
          {data.reservations.map((r) => <article className="account-reservation stack" key={r.id}><strong>{r.name}</strong><span>Предоплата {money(r.deposit)} · {({ requested: "Ожидает согласования", agreed: "Условия согласованы (демо)", cancelled: "Отменена" })[r.state]}</span>{r.state === "requested" && <button className="secondary" onClick={() => patch({ reservations: data.reservations.map((item) => item.id === r.id ? { ...item, state: "agreed" } : item) })}>Посмотреть подтверждение продавца · Демо</button>}{r.state !== "cancelled" && <button className="link" onClick={() => patch({ reservations: data.reservations.map((item) => item.id === r.id ? { ...item, state: "cancelled" } : item) })}>Отменить демобронь</button>}<small>Товар фактически не резервируется, предоплата не списывается.</small></article>)}
        </>}
        {view === "notifications" && <>
          <h2>Только то, что вам интересно</h2>{[["orders", "Изменения заказов и броней"], ["deals", "Акции для покупателей и продавцов"], ["newsletter", "Подборки железа и новости"]].map(([key, title]) => <label className="account-toggle" key={key}><span>{title}</span><input type="checkbox" checked={data.notifications[key]} onChange={(e) => patch({ notifications: { ...data.notifications, [key]: e.target.checked } })} /></label>)}<p>Предпочтения сохранены в браузере. Отправка писем, звонков и push-уведомлений пока не подключена.</p>
        </>}
        {view === "delivery" && <><Truck size={42} className="account-blue" /><h2>От продавца до вашего ПК</h2><p>После подключения доставки здесь будут посылки, трек-номера, сроки и пункты получения. Сейчас статус тестовых заказов можно посмотреть в покупках.</p><button className="primary" onClick={() => go("orders")}>Перейти к заказам</button></>}
        {view === "tests" && <TestCards tests={myTests} open={open} go={go} create={createFromTest} dark={dark} ProductCard={ProductCard}/>}
        {view === "sales" && <><div className="account-stat-grid"><div><strong>{sold.length}</strong><span>Продано товаров</span></div><div><strong>{own.filter((p) => p.state === "published").length}</strong><span>Активных объявлений</span></div><div><strong>{money(sold.reduce((sum, p) => sum + p.price, 0))}</strong><span>Объём тестовых продаж</span></div></div><p>Счётчики рассчитаны по объявлениям этого профиля. Фактических денежных поступлений ещё нет.</p><button className="primary" onClick={() => go("seller")}>Мои объявления</button></>}
        {view === "received" && !sampleProfile && <>
          <h2>{db.me.badge}</h2><p>Средняя оценка · {ratingText || "Пока нет отзывов"}</p>
          <p>Успешные сделки · {profile?.sales || 0} из {profile?.orders || 0} · Споры {profile?.disputePercent || 0}% · Подтверждённые подмены {profile?.swaps || 0}</p>
          {profile?.reviews.map((r,i) => <article key={i} className="entry"><b>{r.stars} из 5</b><p>{r.body}</p></article>)}
        </>}
        {view === "received" && sampleProfile && <>
          <h2>5,0 <span className="account-stars">★★★★★</span></h2>
          <p>Пример рейтинга по четырём отзывам. После запуска отзывов здесь будут оценки участников завершённых сделок.</p>
          {["Описание совпало с товаром", "Бережная упаковка", "Быстрая связь", "Помощь с совместимостью"].map((text, index) => <article className="account-reservation stack" key={text}><strong>Участник {index + 1} · Демопример</strong><span className="account-stars">★★★★★</span><p>{text}</p></article>)}
          <h2>Показатели профиля</h2><p>Качество сервиса планируем рассчитывать по выполнению договорённостей и обработке заказов. Долю выкупа — по завершённым покупкам среди оформленных заказов. Сейчас оба показателя 100% демонстрационные.</p>
        </>}
        {view === "reviews" && <><p>10 оставленных отзывов — пример заполненного кабинета. Новые демоотзывы сохраняются ниже.</p>{data.reviews.map((r) => <article className="account-reservation stack" key={r.id}><strong>{r.name}</strong><span className="account-stars">{"★".repeat(r.stars)}{"☆".repeat(5 - r.stars)}</span><p>{r.text}</p><small>Демоотзыв · Видно только в этом браузере</small></article>)}{data.reviews.length === 0 && <p>Вы ещё не добавили демоотзывов.</p>}<button className="primary" onClick={() => navigate("awaiting")}>Оценить участника сделки</button></>}
        {view === "awaiting" && <>
          <p>Пример списка участников, которых можно оценить после сделки.</p>
          {pending.length ? <form className="stack" onSubmit={(e) => {
            e.preventDefault();
            const target = new FormData(e.currentTarget).get("participant");
            const person = pending.find((item) => item.id === target);
            if (!person || !reviewText.trim()) return;
            setData((previous) => ({ ...previous, rated: [...previous.rated, person.id], reviews: [{ id: crypto.randomUUID(), name: person.name, stars: reviewStars, text: reviewText.trim() }, ...previous.reviews] }));
            setReviewText(""); toast("Демоотзыв сохранён");
          }}><label>Кого оценить<select name="participant">{pending.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label><label>Оценка<select value={reviewStars} onChange={(e) => setReviewStars(Number(e.target.value))}>{[5, 4, 3, 2, 1].map((stars) => <option key={stars} value={stars}>{stars} из 5</option>)}</select></label><label>Ваш отзыв<textarea required maxLength={1000} value={reviewText} onChange={(e) => setReviewText(e.target.value)} /></label><button className="primary">Сохранить демоотзыв</button></form> : <p>Все участники получили оценку.</p>}
        </>}
        {view === "contacts" && <form className="stack" onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); patch({ contacts: { phone: form.get("phone"), social: form.get("social"), address: form.get("address") } }); toast("Контакты сохранены в браузере"); }}><label>Телефон<input type="tel" name="phone" maxLength={30} defaultValue={data.contacts.phone} autoComplete="tel" /></label><p>Номер не подтверждён. Проверка по SMS и звонки появятся после подключения сервиса.</p><label>Соцсеть или ник<input name="social" maxLength={100} defaultValue={data.contacts.social} placeholder="@username" /></label><label>Адрес или пункт выдачи<input name="address" maxLength={200} defaultValue={data.contacts.address} autoComplete="street-address" /></label><button className="primary">Сохранить контакты</button></form>}
        {view === "help" && db.pilot && <>
          <h2>Сообщить о проблеме</h2>
          <p>Укажите, на каком шаге возникла ошибка, что вы ожидали и что увидели. Для диагностики добавьте модель устройства, версию тестера и текст ошибки. Не присылайте ключи проверки, серийные номера, личные данные или файлы отчётов.</p>
          <p>Ответ команды появится здесь после обновления страницы.</p>
        </>}
        {view === "help" && <Support db={db} update={update} busy={busy} />}
        {view === "help" && !db.pilot && <><h2>Поможем разобраться</h2>{[["Как проверить железо?", "Откройте цифровой паспорт в карточке товара. У примеров есть метка «Демо». В серверной версии отдельная страница показывает результаты стенда и статус подписи."], ["Как работает бронь?", "Согласуйте сумму и срок с продавцом. В кабинете доступен пример заявки без фактического резервирования и списаний."], ["Что делать при споре?", "В тестовом заказе можно подтвердить получение и запустить проверку. При несовпадении создаётся тестовый спор."]].map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}<button className="secondary" onClick={() => go("gpu-guide")}>Гайд по сборке</button><button className="link" onClick={() => go("about")}>Как устроен ByteBridge</button></>}
        {view === "identity" && <>
          <h2>{db.me.name}</h2><dl className="account-identity"><div><dt>Идентификатор</dt><dd>{db.me.id}</dd></div><div><dt>Дата регистрации</dt><dd>{db.me.registeredAt ? new Date(db.me.registeredAt).toLocaleDateString("ru-RU") : "Не сохранена для старого профиля"}</dd></div><div><dt>Покупок в тестовом сервисе</dt><dd>{buyerOrders.length}</dd></div><div><dt>Завершено покупок</dt><dd>{completed.length}</dd></div><div><dt>Полученные отзывы</dt><dd>{sampleProfile ? "4 · Демопример" : profile?.reviews.length || 0}</dd></div>{!db.pilot&&<><div><dt>Телефон</dt><dd>{data.contacts.phone ? "Указан, не подтверждён" : "Не указан"}</dd></div><div><dt>Документы</dt><dd>Не подтверждены</dd></div></>}</dl>{!db.pilot&&<p>Проверка телефона и документов появится после подключения провайдера верификации. Загружать документы сейчас не требуется.</p>}
          <form className="stack" onSubmit={async (e) => { e.preventDefault(); await save({ name: new FormData(e.currentTarget).get("profileName") }, "Имя обновлено"); }}><label>Имя профиля<input required name="profileName" key={db.me.name} defaultValue={db.me.name} maxLength={60} /></label><button className="primary" disabled={busy}>Сохранить имя</button></form>
          <button className="secondary" disabled={busy} onClick={() => save({ dark: !prefs.dark })}>Тема: {prefs.dark ? "тёмная" : "светлая"} · Сменить</button>
          {!db.pilot&&<button className="link" onClick={() => navigate("contacts")}>Мои контакты</button>}
          <a href="/signout-with-chatgpt?return_to=/" target="_top" className="link">Выйти из профиля</a>
        </>}
      </section>
    </> : <>
      <section className="account-hero">
        <div className="bb-person">
          <ProfilePhoto name={db.me.name||"BB"} avatar={data.avatar} save={change=>{
            patch(change);
            if(parseAccount(readAccount("bytebridge.account."+db.me.id)).avatar!==change.avatar)toast("Не хватает места в браузере для фото");
          }} toast={toast}/>
          <button className="account-person" onClick={()=>navigate("identity")}><span><small>Личный кабинет</small><h1>{db.me.name || "Мой профиль"}</h1></span><ChevronRight size={22} /></button></div>
        {!sampleProfile ? <><div className="account-reputation">
          <button onClick={()=>navigate("received")}><strong>{ratingText || "—"} <span className="account-stars">★</span></strong><span>Отзывов · {profile?.reviews.length || 0}</span></button>
          <button onClick={()=>navigate("received")}><strong>{service}</strong><span>Успешные продажи</span></button>
          <button onClick={()=>go("orders")}><strong>{redeemed}</strong><span>Доля выкупа</span></button>
        </div><small className="account-metrics-note">{db.me.badge} · По завершённым тестовым сделкам</small></> : <>
        <div className="account-reputation">
          <button onClick={() => navigate("received")}><strong>5,0 <span className="account-stars" aria-label="5 из 5">★★★★★</span></strong><span>4 отзыва</span></button>
          <button onClick={() => navigate("help")}><strong>100% <span className="account-meter" /></strong><span>Качество сервиса</span></button>
          <button onClick={() => navigate("sales")}><strong>100%</strong><span>Доля выкупа</span></button>
        </div><small className="account-metrics-note">Демонстрационные показатели профиля</small></>}
      </section>
      {!db.pilot&&<ProfileBanner bonus onClick={()=>navigate("offers")}/>}
      {db.pilot?<p className="account-demo"><ShieldCheck size={15}/>В бете проверяем объявления и сверку устройств. Не переводите деньги и не отправляйте товары. <button className="link" onClick={()=>navigate("help")}>Сообщить о проблеме</button></p>:demoNotice}
      <div className="account-columns">
        <div className="account-column">
          {!db.pilot&&<section className="account-section"><h2>Деньги под контролем</h2><div className="account-wallet"><button className="account-wallet-value" onClick={() => navigate("wallet")}><small>BB Кошелёк · Демо</small><strong>{money(data.balance)}</strong><span>В удержании: 0 ₽ · 0 байт-баксов</span></button><button className="primary" onClick={() => navigate("wallet")}>Пополнить</button></div><div className="account-shortcuts"><button onClick={() => navigate("installments")}><CreditCard /><strong>Покупки по графику</strong><small>Оплата частями</small></button><button onClick={() => navigate("qr")}><QrCode /><strong>Оплата по QR</strong><small>Быстро и понятно</small></button></div></section>}
          <Group title={db.pilot?"Покупки":"Покупки и резервы"}><Row icon={Bell} title="Подписки" caption="Новые объявления продавцов" value={db.subscriptions?.length||0} onClick={()=>go("subscriptions")}/><Row icon={Box} title="Мои покупки" value={buyerOrders.length} onClick={() => go("orders")} />{!db.pilot&&<Row icon={CalendarClock} title="Резерв до покупки" caption="Предоплата по согласованию" value={data.reservations.filter((r) => r.state !== "cancelled").length} onClick={() => navigate("reservations")} />}<Row icon={Bookmark} title="Сохранённые сборки" value={(prefs.savedBuilds || []).length} onClick={() => go("saved-builds")} /><Row icon={Heart} title="Избранное" onClick={() => go("fav")} /></Group>
          {db.localDemo ? <Group title="Репутация"><Row icon={Star} title="Мои впечатления" caption="Оставленные отзывы" value={10 + data.reviews.length} onClick={() => navigate("reviews")} /><Row icon={Users} title="Время оценить" caption="Участники, ожидающие отзыва · Демо" value={pending.length} onClick={() => navigate("awaiting")} /></Group> : <Group title="Репутация"><Row icon={Star} title="Отзывы обо мне" value={profile?.reviews.length || 0} onClick={()=>navigate("received")} /><Row icon={Users} title="Оценить продавца" value={completed.filter(o=>!o.reviewed && db.lots.some(p=>p.id===o.lot)).length} onClick={()=>go("orders")} /></Group>}
          <Group title="Профиль и связь"><Row icon={UserRound} title="Данные профиля" caption="Данные, покупки и подтверждения" onClick={() => navigate("identity")} />{!db.pilot&&<Row icon={Phone} title="Контакты и адреса" caption="Телефон, звонки, соцсети" onClick={() => navigate("contacts")} />}{!db.pilot&&<Row icon={Mail} title="Уведомления и подборки" onClick={() => navigate("notifications")} />}</Group>
        </div>
        <div className="account-column">
          <Group title="Мастерская продавца"><Row icon={LayoutDashboard} title="Мои объявления" value={own.length} onClick={() => go("seller")} /><Row icon={ShieldCheck} title="Мои тесты" value={myTests.length} onClick={() => navigate("tests")} />{!db.pilot&&<Row icon={Sparkles} title="Бонус за доверие" caption="Предложения для обеих сторон" onClick={() => navigate("offers")} />}{!db.pilot&&<Row icon={Truck} title="Маршрут доставки" onClick={() => navigate("delivery")} />}<Row icon={TrendingUp} title="Моя статистика" caption="Продажи и активные товары" onClick={() => navigate("sales")} /></Group>
          {!db.pilot&&<ProfileBanner invite onClick={()=>navigate("invite")}/>}
          {eligible.length>0&&<section className="account-section">
            <h2>Может пригодиться</h2>
            <div className="bb-mini-lots">{eligible.slice(0,3).map(p=>
              <button key={p.id} onClick={()=>open("lot",p.id)}>
                <span aria-hidden="true"><Photo p={p} dark={dark}/></span>
                <strong>{money(p.price)}</strong>
                <b>{p.name}</b>
                <small>{p.city}</small>
              </button>)}
            </div>
          </section>}
          {!db.pilot&&<ProfileBanner onClick={()=>navigate("pro")}/>}
          <Group title="Рядом, когда нужно"><Row icon={CircleHelp} title={db.pilot?"Обратная связь и поддержка":"Центр поддержки"} onClick={() => navigate("help")} /><Row icon={Store} title="Журнал и инструкции" onClick={() => go("hub")} />{db.me.admin && <Row icon={ShieldCheck} title="Управление площадкой" onClick={() => go("admin")} />}</Group>
        </div>
      </div>
    </>}
  </div>;
}
