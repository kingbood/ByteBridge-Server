import React, { useEffect, useState } from "react";
import { ArrowUpRight, Download, RefreshCw } from "lucide-react";
import { GuideArt } from "./particles";
import { publishedTester } from "./tester-download.js";

// The selectors explain the desktop UI. They never start a test or a job.
const examples = [
  ["GPU", "Видеокарта", 0, "Видеопамять", "Сравните, сколько памяти удалось проверить и сколько ошибок нашёл тест."],
  ["CPU", "Процессор", 1, "Стресс-тест", "Посмотрите, как меняются температура и частота, есть ли ошибки вычислений."],
  ["ОЗУ", "Оперативная память", 2, "Тест памяти", "Тестер запишет данные и прочитает их обратно. В отчёте будет виден проверенный объём."],
  ["SSD", "SSD", 4, "Состояние SMART", "Начните с показаний накопителя. Если есть предупреждения, сохраните важные файлы."],
  ["HDD", "HDD", 5, "Состояние SMART", "Проверьте, сообщает ли диск о проблемных секторах. Доступность показаний зависит от диска."],
  ["Плата", "Материнская плата", 3, "Устройства", "Посмотрите, какие устройства видит Windows и сообщает ли она об ошибках подключения."]
];

function Installer() {
  const [attempt, retry] = useState(0);
  const [release, update] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => { controller.abort(); update(false); }, 10000);
    publishedTester(controller.signal)
      .then(result => { if (!controller.signal.aborted) update(result); })
      .catch(() => { if (!controller.signal.aborted) update(false); })
      .finally(() => clearTimeout(timeout));
    return () => { controller.abort(); clearTimeout(timeout); };
  }, [attempt]);

  return <div className="tt-download" aria-live="polite">
    {release ?
      <><a className="jr-primary" href={release.href} download="ByteBridge-Setup.exe">
        <Download size={20} aria-hidden="true"/>Скачать для Windows
      </a>
      <small>Версия 1.0 · Сборка {release.version} · EXE без цифровой подписи Windows</small></> :
      release === false ?
        <><button type="button" className="jr-primary" onClick={() => { update(null); retry(n => n + 1); }}>
          <RefreshCw size={18} aria-hidden="true"/>Проверить ещё раз
        </button><small>Установщик сейчас недоступен. Попробуйте позже.</small></> :
        <span role="status">Проверяем доступность установщика…</span>}
  </div>;
}

export function TesterLanding({go, guest = false}) {
  const [selected, choose] = useState(0);
  const [,part,model,test,reading] = examples[selected];
  return <article className="jr tt-page">
    <section className="tt-hero" aria-labelledby="tt-heading">
      <div className="tt-lead">
        <span className="jr-label">Бесплатно · Windows 10 и 11 · x64</span>
        <h1 id="tt-heading">ByteBridge <span>Tester</span></h1>
        <p>Проверьте компьютер без регистрации. Тестер создаёт нагрузку, следит за показателями и записывает найденные ошибки.</p>
        <Installer/>
      </div>
      <figure className="tt-preview">
        <GuideArt shared modelId={model}/>
        <figcaption>
          <div className="tt-picker" role="group" aria-label="Выберите комплектующее для примера">
            {examples.map(([label,title], i) =>
              <button key={title} type="button" aria-pressed={i === selected} aria-controls="tt-example"
                title={title} onClick={() => choose(i)}>{label}</button>)}
          </div>
          <div id="tt-example" aria-live="polite" aria-atomic="true">
            <strong>{part} <span aria-hidden="true">→</span> {test}</strong>
            <p>{reading}</p>
          </div>
        </figcaption>
      </figure>
    </section>
    <section className="tt-start" aria-labelledby="tt-start-title">
      <div className="tt-heading">
        <h2 id="tt-start-title">Первая проверка</h2>
        <button type="button" onClick={() => go("tester-guide")}>
          Подробная инструкция <ArrowUpRight size={17} aria-hidden="true"/>
        </button>
      </div>
      <ol>
        <li><h3>Откройте тестер</h3>
          <p>Запустите скачанный установщик. Откройте ByteBridge из Windows. Сохраните работу и закройте игры.</p></li>
        <li><h3>Выберите тест</h3>
          <p>Сверху выберите комплектующее, слева — проверку. Задайте настройки и нажмите «Начать тест».</p></li>
        <li><h3>Посмотрите результат</h3>
          <p>В отчёте видны измерения и ошибки. После завершённого теста можно сохранить паспорт самостоятельной проверки.</p></li>
      </ol>
    </section>
    <details className="tt-sale">
      <summary>Как проверить комплектующее для продажи?</summary>
      <p>Для б/у комплектующего запустите полную проверку из объявления. Для продажи нужен паспорт с подтверждением сервера. Самостоятельная проверка остаётся на компьютере.</p>
      <p>Для нового товара выберите «Новое». Упаковку можно оставить закрытой. Покупатель увидит, что состояние указал продавец и товар не проверяли.</p>
      {guest && <a href="/">Войти в ByteBridge <ArrowUpRight size={16} aria-hidden="true"/></a>}
    </details>
  </article>;
}
