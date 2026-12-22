const peaks={
  temp:"Температура, °C",hotspot:"Hotspot, °C",memoryC:"Температура памяти, °C",load:"Нагрузка, %",mhz:"Частота, МГц",memoryMhz:"Память, МГц",
  watts:"Мощность, Вт",rpm:"Вентилятор, об/мин",rate:"Скорость, МиБ/с",
};
const result={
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
  readUniqueMiB:"Уникально прочитано, МиБ",readSec:"Время чтения, с",
  boardObservationSec:"Наблюдение за платой, с",boardPnpScans:"Опросы PnP",boardPnpDevices:"Устройства PnP при последнем опросе",
  boardPnpAdded:"Подключения устройств",boardPnpRemoved:"Отключения устройств",boardPnpErrors:"Ошибки устройств PnP · максимум",
  boardPnpEvents:"Предупреждения и ошибки Kernel-PnP",
  cpuAvxChecks:"AVX · сверено значений",cpuAvx2Checks:"AVX2 · сверено значений",
  cpuAvx512Checks:"AVX-512F · сверено значений",cpuFpuChecks:"FPU (FP64) · сверено значений",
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
  smartSamples:"Замеры SMART",readMaxMs:"Наибольшее время чтения блока, мс",slowReads:"Чтения от 250 мс",
  readCoveragePct:"Прочитано от объёма диска, %",readErrors:"Ошибки чтения",availableSpare:"Резерв NVMe, %",
  spareThreshold:"Порог резерва NVMe, %",unsafeShutdowns:"Небезопасные отключения",
  extendedMiB:"Расширенное чтение, МиБ",extendedReadMiBs:"Расширенное чтение, МиБ/с",extendedComplete:"Прочитан весь накопитель",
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
  criticalWarning:"Critical Warning",reallocated:"Переназначенные секторы",pending:"Нестабильные секторы",uncorrectable:"Неисправимые секторы",
  readErrorRateRaw:"Ошибки чтения, RAW",writeMiBs:"Запись, МиБ/с",writtenMiB:"Объём записи, МиБ",fileReadMiBs:"Чтение файла, МиБ/с",
  sampleMiB:"Выборка, МиБ",sampleReadMiBs:"Чтение выборки, МиБ/с",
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
    if(k==="earlyRate"||k==="lateRate")label=(k==="earlyRate"?"Первая минута нагрузки":"Последняя минута нагрузки")+" · медиана, "+(r.kind==="gpu"?"GFLOP/s":"МиБ/с");
    if(k.endsWith(" · ошибки PnP"))label=k;
    if(!label||!include(k))continue;
    const value=k==="dxHresult"?hresult(v):k==="extendedComplete"?(v===1?"Да":"Нет"):
      v===0&&/^cpu(?:Avx|Avx2|Avx512|Fpu)Checks$/.test(k)?"Пропущено":
      k==="readCoveragePct"&&v>0&&v<.01?"< 0,01":number(v);
    rows.push([label,value]);
  }
  for(const [k,v] of Object.entries(r.facts)){
    if(k==="VRAM, МиБ"||k==="ОЗУ, МиБ")continue;
    else if(k==="Ёмкость, байт" && Number(v)>0){if(include("Объём"))rows.push(["Объём",number(Number(v)/1e9)+" ГБ"]);}
    else if(include(k))rows.push([k,v]);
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
