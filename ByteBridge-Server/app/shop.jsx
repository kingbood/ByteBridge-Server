"use client";
import Logo from "./logo";
import { gradeBands } from "./condition.js";
import { canPost, observeLayout, publishing, desktopOnly } from "./publishing";
import { usesTester, launchTester, BuyerCheck, Comparison } from "./tester";
import { Sun, Moon } from "lucide-react";
import { badges, outcomes } from "./moderation";
import { Support, TestProfiles, DiagnosticFilters, ListingContact, Correspondence, Review, Stats } from "./trade";
import { matchesDiagnostics, compareListings } from "./catalog";
import { PublicPassport, ReportFacts, TestConnection } from "./hardware";
import { Detail, Passport, Lookup, About } from "./details";
import { BrandHeader, brandOf } from "./brand";
import Account from "./account";
import { Promotions } from "./promotions";
import { passportId } from "./passport";
import { ContentHub, GpuGuide, Story } from "./content";
import { Cart, CityPicker, cityKey, useMarketPreferences } from "./market";

import React, { useState as state, useEffect, useRef, useMemo } from "react";
import {
  Grid2X2,
  Search,
  Heart,
  UserRound,
  Plus,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  Box,
  ShieldCheck,
  Check,
  SlidersHorizontal,
  X,
  Trash2,
  Package,
  TriangleAlert,
  BadgeCheck,
  Cpu,
  ShoppingCart,
  MapPin,
  BookOpen,
  RotateCcw,
  Pencil,
  Bookmark,
  Gamepad2,
} from "lucide-react";
import {
  cats,
  slots,
  pic,
  money,
  inventory,
  examples,
  problems,
  power,
  seeds,
  colorFor,
} from "./parts";
const toggle = (a, v) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);
const low = (s) => s.toLowerCase().replace(/[^а-яa-z0-9ё]/gi, "");
const has = (s, q) => low(s).includes(low(q));
const statuses = {
  draft: "Черновик",
  ready: "Паспорт готов",
  published: "В продаже",
  hidden: "Снято",
  reserved: "Забронировано",
  sold: "Продано",
  withheld: "Снято после спора",
  ordered: "Заказ оформлен",
  received: "Получено",
  dispute: "Спор открыт",
  done: "Подтверждено",
  closed: "Спор закрыт",
};
const lotStatus = p => p.hardwareCheck && p.state === "ready" ? "Отчёт получен" : statuses[p.state];
const defaults = { fav: [], dark: true, build: examples, savedBuilds: [] };
function Photo({ p, dark = false }) {
  let n = p.img ?? pic(p.cat);
  return p.photo || n >= 0 ? (
    <img
      className="part"
      alt={p.name || cats[p.cat]}
      loading={p.photo?.startsWith("/photos/")?"lazy":undefined}
      src={p.photo || (dark ? "/parts/p" : "/p") + n + ".webp"}
    />
  ) : (
    <Cpu size={48} />
  );
}
function Empty({ children }) {
  return (
    <div className="empty">
      <Package size={32} />
      {children}
    </div>
  );
}
function Choices({ title, items, chosen, onChange, hint }) {
  const [q, Q] = state(""),
    [n, N] = state(40);
  const filtered = items.filter((v) => has(v, q));
  return (
    <section className="choices">
      <h3>
        {title} {chosen.length > 0 && <small>· {chosen.length}</small>}
      </h3>
      {items.length > 8 && (
        <input
          placeholder={"Найти " + (title === "Бренд" ? "бренд" : "модель")}
          value={q}
          onChange={(e) => {
            Q(e.target.value);
            N(40);
          }}
        />
      )}
      <div>
        {filtered.slice(0, n).map((s) => (
          <label key={s}>
            <input
              type="checkbox"
              checked={chosen.includes(s)}
              onChange={() => onChange(s)}
            />
            {s}
          </label>
        ))}
        {n < filtered.length && (
          <button className="link" onClick={() => N(n + 60)}>
            Показать ещё
          </button>
        )}
        {!filtered.length && <small>{hint || "Ничего не найдено"}</small>}
      </div>
    </section>
  );
}
function Fps({ gpu }) {
  const [data, set] = state([]),
    [res, R] = state("1440p"),
    [more, M] = state(false);
  useEffect(() => {
    fetch("/data/fps.json")
      .then((r) => r.json())
      .then(set);
  }, []);
  const rows = data.filter((x) => x.fps[gpu]),
    sizes = [...new Set(rows.map((x) => x.resolution))],
    active = sizes.includes(res) ? res : sizes[0],
    shown = rows.filter((x) => x.resolution === active);
  return (
    <section className="panel fps">
      <div className="row">
        <h2>FPS в играх</h2>
        <select
          aria-label="Разрешение"
          value={active || ""}
          onChange={(e) => R(e.target.value)}
        >
          {sizes.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <p>
        Средний FPS для {gpu} на стенде ComputerBase. Результат твоей сборки
        может отличаться.
      </p>
      {shown.slice(0, more ? 100 : 6).map((x) => (
        <a
          href={x.source}
          target="_blank"
          rel="noreferrer"
          key={x.game + x.preset}
        >
          <div className="row">
            <b>{x.game}</b>
            <strong>{x.fps[gpu].toLocaleString("ru-RU")} FPS</strong>
          </div>
          <div className="bar">
            <i style={{ width: Math.min(100, x.fps[gpu] / 2.5) + "%" }} />
          </div>
          <small>
            {x.preset} · {x.cpu}
          </small>
        </a>
      ))}
      {shown.length > 6 && (
        <button className="link" onClick={() => M(!more)}>
          {more ? "Свернуть" : "Все игры (" + shown.length + ")"}
        </button>
      )}
    </section>
  );
}
export default function Shop({ initialId = "" }) {
  const [db, D] = state({
      me: {},
      lots: [],
      orders: [],
      checks: [],
      members: [],
    }),
    [prefs, P] = state(defaults),
    [data, Data] = state({}),
    [screen, S] = state(initialId ? "lot" : "home"),
    [modal, M] = state(""),
    [focus, F] = state(initialId),
    [flash, T] = state(""),
    [busy, B] = state(false),
    [homeSort, HomeSort] = state("new"),
    [cat, C] = state(""),
    [brands, A] = state([]),
    [models, J] = state([]),
    [search, Q] = state(""),
    [sort, O] = state("new"),
    [range, R] = state(["", ""]),
    [grade, G] = state([]),
    [diagnostics, setDiagnostics] = state({}),
    [expanded, E] = state(false),
    [pick, U] = state(""),
    [query, querySet] = state(""),
    [mobile, V] = state(false),
    [tab, H] = state("lots"),
    [draft, W] = state({ cat: "gpu" }),
    [note, N] = state(""),
    [decision, setDecision] = state("reviewed"),
    [directory, Z] = state(false),
    [limit, Y] = state(30),
    [compat, K] = state(false),
    [buildSaved, Save] = state(false);
  const posting = React.useSyncExternalStore(observeLayout, canPost, () => false);
  const { city, setCity, cart, setCart } = useMarketPreferences();
  const timer = useRef(),
    loaded = useRef(false),
    lock = useRef(false);
  const { fav, dark, build, savedBuilds } = prefs;
  const toast = (s) => {
    T(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => T(""), 3300);
  };
  async function api(a) {
    if (publishing(a?.type) && !canPost()) { toast(desktopOnly); return; }
    if (lock.current) {
      toast("Дождись сохранения");
      return;
    }
    lock.current = true;
    B(true);
    try {
      const r = await fetch(
        "/api",
        a
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(a),
            }
          : { cache: "no-store" },
      );
      if (r.status === 401) {
        if (!location.hash.startsWith("#passport/")) toast("Войди через профиль");
        return;
      }
      if (!r.headers.get("content-type")?.includes("json"))
        throw Error("Сервис временно недоступен");
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      D(d);
      if (!loaded.current || a?.type === "prefs") {
        P({ ...defaults, ...d.prefs });
        loaded.current = true;
      }
      return d;
    } catch (e) {
      toast(e.message);
    } finally {
      B(false);
      lock.current = false;
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    const status = () => { if (!controller.signal.aborted) api(); };
    queueMicrotask(status);
    fetch("/data/parts.json", { signal: controller.signal })
      .then((r) => r.json())
      .then(Data)
      .catch(() => { if (!controller.signal.aborted) toast("Не удалось загрузить справочник"); });
    const back = () => {
      const product = location.pathname.match(/^\/product\/([a-z0-9-]+)/i);
      const passport = location.hash.match(/^#passport\/([a-z0-9-]+)$/i);
      if (passport) {
        F(passport[1]); S("passport"); M(""); V(false);
        window.scrollTo(0,0);
        return;
      }
      F(product?.[1] || "");
      S(product ? "lot" : location.hash.slice(1) || "home");
      M("");
      V(false);
    };
    if (location.hash) queueMicrotask(() => { if (!controller.signal.aborted) back(); });
    const esc = (e) => {
      if (e.key === "Escape") {
        M("");
        V(false);
      }
    };
    let pending;
    const sync=()=>{
      if(controller.signal.aborted)return;
      if(lock.current){clearTimeout(pending);pending=setTimeout(sync,240);return;}
      status();
    };
    window.addEventListener("bb-refresh",sync);
    window.addEventListener("popstate", back);
    window.addEventListener("keydown", esc);
    return () => {
      controller.abort();
      clearTimeout(pending);
      window.removeEventListener("bb-refresh",sync);
      window.removeEventListener("popstate", back);
      window.removeEventListener("keydown", esc);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  useEffect(() => {
    document.body.style.overflow = modal || mobile ? "hidden" : "";
  }, [modal, mobile]);
  const all = [...db.lots, ...seeds],
    live = all.filter((x) => x.state === "published" && !x.invalidSignature),
    nearby = live.filter((p) => !city || cityKey(p.city) === cityKey(city)),
    current = all.find((p) => p.id === focus),
    order = db.orders.find((o) => o.id === focus);
  useEffect(() => {
    document.title =
      screen === "lot" && current
        ? current.name + " — ByteBridge"
        : "ByteBridge — комплектующие для ПК";
  }, [screen, current?.name]);
  const go = (s) => {
    if (s !== screen)
      history.pushState({ screen: s }, "", s === "home" ? "/" : "/#" + s);
    S(s);
    M("");
    V(false);
    window.scrollTo(0, 0);
  };
  const open = (m, id = "") => {
    N("");
    setDecision("reviewed");
    if (id) F(id);
    if (m === "lot") {
      if (location.pathname !== "/product/" + id)
        history.pushState({ from: screen }, "", "/product/" + id);
      M("");
      V(false);
      S("lot");
      window.scrollTo(0, 0);
      return;
    }
    M(m);
  };
  const save = async (change, msg) => {
    const d = await api({ type: "prefs", prefs: { ...prefs, ...change } });
    if (d && msg) toast(msg);
    return d;
  };
  const reset = (k = "") => {
    C(k);
    A([]);
    J([]);
    R(["", ""]);
    G([]);
    setDiagnostics({});
    Q("");
    Z(false);
    Y(30);
    O("new");
  };
  const catalog = (k = "", q = "") => {
    reset(k);
    Q(q);
    go("catalog");
  };
  const selectCat = (k) => {
    reset(k);
    if (screen !== "catalog") go("catalog");
  };
  const sell = !posting ? null : () => {
    W({ cat: cat && (!globalThis.bbPages||usesTester(cat)) ? cat : "gpu" });
    go("sell");
  };
  const setBuild = (b) => {
    P({ ...prefs, build: b });
    Save(false);
  };
  const update = async (type, id, extra = {}) => {
    let d = await api({ type, id, ...extra });
    if (!d) return;
    if (["create", "test", "edit"].includes(type)) open("lot", d.next);
    if (type === "publish") {
      go("seller");
      toast("Объявление опубликовано");
    }
    if (type === "buy") {
      setCart((ids) => ids.filter((item) => item !== id));
      go("orders");
      toast("Тестовый заказ создан");
    }
    if (
      [
        "receive",
        "check",
        "dispute",
        "resolve",
        "hide",
        "restore",
        "block",
        "answer", "question", "review", "support", "reply", "badge", "rules",
      ].includes(type)
    ) {
      M("");
      toast("Изменения сохранены");
    }
    return d;
  };
  const pairs = useMemo(() => {
    const list = cat ? [...(data[cat] || [])] : [];
    for (const p of [...db.lots, ...seeds].filter(x => x.state === "published" && !x.invalidSignature))
      if (!cat || p.cat === cat) {
        let b =
          (data[p.cat] || []).find(([s]) =>
            p.name.toLowerCase().startsWith(s.toLowerCase() + " "),
          )?.[0] || p.name.split(" ")[0];
        list.push([b, p.name.slice(b.length).trim()]);
      }
    return list;
  }, [cat, data, db.lots]);
  const brandList = [...new Set(pairs.map((p) => p[0]))];
  const modelList = [
    ...new Set(
      pairs.filter(([b]) => brands.includes(b)).map(([b, m]) => b + " " + m),
    ),
  ];
  const matches = (p) =>
    (!cat || cat === p.cat) &&
    has(p.name + " " + (p.spec || "") + " " + cats[p.cat], search) &&
    (!brands.length ||
      brands.some((b) =>
        p.name.toLowerCase().startsWith(b.toLowerCase() + " "),
      )) &&
    (!models.length || models.some((m) => low(p.name) === low(m))) &&
    (!range[0] || p.price >= +range[0]) &&
    (!range[1] || p.price <= +range[1]) &&
    (!grade.length || grade.includes(p.grade)) && matchesDiagnostics(p, diagnostics);
  const results = nearby.filter(matches).sort(compareListings(sort, db.popularity));
  const directoryRows = useMemo(
    () =>
      !directory
        ? []
        : Object.entries(data)
            .filter(([k]) => !cat || k === cat)
            .flatMap(([k, list]) =>
              list
                .filter(
                  ([b, m]) =>
                    (!brands.length || brands.includes(b)) &&
                    (!models.length || models.includes(b + " " + m)) &&
                    has(b + " " + m + " " + cats[k], search),
                )
                .map(([b, m]) => [k, b, m]),
            ),
    [data, cat, brands, models, search, directory],
  );
  const issues = problems(build),
    total = slots.reduce((t, k) => t + (inventory[k][build[k]]?.[1] || 0), 0),
    complete = slots.every((k) => inventory[k][build[k]]);
  const brand =
    screen === "lot"
      ? current?.name
      : screen === "catalog"
        ? brands.at(-1) || (results.length === 1 ? results[0].name : "")
        : screen === "sell"
          ? draft.name
          : modal === "choose"
            ? inventory[pick][build[pick]]?.[0]
            : "";
  const mark = brandOf(brand);
  const color = colorFor(mark);
  const feed = [...nearby].sort((a, b) =>
    homeSort === "asc"
      ? a.price - b.price
      : homeSort === "desc"
        ? b.price - a.price
        : 0,
  );
  const detail = current && screen === "lot";
  const headerRef = useRef(null);
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const row = header.querySelector(".mobile-search-row");
    const measure = () => header.style.setProperty("--mobile-header-offset", row.offsetTop + "px");
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    measure();
    return () => observer.disconnect();
  }, [screen]);
  const returnFromItem = () => {
    if (history.state?.from) history.back();
    else go("home");
  };
  function cards(arr) {
    return arr.length ? (
      <div className="cards">
        {arr.map((p) => (
          <article key={p.id} className="card">
            <a
              className="hit"
              href={"/product/" + p.id}
              onClick={(e) => {
                if (
                  !e.metaKey &&
                  !e.ctrlKey &&
                  !e.shiftKey &&
                  !e.altKey &&
                  e.button === 0
                ) {
                  e.preventDefault();
                  open("lot", p.id);
                }
              }}
              aria-label={p.name}
            />
            <div className="picture">
              <Photo dark={dark} p={p} />
              <span className="grade">
                {p.grade ? <><BadgeCheck size={16} />Класс {p.grade}</> : p.hardwareCheck ? (p.hardwareCheck.signed?"Паспорт сервера":"Локальный отчёт") : p.report ? "Отчёт" : "Нет оценки"}
              </span>
              <button
                aria-label="В избранное"
                className={"heart " + (fav.includes(p.id) ? "liked" : "")}
                onClick={() => save({ fav: toggle(fav, p.id) })}
              >
                <Heart size={21} />
              </button>
            </div>
            <strong>{money(p.price)}</strong>
            <h3>{p.name}</h3>
            <small>{p.spec || cats[p.cat]}</small>
            <small className="town">{p.city}{p.demo && " · Демо"}</small>
          </article>
        ))}
      </div>
    ) : (
      <Empty>
        Объявлений пока нет
        {city ? (
          <button className="link" onClick={() => setCity("")}>Смотреть во всех городах</button>
        ) : (
          <button className="link" onClick={() => catalog()}>Смотреть весь каталог</button>
        )}
      </Empty>
    );
  }
  const categoryList = (small = false) => (
    <div className={"cats " + (small ? "compact" : "")}>
      {Object.keys(cats)
        .slice(0, small ? 8 : 99)
        .map((k) => (
          <button key={k} onClick={() => catalog(k)}>
            <Photo dark={dark} p={{ cat: k }} />
            <span>{cats[k]}</span>
          </button>
        ))}
      {small && (
        <button className="allcats" onClick={() => open("categories")}>
          <Grid2X2 size={26} />
          <span>Все категории</span>
        </button>
      )}
    </div>
  );
  const filters = (
    <aside className={"filters panel " + (mobile ? "visible" : "")}>
      <div className="row">
        <h3>Фильтры</h3>
        <button className="link" onClick={() => reset()}>
          Сбросить
        </button>
        <button className="onlymob" onClick={() => V(false)}>
          <X />
        </button>
      </div>
      <label>
        Категория
        <select value={cat} onChange={(e) => selectCat(e.target.value)}>
          <option value="">Все категории</option>
          {Object.entries(cats).map(([v, t]) => (
            <option value={v} key={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <Choices
        key={"b" + cat}
        title="Бренд"
        items={brandList}
        chosen={brands}
        onChange={(v) => {
          A(toggle(brands, v));
          J(models.filter((m) => !m.startsWith(v + " ")));
          Y(30);
        }}
      />
      {brands.length > 0 && (
        <Choices
          key={"m" + cat}
          title="Модель"
          items={modelList}
          chosen={models}
          onChange={(v) => {
            J(toggle(models, v));
            Y(30);
          }}
        />
      )}
      {!directory && (
        <>
          <h3>Цена, ₽</h3>
          <div className="line">
            {range.map((v, i) => (
              <input
                key={i}
                type="number"
                min="0"
                placeholder={i ? "До" : "От"}
                value={v}
                onChange={(e) =>
                  R(range.map((s, j) => (j === i ? e.target.value : s)))
                }
              />
            ))}
          </div>
          <Choices
            title="Класс состояния"
            items={gradeBands.map(([,letter])=>letter)}
            chosen={grade}
            onChange={(v) => G(toggle(grade, v))}
          />
          <DiagnosticFilters value={diagnostics} change={setDiagnostics} />
        </>
      )}
      <button className="primary onlymob" onClick={() => V(false)}>
        Показать ({directory ? directoryRows.length : results.length})
      </button>
    </aside>
  );
  return (
    <div className="site" data-screen={screen} style={{ "--brand": color }}>
      {screen !== "profile" && <header ref={headerRef} className={screen === "lot" ? "product-header" : undefined}>
        <nav className="wrap">
          <button className="word" onClick={() => go("home")}>
            <Logo />
            <b>
              <span className="brand-byte">Byte</span><span className="brand-bridge">Bridge</span>
            </b>
          </button>
          <button
            className="primary catalog"
            aria-label="Каталог"
            onClick={() => open("categories")}
          >
            <Grid2X2 size={19} />
            <span>Каталог</span>
          </button>
          <div className="mobile-search-row">
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              const match = live.find(
                (p) => passportId(p) === search.trim().toUpperCase(),
              );
              if (match) open("lot", match.id);
              else catalog("", search);
            }}
          >
            <button aria-label="Поиск">
              <Search size={21} />
            </button>
            <input
              value={search}
              onChange={(e) => {
                Q(e.target.value);
                Y(30);
              }}
              placeholder="Поиск комплектующих"
              aria-label="Поиск комплектующих"
            />
            {search && (
              <button type="button" onClick={() => Q("")}>
                <X size={16} />
              </button>
            )}
          </form>
          <button className="mobile-filter" aria-label="Открыть фильтры" onClick={() => { if (screen !== "catalog") catalog(); V(true); }}><SlidersHorizontal size={21} /></button>
          </div>
          <button className="city-trigger" aria-label={`Выбрать город: ${city || "Все города"}`} onClick={() => open("city")}>
            <MapPin size={19} /><span>{city || "Все города"}</span><ChevronDown size={14} />
          </button>
          <button
            className="navheart"
            title="Корзина"
            aria-label={cart.length ? `Корзина, товаров: ${cart.length}` : "Корзина"}
            onClick={() => go("cart")}
          >
            <ShoppingCart size={22} />
            {cart.length > 0 && <sup>{cart.length}</sup>}
          </button>
          <button
            title="Избранное"
            aria-label="Избранное"
            className="navheart"
            onClick={() => go("fav")}
          >
            <Heart />
            {fav.length > 0 && <sup>{fav.length}</sup>}
          </button>
          {posting && <button
            className="secondary sell"
            aria-label="Разместить объявление"
            onClick={sell}
          >
            <Plus size={19} />
            <span>Разместить объявление</span>
          </button>}
          <button className="bb-theme" disabled={busy} aria-label={dark?"Светлая тема":"Тёмная тема"} title="Сменить тему" onClick={()=>save({dark:!dark})}>
            {dark?<Sun size={20}/>:<Moon size={20}/>}
          </button>
          <button
            className="user"
            aria-label="Личный кабинет"
            onClick={() => go("profile")}
          >
            <UserRound size={22} />
          </button>
        </nav>
      </header>}
      {screen !== "profile" && <BrandHeader brand={mark} screen={screen} go={go} open={open} />}
      <main className="wrap">
        {screen === "home" ? (
          <>
            <Promotions catalog={catalog} sell={sell} />
            {categoryList(true)}
            <div className="row title feedtitle">
              <h1>Свежие объявления</h1>
              <select
                aria-label="Сортировка"
                value={homeSort}
                onChange={(e) => HomeSort(e.target.value)}
              >
                <option value="new">Сначала новые</option>
                <option value="asc">Сначала дешевле</option>
                <option value="desc">Сначала дороже</option>
              </select>
            </div>
            {cards(feed.slice(0, expanded ? feed.length : 15))}
            {feed.length > 15 && (
              <div className="more">
                <button className="secondary" onClick={() => E(!expanded)}>
                  {expanded ? "Свернуть" : "Показать ещё"}
                </button>
                <button className="link" onClick={() => catalog()}>
                  Весь каталог <ChevronRight />
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="trail">
              <button
                className="crumb"
                onClick={() =>
                  screen === "lot" ? returnFromItem() : go("home")
                }
              >
                <ChevronLeft size={17} />
                {screen === "lot" ? "Назад" : "Главная"}
              </button>
              {detail && (
                <>
                  <span>/</span>
                  <button onClick={() => catalog(current.cat)}>
                    {cats[current.cat]}
                  </button>
                </>
              )}
            </div>
            {screen === "cart" && (
              <Cart ids={cart} products={all} member={db.me.id} remove={(id) => setCart((ids) => ids.filter((item) => item !== id))} open={open} catalog={() => catalog()} Photo={(props) => <Photo {...props} dark={dark} />} />
            )}
            {screen === "passport" && <PublicPassport key={focus} id={focus} Passport={Passport} toast={toast} open={open} />}
            {screen === "hub" && <ContentHub go={go} />}
            {screen === "gpu-guide" && <GpuGuide gpu={inventory.gpu[build.gpu]?.[0]} go={go} />}
            {["news", "passport-notes"].includes(screen) && <Story screen={screen} go={go} />}
            {screen === "about" && (
              <About open={open} sell={sell} catalog={catalog} />
            )}
            {screen === "lot" &&
              (current ? (
                <Detail
                  key={current.id}
                  posting={posting}
                  p={current}
                  db={db}
                  edit={() => {
                    const {id, cat, name, city, price, descr, phone, condition, photo} = current;
                    W({id, cat, name, city, price, descr, phone, condition, photo});
                    go("sell");
                  }}
                  Photo={(props) => <Photo {...props} dark={dark} />}
                  me={db.me}
                  update={update}
                  checkout={() => open("checkout", current.id)}
                  inCart={cart.includes(current.id)}
                  addToCart={() => {
                    if (cart.includes(current.id)) go("cart");
                    else {
                      setCart((ids) => ids.includes(current.id) ? ids : [...ids, current.id]);
                      toast("Добавлено в корзину");
                    }
                  }}
                  add={() => {
                    setBuild({ ...build, [current.cat]: current.index });
                    go("build");
                  }}
                  love={() => save({ fav: toggle(fav, current.id) })}
                  liked={fav.includes(current.id)}
                  toast={toast}
                  status={lotStatus(current)}
                  busy={busy}
                />
              ) : (
                <Empty>
                  {!db.me.id
                    ? "Загружаем объявление…"
                    : "Объявление недоступно"}
                  <button onClick={() => catalog()}>В каталог</button>
                </Empty>
              ))}
            {screen === "catalog" && (
              <>
                <div className="row">
                  <h1>{cats[cat] || "Каталог"}</h1>
                  <button className="secondary onlymob" onClick={() => V(true)}>
                    <SlidersHorizontal size={17} />
                    Фильтры
                  </button>
                </div>
                <div className="layout">
                  {filters}
                  <div className="results">
                    <div className="row flex">
                      <div className="tabs">
                        <button
                          className={!directory ? "on" : ""}
                          onClick={() => Z(false)}
                        >
                          Объявления · {results.length}
                        </button>
                        <button
                          className={directory ? "on" : ""}
                          onClick={() => Z(true)}
                        >
                          Справочник
                        </button>
                      </div>
                      {!directory && (
                        <select
                          aria-label="Сортировка"
                          value={sort}
                          onChange={(e) => O(e.target.value)}
                        >
                          <option value="new">Сначала новые</option>
                          <option value="asc">Сначала дешевле</option>
                          <option value="desc">Сначала дороже</option>
                          <option value="rating">По оценке устройства</option>
                          <option value="popular">По популярности · заказы</option>
                        </select>
                      )}
                    </div>
                    <div className="chips">
                      {[...brands, ...models].map((v) => (
                        <button
                          key={v}
                          onClick={() => {
                            A(brands.filter((b) => b !== v));
                            J(
                              models.filter(
                                (m) => m !== v && !m.startsWith(v + " "),
                              ),
                            );
                          }}
                        >
                          {v}
                          <X size={14} />
                        </button>
                      ))}
                    </div>
                    {directory ? (
                      <section className="panel">
                        <p>
                          Моделей и вариантов в справочнике ·{" "}
                          {directoryRows.length.toLocaleString("ru-RU")}.
                          Наличие проверяется отдельно.
                        </p>
                        {directoryRows.slice(0, limit).map(([k, b, m]) => (
                          <div className="row entry" key={k + b + m}>
                            <button
                              className="grow"
                              style={{ justifyContent: "start" }}
                              onClick={() => {
                                reset(k);
                                A([b]);
                                J([b + " " + m]);
                              }}
                            >
                              <span>
                                {b} {m}
                              </span>
                              <ChevronRight size={17} />
                            </button>
                            {slots.includes(k) &&
                              inventory[k].some(
                                (i) => low(i[0]) === low(b + m),
                              ) && (
                                <button
                                  className="link"
                                  onClick={() => {
                                    U(k);
                                    querySet(b + " " + m);
                                    open("choose");
                                  }}
                                >
                                  <Box size={17} />В сборку
                                </button>
                              )}
                          </div>
                        ))}
                        {directoryRows.length > limit && (
                          <button
                            className="link"
                            onClick={() => Y(limit + 60)}
                          >
                            Показать ещё
                          </button>
                        )}
                      </section>
                    ) : results.length ? (
                      cards(results)
                    ) : (
                      <Empty>
                        С такими фильтрами нет объявлений
                        <button onClick={() => Z(true)} className="link">
                          Проверить в справочнике
                        </button>
                        <button onClick={() => reset(cat)}>
                          Сбросить фильтры
                        </button>
                      </Empty>
                    )}
                  </div>
                </div>
              </>
            )}
            {screen === "build" && (
              <>
                <div className="row flex">
                  <h1>Конфигуратор ПК</h1>
                  <div className="line">
                    <button className="link" onClick={() => setBuild(examples)}>
                      <RotateCcw size={16} />
                      Пример сборки
                    </button>
                    <button className="secondary" onClick={() => setBuild({})}>
                      Очистить
                    </button>
                  </div>
                </div>
                <div className="two">
                  <div className="panel">
                    <div className="row">
                      <h2>Моя сборка</h2>
                      <small>
                        {slots.filter((k) => inventory[k][build[k]]).length} из
                        8
                      </small>
                    </div>
                    {slots.map((k) => {
                      let item = inventory[k][build[k]];
                      return (
                        <div key={k} className="entry line">
                          <button
                            className="grow line"
                            onClick={() => {
                              U(k);
                              querySet("");
                              open("choose");
                            }}
                          >
                            <div className="thumb">
                              <Photo dark={dark} p={{ cat: k, img: item?.[3] }} />
                            </div>
                            <div className="grow">
                              <small>{cats[k]}</small>
                              <h3>{item?.[0] || "Выбрать"}</h3>
                              {item && <small>{item[2]}</small>}
                            </div>
                            <b>{item && (item[1] ? money(item[1]) : "—")}</b>
                            {item ? <Pencil size={17} /> : <Plus />}
                          </button>
                          {item && (
                            <button
                              aria-label="Убрать"
                              onClick={() => {
                                let b = { ...build };
                                delete b[k];
                                setBuild(b);
                              }}
                            >
                              <Trash2 size={17} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div>
                    <div className="panel stack">
                      <div className="row">
                        <h2>
                          {slots.some(
                            (k) => inventory[k][build[k]]?.[1] === null,
                          )
                            ? "Часть суммы"
                            : "Итого"}
                        </h2>
                        <h2>{money(total)}</h2>
                      </div>
                      <small>
                        Демонстрационные цены
                        {slots.some(
                          (k) => inventory[k][build[k]]?.[1] === null,
                        ) && " · без учёта позиций с прочерком"}
                      </small>
                      <div
                        className={"notice " + (issues.length ? "warn" : "")}
                      >
                        <div className="line">
                          {issues.length ? <TriangleAlert /> : <ShieldCheck />}
                          <b>
                            {issues.length
                              ? "Проверь совместимость"
                              : complete
                                ? "Явных конфликтов нет"
                                : "Сборка не завершена"}
                          </b>
                        </div>
                        {issues.map((t) => (
                          <p key={t}>{t}</p>
                        ))}
                        {build.case != null &&
                          !inventory.case[build.case]?.[6] && (
                            <p>
                              Для этого корпуса нет данных о допустимой высоте
                              кулера. Проверь её вручную.
                            </p>
                          )}
                      </div>
                      {build.cpu != null && build.gpu != null && (
                        <b>Рекомендуем от {power(build)} Вт</b>
                      )}
                      <details>
                        <summary>Что проверяем</summary>
                        <p>
                          Сокет, DDR, формат платы, длину видеокарты, высоту
                          кулера при наличии данных и ориентировочную мощность с
                          запасом 20%. Для части процессоров применяем
                          коэффициент к TDP. Размеры видеокарт ориентировочные.
                          Для конкретной версии сверь габариты, разъёмы,
                          крепления, поддержку BIOS и охлаждение. Все SSD
                          подборки используют M.2 NVMe.
                        </p>
                      </details>
                      <button
                        disabled={busy || buildSaved || !slots.some((slot) => inventory[slot][build[slot]])}
                        className="primary"
                        onClick={() => open("save-build")}
                      >
                        <Bookmark size={18} />
                        {buildSaved ? "Сохранено" : "Сохранить сборку"}
                      </button>
                      <button className="secondary" onClick={() => go("saved-builds")}>
                        <Bookmark size={18} /> Сохранённые сборки
                      </button>
                      <button className="secondary" onClick={() => go("gpu-guide")}>
                        <BookOpen size={18} /> Гайд по установке видеокарты
                      </button>
                    </div>
                    {complete && !issues.length ? (
                      <Fps gpu={inventory.gpu[build.gpu][4]} />
                    ) : (
                      <div className="panel fps stack">
                        <Gamepad2 />
                        <b>FPS в играх</b>
                        <p>
                          Заверши сборку и устрани несовместимости, чтобы
                          увидеть замеры.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
            {screen === "saved-builds" && (
              <>
                <h1>Сохранённые сборки</h1>
                <section className="panel stack saved-builds">
                  {savedBuilds.length === 0 && <p>Сохраните сборку в конфигураторе, чтобы вернуться к ней позже.</p>}
                  {savedBuilds.map(({ id, name, build: saved }) => (
                    <article className="saved-build" key={id}>
                      <div className="stack">
                        <strong>{name}</strong>
                        <small>{slots.map((slot) => inventory[slot][saved[slot]]?.[0]).filter(Boolean).join(" · ")}</small>
                      </div>
                      <button className="secondary" onClick={() => { setBuild({ ...saved }); go("build"); }}>Открыть</button>
                      <button disabled={busy} aria-label={`Удалить сборку ${name}`} onClick={() => save({ savedBuilds: savedBuilds.filter((entry) => entry.id !== id) }, "Сборка удалена")}><Trash2 size={18} /></button>
                    </article>
                  ))}
                  <button className="link" onClick={() => go("build")}>Открыть конфигуратор <ChevronRight size={18} /></button>
                </section>
              </>
            )}
            {screen === "fav" && (
              <>
                <h1>Избранное</h1>
                <br />
                {cards(live.filter((p) => fav.includes(p.id)))}
              </>
            )}
            {screen === "profile" && <Account db={db} update={update} products={all} go={go} open={open} save={save} busy={busy} prefs={prefs} toast={toast} />}
            {screen === "sell" && !posting && !draft.id && (
              <section className="stack panel">
                <h1>Публикация с компьютера</h1>
                <p>{desktopOnly} Там можно запустить проверку комплектующего и прикрепить результат.</p>
                <button className="primary" onClick={() => go("seller")}>Мои объявления</button>
                <button className="secondary" onClick={() => catalog()}>Перейти в каталог</button>
              </section>
            )}
            {screen === "sell" && (posting || !!draft.id) && (
              <>
                <h1>{draft.id ? "Изменить объявление" : "Новое объявление"}</h1>
                <div className="two">
                  <form
                    className="stack panel"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const action=e.nativeEvent.submitter?.value;
                      const saved=await update(draft.id ? "edit" : "create", draft.id || "", {
                        ...draft,
                        price: Number(draft.price),
                      });
                      if(saved&&["test-hardware","open-client"].includes(action)){
                        const listing=saved.lots.find(p=>p.id===saved.next);
                        if(listing)launchTester(listing,toast,action==="open-client"?"open":"download");
                      }
                    }}
                  >
                    <label>
                      Категория
                      <select
                        disabled={!!draft.id}
                        value={draft.cat}
                        onChange={(e) =>
                          W({ ...draft, cat: e.target.value, name: "" })
                        }
                      >
                        {Object.entries(cats).map(([v, t]) => (
                          <option key={v} value={v} disabled={!!globalThis.bbPages&&!usesTester(v)}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Бренд и модель
                      <input
                        readOnly={!!draft.id}
                        list="model"
                        placeholder="Например, NVIDIA GeForce GTX 1660 SUPER"
                        required
                        maxLength={180}
                        value={draft.name || ""}
                        onChange={(e) => W({ ...draft, name: e.target.value })}
                      />
                      <datalist id="model">
                        {(data[draft.cat] || [])
                          .filter((pair) =>
                            has(pair.join(" "), draft.name || ""),
                          )
                          .slice(0, 80)
                          .map((pair) => (
                            <option
                              key={pair.join(" ")}
                              value={pair.join(" ")}
                            />
                          ))}
                      </datalist>
                    </label>
                    <div className="line">
                      <label className="grow">
                        Цена, ₽
                        <input
                          type="number"
                          min="1"
                          max="99999999"
                          required
                          value={draft.price || ""}
                          onChange={(e) =>
                            W({ ...draft, price: e.target.value })
                          }
                        />
                      </label>
                      <label className="grow">
                        Город
                        <input
                          required
                          maxLength={60}
                          value={draft.city || ""}
                          onChange={(e) =>
                            W({ ...draft, city: e.target.value })
                          }
                        />
                      </label>
                    </div>
                    <ListingContact draft={draft} change={W} />
                    <label>
                      Описание
                      <textarea
                        value={draft.descr || ""}
                        maxLength={1200}
                        placeholder="Комплектация, история использования, дефекты"
                        onChange={(e) => W({ ...draft, descr: e.target.value })}
                      />
                    </label>
                    <label>
                      Фотография
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          try {
                            let file = e.target.files[0];
                            if (!file) return;
                            const bitmap = await createImageBitmap(file),
                              canvas = document.createElement("canvas"),
                              s = Math.min(
                                1,
                                600 / Math.max(bitmap.width, bitmap.height),
                              );
                            canvas.width = bitmap.width * s;
                            canvas.height = bitmap.height * s;
                            canvas
                              .getContext("2d")
                              .drawImage(
                                bitmap,
                                0,
                                0,
                                canvas.width,
                                canvas.height,
                              );
                            let photo = canvas.toDataURL("image/jpeg", 0.72);
                            if (photo.length >= 300000) throw Error();
                            W((x) => ({ ...x, photo }));
                          } catch {
                            toast("Выбери другое изображение");
                          }
                        }}
                      />
                    </label>
                    {!draft.id&&usesTester(draft.cat)?<>
                      <button value="test-hardware" className="primary" disabled={busy}>Проверить комплектующее</button>
                      <small>Проверка доступна для GPU, CPU, ОЗУ, SSD, HDD и материнских плат. Черновик сохранится, затем скачается установщик ByteBridge для Windows x64. После проверки результат появится в объявлении.</small>
                      <button value="open-client" className="secondary" disabled={busy}>Клиент уже установлен</button>
                      <button value="save" className="link" disabled={busy}>Сохранить черновик</button>
                    </>:<button className="primary" disabled={busy}>
                      {draft.id ? "Сохранить изменения" : "Перейти к диагностике"}
                    </button>}
                  </form>
                  <div className="panel stack">
                    <div className="cover">
                      <Photo dark={dark} p={draft} />
                    </div>
                    <h2>{draft.name || cats[draft.cat]}</h2>
                    <b>{money(+draft.price || 0)}</b>
                    <p>
                      {draft.id ? "Данные проверки защищены от редактирования." : usesTester(draft.cat) ? "Для проверки используйте компьютер с продаваемым комплектующим. Установщик откроет нужную категорию." : "После создания черновика откройте диагностику и подтвердите публикацию. Демо не подтверждает исправность."}
                    </p>
                  </div>
                </div>
              </>
            )}
            {screen === "seller" && (
              <>
                <div className="row flex">
                  <h1>Мои объявления</h1>
                  {posting && <button className="primary" onClick={sell}><Plus />Добавить</button>}
                </div>
                <br />
                <div className="panel">
                  {db.lots
                    .filter((p) => p.seller === db.me.id)
                    .map((p) => (
                      <button
                        key={p.id}
                        className="entry row"
                        onClick={() => open("lot", p.id)}
                      >
                        <b>{p.name}</b>
                        {lotStatus(p)}
                        <ChevronRight />
                      </button>
                    ))}
                  {!db.lots.some((p) => p.seller === db.me.id) && (
                    <Empty>{posting ? "Создай первое объявление" : "У вас пока нет объявлений. Разместить товар можно с компьютера."}</Empty>
                  )}
                </div>
              </>
            )}
            {screen === "seller" && <>
              <Correspondence db={db} open={open} update={update} busy={busy} seller />
              <section className="panel order"><h2>Заказы покупателей</h2>
                {db.orders.filter(o => db.lots.some(p => p.id === o.lot && p.seller === db.me.id)).map(o => {
                  const item = db.lots.find(p => p.id === o.lot);
                  return <div key={o.id} className="row flex entry"><button className="link" onClick={()=>open("lot",item.id)}>{item.name}</button><span>{money(item.price)} · {statuses[o.state]}</span>{o.buyerReport&&<Comparison before={item.hardwareCheck} report={o.buyerReport}/>}</div>;
                })}
                <small>Комиссия 0%. Выплаты пока не подключены.</small>
              </section></>}
            {screen === "orders" && (
              <>
                <h1>Мои заказы</h1>
                <Correspondence db={db} open={open} update={update} busy={busy} />
                <br />
                {!db.orders.filter((o) => o.buyer === db.me.id).length && (
                  <Empty>
                    Здесь появятся твои заказы
                    <button className="primary" onClick={() => catalog()}>
                      В каталог
                    </button>
                  </Empty>
                )}
                {db.orders
                  .filter((o) => o.buyer === db.me.id)
                  .map((o) => {
                    let p = all.find((p) => p.id === o.lot);
                    return (
                      <div key={o.id} className="panel stack order">
                        <div className="row flex">
                          <button
                            className="line"
                            onClick={() => open("lot", o.lot)}
                          >
                            <div className="thumb">
                              <Photo dark={dark} p={p} />
                            </div>
                            <b>{p.name}</b>
                          </button>
                          <span>{statuses[o.state]}</span>
                        </div>
                        <small>
                          Тестовая сделка ·{" "}
                          {new Date(o.created).toLocaleString("ru-RU")} ·{" "}
                          {money(p.price)}
                        </small>
                        {o.state === "ordered" && (
                          <button
                            className="primary"
                            onClick={() => update("receive", o.id)}
                          >
                            Подтвердить получение
                          </button>
                        )}
                        {usesTester(p.cat)&&!p.report&&!o.invalidSignature&&!p.invalidSignature&&<BuyerCheck order={o} p={p} busy={busy} update={update} toast={toast} />}
                        {o.invalidSignature ? <p role="alert">Подпись проверки не подтверждена</p> : o.recheck && <ReportFacts report={o.recheck} />}
                        {o.state === "received" && p.report && <TestConnection id={o.id} purpose="recheck" db={db} update={update} busy={busy} toast={toast} />}
                        {o.state === "received" && (
                          <div className="line flex">
                            {p.report || p.invalidSignature ?
                              o.recheck?.comparison === "MATCH" && o.recheck.result === "PASS" && !p.invalidSignature &&
                              <button className="primary" disabled={busy} onClick={()=>update("check",o.id,{confirm:true,reportId:o.recheck.id})}>Подтвердить соответствие</button>
                              : !usesTester(p.cat)&&<button className="primary" onClick={() => open("check", o.id)}>Повторная диагностика</button>}
                            <button
                              className="secondary"
                              onClick={() => open("dispute", o.id)}
                            >
                              Открыть спор
                            </button>
                          </div>
                        )}
                        {o.state === "done" && p.seller !== "demo" && <Review order={o} update={update} busy={busy} />}
                        {o.note && <p>{o.note}</p>}
                        {o.decision && <b>{outcomes[o.decision]}</b>}
                        {o.result && <b>Решение · {o.result}</b>}
                      </div>
                    );
                  })}
              </>
            )}
            {screen === "admin" && db.me.admin && (
              <>
                <h1>Администрирование</h1>
                <br />
                <div className="tabs flex">
                  {Object.entries({
                    lots: "Объявления",
                    users: "Пользователи",
                    tests: "Проверки",
                    disputes: "Споры",
                    profiles: "Профили GPU", support: "Поддержка", deals: "Заказы",
                    analytics: "Аналитика", history: "История",
                  }).map(([k, t]) => (
                    <button
                      key={k}
                      onClick={() => H(k)}
                      className={tab === k ? "on" : ""}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <br />
                <section className="panel">
                  {tab === "support" && <Support db={db} busy={busy} update={update} admin />}
                  {tab === "profiles" && <TestProfiles db={db} busy={busy} update={update} />}
                  {tab === "deals" && <><h2>Заказы и расчёты</h2><p>Доставка и выплаты в тестовой версии не проводятся.</p>
                    {db.orders.map(o => {
                      const p = all.find(p => p.id === o.lot);
                      return <article className="entry stack" key={o.id}><div className="row flex"><button className="link" onClick={()=>open("lot",o.lot)}>{p?.name}</button><b>{money(p?.price || 0)}</b></div>
                        <small>{statuses[o.state]} · {new Date(o.created).toLocaleString("ru-RU")}</small>
                        {o.recheck && <ReportFacts report={o.recheck} />}{o.decision && <b>{outcomes[o.decision]}</b>}
                      </article>;
                    })}</>}
                  {tab === "analytics" && <Stats db={db} all={all} />}
                  {tab === "history" && <div className="admin-log"><h2>Последние действия</h2>{db.activity.map(a => <div key={a.id} className="entry"><b>{db.members.find(m => m.id === a.actor)?.name} · {a.action==="duplicate-unit-review"?"Повторный отпечаток в другом объявлении":a.action}</b><small>{new Date(a.created).toLocaleString("ru-RU")} · {a.ref}</small></div>)}</div>}
                  {tab === "lots" &&
                    (db.lots.length ? (
                      db.lots.map((p) => (
                        <div key={p.id} className="row entry flex">
                          <button
                            className="link"
                            onClick={() => open("lot", p.id)}
                          >
                            {p.name}
                          </button>
                          {lotStatus(p)}
                          {["published", "hidden"].includes(p.state) && (
                            <button
                              className="secondary"
                              onClick={() =>
                                update(
                                  p.state === "published" ? "hide" : "restore",
                                  p.id,
                                )
                              }
                            >
                              {p.state === "published" ? "Снять" : "Вернуть"}
                            </button>
                          )}
                        </div>
                      ))
                    ) : (
                      <Empty>Пользователи ещё не добавили товары</Empty>
                    ))}
                  {tab === "users" &&
                    db.members.map((m) => (
                      <div className="entry row flex moderator" key={m.id}>
                        <b>{m.name}</b>
                        <label>Статус продавца<select disabled={busy} value={m.badge} onChange={e=>update("badge",m.id,{badge:e.target.value})}>{badges.map(b => <option key={b}>{b}</option>)}</select></label>
                        {m.role === "admin" ? (
                          "Администратор"
                        ) : (
                          <button
                            className="secondary"
                            onClick={() => update("block", m.id)}
                          >
                            {m.blocked ? "Разблокировать" : "Заблокировать"}
                          </button>
                        )}
                      </div>
                    ))}
                  {tab === "tests" &&
                    (db.checks.length ? (
                      db.checks.map((t) => (
                        <div className="entry row flex" key={t.id}>
                          <b>
                            {
                              all.find(
                                (p) =>
                                  p.id === t.ref ||
                                  p.id ===
                                    db.orders.find((o) => o.id === t.ref)?.lot,
                              )?.name
                            }
                          </b>
                          <small>
                            {new Date(t.created).toLocaleString("ru-RU")}
                          </small>
                          <button
                            className="link"
                            onClick={() =>
                              open(
                                "lot",
                                db.orders.find((o) => o.id === t.ref)?.lot ||
                                  t.ref,
                              )
                            }
                          >
                            {t.result}
                          </button>
                          {t.invalidSignature && <p role="alert">Подпись этой проверки не подтверждена</p>}
                          {t.report && <details className="check-details">
                            <summary>Отчёт за {new Date(t.created).toLocaleString("ru-RU")}</summary>
                            <ReportFacts report={t.report} />
                          </details>}
                        </div>
                      ))
                    ) : (
                      <Empty>Проверок пока нет</Empty>
                    ))}
                  {tab === "disputes" &&
                    (db.orders.some((o) => o.note) ? (
                      db.orders
                        .filter((o) => o.note)
                        .map((o) => (
                          <div className="entry stack" key={o.id}>
                            <b>{all.find((p) => p.id === o.lot)?.name}</b>
                            {o.note}
                            {o.buyerReport&&<Comparison before={all.find(p=>p.id===o.lot)?.hardwareCheck} report={o.buyerReport}/>}
                            {o.decision && <b>{outcomes[o.decision]}</b>}
                            {o.recheck && <ReportFacts report={o.recheck} />}
                            {o.result || (
                              <button
                                className="primary"
                                onClick={() => open("resolve", o.id)}
                              >
                                Разобрать спор
                              </button>
                            )}
                          </div>
                        ))
                    ) : (
                      <Empty>Открытых споров нет</Empty>
                    ))}
                </section>
              </>
            )}
          </>
        )}
      </main>
      <footer className="wrap row flex">
        <button className="word" onClick={() => go("home")}>
          <Logo />
          <b><span className="brand-byte">Byte</span><span className="brand-bridge">Bridge</span></b>
        </button>
        <button onClick={() => go("hub")}>Журнал</button>
        <button onClick={() => go("about")}>О ByteBridge</button>
        <button onClick={() => go("profile")}>Личный кабинет</button>
        {db.me.admin && (
          <button onClick={() => go("admin")}>Администрирование</button>
        )}
      </footer>
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) M("");
          }}
        >
          <div
            className={"dialog stack " + modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby={modal === "city" ? "city-title" : modal === "save-build" ? "save-build-title" : undefined}
          >
            <button
              className="close"
              aria-label="Закрыть"
              onClick={() => M("")}
            >
              <X />
            </button>
            {modal === "holiday" && (
              <>
                <h2>С новым годом и новой видеокартой</h2>
                <p>Предложение со скидкой 50% на доставку показано для демонстрации новогодней кампании ByteBridge.</p>
                <p>Сейчас заказы тестовые. Сроки акции, города доставки и окончательная стоимость появятся после подключения службы доставки.</p>
                <button className="primary" onClick={() => catalog("gpu")}>Посмотреть видеокарты</button>
              </>
            )}
            {modal === "city" && (
              <CityPicker current={city} listings={live.map((p) => p.city)} choose={(value) => {
                setCity(value);
                Y(30);
                M("");
              }} />
            )}
            {modal === "save-build" && (
              <form className="stack" onSubmit={async (event) => {
                event.preventDefault();
                const name = new FormData(event.currentTarget).get("name").trim();
                if (!name) return toast("Введите название сборки");
                const entry = { id: crypto.randomUUID(), name, build };
                if (await save({ build, savedBuilds: [entry, ...savedBuilds] }, "Сборка сохранена в профиле")) {
                  Save(true);
                  M("");
                }
              }}>
                <h2 id="save-build-title">Сохранить сборку</h2>
                {savedBuilds.length >= 30 ? (
                  <p>В профиле уже 30 сборок. Удалите одну, чтобы сохранить новую.</p>
                ) : (
                  <>
                    <label>Название<input name="name" autoFocus required maxLength={60} placeholder="Игровой ПК" /></label>
                    <button className="primary" disabled={busy}>Сохранить</button>
                  </>
                )}
              </form>
            )}
            {modal === "categories" && (
              <>
                <h2>Каталог</h2>
                <button className="link" onClick={() => catalog()}>
                  Все комплектующие <ChevronRight />
                </button>
                {categoryList()}
              </>
            )}
            {modal === "choose" && (
              <>
                <h2>{cats[pick]}</h2>
                <input
                  placeholder="Поиск по названию и характеристикам"
                  value={query}
                  onChange={(e) => querySet(e.target.value)}
                />
                <label className="line">
                  <input
                    type="checkbox"
                    checked={compat}
                    onChange={(e) => K(e.target.checked)}
                  />
                  Только без конфликтов
                </label>
                {inventory[pick].map((item, i) => {
                  let b = { ...build, [pick]: i },
                    warnings = problems(b).filter(
                      (x) =>
                        !problems({ ...build, [pick]: undefined }).includes(x),
                    );
                  return !has(item[0] + " " + item[2], query) ||
                    (compat && warnings.length) ? null : (
                    <button
                      key={i}
                      className="entry line"
                      onClick={() => {
                        setBuild(b);
                        M("");
                      }}
                    >
                      <div className="thumb">
                        <Photo dark={dark} p={{ img: item[3] }} />
                      </div>
                      <div className="grow">
                        <b>{item[0]}</b>
                        <small>{item[2]}</small>
                        {warnings.map((w) => (
                          <small className="err" key={w}>
                            {w}
                          </small>
                        ))}
                      </div>
                      <b>{item[1] ? money(item[1]) : "—"}</b>
                      {build[pick] === i && <Check size={18} />}
                    </button>
                  );
                })}
                {inventory[pick].every(
                  (item, i) =>
                    !has(item[0] + " " + item[2], query) ||
                    (compat &&
                      problems({ ...build, [pick]: i }).some(
                        (t) =>
                          !problems({ ...build, [pick]: undefined }).includes(
                            t,
                          ),
                      )),
                ) && <p>Нет подходящих вариантов. Измени запрос или фильтр.</p>}
              </>
            )}
            {modal === "lookup" && <Lookup lots={live} open={open} />}
            {modal === "checkout" && current && (
              <>
                <h2>Оформление заказа</h2>
                <p>
                  {current.name} · {money(current.price)}
                </p>
                <p>
                  Это пробный заказ без списания денег и отправки товара.
                  Подтверди получение в заказах, чтобы проверить сценарий
                  повторной диагностики.
                </p>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => update("buy", current.id)}
                >
                  Создать тестовый заказ
                </button>
              </>
            )}
            {modal === "check" && (
              <>
                <h2>Повторная диагностика</h2>
                <p>
                  Выбери результат для демонстрации. При несовпадении
                  автоматически откроется спор.
                </p>
                <button
                  className="primary"
                  onClick={() => update("check", focus)}
                >
                  Устройство совпадает
                </button>
                <button
                  className="secondary"
                  onClick={() => update("check", focus, { mismatch: true })}
                >
                  Обнаружена подмена
                </button>
              </>
            )}
            {["resolve", "dispute"].includes(modal) && (
              <>
                <h2>
                  {modal === "resolve" ? "Решение по спору" : "Открыть спор"}
                </h2>
                <p>{order?.note}</p>
                {modal === "resolve" && <label>Итог разбора<select value={decision} onChange={e=>setDecision(e.target.value)}>{Object.entries(outcomes).map(([v,t]) => <option value={v} key={v}>{t}</option>)}</select><small>Деньги автоматически не возвращаются.</small></label>}
                <textarea
                  value={note}
                  maxLength={600}
                  onChange={(e) => N(e.target.value)}
                  placeholder="Комментарий"
                />
                <button
                  className="primary"
                  disabled={!note.trim()}
                  onClick={() => update(modal, focus, { note, kind:decision })}
                >
                  {modal === "resolve" ? "Закрыть спор" : "Отправить"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {flash && (
        <div className="toast" role="status">
          {flash}
        </div>
      )}
    </div>
  );
}
