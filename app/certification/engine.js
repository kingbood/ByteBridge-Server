import { z } from "zod";

const int = max => z.number().int().min(0).max(max);
const hex = n => z.string().regex(new RegExp("^[0-9A-F]{" + n + "}$"));
const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const input = z.object({
  version: z.literal("0.1.0"), challenge: hash, finished: int(9999999999),
  vendor: hex(4), device: hex(4), subsystem: hex(8),
  model: z.string().min(1).max(128), vramMiB: int(262144).positive(),
  uuidHash: hash.nullable(), bios: z.string().regex(/^[0-9A-Fa-f.-]{1,95}$/).nullable(),
  requested: int(120).refine(n => [15,30,60,120].includes(n)),
  elapsedMs: int(130000), samples: int(500), peakC: int(150).min(5).nullable(),
  memoryMHz: int(50000).positive().nullable(), fanRpm: int(50000).positive().nullable(),
  coreMHz: int(10000).positive().nullable(), powerW: int(2000).positive().nullable(),
  passes: int(10000000), errors: int(4194304).nullable(),
  stable: z.boolean().nullable(), benchmark: int(2000000).positive().nullable(),
}).strict().superRefine((r,ctx) => {
  const valid = (r.samples === 0) === (r.peakC === null) &&
    (r.passes === 0) === (r.errors === null) &&
    (r.stable === true ? r.passes > 0 && r.errors === 0 && r.elapsedMs >= 1000*r.requested &&
      r.elapsedMs <= r.requested*1000 + 5000 && r.peakC !== null && r.benchmark !== null &&
      r.benchmark === Math.floor(r.passes * 16000 / r.elapsedMs) : r.benchmark === null);
  if (!valid) ctx.addIssue({code:"custom",message:"Противоречивые показатели"});
});
export const models = {
  "10DE:2786": { model:"NVIDIA GeForce RTX 4070", name:"RTX 4070", memory:12288 },
  "1002:747E": { model:"AMD Radeon RX 7800 XT", name:"RX 7800 XT", memory:16384 },
};
export function modelFor(r) {
  const m = models[r.vendor + ":" + r.device];
  return m && r.vramMiB === m.memory && r.model.toUpperCase().includes(m.name) ? m.model : null;
}

// A site operator must supply a versioned, model-specific measured baseline.
// This assessment never elevates an untrusted client to certified status.
export function assess(r, baseline, minSeconds=60) {
  const missing = [], warnings = [], critical = [];
  if (r.errors > 0) critical.push("Ошибки при сверке данных");
  if (r.stable === false) critical.push("Сбой вычислительной проверки");
  if (r.peakC >= 80) critical.push("Достигнут предел температуры стенда");
  if (r.peakC == null || r.samples < r.requested) missing.push("Температура под нагрузкой");
  if (r.stable == null || r.elapsedMs < 1000*r.requested) missing.push("Полная нагрузочная проба");
  if (r.errors == null) missing.push("Сверка буфера");
  if (r.benchmark == null) missing.push("Производительность");
  const calibrated = baseline?.model === modelFor(r) && typeof baseline.version === "string" &&
    baseline.version.length > 0 && Number.isFinite(baseline.mibPerSec) && baseline.mibPerSec > 0 &&
    Number.isInteger(baseline.maxC) && baseline.maxC > 5 && baseline.maxC < 80;
  if (!calibrated) missing.push("Эталон для этой модели");
  if (r.requested < minSeconds) missing.push("Нагрузка от " + minSeconds + " секунд");
  let grade = null, score = null;
  if (critical.length) { grade="F"; score=0; }
  else if (!missing.length) {
    const speed = r.benchmark / baseline.mibPerSec;
    const heat = r.peakC - baseline.maxC;
    if (speed < 0.9) warnings.push("Скорость ниже эталона");
    if (heat > 0) warnings.push("Температура выше эталона");
    if (speed > 1.5) warnings.push("Необычно высокая скорость, нужна сверка");
    grade = heat > 5 || speed < 0.75 || speed > 1.5 ? "C" : warnings.length ? "B" : "A";
    score = { A:95, B:80, C:60 }[grade];
  }
  return { grade, score, critical, warnings, missing, certified:false,
    result: critical.length ? "FAIL" : missing.length ? "INCOMPLETE" : "PASS",
    rules:"gpu-buffer-v2", baseline:calibrated ? baseline.version : null };
}

export function compareDevice(before, after) {
  if (before.vendor !== after.vendor || before.device !== after.device ||
      before.vramMiB !== after.vramMiB || (before.uuidHash && after.uuidHash && before.uuidHash !== after.uuidHash))
    return "MISMATCH";
  if (!before.uuidHash || !after.uuidHash) return "UNVERIFIABLE";
  if (before.subsystem !== after.subsystem || before.subsystem === "00000000" ||
      !before.bios || before.bios !== after.bios) return "PARTIAL MATCH";
  return "MATCH";
}
