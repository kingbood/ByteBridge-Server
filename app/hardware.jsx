import React, { useEffect, useState, useSyncExternalStore } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowUpRight, Copy, QrCode, ShieldCheck } from "lucide-react";
import { seeds } from "./parts";
import { laptopAdvice } from "./laptop";
import { passportId } from "./passport";

const messages = {
  MATCH: "Идентификаторы совпали.",
  "PARTIAL MATCH": "Есть отличия в конфигурации. Уточните причину у продавца.",
  MISMATCH: "Устройство отличается. Открыт спор, решение примет администратор.",
  UNVERIFIABLE: "Недостаточно данных для сверки экземпляра. Можно повторить тест или открыть спор.",
};

export function TestConnection({ id, purpose, db, update, busy, toast }) {
  const [session, setSession] = useState(null);
  if (!db.hardwareEnabled) return <p>Проверка через Windows доступна на тестовом сервере с ключами подписи. Здесь подключение отключено.</p>;
  const connection = session && location.hostname + " " + session.token;
  return <section className="stack test-connection">
    <h2 className="bb-ticket-title"><span className="passport-hardware">HARDWARE</span><span className="passport-digital">Tester</span></h2>
    <p>Windows 10/11 · RTX 4070 и RX 7800 XT. Короткая проверка буфера 16 МиБ. Отчёт не заменяет полную диагностику.</p>
    {db.testerUrl ? <a href={db.testerUrl} className="secondary">Скачать для Windows x64</a> : <small>Подписанный установщик ещё не опубликован. Доступ для участников стенда.</small>}
    <details><summary>Что передаётся при проверке</summary><p>Модель, PCI, объём памяти, версия BIOS, хеш UUID видеокарты, доступные датчики, время и результаты проверки. Перед отправкой клиент покажет отчёт и запросит согласие.</p></details>
    {session && <div className="stack">
      <label>Вставьте строку в клиент до {new Date(session.expires).toLocaleTimeString("ru-RU")}<input type="text" readOnly value={connection} onFocus={e => e.target.select()} /></label>
      <button className="secondary" onClick={async () => {
        try { await navigator.clipboard.writeText(connection); toast("Строка скопирована"); }
        catch { toast("Выделите и скопируйте строку вручную"); }
      }}><Copy size={16}/>Копировать строку</button>
      <small>Не пересылайте код. После теста обновите страницу.</small>
      <button className="primary" onClick={() => location.reload()}>Обновить статус</button>
    </div>}
    <button className="secondary" disabled={busy} onClick={async () => {
      const result = await update("session",id,{purpose});
      if (result?.session) setSession(result.session);
    }}>{session ? "Выдать новый код" : "Получить одноразовый код"}</button>
  </section>;
}
export function ReportFacts({ report:r }) {
  return <div className="report-facts stack">
    <b>{r.result === "INCOMPLETE" ? "Проверка неполная" : r.result === "FAIL" ? "Обнаружена проблема" : "Проба пройдена"}</b>
    <p>Подпись сервера подтверждает неизменность отчёта. Достоверность измерений на компьютере продавца не подтверждена.</p>
    {r.comparison && <p><b>{r.comparison}</b> · {messages[r.comparison]}</p>}
    {r.comparison === "MATCH" && r.result !== "PASS" && <p className="notice warn">Результат проверки не позволяет завершить сделку. Повторите тест или откройте спор.</p>}
    {r.identityLevel === "SESSION" && <p>У устройства нет доступного уникального номера. ID относится к сеансу проверки.</p>}
    {r.critical.map(s => <p key={s} className="notice warn">{s}</p>)}
    {r.warnings.map(s => <p key={s} className="notice warn">{s}</p>)}
    {r.missing.length > 0 && <p>Не подтверждено · {r.missing.join(", ")}</p>}
    <details><summary>Данные проверки</summary>
      <dl>{[
        ["Клиент",r.version],["Профиль",r.rules],["Эталон",r.baseline],["PCI",r.vendor+":"+r.device],
        ["Пиковая температура, °C",r.peakC],["Число замеров",r.samples],["Частота ядра, МГц",r.coreMHz],
        ["Частота памяти, МГц",r.memoryMHz],["Мощность, Вт",r.powerW],["Вентилятор, об/мин",r.fanRpm],
        ["Проходы по 16 МиБ",r.passes],["Ошибки сверки",r.errors],["Скорость сверки, МиБ/с",r.benchmark],
        ["Номер отчёта",r.id],["Отпечаток конфигурации",r.configuration],["Отпечаток измерений",r.health]
      ].map(([label,v]) => <div key={label}><dt>{label}</dt><dd>{v ?? "Нет данных"}</dd></div>)}</dl>
    </details>
  </div>;
}

const noopSubscribe = () => () => {};
// An offline text summary needs no server and carries no hardware identifiers or launch keys.
function notebookSummary(p){
  const r=p.laptopReport,a=laptopAdvice(r);
  const model=[r.info.maker,r.info.family||r.info.model].join(" ").replace(/\s+/g," ").slice(0,90);
  return ["ByteBridge · Локальная сводка без подписи",model,
    new Date(r.finished).toLocaleDateString("ru-RU"),a.grade?"Класс "+a.grade+" · "+a.score+"/100":r.complete?"Без общей оценки":"Базовый паспорт · без нагрузки и оценки",
    "Батарея — "+(a.battery.length?a.battery.join("% / ")+"%":"нет данных"),
    a.verdict,"Не подтверждает совпадение устройства."].join("\n");
}

export function PassportLink({ p }) {
  const page = useSyncExternalStore(noopSubscribe, () => location.href, () => null);
  if (!page || (!p.report && !p.laptopReport && p.seller!=="demo")) return null;
  if (!["published","reserved","sold"].includes(p.state)) return null;
  const url = new URL(page);
  url.pathname = url.pathname.replace(/\/product\/[^/]+\/?$/, "/");
  url.search = "";
  url.hash = "passport/" + (p.report?.id || p.id);
  return <div className="passport-link">
    <a className="link" href={url.href} target="_blank" rel="noopener">Открыть паспорт <ArrowUpRight size={16}/></a>
    {p.laptopReport?<><details><summary><QrCode size={16}/> QR-сводка</summary>
      <div><QRCodeSVG value={notebookSummary(p)} size={224} level="M" marginSize={4} style={{maxWidth:"100%",height:"auto"}} title="Краткая сводка о ноутбуке"/>
      <small>Наведите камеру телефона, чтобы прочитать текст. Сводка без подписи не заменяет сверку из заказа.</small></div>
    </details><small style={{width:"100%"}}>Полный паспорт доступен только в этом профиле браузера. QR-код содержит краткую сводку без ссылки.</small></>:<details><summary><QrCode size={16}/> QR-код</summary>
      <div><QRCodeSVG value={url.href} size={180} level="M" marginSize={4} title={"Паспорт " + passportId(p)} />
        <small>{p.report ? "Публичная версия отчёта" : "Демонстрационный паспорт"}</small></div>
    </details>}
  </div>;
}

export function PublicPassport({ id, local, BuyerAdvice, Passport, toast, open }) {
  const demo = seeds.find(p => p.id === id);
  const [packet,setPacket] = useState(null);
  useEffect(() => {
    if (demo||local) return;
    const c = new AbortController();
    fetch("/api/hardware?id=" + encodeURIComponent(id),{signal:c.signal,cache:"no-store"})
      .then(r => r.json()).then(data => { if (!c.signal.aborted) setPacket(data); })
      .catch(() => { if (!c.signal.aborted) setPacket({error:"Отчёт недоступен"}); });
    return () => c.abort();
  },[demo,id,local]);
  if (!demo && !local && !packet) return <p role="status">Проверяем подпись…</p>;
  if (!demo && !local && !packet.report) return <p role="alert">{packet.error || "Паспорт не найден"}</p>;
  const report = packet?.report;
  const p = demo || local || {id:report.lot,report,cat:"gpu",name:report.model,grade:report.grade,checkedAt:report.created};
  return <div className="public-passport">
    <div className="rightcol"><Passport p={p} toast={toast} /></div>
    <div className="stack">
      <span className="eyebrow"><ShieldCheck size={18}/>{local?"Локальный паспорт без подписи":demo ? "Демонстрационный паспорт" : "Подпись отчёта проверена"}</span>
      <h1>{p.name}</h1>
      {p.cat==="laptop"&&<BuyerAdvice p={p}/>}
      {local?<p>Этот паспорт хранится в текущем профиле браузера. На другом устройстве ссылка не откроется. Для проверки экземпляра используйте сверку в заказе.</p>:demo ? <p>Это пример оформления. Показатели условные, устройство не проходило сертификацию.</p> :
        <><ReportFacts report={report} /><a className="link" href={"/api/hardware?id="+report.id} target="_blank" rel="noopener">Подписанный JSON</a></>}
      <button className="secondary" onClick={() => open("lot",p.id)}>К объявлению</button>
    </div>
  </div>;
}
