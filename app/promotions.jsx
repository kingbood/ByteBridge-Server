import React, { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const offers = [
  { title: "В новый год.\nС новой видюхой.", benefit: "−50% на доставку", audience: "Для покупателей", action: "Выбрать видеокарту", category: "gpu", art: -1,
    terms: "Праздничная скидка 50% на доставку комплектующих. Сроки и города участия будут определены перед запуском доставки." },
  { title: "Больше памяти.\nБольше возможностей.", benefit: "−10% на комплект RAM + SSD", audience: "Для покупателей", action: "Подобрать комплект", category: "ram", art: 0,
    terms: "Скидка 10% при совместной покупке оперативной памяти и SSD. Состав участвующих товаров и расчёт скидки появятся после подключения реальных заказов." },
  { title: "Пусть ваше железо\nзаметят первым.", benefit: "−90% на продвижение", audience: "Для продавцов", action: "Разместить объявление", art: 1,
    terms: "Новогоднее предложение для продавцов — скидка 90% на первое продвижение объявления. Услуга продвижения пока готовится к запуску." },
  { title: "Новому владельцу.\nНовые возможности.", benefit: "0% комиссии с первой продажи", audience: "Для продавцов", action: "Начать продавать", art: 2,
    terms: "Первую успешную продажу планируем провести без комиссии платформы. Условия участия и сроки будут опубликованы перед запуском реальных сделок." },
];
export function Promotions({ catalog, sell }) {
  const [active, setActive] = useState(0);
  const [details, setDetails] = useState(false);
  const start = useRef(null);
  const [preloadSlides,preload]=useState(false);
  React.useEffect(()=>{
    const timer=setTimeout(()=>preload(true),3500);
    return ()=>clearTimeout(timer);
  },[]);
  const show = (index) => { setActive((index + offers.length) % offers.length); setDetails(false); };
  React.useEffect(() => {
    if (details) return;
    const timer = setTimeout(() => setActive(index => (index + 1) % offers.length), 7000);
    return () => clearTimeout(timer);
  }, [active, details]);
  const offer = offers[active];
  return (
    <section className="promo-carousel" aria-label="Новогодние предложения" aria-roledescription="карусель"
      onTouchStart={(event) => { start.current = event.touches[0].clientX; }}
      onTouchEnd={(event) => {
        if (start.current === null) return;
        const distance = event.changedTouches[0].clientX - start.current;
        if (Math.abs(distance) > 45) show(active + (distance < 0 ? 1 : -1));
        start.current = null;
      }}>
      <div className="promo-viewport">
        <div className="promo-track" style={{ transform: `translateX(-${active * 100}%)` }}>
          {offers.map((item, index) => (
          <div key={item.title} className={"promo-slide promo-art-" + item.art} role="group" aria-label={`Предложение ${index + 1} из 4`} aria-hidden={index !== active} inert={index !== active ? true : undefined}>
              <div className="promo-art" aria-hidden="true">
                {(index===0||active!==0||preloadSlides)&&<img decoding="async" fetchPriority={active===index?"high":"low"} src={item.art < 0 ? "/new-year-bb.webp" : "/holiday-offers.webp"} alt="" style={item.art >= 0 ? {height: "300%", top: `-${item.art * 100}%`} : undefined} />}
              </div>
              <div className="promo-copy">
                <span className="promo-audience">{item.audience} · Новый год</span>
                <h2>{item.title}</h2>
                <strong>{item.benefit}</strong>
                {item.category || sell
                  ? <button className="primary" onClick={() => item.category ? catalog(item.category) : sell()}>{item.action}<ChevronRight size={16} /></button>
                  : <button className="primary" onClick={() => catalog()}>Перейти в каталог<ChevronRight size={16} /></button>}
                <button className="promo-terms" aria-expanded={details} onClick={() => setDetails(!details)}>Демоакция · Условия</button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="promo-controls">
        <button aria-label="Предыдущая акция" onClick={() => show(active - 1)}><ChevronLeft size={17} /></button>
        <div className="promo-dots">{offers.map((item, index) => <button key={item.title} aria-label={`Акция ${index + 1}: ${item.benefit}`} aria-pressed={index === active} onClick={() => show(index)} />)}</div>
        <button aria-label="Следующая акция" onClick={() => show(active + 1)}><ChevronRight size={17} /></button>
      </div>
      {details && <div className="panel promo-details" role="status"><p>{offer.terms}</p><p>Это демонстрация предложения. На сайте пока используются тестовые заказы, реальные скидки и списания не применяются.</p></div>}
    </section>
  );
}
