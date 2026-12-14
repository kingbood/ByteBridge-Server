import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

// Trust the operator's separately obtained public key, never a key in the packet.
export async function verifyPassport(packet, jwk, expectedId) {
  if (!jwk || jwk.d || jwk.kty !== "EC" || jwk.crv !== "P-256")
    throw Error("Нужен открытый ключ P-256");
  if (packet?.algorithm !== "ECDSA-P256-SHA256" || typeof packet.payload !== "string" ||
      typeof packet.signature !== "string") throw Error("Неверный формат отчёта");
  const key = await crypto.subtle.importKey("jwk", jwk, {name:"ECDSA",namedCurve:"P-256"}, false, ["verify"]);
  const signature = Buffer.from(packet.signature, "base64");
  if (signature.length !== 64 || signature.toString("base64") !== packet.signature ||
      !await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"}, key, signature, Buffer.from(packet.payload)))
    throw Error("Подпись не подтверждена");
  const report = JSON.parse(packet.payload);
  if (!expectedId || report.id !== expectedId || report.orderHash !== null ||
      !isDeepStrictEqual(report, packet.report)) throw Error("Содержимое или номер отчёта не совпадает");
  return report;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [file, publicKey, expectedId] = process.argv.slice(2);
  try {
    if (!file || !publicKey || !expectedId)
      throw Error("node tools/verify-passport.mjs report.json public.jwk ID");
    const json = async path => JSON.parse(await readFile(path, "utf8"));
    const report = await verifyPassport(await json(file), await json(publicKey), expectedId);
    console.log("Подпись отчёта подтверждена", report.id, report.model, report.deviceId);
    console.log("Проверены подпись и номер. Состояние карты и текущий статус объявления требуют отдельной проверки.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
