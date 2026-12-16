import {Diagnostics} from "./operations"
import {CalibrationConsent} from "./calibration/Consent"
import { Support } from "./trade";
import React, { useState, useSyncExternalStore } from "react";
import {
  ArrowLeft, ArrowUpRight, Bell, Bookmark, Box, CalendarClock,
  ChevronRight, CircleHelp, CreditCard, Gift, Heart, LayoutDashboard,
  Mail, Megaphone, Phone, QrCode, Settings2, ShieldCheck, Sparkles,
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

function bbArchiveRows(r,render,create){
  const archive=globalThis.bbPages.archive;
  const duration=Math.round(r.elapsed/60);
  const title=[r.model||"Проверка",["","Basic","Standard","Pro"][r.level],duration+" мин"].join(" · ");
  const date=t=>new Date(t).toLocaleString("ru-RU",{dateStyle:"medium",timeStyle:"short"});
  const info=!archive.fresh(r)?"Срок истёк. Для публикации нужен новый тест.":!archive.usable(r)?"Проверка не пройдена. Публикация недоступна.":"Для публикации до "+date(r.finished+604800000);
  const el=(type,props,...children)=>render(type,{...props,children:children.length===1?children[0]:children});
  const metrics=[["Температура",r.peaks.temp," °C"],["Нагрузка",r.peaks.load,"%"],["Видеопамять",r.facts["VRAM, МиБ"]," МиБ"],["Разрешение",r.values.dxWidth?r.values.dxWidth+" × "+r.values.dxHeight:null,""],["Ошибки",r.errors,""]];
  return render("section",{className:"bb-saved-test",children:[
    el("strong",{},title),el("small",{},date(r.finished)+" · Локальный отчёт без подписи сервера"),
    el("span",{},info),
    el("details",{},el("summary",{},"Результаты проверки"),
      r.reason&&el("p",{},r.reason),
      ...metrics.filter(x=>x[1]!=null).map(([label,value,unit])=>el("div",{},label+" · "+value+unit)),
      ...Object.entries(r.facts).filter(([k])=>k!=="VRAM, МиБ").map(([k,v])=>el("div",{},k+" · "+v))),
    archive.usable(r)&&el("button",{className:"secondary",onClick:()=>create(r)},"Создать объявление")
  ]},r.historyId);
}
function bbMyTests(own,orders){
  const entries=[];for(const report of globalThis.bbPages?.archive?.list()||[])entries.push({id:report.historyId,report,standalone:true});
  for(const p of own){
    if(p.hardwareCheck&&!p.invalidSignature)entries.push({id:p.id,report:p.hardwareCheck,order:false});
  }
  for(const o of orders){
    if(o.buyerReport?.summary&&!o.invalidSignature)entries.push({id:o.id,report:o.buyerReport.summary,order:true,comparison:o.buyerReport.comparison});
  }
  return entries.sort((a,b)=>b.report.finished-a.report.finished);
}
function bbTestRows(tests,open,go,render,Row,icon,create){
  if(!tests.length)return render("p",{children:"Здесь появятся результаты проверок из ваших объявлений и заказов."});
  return render("div",{className:"account-group",children:tests.map(({id,report:r,order,comparison,standalone})=>{if(standalone)return bbArchiveRows(r,render,create);
    const stamp=new Date(r.finished);
    const date=Number.isFinite(stamp.getTime())?stamp.toLocaleString("ru-RU",{dateStyle:"medium",timeStyle:"short"}):"";
    const outcome=r.state!=="completed"||r.errors?"Проверка не пройдена":order?
      (comparison==="MATCH"?"Экземпляр совпадает":comparison==="MISMATCH"?"Есть расхождения":"Совпадение не подтверждено"):
      r.imported?"JSON без подтверждения":r.signed?"Подписанный отчёт":"Локальный отчёт";
    const text=[order?"Заказ":"Объявление",date,["","Basic","Standard","Pro"][r.level],r.elapsed>0?Math.round(r.elapsed/60)+" мин":"",outcome].filter(Boolean).join(" · ");
    return render(Row,{icon,title:r.model||"Проверка оборудования",caption:text,onClick:()=>order?go("orders/"+id):open("lot",id)},(order?"order":"lot")+id);
  })});
}

export default function Account({createFromTest, db, update, products, go, open, save, busy, prefs, toast }) {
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
  const myTests=bbMyTests(own,buyerOrders);
  const sold = own.filter(lot => db.orders.some(o => o.lot===lot.id && o.state==="done"));
  const profile = db.me.profile;
  const ratingText = profile?.rating?.toLocaleString("ru-RU",{minimumFractionDigits:1, maximumFractionDigits:1});
  const sampleProfile = db.localDemo && !profile;
  const service = profile ? Math.round(profile.sales * 100 / profile.orders) + "%" : "—";
  const redeemed = buyerOrders.length ? Math.round(completed.length * 100 / buyerOrders.length) + "%" : "—";
  const eligible = products.filter((p) => p.state === "published" && p.seller !== db.me.id);
  const pending = Array.from({ length: 13 }, (_, index) => ({ id: "sample-" + index, name: "Участник сделки " + (index + 1) })).filter((item) => !data.rated.includes(item.id));
  const product = eligible.find((p) => p.id === selected);
  const installmentCents = Math.round(Number(installment) * 100);
  const part = Math.floor(installmentCents / 4);
  const referral = "BB-" + (db.me.id || "FRIEND").replace(/[^a-z0-9]/gi, "").slice(0, 10).toUpperCase();
  if (!db.me.id) return <section className="account-page"><h1>Ваш ByteBridge</h1><p>Войдите, чтобы управлять покупками, объявлениями и профилем.</p><a className="primary" href="/signin-with-chatgpt?return_to=%2F%23profile" target="_top">Войти в профиль</a></section>;
  if (!ready) return <p role="status">Загружаем кабинет…</p>;
  const copy = async (value) => { try { await navigator.clipboard.writeText(value); toast("Скопировано"); } catch { toast(value); } };
  const demoNotice = <p className="account-demo"><ShieldCheck size={15} /> Прототип сервиса. Финансы, брони, отзывы и бонусы демонстрационные. Настройки сохраняются в этом браузере.</p>;
  return <div className="account-page">
    {db.pilot&&!view&&<CalibrationConsent/>}
    {db.pilot&&!view&&<Diagnostics/>}
    <div className="account-toolbar">
      {view ? <button className="link" onClick={() => navigate("")}><ArrowLeft size={17} />В кабинет</button> : <span className="account-eyebrow">ВАШ BYTEBRIDGE</span>}
      <div className="line"><button aria-label="Уведомления профиля" onClick={() => navigate("notifications")}><Bell size={21} /></button><button aria-label="Настройки профиля" onClick={() => navigate("identity")}><Settings2 size={21} /></button></div>
    </div>
    {view ? <>
      <h1>{sections[view]}</h1>
      {demoNotice}
      <section className="account-detail panel stack">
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
        {view === "offers" && <>
          <span className="account-eyebrow">АКЦИЯ «ВЫГОДНО ОБОИМ»</span><h2>Удачная сделка. Два бонуса.</h2><div className="account-bonus-pair"><div><Users /><strong>300 байт-баксов</strong><span>Покупателю на следующую доставку</span></div><div><Megaphone /><strong>300 байт-баксов</strong><span>Продавцу на продвижение</span></div></div><p>Планируем начислять бонусы обеим сторонам после получения товара и подтверждения совпадения с паспортом. Одна сделка — одно начисление для каждой стороны.</p><p>Предлагаемые условия: 1 байт-бакс = 1 ₽ скидки, срок 30 дней, оплата бонусами до 50% стоимости доставки или продвижения. Бонусы нельзя вывести или использовать как предоплату за товар. Акция начнёт действовать после запуска этих услуг.</p><div className="line flex"><button className="primary" onClick={() => go("catalog")}>Найти комплектующее</button><button className="secondary" onClick={() => go("sell")}>Выставить своё</button></div>
        </>}
        {view === "notifications" && <>
          <h2>Только то, что вам интересно</h2>{[["orders", "Изменения заказов и броней"], ["deals", "Акции для покупателей и продавцов"], ["newsletter", "Подборки железа и новости"]].map(([key, title]) => <label className="account-toggle" key={key}><span>{title}</span><input type="checkbox" checked={data.notifications[key]} onChange={(e) => patch({ notifications: { ...data.notifications, [key]: e.target.checked } })} /></label>)}<p>Предпочтения сохранены в браузере. Отправка писем, звонков и push-уведомлений пока не подключена.</p>
        </>}
        {view === "delivery" && <><Truck size={42} className="account-blue" /><h2>От продавца до вашего ПК</h2><p>После подключения доставки здесь будут посылки, трек-номера, сроки и пункты получения. Сейчас статус тестовых заказов можно посмотреть в покупках.</p><button className="primary" onClick={() => go("orders")}>Перейти к заказам</button></>}
        {view === "tests" && bbTestRows(myTests,open,go,(type,props,key)=>React.createElement(type,{...props,key}),Row,ShieldCheck,createFromTest)}
        {view === "sales" && <><div className="account-stat-grid"><div><strong>{sold.length}</strong><span>Продано товаров</span></div><div><strong>{own.filter((p) => p.state === "published").length}</strong><span>Активных объявлений</span></div><div><strong>{money(sold.reduce((sum, p) => sum + p.price, 0))}</strong><span>Объём тестовых продаж</span></div></div><p>Счётчики рассчитаны по объявлениям этого профиля. Фактических денежных поступлений ещё нет.</p><button className="primary" onClick={() => go("seller")}>Мои объявления</button></>}
        {view === "invite" && <><Gift size={42} className="account-blue" /><h2>Соберите свою команду</h2><p>Пригласите друга в ByteBridge. Планируем начислить каждому 200 байт-баксов после первой подтверждённой сделки друга. Запуск и правила программы будут объявлены отдельно.</p><div className="account-record"><code>{referral}</code><button className="secondary" onClick={() => copy(referral)}>Скопировать код</button></div><p>Демонстрационный код. Учёт приглашений пока не подключён.</p></>}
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
        {view === "pro" && <><span className="account-eyebrow">BYTEBRIDGE PRO</span><h2>Больше железа. Больше возможностей.</h2><ul className="account-steps"><li>Пакетная загрузка объявлений и управление остатками.</li><li>Сводная аналитика продаж и продвижения.</li><li>Командный доступ для магазина или мастерской.</li></ul><p>Планируемая цена — 1 000 ₽ в месяц. Комиссия за продажу на старте — 0%.</p><button className="primary" onClick={() => patch({ pro: !data.pro })}>{data.pro ? "Интерес отмечен · Отменить" : "Мне интересен Pro"}</button><small>Выбор сохраняется локально. Подписка и рассылка не оформляются.</small></>}
        {view === "help" && <Support db={db} update={update} busy={busy} />}
        {view === "help" && <><h2>Поможем разобраться</h2>{[["Как проверить железо?", "Откройте цифровой паспорт в карточке товара. У примеров есть метка «Демо». В серверной версии отдельная страница показывает результаты стенда и статус подписи."], ["Как работает бронь?", "Согласуйте сумму и срок с продавцом. В кабинете доступен пример заявки без фактического резервирования и списаний."], ["Что делать при споре?", "В тестовом заказе можно подтвердить получение и запустить проверку. При несовпадении создаётся тестовый спор."]].map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}<button className="secondary" onClick={() => go("gpu-guide")}>Гайд по сборке</button><button className="link" onClick={() => go("about")}>Как устроен ByteBridge</button></>}
        {view === "identity" && <>
          <h2>{db.me.name}</h2><dl className="account-identity"><div><dt>Идентификатор</dt><dd>{db.me.id}</dd></div><div><dt>Дата регистрации</dt><dd>{db.me.registeredAt ? new Date(db.me.registeredAt).toLocaleDateString("ru-RU") : "Не сохранена для старого профиля"}</dd></div><div><dt>Покупок в тестовом сервисе</dt><dd>{buyerOrders.length}</dd></div><div><dt>Завершено покупок</dt><dd>{completed.length}</dd></div><div><dt>Полученные отзывы</dt><dd>{sampleProfile ? "4 · Демопример" : profile?.reviews.length || 0}</dd></div><div><dt>Телефон</dt><dd>{data.contacts.phone ? "Указан, не подтверждён" : "Не указан"}</dd></div><div><dt>Документы</dt><dd>Не подтверждены</dd></div></dl><p>Проверка телефона и документов появится после подключения провайдера верификации. Загружать документы сейчас не требуется.</p>
          <form className="stack" onSubmit={async (e) => { e.preventDefault(); await save({ name: new FormData(e.currentTarget).get("profileName") }, "Имя обновлено"); }}><label>Имя профиля<input required name="profileName" key={db.me.name} defaultValue={db.me.name} maxLength={60} /></label><button className="primary" disabled={busy}>Сохранить имя</button></form>
          <button className="secondary" disabled={busy} onClick={() => save({ dark: !prefs.dark })}>Тема: {prefs.dark ? "тёмная" : "светлая"} · Сменить</button>
          <button className="link" onClick={() => navigate("contacts")}>Мои контакты</button>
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
      <button className="account-campaign" onClick={() => navigate("offers")}><span><small>ВЫГОДНО ОБОИМ</small><strong>Хорошая сделка<br />сближает.</strong><span>По 300 байт-баксов покупателю и продавцу</span><em>Посмотреть условия <ArrowUpRight size={16} /></em></span><span className="account-campaign-art" aria-hidden="true"><Gift size={64} /><span>+300</span><span>+300</span></span></button>
      {demoNotice}
      <div className="account-columns">
        <div className="account-column">
          <section className="account-section"><h2>Деньги под контролем</h2><div className="account-wallet"><button className="account-wallet-value" onClick={() => navigate("wallet")}><small>BB Кошелёк · Демо</small><strong>{money(data.balance)}</strong><span>В удержании: 0 ₽ · 0 байт-баксов</span></button><button className="primary" onClick={() => navigate("wallet")}>Пополнить</button></div><div className="account-shortcuts"><button onClick={() => navigate("installments")}><CreditCard /><strong>Покупки по графику</strong><small>Оплата частями</small></button><button onClick={() => navigate("qr")}><QrCode /><strong>Оплата по QR</strong><small>Быстро и понятно</small></button></div></section>
          <Group title="Покупки и резервы"><Row icon={Bell} title="Подписки" caption="Новые объявления продавцов" value={db.subscriptions?.length||0} onClick={()=>go("subscriptions")}/><Row icon={Box} title="Мои покупки" value={buyerOrders.length} onClick={() => go("orders")} /><Row icon={CalendarClock} title="Резерв до покупки" caption="Предоплата по согласованию" value={data.reservations.filter((r) => r.state !== "cancelled").length} onClick={() => navigate("reservations")} /><Row icon={Bookmark} title="Сохранённые сборки" value={(prefs.savedBuilds || []).length} onClick={() => go("saved-builds")} /><Row icon={Heart} title="Избранное" onClick={() => go("fav")} /></Group>
          {db.localDemo ? <Group title="Репутация"><Row icon={Star} title="Мои впечатления" caption="Оставленные отзывы" value={10 + data.reviews.length} onClick={() => navigate("reviews")} /><Row icon={Users} title="Время оценить" caption="Участники, ожидающие отзыва · Демо" value={pending.length} onClick={() => navigate("awaiting")} /></Group> : <Group title="Репутация"><Row icon={Star} title="Отзывы обо мне" value={profile?.reviews.length || 0} onClick={()=>navigate("received")} /><Row icon={Users} title="Оценить продавца" value={completed.filter(o=>!o.reviewed && db.lots.some(p=>p.id===o.lot)).length} onClick={()=>go("orders")} /></Group>}
          <Group title="Профиль и связь"><Row icon={UserRound} title="Данные профиля" caption="Данные, покупки и подтверждения" onClick={() => navigate("identity")} /><Row icon={Phone} title="Контакты и адреса" caption="Телефон, звонки, соцсети" onClick={() => navigate("contacts")} /><Row icon={Mail} title="Уведомления и подборки" onClick={() => navigate("notifications")} /></Group>
        </div>
        <div className="account-column">
          <Group title="Мастерская продавца"><Row icon={LayoutDashboard} title="Мои объявления" value={own.length} onClick={() => go("seller")} /><Row icon={ShieldCheck} title="Мои тесты" value={myTests.length} onClick={() => navigate("tests")} /><Row icon={Sparkles} title="Бонус за доверие" caption="Предложения для обеих сторон" onClick={() => navigate("offers")} /><Row icon={Truck} title="Маршрут доставки" onClick={() => navigate("delivery")} /><Row icon={TrendingUp} title="Моя статистика" caption="Продажи и активные товары" onClick={() => navigate("sales")} /></Group>
          <button className="account-invite" onClick={() => navigate("invite")}><Gift /><span><strong>Позвать своих</strong><small>Бонусы за друзей и их первые сделки</small></span><ChevronRight size={19} /></button>
          <section className="account-section"><h2>Может пригодиться</h2><div className="account-group">{eligible.slice(0, 3).map((p) => <button className="account-recommendation" key={p.id} onClick={() => open("lot", p.id)}><span><strong>{p.name}</strong><small>{money(p.price)} · {p.city}</small></span><ChevronRight size={18} /></button>)}</div></section>
          <button className="account-pro" onClick={() => navigate("pro")}><span className="account-pro-label">BB PRO</span><strong>Работайте масштабнее.</strong><span>Для магазинов, мастеров и команд <ArrowUpRight size={16} /></span></button>
          <Group title="Рядом, когда нужно"><Row icon={CircleHelp} title="Центр поддержки" onClick={() => navigate("help")} /><Row icon={Store} title="Журнал и инструкции" onClick={() => go("hub")} />{db.me.admin && <Row icon={ShieldCheck} title="Управление площадкой" onClick={() => go("admin")} />}</Group>
        </div>
      </div>
    </>}
  </div>;
}
