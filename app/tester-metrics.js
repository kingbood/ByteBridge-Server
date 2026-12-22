import {diskSmart,diskNumber} from "./disk-evidence.js";
import {boardLabels,boardPorts,boardValue} from "./board-evidence.js";

const peaks={
  temp:"Температура, °C",hotspot:"Hotspot, °C",memoryC:"Температура памяти, °C",load:"Нагрузка, %",mhz:"Частота, МГц",memoryMhz:"Память, МГц",
  watts:"Мощность, Вт",rpm:"Вентилятор, об/мин",rate:"Скорость, МиБ/с",
};
const result={
  ...boardLabels,
  vbiosPciMatch:"VBIOS · совпадение PCI ID",vbiosSubsystemMatch:"VBIOS · совпадение SUBSYS",
  vbiosVersionMatch:"VBIOS · совпадение версий",vbiosImageBytes:"VBIOS · размер образа, байт",
  vbiosStructureOk:"VBIOS · структура PCI ROM",vbiosChecksumOk:"VBIOS · контрольная сумма x86",
  dx12Available:"Поддержка DirectX 12",dx12Checks:"DirectX 12 · сверено результатов",dx12Errors:"DirectX 12 · ошибки",
  dx12Batches:"DirectX 12 · пакеты",dx12Sec:"DirectX 12 · время сверки, с",
  rtAvailable:"Поддержка DXR",rtChecks:"DXR · сверено лучей",rtErrors:"DXR · ошибки",
  rtBatches:"DXR · пакеты",rtSec:"DXR · время сверки, с",rtHits:"DXR · попадания",rtMisses:"DXR · промахи",
  vkAvailable:"Поддержка Vulkan",vkChecks:"Vulkan · сверено результатов",vkErrors:"Vulkan · ошибки",
  vkBatches:"Vulkan · пакеты",vkSec:"Vulkan · время сверки, с",
  vkApiMajor:"Vulkan · основная версия",vkApiMinor:"Vulkan · дополнительная версия",
  vramInitialCheckedMiB:"VRAM до прогрева · сверено, МиБ",vramWarmCheckedMiB:"VRAM после прогрева · сверено, МиБ",
  vramInitialErrors:"VRAM до прогрева · ошибки",vramWarmErrors:"VRAM после прогрева · ошибки",
  glSec:"Замер OpenGL, с",glLoad:"OpenGL · средняя загрузка, %",glLoadPeak:"OpenGL · пик загрузки, %",
  glHighSec:"OpenGL · нагрузка от 90%, с",glLongestHighSec:"OpenGL · от 90% подряд, с",
  glPeakC:"OpenGL · пик ядра, °C",glMeanC:"OpenGL · средняя температура, °C",glFps:"OpenGL · средний FPS",
  glFrames:"OpenGL · сверено пар кадров",glErrors:"OpenGL · ошибки кадров",glObservedSec:"OpenGL · замеры, с",
  dxWarmupSec:"Подготовка 3D вне зачётного времени, с",dxWarmupDraws:"Отрисовки при подготовке 3D",dxParallelBatches:"Параллельные пакеты",
  dxProfileSec:"Время от порога режима, с",dxProfileLongestSec:"От порога режима подряд, с",
  dxQueueDepth:"Глубина очереди",dxOverlapPairs:"Пар с перекрытием рендеринга и сверки",
  dxSleepSec:"Паузы программы в 3D, с",dxCpuCheckSec:"Сверка на процессоре, с",dxMapWaitSec:"Ожидание данных GPU, с",
  dxStressDraws:"Дополнительные отрисовки без сверки",
  clBenchActiveSec:"Вычисления OpenCL в бенчмарке, с",gfxVersion:"Версия графического бенчмарка",gfxIterations:"Бенчмарк · итерации шейдера",
  gfxSec:"Бенчмарк · время, с",gfxPairs:"Бенчмарк · сверено пар",gfxErrors:"Бенчмарк · ошибки",
  vramTotalMiB:"Выделенная видеопамять карты, МиБ",vramCheckedMiB:"Проверенный буфер, МиБ",
  vramCoveragePct:"Доля всей видеопамяти, %",vramBudgetCoveragePct:"Доля от доступной видеопамяти, %",vramPlannedMiB:"План с учётом ограничений, МиБ",vramRequestedMiB:"Запрошено видеопамяти, МиБ",gpuPcieIdleGen:"PCIe · поколение до теста",
  gpuPcieIdleWidth:"PCIe · линии до теста",gpuPcieRenderGen:"PCIe · пиковое поколение в 3D",gpuPcieRenderWidth:"PCIe · пик активных линий в 3D",
  resumeCount:"Продолжений после перерыва",
  readUniqueMiB:"Прочитано без повторов, МиБ",readSec:"Время всего этапа чтения, с",
  readIoSec:"Время основных запросов без пауз, с",readBlockKiB:"Размер запроса, КиБ",readWallMiBs:"За всё время этапа с паузами, МиБ/с",
  readAreas:"Зон с замерами из 16",readOver50Ms:"Чтения от 50 мс",readOver1000Ms:"Чтения от 1 с",
  readP999Ms:"Задержка чтения · 99,9-й процентиль, мс",
  diskSectorBytes:"Размер сектора, байт",diskQueueDepth:"Глубина очереди чтения",
  diskStartC:"Температура диска в начале, °C",diskEndC:"Температура диска в конце, °C",diskPeakC:"Пик температуры диска, °C",
  disk4kSec:"4 КиБ · время внутри этапа чтения, с",disk4kOps:"4 КиБ · операций",disk4kErrors:"4 КиБ · ошибки чтения",
  disk4kIOPS:"4 КиБ · операций в секунду без пауз",disk4kMiBs:"4 КиБ · скорость без пауз, МиБ/с",
  disk4kP50Ms:"4 КиБ · медиана задержки, мс",disk4kP95Ms:"4 КиБ · 95-й процентиль, мс",
  disk4kP99Ms:"4 КиБ · 99-й процентиль, мс",disk4kMaxMs:"4 КиБ · пик задержки, мс",
  smartSource:"Источник SMART",smartBinding:"Сверка диска с Windows",windowsPredictFailure:"Прогноз отказа Windows",
  hostReadsGiB:"Прочитано за срок службы, ГиБ",ataLifeRemainingPct:"Остаток ресурса по SMART, %",
  ataReallocationEvents:"События переназначения секторов",ataSpinRetries:"Повторные попытки раскрутки",
  ataStartStopCycles:"Циклы запуска и остановки",ataLoadUnloadCycles:"Циклы парковки головок",
  ataThresholdCount:"Порогов производителя ATA",ataNormalizedMinMargin:"Минимальный запас до порога ATA, пунктов",
  ataMarginAttribute:"Атрибут ATA с минимальным запасом",ataReallocationEventsDelta:"Новые переназначения за тест",
  ataSpinRetriesDelta:"Новые попытки раскрутки за тест",sataCrcRawDelta:"Новые ошибки передачи SATA за тест",
  reallocatedDelta:"Переназначено секторов за тест",pendingDelta:"Новые нестабильные секторы за тест",
  uncorrectableDelta:"Новые неисправимые ошибки за тест",mediaErrorsDelta:"Новые ошибки носителя за тест",
  nvmeErrorLogEntries:"NVMe · записей в журнале ошибок",nvmeErrorLogEntriesDelta:"NVMe · новых записей за тест",
  nvmeBusyMinutes:"NVMe · работа контроллера, мин",nvmeSensorMaxC:"NVMe · самый горячий датчик в последнем опросе, °C",
  nvmeHostReadCommands:"NVMe · команд чтения",nvmeHostWriteCommands:"NVMe · команд записи",
  nvmeCriticalMinutesDelta:"NVMe · критический нагрев за тест, мин",nvmeWarningMinutesDelta:"NVMe · нагрев выше порога за тест, мин",
  unsafeShutdownsDelta:"Небезопасных отключений за тест",spareLost:"Потеря резерва NVMe за тест, п. п.",
  percentageUsedDelta:"Изменение износа за тест, п. п.",fileCheckedMiB:"Сверено во временном файле, МиБ",fileErrors:"Ошибки сверки файла",
  boardObservationSec:"Наблюдение за платой, с",boardPnpScans:"Опросы PnP",boardPnpDevices:"Устройства PnP при последнем опросе",
  boardPnpAdded:"Подключения устройств",boardPnpRemoved:"Отключения устройств",boardPnpErrors:"Ошибки устройств PnP · максимум",
  boardPnpEvents:"Предупреждения и ошибки Kernel-PnP",
  cpuAvxChecks:"AVX · сверено значений",cpuAvx2Checks:"AVX2 · сверено значений",
  cpuAvx512Checks:"AVX-512F · сверено значений",cpuFpuChecks:"FPU (FP64) · сверено значений",
  cpuSse2Checks:"SSE2 · сверено значений",cpuEngine:"Версия проверки CPU",
  cpuCoreAvailable:"Проверка по ядрам доступна",cpuCoreComplete:"Все ядра и потоки проверены",
  cpuLogicalTotal:"Логических процессоров в Windows",cpuLogicalTested:"Проверено логических процессоров",
  cpuLogicalSkipped:"Недоступно логических процессоров",cpuPhysicalTotal:"Физических ядер",
  cpuPhysicalTested:"Ядер со всеми проверенными потоками",cpuCoreErrors:"Несовпадения в проверке по ядрам",
  cpuCoreBatches:"Вычислительные блоки по ядрам",cpuCoreSec:"Проверка по ядрам, с",
  cpuPeakWorkers:"Максимум потоков теста",cpuLowBatches:"Блоки с пониженной нагрузкой",cpuHighBatches:"Блоки с высокой нагрузкой",
  cpuMixedMiB:"CPU и ОЗУ · буфер, МиБ",cpuMixedChecks:"CPU и ОЗУ · сверки",
  cpuCacheL1Checks:"Кэш L1 · сверки",cpuCacheL2Checks:"Кэш L2 · сверки",cpuCacheL3Checks:"Кэш L3 · сверки",
  cpuCacheL1KiB:"Кэш L1 · буфер, КиБ",cpuCacheL2KiB:"Кэш L2 · буфер, КиБ",cpuCacheL3KiB:"Кэш L3 · буфер, КиБ",
  cpuVectorErrors:"Ошибки в дополнительных вычислениях CPU",
  hotspotStopC:"Остановка по Hotspot, °C",vramStopC:"Остановка по VRAM, °C",
  gpuPciePeakGen:"PCIe · наибольшее поколение при тесте",gpuPciePeakWidth:"PCIe · максимум активных линий при тесте",
  gpuMemoryBusBits:"Ширина шины видеопамяти, бит",gpuVramPeakUsedMiB:"Пик занятой выделенной видеопамяти, МиБ",
  vramAddressRounds:"VRAM · проходы с кодом Грея и его инверсией",vramWalkingRounds:"VRAM · проходы с бегущим битом",
  gpuComputeUnits:"Вычислительные блоки OpenCL",gpuPcieMaxGen:"PCIe · максимальное поколение по NVML",
  gpuPcieMaxWidth:"PCIe · максимум линий по NVML",gpuMemoryBusyPeakPct:"Пиковая занятость контроллера памяти, %",
  gpuCorePeakMv:"Пиковое напряжение ядра GPU, мВ",
  vramRetentionRounds:"VRAM · проходы с удержанием данных",vramHostCoverageKiB:"Уникальная выборка VRAM на CPU, КиБ",
  cpuFp64Checks:"Матрицы FP64 · сверено элементов",cpuFp64Errors:"Ошибки матриц FP64",
  ramInversions:"ОЗУ · проходы с инверсией",ramRestoredMiB:"ОЗУ · повторная сверка после восстановления, МиБ",
  readOps:"Операции чтения",readIOPS:"Чтение до 1 МиБ при глубине очереди 1, оп/с",readMeanMs:"Средняя задержка чтения, мс",
  readP50Ms:"Медиана задержки чтения, мс",readP95Ms:"Задержка чтения · 95-й процентиль, мс",readP99Ms:"Задержка чтения · 99-й процентиль, мс",
  sataCrcRaw:"Ошибки передачи SATA CRC за всё время",nvmeWarningMinutes:"NVMe · выше порога предупреждения за всё время, мин",
  nvmeCriticalMinutes:"NVMe · критический нагрев за всё время, мин",
  sceneFrames:"Отрисовано кадров",sceneFps:"Последнее окно, FPS",sceneAvg:"Средняя скорость, FPS",sceneMin:"Минимум, FPS",sceneMax:"Максимум, FPS",sceneMs:"Время кадра в последнем окне, мс",sceneElapsed:"Время серии 3D, с",gpuUsedMiB:"Занято VRAM, МиБ",gpuTotalMiB:"Объём VRAM, МиБ",gpuLimitW:"Лимит мощности, Вт",fan0Pct:"Вентилятор 0, %",fan1Pct:"Вентилятор 1, %",fan0Rpm:"Вентилятор 0, об/мин",fan1Rpm:"Вентилятор 1, об/мин",
  vramSec:"Первая проверка VRAM, с",stressSec:"Вычислительная нагрузка, с",renderSec:"Графический этап, с",
  warmVramSec:"Повторная проверка VRAM, с",benchSec:"Измерение скорости, с",rampSec:"Плавный старт, с",
  fillSec:"Запись в ОЗУ, с",verifySec:"Сверка ОЗУ, с",
  vramPatterns:"Шаблоны VRAM",vramStepMiB:"Шаг выделения VRAM, МиБ",vramSegments:"Блоки VRAM до 16 МиБ",vramHostWords:"Слова VRAM, сверенные на CPU",
  dxMode:"Режим DirectX (1–3)",dxCooling:"Снижение нагрузки активно",dxObservedSec:"DirectX · время с замерами загрузки, с",dxHighSec:"DirectX · загрузка от 90 %, с",
  dx70Sec:"DirectX · от 70 %, с",dx70LongestSec:"DirectX · от 70 % без перерыва, максимум, с",
  dxTargetSec:"DirectX · в целевом диапазоне режима, с",dxLongestHighSec:"DirectX · от 90 % без перерыва, максимум, с",
  dxCoolingSec:"DirectX · ограничение для охлаждения, с",
  dxCoolingSamples:"Замеры при снижении нагрузки",dxMaxIterations:"Максимум итераций шейдера",
  dxLoad:"Средняя загрузка GPU на этапе DirectX, %",dxFrames:"Сверено пар кадров",dxPixels:"Проверено позиций пикселей",dxErrors:"Ошибки рендеринга",
  dxFps:"Пар кадров в секунду со сверкой",dxActiveSec:"Рендеринг и сверка, с",dxWidth:"Ширина кадра, пикс.",dxHeight:"Высота кадра, пикс.",
  dxHresult:"Код DirectX · HRESULT",
  clockChangePct:"Изменение частоты под нагрузкой, %",minTjMarginC:"Минимальный запас до TjMax, °C",
  powerFlags:"Опросов с лимитом мощности",slowdownFlags:"Опросов с аппаратным замедлением или сигналом питания",sensorLosses:"Потери данных датчика",
  wheaEvents:"WHEA · предупреждения и ошибки в системе",displayResets:"Сбросы видеодрайвера в системе",diskEvents:"Ошибки или повторы операций диска в системе",
  cpuIntegerChecks:"Сверки целых чисел CPU",cpuIntegerErrors:"Несовпадения целых чисел CPU",
  ramPatterns:"Шаблоны ОЗУ",ramVerifiedMiB:"Сверено за все проходы ОЗУ, МиБ",
  ramTargetMiB:"Цель проверки ОЗУ, МиБ",ramCheckedMiB:"Проверено без повторов, МиБ",
  ramRequestedPercent:"Выбрано от свободной ОЗУ, %",ramPlannedMiB:"План с учётом запаса, МиБ",
  ramFilledMiB:"Записано при первом заполнении, МиБ",ramFirstReadMiB:"Сверено при первом чтении, МиБ",
  ramSeriesBase:"Полных проходов до возобновления",
  ramWorkers:"Потоков проверки ОЗУ",ramThreadLimit:"Максимум потоков проверки ОЗУ",
  ramControllerMiB:"Проверено под нагрузкой на контроллер, МиБ",ramRetentionMiB:"Повторно сверено после паузы, МиБ",
  ramHoldSec:"Пауза перед повторной сверкой, с",ramHoldTargetSec:"Запланированная пауза, с",
  ramEccMode:"Коррекция ошибок ОЗУ по SMBIOS",
  ramWheaCorrected:"Исправленные события памяти WHEA",ramWheaUncorrected:"Неисправленные события памяти WHEA",
  ramCompletedPatterns:"Завершено шаблонов ОЗУ",ramCoveragePct:"От свободной ОЗУ, %",
  ramLimit:"Выбор объёма ОЗУ",ramMinMiB:"Минимум свободной ОЗУ, МиБ",commitMinMiB:"Минимальный запас выделения Windows, МиБ",
  smartSamples:"Замеры SMART",readMaxMs:"Наибольшее время чтения блока, мс",slowReads:"Чтения от 250 мс",
  readCoveragePct:"Прочитано от объёма диска, %",readErrors:"Ошибки чтения",availableSpare:"Резерв NVMe, %",
  spareThreshold:"Порог резерва NVMe, %",unsafeShutdowns:"Небезопасные отключения",
  extendedMiB:"Последовательное чтение, МиБ",extendedReadMiBs:"Последовательное чтение без пауз, МиБ/с",extendedComplete:"Прочитан весь доступный диапазон",
  "vramInitialRounds": "VRAM до прогрева · проходы",
  "vramWarmRounds": "VRAM после прогрева · проходы",
  "vramErrors": "Несовпадения в VRAM",
  "computeErrors": "Несовпадения FP32 GPU",
  "integerErrors": "Несовпадения целых чисел GPU / CPU",
  "integerRuns": "Целочисленные сверки GPU / CPU",
  "tempSamples": "Замеры температуры в цикле",
  "idleC": "До старта, °C",
  "meanC": "Средняя за цикл, °C",
  "marginC": "Запас до остановки, °C",
  "stressLoad": "Средняя загрузка под нагрузкой, %",
  "stressWatts": "Средняя мощность под нагрузкой, Вт",
  "stressMhz": "Средняя частота под нагрузкой, МГц",
  "rateChangePct": "Изменение скорости за этап нагрузки, %",
  "throttleReads": "Опросов флагов ограничений",
  "thermalFlags": "Опросов с тепловым ограничением",
  "ramErrors": "Несовпадения в ОЗУ",
  "shaErrors": "Несовпадения SHA-256",
  "cpuFloatChecks": "Сверки FP32 CPU",
  "cpuFloatErrors": "Несовпадения FP32 CPU",
  "pnpGroupErrors": "Ошибки PnP в проверенных группах",
  "readFailureOffset": "Смещение ошибки чтения, байт",
  gpuPreflightErrors:"Несовпадения в пробе OpenCL",availableRamMiB:"Свободная ОЗУ до теста, МиБ",availableCommitMiB:"Запас выделения Windows, МиБ",
  ramAfterDxMiB:"Доступная ОЗУ после запуска DirectX, МиБ",commitAfterDxMiB:"Запас выделения Windows после запуска DirectX, МиБ",videoBudgetMiB:"Доступный бюджет VRAM, МиБ",vramLimit:"Код ограничения буфера VRAM",vramBufferMiB:"Буфер VRAM, МиБ",vramRounds:"Сверок VRAM",activeSec:"Время выполнения задач, с",checkedGflops:"Расчёты, GFLOP/s",
  stopC:"Порог остановки, °C",sha256MiBs:"SHA-256, МиБ/с",workers:"Потоки теста",bufferMiB:"Область ОЗУ, МиБ",
  powerOnHours:"Наработка, ч",powerCycles:"Включений",hostWritesGiB:"Записано, ГиБ",percentageUsed:"Использовано ресурса по SMART, %",mediaErrors:"Ошибки носителя",
  criticalWarning:"NVMe · код критического предупреждения",reallocated:"Переназначенные секторы",pending:"Нестабильные секторы",uncorrectable:"Неисправимые секторы",
  readErrorRateRaw:"Ошибки чтения, RAW",writeMiBs:"Запись, МиБ/с",writtenMiB:"Объём записи, МиБ",fileReadMiBs:"Чтение файла, МиБ/с",
  sampleMiB:"Прочитано с повторами, МиБ",sampleReadMiBs:"Чтение выборки без пауз, МиБ/с",
};
export const hresult=n=>"0x"+(n>>>0).toString(16).padStart(8,"0").toUpperCase();
// Use the full-rate renderer summaries as well as the lower-rate sample stream.
// Signed evidence is kept unchanged. This value is for presentation only.
export function peakTemperature(r){
  const v=r?.values||{},t=r?.peaks?.temp;
  if(r?.kind!=="gpu")return t;
  const readings=[t,v.computePeakC,v.dxPeakC,v.glPeakC,v.gpuPeakC].filter(Number.isFinite);
  return readings.length?Math.max(...readings):undefined;
}
export function measurementRows(r,include=()=>true){
  const number=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:2});
  const rows=[];
  const smart=["ssd","hdd"].includes(r.kind)?diskSmart(r):null;
  const ports=boardPorts(r);
  if(include("Длительность")&&r.kind!=="mb")rows.push(["Длительность",duration(r.elapsed)]);
  if(include("Видеопамять")&&r.kind==="gpu"&&r.facts["VRAM, МиБ"]>0)rows.push(["Видеопамять",number(Number(r.facts["VRAM, МиБ"])/1024)+" ГиБ"]);
  if(include("Объём")&&r.kind==="ram"&&r.facts["ОЗУ, МиБ"]>0)rows.push(["Объём",number(Number(r.facts["ОЗУ, МиБ"])/1024)+" ГиБ"]);
  if(r.passes||r.errors){
    const passLabel=({gpu:"Пакеты FP32",cpu:"Сверки SHA-256",ram:"Полные проходы ОЗУ",ssd:"Блоки чтения",hdd:"Блоки чтения"})[r.kind]||"Проходы";
    if(include(passLabel))rows.push([passLabel,number(r.passes)]);
    if(include("Ошибки сверки")&&(!["ssd","hdd"].includes(r.kind)||r.values.fileReadMiBs>0||r.errors))rows.push(["Ошибки сверки",number(r.errors)]);
  }
  for(const [k,v] of Object.entries(r.peaks)){
    const label=k==="rate"&&r.kind==="gpu"?"OpenCL, GFLOP/s":k==="temp"&&r.kind==="ram"?"Температура CPU, °C":peaks[k];
    if(label&&include(k))rows.push([label+" · макс.",number(k==="temp"?peakTemperature(r):v)]);
  }
  for(const [k,v] of Object.entries(r.values)){
    let label=result[k];
    if(k==="ataLifeRemainingPct"&&r.values.ataKingstonE7===1)label="Остаток ресурса по SMART E7, %";
    if(k==="readIOPS"&&r.values.readBlockKiB===4)label="Чтение 4 КиБ по одному запросу, оп/с";
    const area=/^area([0-9]|1[0-5])(Ops|MaxMs)$/.exec(k);
    if(area)label="Зона "+(Number(area[1])+1)+" из 16 · "+(area[2]==="Ops"?"запросов":"пик задержки, мс");
    if(k==="earlyRate"||k==="lateRate")label=(k==="earlyRate"?"Первая минута нагрузки":"Последняя минута нагрузки")+" · медиана, "+(r.kind==="gpu"?"GFLOP/s":"МиБ/с");
    if(k.endsWith(" · ошибки PnP"))label=k;
    if(!label||!include(k))continue;
    if(Object.hasOwn(boardLabels,k)){
      if(r.kind==="mb"&&(!k.startsWith("mbPort")||ports))rows.push([label,boardValue(k,v)]);
      continue;
    }
    const value=k==="smartBinding"?smart?.binding??"Нет данных":
      k==="smartSource"?smart?.source??"Нет данных":
      k==="windowsPredictFailure"?(v===1?"Есть предупреждение":v===0?"Предупреждения нет":"Нет данных"):
      k==="ataMarginAttribute"?"0x"+v.toString(16).toUpperCase().padStart(2,"0"):
      k.startsWith("vbios")&&k!=="vbiosImageBytes"?(v===1?"Да":v===0?"Нет":"Нет данных"):
      k==="ramEccMode"?({3:"Без коррекции",4:"Контроль чётности",5:"Однобитная ECC",6:"Многобитная ECC",7:"CRC"})[v]??"Нет данных":
      k==="ramLimit"?["Цель достигнута","Оставлен запас свободной ОЗУ","Оставлен запас выделения Windows",
      "Нет температуры CPU","Не удалось выделить весь объём"][v]??"Нет данных":
      k==="dxHresult"?hresult(v):k==="extendedComplete"?(v===1?"Да":"Нет"):
      k==="cpuCoreAvailable"||k==="cpuCoreComplete"||["dx12Available","vkAvailable","rtAvailable"].includes(k)?(v===1?"Да":"Нет"):
      (k==="cpuLogicalTotal"||k==="cpuPhysicalTotal")&&v===0?"Нет данных":
      v===0&&/^cpu(?:Sse2|Avx|Avx2|Avx512|Fpu|CacheL[123]|Mixed)Checks$/.test(k)?"Пропущено":
      ["readCoveragePct","readUniqueMiB","extendedMiB","disk4kSec","readIoSec"].includes(k)?diskNumber(v):number(v);
    rows.push([label,value]);
  }
  if(ports)for(const {key,label,text} of ports.rows)if(include(key))rows.push([label,text]);
  for(const [k,v] of Object.entries(r.facts)){
    if(k==="VRAM, МиБ"||k==="ОЗУ, МиБ")continue;
    else if(k==="Ёмкость, байт" && Number(v)>0){if(include("Объём"))rows.push(["Объём",number(Number(v)/1e9)+" ГБ"]);}
    else if(include(k))rows.push([k,k==="SMART"&&smart?smart.status:v]);
  }
  return rows;
}

export function duration(sec){
  if(!Number.isFinite(sec))return "Нет данных";
  const n=Math.floor(sec);
  return n>=60?Math.floor(n/60)+" мин"+(n%60?" "+(n%60)+" с":""):sec.toLocaleString("ru-RU",{maximumFractionDigits:1})+" с";
}
export const missingText=name=>result[name]||name;

export {peaks as bbPeakLabels,result as bbValueLabels};
