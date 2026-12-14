import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";

// The original local setup applied SQL files directly, without a migration ledger.
// Inspect complete groups of tables, preserving existing listings and profiles.
function execute(...args) {
  const cmd = ["--import","./scripts/sites-env.mjs","./node_modules/wrangler/bin/wrangler.js",
    "d1","execute","DB","--local","--config","dist/server/wrangler.json",
    "--persist-to",".wrangler/state","--json",...args];
  const response = JSON.parse(execFileSync(process.execPath,cmd,{encoding:"utf8"}));
  if (!response.length || response.some(item => !item.success)) throw Error("Local D1 failed");
  return response[0].results;
}
const tables = () => new Set(execute("--command","SELECT name FROM sqlite_master WHERE type='table'").map(r=>r.name));
const known = tables();
for (const name of readdirSync("drizzle").filter(f=>/^\d+_.*\.sql$/.test(f)).sort()) {
  const file = "drizzle/" + name;
  const sql = readFileSync(file,"utf8");
  const names = [...sql.matchAll(/CREATE TABLE `(\w+)`/g)].map(m=>m[1]);
  if (!names.length || sql.split("--> statement-breakpoint").some(s=>!s.trim().startsWith("CREATE TABLE ")))
    throw Error("Review local migration before applying " + name);
  if (names.every(n=>known.has(n))) continue;
  if (names.some(n=>known.has(n))) throw Error("Partial local schema for " + name);
  execute("--file",file);
  const updated = tables();
  if (!names.every(n=>updated.has(n))) throw Error("Incomplete local migration " + name);
  console.log("Applied",name);
}
console.log("Local D1 initialized");
