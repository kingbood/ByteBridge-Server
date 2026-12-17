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
import { passportId, metrics } from "./passport";
import { PassportFace } from "./passport-face";
import { cats, money, slots } from "./parts";
import { assessCondition as bbAdviceScore } from "./condition.js";
import { bbLoadSummary as bbAdviceLoad } from "./tester-profile.js";
// Display only. The existing condition and load rules remain authoritative.
function bbBuyerAdvice(p,scoreReport,loadReport,now=Date.now()){
  const r=p.hardwareCheck,k=p.cat,v=r?.values||{},f=r?.facts||{},t=r?.peaks||{};
  const tips={
    gpu:"Сверьте модель и объём памяти с объявлением. Если в игре появляются полосы, мерцание или вылеты, отложите покупку.",
    cpu:"Уточните модель своей материнской платы и проверьте список поддерживаемых процессоров на сайте производителя. Иногда требуется обновить BIOS.",
    ram:"Проверьте тип памяти, например DDR4 или DDR5. Убедитесь, что все планки вместе определяются и компьютер видит весь объём.",
    ssd:"Проверьте, подходит ли разъём вашего компьютера. Попросите свежие данные о состоянии диска и уточните, сколько данных уже записано.",
    hdd:"Попросите полную проверку чтения и свежий отчёт о состоянии диска. Если диск щёлкает или пропадает из системы, отложите покупку.",
    mb:"Попросите фото контактов процессора крупным планом. При получении проверьте слоты памяти, USB, сеть и звук.",
    psu:"Сверьте модель, мощность и комплект кабелей. Не вскрывайте блок питания. Если есть сомнения, обратитесь в сервис."
  };
  const mobile=k==="gpu"&&/\b(?:(?:GT|GTX)\s*\d{3}M(?:X)?|Laptop GPU|Max-Q)\b/i.test(r?.model||p.name);
  const tip=mobile?"Это мобильная видеокарта. Уточните, что продаётся вместе с ней. Для обычного настольного компьютера она не подходит.":tips[k]||"Сверьте модель, комплект и состояние с фотографиями. Уточните совместимость с вашим компьютером.";
  function result(tone,title,reason,action=tip,details=[]){return {tone,title,reason,action,details}}
  if(p.invalidSignature)return result("bad","Отложите покупку","Подлинность отчёта подтвердить не удалось.","Попросите продавца заново пройти проверку через объявление.");
  if(p.modelReview||r&&r.kind!==k)return result("bad","Сначала уточните модель","Данные объявления и проверки расходятся.","Попросите фото маркировки и паспорт именно этого товара.");
  if(!r)return result("check","Нужна проверка товара",p.report?"Для этого отчёта нет разбора показателей. Проверьте его вручную.":"Здесь нет результатов теста этого экземпляра. По примеру паспорта оценить товар нельзя.",tip);
  const num=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:1});
  const disk=k==="ssd"||k==="hdd";
  const issue=[
    [v.vramErrors>0,"Видеопамять вернула неверные данные."],
    [v.dxErrors>0,"При построении изображения возникли ошибки."],
    [v.ramErrors>0,"В оперативной памяти обнаружены ошибки."],
    [disk&&[v.pending,v.uncorrectable,v.reallocated,v.mediaErrors,v.readErrors,v.criticalWarning].some(n=>n>0),"Есть предупреждения о состоянии накопителя. Возможны проблемы с чтением данных."],
    [k==="ssd"&&v.percentageUsed>=100,"По оценке накопителя расчётный ресурс записи уже израсходован."],
    [r.state==="fault"||r.errors>0||r.severity==="critical","Проверка выявила ошибку. По одному тесту нельзя установить её причину."]
  ].find(pair=>pair[0]);
  if(issue)return result("bad","Отложите покупку",issue[1],"Попросите продавца выяснить причину и показать повторный тест без ошибок.",[tip]);
  if(r.state!=="completed"||r.errors!==0||r.severity==="review")return result("check","Нужна повторная проверка","Нет подтверждения, что товар прошёл весь тест без ошибок.","Попросите полный тест до оплаты.",[tip]);
  let score,high=false;
  try{score=scoreReport(r)?.score;if(k==="gpu")high=loadReport(r)?.status==="Подтверждена"}catch{score=null}
  if(!Number.isFinite(score))return result("check","Недостаточно данных","По этому отчёту нельзя надёжно оценить состояние товара.","Запросите свежий полный тест.",[tip]);
  const notes=[],details=[];
  const add=(reason,action)=>notes.push({reason,action});
  if(k==="cpu"||k==="gpu"||disk||k==="ram"){
    const margins=[[v.stopC,t.temp,"по основному датчику"]];
    if(k==="gpu")margins.push([v.hotspotStopC??92,t.hotspot,"в самой горячей точке чипа"],[v.vramStopC??88,t.memoryC,"по видеопамяти"]);
    if(k==="ram")margins.push([65,t.memoryC,"по модулям памяти"]);
    const m=margins.filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)).sort(([a,b],[c,d])=>a-b-c+d)[0];
    if(m&&m[0]-m[1]<10)add("Температура "+m[2]+" достигла "+num(m[1])+" °C. Порог тестера — "+num(m[0])+" °C.","Уточните, как охлаждали устройство. Попросите повторить проверку в обычных условиях.");
  }
  if((k==="gpu"||k==="cpu")&&v.rateChangePct< -10)add("К концу теста скорость снизилась на "+num(-v.rateChangePct)+" %. Причина пока неизвестна.","Уточните, повторяется ли замедление после прогрева.");
  if(mobile)add("Судя по названию модели, это видеокарта для ноутбуков. Она не подходит для установки в обычный настольный компьютер.","Уточните, что именно продаётся. Если на фото отдельная карта, попросите снимок её маркировки и сверьте название модели.");
  if(k==="gpu"&&!high)add((Number.isFinite(v.dxLoad)?"В среднем видеокарта была загружена на "+num(v.dxLoad)+" %. ":"")+"Длительная работа при нагрузке от 90 % не подтверждена.","Если берёте карту для игр, попросите показать её в нужной игре с вашим разрешением экрана.");
  if(k==="gpu"||k==="ram"){
    const size=k==="gpu"?v.vramBufferMiB:v.bufferMiB,capacity=Number(f[k==="gpu"?"VRAM, МиБ":"ОЗУ, МиБ"]);
    if(size>0&&capacity>0&&size/capacity<.1)add("Тестер работал с блоком "+num(size)+" МиБ из "+num(capacity)+" МиБ. По размеру блока нельзя определить, сколько памяти проверено всего.","Попросите отдельную проверку памяти с указанием общего проверенного объёма.");
    if(k==="ram"&&t.memoryC==null)details.push("Температура самих планок памяти неизвестна.");
  }
  if(k==="mb")add("Windows видит подключённые устройства, но тест не проверяет каждый разъём и контакт.",tip);
  if(k==="ssd"&&v.percentageUsed==null)add("Остаток ресурса записи неизвестен.",tip);
  if(k==="ssd"&&v.percentageUsed!=null){
    const text="По оценке диска израсходовано "+num(v.percentageUsed)+" % ресурса записи. Точный срок службы по этому числу определить нельзя.";
    if(v.percentageUsed>=50)add(text,"Сравните цену с новым диском и уточните остаток гарантии.");else details.push(text);
  }
  if(disk&&!(v.readCoveragePct>=100))add("Полное чтение всего накопителя не подтверждено. На других участках могут быть ошибки.",tip);
  if(!Number.isFinite(r.finished)||now-r.finished>=604800000||r.finished>now+60000)add("Свежесть проверки за последние семь дней не подтверждена.","Попросите новый тест перед оплатой.");
  if(score<60)add("Устройство получило низкую оценку по методике тестера.","Попросите продавца объяснить причины снижения балла и повторить проверку.");
  if(!r.signed)add("У отчёта нет подписи сервера. Независимо подтвердить его происхождение нельзя.","При получении запустите сверку из заказа до подтверждения покупки.");
  if(r.truncated||r.missingCount>0)details.push("Часть показателей отсутствует. Прочерк в паспорте не означает, что показатель в норме.");
  if(notes.length){
    const [main,...other]=notes;
    return result("check","Сначала уточните детали",main.reason,main.action,[...other.map(n=>n.reason+" "+n.action),...details,...(notes.some(n=>n.action===tip)||mobile?[]:[tip])]);
  }
  return result("ok","Можно рассмотреть покупку","Тест завершён без ошибок. Это результат одной проверки, гарантий дальнейшей работы он не даёт.",tip,details);
}
// Built-in examples only. Never substitute sample data for a seller's report.
function bbDemoAdvice(p,metrics,exampleCard){
  const field=Object.fromEntries(metrics(p).rows);
  const check=(reason,action,detail,ok=false)=>({
    tone:ok?"ok":"check",title:ok?"Можно рассмотреть покупку":"Сначала уточните детали",
    reason,action,details:[detail,"Перед оплатой запросите результаты проверки именно того экземпляра, который вам отправят."],
    demo:true
  });
  const gpuTip="При получении проверьте изображение в игре. Цветные точки, полосы или вылеты — повод отложить покупку.";
  if(p.id==="gpu0"){
    const {values:v,peaks:t}=exampleCard();
    return check("В примере карта нагрелась до "+t.temp+" °C. Средняя загрузка в 3D составила "+v.dxLoad+" %. Как карта ведёт себя при длительной нагрузке от 90 %, по этому тесту неясно.",
      "Попросите продавца показать игру в том разрешении, в котором планируете играть, и включить счётчик кадров.",gpuTip);
  }
  switch(p.cat){
    case "gpu":return check("За "+field["Стресс-тест"]+" ошибок видеопамяти не обнаружено. Температура достигла "+field["Температура GPU"]+". Короткая проверка может пропустить сбои после прогрева.",
      "Попросите показать, как карта работает после получаса игры. Обратите внимание на шум вентиляторов и плавность картинки.",gpuTip);
    case "cpu":return check("За "+field["Стресс-тест"]+" процессор нагрелся до "+field["Температура"]+". Ошибок вычислений и снижения частоты из-за перегрева в примере нет.",
      "Проверьте, есть ли у вашей платы разъём "+field["Сокет"]+" и поддерживает ли она эту модель процессора с установленной версией BIOS.",
      "Попросите фото контактов крупным планом. Уточните, какое охлаждение использовали при проверке.",true);
    case "mb":return check("В примере плата работала без сбоев, но исправность каждого порта не проверяли.",
      "Сверьте разъём процессора "+field["Сокет"]+" и тип памяти "+field["Тип памяти"]+" с вашими комплектующими. Попросите проверить USB, звук и сеть.",
      "Осмотрите контакты разъёма процессора и проверьте по очереди все слоты памяти.");
    case "ram":return check("За "+field["Тест под нагрузкой"]+" тестер выполнил "+field["Число проходов"]+" прохода без ошибок. Это хороший результат для проверенной конфигурации.",
      "Уточните, поддерживают ли ваша плата и процессор режим "+field["Профиль"]+". Иначе память может работать медленнее.",
      "Убедитесь, что все планки работают вместе и система видит весь объём — "+field["Объём"]+".",true);
    case "ssd":return check("В примере на диск записано "+field["Записано"]+", ошибок данных нет. Оценка оставшегося ресурса — "+field["Ресурс SMART"]+". По ней нельзя предсказать точный срок службы.",
      "Проверьте, поддерживает ли ваш компьютер "+field["Интерфейс"]+". Попросите свежий отчёт о состоянии диска и сравните объём записанных данных.",
      "Уточните, есть ли гарантия, и при получении проверьте чтение данных со всего диска.",true);
    case "hdd":return check("В примере диск не обнаружил нестабильных секторов и не заменял повреждённые участки запасными. Полное чтение поверхности не подтверждено.",
      "Попросите результат проверки чтения всего диска объёмом "+field["Объём"]+".",
      "Если диск регулярно щёлкает, пропадает из системы или выдаёт ошибки чтения, отложите покупку.");
    case "psu":return check("Мощность "+field["Мощность"]+" и сертификат "+field["Сертификация"]+" указаны в паспорте. Сертификат описывает эффективность, а исправность защиты от перегрузки не проверена.",
      "Уточните возраст блока, историю ремонтов и наличие родных кабелей. При сомнениях попросите заключение сервиса.",
      "Не вскрывайте блок питания. Не подключайте к нему съёмные кабели от другой модели без подтверждения совместимости.");
    case "cool":return check("В примере температура процессора достигла "+field["Температура CPU"]+". Результат зависит от процессора и вентиляции корпуса. Шум не измеряли.",
      "Проверьте, поместится ли кулер высотой "+field["Высота"]+" в корпус и есть ли крепление для вашей платы.",
      "Попросите видео работы вентилятора. Скрежет и дребезжание могут указывать на износ.");
    case "case":return check("Корпус рассчитан на платы формата "+field["Формат"]+" и видеокарты длиной "+field["Длина GPU"]+". Состояние панелей и передних портов неизвестно.",
      "Сравните размеры вашей карты со свободным местом внутри корпуса с установленными вентиляторами.",
      "Попросите фото креплений и проверку передних USB, разъёма наушников и кнопки питания.");
    case "fan":return check("В примере скорость регулируется, но уровень шума не измеряли. Даже исправно вращающийся вентилятор может гудеть.",
      "Сверьте размер "+field["Диаметр"]+" с креплением в корпусе. Попросите видео на низких и высоких оборотах.",
      "Осмотрите лопасти и провод. Проверьте, что разъём подходит к вашей плате.");
  }
  return check("По характеристикам нельзя оценить износ товара.","Сверьте модель, состояние и комплект поставки с фотографиями.","Уточните совместимость с вашим компьютером.");
}
function bbBuyerPanel(h,p,score,load){
  if(p.state==="draft"&&!p.hardwareCheck)return null;
  const demo=p.demo===true&&p.seller==="demo"&&!p.hardwareCheck&&!p.report&&!p.invalidSignature&&!p.modelReview;
  const a=demo?bbDemoAdvice(p,metrics,exampleCard):bbBuyerAdvice(p,score,load);
  return h("aside",{className:"bb-advice "+a.tone,"aria-label":"На что обратить внимание"},
    h("h3",null,"На что обратить внимание"),
    a.demo&&h("small",{style:{display:"block",fontWeight:600,marginBottom:10}},"Демонстрационные данные"),
    h("strong",null,a.title),h("p",null,a.reason),
    h("p",null,a.action),
    a.details.length>0&&h("details",null,h("summary",null,"Что ещё проверить"),h("ul",null,...a.details.map((item,key)=>h("li",{key},item)))));
}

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
  const h=React.createElement, published=p.state==="published";
  const statKey="bb.lot.stats."+p.id;
  const readStats=()=>{try{return JSON.parse(localStorage.getItem(statKey))||{}}catch{return {}}};
  const [stats,setStats]=useState({});
  const seen=React.useRef(null);
  function count(key){
    const data=readStats();
    data[key]=(Number(data[key])||0)+1;
    try{localStorage.setItem(statKey,JSON.stringify(data))}catch{}
    setStats(data);
  }
  React.useEffect(()=>{
    if(!published||mine||seen.current===p.id)setStats(readStats());
    else {seen.current=p.id;count("views")}
  },[p.id,published,mine]);
  function contactSeller(action){count("contacts");setContact(action)}
  const paths={
    edit:"M4 16 16 4a2.83 2.83 0 0 1 4 4L8 20l-5 1z M14 6l4 4",
    share:"M9 10.5l6-3M9 13.5l6 3M6 9a3 3 0 1 0 .01 0M18 3a3 3 0 1 0 .01 0M18 15a3 3 0 1 0 .01 0",
    more:"M12 5h.01M12 12h.01M12 19h.01",
    views:"M2 12Q12 -3 22 12Q12 27 2 12ZM12 9a3 3 0 1 0 .01 0",
    contacts:"M4 4h16v13H9l-5 4z M8 9h8M8 13h5",
    heart:"M12 21 3.8 13C-2 6 6 0 12 6 18 0 26 6 20.2 13Z"
  };
  const glyph=(key,size=20)=>h("svg",{width:size,height:size,viewBox:"0 0 24 24",stroke:"currentColor",strokeWidth:key==="more"?3.6:1.75,strokeLinejoin:"round",strokeLinecap:"round",fill:key==="heart"&&liked?"currentColor":"none","aria-hidden":true},key==="more"?[5,12,19].map(cy=>h("circle",{key:cy,cx:12,cy,r:1.75,fill:"currentColor",stroke:"none"})):h("path",{d:paths[key]}));
  const metric=(key,name,value)=>h("span",{title:name+" в этом браузере","aria-label":name+" "+value},glyph(key,18),value);
  const counters=published&&h("div",{className:"bb-counters"},metric("views","Просмотры",stats.views||0),metric("contacts","Открытия контактов",stats.contacts||0),metric("heart","В избранном",liked?1:0),h("small",null,"В этом браузере"));
  async function shareLot(){
    if(navigator.share)try{await navigator.share({title:p.name,url:location.href});return}catch(e){if(e.name==="AbortError")return}
    await copy(location.href,toast);
  }
  const action=(key,title,onClick)=>h("button",{type:"button",className:"bb-heart",title,"aria-label":title,onClick,"aria-pressed":key==="heart"?!!liked:undefined},glyph(key));
  const actions=h("div",{className:"bb-lot-actions"},
    mine&&["draft","ready","published","hidden"].includes(p.state)&&action("edit","Изменить объявление",edit),
    published&&action("heart",liked?"Убрать из избранного":"В избранное",love),
    published&&action("share","Поделиться",shareLot),
    mine&&published&&h("details",{onKeyDown:e=>{if(e.key==="Escape")e.currentTarget.open=false},onBlur:e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}},
      h("summary",{className:"bb-heart",title:"Действия с объявлением","aria-label":"Действия с объявлением"},glyph("more")),
      h("div",null,h("button",{disabled:busy,onClick:()=>{if(confirm("Снять объявление с публикации? Оно останется в вашем профиле."))update("withdraw",p.id)}},"Снять с публикации"),
      db.localDemo&&p.hardwareCheck&&h("button",{disabled:busy,onClick:()=>update("buy",p.id,{previewOrder:true})},"Создать демозаказ для сверки"))));
  const archive=globalThis.bbPages?.archive;
  const expired=archive&&mine&&p.state==="ready"&&p.hardwareCheck&&!archive.fresh(p.hardwareCheck);
  const candidates=archive&&posting&&mine&&tester&&p.state==="draft"?archive.list().filter(r=>r.kind===p.cat&&archive.usable(r)):[];
  async function changePassport(action){
    try{await action();window.dispatchEvent(new Event("bb-refresh"))}catch(e){toast(e.message)}
  }
  const savedTests=expired?h("div",{className:"bb-import"},h("p",null,"Срок паспорта истёк. Для публикации нужен новый тест."),
    h("button",{className:"secondary",disabled:busy,onClick:()=>changePassport(()=>archive.renew(p.id))},"Выбрать другой тест или проверить заново")):
    candidates.length>0&&h("details",{className:"bb-saved-test"},h("summary",null,"Выбрать из моих тестов"),...candidates.map(r=>
      h("button",{className:"secondary",key:r.historyId,disabled:busy,onClick:()=>changePassport(()=>archive.attach(p.id,r.historyId))},r.model+" · "+new Date(r.finished).toLocaleString("ru-RU"))));
  const picker=posting&&tester&&db.localDemo&&globalThis.bbPages?.importLocal&&h("div",{className:"bb-import"},
    h("button",{className:"secondary",disabled:busy,onClick:e=>e.currentTarget.nextElementSibling.click()},"Прикрепить JSON"),
    h("input",{hidden:true,type:"file",accept:".json,application/json",onChange:async e=>{
      const file=e.target.files[0];e.target.value="";
      if(!file)return;
      try{
        if(!await globalThis.bbPages.importLocal(p.id,file))return;
        window.dispatchEvent(new Event("bb-refresh"));
        toast("Отчёт прикреплён. Проверьте данные перед публикацией.");
      }catch(err){toast(err.message)}
    }}),h("small",null,"Ключ истёк? Выберите сохранённый отчёт тестера. В демоверсии он будет отмечен как JSON без подтверждения."));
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
      </div>
      <div className="detail product-detail">
        <div className="leftcol">
          <div className="bb-media"><Gallery key={p.id} p={p} Photo={Photo}/>{counters}</div>
          <section className="buybox">
            <div className="bb-price">
              <strong>{money(p.price)}</strong>
              {actions}
            </div>
            <div className="bb-availability">{status} · {p.city}</div>
            {posting && mine && p.state==="ready" && <ModelReview p={p} busy={busy} update={update}/>}
            {savedTests}{picker}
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
                disabled={busy||!!p.modelReview||expired}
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
              <button className="secondary" onClick={()=>contactSeller("Позвонить")}>Позвонить</button>
              <button className="secondary" onClick={()=>contactSeller("Написать")}>Написать</button>
            </div>}
          </section>
          <section className="description">
            <ListingDescription p={p} cats={cats}/>
            {p.index!=null && slots.includes(p.cat) && <button className="link bb-build" onClick={add}><Box size={18}/>В сборку</button>}
          </section>
        </div>
        <div className="bb-pass-column">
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
          {bbBuyerPanel(React.createElement,p,bbAdviceScore,bbAdviceLoad)}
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
 ['Как читать паспорт','Классы A, B, C, D и F соответствуют пяти, четырём, трём, двум и одной звезде.','Нажми на звёзды в паспорте, чтобы увидеть расчёт. Если тест прервался, оценка не выставляется.',link('Открыть интерактивную инструкцию',null,'./method.html?v=1.4.6'),link('Найти по ID',()=>l('lookup'))]
 ]
 return el('div',{},el('bb-story',{},
 ...pages.map(([title,a,b,action,extra],i)=>el('section',{key:i,id:'bb'+(i+1),className:'bb-step'},
 el('div',{className:'bb-art','aria-hidden':true},...(i?[6+i]:[0,1,2,3,4,5]).map(k=>el('bb-cloud',{key:k,'data-model':k}))),
 el('div',{className:'bb-copy'},
 el('div',{className:'bb-meta'},'0'+(i+1)+' / 04',i?null:el('button',{className:'bb-pause'},'Ⅱ  Пауза')),
 el(i?'h2':'h1',{},i?el('img',{src:'./about/tag'+i+'.svg?v=courier2',alt:title}):title),
 el('p',{},a),el('p',{},b),el('div',{className:'bb-links'},action,extra,i===0?link('3D-демо',null,'./ByteBridge-3D.html?v=1.4.6#model/jet2060s'):null))))))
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
export function SellerActions({seller,items,db,update,busy,go}){
  const [selected,select]=React.useState("");
  const dialog=React.useRef(null);
  const id=seller.seller;
  const followed=db.subscriptions?.some(s=>s.id===id);
  const mine=id===db.me.id;
  const options=items.concat(db.lots.filter(p=>p.seller===id&&p.state!=="published"&&db.orders.some(o=>o.buyer===db.me.id&&o.lot===p.id)));
  const item=options.find(p=>p.id===selected)||options[0];
  const messages=(db.questions||[]).filter(q=>q.mine&&q.lot===item?.id);
  if(mine&&!db.localDemo)return null;
  if(!db.me.id)return <button className="secondary" onClick={()=>go("profile")}>Войти для связи и подписки</button>;
  return <div className="bb-social">
    <button className="primary" onClick={()=>dialog.current.showModal()}>Написать</button>
    <button className="secondary" aria-pressed={!!followed} disabled={busy} onClick={()=>update(followed?"unsubscribe":"subscribe",id)}>{followed?"Отписаться":"Подписаться"}</button>
    {followed&&<button className="link" onClick={()=>go("subscriptions")}>Мои подписки →</button>}
    <dialog ref={dialog} className="bb-compose" aria-labelledby="bb-compose-title">
      <div className="stack">
        <h2 id="bb-compose-title">Сообщение продавцу</h2>
        {id==="demo"?<p>Это пример профиля. Написать можно продавцу из объявления пользователя.</p>:!item?<p>Нет доступных объявлений для переписки.</p>:<>
          {mine&&<small>Тестовая переписка со своим профилем. Сообщения сохраняются в этом браузере.</small>}
          <label>Объявление<select value={item.id} onChange={e=>select(e.target.value)}>{options.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          {messages.length>0&&<div className="bb-history">{messages.map(q=><div key={q.id}><p>{q.body}</p><small>{q.answer?"Продавец · "+q.answer:"Ожидает ответа"}</small></div>)}</div>}
          <form className="stack" key={item.id} onSubmit={async e=>{
            e.preventDefault();
            const form=e.currentTarget;
            const text=form.elements.message.value.trim();
            if(text&&await update("question",item.id,{text}))form.reset();
          }}>
            <label>Ваше сообщение<textarea name="message" rows={3} maxLength={800} required/></label>
            <button disabled={busy} className="primary">Отправить</button>
          </form>
        </>}
        <button className="secondary" onClick={()=>dialog.current.close()}>Закрыть</button>
      </div>
    </dialog>
  </div>
}
export function Following({db,live,go,cards,update,busy}){
  const subs=db.subscriptions||[];
  const byId=new Map(subs.map(s=>[s.id,s]));
  const stamp=p=>p.publishedAt??p.created??0;
  const lots=live.filter(p=>byId.has(p.seller)).sort((a,b)=>stamp(b)-stamp(a));
  const recent=p=>p.seller!=="demo"&&stamp(p)>byId.get(p.seller).created;
  const fresh=lots.filter(recent);
  const refresh=()=>window.dispatchEvent(new Event("bb-refresh"));
  React.useEffect(()=>{refresh();window.addEventListener("focus",refresh);return()=>window.removeEventListener("focus",refresh)},[]);
  return <section className="bb-following">
    <h1>Подписки</h1>
    {!subs.length?<p>{busy?"Загружаем подписки…":"Здесь появятся новые объявления. Откройте профиль продавца и нажмите «Подписаться»."}</p>:<>
      <div className="bb-subs">{subs.map(s=><div key={s.id}>
        <button className="bb-subname" onClick={()=>go("vendor/"+encodeURIComponent(s.id))}>{s.name||"Частный продавец"}</button>
        <button className="link" disabled={busy} onClick={()=>update("unsubscribe",s.id)}>Отписаться</button>
      </div>)}</div>
      <div className="bb-social"><h2>Новое с момента подписки · {fresh.length}</h2><button className="secondary" disabled={busy} onClick={refresh}>Обновить</button></div>
      {fresh.length?cards(fresh):<p>После подписки новых объявлений пока нет.</p>}
      {lots.length>fresh.length&&<><h2>Опубликовано ранее</h2>{cards(lots.filter(p=>!recent(p)))}</>}
    </>}
  </section>
}

export function SellerPage({screen,db,all,live,cards,busy,go,update}){
  const [limit,setLimit]=React.useState(24);
  const belongs=p=>"vendor/"+encodeURIComponent(p.seller)===screen;
  const items=live.filter(belongs);
  const followed=db.subscriptions?.find(s=>belongs({seller:s.id}));
  const seller=items[0]||all.find(belongs)||(followed&&{seller:followed.id,sellerName:followed.name});
  if(!seller)return <p role="status">{busy?"Загружаем профиль…":"Профиль продавца недоступен."}</p>;
  return <div className="vendor-page">
    <div className="buybox"><OrderSeller p={seller} me={db.me} expanded/></div>
    <SellerActions {...{seller,items,db,update,busy,go}}/>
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
