import {unitReported} from "./identity.js";
import {firmwareStatus} from "./firmware.js";
import {boardPorts,boardInventory,boardScope,inventoryScope,boardNotice} from "./board-evidence.js";
import {diskSmart,diskLife,diskRead,diskNumber,isNvme} from "./disk-evidence.js";
import {gpuLoadPassed,gpuBenchPassed,gpuMemoryPassed,validCycle,boardFields,currentTester,bbLoadSummary,gpuTarget} from "./tester-profile.js";
import {duration,hresult,peakTemperature} from "./tester-metrics.js";

const fmt=(n,unit="")=>Number.isFinite(n)?n.toLocaleString("ru-RU",{maximumFractionDigits:2})+unit:"Нет данных";
const present=value=>typeof value==="string"&&!!value.trim()&&!/^(unknown|default string|n\/a|неизвестно)$/i.test(value);

// Keep partial reports useful. Elapsed time alone is never evidence that a
// stage ran. Missing counters must not be presented as zero errors.
export function stageReadings(r){
  const {kind,values:v,facts:f}=r;
  const modern=r.version===currentTester, stages=[];
  function add(name,seconds,items,error=false){
    const text=items.filter(Boolean).join(" · ");
    stages.push({name,time:Number.isFinite(seconds)?duration(seconds):null,text:text||"Нет данных",error:!!error});
  }
  const stat=(label,n,unit="")=>Number.isFinite(n)?label+fmt(n,unit):null;
  const errors=n=>stat("Ошибок ",n);
  if(kind==="gpu"&&v.gpuProof===1){
    const checked=(ok,failed)=>failed?"Есть ошибки":ok?"Подтверждено":"Не подтверждено";
    const split=Object.hasOwn(v,"vramInitialCheckedMiB")||Object.hasOwn(v,"vramWarmCheckedMiB");
    const memory=(name,sec,rounds,size,faults)=>{
      const done=rounds>=12&&(!split||size>0&&size===v.vramCheckedMiB);
      add(name,sec,[done?"Серия выполнена":"Неполная серия",stat("Проходов ",rounds),
        stat("Проверено ",split?size:done?v.vramCheckedMiB:null," МиБ"),errors(faults)],faults>0);
    };
    add("Проба OpenCL",null,[checked(v.gpuPreflightErrors===0,v.gpuPreflightErrors>0)],v.gpuPreflightErrors>0);
    memory("VRAM до прогрева",v.vramSec,v.vramInitialRounds,v.vramInitialCheckedMiB,v.vramInitialErrors);
    const failed=v.computeErrors>0||v.integerErrors>0;
    add("Вычисления GPU",v.stressSec,[checked(v.computeErrors===0&&v.integerErrors===0&&r.passes>0&&v.integerRuns>0,failed),
      stat("Ошибок FP32 ",v.computeErrors),stat("Ошибок целых чисел ",v.integerErrors)],failed);
    for(const [key,name] of [["dx12","DirectX 12"],["vk","Vulkan"],["rt","Трассировка лучей DXR"]]){
      const count=v[key+"Checks"],faults=v[key+"Errors"];
      if(count==null&&faults==null)continue;
      add(name,v[key+"Sec"],[checked(count>0&&faults===0,faults>0),stat("Сверено ",count),errors(faults),
        key==="rt"&&stat("Попаданий ",v.rtHits),key==="rt"&&stat("Промахов ",v.rtMisses)],faults>0);
    }
    if(v.gpuRestSec>0)add("Отдых перед DirectX 11",v.gpuRestSec,["Без нагрузки. Время отдыха не входит в результат стресс-теста."]);
    if(v.dxWarmupSec>0)add(v.dxFlowVersion===1?"Калибровка ByteBridge Flow":"Подготовка 3D",v.dxWarmupSec,["Время прогрева не входит в результат стресс-теста"]);
    add("Стресс-тест DirectX 11",v.renderSec,[gpuLoadPassed(r)?"Нагрузка режима подтверждена":"Недостаточно данных о длительной нагрузке",
      stat("Средняя загрузка ",v.dxLoad," %"),v.dualApi===1?stat("От 90 % ",v.dxHighSec," с"):stat("От "+[0,40,70,90][v.dxMode]+" % ",v.dxProfileSec," с"),
      stat("Сверено пар ",v.dxFrames),errors(v.dxErrors),f["Direct3D · первое расхождение"]],v.dxErrors>0||v.dxHresult);
    if(v.dualApi===1)add("Стресс-тест OpenGL",v.glSec,[v.glVerified===1&&v.glHighSec>=480&&v.glLongestHighSec>=60?"Нагрузка подтверждена":"Недостаточно данных",
      stat("Средняя загрузка ",v.glLoad," %"),stat("От 90 % ",v.glHighSec," с"),stat("Пик ",v.glPeakC," °C"),
      stat("Сверено пар ",v.glFrames),errors(v.glErrors)],v.glErrors>0);
    memory("VRAM после прогрева",v.warmVramSec,v.vramWarmRounds,v.vramWarmCheckedMiB,v.vramWarmErrors);
    add("Итог по VRAM",null,[checked(gpuMemoryPassed(r),v.vramErrors>0),stat("Охват ",v.vramCoveragePct," %"),errors(v.vramErrors),f["VRAM · место расхождения"]],v.vramErrors>0);
    add("Скорость OpenCL",v.clBenchActiveSec,[stat("",v.checkedGflops," GFLOP/s")]);
    add("Бенчмарк ByteBridge DX11",v.gfxSec,[gpuBenchPassed(r)?fmt(v.gfxFps," FPS"):checked(false,v.gfxErrors>0)],v.gfxErrors>0);
  }else if(kind==="gpu"){
    add("Проба OpenCL",null,[errors(v.gpuPreflightErrors)],v.gpuPreflightErrors>0);
    add("VRAM до прогрева",v.vramSec,[stat("Проходов ",v.vramInitialRounds),stat("Буфер ",v.vramBufferMiB," МиБ")]);
    add("Вычисления GPU",v.stressSec,[stat("Ошибок FP32 ",v.computeErrors),stat("Ошибок целых чисел ",v.integerErrors)],v.computeErrors>0||v.integerErrors>0);
    if(modern)add("3D · DirectX 11",v.renderSec,[gpuTarget(v),bbLoadSummary(r)?.details,v.dxCoolingSamples>0?"Срабатывало снижение нагрузки":null,v.dxLoad<[0,40,70,90][v.dxMode]?"Средняя загрузка ниже цели":null,stat("Средняя загрузка ",v.dxLoad," %"),v.dxWidth&&v.dxHeight?v.dxWidth+" × "+v.dxHeight:null,stat("Пар кадров ",v.dxFrames),errors(v.dxErrors),v.dxHresult?hresult(v.dxHresult):null,f["Direct3D · первое расхождение"]],v.dxErrors>0||v.dxHresult);
    add("VRAM после прогрева",v.warmVramSec,[stat("Проходов ",v.vramWarmRounds)]);
    add("Скорость OpenCL",v.benchSec,[stat("",v.checkedGflops," GFLOP/s")]);
    add("Итог по VRAM",null,[stat("Всего проходов ",v.vramRounds),errors(v.vramErrors),stat("Сверено слов на CPU ",v.vramHostWords),
      stat("Уникальная выборка на CPU ",v.vramHostCoverageKiB," КиБ"),stat("Проходов с удержанием ",v.vramRetentionRounds),
      stat("Проходов с кодом Грея и инверсией ",v.vramAddressRounds),stat("Проходов с бегущим битом ",v.vramWalkingRounds),f["VRAM · место расхождения"]],v.vramErrors>0);
  }else if(kind==="cpu"){
    add("Плавный старт",v.rampSec,[stat("Потоков теста ",v.workers)]);
    add("Вычисления CPU",v.stressSec,[stat("Ошибок SHA-256 ",v.shaErrors),stat("Ошибок FP32 ",v.cpuFloatErrors),
      modern&&stat("Ошибок целых чисел ",v.cpuIntegerErrors),stat("Элементов FP64 ",v.cpuFp64Checks),
      stat("Ошибок FP64 ",v.cpuFp64Errors)],v.shaErrors>0||v.cpuFloatErrors>0||v.cpuIntegerErrors>0||v.cpuFp64Errors>0);
    if(Number.isFinite(v.cpuVectorErrors)){
      const checked=(name,n)=>n===0?name+" · пропущено":stat(name+" · сверено ",n);
      add("Дополнительные вычисления CPU",null,[checked("SSE2",v.cpuSse2Checks),checked("AVX",v.cpuAvxChecks),checked("AVX2",v.cpuAvx2Checks),
        checked("AVX-512F",v.cpuAvx512Checks),checked("FPU (FP64)",v.cpuFpuChecks),stat("Ошибок ",v.cpuVectorErrors)],v.cpuVectorErrors>0);
    }
    if(v.cpuEngine===2){
      const coverage=(label,done,total)=>total>0&&Number.isFinite(done)&&label+" "+fmt(done)+" из "+fmt(total);
      add("Проверка по ядрам",v.cpuCoreSec,[
        v.cpuCoreComplete===1?"Все потоки проверены":v.cpuCoreAvailable!==1?"Проверка по ядрам недоступна":
          v.cpuLogicalTested>0?"Проверена часть потоков":"Проверка потоков не подтверждена",
        coverage("Логических процессоров",v.cpuLogicalTested,v.cpuLogicalTotal),
        coverage("Ядер со всеми потоками",v.cpuPhysicalTested,v.cpuPhysicalTotal),
        v.cpuLogicalSkipped>0&&stat("Недоступно потоков ",v.cpuLogicalSkipped),
        errors(v.cpuCoreErrors)],v.cpuCoreErrors>0);
      add("Переменная нагрузка",null,[stat("Максимум потоков ",v.cpuPeakWorkers),
        stat("Блоков с пониженной нагрузкой ",v.cpuLowBatches),stat("С высокой ",v.cpuHighBatches)]);
      add("Кэш и оперативная память",null,[
        ...[1,2,3].map(n=>v["cpuCacheL"+n+"Checks"]===0?"L"+n+" пропущен":stat("Сверок L"+n+" ",v["cpuCacheL"+n+"Checks"])),
        v.cpuMixedMiB===0?"Совместная проверка CPU и ОЗУ пропущена":stat("Буфер ОЗУ ",v.cpuMixedMiB," МиБ"),
        v.cpuMixedMiB>0&&stat("Сверок данных в ОЗУ ",v.cpuMixedChecks)]);
    }
    add("Скорость SHA-256",v.benchSec,[stat("",v.sha256MiBs," МиБ/с")]);
  }else if(kind==="ram"){
    add("Запись в память",v.fillSec,[stat("Свободно перед запуском ",v.availableRamMiB," МиБ"),
      stat("Цель ",v.ramTargetMiB," МиБ"),stat("Буфер ",v.bufferMiB," МиБ"),stat("Запланировано шаблонов ",v.ramPatterns)]);
    add("Сверка данных",v.verifySec,[stat("Проверено ",v.ramCheckedMiB," МиБ"),stat("От свободной ОЗУ ",v.ramCoveragePct," %"),
      stat("Завершено шаблонов ",v.ramCompletedPatterns),stat("Полных проходов ",r.passes),errors(v.ramErrors),
      stat("Проходов с инверсией ",v.ramInversions),stat("Повторно сверено ",v.ramRestoredMiB," МиБ"),stat("Суммарно с повторами ",v.ramVerifiedMiB," МиБ")],v.ramErrors>0);
    if(v.ramEngine===2){
      add("Нагрузка на контроллер памяти",null,[stat("Потоков ",v.ramWorkers),
        stat("Сверено ",v.ramControllerMiB," МиБ"),v.ramControllerDone===1?"Завершено":"Не завершено"]);
      add("Сохранность данных",null,[stat("Пауза ",v.ramHoldSec," с"),
        stat("Сверено после паузы ",v.ramRetentionMiB," МиБ"),v.ramRetentionDone===1?"Завершено":"Не завершено"]);
    }
    if(v.ramProof===1||v.ramWheaCorrected!=null||v.ramWheaUncorrected!=null)
      add("События памяти WHEA",null,[stat("С исправлением ",v.ramWheaCorrected),
        stat("Без исправления ",v.ramWheaUncorrected)],v.ramWheaCorrected>0||v.ramWheaUncorrected>0);
  }else if(kind==="ssd"||kind==="hdd"){
    const smart=diskSmart(r),life=diskLife(r),read=diskRead(r);
    add("SMART",null,[smart.status,smart.source,stat("Замеров ",v.smartSamples),stat("Наработка ",v.powerOnHours," ч"),
      kind==="ssd"&&(life?stat(life.label+" ",life.percent," %"):"Ресурс SSD неизвестен"),
      stat("Новые ошибки SATA ",v.sataCrcRawDelta),stat("Ошибки носителя ",v.mediaErrors),
      stat("Ожидают замены ",v.pending),stat("Переназначено ",v.reallocated),stat("Неисправимые ",v.uncorrectable)],smart.warning);
    add("Привязка SMART",null,[smart.binding]);
    if(v.disk4kOps!=null||v.disk4kErrors!=null)add("Случайное чтение 4 КиБ",v.disk4kSec,[
      stat("Запросов ",v.disk4kOps),stat("",v.disk4kIOPS," оп/с"),stat("99 % запросов до ",v.disk4kP99Ms," мс"),
      stat("Пик ",v.disk4kMaxMs," мс"),errors(v.disk4kErrors),"Входит во время этапа, исключено из охвата"],v.disk4kErrors>0);
    add(read.full?"Полное чтение":r.level===3?"Полное чтение не подтверждено":v.readBlockKiB===4?"Чтение 4 КиБ":"Выборочное чтение",v.readSec,[
      !read.direct&&"Прямое чтение не подтверждено",read.direct&&Number.isFinite(read.unique)&&"Без повторов "+diskNumber(read.unique)+" МиБ",
      read.coverage,stat("Без пауз ",v.extendedReadMiBs??v.sampleReadMiBs," МиБ/с"),stat("За весь этап ",v.readWallMiBs," МиБ/с"),errors(v.readErrors),
      stat("Запросов в секунду ",v.readIOPS),stat("95 % чтений до ",v.readP95Ms," мс"),stat("99 % до ",v.readP99Ms," мс"),
      stat("Пик ",v.readMaxMs," мс"),stat("От 250 мс · ",v.slowReads),
      v.readAreas>0&&"Замеры в "+v.readAreas+" из 16 зон",
      stat("Сбой на смещении ",v.readFailureOffset," байт")],v.readErrors>0||v.readFailureOffset!=null);
    if(!r.level&&v.writtenMiB>0)add("Сверка временного файла",null,[stat("Запись ",v.writtenMiB," МиБ"),
      stat("Сверено ",v.fileCheckedMiB," МиБ"),stat("Чтение ",v.fileReadMiBs," МиБ/с"),errors(v.fileErrors??r.errors)],(v.fileErrors??r.errors)>0);
  }else if(kind==="mb"){
    const ports=boardPorts(r),inventory=boardInventory(r),notice=boardNotice(r);
    add("BIOS",null,[f.BIOS]);
    if(inventory.length)add("Конфигурация платы",null,inventory.map(([label,value])=>label+" "+value));
    if(ports?.rows.length)add("Разъёмы и функции · отметки участника",null,[
      stat("Работу проверили ",ports.passed),stat("Только обнаружены в Windows ",ports.detected),
      stat("Нечем проверить ",ports.unavailable),stat("Нет на плате ",ports.absent),stat("Неясно ",ports.uncertain),
      ports.failed.length>0&&"Не работают при повторной проверке — "+ports.failed.map(p=>p.label).join(", ")],ports.failed.length>0);
    else add("Разъёмы и функции",null,["Нет отметок о ручной проверке"]);
    if(r.level)add("Наблюдение за платой",v.boardObservationSec,[stat("Опросов ",v.boardPnpScans),
      stat("Подключений ",v.boardPnpAdded),stat("Отключений ",v.boardPnpRemoved),stat("Общий пик замечаний PnP ",v.boardPnpErrors),
      stat("События Kernel-PnP ",v.boardPnpEvents),stat("События WHEA ",v.wheaEvents)],
      v.boardPnpErrors>0&&!notice||v.boardPnpEvents>0||v.wheaEvents>0);
    if(notice)add("Периферия и драйверы",null,[notice]);
    add("Опрос Windows",null,[f["Опрошено устройств PnP"]&&"Устройств "+f["Опрошено устройств PnP"],stat("Ошибок в наблюдаемых группах ",v.pnpGroupErrors)],v.pnpGroupErrors>0);
    for(const group of boardFields){
      const count=f[group+" · устройств"],issues=v[group+" · ошибки PnP"];
      add(group,null,[count&&"Устройств "+count,errors(issues)],issues>0);
    }
  }
  return stages;
}

// Add known gaps even on archived reports lacking the newer diagnostics.
// Keep the signed summary unchanged, including the original missingCount.
export function trustGaps(r){
  const provided=Array.isArray(r?.absent)?r.absent:[];
  const extra=[];
  if(r?.kind!=="laptop"){
    if(!r?.signed)extra.push("Подпись сервера ByteBridge");
    else if(r.sessionBound!==true)extra.push("Привязка параметров устройства к первому контрольному замеру");
    if(!unitReported(r)&&!provided.some(s=>/идентификатор экземпляра|серийный номер накопителя/i.test(s)))
      extra.push("Уникальный идентификатор экземпляра");
    if(r?.kind==="gpu"){
      const fw=firmwareStatus(r);
      if(!fw.image)extra.push("Образ VBIOS для сверки");
      if(!fw.matched)extra.push("Совпадение образа с проверенным сервером эталоном VBIOS");
    }
    if(r?.kind==="mb"){
      const ports=boardPorts(r);
      if(!ports?.rows.length&&!provided.some(s=>/порт|разъём/i.test(s)))extra.push("Ручная проверка разъёмов и функций платы");
      for(const row of ports?.rows||[]){
        if([2,3,6].includes(row.code))extra.push(row.label+" · "+row.text+(row.code===3?", работа не проверена":""));
      }
    }
    if(["ssd","hdd"].includes(r?.kind)){
      const read=diskRead(r),v=r.values||{};
      const gap=(label,pattern)=>{if(!provided.some(s=>pattern.test(s)))extra.push(label)};
      if(diskSmart(r).status==="Нет данных")gap("Состояние SMART",/состояние SMART/i);
      if(v.smartBinding!==2)gap("Сверка серийного номера диска с Windows",/сверка серийного номера/i);
      if(r.kind==="ssd"&&!diskLife(r))gap("Расчётный ресурс SSD",/ресурс.*SSD|percentageUsed|ataLifeRemainingPct/i);
      if(r.kind==="ssd"&&!Number.isFinite(v.mediaErrors))gap("Счётчик ошибок носителя",/ошиб[ок].*носителя|mediaErrors/i);
      if(r.kind==="hdd"&&!Number.isFinite(v.uncorrectable))gap("Неисправимые ошибки чтения HDD",/неисправимые|uncorrectable/i);
      if(!read.full)gap("Чтение всего доступного диапазона диска",/всей поверхности|чтение и запись/i);
      if(!read.fourK&&v.readBlockKiB!==4)gap("Успешная проба чтения 4 КиБ",/4 КиБ/i);
      if(!(v.fileCheckedMiB>0||v.fileReadMiBs>0&&v.writtenMiB>0))gap("Проверка записи на диск",/запис[ьи]|только для чтения/i);
    }
  }
  return {names:[...provided,...extra],count:Math.max(provided.length,r?.missingCount||0)+extra.length};
}

export function evidence(r) {
  const {kind:k,values:v,facts:f,peaks:p}=r;
  const modern=r.version===currentTester;
  const unit=unitReported(r);
  const checks=[], main=[];
  const item=(name,found)=>checks.push([name,!!found]);
  const show=(label,value)=>main.push([label,value]);
  const field=(key,label=key)=>item(label,present(f[key]));
  const measured=(key,label)=>item(label,Number.isFinite(v[key]));
  const sensor=(key,label)=>item(label,Number.isFinite(p[key]));
  const stress=["gpu","cpu","ram"].includes(k);
  const ok=validCycle(r);
  item("Модель",present(r.model));
  if(k!=="cpu")item("Отпечаток экземпляра",unit);
  if(k!=="mb"){
    show(stress?"Время цикла":"Длительность",duration(r.elapsed));
    item(stress?"Полный цикл "+r.seconds/60+" мин":"Завершённый профиль",ok);
    sensor("temp",k==="ram"?"Температура CPU":"Основная температура");
    if(stress)item("Динамика за "+r.seconds/60+" мин",Array.from({length:Math.min(30,r.seconds/60)},(_,i)=>v["minute"+(i+1)]).every(Number.isFinite));
    show(k==="ram"?"Пик CPU":"Пик температуры",fmt(peakTemperature(r)," °C"));
    if(modern&&(k==="gpu"||k==="cpu")){
      measured("clockChangePct","Динамика частоты");
      item("Контроль теплового ограничения",v.throttleReads>0&&Number.isFinite(v.thermalFlags));
    }
  }
  let note;
  function area(volume,total) {
    if(!Number.isFinite(volume))return "Нет данных";
    const ratio=100*volume/total;
    return fmt(volume," МиБ")+(total>0&&ratio<=100?" · "+(ratio<0.01?"< 0,01 %":fmt(ratio," %")):"");
  }
  if(k==="gpu"){
    const size=v.gpuProof===1?v.vramTotalMiB:Number(f["VRAM, МиБ"]),type=f["Тип видеопамяти"];
    const fw=firmwareStatus(r);
    show("VBIOS",fw.status);
    show("Версия VBIOS",fw.version||"Нет данных");
    show("Сверка с эталоном",fw.reference);
    field("PCI ID");field("VBIOS");field("OpenCL · драйвер");
    item("Объём видеопамяти",size>0);
    item("Тип памяти по данным устройства",/GDDR|HBM/i.test(type||""));
    item("VRAM до прогрева",v.vramInitialRounds>=(modern?12:8));
    item("VRAM после прогрева",v.vramWarmRounds>=(modern?12:8));
    if(modern){
      item("Выборочная сверка VRAM на CPU",v.vramHostWords>0);
      item("Парная проверка кадров DirectX 11",v.dxFrames>=60&&v.dxPixels===v.dxFrames*v.dxWidth*v.dxHeight&&v.dxErrors===0);
      measured("dxFps","Скорость рендеринга со сверкой");
      show("DirectX 11",v.dxHresult?hresult(v.dxHresult):v.dxErrors>0?"Ошибок "+fmt(v.dxErrors):
        v.dxFrames>0?"Пар кадров "+fmt(v.dxFrames):"Нет данных");
    }
    measured("vramErrors","Сверка данных VRAM");
    measured("computeErrors","Вычисления FP32");
    measured("integerErrors","Целочисленная сверка с CPU");
    measured("checkedGflops","Скорость OpenCL");
    measured("rateChangePct","Динамика скорости");
    if(!modern)measured("thermalFlags","Флаги троттлинга NVML");
    for(const [x,y] of Object.entries({hotspot:"Hotspot",memoryC:"Температура памяти",mhz:"Частота GPU",memoryMhz:"Частота памяти",load:"Загрузка",watts:"Мощность",rpm:"Вентилятор"}))sensor(x,y);
    show("Видеопамять",v.gpuShared===1?"Общая с ОЗУ":size>0?fmt(size/1024," ГиБ"):f["Память GPU"]||"Нет данных");
    show("Тип памяти",/GDDR|HBM/i.test(type||"")?type:"Точно не определён");
    if(f["Память по справочнику NVIDIA (не замер)"])show("Варианты по NVIDIA",f["Память по справочнику NVIDIA (не замер)"]);
    show("Буфер VRAM",area(v.vramBufferMiB,size));
    show("Проходы до / после прогрева",fmt(v.vramInitialRounds)+" / "+fmt(v.vramWarmRounds));
    show("Ошибки VRAM",fmt(v.vramErrors));
    show("Ошибки FP32 / целых чисел",fmt(v.computeErrors)+" / "+fmt(v.integerErrors));
    show("ByteBridge OpenCL",fmt(v.checkedGflops," GFLOP/s"));
    show("Опросов с тепловым ограничением",v.throttleReads>0?fmt(v.thermalFlags):"Нет данных");
    note="Процент показывает долю VRAM, выделенную под буфер. Повторные проходы используют тот же буфер. Драйвер распределяет страницы памяти, поэтому дефект вне выборки может остаться незамеченным."+
      (modern?"":" Этот профиль не включает графический тест DirectX 11.");
  }else if(k==="cpu"){
    for(const x of ["Ядра","Потоки","Сокет","Частота WMI, МГц"])field(x);
    for(const [x,y] of [["mhz","Частота ядер"],["load","Загрузка"],["watts","Мощность"]])sensor(x,y);
    measured("shaErrors","Проверка SHA-256");measured("cpuFloatErrors","Сверка FP32");
    if(modern)measured("cpuIntegerErrors","Целочисленная сверка CPU");
    measured("sha256MiBs","Скорость SHA-256");measured("rateChangePct","Динамика скорости");
    show("Ядра / потоки",(f["Ядра"]||"—")+" / "+(f["Потоки"]||"—"));
    show("Скорость SHA-256",fmt(v.sha256MiBs," МиБ/с"));
    show("Ошибки SHA-256 / FP32",fmt(v.shaErrors)+" / "+fmt(v.cpuFloatErrors));
    note="Тестер сверяет SHA-256 и FP32"+(modern?", а также целочисленные вычисления":"")+". Профиль охватывает часть инструкций и режимов питания. Уникальный номер процессора не проверен.";
  }else if(k==="ram"){
    const n=Number(f["Модулей"]);
    const every=key=>Number.isInteger(n)&&n>0&&n<=96&&Array.from({length:n},(_,i)=>f[key(i+1)]).every(present);
    field("ОЗУ, МиБ");field("Модулей");
    item("Описание всех модулей",every(i=>"Модуль "+i));item("Скорости всех модулей",every(i=>"Настроено "+i+", MT/s"));
    item("Тайминги SPD",Object.keys(f).some(x=>x.startsWith("SPD ")));
    sensor("memoryC","Температура DIMM");measured("bufferMiB","Объём выборки");measured("ramErrors","Сверка ОЗУ");
    if(modern)measured("ramVerifiedMiB","Суммарный объём сверок");
    show("Модулей",fmt(n));show("Буфер ОЗУ",area(v.bufferMiB,Number(f["ОЗУ, МиБ"])));
    show("Полных проходов",fmt(r.passes));show("Ошибки ОЗУ",fmt(v.ramErrors));
    show("Пик DIMM",fmt(p.memoryC," °C"));
    note=(v.ramProof===1?"Доля рядом с буфером рассчитана от всей установленной памяти. В строке «От свободной ОЗУ» учтена память, доступная перед запуском. ":"")+
      "Повторные проходы проверяют тот же буфер. По нему нельзя определить, какая именно планка дала сбой. Для проверки областей, занятых Windows, нужен загрузочный тест памяти.";
  }else if(k==="ssd"||k==="hdd"){
    const smart=diskSmart(r),life=diskLife(r),read=diskRead(r);
    for(const x of ["Ёмкость, байт","Интерфейс","Прошивка"])field(x);
    item("Состояние SMART",smart.status!=="Нет данных");
    item("Сверка серийного номера с Windows",v.smartBinding===2);
    measured("powerOnHours","Наработка");measured("powerCycles","Включения");measured(r.level===3?"extendedReadMiBs":"sampleReadMiBs","Скорость чтения");
    if(modern){measured("readMaxMs","Задержка чтения");measured("readCoveragePct","Доля прочитанных данных")}
    if(v.diskReadVersion===2)item("Случайное чтение 4 КиБ",read.fourK);
    show("SMART",smart.status);show("Наработка",fmt(v.powerOnHours," ч"));
    show("Привязка SMART",smart.binding);
    show("Охват диска",read.coverage??"Нет данных");
    show("Без повторов",read.unique>0?diskNumber(read.unique)+" МиБ":"Нет данных");
    show("Скорость чтения",fmt(v.extendedReadMiBs??v.sampleReadMiBs," МиБ/с"));
    show("4 КиБ",fmt(v.disk4kIOPS??(v.readBlockKiB===4?v.readIOPS:null)," оп/с"));
    show("Задержка p99",fmt(v.readP99Ms," мс"));
    if(k==="ssd"){
      item("Оценка ресурса контроллером",!!life);measured("hostWritesGiB","Объём записи хостом");measured("mediaErrors","Ошибки носителя");
      if(isNvme(r))measured("criticalWarning","Предупреждения NVMe");
      show(life?.label??"Ресурс SSD",life?fmt(life.percent," %"):"Неизвестен");show("Ошибки носителя",fmt(v.mediaErrors));
      show("Пробная запись",Number.isFinite(v.writeMiBs)?fmt(v.writeMiBs," МиБ/с"):"Не проверена");
      note="Оценка ресурса зависит от модели SSD и не предсказывает дату отказа. ";
    }else{
      for(const [key,label] of [["reallocated","Переназначенные секторы"],["pending","Нестабильные секторы"],["uncorrectable","Неисправимые секторы"]]){measured(key,label);show(label,fmt(v[key]))}
      note="Значение счётчиков RAW зависит от модели HDD. ";
    }
    note+=read.full?"Прочитаны все доступные системе адреса. Скрытые и резервные блоки не проверялись.":
      read.direct?"Проверена часть диска. Повторные запросы не увеличивают охват.":"Чтение физического диска не подтверждено.";
    if(v.disk4kOps>0)note+=" Дополнительная проба 4 КиБ не увеличивает охват. Скорость измерена без пауз между запросами.";
    if(r.level)note+=" Запись на диск в этом профиле не проверялась.";
  }else if(k==="mb"){
    for(const x of ["Производитель","Ревизия","BIOS","Установленный процессор","Слоты RAM по SMBIOS","Установлено модулей","Опрошено устройств PnP"]) {field(x);show(x,f[x]||"Нет данных")}
    for(const x of boardFields)field(x+" · устройств",x);
    measured("pnpGroupErrors","Статус групп PnP");
    show("Ошибки групп PnP",fmt(v.pnpGroupErrors));
    if(v.boardPnpErrors>0)show("Пик замечаний PnP",fmt(v.boardPnpErrors));
    if(boardNotice(r))show("Вне групп платы",fmt(v.mbPnpAdvisories));
    for(const [name,value] of boardInventory(r))show(name,value);
    note=inventoryScope+" "+(boardPorts(r)?.rows.length?boardScope:"Отметок о ручной проверке нет.")+
      " События PnP и WHEA могут относиться к другому устройству или драйверу. Сами по себе они не доказывают неисправность конкретного разъёма.";
  }
  if(stress)show("Запас до остановки",fmt(v.marginC," °C"));
  const count=checks.filter(([,found])=>found).length;
  return {checks,main,note,count,unit,score:ok?Math.round(count*100/checks.length):null};
}
