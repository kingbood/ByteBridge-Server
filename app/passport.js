import {bbIsExample,bbExampleMetrics} from "./buyer-examples.js";
import { exampleCard } from "./passport-example.js";
import { assessCondition, gradeFor } from "./condition.js";
import { evidence } from "./tester-evidence.js";
import { measurementRows } from "./tester-metrics.js";
import {notebookData} from "./notebook-passport.js";
const prefixes = {
  laptop:"NB",
  gpu: "GPU",
  cpu: "CPU",
  mb: "MB",
  ram: "RAM",
  ssd: "SSD",
  psu: "PSU",
  cool: "CLR",
  case: "CASE",
  hdd: "HDD",
  fan: "FAN",
  net: "NET",
  sound: "SND",
  thermal: "TIM",
  optical: "ODD",
  external: "EXT",
  ups: "UPS",
  hub: "HUB",
  accessory: "ACC",
};
export function checkedTime(p) {
  if (p.seller === "demo")
    return (
      Date.UTC(2026, 11, 12, 15, 40) -
      (p.index * 5 + Object.keys(prefixes).indexOf(p.cat)) * 2190000
    );
  return p.laptopReport?.finished ?? p.hardwareCheck?.finished ?? p.checkedAt;
}
export function passportId(p) {
  if (!p || p.state === "draft") return "";
  if (p.report) return p.report.deviceId;
  const stamp = checkedTime(p);
  const year = new Date(stamp || p.created).getUTCFullYear();
  const key =
    p.seller === "demo"
      ? String(19283 + p.index * 179 + (bbIsExample(p)?10000:0)).padStart(6, "0")
      : p.id.replaceAll("-", "").slice(0, 12).toUpperCase();
  return prefixes[p.cat] + "-" + year + "-" + key;
}
const demoTelemetry = {
  gpu0: { hours: 2147, degradation: 1.8 },
  cpu0: { hours: 2856, degradation: 0.9 },
  hdd0: { hours: 2180 },
};

export function metrics(p) {
  if(p.cat==="laptop"){
    const book=notebookData(p),a=book?.rating;
    return {rows:book?.rows||[],coverage:null,score:a?.score??null,stars:a?.score==null?0:gradeFor(a.score).stars,grade:a?.grade??null,hours:null,degradation:null};
  }
  const values=baseMetrics(p);
  return bbIsExample(p)?bbExampleMetrics(p,values):values;
}
function baseMetrics(p) {
  if(p.hardwareCheck){
    const r=p.hardwareCheck;
    const {score,stars,grade}=assessCondition(!p.invalidSignature&&p.cat===r.kind?r:null);
    return {rows:measurementRows(r),coverage:evidence(r).score,score,stars,grade,hours:r.values.powerOnHours??null,degradation:null};
  }
  if (p.report) {
    const r = p.report;
    const unit = (value, label="") => value == null ? "Нет данных" : value + label;
    return {
      score:r.score, ...gradeFor(r.score), hours:null, degradation:null,
      rows:[
        ["Модель",r.model.replace(/^(NVIDIA GeForce |AMD Radeon )/, "")],["Производитель",r.model.split(" ")[0]],
        ["Видеопамять",unit(r.vramMiB/1024," ГБ")],["Частота ядра",unit(r.coreMHz," МГц")],
        ["Температура GPU",unit(r.peakC," °C")],["Ошибки сверки",unit(r.errors)],
        ["Сверка буфера",unit(r.benchmark," МиБ/с")],["Время нагрузки",unit(Math.round(r.elapsedMs/1000)," с")],
      ],
    };
  }
  const grade = p.grade,
    score =
      p.seller === "demo" && p.id === "gpu0"
        ? assessCondition(exampleCard()).score
        : ({ A: 93, B: 83, C: 64, D: 52, F: 32 }[grade] || 0) + ((p.index || 0) % 6);
  const custom = p.seller !== "demo",
    parts = (p.spec || "").split(" · "),
    [a, b, c] = parts;
  const temp = grade === "B" ? 77 : 67;
  const telemetry = custom ? null : demoTelemetry[p.id];
  const profiles = {
    gpu: [
      ["Видеопамять", a],
      ["Тип памяти", b],
      ["Температура GPU", temp + " °C"],
      ["Ошибки памяти", "0"],
      ["3DMark Time Spy", p.id === "gpu0" ? "17 600" : null],
      ["Стресс-тест", "15 мин"],
    ],
    cpu: [
      ["Сокет", a],
      ["Конфигурация", b],
      ["Температура", temp + 8 + " °C"],
      ["Ошибки вычислений", "0"],
      ["Троттлинг", "Не выявлен"],
      ["Стресс-тест", "15 мин"],
    ],
    mb: [
      ["Сокет", a],
      ["Тип памяти", b],
      ["Формат", c],
      ["Температура VRM", "58 °C"],
      ["Проверка всех портов", null],
      ["Стабильность", "Без сбоев"],
    ],
    ram: [
      ["Объём", a],
      ["Профиль", b],
      ["Число проходов", "4"],
      ["Ошибки памяти", "0"],
      ["Тест под нагрузкой", "30 мин"],
    ],
    ssd: [
      ["Объём", a],
      ["Интерфейс", b],
      ["Ресурс SMART", "97 %"],
      ["Температура", "48 °C"],
      ["Записано", "18 ТБ"],
      ["Ошибки данных", "0"],
    ],
    hdd: [
      ["Объём", a],
      ["Интерфейс", b],
      ["Переназначенные секторы", "0"],
      ["Нестабильные секторы", "0"],
      ["Температура", "39 °C"],
    ],
    psu: [
      ["Мощность", a],
      ["Сертификация", b],
      ["Напряжение линии 12 В", null],
      ["Пульсации", null],
      ["Защита при перегрузке", null],
    ],
    cool: [
      ["Конструкция", a],
      ["Высота", b],
      ["Скорость вентилятора", "1 280 об/мин"],
      ["Температура CPU", "73 °C"],
      ["Шум", null],
    ],
    case: [
      ["Формат", a],
      ["Длина GPU", b],
      ["Состояние панелей", null],
      ["Передние порты", null],
    ],
    fan: [
      ["Диаметр", a],
      ["Скорость", "1 210 об/мин"],
      ["Регулировка PWM", "Работает"],
      ["Шум", null],
    ],
    net: [["Скорость соединения"], ["Потеря пакетов"], ["Ошибки передачи"]],
    sound: [["Частота дискретизации"], ["Каналы"], ["Проверка разъёмов"]],
    thermal: [["Масса"], ["Срок годности"], ["Теплопроводность"]],
    optical: [["Интерфейс"], ["Скорость чтения"], ["Ошибки чтения"]],
    external: [["Ёмкость"], ["Интерфейс"], ["SMART"]],
    ups: [["Мощность"], ["Ресурс батареи"], ["Время автономной работы"]],
    hub: [["Число каналов"], ["Регулировка PWM"], ["Питание"]],
    accessory: [["Совместимость"], ["Комплектность"], ["Внешнее состояние"]],
  };
  return {
    score: custom || !grade ? null : score,
    hours: telemetry?.hours ?? null,
    degradation: telemetry?.degradation ?? null,
    stars: custom || !grade ? 0 : gradeFor(score).stars,
    rows: [
      ["Модель", p.name.replace(/^(NVIDIA GeForce |AMD Radeon )/, "")],
      ["Серийный номер", custom ? "Недоступен" : "XXXXX"],
      ...profiles[p.cat].map(([label, v]) => [
        label,
        custom || !v ? "Не проверено" : v,
      ]),
    ],
  };
}

export function passportGuide(category){
  const chapter=["gpu","cpu","ram","mb","ssd","hdd","laptop"].includes(category)?category:"intro";
  return "./method.html?v=guide11#"+chapter;
}
