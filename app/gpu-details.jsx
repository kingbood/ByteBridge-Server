import React from "react";
import {gpuBenchPassed,gpuLoadPassed,gpuMemoryPassed} from "./tester-profile.js";
import {duration} from "./tester-metrics.js";
import {firmwareStatus} from "./firmware.js";

const fmt=(n,unit="")=>Number.isFinite(n)?n.toLocaleString("ru-RU",{maximumFractionDigits:2})+unit:"Нет данных";
const minLoad=v=>[null,40,70,90][v.dxMode];

function Rows({items}){
  return <div className="pp-table">{items.map(([name,value])=>
    <div key={name}><span>{name}</span><b>{value||"Нет данных"}</b></div>)}</div>;
}

export function CardSources({r}){
  const v=r.values, f=r.facts;
  const fw=firmwareStatus(r);
  const compare=n=>n===1?"Совпадают":n===0?"Различаются":"Нет данных для сравнения";
  const source=(value,name)=>value?value+" · "+(f["Источник "+name]||"источник не указан"):"Нет данных";
  const link=(gen,width)=>[gen>0&&"Gen "+gen,width>0&&"×"+width].filter(Boolean).join(" ");
  return <>
    <Rows items={[
      ["Производитель GPU",fw.manufacturer],["Модель",source(r.model,"модели")],["PCI ID",source(f["PCI ID"],"PCI ID")],
      ["Версия VBIOS",source(fw.version,"VBIOS")],
      ["Память",source(v.gpuShared===1?"Общая с ОЗУ":v.vramTotalMiB>0?fmt(v.vramTotalMiB," МиБ"):f["Память GPU"],"объёма видеопамяти")],
      ["Тип памяти",source(f["Тип видеопамяти"],"типа памяти")],
      ["Источник PCIe",f["Источник PCIe"]],
      ["PCIe до старта",link(v.gpuPcieIdleGen,v.gpuPcieIdleWidth)],
      ["PCIe в 3D · пики",link(v.gpuPcieRenderGen,v.gpuPcieRenderWidth)],
      ["Предел PCIe",link(v.gpuPcieMaxGen,v.gpuPcieMaxWidth)]
    ]}/>
    {(/WMI/.test(f["Тип видеопамяти"]||"")||!f["Тип видеопамяти"])&&<p>Точный стандарт видеопамяти не подтверждён.</p>}
    <b>VBIOS · {fw.status}</b>
    <Rows items={[
      ["Сверка с эталоном",fw.reference],
      ["Версия по Windows",f["VBIOS · Windows"]],
      ...(fw.manufacturer==="NVIDIA"?[["Версия по NVAPI",f["VBIOS · NVAPI"]]]:[]),
      ["Версии в источниках",compare(fw.versionsAgree)],
      ["PCI ID · Windows и DXGI",compare(fw.pciAgree)],
      ["SUBSYS · номер платы",compare(fw.subsystemAgree)],
      ["Источник образа",f["VBIOS · источник образа"]],
      ...(fw.image?[["Размер образа",fmt(v.vbiosImageBytes," байт")],
        ["Структура PCI ROM",v.vbiosStructureOk===1?"Проверена":"Не подтверждена"],
        ["Контрольная сумма x86",v.vbiosChecksumOk===1?"Совпала":v.vbiosChecksumOk===0?"Не совпала":"Не проверена"],
        ["SHA-256 образа",<span style={{overflowWrap:"anywhere"}}>{fw.image}</span>]]:[]),
      ...(fw.matched?[["Производитель платы по эталону",r.firmwareReference.manufacturer],
        ["Модель платы по эталону",fw.model],["Версия эталона",fw.referenceVersion]]:[])
    ]}/>
    {fw.warnings.map(text=><p className="bb-warning" key={text}>{text}.</p>)}
    <p>{fw.details}</p>
    <p>В простое PCIe может снижать скорость и число линий. Два пика в 3D могли быть в разные моменты.</p>
  </>;
}

export function MemoryResult({r}){
  const v=r.values, shared=v.gpuShared===1;
  const minimum=shared?128:Math.max(32,Math.ceil(v.vramTotalMiB/32)*16);
  return <>
    <Rows items={[
      ["Проверка VRAM",v.vramErrors>0?"Ошибки":gpuMemoryPassed(r)?"Охват подтверждён":"Не подтверждена"],
      ["Объём",shared?"Общая с ОЗУ":fmt(v.vramTotalMiB," МиБ")],
      ["Выделено",fmt(v.vramBufferMiB," МиБ")],["Проверено",fmt(v.vramCheckedMiB," МиБ")],
      ["Доля от всей VRAM",shared?"Не применяется":fmt(v.vramCoveragePct," %")],
      ...(!shared&&v.vramStepMiB===1&&v.videoBudgetMiB>0?[
        ["Доступно при старте",fmt(v.videoBudgetMiB," МиБ")],
        ["Доля от доступного объёма",fmt(Math.floor(10000*v.vramCheckedMiB/v.videoBudgetMiB)/100," %")],
        ...(v.vramRequestedMiB>0?[["Цель 80%",fmt(v.vramRequestedMiB," МиБ")]]:[])
      ]:[]),
      ["Проходы до / после",fmt(v.vramInitialRounds)+" / "+fmt(v.vramWarmRounds)],
      ["Ошибки памяти",fmt(v.vramErrors)],
      ...(v.vramLimit?[["Что ограничивает объём",[null,"Свободная ОЗУ","Запас памяти Windows","Доступная видеопамять","Общая память или нет сведений","Предел тестера","Предел OpenCL"][v.vramLimit]]]:[])
    ]}/>
    {v.vramCheckedMiB<minimum&&v.vramRequiredMiB===minimum&&<p>Охват недостаточен. Для оценки нужно проверить минимум {fmt(minimum," МиБ")} за один тест.</p>}
    <p>Требуется по 12 проходов до и после прогрева. {shared?"При общей памяти проверяется буфер 128–256 МиБ.":"Нужно охватить от половины объёма."} Повторные проходы используют тот же буфер. Области, занятые Windows и драйвером, могут остаться вне проверки.</p>
  </>;
}

export function GraphicsBenchmark({r}){
  const v=r.values, passed=gpuBenchPassed(r);
  return <>
    <b>Графический бенчмарк</b>
    <Rows items={[
      ["ByteBridge DX11 · v1",v.gfxErrors>0?"Ошибка":passed?fmt(v.gfxFps," FPS"):"Не подтверждён"],
      ["Сцена по плану","Вращающийся тор · 128 × 48"],
      ["Разрешение",v.dxWidth&&v.dxHeight?v.dxWidth+" × "+v.dxHeight:null],
      ["Итерации шейдера",fmt(v.gfxIterations)],
      ["Время",fmt(v.gfxSec," с")],["Сверено пар",fmt(v.gfxPairs)],["Ошибки",fmt(v.gfxErrors)]
    ]}/>
    <p>Отдельный прогон на 30 секунд без вывода на экран. FPS — число кадров в сверенных парах, делённое на время с паузами и проверкой на процессоре.</p>
    <p>Игры могут работать иначе. Сравнение с другими картами без проверенных результатов по той же методике недоступно.</p>
  </>;
}

export function StressConditions({r}){
  const v=r.values, target=v.dualApi?90:minLoad(v), plan=r.seconds/2;
  const passed=gpuLoadPassed(r);
  const flags=n=>v.throttleReads>0?fmt(n):"Нет данных";
  return <>
    <Rows items={[
      ["Источник загрузки",r.facts?.["Источник загрузки GPU"]],
      ["Нагрузка режима",passed?"Подтверждена":"Не подтверждена"],
      ["От "+(target||"—")+" %",duration(v.dualApi?v.dxHighSec:v.dxProfileSec)],["Дольше всего подряд",duration(v.dualApi?v.dxLongestHighSec:v.dxProfileLongestSec)],
      ["Замеры загрузки",duration(v.dxObservedSec)],[v.dualApi?"План DirectX 11":"План 3D",duration(plan)]
    ]}/>
    {v.dualApi===1&&<details>
      <summary>OpenGL · {duration(v.glSec)} · {fmt(v.glLoad," %")}</summary>
      <Rows items={[
        ["Нагрузка от 90 %",duration(v.glHighSec)],["Дольше всего подряд",duration(v.glLongestHighSec)],
        ["Средняя температура",fmt(v.glMeanC," °C")],["Пик ядра",fmt(v.glPeakC," °C")],
        ["Средний FPS",fmt(v.glFps)],["Сверено пар",fmt(v.glFrames)],["Ошибки",fmt(v.glErrors)]
      ]}/>
      <p>Оба движка проверяются отдельно. Для каждого нужны замеры за 90 % времени и нагрузка от 90 % хотя бы 80 % времени, включая минуту подряд.</p>
    </details>}
    {v.dualApi!==1&&v.dxWarmupSec>0&&<p>{v.dxFlowVersion===1?
      <>Тестер подбирал сложность сцены ByteBridge Flow {duration(v.dxWarmupSec)}. Калибровка и бенчмарк не входят в замеры 3D-нагрузки.</>:
      <>Прогрев занял {duration(v.dxWarmupSec)}. Прогрев и отдельный бенчмарк в замеры 3D-нагрузки не входят.</>}</p>}
    {v.dualApi!==1&&<p>{v.dxWarmupSec>0?
      <>Для подтверждения нужны замеры за {duration(plan*.9)} и загрузка от {target||"—"} % минимум {duration(plan*.8)} суммарно, включая минуту подряд.</>:
      <>Нужны замеры за 90 % этапа и нагрузка от {target||"—"} % минимум 80 % времени, включая минуту подряд.</>} {v.dxMode===1&&"Слабый режим не подтверждает работу при высокой нагрузке."}</p>}
    <details>
      <summary>Паузы и ограничения</summary>
      <Rows items={[
        ["Паузы программы",duration(v.dxSleepSec)],["Ожидание данных GPU",duration(v.dxMapWaitSec)],
        ["Сверка на CPU",duration(v.dxCpuCheckSec)],["Снижение для охлаждения",duration(v.dxCoolingSec)],
        ["Потери датчика",fmt(v.sensorLosses)],["Опросы драйвера",fmt(v.throttleReads)],
        ["Лимит мощности",flags(v.powerFlags)],["Тепловой лимит",flags(v.thermalFlags)],
        ["Аппаратное замедление",flags(v.slowdownFlags)]
      ]}/>
      <p>Время охлаждения может включать паузы. У ограничений драйвера указано число замеров. Снижение частоты само по себе не доказывает перегрев или поломку.</p>
    </details>
  </>;
}
