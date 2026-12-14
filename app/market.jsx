import React, { useState, useSyncExternalStore } from "react";
import { Check, MapPin, Search, ShoppingCart, Trash2 } from "lucide-react";
import { money } from "./parts";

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

export function useMarketPreferences() {
  const city = useSyncExternalStore(subscribeToPreferences, () => readPreference("bytebridge.city") ?? "", () => "");
  const rawCart = useSyncExternalStore(subscribeToPreferences, () => readPreference("bytebridge.cart"), () => null);
  const setCity = (value) => writePreference("bytebridge.city", value);
  const setCart = (update) => writePreference("bytebridge.cart", JSON.stringify(update(readCart(readPreference("bytebridge.cart")))));
  return { city, setCity, cart: readCart(rawCart), setCart };
}

const popularCities = [
  "Москва", "Санкт-Петербург", "Краснодар", "Казань", "Екатеринбург",
  "Новосибирск", "Нижний Новгород", "Ростов-на-Дону", "Самара",
  "Челябинск", "Уфа", "Пермь", "Воронеж", "Красноярск", "Омск", "Тюмень",
  "Владивосток", "Иркутск", "Волгоград", "Саратов", "Хабаровск", "Томск",
];

export const cityKey = (name = "") => name.trim().toLowerCase().replaceAll("ё", "е").replace(/[\s-]+/g, " ");

export function CityPicker({ current, listings, choose }) {
  const [query, setQuery] = useState("");
  const cities = new Map(
    [...popularCities, ...listings.filter(Boolean), ...(current ? [current] : [])]
      .map((city) => [cityKey(city), city]),
  );
  const results = [...cities.values()].filter((city) => cityKey(city).includes(cityKey(query)));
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
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing && results.length === 1)
              choose(results[0]);
          }}
        />
      </label>
      <ul className="city-list">
        {(!query.trim() ? ["", ...results] : results).map((city) => (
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
  const available = (p) => p?.state === "published" && !p.invalidSignature && p.seller !== member;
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
                  {available(product) ? <span>{money(product.price)} · {product.city}</span> : <span>Недоступно для заказа</span>}
                  {available(product) && <button className="link" onClick={() => open("checkout", id)}>Оформить заказ</button>}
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
