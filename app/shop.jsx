import {Configurator} from "./configurator";
import {FounderBadge,SubscriptionProvider,SubscriptionRoute} from "./subscriptions.jsx";
import {ListingLimits,RenewalChoice,SellerButtons} from "./listing-services.jsx";
import {compatibleCandidate,loadDraft,storeDraft,selection,evaluateBuild} from "./build-selection.js";
import {WhyGuide} from "./why-guide";
import {TesterGuide} from "./tester-guide";
import {TesterLanding} from "./tester-landing";
import {NotebookGuide} from "./notebook-guide";
import {bbIsExample,bbExamples} from "./buyer-examples.js";
"use client";
import ListingCity from "./listing-city";
import {Gallery,PhotoEditor,VideoEditor} from "./gallery";
import {useSubscription} from "./subscriptions.jsx";
import Admin from "./admin";
import Logo from "./logo";
import { gradeBands } from "./condition.js";
import { canPost, observeLayout, publishing, desktopOnly } from "./publishing";
import {NotebookOrder,PortableNotebook,launchNotebook} from "./laptop-view";
import { usesTester, launchTester, BuyerCheck, Comparison } from "./tester";
import { Sun, Moon } from "lucide-react";
import { badges, outcomes } from "./moderation";
import { Support, TestProfiles, DiagnosticFilters, ListingCondition, ListingContact, Correspondence, Review, Stats } from "./trade";
import { isNewListing, newListingNotice } from "./api/market.js";
import { matchesDiagnostics, compareListings } from "./catalog";
import { CatalogFeed, useListingViews } from "./promoted-feed.jsx";
import { PublicPassport, ReportFacts, TestConnection } from "./hardware";
import { Following, SellerPage, OrderSeller, ListingDescription, Detail, Passport, BuyerAdvice, Lookup, About } from "./details";
import { BrandHeader } from "./brand";
import {stripBrand} from "./brand-identity.js";
import Account from "./account";
import {MyTest} from "./my-test";
import { Promotions } from "./promotions";
import { passportId } from "./passport";
import { Assembly } from "./journal";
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
  Cpu, Laptop,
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
  problems,
  seeds,
  colorFor,
} from "./parts";
const toggle = (a, v) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);
const low = (s) => s.toLowerCase().replace(/[^а-яa-z0-9ё]/gi, "");
const has = (s, q) => low(s).includes(low(q));
const statuses = {
  draft: "Черновик",
  ready: "К публикации",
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
const lotStatus = p => p.state==="ready"&&!isNewListing(p) ? (p.hardwareCheck?"Отчёт получен":"Паспорт готов") : statuses[p.state];
const defaults = { fav: [], dark: true, build: {}, savedBuilds: [] };
function Photo({ p, dark = false }) {
  if(p.cat==="laptop"){
    dark=false;
    if(!p.photo&&!p.photos?.length&&p.seller!=="demo"&&p.name)
      return <span className="bb-no-laptop-photo"><Laptop size={42} aria-hidden="true"/>Нет фото</span>;
    if(!p.photo&&p.photos?.length)p={...p,photo:p.photos[0]};
  }
  let n = p.img ?? pic(p.cat);
  return p.photo || n >= 0 ? (
    <img
      className="part"
      alt={p.name || cats[p.cat]}
      loading="lazy" decoding="async"
      src={p.photo || (dark ? "/parts/p" : "/p") + n + ".webp"}
    />
  ) : (
    <Cpu size={48} />
  );
}
function ProductCard({p,dark,label,status,onClick,children,tools,link,action,placements}){
  return <article className="card" data-feed-lot={placements&&p.seller!=="demo"?p.id:undefined}>
    {link || <button className="hit" aria-label={action||p.name+", "+label} onClick={onClick}/>}
    <div className="picture">
      <Photo dark={dark} p={p}/>
      {placements?.has(p.id)&&<span className="bb-feed-label">Продвижение</span>}
      {!isNewListing(p)&&p.grade && <span className="bb-letter" aria-label={"Класс "+p.grade}>{p.grade}</span>}
      {tools}
    </div>
    {status && <div className="seller-card-status" data-state={status}>{label}</div>}
    {isNewListing(p)&&<small className="bb-new-note">{newListingNotice}</small>}
    {p.laptopReport?.schema==="bb-laptop-basic-1"&&!label?.startsWith?.("Базовый паспорт")&&<small>Базовый паспорт · без оценки</small>}
    {children}
  </article>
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
      .then(set).catch(()=>set([]));
  }, []);
  const rows = data.filter((x) => x.fps[gpu]),
    sizes = [...new Set(rows.map((x) => x.resolution))],
    active = sizes.includes(res) ? res : sizes[0],
    shown = rows.filter((x) => x.resolution === active);
  return (
    <section className="fps">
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
function ListingMedia({pilot,...props}){
  const {data}=useSubscription()||{}
  return <><PhotoEditor {...props} limit={pilot?data?.media?.photos??30:10}/>
    {pilot&&<VideoEditor {...props} limit={data?.media?.videos??5}/>}</>
}
export default function Shop({ initialId = "" }) {
  const [db, D] = state({
      pilot: Boolean(globalThis.bbPages?.pilot),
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
    [tab, H] = state("overview"),
    [draft, W] = state({ cat: "gpu" }),
    [note, N] = state(""),
    [decision, setDecision] = state("reviewed"),
    [directory, Z] = state(false),
    [limit, Y] = state(30),
    [compat, K] = state(false),
    [buildSaved, Save] = state(false);
  const posting = React.useSyncExternalStore(observeLayout, canPost, () => false);
  const { city, setCity, cart, setCart } = useMarketPreferences(db.pilot?db.me.id||"loading":null);
  const timer = useRef(),
    loaded = useRef(false),
    lock = useRef(false);
  const { fav, dark, build, savedBuilds } = prefs;
  const [checkFit,filterFit]=state(false);
  const [returnSlot,setReturnSlot]=state(()=>{try{return sessionStorage.getItem("bb.build.return")||""}catch{return ""}});
  function rememberSlot(k){
    setReturnSlot(k);
    try{if(k)sessionStorage.setItem("bb.build.return",k);else sessionStorage.removeItem("bb.build.return")}catch{}
  }
  function chooseBuild(k){
    rememberSlot(k);
    if(slots.includes(k))catalog(k);else go(k);
  }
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
      if(db.pilot&&["publish","restore","hide","trash","edit","create"].includes(a?.type))window.dispatchEvent(new Event("bb-listings-changed"));
      if (!r.ok) throw Error(d.error);
      if(!loaded.current&&d.pilot){ HomeSort("relevant"); O("relevant"); }
      D(d);
      if (!loaded.current || a?.type === "prefs") {
        P({ ...defaults, ...d.prefs,...(!loaded.current&&globalThis.bbPages?{build:loadDraft(d.pilot?d.me.id:null)??d.prefs?.build??{}}:{}) });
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
  const onlyVerified=screen==="tester-buy";
  const needsDirectory=onlyVerified||screen==="catalog"||screen==="sell"||directory;
  useEffect(()=>{
    if(!needsDirectory||Object.keys(data).length)return;
    const controller=new AbortController();
    fetch("/data/parts.json",{signal:controller.signal})
      .then(response=>{if(!response.ok)throw Error();return response.json()})
      .then(Data)
      .catch(()=>{if(!controller.signal.aborted)toast("Не удалось загрузить справочник")});
    return ()=>controller.abort();
  },[needsDirectory,data]);
  useEffect(() => {
    const controller = new AbortController();
    const status = () => { if (!controller.signal.aborted) api(); };
    queueMicrotask(status);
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
    if(loaded.current)try{localStorage.setItem("bytebridge.guide.theme",dark?"dark":"light")}catch{}
  }, [dark,prefs]);
  useEffect(() => {
    document.body.style.overflow = modal || mobile ? "hidden" : "";
  }, [modal, mobile]);
  const all = [...db.lots, ...(db.pilot&&!db.showDemo?[]:seeds)],
    live = all.filter((x) => x.state === "published" && !x.invalidSignature),
    nearby = live.filter((p) => !city || cityKey(p.city) === cityKey(city)),
    current = all.find((p) => p.id === focus),
    order = db.orders.find((o) => o.id === focus);
  const activation=useListingViews(db.pilot,db.me.id,screen,current);
  useEffect(() => {
    document.title =
      screen === "tester" ? "ByteBridge Tester — бесплатная диагностика ПК для Windows" :
      screen === "lot" && current
        ? current.name + " — ByteBridge"
        : "ByteBridge — комплектующие для ПК";
  }, [screen, current?.name]);
  const go = (s) => {
    if(s==="build")rememberSlot("");
    if (s !== screen)
      history.pushState({ screen: s, fromTester:screen==="tester"&&s==="tester-guide", from:s.startsWith("vendor/")?screen:undefined }, "", s === "home" ? "/" : "/#" + s);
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
    filterFit(false);
    C(k);
    A([]);
    J([]);
    R(["", ""]);
    G([]);
    setDiagnostics({});
    Q("");
    Z(false);
    Y(30);
    O(db.pilot?"relevant":"new");
  };
  const catalog = (k = "", q = "") => {
    reset(k);
    Q(q);
    go("catalog");
  };
  const selectCat = (k) => {
    reset(k);
    if (screen !== "catalog"&&!onlyVerified) go("catalog");
  };
  const sell = !posting ? null : () => {
    W({ cat: cat||"gpu" });
    go("sell");
  };
  const setBuild = (b) => {
    P({ ...prefs, build: b });
    if(globalThis.bbPages)try{storeDraft(b,db.pilot?db.me.id:null)}catch{toast("Не удалось сохранить черновик в браузере")}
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
        "trash", "recover", "hide",
        "restore",
        "block",
        "answer", "question", "review", "support", "reply", "badge", "rules",
      ].includes(type)
    ) {
      M("");
      toast(db.pilot&&type==="support"?"Обращение принято. Ответ появится в центре поддержки.":"Изменения сохранены");
    }
    return d;
  };
  const pairs = useMemo(() => {
    const list = cat ? [...(data[cat] || [])] : [];
    for (const p of [...db.lots, ...(db.pilot&&!db.showDemo?[]:seeds)].filter(x => x.state === "published" && !x.invalidSignature))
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
      (!onlyVerified || (!isNewListing(p)&&db.pilot && p.hardwareCheck?.signed && p.hardwareCheck.state==="completed" && !p.invalidSignature)) &&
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
  const summary=evaluateBuild(build,live);
  const known=summary.base;
  const choosing=returnSlot===cat&&slots.includes(cat);
  const results = nearby.filter(matches).filter(p=>!choosing||!checkFit||compatibleCandidate(known,p)).sort(compareListings(sort, db.popularity));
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

  const mark = stripBrand({screen,current,draft,brands,models,results,cat,modal,pick,inventory,build:known});
  const color = colorFor(mark);
  const feed = bbFresh(live,db.me.city||city,cityKey,homeSort);
  const singleTest=screen.startsWith("tests/");
  const accountScreen=screen==="profile"||screen==="tests";
  const quickCategory=/^tester-sale\/(gpu|cpu|ram|ssd|hdd|mb)$/.exec(screen)?.[1];
  const pairing=/^tester-profile\/([a-f0-9]{32})$/.exec(screen)?.[1];
  const paired=!!pairing&&db.prefs?.linkedTesters?.includes(pairing);
  const targetDraft=/^tester-draft\/([a-f0-9-]{36})$/.exec(screen)?.[1];
  const prepared=targetDraft&&db.lots.find(p=>p.id===targetDraft&&p.seller===db.me.id&&p.state==="ready"&&p.hardwareCheck?.signed&&p.hardwareCheck.state==="completed"&&!p.invalidSignature);
  useEffect(()=>{
    if(!prepared)return;
    const {id,cat,name,price,descr,phone,condition,photo,photos}=prepared;
    W({id,cat,name,price,descr,phone,condition,photo,photos,videos:prepared.videos,city:prepared.city||city||""});
    go("sell");
  },[prepared?.id]);
  const createFromTest=r=>{W({cat:r.kind,name:r.model,testId:r.historyId});go("sell")};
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
  function cards(arr, sellerView = false, placements = null) {
    return arr.length ? (
      <div className="cards">
        {arr.map((p) => (
          <ProductCard key={p.id} p={p} placements={placements} dark={dark} status={sellerView?p.state:null} label={lotStatus(p)} link={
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
              aria-label={sellerView ? p.name + ", " + lotStatus(p) : p.name}
            />
            } tools={
              <button
                aria-label="В избранное"
                className={"heart " + (fav.includes(p.id) ? "liked" : "")}
                onClick={() => save({ fav: toggle(fav, p.id) })}
              >
                <Heart size={21} />
              </button>
            }>
            <strong>{money(p.price)}</strong>
            <h3>{p.name}</h3>
            <small>{p.spec || cats[p.cat]}</small>
            <small className="town">{bbIsExample(p)?"Демо · "+bbExamples[p.id][1]:p.city+(p.demo?" · Демо":"")}</small>
            {db.pilot&&sellerView&&<SellerButtons p={p}/>}
          </ProductCard>
        ))}
      </div>
    ) : (
      <Empty>
        Объявлений пока нет
        {city ? (
          <button className="link" onClick={() => setCity("")}>Смотреть во всех городах</button>
        ) : (
          db.pilot&&!live.length&&sell?<button className="link" onClick={sell}>Создать объявление</button>:<button className="link" onClick={() => catalog()}>Смотреть весь каталог</button>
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
    <SubscriptionProvider db={db}>
    <div className="site" data-screen={singleTest?"lot":accountScreen?"profile":screen} style={{ "--brand": color }}>
      {/* Use the same ink palette for WebGL and Canvas, including paused frames. */}
      <svg width="0" height="0" aria-hidden="true" focusable="false" style={{position:"absolute"}}>
        <defs>
          <filter id="bb-paper-ink" colorInterpolationFilters="sRGB" x="0%" y="0%" width="100%" height="100%">
            {/* Extract density and the warm highlights separately. Preserve transparency. */}
            <feColorMatrix values="0 -.27 -.16 0 .47   1 0 -1 0 0   0 0 0 0 0   0 0 0 1 0" />
            <feColorMatrix values="1 .83 0 0 0   1 .31 0 0 .012   1 -.28 0 0 .035   0 0 0 1 0" />
          </filter>
        </defs>
      </svg>
      {!accountScreen && <header ref={headerRef} className={screen === "lot"||singleTest ? "product-header" : undefined}>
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
          <button className="mobile-filter" aria-label="Открыть фильтры" onClick={() => { if (screen !== "catalog"&&!onlyVerified) catalog(); V(true); }}><SlidersHorizontal size={21} /></button>
          </div>
          <button className="city-trigger" aria-label={`Выбрать город: ${city || "Все города"}`} onClick={() => open("city")}>
            <MapPin size={19} /><span>{city || "Все города"}</span><ChevronDown size={14} />
          </button>
          <div className="nav-actions">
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
          </div>
        </nav>
      </header>}
      {!accountScreen && <BrandHeader brand={mark} screen={screen} go={go} />}
      <main className="wrap">
        {returnSlot&&screen!=="build"&&screen!=="pc-guide"&&<div className="pc-return"><button className="link" onClick={()=>go("build")}><ChevronLeft size={17}/>К конфигуратору</button>
        <span>{summary.count} / 8 · {money(summary.total)}</span><button aria-label="Скрыть возврат" onClick={()=>rememberSlot("")}><X size={15}/></button></div>}
        {screen === "home" ? (
          <>
            {!db.pilot&&<Promotions catalog={catalog} sell={sell} />}
            {categoryList(true)}
            <div className="row title feedtitle">
              <h1>Свежие объявления</h1>
              <select
                aria-label="Сортировка"
                value={homeSort}
                onChange={(e) => HomeSort(e.target.value)}
              >
                {db.pilot&&<option value="relevant">По актуальности</option>}
                <option value="new">Сначала новые</option>
                <option value="asc">Сначала дешевле</option>
                <option value="desc">Сначала дороже</option>
              </select>
            </div>
            {db.pilot?<CatalogFeed products={feed} cards={cards} sort={homeSort} viewer={db.me.id}
              activate={activation} home region={db.me.city||city} size={expanded?feed.length:15}/>:
              cards(feed.slice(0, expanded ? feed.length : 15))}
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
                  singleTest?go("tests"):screen==="subscriptions"?go("profile"):screen.startsWith("orders/") ? go("orders") : screen.startsWith("vendor/") || screen === "lot" ? returnFromItem() : go("home")
                }
              >
                <ChevronLeft size={17} />
                {singleTest?"Мои тесты":screen==="subscriptions"?"Мой профиль":screen.startsWith("orders/") ? "Мои заказы" : screen.startsWith("vendor/") || screen === "lot" ? "Назад" : "Главная"}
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
            {screen.startsWith("verify-notebook/")&&<PortableNotebook key={screen} code={screen.slice("verify-notebook/".length)}/>}
            {screen === "passport" && <PublicPassport local={db.lots.find(p=>p.id===focus&&p.laptopReport&&!p.invalidSignature&&["published","reserved","sold"].includes(p.state))} BuyerAdvice={BuyerAdvice} key={focus} id={focus} Passport={Passport} toast={toast} open={open} />}
            {screen === "pc-guide" && <Assembly go={go} fromBuild={returnSlot==="pc-guide"} />}
            {screen === "why-bytebridge" && <WhyGuide go={go} />}
            {screen === "tester-guide" && <TesterGuide go={go} fromTester={globalThis.history?.state?.fromTester} />}
            {screen === "tester" && <TesterLanding go={go} />}
            {screen === "notebook-guide" && <NotebookGuide go={go} />}
            {screen === "hub" && <ContentHub go={go} />}
            {screen === "gpu-guide" && <GpuGuide gpu={summary.rows.gpu?.[0]} go={go} />}
            {["news", "passport-notes"].includes(screen) && <Story screen={screen} go={go} />}
            {screen === "about" && (
              <About open={open} sell={sell} catalog={catalog} />
            )}
            {db.pilot&&screen==="lot"&&current?.seller===db.me.id&&current&&current.state!=="published"&&<ListingLimits go={go}/>}
            {screen === "lot" &&
              (current ? (
                <Detail
                  go={go}
                  key={current.id}
                  posting={posting}
                  p={current}
                  db={db}
                  edit={() => {
                    const {id, cat, name, city, price, descr, phone, condition, photo, photos} = current;
                    W({id, cat, name, city, price, descr, phone, condition, photo, photos,videos:current.videos,renameNotebook:cat==="laptop"&&current.state==="draft"&&!current.notebookPin});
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
                    setBuild({ ...build, [current.cat]: selection(current) });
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
            {(screen === "catalog" || onlyVerified) && (
              <>
                <div className="row">
                  <h1>{onlyVerified?"С подтверждённым паспортом":cats[cat] || "Каталог"}</h1>
                  {onlyVerified&&<button className="secondary" onClick={()=>catalog()}>Весь каталог</button>}
                  <button className="secondary onlymob" onClick={() => V(true)}>
                    <SlidersHorizontal size={17} />
                    Фильтры
                  </button>
                </div>
                {onlyVerified&&!db.pilot&&<p>В демоверсии нет объявлений с подтверждением сервера. Примеры можно посмотреть в общем каталоге.</p>}
                <div className="layout">
                  {filters}
                  <div className="results">
                    {choosing&&!directory&&<label className="pc-filter"><input type="checkbox" checked={checkFit} onChange={e=>filterFit(e.target.checked)}/>Только модели из справочника без новых конфликтов</label>}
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
                          {db.pilot&&<option value="relevant">По актуальности</option>}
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
                      db.pilot?<CatalogFeed products={results} cards={cards} viewer={db.me.id}
                        activate={activation} sort={sort} region={city}/>:cards(results)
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
            {screen === "build" && <Configurator {...{build,setBuild,summary,choose:chooseBuild,open,go,Photo,Fps,dark,busy,buildSaved}}/>}
            {screen === "saved-builds" && (
              <>
                <h1>Сохранённые сборки</h1>
                <section className="panel stack saved-builds">
                  {savedBuilds.length === 0 && <p>Сохраните сборку в конфигураторе, чтобы вернуться к ней позже.</p>}
                  {savedBuilds.map(({ id, name, build: saved }) => (
                    <article className="saved-build" key={id}>
                      <div className="stack">
                        <strong>{name}</strong>
                        <small>{slots.map((slot) => saved[slot]?.name||inventory[slot][saved[slot]]?.[0]).filter(Boolean).join(" · ")}</small>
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
            {singleTest&&<MyTest key={screen} route={screen.slice(6)} db={db} products={all} go={go} open={open} dark={dark} toast={toast} create={createFromTest}/>}
            {accountScreen && <Account key={screen} testsView={screen==="tests"} Photo={Photo} dark={dark} createFromTest={createFromTest} db={db} update={update} products={all} go={go} open={open} save={save} busy={busy} prefs={prefs} toast={toast} />}
            <SubscriptionRoute db={db} screen={screen} go={go}>
              <Support db={db} busy={busy} update={update}/>
            </SubscriptionRoute>
            {pairing&&<section className="panel stack">
              <h1>ByteBridge Tester</h1>
              <p>{db.me.name} · установка {pairing.slice(-8)}</p>
              <p>{paired?"Тестер привязан к профилю.":"Связать этот тестер с профилем?"} Локальные результаты остаются на компьютере. Для продажи откройте проверку в том же профиле.</p>
              {db.pilot?<button disabled={busy} className="primary" onClick={async()=>{if(await api({type:"linkTester",installation:pairing,link:!paired}))toast(paired?"Привязка удалена":"Тестер привязан")}}>{paired?"Отвязать тестер":"Привязать тестер"}</button>:<p>Привязка работает на сайте с авторизацией.</p>}
              <button onClick={()=>go("profile")}>Открыть профиль</button></section>}
            {targetDraft&&!prepared&&<section className="panel stack"><h1>Черновик продажи</h1>
              <p>Проверяем паспорт. Если объявление не открылось, проверьте, что вошли в профиль продавца.</p><button onClick={()=>go("seller")}>Мои объявления</button></section>}
            {quickCategory&&<section className="panel stack">
              <h1>Продать проверенное комплектующее</h1>
              <p>{cats[quickCategory]} · {db.pilot?"Проверка для продажи":"Демонстрационный сайт"}</p>
              <p>{db.pilot?"Создадим закрытый черновик и откроем полную проверку в тестере. После подтверждения сервером модель и паспорт появятся в черновике. Добавьте фото, укажите цену, проверьте город и опубликуйте сами.":"Этот сайт хранит данные в браузере. Здесь можно попробовать создание объявления. Для подтверждённого паспорта нужна серверная версия ByteBridge."}</p>
              {posting?<button className="primary" disabled={busy} onClick={async()=>{
                if(!db.pilot){W({cat:quickCategory});go("sell");return}
                const saved=await api({type:"create",fromTester:true,cat:quickCategory});
                const lot=saved?.lots.find(p=>p.id===saved.next);
                if(lot){open("lot",lot.id);await launchTester(lot,toast)}
              }}>{db.pilot?"Создать черновик и открыть тестер":"Открыть форму объявления"}</button>:<p>{desktopOnly}</p>}
              <button onClick={()=>go("seller")}>Мои объявления</button>
            </section>}
            {screen === "sell" && !posting && !draft.id && (
              <section className="stack panel">
                <h1>Публикация с компьютера</h1>
                <p>{desktopOnly} Там можно запустить проверку ноутбука или комплектующего и прикрепить результат.</p>
                <button className="primary" onClick={() => go("seller")}>Мои объявления</button>
                <button className="secondary" onClick={() => catalog()}>Перейти в каталог</button>
              </section>
            )}
            {screen === "sell" && (posting || !!draft.id) && (
              <>
                <h1>{draft.id ? "Изменить объявление" : "Новое объявление"}</h1>
                {db.pilot&&<ListingLimits go={go}/>}
                <div className="two">
                  <form
                    className="stack panel"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if(e.currentTarget.querySelector(".bb-editphotos[aria-busy=true]")) return toast("Дождитесь обработки фото");
                      const action=e.nativeEvent.submitter?.value;
                      const saved=await update(draft.id ? "edit" : "create", draft.id || "", {
                        ...draft,
                        beginLaptop:action==="test-laptop",
                        photo: draft.photos ? undefined : draft.photo,
                        price: Number(draft.price),
                      });
                      if(saved&&action==="test-laptop")launchNotebook(saved.next,true,saved.session?.secret);
                      if(saved&&["test-hardware","download-client"].includes(action)){
                        const listing=saved.lots.find(p=>p.id===saved.next);
                        if(listing)launchTester(listing,toast,action==="download-client"?"download":"auto");
                      }
                    }}
                  >
                    {!isNewListing(draft)&&draft.id&&db.lots.some(p=>p.id===draft.id&&p.hardwareCheck?.signed&&p.state==="ready"&&!p.invalidSignature)&&<p role="status">Паспорт прикреплён. Модель и характеристики взяты из проверки. Сохраните изменения, затем подтвердите публикацию.</p>}
                    {!isNewListing(draft)&&bbChooseTest(React.createElement,draft,W)}
                    <label>
                      Категория
                      <select
                        disabled={!!draft.id||!!draft.testId}
                        value={draft.cat}
                        onChange={(e) =>
                          W({ ...draft, cat: e.target.value, name: "" })
                        }
                      >
                        {Object.entries(cats).map(([v, t]) => (
                          <option key={v} value={v} disabled={!isNewListing(draft)&&!!globalThis.bbPages&&!usesTester(v)&&v!=="laptop"}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Бренд и модель
                      <input
                        readOnly={(!!draft.id&&!draft.renameNotebook&&!db.lots.some(p=>p.id===draft.id&&isNewListing(p)!==isNewListing(draft)))||(!!draft.testId&&draft.cat==="laptop")}
                        list="model"
                        placeholder={draft.cat === "laptop" ? "Например, Lenovo Legion 5 Pro 16ACH6H" : "Например, NVIDIA GeForce GTX 1660 SUPER"}
                        required
                        maxLength={180}
                        value={draft.name || ""}
                        onChange={(e) => W({ ...draft, name: e.target.value })}
                      />
                      {!isNewListing(draft)&&draft.cat==="laptop"&&!draft.testId&&<small>Укажите производителя и точную модель с наклейки или из тестера. Одного названия бренда недостаточно для привязки паспорта.</small>}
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
                    <ListingCondition draft={draft} existing={draft.id&&db.lots.find(p=>p.id===draft.id)} change={W}/>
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
                      <ListingCity value={draft.city || ""} onChange={(city) => W({ ...draft, city })} />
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
                    <ListingMedia pilot={db.pilot} draft={draft} change={W} toast={toast}/>
                    {isNewListing(draft)?<button value="save" className="primary" disabled={busy}>{draft.id?"Сохранить изменения":"Перейти к публикации"}</button>:
                      !!globalThis.bbPages&&!usesTester(draft.cat)&&draft.cat!=="laptop"?<p role="alert">Для этой категории проверка б/у пока недоступна.</p>:
                      !draft.id&&!draft.testId&&draft.cat==="laptop"?<>
                      <button value="test-laptop" className="primary" disabled={busy}>Проверить ноутбук</button>
                      <small>Сохраним черновик и откроем Hardware Tester. Запустите его на продаваемом ноутбуке с Windows 10 или 11 x64 и подключите зарядку. Отметьте, что проверили вручную. Тестер по очереди проверит плату, диски, процессор, память и графику.</small>
                      <small>Разрешите доступ к локальной сети и отправку отчёта. Оставьте вкладку открытой. Когда появится паспорт, проверьте его и нажмите «Опубликовать объявление».</small>
                      <a className="secondary" download href="./ByteBridge-Setup.exe?v=1.6.49">Скачать установщик</a>
                      <small>После установки нажмите «Проверить ноутбук» в этой форме. Скачивание само по себе не сохраняет черновик.</small>
                      <button value="save" className="link" disabled={busy}>Сохранить черновик</button>
                    </>:draft.testId?<button className="primary" disabled={busy}>Создать объявление с паспортом</button>:!draft.id&&usesTester(draft.cat)?<>
                      <button value="test-hardware" className="primary" disabled={busy}>Проверить комплектующее</button>
                      <small>Проверка доступна для GPU, CPU, ОЗУ, SSD, HDD и материнских плат. Сохраним черновик и попробуем открыть ByteBridge. Если приложение не откроется, начнётся загрузка установщика Windows x64. После проверки результат появится в объявлении.</small>
                      <button value="download-client" className="secondary" disabled={busy}>Скачать установщик</button>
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
                      {isNewListing(draft)?newListingNotice:draft.id ? "Данные проверки защищены от редактирования." : usesTester(draft.cat) ? "Для проверки используйте компьютер с продаваемым комплектующим. Установщик откроет нужную категорию." : "После создания черновика откройте диагностику и подтвердите публикацию. Демо не подтверждает исправность."}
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
                {db.pilot&&<><ListingLimits go={go} seller/><RenewalChoice/></>}
                <br />
                {db.lots.some(p => p.seller === db.me.id)
                  ? cards(db.lots.filter(p => p.seller === db.me.id), true)
                  : <Empty>{posting ? "Создай первое объявление" : "У вас пока нет объявлений. Разместить товар можно с компьютера."}</Empty>}
              </>
            )}
            {screen === "seller" && <>
              <Correspondence db={db} open={open} update={update} busy={busy} seller />
              <section className="panel order"><h2>Заказы покупателей</h2>
                {db.orders.filter(o => db.lots.some(p => p.id === o.lot && p.seller === db.me.id)).map(o => {
                  const item = db.lots.find(p => p.id === o.lot);
                  return <div key={o.id} className="row flex entry"><button className="link" onClick={()=>open("lot",item.id)}>{item.name}</button><span>{money(item.price)} · {statuses[o.state]}</span>{o.buyerReport&&<Comparison before={item.hardwareCheck} report={o.buyerReport}/>}</div>;
                })}
                <small>{db.pilot?"Заказы тестовые. Не отправляйте устройства и не принимайте оплату.":"Комиссия 0%. Выплаты пока не подключены."}</small>
              </section></>}
            {screen==="subscriptions"&&<Following {...{db,live,go,cards,update,busy}}/>}
            {screen.startsWith("vendor/")&&<SellerPage key={screen} {...{screen,db,all,live,cards,busy,go,update}}/>}
            {(screen==="orders"||screen.startsWith("orders/"))&&<BuyerOrders {...{screen,db,all,go,open,update,busy,toast,dark,catalog}}/>}
            {screen === "admin" && db.me.admin && (
              <Admin {...{db,busy,update,open,all,cats,statuses,money,badges,tab,setTab:H}} refresh={()=>window.dispatchEvent(new Event("bb-refresh"))}>
                {db=>(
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
                )}
              </Admin>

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
        <button onClick={() => go("tester")}>ByteBridge Tester</button>
        <button onClick={() => go("beta")}>Программа беты</button>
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
                const snapshot={...build};
                for(const k of summary.changes)snapshot[k]={...build[k],price:summary.rows[k][1]};
                const entry = { id: crypto.randomUUID(), name, build:snapshot };
                if (await save({ build:snapshot, savedBuilds: [entry, ...savedBuilds] }, "Сборка сохранена в профиле")) {
                  if(globalThis.bbPages)try{storeDraft(snapshot,db.pilot?db.me.id:null)}catch{}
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
                    warnings = problems({...known,[pick]:i}).filter(
                      (x) =>
                        !problems({ ...known, [pick]: undefined }).includes(x),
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
                      {known[pick] === i && <Check size={18} />}
                    </button>
                  );
                })}
                {inventory[pick].every(
                  (item, i) =>
                    !has(item[0] + " " + item[2], query) ||
                    (compat &&
                      problems({ ...known, [pick]: i }).some(
                        (t) =>
                          !problems({ ...known, [pick]: undefined }).includes(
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
                  {isNewListing(current)?" "+newListingNotice+". Сверки с паспортом не будет.":db.pilot?" Объявление станет недоступно другим покупателям. Для сверки понадобится доступ к этому устройству.":" Подтверди получение в заказах, чтобы проверить сценарий повторной диагностики."}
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
    </SubscriptionProvider>
  );
}

function OrderMessage({db,p,update,busy,toast}){
  const history=(db.questions||[]).filter(q=>q.lot===p.id&&q.mine);
  return <details className="order-message"><summary>Написать</summary>
    {p.seller==="demo"?<p>У этого примера нет продавца. Написать можно по заказу из объявления пользователя.</p>:<>
      {p.seller===db.me.id&&<small>Тестовая сделка со своим профилем. Сообщение останется в демоверсии.</small>}
      {history.map(q=><div key={q.id}><p><FounderBadge id={db.me.id}/>{q.body}</p><small>{q.answer?<><FounderBadge id={p.seller}/>Продавец · {q.answer}</>:"Ожидает ответа"}</small></div>)}
      <form className="stack" onSubmit={async e=>{
        e.preventDefault();
        const form=e.currentTarget,text=form.elements.message.value.trim();
        if(!text)return toast("Введите сообщение");
        if(await update("question",p.id,{text})){form.reset();toast("Сообщение сохранено")}
      }}>
        <label>Сообщение продавцу<textarea name="message" maxLength={800} required/></label>
        <button className="primary" disabled={busy}>Отправить</button>
      </form>
    </>}
  </details>
}

function BuyerOrders({screen,db,all,go,open,update,busy,toast,dark,catalog}){
  const mine=db.orders.filter(o=>o.buyer===db.me.id);
  const items=new Map(all.map(p=>[p.id,p]));
  const meta=(o,p)=><small>Тестовая сделка · {new Date(o.created).toLocaleString("ru-RU")} · {money(p.price)}</small>;
  if(screen==="orders")return <>
    <h1>Мои заказы</h1>
    <div className="bb-order-list">
      {!mine.length&&<Empty>Здесь появятся твои заказы<button className="primary" onClick={()=>catalog()}>В каталог</button></Empty>}
      {mine.length>0&&<div className="cards">{mine.map(o=>{
        const p=items.get(o.lot);
        if(!p)return <p key={o.id}>Товар недоступен</p>;
        return <ProductCard key={o.id} p={p} dark={dark} status={o.state} label={statuses[o.state]}
          action={"Перейти к заказу "+p.name} onClick={()=>go("orders/"+o.id)}>
          <strong>{money(p.price)}</strong>
          <h3>{p.name}</h3>
          <small>{p.spec||cats[p.cat]}</small>
          <small className="town">{p.city} · {new Date(o.created).toLocaleDateString("ru-RU")}</small>
          <small>Тестовая сделка</small>
        </ProductCard>
      })}</div>}
    </div>
    <Correspondence db={db} open={open} update={update} busy={busy}/>
  </>;
  const o=mine.find(row=>row.id===screen.slice(7)),p=items.get(o?.lot);
  if(!o||!p)return <Empty>{busy?"Загружаем заказ…":"Заказ недоступен"}</Empty>;
  return <article key={o.id} className="bb-order-page">
    <div className="bb-order-heading"><div><h1>{p.name}</h1>{meta(o,p)}</div><span className="bb-order-status" data-state={o.state}>{statuses[o.state]}</span></div>
    <div className="bb-order-product">
      <Gallery p={p} Photo={Photo}/>
      <div className="bb-order-about">
        <div className="buybox">
          <OrderSeller p={p} me={db.me} go={go}/>
          <OrderMessage p={p} db={db} update={update} busy={busy} toast={toast}/>
          {p.seller!=="demo"&&(o.state==="done"?<Review order={o} update={update} busy={busy}/>:<small>Оставить отзыв можно после завершения сделки.</small>)}
        </div>
        <section className="description"><ListingDescription p={p} cats={cats}/></section>
      </div>
    </div>
    <section className="bb-order-check" aria-label="Сверка и действия по заказу">
      {isNewListing(p)?<><h2>{newListingNotice}</h2><p>Паспорт для этого заказа не оформлялся. Состояние и комплектность можно проверить при получении.</p></>:
       o.state==="ordered"&&<><h2>Сверка с паспортом</h2><p>{db.pilot?"Для сверки нужен тот же экземпляр, который проверял продавец. Если устройство уже у вас, откройте сверку на компьютере с Windows. Оплата и пересылка в бете отключены.":"Когда получите товар, подтвердите получение. Это откроет сверку с паспортом. Для завершения сделки потребуется отдельное подтверждение соответствия."}</p></>}
      {o.state === "ordered" && (
        <button
          className="primary"
          onClick={() => update("receive", o.id)}
        >
          {db.pilot&&!isNewListing(p)?"Устройство у меня, перейти к сверке":"Подтвердить получение"}
        </button>
      )}
      {!isNewListing(p)&&p.cat==="laptop"&&<NotebookOrder order={o} update={update} busy={busy}/> }
      {!isNewListing(p)&&usesTester(p.cat)&&!p.report&&!o.invalidSignature&&!p.invalidSignature&&<BuyerCheck order={o} p={p} busy={busy} update={update} toast={toast} />}
      {o.invalidSignature ? <p role="alert">Подпись проверки не подтверждена</p> : o.recheck && <ReportFacts report={o.recheck} />}
      {o.state === "received" && p.report && <TestConnection id={o.id} purpose="recheck" db={db} update={update} busy={busy} toast={toast} />}
      {o.state === "received" && (
        <div className="line flex">
          {isNewListing(p)?<button className="primary" disabled={busy} onClick={()=>update("check",o.id,{confirmNew:true})}>Завершить заказ без проверки</button>:p.report || p.invalidSignature ?
            o.recheck?.comparison === "MATCH" && o.recheck.result === "PASS" && !p.invalidSignature &&
            <button className="primary" disabled={busy} onClick={()=>update("check",o.id,{confirm:true,reportId:o.recheck.id})}>Подтвердить соответствие</button>
            : p.cat!=="laptop"&&!usesTester(p.cat)&&<button className="primary" onClick={() => open("check", o.id)}>Повторная диагностика</button>}
          <button
            className="secondary"
            onClick={() => open("dispute", o.id)}
          >
            Открыть спор
          </button>
        </div>
      )}
      {o.note && <p>{o.note}</p>}
      {o.decision && <b>{outcomes[o.decision]}</b>}
      {o.result && <b>Решение · {o.result}</b>}

      {o.state==="done"&&isNewListing(p)&&<p>Получение подтверждено без диагностики.</p>}
      {o.state==="done"&&!isNewListing(p)&&!o.notebookCheck&&!o.buyerReport&&!o.recheck&&!o.invalidSignature&&<p>Сделка завершена. Отчёт о сверке недоступен.</p>}
    </section>
  </article>;
}

function bbFresh(live,city,cityKey,sort){
  const local=p=>city&&cityKey(p.city)===cityKey(city)?1:0;
  const stamp=p=>Number(p.publishedAt||p.created)||0;
  return [...live].sort((a,b)=>local(b)-local(a)||
    (sort==="asc"?a.price-b.price:sort==="desc"?b.price-a.price:0)||
    stamp(b)-stamp(a));
}

function bbChooseTest(h,draft,change){
  const archive=globalThis.bbPages?.archive;
  if(!archive||draft.id)return null;
  const tests=archive.list().filter(r=>archive.usable(r));
  if(!tests.length)return null;
  return h("label",null,"Паспорт",h("select",{value:draft.testId||"",onChange:e=>{
    const report=tests.find(r=>r.historyId===e.target.value);
    change(report?{...draft,cat:report.kind,name:report.model,testId:report.historyId}:{...draft,testId:""});
  }},h("option",{value:""},"Пройти проверку"),...tests.map(r=>h("option",{key:r.historyId,value:r.historyId},r.model+" · "+new Date(r.finished).toLocaleString("ru-RU")))));
}
