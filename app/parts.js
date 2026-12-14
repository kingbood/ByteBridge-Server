import extended from "./extended.json" with { type: "json" };
export const cats = {
  gpu: "Видеокарты",
  cpu: "Процессоры",
  mb: "Материнские платы",
  ram: "Оперативная память",
  ssd: "SSD-накопители",
  psu: "Блоки питания",
  cool: "Охлаждение",
  case: "Корпуса",
  hdd: "Жёсткие диски",
  fan: "Вентиляторы",
  net: "Сетевые карты",
  sound: "Звуковые карты",
  thermal: "Термопасты",
  optical: "Оптические приводы",
  external: "Внешние диски",
  ups: "ИБП",
  hub: "Контроллеры",
  accessory: "Аксессуары",
};
export const slots = Object.keys(cats).slice(0, 8);
export const pictures = [0, 1, 2, 3, 4, 5, 6, 7, 12, 13];
export const pic = (k) => pictures[Object.keys(cats).indexOf(k)] ?? -1;
export const money = (n) => new Intl.NumberFormat("ru-RU").format(n) + " ₽";
export const inventory = {
  gpu: [
    [
      "NVIDIA GeForce RTX 4070",
      43900,
      "12 ГБ · GDDR6X",
      0,
      "RTX 4070",
      200,
      244,
    ],
    ["NVIDIA GeForce RTX 4060", 25700, "8 ГБ · GDDR6", 0, "RTX 4060", 115, 272],
    [
      "AMD Radeon RX 7800 XT",
      44800,
      "16 ГБ · GDDR6",
      0,
      "RX 7800 XT",
      263,
      267,
    ],
    [
      "NVIDIA GeForce RTX 4090",
      147000,
      "24 ГБ · GDDR6X",
      8,
      "RTX 4090",
      450,
      304,
    ],
    [
      "NVIDIA GeForce RTX 5070",
      54900,
      "12 ГБ · GDDR7",
      0,
      "RTX 5070",
      250,
      242,
    ],
    [
      "AMD Radeon RX 9070 XT",
      63900,
      "16 ГБ · GDDR6",
      0,
      "RX 9070 XT",
      304,
      320,
    ],
    ["Intel Arc B580", 23800, "12 ГБ · GDDR6", 0, "Arc B580", 190, 272],
    [
      "NVIDIA GeForce RTX 3060",
      18200,
      "12 ГБ · GDDR6",
      0,
      "RTX 3060",
      170,
      242,
    ],
    ["AMD Radeon RX 7600", 20300, "8 ГБ · GDDR6", 0, "RX 7600", 165, 204],
    [
      "NVIDIA GeForce RTX 5080",
      113000,
      "16 ГБ · GDDR7",
      0,
      "RTX 5080",
      360,
      304,
    ],
    [
      "NVIDIA GeForce RTX 5090",
      229000,
      "32 ГБ · GDDR7",
      0,
      "RTX 5090",
      575,
      304,
    ],
    [
      "NVIDIA GeForce RTX 5060 Ti",
      39000,
      "16 ГБ · GDDR7",
      0,
      "RTX 5060 Ti",
      180,
      280,
    ],
  ],
  cpu: [
    ["AMD Ryzen 7 7800X3D", 28800, "AM5 · 8 ядер", 1, "AM5", 162],
    ["Intel Core i5-13600K", 17400, "LGA1700 · 14 ядер", 9, "LGA1700", 181],
    ["AMD Ryzen 5 5600", 6700, "AM4 · 6 ядер", 1, "AM4", 88],
    ["AMD Ryzen 7 9800X3D", 38900, "AM5 · 8 ядер", 1, "AM5", 162],
    ["AMD Ryzen 5 7600", 12200, "AM5 · 6 ядер", 1, "AM5", 88],
    ["Intel Core i5-12400F", 8500, "LGA1700 · 6 ядер", 9, "LGA1700", 117],
  ],
  mb: [
    [
      "MSI MAG B650 Tomahawk WiFi",
      14700,
      "AM5 · DDR5 · ATX",
      2,
      "AM5",
      "DDR5",
      "ATX",
    ],
    [
      "ASUS ROG Strix B760-A Gaming WiFi",
      15500,
      "LGA1700 · DDR5 · ATX",
      10,
      "LGA1700",
      "DDR5",
      "ATX",
    ],
    [
      "MSI B550M PRO-VDH WIFI",
      8500,
      "AM4 · DDR4 · mATX",
      2,
      "AM4",
      "DDR4",
      "mATX",
    ],
    [
      "Gigabyte B650M DS3H",
      10800,
      "AM5 · DDR5 · mATX",
      2,
      "AM5",
      "DDR5",
      "mATX",
    ],
    [
      "MSI PRO B760M-P DDR4",
      8300,
      "LGA1700 · DDR4 · mATX",
      2,
      "LGA1700",
      "DDR4",
      "mATX",
    ],
  ],
  ram: [
    ["Kingston FURY Beast RGB", 8100, "32 ГБ · DDR5-6000", 3, "DDR5"],
    ["Corsair Vengeance RGB", 9400, "32 ГБ · DDR5-6000", 11, "DDR5"],
    ["Kingston FURY Beast", 3800, "16 ГБ · DDR4-3200", 3, "DDR4"],
  ],
  ssd: [
    ["Samsung 990 PRO", 8200, "1 ТБ · M.2 NVMe", 4],
    ["Kingston KC3000", 11900, "2 ТБ · M.2 NVMe", 4],
    ["Western Digital Black SN850X", 7900, "1 ТБ · M.2 NVMe", 4],
  ],
  psu: [
    ["Corsair RM750x", 8500, "750 Вт · 80+ Gold", 5, 750],
    ["MSI MAG A550BN", 3600, "550 Вт · 80+ Bronze", 5, 550],
    ["Corsair RM1000e", 12900, "1000 Вт · 80+ Gold", 5, 1000],
    ["be quiet! Pure Power 12 M", 10400, "850 Вт · 80+ Gold", 5, 850],
  ],
  cool: [
    ["DeepCool AK400", 1800, "Башня · 155 мм", 6, 155],
    ["DeepCool AK620", 3900, "Башня · 160 мм", 6, 160],
    ["Noctua NH-D15", 6400, "Башня · 165 мм", 6, 165],
  ],
  case: [
    ["Corsair 4000D Airflow", 5400, "ATX · до 360 мм", 7, "ATX", 360, 170],
    ["DeepCool MATREXX 30", 2400, "mATX · до 250 мм", 7, "mATX", 250, 151],
    ["NZXT H5 Flow (2022)", 6800, "ATX · до 365 мм", 15, "ATX", 365, 165],
    [
      "Cooler Master MasterBox Q300L",
      3300,
      "mATX · до 360 мм",
      7,
      "mATX",
      360,
      159,
    ],
  ],
  hdd: [["Seagate Barracuda", 2400, "2 ТБ · SATA", 12]],
  fan: [["Corsair AF120", 700, "120 мм", 13]],
};
export const examples = Object.fromEntries(slots.map((k) => [k, 0]));
export function problems(b) {
  const {
    gpu,
    cpu,
    mb,
    ram,
    psu,
    cool,
    case: box,
  } = Object.fromEntries(slots.map((k) => [k, inventory[k][b[k]]]));
  const issues = [];
  if (cpu && mb && cpu[4] !== mb[4])
    issues.push("Сокет процессора " + cpu[4] + ", у платы " + mb[4] + ".");
  if (ram && mb && ram[4] !== mb[5])
    issues.push("Плата требует " + mb[5] + ", выбрана память " + ram[4] + ".");
  if (box && mb && box[4] === "mATX" && mb[6] === "ATX")
    issues.push("Плата ATX не помещается в корпус mATX.");
  if (box && gpu && box[5] < gpu[6])
    issues.push(
      "Видеокарта длиннее лимита корпуса на " + (gpu[6] - box[5]) + " мм.",
    );
  if (mb && ram && mb[7] && ram[5] > mb[7])
    issues.push("Превышен максимальный объём памяти платы.");
  if (mb && ram && mb[8] && ram[6] > mb[8])
    issues.push("Для модулей памяти не хватает слотов.");
  if (cool && cpu && !(cool[5] || ["AM4", "AM5", "LGA1700"]).includes(cpu[4]))
    issues.push("У кулера не подтверждено крепление для " + cpu[4] + ".");
  if (box && cool && box[6] && box[6] < cool[4])
    issues.push("Кулер выше лимита корпуса на " + (cool[4] - box[6]) + " мм.");
  if (cpu && gpu && psu && psu[4] < power(b))
    issues.push("Для запаса мощности выбери БП от " + power(b) + " Вт.");
  return issues;
}
export function power(b) {
  return (
    Math.ceil(
      (((inventory.cpu[b.cpu]?.[5] || 0) +
        (inventory.gpu[b.gpu]?.[5] || 0) +
        75) *
        1.2) /
        10,
    ) * 10
  );
}
const ordered = [
  "gpu0",
  "cpu0",
  "mb1",
  "ram0",
  "ssd0",
  "gpu2",
  "cpu1",
  "psu0",
  "cool0",
  "case0",
];
export const seeds = Object.entries(inventory).flatMap(([cat, list]) =>
  list.map(([name, price, spec, img], index) => ({
    id: cat + index,
    cat,
    index,
    name,
    price,
    spec,
    img,
    seller: "demo",
    state: "published",
    grade: index % 3 === 2 ? "B" : "A",
    city: ["Москва", "Санкт-Петербург", "Краснодар", "Казань"][index % 4],
    demo: true,
  })),
);
seeds.sort(
  (a, b) =>
    (ordered.includes(a.id) ? ordered.indexOf(a.id) : 99) -
    (ordered.includes(b.id) ? ordered.indexOf(b.id) : 99),
);
for (const k of slots) inventory[k].push(...extended[k]);
export const swatches = {
  ...{
    "3M": "#FF0000",
    Acer: "#83B81A",
    AMD: "#ED1C24",
    ASUS: "#000000",
    AVM: "#E2001A",
    Circle: "#8669AE",
    Cisco: "#1BA0D7",
    "Cooler Master": "#1E1E28",
    Corsair: "#231F20",
    DeepCool: "#068584",
    Dell: "#007DB8",
    Delta: "#003366",
    Fujitsu: "#FF0000",
    Hitachi: "#E60027",
    HP: "#0096D6",
    Hyundai: "#002C5E",
    Intel: "#0071C5",
    Lenovo: "#E2231A",
    LG: "#A50034",
    Linksys: "#000000",
    MSI: "#FF0000",
    NEC: "#1414A0",
    Netgear: "#2C262D",
    NVIDIA: "#76B900",
    NZXT: "#000000",
    Panasonic: "#0049AB",
    QNAP: "#0C2E82",
    Razer: "#00FF00",
    Samsung: "#1428A0",
    Seagate: "#6EBE49",
    Sony: "#FFFFFF",
    Supermicro: "#151F6D",
    Synology: "#B5B5B6",
    Toshiba: "#FF0000",
    "TP-Link": "#4ACBD6",
    VIVO: "#415FFF",
  },
  TEAMGROUP: "#de221c",
  Mushkin: "#78bc27",
  GeIL: "#ed353a",
  Patriot: "#194790",
  "Silicon Power": "#00a4bb",
  SilverStone: "#0069a6",
  Antec: "#f2bc15",
  Rosewill: "#bd2d39",
  OCZ: "#0b4b96",
  Biostar: "#dc2716",
  APC: "#dc1623",
  "ID-COOLING": "#ff6600",
  "Lian Li": "#007bc1",
  ARCTIC: "#00557b",
  "In Win": "#de2534",
  Enermax: "#b10c25",
  "Tripp Lite": "#185484",
  "Fractal Design": "#455561",
  Seasonic: "#04639f",
  Klevv: "#475660",
  Zalman: "#23559d",
  Cougar: "#ff6400",
  Lexar: "#414449",
  Inno3D: "#ea2c26",
  Phanteks: "#336389",
  ECS: "#d00017",
  "FSP Group": "#0073b9",
  GALAX: "#6540bf",
  GameMax: "#3aad28",
  Gainward: "#bc1326",
  AeroCool: "#048fd1",
  CyberPower: "#0876aa",
  Jonsbo: "#e65f24",
  Transcend: "#c30d25",
  SanDisk: "#e8212b",
  Apacer: "#11769e",
  GAMDIAS: "#d69a12",
  Sparkle: "#1469c0",
  Xigmatek: "#ed7311",
  Micron: "#1765ac",
  SHARKOON: "#2da9df",
  Xilence: "#d53129",
  Supermicro: "#245391",
  Montech: "#169ddb",
  NVIDIA: "#76b900",
  MSI: "#e42031",
  AMD: "#e53920",
  Intel: "#0071c5",
  ASUS: "#0059be",
  Gigabyte: "#f37922",
  Kingston: "#ce1431",
  Corsair: "#f4bb00",
  Samsung: "#153fba",
  DeepCool: "#00b998",
  NZXT: "#7523cf",
  Noctua: "#94604d",
  Seagate: "#58ad42",
  ASRock: "#7eaf31",
  Zotac: "#ffb900",
  Sapphire: "#146aa5",
  Palit: "#439735",
  EVGA: "#444",
  Crucial: "#127ab4",
  "G.Skill": "#d01431",
  Logitech: "#00b8ed",
  "Western Digital": "#177ac2",
  "be quiet!": "#fb7813",
  "Cooler Master": "#8d43ca",
  Thermalright: "#5070b6",
  Razer: "#44d62c",
  PowerColor: "#dd141b",
  PNY: "#094ab1",
  XFX: "#d71f23",
  ADATA: "#2678b9",
  Thermaltake: "#ec2727",
};
export const colorFor = (brand) =>
  Object.entries(swatches).find(
    ([s]) =>
      brand?.toLowerCase() === s.toLowerCase() ||
      brand?.toLowerCase().startsWith(s.toLowerCase() + " "),
  )?.[1] || "#007c7c";
