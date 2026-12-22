import {bbApplyModel} from "../model-review.js";
import { input, modelFor, assess, compareDevice } from "./engine.js";
import { digest, seal, readSigned, configured, secretToken } from "./signing.js";

const response = (data,status=200) => Response.json(data, {status,headers:{"Cache-Control":"no-store"}});
const fail = (status,error) => response({error},status);
const query = env => (sql,...args) => env.DB.prepare(sql).bind(...args);

export async function issue(env, actor, purpose, ref) {
  if (!configured(env)) return null;
  const stmt = query(env), token = secretToken(), now = Date.now(), expires = now + 900000;
  const recheck = purpose === "recheck";
  if (!recheck && purpose !== "sale") return null;
  const condition = recheck ?
    `SELECT l.id FROM lots l JOIN orders o ON l.id=o.lot
       WHERE o.id=? AND o.buyer=? AND o.state='received' AND l.state='reserved'
       AND json_extract(l.data,'$.condition') IS NOT 'Новое'
       AND EXISTS (SELECT 1 FROM gpu_reports WHERE lot=l.id AND orderId IS NULL AND id=json_extract(l.data,'$.reportId'))` :
    `SELECT id FROM lots WHERE id=? AND seller=? AND state='draft' AND json_extract(data,'$.cat')='gpu'`;
  const [,r] = await env.DB.batch([
    stmt(`UPDATE test_sessions SET expires=0 WHERE actor=? AND used IS NULL AND
      ${recheck ? "orderId=?" : "lot=? AND orderId IS NULL"}`,actor,ref),
    stmt(`INSERT INTO test_sessions(tokenHash,actor,lot,orderId,created,expires)
      SELECT ?,?,id,?,?,? FROM (${condition})`,await digest(token),actor,recheck ? ref : null,now,expires,ref,actor),
  ]);
  return r.meta.changes ? { token, expires } : null;
}

function calibration(env, key) {
  try { return JSON.parse(env.BB_GPU_BASELINES || "{}")[key]; } catch { return null; }
}
export async function hardware(req, env) {
  const stmt = query(env);
  if (req.method === "GET") {
    const id = new URL(req.url).searchParams.get("id");
    const row = await stmt(`SELECT r.* FROM gpu_reports r JOIN lots l ON l.id=r.lot
       JOIN members m ON l.seller=m.id WHERE r.id=? AND r.orderId IS NULL AND m.blocked=0
       AND json_extract(l.data,'$.reportId')=r.id AND l.state IN ('published','reserved','sold')`,id).first();
    if (!row) return fail(404,"Паспорт недоступен");
    const report = await readSigned(env,row);
    if (!report) return fail(409,"Подпись не подтверждена");
    return response({ report, payload:row.payload, signature:row.signature, algorithm:"ECDSA-P256-SHA256" });
  }
  if (!configured(env)) return fail(503,"Приём отчётов выключен");
  if (req.method!=="POST" || !req.headers.get("content-type")?.startsWith("application/json") ||
      req.headers.has("origin")) return fail(403,"Нужен клиент");
  const token = req.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token) return fail(403,"Неверный код");
  const hash = await digest(token), now = Date.now();
  const session = await stmt(`SELECT s.* FROM test_sessions s JOIN members m ON m.id=s.actor
    WHERE s.tokenHash=? AND m.blocked=0`,hash).first();
  if (!session) return fail(403,"Неверный код");
  if (session.used || session.expires <= now) return fail(409,"Сеанс завершён");
  if (Number(req.headers.get("content-length")) > 8192) return fail(413,"Слишком большой отчёт");
  const data = await req.arrayBuffer();
  if (data.byteLength>8192) return fail(413,"Слишком большой отчёт");
  let parsed;
  try { parsed = input.safeParse(JSON.parse(new TextDecoder().decode(data))); } catch { /* malformed */ }
  if (!parsed?.success) return fail(400,"Проверьте версию и данные клиента");
  const r = parsed.data, model = modelFor(r);
  if (!model || r.challenge !== hash || now-session.created+1000 < r.elapsedMs ||
      Math.abs(now-1000*r.finished)>120000 || 1000*r.finished < session.created-1000)
    return fail(400,"Модель, время или код проверки не совпадают");
  const {lot,orderId,actor} = session;
  let comparison = null;
  if (orderId) {
    const original = await stmt("SELECT * FROM gpu_reports WHERE lot=? AND orderId IS NULL AND id=(SELECT json_extract(data,'$.reportId') FROM lots WHERE id=?)",lot,lot).first();
    if (!await readSigned(env,original)) return fail(409,"Подпись исходного отчёта не подтверждена");
    comparison = compareDevice(JSON.parse(original.evidence),r);
  }
  const id = crypto.randomUUID();
  const identity = await digest(JSON.stringify([r.vendor,r.device,r.uuidHash || id]));
  const configuration = await digest(JSON.stringify([r.vendor,r.device,r.subsystem,r.bios,r.vramMiB]));
  const modelKey=r.vendor+":"+r.device;
  const rules = await stmt("SELECT * FROM rule_versions WHERE model=? ORDER BY created DESC,rowid DESC LIMIT 1",modelKey).first();
  if (rules && !rules.enabled) return fail(409,"Приём отчётов этой модели приостановлен");
  const assessment = assess(r,calibration(env,modelKey),rules?.seconds ?? 60);
  const evidence = JSON.stringify(r);
  const telemetry = Object.fromEntries(["requested","elapsedMs","samples","peakC","coreMHz","powerW","fanRpm",
    "memoryMHz","passes","stable","errors","benchmark"].map(key=>[key,r[key]]));
  const payload = JSON.stringify({
    id, lot, created:now, comparison, orderHash:orderId ? await digest(orderId) : null,
    model, vendor:r.vendor, device:r.device, vramMiB:r.vramMiB, version:r.version,
    deviceId:"GPU-"+identity.slice(0,24).toUpperCase(), identityLevel:r.uuidHash ? "DEVICE" : "SESSION",
    configuration, health:await digest(JSON.stringify(telemetry)), evidenceHash:await digest(evidence),
    ...telemetry, ...assessment, policyId:rules?.id ?? "default-v1",
  });
  let signature;
  try { signature = await seal(env,payload); } catch { return fail(503,"Нет ключа подписи"); }
  const row = { id,lot,orderId,created:now,payload,signature,evidence,comparison };
  if (!await readSigned(env,row)) return fail(503,"Ключи не согласованы");

  // Exactly one transition may consume the challenge. Every following statement
  // is guarded by the fresh report id, including when two requests race.
  const allowed = orderId ?
    "EXISTS (SELECT 1 FROM orders WHERE id=test_sessions.orderId AND state='received' AND buyer=test_sessions.actor)" :
    "EXISTS (SELECT 1 FROM lots WHERE id=test_sessions.lot AND state='draft' AND seller=test_sessions.actor)";
  const ops = [
    stmt(`UPDATE test_sessions SET used=? WHERE tokenHash=? AND used IS NULL AND expires>?
      AND actor IN (SELECT id FROM members WHERE blocked=0) AND ${allowed}`,id,hash,Date.now()),
    stmt(`INSERT INTO gpu_reports SELECT ?,lot,orderId,?,?,?,?,? FROM test_sessions
      WHERE tokenHash=? AND used=?`,id,now,payload,signature,evidence,comparison,hash,id),
    stmt("INSERT INTO checks SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM gpu_reports WHERE id=?)",
      id,actor,orderId||lot,now,comparison||assessment.result,id),
    stmt("INSERT INTO activity SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM gpu_reports WHERE id=?)",
      id,actor,orderId ? "recheck" : "gpu-report",orderId||lot,now,id),
  ];
  if (!orderId) {
    const draft=await stmt("SELECT data FROM lots WHERE id=? AND state='draft'",lot).first();
    if(!draft)return fail(409,"Черновик недоступен");
    const fields=JSON.parse(draft.data);
    bbApplyModel(fields,model,id);
    ops.push(stmt(`UPDATE lots SET state='ready',data=json_set(data,'$.name',?,'$.spec',?,'$.reportId',?,'$.modelReview',json(?))
      WHERE id=? AND EXISTS(SELECT 1 FROM gpu_reports WHERE id=?)`,model,(r.vramMiB/1024)+" ГБ",id,JSON.stringify(fields.modelReview??null),lot,id));
  }
  if (comparison==="MISMATCH") ops.push(stmt(`UPDATE orders SET state='dispute',note='MISMATCH · Нужна проверка отчётов'
    WHERE id=? AND EXISTS(SELECT 1 FROM gpu_reports WHERE id=?)`,orderId,id));
  const changes = await env.DB.batch(ops);
  if (!changes[0].meta.changes) return fail(409,"Сеанс завершён");
  return response({id,comparison,result:assessment.result},201);
}
