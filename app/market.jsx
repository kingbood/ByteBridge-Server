import {cityKey,searchCities} from "./city-search.js";
import React, { useState, useSyncExternalStore } from "react";
import { Check, MapPin, Search, ShoppingCart, Trash2 } from "lucide-react";
import { money } from "./parts";
import { isNewListing, newListingNotice } from "./api/market.js";

const localChanges = "bytebridge:storage";
const memoryPreferences = new Map();

function subscribeToPreferences(notify) {
  window.addEventListener("storage", notify);
  window.addEventListener(localChanges, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(localChanges, notify);
  };
}

function readPreference(key) {
  try {
    return localStorage.getItem(key) ?? memoryPreferences.get(key) ?? null;
  } catch {
    return memoryPreferences.get(key) ?? null;
  }
}

function writePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    memoryPreferences.set(key, value);
  }
  window.dispatchEvent(new Event(localChanges));
}

function readCart(value) {
  try {
    const ids = JSON.parse(value);
    return Array.isArray(ids) ? [...new Set(ids.filter((id) => typeof id === "string"))] : [];
  } catch {
    return [];
  }
}

export function useMarketPreferences(user) {
  const suffix=user?"."+user:"";
  const cartKey="bytebridge.cart"+suffix, cityKey="bytebridge.city"+suffix;
  const city = useSyncExternalStore(subscribeToPreferences, () => readPreference(cityKey) ?? "", () => "");
  const rawCart = useSyncExternalStore(subscribeToPreferences, () => readPreference(cartKey), () => null);
  const setCity = (value) => writePreference(cityKey, value);
  const setCart = (update) => writePreference(cartKey, JSON.stringify(update(readCart(readPreference(cartKey)))));
  return { city, setCity, cart: readCart(rawCart), setCart };
}

const popularCities = [
  "Москва", "Санкт-Петербург", "Краснодар", "Казань", "Екатеринбург",
  "Новосибирск", "Нижний Новгород", "Ростов-на-Дону", "Самара",
  "Челябинск", "Уфа", "Пермь", "Воронеж", "Красноярск", "Омск", "Тюмень",
  "Владивосток", "Иркутск", "Волгоград", "Саратов", "Хабаровск", "Томск",
];

export {cityKey};

export function CityPicker({ current, listings, choose }) {
  const [query, setQuery] = useState("");
  const [limit,setLimit]=useState(60);
  const local=[...popularCities,...listings,...(current?[current]:[])].filter(Boolean);
  const matches=searchCities(query).map(c=>c.value);
  const extra=local.filter(c=>cityKey(c).includes(cityKey(query)));
  const ordered=query.trim()?[...matches,...extra]:[...extra,...matches];
  const results=[...new Map(ordered.map(c=>[cityKey(c),c])).values()];
  return (
    <>
      <h2 id="city-title">Выберите город</h2>
      <label className="search city-search">
        <Search size={18} />
        <input
          autoFocus
          aria-label="Поиск города"
          placeholder="Например, Казань"
          value={query}
          onChange={(event) => {setLimit(60);setQuery(event.target.value)}}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing && results.length === 1)
              choose(results[0]);
          }}
        />
      </label>
      <ul key={query} className="city-list" onScroll={({currentTarget:e})=>{if(e.scrollHeight-e.scrollTop-e.clientHeight<80&&limit<results.length)setLimit(limit+60)}}>
        {(!query.trim() ? ["", ...results] : results).slice(0,limit).map((city) => (
          <li key={city}>
            <button type="button" aria-pressed={cityKey(city) === cityKey(current)} onClick={() => choose(city)}>
              <MapPin size={17} /> {city || "Все города"}
              {cityKey(city) === cityKey(current) && <Check size={17} className="city-check" />}
            </button>
          </li>
        ))}
      </ul>
      {!results.length && <p role="status">Город не найден. Попробуйте изменить запрос.</p>}
    </>
  );
}

export function Cart({ ids, products, member, remove, open, catalog, Photo }) {
  const available = (p) => p?.state === "published" && !p.invalidSignature && p.seller !== member && !(globalThis.bbPages?.pilot&&p.seller==="demo");
  const items = ids.map((id) => ({ id, product: products.find((p) => p.id === id) }));
  const total = items.reduce((sum, { product }) => sum + (available(product) ? product.price : 0), 0);
  return (
    <section className="cart-page stack">
      <h1>Корзина</h1>
      {items.length ? (
        <div className="two">
          <div className="stack">
            {items.map(({ id, product }) => (
              <article className="panel cart-item" key={id}>
                {product && <button className="cart-photo" onClick={() => open("lot", id)} aria-label={product.name}><Photo p={product} /></button>}
                <div className="stack">
                  <strong>{product?.name || "Объявление недоступно"}</strong>
                  {isNewListing(product) && <small className="bb-new-note">{newListingNotice}</small>}
                  {available(product) ? <span>{money(product.price)} · {product.city}</span> : <span>Недоступно для заказа</span>}
                  {available(product) && <button className="link" onClick={() => open("checkout", id)}>{globalThis.bbPages?.pilot?"Создать тестовый заказ":"Оформить заказ"}</button>}
                </div>
                <button className="cart-remove" onClick={() => remove(id)} aria-label={`Убрать из корзины: ${product?.name || id}`}><Trash2 size={19} /></button>
              </article>
            ))}
          </div>
          <aside className="panel stack cart-summary">
            <h2>Итого</h2>
            <strong>{money(total)}</strong>
            <p>Пробный заказ оформляется отдельно для каждого товара.</p>
            <button className="secondary" onClick={catalog}>Продолжить покупки</button>
          </aside>
        </div>
      ) : (
        <div className="panel stack cart-empty">
          <ShoppingCart size={34} />
          <h2>В корзине пока пусто</h2>
          <button className="primary" onClick={catalog}>Перейти в каталог</button>
        </div>
      )}
    </section>
  );
}
