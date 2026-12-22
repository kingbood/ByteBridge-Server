import {CardSources,MemoryResult,GraphicsBenchmark,StressConditions} from "./gpu-details";
import {LoadChart,LoadCriterion,TemperatureHistory,ClockHistory} from "./load-chart";
import {bbOrderTable,bbOrderInfo,bbSamePlan,bbSellerPlan} from "./order-profile.js";
import {RecoveryLink} from "./recovery-link";
import React, { useEffect, useState } from "react";
import { passportGuide } from "./passport";
import { PassportFace } from "./passport-face";
import { Download, MonitorPlay } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { measurementRows, missingText } from "./tester-metrics";
import { bbLevelDurations, validCycle, currentTester } from "./tester-profile.js";
import { assessCondition } from "./condition.js";
import { evidence, stageReadings, trustGaps } from "./tester-evidence.js";
import { diskSmart, diskLife, diskRead } from "./disk-evidence.js";
import { boardPorts, boardScope, inventoryScope, boardNotice } from "./board-evidence.js";

export function usesTester(kind) {
  return typeof window!=="undefined" && !!globalThis.bbPages?.supported(kind);
}
export async function launchTester(lot,toast,action="auto"){
  try{
    if(action==="open")toast("Разрешите открыть ByteBridge. Если началось обновление, дождитесь перезапуска.");
    if(action==="auto")toast("Разрешите браузеру открыть ByteBridge. Если окно не появилось, проверьте загрузки.")
    await window.bbPages.start(lot,action,()=>toast("Откройте установщик из загрузок. Не меняйте имя файла."))
  }catch(e){toast(e.message)}
}
export function LaunchButtons({p,busy,toast}){
  const [waiting,set]=useState(false);
  const [answer,show]=useState("");
  useEffect(()=>{
    if(!waiting||!window.bbPages.testerAnswered)return;
    let timer;
    function refresh(){
      clearTimeout(timer);
      if(window.bbPages.testerAnswered(p.id)){show("yes");return}
      show("pending");
      timer=setTimeout(()=>show("help"),15000);
    }
    function updating(e){
      if(e.detail!==p.id.replaceAll("-",""))return;
      clearTimeout(timer);
      show("updating");
      timer=setTimeout(()=>show("help"),60000);
    }
    refresh();
    window.addEventListener("bb-updating",updating);
    window.addEventListener("bb-connected",refresh);
    window.addEventListener("bb-job",refresh);
    return ()=>{clearTimeout(timer);window.removeEventListener("bb-updating",updating);window.removeEventListener("bb-connected",refresh);window.removeEventListener("bb-job",refresh)};
  },[p.id,waiting]);
  useEffect(()=>{
    if(window.bbPages.waiting(p.id))window.bbPages.resume?.();
    const refresh=()=>set(window.bbPages.waiting(p.id));
    refresh();
    window.addEventListener("bb-job",refresh);
    window.addEventListener("storage",refresh);
    return ()=>{window.removeEventListener("bb-job",refresh);window.removeEventListener("storage",refresh)};
  },[p.id]);
  return <LaunchPanel busy={busy} waiting={waiting} answer={answer} recheck={p.recheck} start={()=>launchTester(p,toast,waiting?"open":"auto")} download={()=>launchTester(p,toast,"download")}/>;
}
export function LaunchPanel({busy,waiting,answer,recheck,start,download,notebook=false}){
  return <section className="bb-launch">
    <button className="primary" disabled={busy||(waiting&&answer==="updating")} onClick={start}>
      <MonitorPlay size={18}/>{waiting&&answer==="updating"?"Обновление тестера":waiting?"Открыть тестер повторно":notebook?"Открыть тестер":recheck?"Проверить полученный товар":"Проверить комплектующее"}
    </button>
    <button className="secondary" disabled={busy||(waiting&&answer==="updating")} onClick={download}>
      <Download size={18}/>Скачать установщик
    </button>
    {waiting&&answer==="yes"?<div role="status" className="bb-waiting">Тестер ответил. Продолжите проверку в его окне. Оставьте вкладку открытой.</div>:
     waiting&&answer==="updating"?<div role="status" className="bb-waiting">Тестер обновляется. После перезапуска он откроет эту проверку. Оставьте вкладку открытой.</div>:
     waiting&&answer==="help"?<div role="status" className="bb-waiting">
      <b>Тестер ещё не ответил</b>
      <p>При обновлении дождитесь перезапуска. Повторно открывать тестер не нужно.</p>
      <p>Если окно уже открыто, разрешите сайту доступ к локальной сети. Переключиться в тестер можно через Alt + Tab.</p>
      <p>Если через минуту окна всё ещё нет, откройте ByteBridge с ярлыка и дождитесь обновления. Затем нажмите «Открыть тестер повторно».</p>
      Если это не помогло, закройте тестер и скачайте установщик выше. Запустите его без переименования. Он откроет эту проверку.
     </div>:
     waiting && <div role="status" className="bb-waiting">{answer==="pending"?"Ждём ответа тестера.":"Ожидаем результат."} Оставьте вкладку открытой. {globalThis.bbPages?.pilot&&!notebook?"Во время диагностики потребуется интернет.":"Если браузер запросит доступ к локальной сети, разрешите его для ByteBridge."}</div>}
    <small data-build="Windows 10/11 x64 · 1.6.49">ByteBridge Tester 1.0 · Windows 10/11 x64 · EXE без цифровой подписи Windows</small>
  </section>;
}
const durations={gpu:"31 / 56 / 101 мин",cpu:"15 / 45 / 90 мин",ram:"30 мин — 4 ч",hdd:"15 мин — 24 ч",ssd:"5 мин — 24 ч",mb:"5 / 30 / 60 мин"};
// Match Laptop.Plans and its two-minute cooling intervals.
function notebookMinutes(level,disks){
 const stages=["mb",...disks,"cpu","ram","gpu"];
 return stages.reduce((time,k)=>time+bbLevelDurations[k][level]/60,2*(stages.length-1))+10;
}
function notebookRange(level){
 return notebookMinutes(level,["ssd"])+"–"+notebookMinutes(level,["ssd","hdd"])+" мин";
}
export function TesterCard({p,toast,example=null,failure}){
  const notebook=p.cat==="laptop";
  const r=example||p.hardwareCheck;
  if(r)return <PassportReport failure={failure} key={p.id} p={p} r={r} toast={toast} example={!!example}/>;
  return <section className="bb-check bb-ticket" aria-label="Hardware Tester">
    <div className="bb-ticket-meta">ByteBridge / Диагностика <strong>{notebook?"Ноутбук":p.cat.toUpperCase()}</strong></div>
    <h2 className="bb-ticket-title"><span className="passport-hardware">HARDWARE</span><span className="passport-digital">Tester</span></h2>
    <div className="bb-ticket-device">
      <div><small>Проверка из объявления</small><b>{p.name}</b></div>
      {notebook?<div><small>Basic</small><b>{notebookRange(0)}</b><small>Standard</small><b>{notebookRange(1)}</b></div>:<div><small>Время</small><b>{durations[p.cat]}</b></div>}
    </div>
    <div role="group" className="bb-ticket-links" aria-label="О тестере">
      <a className="bb-preview bb-method" href={notebook?"#notebook-guide":passportGuide(p.cat)} target="_blank" rel="noopener noreferrer">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 5q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1zM12 6v15"/></svg>Что проверяет тестер
      </a>
      {!(notebook&&globalThis.bbPages?.pilot)&&<a className="bb-preview" href={notebook?"#product/laptop0":"./ByteBridge-3D.html?v=1.6.42#"+p.cat} target="_blank" rel="noopener noreferrer">
        <MonitorPlay size={18}/>Посмотреть демо
      </a>}
      <a className="bb-preview bb-intro" href={notebook?"#about":"./ByteBridge-3D.html?v=1.6.4-frames#intro"} target="_blank" rel="noopener noreferrer">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2.2c-1.6 1-2 1.4-2 2.8m0 3h.01"/></svg>Как это работает
      </a>
    </div>
    <ol>
      <li>Откройте ByteBridge Hardware Tester из объявления. Если программы ещё нет, скачайте и установите её.</li>
      {notebook?<li>Заполните осмотр. Для паспорта без оценки выберите «Проверить без нагрузки», затем «Передать базовый паспорт в объявление». Для полной диагностики подключите зарядку, выберите Basic или Standard и нажмите «Начать проверку».</li>:<li>В программе выберите Basic, Standard или Pro. Разрешите отправку результатов и запустите проверку.</li>}
      <li>Вернитесь в объявление. После успешной проверки паспорт появится автоматически.</li>
    </ol>
    <details className="bb-ticket-help"><summary>Подготовка и помощь</summary>
      <p>Перед проверкой сохраните работу, отключите разгон и проверьте охлаждение. Подключите ноутбук к розетке.</p>
      {notebook?<><p>Сначала тестер проверит датчики процессора, графики и выбранных дисков. Дополнительная совместная проба CPU и GPU длится до 10 секунд и не влияет на оценку. Затем плата, накопители, процессор, память и графика проверяются по очереди. Время зависит от дисков и включает паузы на охлаждение по две минуты.</p>
      <p>Если температура процессора недоступна, нажмите «Начать проверку». Если тестер не нашёл PawnIO, нажмите «Установить драйвер» и подтвердите установку в Windows. Тестер проверит датчик снова. Если Windows запретит доступ к драйверу, тестер предложит перезапуск от имени администратора. Если Windows попросит перезагрузку, сохраните работу и перезагрузите ноутбук. Если температура процессора по-прежнему недоступна, тестер покажет доступные тепловые зоны BIOS/UEFI для справки. Можно выбрать «Продолжить без нагрузки». Нажмите «Передать базовый паспорт в объявление». Тестер откроет объявление. Используйте тот же профиль браузера и разрешите доступ к локальной сети. Проверьте данные и опубликуйте без оценки. Позже выберите «Пройти полную проверку» в том же объявлении.</p>
      <p>Укажите в названии бренд и точную модель из тестера. Тестер сверит данные ноутбука до и после нагрузки. Если название не совпадёт, сверьте предложенную модель и нажмите «Подтвердить модель». Повторять проверку не нужно. При повторном тесте и проверке из заказа сайт сравнит отпечатки.</p>
      <p>Оставьте вкладку открытой и разрешите доступ к локальной сети. Если тестер не открылся, скачайте установщик, установите программу и повторите запуск из объявления.</p></>:<>
      {globalThis.bbPages?.pilot?<p>Установите тестер из этого объявления. Сохраните имя загруженного файла и не пересылайте его другим людям. Подключитесь к стабильной сети. Если результат не появился после отправки, обновите страницу объявления.</p>:<p>Если тестер не открылся, проверьте загрузки или нажмите «Скачать установщик». Оставьте эту вкладку открытой. Если браузер запросит доступ к локальной сети, разрешите его для ByteBridge. Если отчёт не появился, нажмите «Возврат на ByteBridge» в тестере. Если открылся другой браузер, скопируйте адрес из отчёта и вставьте его в эту вкладку. Если в тестере есть выбор канала, установите новую версию поверх старой. Не переименовывайте и не пересылайте установщик из объявления.</p>}
      {globalThis.bbPages?.pilot?<p>Запустите проверку в течение 15 минут. Оставьте страницу открытой, пока программа отправляет результаты.</p>:<p>Откройте отчёт в том же браузере и профиле, где создали объявление. Если открылся другой браузер, скопируйте ссылку из программы и вставьте её в нужное окно. Срок действия ссылки учитывает максимальное время проверки и ещё два часа на возврат.</p>}
      </>}
      {p.cat==="gpu"&&<p>Для проверки видеокарты нужны OpenCL, DirectX 11 и доступ к датчику температуры.</p>}
      {(notebook||p.cat==="gpu")&&<p>Перед замером 3D-нагрузки может понадобиться до минуты на прогрев видеокарты. Это время добавляется к плану проверки.</p>}
    </details>
    {p.cat==="gpu"&&<p className="bb-ticket-safety">Если на экране появились полосы или изображение мигает, остановите проверку и сохраните отчёт.</p>}
  </section>;
}

const topics={
  identity:["Идентификация и ограничения",/Производитель|Ревизия|PCI ID|VBIOS|BIOS|Прошивка|драйвер|отпечатка|Сокет/],
  cycle:["Ход проверки",/Длительность|Время цикла|activeSec|tempSamples|Проходы|Пакеты|Сверки|Ошибки сверки|integerRuns|cpu.*Checks|vramPatterns|ramPatterns|sensorLosses/],
  render:["Графический тест · DirectX 11",/^(dx|scene)|DirectX|Direct3D|D3D11|renderSec/],
  heat:["Температура и охлаждение",/^(temp|hotspot|memoryC|rpm|idleC|meanC|stopC|hotspotStopC|vramStopC|marginC|tempSamples|minTjMarginC|clockChangePct|thermalFlags|throttleReads|powerFlags|slowdownFlags|sensorLosses)$|°C|Пик |Запас до остановки|Датчик температуры|Контроль троттлинга|PawnIO|Термодатчики DIMM/],
  vram:["Видеопамять",/VRAM|Видеопамять|памяти|[пП]амять|memoryMhz|memoryC|gpuMemoryBusyPeakPct|gpuVramPeakUsedMiB|gpuMemoryBusBits|vram/],
  type:["Тип и параметры памяти",/памяти|[пП]амять|memoryMhz|gpuMemoryBusBits|Видеопамять|VRAM, МиБ/],
  buffer:["Проверенный объём",/Буфер|bufferMiB|vram|^ram[A-Z]|commitMinMiB|available|Глобальная память|Видеопамять|Объём|ОЗУ, МиБ/],
  passes:["Проходы по памяти",/проход|Проход|vram|ramErrors|ramPatterns|ramCompletedPatterns|ramCheckedMiB|ramVerifiedMiB|ramInversions|ramRestoredMiB|Буфер|bufferMiB|Длительность/],
  vramErrors:["Сверка видеопамяти",/vram|Ошибки VRAM|Проходы до/],
  speed:["Скорость и нагрузка",/gpuComputeUnits|gpuPcie|gpuCorePeakMv|gpuMemoryBusyPeakPct|stress|rate|Rate|mhz|Mhz|watts|load|Gflops|sha256MiBs|activeSec|benchSec|clockChangePct|Flags|throttleReads|Контроль троттлинга/],
  compute:["Сверка вычислений",/gpuComputeUnits|Errors|integerRuns|cpu.*Checks|Сверки|Пакеты|Ошибки|Gflops|sha256MiBs/],
  processor:["Конфигурация процессора",/Ядра|Потоки|Кэш|Частота|Сокет|workers|mhz|stressMhz|rampSec/],
  modules:["Модули и настройки",/Модул|Настроено|Паспортная|SPD|ОЗУ|Объём|ramEccMode/],
  ramErrors:["Сверка ОЗУ",/ramErrors|ramWhea|ramEccMode|ramPatterns|ramCompletedPatterns|ramCheckedMiB|ramVerifiedMiB|ramInversions|ramRestoredMiB|bufferMiB|fillSec|verifySec|проход|Ошибки|Буфер|Длительность/],
  disk:["Накопитель",/Производитель|Объём|Прошивка|Интерфейс|SMART|smartBinding|smartSource|diskSectorBytes|powerOnHours|HealthStatus/],
  smart:["Состояние SMART",/SMART|^smart|HealthStatus|windowsPredictFailure|powerOnHours|powerCycles|host(?:Reads|Writes)|percentageUsed|mediaErrors|criticalWarning|reallocated|pending|uncorrectable|sataCrcRaw|^nvme|^ata|readError|availableSpare|spare|unsafeShutdowns/],
  wear:["Ресурс и запись",/SMART|^smart|powerOnHours|powerCycles|hostWrites|percentageUsed|ataLifeRemainingPct|mediaErrors|criticalWarning|writeMiBs|writtenMiB|^file|availableSpare|spareThreshold|unsafeShutdowns/],
  read:["Чтение и задержки",/sample|^file|writtenMiB|writeMiBs|^read|slowReads|extended|^disk4k|diskQueueDepth|diskSectorBytes|Блоки чтения|Ошибки сверки|Длительность/],
  board:["Конфигурация платы",/Ревизия|BIOS|процессор|RAM|модулей|Производитель|^mb(?!Port|Pnp)/],
  ports:["Контроллеры и разъёмы",/PCI|USB|SATA|Сеть|Аудио|PnP|pnpGroupErrors|boardPnp|boardObservation|mbPnp|wheaEvents/]
};

function PassportReport({p,r,toast,example,failure}){
  const data=evidence(r);
  const ok=validCycle(r);
  return <PassportFace failure={failure} p={p} toast={toast} r={r} data={data} ok={ok} example={example}
    detail={topic=><ReportPanel {...{topic,p,r,data,ok,example}}/>}/>;
}
function Stages({r}){
  return <ol className="pp-stages" aria-label="Результаты этапов">
    {stageReadings(r).map(({name,time,text,error})=><li key={name} className={error?"pp-issue":undefined}>
      <div><b>{name}</b>{time&&<span>{time}</span>}</div>
      <span>{text}</span>
    </li>)}
  </ol>;
}
const eventKeys=["wheaEvents","displayResets","diskEvents"];
function SystemEvents({r}){
  const rows=measurementRows(r,key=>eventKeys.includes(key));
  const flagged=eventKeys.some(key=>r.values[key]>0);
  return <>
    <b>Журнал Windows</b>
    {rows.length>0?<><div className="pp-table">
      {rows.map(([name,value])=><div key={name}><span>{name}</span><b>{value}</b></div>)}
    </div>
    <p className={flagged?"bb-warning":undefined}>{flagged&&"Проверка не засчитана. "}События относятся ко всей системе за время проверки. Связь с выбранным устройством не установлена.</p></>:
      <p>В отчёте нет данных системного журнала. По нему нельзя судить о наличии сбоев.</p>}
  </>;
}

function ReportPanel({topic,p,r,data,ok,example}){
  const {main,checks,count,score,unit,note}=data;
  const table=list=><div className="pp-table">{list.map(([k,v],i)=><div key={i}><span>{k}</span><b>{v}</b></div>)}</div>;
  const v=r.values, cpu=r.kind==="ram", stats=r.kind==="gpu"||r.kind==="cpu";
  const disk=["ssd","hdd"].includes(r.kind);
  const ports=boardPorts(r);
  const temps=Array.from({length:Math.min(30,Math.ceil(r.seconds/60))},(_,i)=>v["minute"+(i+1)]);
  const recorded=temps.filter(Number.isFinite);
  const peak=Math.max(1,...recorded,v.stopC||0);
  const shift=v.rateChangePct;
  const all=topic==="all", proof=r.kind==="gpu"&&v.gpuProof===1;
  const gaps=example?{names:r.absent,count:r.missingCount}:trustGaps(r);
  if(topic==="missing")return <>
    <b>Не проверено · {gaps.count}</b>
    {gaps.names.length>0&&<ul>{gaps.names.map((name,i)=><li key={i}>{missingText(name)}</li>)}</ul>}
    {gaps.names.length<gaps.count&&<p>Остальные пропуски указаны в полном отчёте тестера.</p>}
    {!gaps.count&&<p>В отчёте нет отмеченных пропусков. У профиля есть ограничения.</p>}
  </>;
  if(topic==="adaptive"||topic==="sustained")return <LoadCriterion r={r} topic={topic}/>;
  if(proof&&topic==="benchmark")return <GraphicsBenchmark r={r}/>;
  if(proof&&topic==="profile")return <><b>Длительность нагрузки</b><StressConditions r={r}/></>;
  if(proof&&["buffer","vram","vramErrors","passes"].includes(topic))return <>
    <b>Видеопамять</b>
    <MemoryResult r={r}/>
    <details><summary>Все показатели VRAM</summary>{table(measurementRows(r,key=>topics.vram[1].test(key)))}</details>
  </>;
  const [title,match]=all?["Этапы и показатели",null]:topics[topic];
  const modern=r.version===currentTester;
  const showStages=topic==="cycle"||all;
  const showEvents=modern&&showStages&&r.kind!=="mb";
  const include=key=>(!match||match.test(key))&&(!showEvents||!eventKeys.includes(key));
  const rows=measurementRows(r,key=>include(key)&&!(disk&&/^area\d/.test(key))&&!(r.kind==="mb"&&/^mbPort/.test(key)));
  if(disk){
    if(topic==="identity"||topic==="smart"&&!v.smartBinding)rows.push(["Привязка SMART",diskSmart(r).binding]);
    if(r.kind==="ssd"&&!diskLife(r)&&["smart","wear","all"].includes(topic))rows.push(["Ресурс SSD","Неизвестен"]);
    if(topic==="wear"&&!v.writtenMiB)rows.push(["Проверка записи","Не выполнялась"]);
    if(topic==="read"&&!diskRead(r).direct)rows.push(["Прямое чтение","Не подтверждено"]);
    if(topic==="read"&&!v.disk4kOps&&v.readBlockKiB!==4)rows.push(["Проба 4 КиБ","Нет данных"]);
  }
  // Keep the derived buffer-to-capacity ratio alongside the raw sensor data.
  for(const [label,value] of main){
    if(!include(label))continue;
    if(label==="Буфер VRAM"||label==="Буфер ОЗУ"){
      const raw=rows.findIndex(([key])=>key==="Буфер VRAM, МиБ"||key==="Область ОЗУ, МиБ");
      if(raw>=0)rows[raw]=[label,value];
    }else if(label==="Тип памяти"&&value==="Точно не определён"){
      rows.unshift([label,value]);
    }
  }
  if(topic==="heat"&&r.kind==="gpu"){
    if(!Number.isFinite(r.peaks.hotspot))rows.push(["Hotspot","Нет данных"]);
    if(!Number.isFinite(r.peaks.memoryC))rows.push(["Температура VRAM","Нет данных"]);
  }
  if(topic==="render")return <>
    <LoadChart r={r}/>
    <details><summary>Все показатели DirectX 11</summary>{table(rows)}</details>
  </>;
  return <>
    <b>{title}</b>
    {showStages&&<>
      {!ok&&<p className="bb-warning">{r.reason||"Профиль не подтверждён полностью. Ниже приведены доступные замеры."}<RecoveryLink report={r}/></p>}
      <Stages r={r}/>
      {!example&&<p>{r.signed?"Подпись сервера защищает целостность отчёта. "+(r.sessionBound===true?
        "Параметры устройства совпали с первым контрольным замером.":"Привязка к первому замеру не подтверждена."):
        "У отчёта нет подписи сервера."} Источник измерений — компьютер участника.</p>}
      {r.kind==="gpu"&&!proof&&<CardSources r={r}/>}
      {proof&&<>
        <p>Итог относится только к этим условиям. Скрытые неисправности могут остаться незамеченными.</p>
        <details><summary>Карта и источники</summary><CardSources r={r}/></details>
        <details><summary>Проверка видеопамяти</summary><MemoryResult r={r}/></details>
        <details><summary>Загрузка, частота и FPS</summary><LoadChart r={r}/></details>
        <GraphicsBenchmark r={r}/>
      </>}
      {!proof&&r.signed&&r.calibration&&<div className="notice">
        <b>Сравнение с выборкой · № {r.calibration.revision}</b>
        <p>{r.calibration.n} экз. · Скорость {r.calibration.percent}% от медианы · Пиковая температура {r.calibration.delta>0?"+":""}{r.calibration.delta} °C к медиане.</p>
        <p>{r.calibration.low?"Скорость ниже порога. ":""}{r.calibration.hot?"Температура выше порога. ":""}Сравнение не меняет класс.</p>
      </div>}
      {stats&&<p>Число ошибок вычислений указано за весь тест.</p>}
      {modern&&(cpu||stats)&&<p>Время включает паузы на охлаждение.</p>}
    </>}
    {topic==="identity"&&<>
        {r.kind==="gpu"&&<CardSources r={r}/>}
        {table([...(proof?[]:[["Модель",r.model||"Нет данных"]]),[proof||globalThis.bbPages?.pilot?"Версия формата отчёта":"Версия тестера",r.version||"Архив"],
          ["Отпечаток экземпляра",unit?"Доступен для сверки":"Нет данных"],["Серийный номер",r.facts["Серийный номер платы"]||"Не опубликован"],
          ...(r.kind==="gpu"?[["3DMark Time Spy","Не запускался"],["Часы работы","Нет счётчика в отчёте"],["Деградация","Нельзя измерить за один тест"]]:[])])}
        <details><summary>О проверке</summary><p>{note}</p></details>
        {!unit&&<p className="bb-explain">Сверьте маркировку вручную.</p>}
        {!example&&<small>{r.signed?"Измерения получены с компьютера продавца. Перед завершением заказа проверьте устройство повторно.":"Отчёт без подписи сервера. Повторите тест при получении."}</small>}
      {ok&&r.signed&&["published","reserved","sold"].includes(p.state)&&<CertificateLink id={r.id}/>}
    </>}
    {proof&&topic==="speed"&&<ClockHistory r={r}/>}
    {r.kind==="mb"&&topic==="board"&&<p>{inventoryScope}</p>}
    {r.kind==="mb"&&(topic==="ports"||all)&&<>
      <b>Разъёмы и функции · отметки участника</b>
      {ports?.rows.length?<><p>{boardScope}</p>
        {ports.failed.length>0&&<p className="bb-warning">Не работают при повторной проверке — {ports.failed.map(p=>p.label).join(", ")}.</p>}
        {table(ports.rows.map(p=>[p.label,p.text]))}
        <p>Оценка снижается на 10 баллов за каждую отмеченную неисправность, суммарно до 50 баллов. Пропуски не снижают балл.</p>
      </>:<p>Отметок нет. Сверьте нужные разъёмы при получении.</p>}
      {topic==="ports"&&<><b>Данные Windows</b>
        {boardNotice(r)&&<p className="bb-warning">{boardNotice(r)}</p>}
        <p>События Windows относятся ко всей системе. Они не указывают на конкретный неисправный разъём.</p></>}
    </>}
    {proof&&topic==="type"&&<p>Источник данных о типе памяти — {r.facts["Источник типа памяти"]||"не указан"}.</p>}
    {proof&&(topic==="heat"||all)&&<TemperatureHistory r={r} withLoad={all}/>}
    {!proof&&(topic==="heat"||all)&&recorded.length>0&&<figure className="bb-temperatures">
      <figcaption>{cpu?"Температура CPU":"Температура"} · максимум за минуту</figcaption>
      <div className="bb-bars">{temps.map((t,i)=><div key={i} title={"Минута "+(i+1)+(t==null?" · нет данных":" · "+t+" °C")}>
        <span>{t==null?"–":Math.round(t)}</span>
        <i style={{height:(t==null?0:Math.min(100,t*100/peak))+"%"}}/>
      </div>)}</div>
      <div className="bb-axis"><span>1 мин</span><span>Порог {v.stopC} °C</span><span>{temps.length} мин</span></div>
    </figure>}
    {(topic==="speed"||all)&&stats&&Number.isFinite(shift)&&<p className="bb-explain"><b>Скорость вычислений {shift>0?"+":""}{shift.toLocaleString("ru-RU")} %</b>. Первая и последняя минуты {proof?"вычислений OpenCL":"теста"}.</p>}
    {modern&&stats&&["speed","all"].includes(topic)&&<>
      {v.throttleReads>0?<p>Лимит мощности возможен и без перегрева.</p>:
        <p>Данных о троттлинге нет.</p>}
      {Number.isFinite(v.clockChangePct)&&<p>Сравниваем частоты в начале и конце теста.</p>}
    </>}
    {disk&&["read","all"].includes(topic)&&<>
      {v.slowReads>0&&<p>Запросов от 250 мс — {v.slowReads}. На задержки могла повлиять фоновая нагрузка.</p>}
      {Number.isFinite(v.readP99Ms)&&<p>Задержка p99 показывает, сколько времени хватило для 99 % запросов основного чтения.</p>}
      {v.readAreas>0&&<details><summary>Чтение по зонам · {v.readAreas} из 16</summary>
        <p>Диск разделён на 16 частей. Запросы в каждой части ещё не означают, что прочитаны все данные.</p>
        {table(Array.from({length:16},(_,i)=>["Зона "+(i+1),v["area"+i+"Ops"]>0&&Number.isFinite(v["area"+i+"MaxMs"])?
          v["area"+i+"Ops"].toLocaleString("ru-RU")+" зап. · пик "+v["area"+i+"MaxMs"].toLocaleString("ru-RU")+" мс":"Нет замеров"]))}
      </details>}
    </>}
    {showStages&&<details><summary>О проверке</summary><p>{note}</p></details>}
    {showEvents&&<SystemEvents r={r}/>}
    {!proof&&showStages&&rows.length>0&&<b>Измерения</b>}
    {topic==="heat"?<>
      {table(rows.filter(([k])=>/^(Температура|Hotspot|Порог остановки|Запас|Пик DIMM)/i.test(k)).slice(0,6))}
      <details><summary>Все показания датчиков</summary>{table(rows)}</details>
    </>:proof&&topic==="identity"?<details><summary>Прочие данные карты</summary>{table(rows)}</details>:proof&&showStages?<details><summary>Все измерения</summary>{table(rows)}</details>:table(rows)}
    {!rows.length&&!showStages&&topic!=="identity"&&<p>Нет измерений по этому параметру.</p>}
    {topic==="buffer"&&r.kind==="gpu"&&r.values.vramLimit&&<p>Размер буфера ограничивает {["","свободная ОЗУ","запас выделения Windows","доступная видеопамять","общая память или неизвестный бюджет","предел тестера","половина памяти OpenCL"][r.values.vramLimit]}. Повторные проходы проверяют тот же буфер.</p>}
    {["type","vram","buffer","passes","vramErrors","ramErrors","modules","ports","read","smart","wear","compute"].includes(topic)&&<details><summary>О проверке</summary><p>{note}</p></details>}
    {topic==="heat"&&<p>Запас — сколько градусов оставалось до остановки теста.</p>}
    {all&&<>
      {score!=null&&<div className="bb-evidence">
        <div><span>Полнота данных</span><strong>{score}<small> / 100</small></strong></div>
        <progress value={count} max={checks.length} aria-label="Полнота данных паспорта"/>
        <small>Получено {count} из {checks.length} показателей. Балл описывает наполнение паспорта. Прогноз срока службы недоступен.</small>
        <details><summary>Как рассчитана полнота</summary>
          <p>Каждый пункт даёт одну отметку. Делим число отметок на число пунктов и умножаем на 100. Округляем до целого.</p>
          <ul>{checks.map(([name,seen])=><li key={name}><span>{name}</span><b>{seen?"Есть":"Нет данных"}</b></li>)}</ul>
        </details>
      </div>}
      {r.state==="completed"&&score==null&&<p className="bb-warning">Нет подтверждения всех этапов профиля. Балл полноты не присвоен.</p>}
      {r.truncated&&<p className="bb-warning">Сводка сокращена для передачи в браузер. Полный отчёт можно сохранить в тестере.</p>}
      <a className="bb-preview" href={passportGuide(p.cat)} target="_blank" rel="noopener noreferrer">Методика проверки и источники</a>
    </>}
  </>;
}

function CertificateLink({id}){
  const url=location.origin+"/#certificate/"+id;
  return <div className="bb-qr"><QRCodeSVG size={166} marginSize={4} value={url}/><a href={url} target="_blank" rel="noopener">Открыть подписанный паспорт</a></div>
}
export function Comparison({before,report}){
  const {summary:s,comparison,message,differences,changes,missing}=report;
  const legacyMismatch=comparison==="MATCH"&&!bbSamePlan(before,s);
  return <section className="bb-compare">
    {legacyMismatch?<p>Условия проверки отличаются. Повторите сверку из заказа.</p>:comparison!=="MATCH"&&<p>{message}</p>}
    {bbOrderTable(React.createElement,before,s,report)}
    {[[differences,"Не совпало"],[changes,"Изменилось"],[missing,"Нет данных"]].map(([list,title])=>list?.length>0&&<p key={title}><b>{title}</b> · {list.join(", ")}</p>)}
    {s.state!=="completed"&&<p>{s.reason}<RecoveryLink report={s}/></p>}
  </section>
}
export function BuyerCheck({order:o,p,busy,update,toast}){
  const report=o.buyerReport;
  if(o.state!=="received"&&!report)return null;
  const confirm=bbSamePlan(p.hardwareCheck,report?.summary)&&report?.comparison==="MATCH"&&report.summary.state==="completed"&&!p.invalidSignature;
  return <section className="bb-buyer">
    {report&&<Comparison before={p.hardwareCheck} report={report}/>}
    {o.state==="received"&&<>{!report&&<p>{p.hardwareCheck?"Продавец проверил "+p.hardwareCheck.model+".":"Демонстрационный товар без исходного отпечатка. Подтвердить экземпляр нельзя."} {p.cat==="gpu"||p.hardwareCheck?.level?bbOrderInfo(p.hardwareCheck):"Сверка займёт "+durations[p.cat]}.</p>}
      {confirm?<button className="primary" onClick={()=>update("check",o.id,{confirm:true,reportId:report.id})} disabled={busy}>Подтвердить соответствие</button>:
        (p.cat==="gpu"||p.hardwareCheck?.level)&&!bbSellerPlan(p.hardwareCheck)?null:<LaunchButtons p={{id:o.id,created:o.created,cat:p.cat,recheck:true}} busy={busy} toast={toast}/>}
      <small>{globalThis.bbPages?.pilot?"Сервер сверяет оба отчёта.":"Деморежим. Сверка и спор сохраняются только в этом браузере."} При существенном расхождении откроется спор. {globalThis.bbPages?.pilot?"Оплата и возвраты в бете отключены.":"Автоматического возврата денег нет."}</small>
    </>}
  </section>
}
