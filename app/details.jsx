import {useAccount} from "./account";
import {Gallery} from "./gallery";
import { exampleCard } from "./passport-example.js";
import { usesTester, TesterCard, LaunchButtons } from "./tester";
import { PassportLink, TestConnection, ReportFacts } from "./hardware";
import { MessageForm } from "./trade";
import React, { useState } from "react";
import {
  Heart,
  Box,
  Link2,
  Search,
  ShoppingCart,
  ChevronRight,
} from "lucide-react";
import { passportId } from "./passport";
import { PassportFace } from "./passport-face";
import { cats, money, slots } from "./parts";
export function Passport({ p, toast }) {
  if(p.hardwareCheck)return <TesterCard p={p} toast={toast}/>;
  if(p.seller==="demo"&&p.id==="gpu0")return <TesterCard p={p} example={exampleCard()} toast={toast}/>;
  return <PassportFace p={p} toast={toast}/>;
}
async function copy(s, toast) {
  try {
    await navigator.clipboard.writeText(s);
    toast("Скопировано");
  } catch {
    toast(s);
  }
}
function Installments({price}){
  const [term,choose]=useState(2)
  if(!Number.isFinite(price)||price<=0)return null
  return <section className="bb-installments" aria-label="Расчёт платежа">
    <div>Купить частями <small>Демо</small></div>
    <div role="group" aria-label="Срок в месяцах">
      {[2,4,6,12].map(n=><button key={n} aria-pressed={term===n} onClick={()=>choose(n)}>{n} мес.</button>)}
    </div>
    <output aria-live="polite">{price%term?"≈ ":""}{money(Math.round(price/term))} в месяц</output>
    <p>Пример без комиссий. Оплата частями пока недоступна.</p>
  </section>
}
export function Detail({
  go,
  posting,
  p,
  Photo,
  db,
  me,
  update,
  edit,
  inCart,
  addToCart,
  checkout,
  add,
  love,
  liked,
  toast,
  status,
  busy,
}) {

  const [contact, setContact] = useState(null);
  const mine = me.id === p.seller;
  const tester=usesTester(p.cat) && mine && p.state==="draft";
  const demo = p.seller === "demo";
  const canBuy = !(db.pilot&&demo) && p.state === "published" && !mine && !p.invalidSignature;
  return (
    <>
      <div className="row flex itemhead">
        <h1>{p.name}</h1>
        {(p.hardwareCheck||p.state!=="draft")&&<button className="link bb-pass-jump" onClick={e=>{
          const target=e.currentTarget.closest(".itemhead").nextElementSibling.querySelector(".rightcol")
          target.focus({preventScroll:true})
          target.scrollIntoView({block:"start"})
        }}>К паспорту ↓</button>}
        <button className="link" onClick={() => copy(location.href, toast)}>
          <Link2 size={18} />
          Скопировать ссылку
        </button>
      </div>
      <div className="detail product-detail">
        <div className="leftcol">
          <Gallery key={p.id} p={p} Photo={Photo}/>
          <section className="buybox">
            <div className="bb-price">
              <strong>{money(p.price)}</strong>
              {p.state === "published" && <button className="bb-heart" aria-pressed={liked} aria-label={liked?"Убрать из избранного":"В избранное"} onClick={love}>
                <Heart size={25} fill={liked?"currentColor":"none"}/>
              </button>}
            </div>
            <div className="bb-availability">{status} · {p.city}</div>
            {posting && mine && p.state==="ready" && <ModelReview p={p} busy={busy} update={update}/>}
            {mine && ["draft","ready","published","hidden"].includes(p.state) && <button className="secondary" onClick={edit}>Изменить объявление</button>}
            {mine&&db.localDemo&&p.state==="published"&&p.hardwareCheck&&<button className="secondary" disabled={busy} onClick={()=>update("buy",p.id,{previewOrder:true})}>Создать демозаказ для сверки</button>}
            {!posting && mine && ["draft","ready"].includes(p.state) && <p className="notice">Проверить и опубликовать товар можно с компьютера с Windows.</p>}
            {posting && tester && <LaunchButtons p={p} busy={busy} toast={toast}/>}
            {posting && !tester && !globalThis.bbPages && !db.pilot && p.state === "draft" && mine && !(db.hardwareEnabled && p.cat === "gpu") && (
              <button
                className="primary"
                disabled={busy}
                onClick={() => update("test", p.id)}
              >
                Запустить демо-диагностику
              </button>
            )}
            {posting && p.state === "ready" && mine && !p.invalidSignature && (
              <button
                className="primary"
                disabled={busy||!!p.modelReview}
                onClick={() => update("publish", p.id)}
              >
                Опубликовать объявление
              </button>
            )}
            {canBuy && <>
              <div className="bb-purchase">
                <button className="primary" onClick={checkout}>Купить с доставкой</button>
                <button className="secondary" onClick={addToCart}><ShoppingCart size={17}/>{inCart?"В корзине":"В корзину"}</button>
              </div>
              <Installments key={p.id} price={p.price}/>
            </>}
        <OrderSeller p={p} me={me} go={go}/>
            {canBuy && <div className="product-contact">
              <button className="secondary" onClick={()=>setContact("Позвонить")}>Позвонить</button>
              <button className="secondary" onClick={()=>setContact("Написать")}>Написать</button>
            </div>}
          </section>
          <section className="description">
            <ListingDescription p={p} cats={cats}/>
            {p.index!=null && slots.includes(p.cat) && <button className="link bb-build" onClick={add}><Box size={18}/>В сборку</button>}
          </section>
        </div>
        <div className="rightcol" tabIndex={-1}>
          {p.invalidSignature ? <div role="alert" className="notice warn">Подпись отчёта не подтверждена. Сделка недоступна.</div> :
           !posting && mine && p.state === "draft" && !p.hardwareCheck ? null : tester || p.hardwareCheck ? <TesterCard p={p} toast={toast}/> : p.state === "draft" ? (
            <section className="panel stack">
              <h2>Диагностика</h2>
              {p.cat === "gpu" && mine && <TestConnection id={p.id} purpose="sale" db={db} update={update} busy={busy} toast={toast} />}
              {!(db.hardwareEnabled && p.cat === "gpu") && <p>Для этого типа комплектующих подтверждённая проверка в клиенте пока недоступна.</p>}
            </section>
          ) : (
            <>
              <Passport p={p} toast={toast} />
              <PassportLink p={p} />
              {p.report && <ReportFacts report={p.report} />}
            </>
          )}
        </div>

      </div>
      {contact && (
        <dialog
          aria-labelledby="product-contact-title"
          className="product-contact-dialog"
          ref={(el) => { if (el && !el.open) el.showModal(); }}
          onClose={() => setContact(null)}
        >
          <h2 id="product-contact-title">{contact === "Позвонить" ? "Телефон продавца" : "Сообщение продавцу"}</h2>
          {demo ? <p>Это пример объявления. У него нет реального продавца.</p> : contact === "Позвонить"
            ? <p>{p.phone ? <a className="link" href={"tel:" + p.phone}>{p.phone}</a> : "Продавец не указал телефон. Вы можете написать ему."}</p>
            : <><p>Ответ появится в разделе «Мои покупки» после обновления страницы.</p>
              <MessageForm label="Вопрос о товаре" busy={busy} submit={async (data) => {
                const ok = await update("question", p.id, data);
                if (ok) { setContact(null); toast("Вопрос отправлен"); }
                return ok;
              }} /></>}
          <form method="dialog"><button className="secondary">Закрыть</button></form>
        </dialog>
      )}
    </>
  );
}
export function Lookup({ lots, open }) {
  const [value, set] = useState(""),
    [error, E] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const p = lots.find(
          (p) => passportId(p) && passportId(p) === value.trim().toUpperCase(),
        );
        if (p) open("lot", p.id);
        else E(true);
      }}
    >
      <h2>Проверить паспорт</h2>
      <label>
        ID устройства
        <input
          required
          autoFocus
          value={value}
          onChange={(e) => {
            set(e.target.value);
            E(false);
          }}
          placeholder="GPU-2026-019283"
        />
      </label>
      {error && <p>Паспорт не найден. Проверь ID и доступность объявления.</p>}
      <button className="primary">
        <Search size={18} />
        Найти паспорт
      </button>
      <button
        type="button"
        className="link"
        onClick={() => open("lot", "gpu0")}
      >
        Пример паспорта RTX 4070
      </button>
    </form>
  );
}
export function About({open:l,catalog:D,sell:s}){
 const el=(tag,props,...children)=>React.createElement(tag,props,...children)
 const link=(text,onClick,href)=>el(href?'a':'button',{className:'bb-action',onClick,href,target:href?'_blank':undefined,rel:href?'noopener noreferrer':undefined},text,text.endsWith('↓')?'':' ↗')
 const pages=[
 ['О ByteBridge','ByteBridge помогает покупать и продавать б/у комплектующие для компьютеров.','Цифровой паспорт показывает, что проверяли, когда проходил тест и какие параметры остались неизвестны.',link('Как купить ↓',()=>document.getElementById('bb2').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'}))],
 ['Как купить','Выбери модель в каталоге, открой объявление и сравни характеристики с паспортом.','После получения открой заказ и запусти повторную проверку. При несовпадении откроется спор, который рассмотрит администратор.',link('Перейти в каталог',()=>D())],
 ['Как продать','Добавь модель, фото, описание и цену. Запусти диагностику, проверь паспорт и подтверди публикацию.','Результаты измерений продавец не редактирует. Проверка и размещение товара доступны на компьютере с Windows.',s?link('Создать объявление',s):null],
 ['Как читать паспорт','Классы A, B, C, D и F соответствуют пяти, четырём, трём, двум и одной звезде.','Нажми на звёзды в паспорте, чтобы увидеть расчёт. Если тест прервался, оценка не выставляется.',link('Открыть интерактивную инструкцию',null,'./method.html?v=guide3'),link('Найти по ID',()=>l('lookup'))]
 ]
 return el('div',{},el('bb-story',{},
 ...pages.map(([title,a,b,action,extra],i)=>el('section',{key:i,id:'bb'+(i+1),className:'bb-step'},
 el('div',{className:'bb-art','aria-hidden':true},...(i?[6+i]:[0,1,2,3,4,5]).map(k=>el('bb-cloud',{key:k,'data-model':k}))),
 el('div',{className:'bb-copy'},
 el('div',{className:'bb-meta'},'0'+(i+1)+' / 04',i?null:el('button',{className:'bb-pause'},'Ⅱ  Пауза')),
 el(i?'h2':'h1',{},i?el('img',{src:'./about/tag'+i+'.svg?v=courier2',alt:title}):title),
 el('p',{},a),el('p',{},b),el('div',{className:'bb-links'},action,extra,i===0?link('3D-демо',null,'./ByteBridge-3D.html?v=0.11.0#model/jet2060s'):null))))))
}

function ModelReview({p,busy,update}){
  const h=React.createElement,review=p.modelReview;
  if(!review)return null;
  return h("section",{className:"bb-model-review",role:"alert"},
    h("strong",null,"Модель не совпадает"),
    h("div",null,"Вы указали",h("b",null,review.declared)),
    h("div",null,"Тестер определил",h("b",null,review.detected)),
    h("p",null,"Мы исправили название. Проверьте описание, фотографии и цену перед публикацией."),
    h("button",{type:"button",className:"primary",disabled:busy,
      onClick:()=>update("confirmModel",p.id,{token:review.token})},"Подтвердить модель"));
}

export function OrderSeller({p,me,go,expanded=false}){
  const mine=me.id===p.seller, demo=p.seller==="demo";
  const [account]=useAccount(me.id);
  const path="vendor/"+encodeURIComponent(p.seller);
  const Avatar=expanded?"div":"a";
  const link=expanded?{}:{href:"/#"+path,onClick:e=>{
    if(e.button||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
    e.preventDefault();
    go(path);
  }};
  const sellerName = demo ? "Продавец ByteBridge" : mine ? me.name || "Ваш профиль" : p.sellerName || "Частный продавец";
  return (
        <section className="product-seller" aria-labelledby="product-seller-title">
          <Avatar {...link} className="product-seller-avatar" aria-label={expanded?undefined:"Профиль продавца "+sellerName}>{mine&&account.avatar?<img src={account.avatar} alt=""/>:demo ? "BB" : sellerName.slice(0,1).toUpperCase()}</Avatar>
          <div className="product-seller-info">
            <span className="product-label">{demo ? "Профиль продавца" : p.badge}</span>
            {expanded?<h1 id="product-seller-title">{sellerName}</h1>:<h2 id="product-seller-title"><a {...link}>{sellerName}</a></h2>}
            {!demo && <small>{p.profile ? `Успешных сделок · ${p.profile.sales} из ${p.profile.orders} · Споры ${p.profile.disputePercent}% · Подтверждённые подмены ${p.profile.swaps}` : "Завершённых сделок пока нет"}</small>}
          </div>
          <details className="product-reviews" open={expanded||undefined}>
            <summary>
              <span className="seller-stars" aria-hidden="true">
                {[0,1,2,3,4].map(i=><span key={i} style={{"--fill":Math.min(100,Math.max(0,Math.round((demo?4.5:p.profile?.rating||0)*10)*10-i*100))+"%"}}/>)}
              </span>
              <span>{demo ? "4,5 · 2 отзыва · Демо" : p.profile?.rating ? `${p.profile.rating.toFixed(1).replace(".",",")} · Отзывы (${p.profile.reviews.length})` : "Пока нет отзывов"}</span>
            </summary>
            {demo ? (
              <ul>
                <li><span>5 из 5 · Демо</span><p>Быстро договорились, фото совпали с товаром.</p></li>
                <li><span>4 из 5 · Демо</span><p>Ответил на вопросы и прислал дополнительные фото.</p></li>
              </ul>
            ) : p.profile?.reviews.length ? <ul>{p.profile.reviews.map((r,i) => <li key={i}><span>{r.stars} из 5</span><p>{r.body}</p></li>)}</ul> : <p>У продавца пока нет отзывов.</p>}
          </details>
        </section>
  );
}
export function SellerPage({screen,db,all,live,cards,busy}){
  const [limit,setLimit]=React.useState(24);
  const belongs=p=>"vendor/"+encodeURIComponent(p.seller)===screen;
  const items=live.filter(belongs);
  const seller=items[0]||all.find(belongs);
  if(!seller)return <p role="status">{busy?"Загружаем профиль…":"Профиль продавца недоступен."}</p>;
  return <div className="vendor-page">
    <div className="buybox"><OrderSeller p={seller} me={db.me} expanded/></div>
    <h2>Объявления продавца <span>{items.length}</span></h2>
    {items.length?cards(items.slice(0,limit)):<p>У продавца пока нет активных объявлений.</p>}
    {items.length>limit&&<button className="secondary" onClick={()=>setLimit(n=>n+24)}>Показать ещё</button>}
  </div>
}
export function ListingDescription({p,cats}){
  return <>
            <h2>Описание</h2>
            <div className="bb-condition"><span>Состояние со слов продавца</span> {p.condition || "Б/у"}</div>
            <p>
              {p.descr ||
                (p.seller === "demo"
                  ? "Продаю " + p.name + (p.spec ? " (" + p.spec + ")" : "") + ". Могу показать при встрече и ответить на вопросы по комплектации. Это пример описания для раздела «" + cats[p.cat] + "»."
                  : "Продавец не добавил описание.")}
            </p>
  </>;
}
