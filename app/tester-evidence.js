import {hasUnit} from "./identity.js";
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
    const memory=(name,sec,rounds)=>add(name,sec,[rounds>=12?"Серия выполнена":"Неполная серия",stat("Проходов ",rounds),stat("Проверено ",v.vramCheckedMiB," МиБ")]);
    add("Проба OpenCL",null,[checked(v.gpuPreflightErrors===0,v.gpuPreflightErrors>0)],v.gpuPreflightErrors>0);
    memory("VRAM до прогрева",v.vramSec,v.vramInitialRounds);
    const failed=v.computeErrors>0||v.integerErrors>0;
    add("Вычисления GPU",v.stressSec,[checked(v.computeErrors===0&&v.integerErrors===0&&r.passes>0&&v.integerRuns>0,failed),
      stat("Ошибок FP32 ",v.computeErrors),stat("Ошибок целых чисел ",v.integerErrors)],failed);
    if(v.gpuRestSec>0)add("Отдых перед DirectX 11",v.gpuRestSec,["Без нагрузки. Время отдыха не входит в результат стресс-теста."]);
    if(v.dxWarmupSec>0)add(v.dxFlowVersion===1?"Калибровка ByteBridge Flow":"Подготовка 3D",v.dxWarmupSec,["Время прогрева не входит в результат стресс-теста"]);
    add("Стресс-тест DirectX 11",v.renderSec,[gpuLoadPassed(r)?"Нагрузка режима подтверждена":"Недостаточно данных о длительной нагрузке",
      stat("Средняя загрузка ",v.dxLoad," %"),v.dualApi===1?stat("От 90 % ",v.dxHighSec," с"):stat("От "+[0,40,70,90][v.dxMode]+" % ",v.dxProfileSec," с"),
      stat("Сверено пар ",v.dxFrames),errors(v.dxErrors),f["Direct3D · первое расхождение"]],v.dxErrors>0||v.dxHresult);
    if(v.dualApi===1)add("Стресс-тест OpenGL",v.glSec,[v.glVerified===1&&v.glHighSec>=480&&v.glLongestHighSec>=60?"Нагрузка подтверждена":"Недостаточно данных",
      stat("Средняя загрузка ",v.glLoad," %"),stat("От 90 % ",v.glHighSec," с"),stat("Пик ",v.glPeakC," °C"),
      stat("Сверено пар ",v.glFrames),errors(v.glErrors)],v.glErrors>0);
    memory("VRAM после прогрева",v.warmVramSec,v.vramWarmRounds);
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
      add("Дополнительные вычисления CPU",null,[checked("AVX",v.cpuAvxChecks),checked("AVX2",v.cpuAvx2Checks),
        checked("AVX-512F",v.cpuAvx512Checks),checked("FPU (FP64)",v.cpuFpuChecks),stat("Ошибок ",v.cpuVectorErrors)],v.cpuVectorErrors>0);
    }
    add("Скорость SHA-256",v.benchSec,[stat("",v.sha256MiBs," МиБ/с")]);
  }else if(kind==="ram"){
    add("Запись в память",v.fillSec,[stat("Буфер ",v.bufferMiB," МиБ"),stat("Шаблонов ",v.ramPatterns)]);
    add("Сверка данных",v.verifySec,[stat("Полных проходов ",r.passes),errors(v.ramErrors),
      stat("Проходов с инверсией ",v.ramInversions),stat("Повторно сверено ",v.ramRestoredMiB," МиБ"),stat("Суммарно ",v.ramVerifiedMiB," МиБ")],v.ramErrors>0);
  }else if(kind==="ssd"||kind==="hdd"){
    add("SMART",null,[f.SMART,stat("Замеров ",v.smartSamples),stat("Наработка ",v.powerOnHours," ч")],
      (f.SMART&&f.SMART!=="Good")||v.mediaErrors>0||v.criticalWarning>0||v.pending>0||v.reallocated>0||v.uncorrectable>0||v.percentageUsed>=100);
    if(kind==="ssd"&&!r.level)add("Сверка файла · по выбору",null,[stat("Запись ",v.writtenMiB," МиБ"),stat("Чтение ",v.fileReadMiBs," МиБ/с"),
      v.writtenMiB>0&&errors(r.errors)],r.errors>0&&v.writtenMiB>0);
    add(r.level===3?"Полное чтение":"Выборочное чтение",v.readSec,[stat("",v.readUniqueMiB??v.sampleMiB," МиБ"),stat("",v.extendedReadMiBs??v.sampleReadMiBs," МиБ/с"),errors(v.readErrors),
      stat("Чтение до 1 МиБ, QD1 · ",v.readIOPS," оп/с"),stat("95 % чтений до ",v.readP95Ms," мс"),
      stat("Сбой на смещении ",v.readFailureOffset," байт")],v.readErrors>0||v.readFailureOffset!=null);
  }else if(kind==="mb"){
    add("BIOS",null,[f.BIOS]);
    if(r.level)add("Наблюдение за платой",v.boardObservationSec,[stat("Опросов ",v.boardPnpScans),
      stat("Подключений ",v.boardPnpAdded),stat("Отключений ",v.boardPnpRemoved),stat("Ошибок устройств ",v.boardPnpErrors)],
      v.boardPnpErrors>0||v.boardPnpEvents>0||v.wheaEvents>0);
    add("Опрос Windows",null,[f["Опрошено устройств PnP"]&&"Устройств "+f["Опрошено устройств PnP"],errors(v.pnpGroupErrors)],v.pnpGroupErrors>0);
    for(const group of boardFields){
      const count=f[group+" · устройств"],issues=v[group+" · ошибки PnP"];
      add(group,null,[count&&"Устройств "+count,errors(issues)],issues>0);
    }
  }
  return stages;
}

export function evidence(r) {
  const {kind:k,values:v,facts:f,peaks:p}=r;
  const modern=r.version===currentTester;
  const unit=r.signed?r.identified===true:hasUnit(r);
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
    note="Сумма за все проходы учитывает повторные обращения к одному буферу. Отдельную планку и области, занятые Windows, такой тест не изолирует. Для более широкого охвата нужен загрузочный тест памяти.";
  }else if(k==="ssd"||k==="hdd"){
    for(const x of ["Ёмкость, байт","Интерфейс","Прошивка","SMART"])field(x);
    measured("powerOnHours","Наработка");measured("powerCycles","Включения");measured(r.level===3?"extendedReadMiBs":"sampleReadMiBs","Скорость чтения");
    if(modern){measured("readMaxMs","Задержка чтения");measured("readCoveragePct","Доля прочитанных данных")}
    show("SMART",f.SMART||"Нет данных");show("Наработка",fmt(v.powerOnHours," ч"));
    show("Прочитано выборочно",fmt(v.readUniqueMiB??v.sampleMiB," МиБ"));show("Чтение выборки",fmt(v.extendedReadMiBs??v.sampleReadMiBs," МиБ/с"));
    if(k==="ssd"){
      measured("percentageUsed","Оценка ресурса контроллером");measured("hostWritesGiB","Объём записи хостом");measured("mediaErrors","Ошибки носителя");
      if(/nvme/i.test(f["Интерфейс"]||""))measured("criticalWarning","Предупреждения NVMe");
      show("Использовано ресурса",fmt(v.percentageUsed," %"));show("Ошибки носителя",fmt(v.mediaErrors));
      show("Пробная запись",Number.isFinite(v.writeMiBs)?fmt(v.writeMiBs," МиБ/с"):"Нет результата");
      note="Процент ресурса оценивает контроллер. Запись в новый файл выполняется только с согласия владельца. Выборочная проверка может пропустить дефект вне прочитанных участков.";
    }else{
      for(const [key,label] of [["reallocated","Переназначенные секторы"],["pending","Нестабильные секторы"],["uncorrectable","Неисправимые секторы"]]){measured(key,label);show(label,fmt(v[key]))}
      note="Тест читает отдельные участки диска. Дефект между ними может остаться незамеченным. RAW-атрибуты зависят от модели.";
    }
    if(r.level)note=r.level===3?"Последовательное чтение без записи. Сверьте фактический охват диска.":"Диск проверяли выборочно без записи. При повторном чтении тех же участков охват не растёт.";
  }else if(k==="mb"){
    for(const x of ["Производитель","Ревизия","BIOS","Установленный процессор","Слоты RAM по SMBIOS","Установлено модулей","Опрошено устройств PnP"]) {field(x);show(x,f[x]||"Нет данных")}
    for(const x of boardFields)field(x+" · устройств",x);
    measured("pnpGroupErrors","Статус групп PnP");
    show("Ошибки групп PnP",fmt(v.pnpGroupErrors));
    note="Инвентаризация Windows без нагрузки. Подключите устройство к каждому нужному порту и проверьте его вручную. Наличие контроллера не подтверждает работу разъёма.";
  }
  if(stress)show("Запас до остановки",fmt(v.marginC," °C"));
  const count=checks.filter(([,found])=>found).length;
  return {checks,main,note,count,unit,score:ok?Math.round(count*100/checks.length):null};
}
