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
  MapPin,
  Play,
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
export function Detail({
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
  const [zoom, set] = useState(false);
  const [contact, setContact] = useState(null);
  const mine = me.id === p.seller;
  const tester=usesTester(p.cat) && mine && p.state==="draft";
  const demo = p.seller === "demo";
  const canBuy = !(db.pilot&&demo) && p.state === "published" && !mine && !p.invalidSignature;
  const sellerName = demo ? "Продавец ByteBridge" : mine ? me.name || "Ваш профиль" : p.sellerName || "Частный продавец";
  return (
    <>
      <div className="row flex itemhead">
        <h1>{p.name}</h1>
        <button className="link" onClick={() => copy(location.href, toast)}>
          <Link2 size={18} />
          Скопировать ссылку
        </button>
      </div>
      <div className="detail product-detail">
        <div className="leftcol">
          <button
            className="productphoto"
            onClick={() => set(true)}
            aria-label="Увеличить фото"
          >
            <Photo p={p} />
          </button>
          {zoom && (
            <dialog
              ref={(el) => {
                if (el && !el.open) el.showModal();
              }}
              className="zoom"
              onClick={() => set(false)}
              onClose={() => set(false)}
            >
              <Photo p={p} />
              <button>Закрыть</button>
            </dialog>
          )}
          <section className="buybox">
            <div className="row flex">
              <strong>{money(p.price)}</strong>
              <span>{status}</span>
            </div>
            <div className="line">
              <MapPin size={17} />
              {p.city}
            </div>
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
                disabled={busy}
                onClick={() => update("publish", p.id)}
              >
                Опубликовать объявление
              </button>
            )}
            {canBuy && (
              <div className="product-contact desktop-product">
                <button className="secondary" onClick={() => setContact("Позвонить")}>Позвонить</button>
                <button className="secondary" onClick={() => setContact("Написать")}>Написать</button>
              </div>
            )}
            {canBuy && (
              <button className="primary" onClick={checkout}>
                <span className="desktop-product">Купить с доставкой</span>
                <span className="compact-product">Оформить заказ</span>
              </button>
            )}
            <div className="line flex buy-actions">
              {canBuy && (
                <button className="secondary grow" onClick={addToCart}>
                  <ShoppingCart size={18} /> {inCart ? "Перейти в корзину" : "В корзину"}
                </button>
              )}
              {p.index != null && slots.includes(p.cat) && (
                <button className="secondary grow" onClick={add}>
                  <Box size={18} />В сборку
                </button>
              )}
              {p.state === "published" && (
                <button className="secondary grow" onClick={love}>
                  <Heart size={18} fill={liked ? "currentColor" : "none"} />
                  {liked ? "В избранном" : "В избранное"}
                </button>
              )}
            </div>
            {canBuy && Number.isFinite(p.price) && p.price > 0 && (
              <details className="product-splits desktop-product" open>
                <summary>Купить частями <span>Демо</span></summary>
                <dl>
                  {[2, 4, 6, 12].map((months) => (
                    <div key={months}>
                      <dt>{months} мес.</dt>
                      <dd>{months === 2 ? "" : "≈ "}{money(months === 2 ? p.price / 2 : Math.round(p.price / months))}/мес.</dd>
                    </div>
                  ))}
                </dl>
                <p>2 месяца без переплаты в примере. Для 4, 6 и 12 месяцев показано деление цены без учёта комиссии: тарифы не подключены.</p>
              </details>
            )}
          </section>
          <section className="description">
            <h2 className="compact-product">Описание</h2>
            <h2 className="desktop-product">Описание продавца</h2>
            <small>Состояние со слов продавца · {p.condition || "Б/у"}</small>
            <p>
              {p.descr ||
                (p.seller === "demo"
                  ? "Продаю " + p.name + (p.spec ? " (" + p.spec + ")" : "") + ". Могу показать при встрече и ответить на вопросы по комплектации. Это пример описания для раздела «" + cats[p.cat] + "»."
                  : "Продавец не добавил описание.")}
            </p>
          </section>
        </div>
        <div className="rightcol">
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
        <section className="product-seller desktop-product" aria-labelledby="product-seller-title">
          <div className="product-seller-avatar" aria-hidden="true">{demo ? "BB" : "П"}</div>
          <div className="product-seller-info">
            <span className="product-label">{demo ? "Профиль продавца" : p.badge}</span>
            <h2 id="product-seller-title">{sellerName}</h2>
            <p><MapPin size={16} aria-hidden="true" /> {p.city || "Город не указан"}{demo && <span className="product-demo-tag">Демо</span>}</p>
            {!demo && <small>{p.profile ? `Успешных сделок · ${p.profile.sales} из ${p.profile.orders} · Споры ${p.profile.disputePercent}% · Подтверждённые подмены ${p.profile.swaps}` : "Завершённых сделок пока нет"}</small>}
          </div>
          <details className="product-reviews">
            <summary>{demo ? "Отзывы · 2 примера" : p.profile?.rating ? `★ ${p.profile.rating.toFixed(1)} · Отзывы (${p.profile.reviews.length})` : "Отзывы"}</summary>
            {demo ? (
              <ul>
                <li><span>5 из 5 · Демо</span><p>Быстро договорились, фото совпали с товаром.</p></li>
                <li><span>4 из 5 · Демо</span><p>Ответил на вопросы и прислал дополнительные фото.</p></li>
              </ul>
            ) : p.profile?.reviews.length ? <ul>{p.profile.reviews.map((r,i) => <li key={i}><span>{r.stars} из 5</span><p>{r.body}</p></li>)}</ul> : <p>У продавца пока нет отзывов.</p>}
          </details>
        </section>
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
export function About({ open, catalog, sell }) {
  return (
    <div className="aboutpage">
      <h1>О ByteBridge</h1>
      <p>
        ByteBridge помогает покупать и продавать б/у комплектующие для
        компьютеров. Цифровой паспорт показывает, что проверяли, когда проходил
        тест и какие параметры остались неизвестны.
      </p>
      <div className="two">
        <div className="stack">
          <h2>Как купить</h2>
          <p>
            Выбери модель в каталоге, открой объявление и сравни характеристики
            с паспортом. После получения открой заказ и запусти повторную
            проверку. При несовпадении откроется спор, который рассмотрит
            администратор.
          </p>
          <button className="link" onClick={() => catalog()}>
            Перейти в каталог <ChevronRight />
          </button>
          <h2>Как продать</h2>
          <p>
            Добавь модель, фото, описание и цену. Запусти диагностику, проверь
            паспорт и подтверди публикацию. Результаты измерений продавец не
            редактирует.
          </p>
          {sell ? <button className="link" onClick={sell}>Создать объявление <ChevronRight /></button> : <p>Проверка и размещение товара доступны на компьютере с Windows.</p>}
          <h2>Как читать паспорт</h2>
          <p>
            Классы A, B, C, D и F соответствуют пяти, четырём, трём, двум и одной звезде.
            Нажмите на звёзды в паспорте, чтобы увидеть расчёт. Если тест прервался,
            оценка не выставляется.
          </p>
          <a className="link" href="./method.html?v=0.8.0" target="_blank" rel="noopener noreferrer">
            Открыть интерактивную инструкцию <ChevronRight />
          </a>
          <button className="link" onClick={() => open("lookup")}>
            Найти по ID <ChevronRight />
          </button>
        </div>
        <div className="stack">
          <a className="film" href="./ByteBridge-3D.html?v=0.8.0#intro" target="_blank" rel="noopener noreferrer">
            <img src="/hero.webp" alt="" />
            <span>
              <Play size={18} />
              Как это работает
            </span>
          </a>
          <h2>Пробная версия</h2>
          <p>
            Сейчас можно пройти весь сценарий на примерах. Диагностика,
            паспорта, цены и заказы демонстрационные. Реальные измерения,
            платежи и доставка пока не подключены.
          </p>
          <h2>Откуда данные</h2>
          <p>
            Справочник основан на{" "}
            <a href="https://github.com/docyx/pc-part-dataset" target="_blank">
              PC Part Dataset
            </a>{" "}
            и дополнениях 2026 года.{" "}
            <a href="/data/parts-license.txt">Лицензия MIT</a>. Часть моделей
            доступна в конфигураторе. Ссылки на замеры ComputerBase открываются
            по нажатию на игру. Знаки брендов —{" "}
            <a href="https://simpleicons.org">Simple Icons</a>.
          </p>
        </div>
      </div>
    </div>
  );
}
