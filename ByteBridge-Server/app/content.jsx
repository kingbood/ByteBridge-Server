import React from "react";
import { ArrowRight, BookOpen, ChevronRight, Cpu, Newspaper, ShieldCheck } from "lucide-react";

const steps = [
  {
    id: "slot",
    title: "Установите видеокарту в PCIe x16",
    steps: [
      "Выключите компьютер, переведите выключатель блока питания в положение 0 и выньте сетевой кабель. Положите корпус на бок.",
      "По инструкции к материнской плате найдите основной слот PCIe x16. Обычно это длинный слот рядом с процессором. Снимите соответствующие заглушки корпуса и откройте защёлку слота, если она есть.",
      "Совместите золотые контакты со слотом, а металлическую планку — с корпусом. Ровно нажмите на карту до фиксации. Если она не садится, проверьте выравнивание. Закрепите планку винтами.",
    ],
  },
  {
    id: "power",
    title: "Подключите питание видеокарты",
    steps: [
      "Посмотрите на гнёзда карты и сверьтесь с инструкцией производителя. Для 8-pin PCIe совместите части 6+2 перед подключением. Если гнёзд питания на карте нет, этот шаг можно пропустить.",
      "Используйте кабель PCIe или совместимый 16-pin кабель вашего блока питания. Не подключайте к карте кабель CPU/EPS 4+4. Для модульного блока берите только кабели, совместимые с его точной моделью.",
      "Вставьте разъём до фиксации защёлки и проверьте, что между ним и гнездом нет зазора. Для 16-pin соблюдайте указания производителя по адаптеру и изгибу кабеля. Если карта требует несколько подключений, проверьте схему в её инструкции.",
    ],
  },
];

const connectors = [
  ["pcie", "PCIe 6+2", "Питание видеокарты. Две крайние ячейки отделяются от основной группы из шести."],
  ["eps", "CPU / EPS 4+4", "Питание процессора. Две равные половины подключаются к материнской плате."],
  ["16pin", "16-pin для GPU", "12 силовых контактов и 4 малых сигнальных. Сверьте тип кабеля с инструкцией карты и БП."],
];

const stories = [
  {
    id: "news",
    Icon: Newspaper,
    tag: "Новости ByteBridge",
    title: "Цифровой паспорт показывает наработку и деградацию",
    summary: "Два показателя, которые помогают читать результаты диагностики.",
    body: "Наработка показывает время, зафиксированное устройством или диагностикой. Деградация требует измерения и эталона для сравнения. Когда подтверждённых данных нет, паспорт показывает это явно. Значения в примерах демонстрационные.",
  },
  {
    id: "passport-notes",
    Icon: ShieldCheck,
    tag: "Покупка комплектующих",
    title: "Как читать паспорт видеокарты",
    summary: "Температура, ошибки памяти и условия теста перед покупкой.",
    body: "Сначала проверьте модель и идентификатор паспорта. Затем посмотрите, какой тест запускался, сколько он длился и зафиксировал ли ошибки. Сравнивайте температуру при сопоставимой нагрузке и учитывайте охлаждение корпуса. Цифры из демопаспорта показывают, как устроена карточка, и не подтверждают состояние конкретной детали.",
  },
];

export function ContentHub({ go }) {
  return (
    <section className="editorial">
      <h1>Журнал ByteBridge</h1>
      <button className="guide-feature" onClick={() => go("gpu-guide")}>
        <img src="/guides/slot.webp" alt="" />
        <span className="stack">
          <span className="eyebrow"><BookOpen size={17} /> Гайд по сборке</span>
          <strong>Как установить видеокарту</strong>
          <span>Слот PCIe x16, защёлка и кабели питания.</span>
          <span className="link">Открыть гайд <ArrowRight size={18} /></span>
        </span>
      </button>
      <h2>Новости и статьи</h2>
      <div className="editorial-grid">
        {stories.map(({ id, Icon, tag, title, summary }) => (
          <button className="panel stack story" key={id} onClick={() => go(id)}>
            <span className="eyebrow"><Icon size={17} /> {tag}</span>
            <strong>{title}</strong>
            <span>{summary}</span>
            <ChevronRight className="story-arrow" size={18} />
          </button>
        ))}
      </div>
    </section>
  );
}

export function Story({ screen, go }) {
  const story = stories.find(({ id }) => id === screen);
  return (
    <article className="panel stack story-page">
      <span className="eyebrow">{story.tag}</span>
      <h1>{story.title}</h1>
      <p>{story.body}</p>
      <button className="link" onClick={() => go("hub")}>К журналу <ArrowRight size={18} /></button>
    </article>
  );
}

export function GpuGuide({ gpu, go }) {
  return (
    <article className="editorial gpu-guide">
      <p className="eyebrow"><BookOpen size={17} /> Гайды по сборке</p>
      <h1>Как установить видеокарту</h1>
      <p>Отключите питание, установите карту в основной слот и подключите кабель, который подходит к вашей модели.</p>
      {gpu && <p className="guide-build"><Cpu size={17} /> В вашей сборке: {gpu}. Сверьте разъёмы по инструкции точной модели карты.</p>}
      {steps.map(({ id, title, steps: instructions }, index) => (
        <section className="panel stack guide-step" key={id}>
          <h2>{index + 1}. {title}</h2>
          <video
            controls
            playsInline
            preload="none"
            poster={`/guides/${id}.webp`}
            src={`/guides/${id}.mp4`}
            aria-label={title}
          />
          <ol>{instructions.map((instruction) => <li key={instruction}>{instruction}</li>)}</ol>
        </section>
      ))}
      <h2>Как различить разъёмы</h2>
      <p>На схемах показано расположение контактов. Перед подключением проверьте маркировку кабеля.</p>
      <div className="connector-grid">
        {connectors.map(([id, title, description]) => (
          <figure className="panel" key={id}>
            <img src={`/guides/${id}.webp`} alt={`Разъём ${title}, вид со стороны контактов`} loading="lazy" />
            <figcaption className="stack"><strong>{title}</strong><p>{description}</p></figcaption>
          </figure>
        ))}
      </div>
      <button className="link" onClick={() => go("build")}>К конфигуратору <ArrowRight size={18} /></button>
    </article>
  );
}
