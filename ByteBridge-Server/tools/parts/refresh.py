"""Rebuild ByteBridge model filter data. Python 3.10+ and curl."""
import argparse
import json
import re
import subprocess
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

OUTPUT = Path(__file__).resolve().parents[2] / "public" / "data"
BASE = "docyx/pc-part-dataset/c52a04ca9465c83997ed335f7767b09a2005dd26"
EXTRA = "Yanis-Blot/pc-part-dataset/39cfcdb288cf705ce819f6fb0f9be12e42343afe"
FILES = {
    "video-card": "gpu", "cpu": "cpu", "motherboard": "mb", "memory": "ram",
    "internal-hard-drive": "storage", "power-supply": "psu", "cpu-cooler": "cool",
    "case": "case", "case-fan": "fan", "wired-network-card": "net",
    "wireless-network-card": "net", "sound-card": "sound", "thermal-paste": "thermal",
    "optical-drive": "optical", "external-hard-drive": "external", "ups": "ups",
    "fan-controller": "hub", "case-accessory": "accessory",
}
RECENT = ["AMD Ryzen 7 9850X3D", "AMD Ryzen 9 9950X3D2 Dual Edition",
          "Intel Core Ultra 7 270K Plus", "Intel Core Ultra 5 250K Plus",
          "Intel Core Ultra 5 250KF Plus"]
MULTI = """Tripp Lite|Gelid Solutions|Gear Head|I/O Magic|Athena Power|Cooler Master|Fractal Design|
Geometric Future|Iceberg Thermal|In Win|Lian Li|Mars Gaming|PC Cooler|PC Power & Cooling|Super Flower|
Super Talent|Yate Loon|be quiet!|Neo Forza|SK Hynix|Silicon Power|Arctic Silver|Innovation Cooling|
Thermal Grizzly|Thermal Hero|Fantom Drives|NEMIX RAM|Oyen Digital|Titanium Micro|Water Panther|
Western Digital|Feb Smart|Hawking Technology|Creative Labs|HT Omega|Turtle Beach|Club 3D|Amazon Basics|
FSP Group|Zero Infinity|Broadway Com|DAN Cases|Deco Gear|Element Gaming|Empire Gaming|Golden Field|
HG Computers|Parvum Systems|teenage engineering|High Power|Replace Power|Solid Gear""".replace("\n", "").split("|")
PREFIX = re.compile("^(" + "|".join(map(re.escape, MULTI)) + r"|\S+)\s+(.*)$")
CAPS = {"Asus":"ASUS", "Deepcool":"DeepCool", "Zotac":"ZOTAC", "SeaSonic":"Seasonic",
        "Silverstone":"SilverStone", "SK Hynix":"SK hynix", "Aerocool":"AeroCool"}


def clean(value):
    return " ".join(str(value).replace("\u200e", "").split())


def load(cache, key):
    filename, extra = key
    path = cache / (filename + (".extra" if extra else ".json"))
    if not path.exists():
        url = f"https://raw.githubusercontent.com/{EXTRA if extra else BASE}/data/json/{filename}.json"
        data = subprocess.check_output(["curl", "-fsSL", "--max-time", "50", "--retry", "2", url])
        json.loads(data)
        path.write_bytes(data)
    return json.loads(path.read_bytes())


def convert(row, category):
    """Match the detailed fork's fields to the flat dataset."""
    props = row["listSpecs"]
    result = {"name": row["name"]}
    if category == "gpu":
        result.update(chipset=props["Chipset"], memory=float(props["Memory"].split()[0]))
    elif category == "psu":
        result.update(wattage=int(props["Wattage"].split()[0]))
    elif category == "storage":
        cap, unit = props["Capacity"].split()
        result.update(type=props["Type"], capacity=int(float(cap) * (1000 if unit == "TB" else 1)),
                      form_factor=props["Form Factor"])
    elif category == "ram":
        result.update(speed=re.findall(r"\d+", props["Speed"]), modules=re.findall(r"\d+",props["Modules"]),
                      cas_latency=props.get("CAS Latency"))
    return result


def gpu_brand(chip):
    if chip.startswith("Arc "):
        return "Intel"
    if chip.startswith(("Radeon", "Fire", "Vega")):
        return "AMD"
    return "NVIDIA"


def rows(category, row):
    brand, model = PREFIX.fullmatch(clean(row["name"])).groups()
    if model.casefold().startswith(brand.casefold() + " "):
        model = model[len(brand) + 1:]
    brand = CAPS.get(brand, brand)
    if category == "gpu":
        chip = clean(row["chipset"])
        yield "gpu", gpu_brand(chip), chip
        short = re.sub(r"\s+\d+GB\b", "", chip).removesuffix(" LHR")
        if short.lower() not in model.lower():
            if short.startswith(("GeForce ", "Radeon ")):
                model = re.sub(r"^" + re.escape(short.split(" ", 1)[1]) + r"\b", "", model, flags=re.I).strip()
            model = f"{chip} {model}"
        if not re.search(r"\b\d+(\.\d+)?\s*GB?\b", model, re.I):
            model += f" {row['memory']:g} GB"
    elif category in ("storage", "external"):
        cap = row["capacity"]
        model += f" {cap//1000} TB" if cap % 1000 == 0 else f" {cap} GB"
        if category == "storage":
            category = "ssd" if row["type"] == "SSD" else "hdd"
            if row["form_factor"]:
                form = str(row["form_factor"])
                model += " " + form + ("″" if form in ("2.5","3.5","1.8") else "")
    elif category == "ram":
        generation, speed = row["speed"] if isinstance(row["speed"],list) else ("", row["speed"])
        n, size = row["modules"]
        model += f" DDR{generation}-{speed} {n}×{size}"
        if row["cas_latency"]:
            model += f" CL{row['cas_latency']}"
    elif category == "psu" and not re.search(r"\b\d+\s*W\b", model, re.I):
        model += f" {row['wattage']} W"
    elif category == "fan" and row["size"]:
        model += f" {row['size']} mm"
    elif category == "thermal" and row["amount"]:
        model += f" {row['amount']} g"
    yield category, brand, clean(model)


def build(cache):
    tasks = [(f, False) for f in FILES] + [(f, True) for f in list(FILES)[:8]]
    data = defaultdict(dict)
    with ThreadPoolExecutor(max_workers=6) as pool:
        for (f, detailed), records in zip(tasks, pool.map(lambda key: load(cache, key), tasks)):
            category = FILES[f]
            if category == "cpu" and not detailed:
                records = [{"name": n} for n in RECENT] + records
            for record in records:
                item = convert(record, category) if detailed else record
                for target, brand, model in rows(category, item):
                    if not brand or not model or any(x in (brand+model) for x in "<>"):
                        raise ValueError(item)
                    data[target].setdefault((brand.casefold(), model.casefold()), (brand, model))
    result = {k:list(items.values()) for k,items in data.items()}
    for key, items in result.items():
        print(key, len(items), "models,", len({b for b,_ in items}), "brands")
    print(sum(map(len,result.values())), "entries,", len({b for items in result.values() for b,_ in items}), "brands")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "parts.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",",":")),encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="Reuse a snapshot directory if available.")
    args = parser.parse_args()
    with TemporaryDirectory() as work:
        cache = args.cache or Path(work)
        cache.mkdir(parents=True, exist_ok=True)
        build(cache)
