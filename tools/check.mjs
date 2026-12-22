import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { handleRequest } from "../app/api/service.js";
import {
  problems,
  examples,
  inventory,
  slots,
  swatches,
} from "../app/parts.js";
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("drizzle/0000_wandering_black_panther.sql", "utf8"));
db.exec(readFileSync("drizzle/0001_web_and_gpu.sql", "utf8"));
db.exec(readFileSync("drizzle/0002_moderation.sql", "utf8"));
db.exec(readFileSync("drizzle/0003_buyer_passports.sql", "utf8"));
db.exec(readFileSync("drizzle/0004_subscriptions.sql", "utf8"));
const env = {
  BB_ADMIN_ID: "a",
  DB: {
    prepare: (q) => ({
      bind: (...args) => {
        const s = db.prepare(q);
        return {
          first: () => s.get(...args),
          all: () => ({ results: s.all(...args) }),
          run: () => ({ meta: s.run(...args) }),
        };
      },
    }),
    batch: (ops) => ops.map((s) => s.run()),
  },
};
async function req(actor, type, id, params = {}, status = 200) {
  const r = await handleRequest(
    new Request(
      "https://localhost/api",
      type
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type, id, ...params }),
          }
        : {},
    ),
    env,
    actor ? { userId: actor } : null,
  );
  assert.equal(r.status, status, type);
  return r.json();
}
await req(null, null, null, {}, 401);
assert(!(await req("first-user")).me.admin);
assert((await req("a")).me.admin);
assert(!(await req("b")).me.admin);
let lot = (
  await req("b", "create", null, {
    cat: "gpu",
    name: "test",
    price: 1000,
    city: "Москва",
    grade: "A",
  })
).next;
await req("c", "test", lot, {}, 403);
await req("b","trash",lot,{expected:"draft"},403);
await req("a","trash",lot,{expected:"hidden"},409);
assert.equal((await req("a","trash",lot,{expected:"draft"})).trash[0].id,lot);
assert.equal((await req("b")).lots.length,0);
assert.equal((await req("b")).trash.length,0);
await req("b","recover",lot,{expected:"draft"},403);
await req("a","recover",lot,{expected:"draft"});
await req("b", "publish", lot, {}, 400);
const tested = await req("b", "test", lot);
assert.equal(tested.lots[0].grade, null);
await req("c", "edit", lot, { price: 600 }, 403);
const edited = (await req("b", "edit", lot, { price: 2000, name:"fake", descr:"описание", grade:"A", score:99, checkedAt:1, report:{} })).lots[0];
assert.equal(edited.price, 2000);
assert.equal(edited.name, "test");
assert.equal(edited.grade, null);
assert.equal(edited.report, null);
assert.equal(edited.checkedAt, tested.lots[0].checkedAt);
assert.deepEqual((await req("c")).subscriptions, []);
await req("c","subscribe","b",{},403); // Draft-only sellers are not public.
const published = await req("b", "publish", lot);
assert(published.lots[0].publishedAt >= published.lots[0].created);
await req("b","subscribe","b",{},403);
await req("c","subscribe","unknown",{},403);
await req("c","subscribe","demo",{},403);
const followed = (await req("c","subscribe","b")).subscriptions;
assert.equal(followed.length,1);
assert.equal(followed[0].id,"b");
assert.equal(followed[0].name,"Пользователь");
assert(followed[0].created >= published.lots[0].publishedAt);
assert.deepEqual((await req("c","subscribe","b")).subscriptions,followed);
assert.deepEqual((await req("d")).subscriptions,[]);
assert.deepEqual((await req("d","unsubscribe","b")).subscriptions,[]);
assert.deepEqual((await req("c","prefs",null,{prefs:{dark:true}})).subscriptions,followed);
await req("b","prefs",null,{prefs:{name:"Новое имя"}});
assert.equal((await req("c")).subscriptions[0].name,"Новое имя");
await req("a","trash",lot,{expected:"published"});
assert.equal((await req("a","recover",lot,{expected:"published"})).lots[0].state,"hidden");
await req("a","restore",lot);
await req("c", "hide", lot, {}, 403);
await req("a", "hide", lot);
assert(!(await req("c")).lots.length);
await req("a", "restore", lot);
assert.equal((await req("c")).lots[0].publishedAt,published.lots[0].publishedAt);
assert.deepEqual((await req("c","unsubscribe","b")).subscriptions,[]);
assert.deepEqual((await req("c","unsubscribe","b")).subscriptions,[]);
const q = (await req("c", "question", lot, {text:"В наличии?"})).questions[0];
assert.equal((await req("d")).questions.length, 0);
await req("d","answer",q.id,{text:"oops"},403);
await req("b","answer",q.id,{text:"Да"});
assert.equal((await req("c")).questions[0].answer,"Да");
const order = (await req("c", "buy", lot)).next;
await req("b","edit",lot,{price:1},400);
await req("a","trash",lot,{expected:"published"},409);
await req("c","review",order,{stars:5,text:"test"},400);
await req("b", "buy", lot, {}, 400);
await req("d", "receive", order, {}, 403);
await req("c", "receive", order);
assert.equal(
  (await req("c", "check", order, { mismatch: true })).orders[0].state,
  "dispute",
);
await req("b", "resolve", order, { note: "test" }, 403);
assert.equal(
  (await req("a", "resolve", order, { note: "test" })).orders[0].state,
  "closed",
);
assert.equal((await req("b")).orders[0].decision,"reviewed");
const ticket=(await req("c","support","",{text:"Помощь"})).next;
assert(!(await req("b")).tickets.length);
await req("b","reply",ticket,{text:"oops"},403);
await req("a","reply",ticket,{text:"Принято"});
assert.equal((await req("c")).tickets[0].reply,"Принято");
await req("c","badge","c",{badge:"Надёжный продавец"},403);
await req("a","badge","b",{badge:"Проверенный продавец"});
assert.equal((await req("b")).me.badge,"Проверенный продавец");
const lot2=(await req("b","create",null,{cat:"cpu",name:"CPU",price:50,city:"Казань"})).next;
await req("b","test",lot2);
await req("b","publish",lot2);
const order2=(await req("c","buy",lot2)).next;
await req("c","receive",order2);
await req("c","check",order2);
assert.equal((await req("c","subscribe","b")).subscriptions[0].id,"b");
await req("a","block","b");
assert.deepEqual((await req("c")).subscriptions,[]);
await req("c","subscribe","b",{},403);
await req("a","block","b");
env.BB_DEMO=true;
await req("local-preview","subscribe","demo");
await req("local-preview","subscribe","local-preview");
assert.deepEqual((await req("local-preview")).subscriptions.map(s=>s.id).sort(),["demo","local-preview"]);
delete env.BB_DEMO;
await req("d","question",lot2,{text:"Чужой заказ"},403);
const followUp=(await req("c","question",lot2,{text:"Вопрос после покупки"})).questions.find(q=>q.lot===lot2);
assert(followUp.mine);
assert(!(await req("d")).questions.some(q=>q.id===followUp.id));
await req("b","answer",followUp.id,{text:"Ответ по заказу"});
assert.equal((await req("c")).questions.find(q=>q.id===followUp.id).answer,"Ответ по заказу");
await req("d","review",order2,{stars:4,text:"review"},400);
await req("c","review",order2,{stars:4,text:"review"});
await req("c","review",order2,{stars:1,text:"duplicate"},400);
assert.equal((await req("b")).lots[0].profile.rating,4);
assert.equal((await req("c")).activity.length,0);
assert((await req("a")).activity.some(a=>a.action==="review"));
await req("a", "block", "b");
await req("b", null, null, {}, 403);
const registeredAt = (await req("c")).me.registeredAt;
assert(Number.isInteger(registeredAt));
const prefs = { fav: ["gpu0"], dark: true, build: { cpu: 1 } };
await req("c", "prefs", null, { prefs });
assert.deepEqual((await req("c")).prefs, prefs);
assert.equal((await req("c")).me.registeredAt, registeredAt);
const savedBuild = { id: "gaming-pc", name: "Игровой ПК", build: { gpu: 0, cpu: 1 } };
await req("c", "prefs", null, {
  prefs: {
    ...prefs,
    savedBuilds: [savedBuild, { ...savedBuild }, { id: "bad-build", name: "Некорректная", build: { cpu: -1 } }],
  },
});
assert.deepEqual((await req("c")).prefs.savedBuilds, [savedBuild]);
assert.equal((await req("a")).prefs.savedBuilds, undefined);
await req("c", "prefs", null, { prefs });
assert.deepEqual((await req("c")).prefs.savedBuilds, [savedBuild]);
await req("c", "prefs", null, { prefs: { ...prefs, savedBuilds: [] } });
assert.deepEqual((await req("c")).prefs, prefs);
assert.deepEqual(problems(examples), []);
for (const x of [{ cpu: 1 }, { ram: 2 }, { case: 1 }, { gpu: 10 }])
  assert(problems({ ...examples, ...x }).length);
const fps = JSON.parse(readFileSync("public/data/fps.json"));
for (const gpu of inventory.gpu) assert(fps.some((r) => r.fps[gpu[4]] > 0));
for (const k of slots)
  for (const i of inventory[k].keys())
    problems({ ...examples, [k]: i });
console.log(
  "OK",
  slots.reduce((n, k) => n + inventory[k].length, 0),
  "components",
  Object.keys(swatches).length,
  "colors",
);
import { passportId, metrics, checkedTime } from "../app/passport.js";
import { seeds, cats } from "../app/parts.js";
assert.equal(new Set(seeds.map(passportId)).size, seeds.length);
assert.equal(passportId(seeds[0]), "GPU-2026-019283");
assert.equal(metrics(seeds[0]).score, 98);
assert.equal(metrics(seeds[0]).hours, 2147);
assert.equal(metrics(seeds[0]).degradation, 1.8);
const unchecked = metrics({ ...seeds[0], seller: "member" });
assert.equal(unchecked.hours, null);
assert.equal(unchecked.degradation, null);
assert.equal(metrics(seeds[0]).stars, 5);
assert.equal(passportId({ state: "draft" }), "");
for (const cat of Object.keys(cats)) {
  const p = {
    id: "abcdef12-0000-4500",
    seller: "member",
    name: "test",
    state: "published",
    grade: "A",
    cat,
    checkedAt: 1777777777000,
  };
  assert.equal(checkedTime(p), p.checkedAt);
  assert(
    metrics(p)
      .rows.slice(2)
      .every(([, v]) => v === "Не проверено"),
  );
}
const saved = (await req("a")).lots.find((p) => p.id === lot);
assert(saved.checkedAt >= saved.created);
console.log("Passport checks passed");
import { matchesDiagnostics, compareListings } from "../app/catalog.js";
assert.equal(unchecked.score, null);
assert(matchesDiagnostics(seeds[0], { memory:"12", maxTemp:"67", passport:"example", since:"2026-12-12" }));
assert(!matchesDiagnostics(seeds[0], { memory:"16" }));
assert(!matchesDiagnostics(seeds[0], { since:"2026-12-13" }));
assert(!matchesDiagnostics(saved, { maxTemp:"100" }));
assert(!matchesDiagnostics(saved, { test:"PASS" }));
assert(matchesDiagnostics(saved, { test:"untested", passport:"none" }));
assert.equal([saved,seeds[0]].sort(compareListings("rating"))[0].id, "gpu0");
assert.equal(seeds.slice().sort(compareListings("popular",{ram0:2}))[0].id, "ram0");
console.log("Passed web permissions, transaction reviews, questions, audit log and catalog");
import { hardware } from "../app/certification/service.js";
import { digest } from "../app/certification/signing.js";
import { compareDevice, assess } from "../app/certification/engine.js";
const keys = await crypto.subtle.generateKey({name:"ECDSA", namedCurve:"P-256"},true,["sign","verify"]);
env.BB_SIGNING_JWK = JSON.stringify(await crypto.subtle.exportKey("jwk",keys.privateKey));
env.BB_VERIFY_JWK = JSON.stringify(await crypto.subtle.exportKey("jwk",keys.publicKey));
const sample = {
  version:"0.1.0", vendor:"10DE",device:"2786",subsystem:"DEADBEEF",model:"NVIDIA GeForce RTX 4070",
  vramMiB:12288,uuidHash:"a".repeat(64),bios:"A1.27",requested:60,elapsedMs:60000,samples:120,peakC:68,
  memoryMHz:1200,fanRpm:1300,coreMHz:2000,powerW:150,passes:3000,errors:0,stable:true,benchmark:800,
};
const baseline = {version:"fixture",model:sample.model,mibPerSec:800,maxC:72};
assert.equal(assess(sample).grade,null);
assert.equal(assess({...sample,errors:null},baseline).result,"INCOMPLETE");
assert.equal(assess(sample,baseline).grade,"A");
assert.equal(assess({...sample,peakC:75},baseline).grade,"B");
assert.equal(assess({...sample,benchmark:450},baseline).grade,"C");
assert.equal(assess({...sample,errors:4},baseline).grade,"F");
assert.equal(compareDevice(sample,{...sample,bios:null}),"PARTIAL MATCH");
assert.equal(compareDevice(sample,{...sample,uuidHash:null}),"UNVERIFIABLE");
assert.equal(compareDevice(sample,{...sample,vramMiB:16384}),"MISMATCH");
const apiURL="https://localhost/api/hardware";
async function probe(token, fields={}, status=201) {
  const data = {...sample,challenge:await digest(token),finished:Math.floor(Date.now()/1000),...fields};
  const res = await hardware(new Request(apiURL,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(data)}),env);
  const body = await res.json();
  assert.equal(res.status,status,JSON.stringify(body));
  return body;
}
async function session(actor,purpose,id) {
  const token=(await req(actor,"session",id,{purpose})).session.token;
  // Simulate time passing while a fixture GPU test runs.
  db.prepare("UPDATE test_sessions SET created=created-62000 WHERE tokenHash=?").run(await digest(token));
  return token;
}
const publicGet=id=>hardware(new Request(apiURL+"?id="+id),env);
for (const outcome of ["MATCH","MISMATCH"]) {
  const lot=(await req("d","create",null,{cat:"gpu",price:17000,city:"Москва",name:"user input"})).next;
  await req("d","test",lot,{},400);
  await req("c","session",lot,{purpose:"sale"},403);
  const expired=await session("d","sale",lot);
  db.prepare("UPDATE test_sessions SET expires=0 WHERE tokenHash=?").run(await digest(expired));
  await probe(expired,{},409);
  const token=await session("d","sale",lot);
  await probe(token,{challenge:await digest(expired)},400);
  await probe(token,{grade:"A"},400);
  await probe(token,{finished:10000},400);
  await probe(token,{errors:null},400);
  await req("banned-rule-editor","rules","10DE:2786",{seconds:60,enabled:true},403);
  await req("a","rules","10DE:2786",{seconds:15,enabled:true},400);
  await req("a","rules","10DE:2786",{seconds:120,enabled:false});
  await probe(token,{},409);
  await req("a","rules","10DE:2786",{seconds:60,enabled:true});
  const sale=await probe(token);
  await probe(token,{},409);
  assert.equal(sale.result,"INCOMPLETE");
  assert.equal((await publicGet(sale.id)).status,404);
  await req("d","publish",lot,{},400);
  await req("d","confirmModel",lot,{token:sale.id});
  const published=await req("d","publish",lot);
  const listing=published.lots.find(p=>p.id===lot);
  assert.equal(listing.name,sample.model);
  assert.equal(listing.report.certified,false);
  const response=await publicGet(sale.id);
  assert.equal(response.status,200);
  const packet=await response.json();
  assert(!JSON.stringify(packet).includes(sample.uuidHash));
  assert(await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},keys.publicKey,Buffer.from(packet.signature,"base64"),new TextEncoder().encode(packet.payload)));
  const order=(await req("c","buy",lot)).next;
  await req("c","receive",order);
  await req("c","check",order,{},400);
  const token2=await session("c","recheck",order);
  const check=await probe(token2,{uuidHash:outcome==="MATCH" ? sample.uuidHash : "b".repeat(64)});
  assert.equal(check.comparison,outcome);
  const refreshed=await req("c");
  const o=refreshed.orders.find(o=>o.id===order);
  assert.equal(o.state,outcome==="MATCH"?"received":"dispute");
  assert.equal(o.recheck.comparison,outcome);
  assert.equal(o.result,null);
  await req("c","check",order,{confirm:true,reportId:check.id},400);
  if(outcome==="MATCH") {
    env.BB_GPU_BASELINES = JSON.stringify({"10DE:2786":baseline});
    const complete = await probe(await session("c","recheck",order));
    delete env.BB_GPU_BASELINES;
    assert.equal(complete.result,"PASS");
    await req("c","check",order,{confirm:true,reportId:check.id},400);
    const finished = await req("c","check",order,{confirm:true,reportId:complete.id});
    assert.equal(finished.orders.find(o=>o.id===order).state,"done");
    assert.equal(finished.lots.find(p=>p.id===lot).state,"sold");
    const history=(await req("a")).checks.filter(c=>c.ref===order);
    assert.equal(history.find(c=>c.id===check.id).report.result,"INCOMPLETE");
    assert.equal(history.find(c=>c.id===complete.id).report.result,"PASS");
    assert(!finished.checks.some(c=>c.report));
  }
  if (outcome==="MISMATCH") {
    assert.equal((await req("a")).duplicates[0].n,2);
    const resolved = await req("a","resolve",order,{note:"confirmed",kind:"confirmed_swap"});
    const item = resolved.lots.find(p=>p.id===lot);
    assert.equal(item.state,"withheld");
    assert.equal(item.profile.swaps,1);
    assert.equal((await publicGet(sale.id)).status,404);
  }
  if (outcome==="MISMATCH") db.prepare("UPDATE gpu_reports SET payload='{}' WHERE id=?").run(sale.id);
  else db.prepare("UPDATE gpu_reports SET signature='bad' WHERE id=?").run(sale.id);
  assert.equal((await publicGet(sale.id)).status,outcome==="MATCH" ? 409 : 404);
}
console.log("Passed GPU protocol, signatures, access, expiry, replay, grades and post-sale identity");
for(const item of seeds.filter(p=>!["gpu","cpu","mb","ram","ssd","hdd","laptop"].includes(p.cat))){
  assert.equal(item.grade,null);
  assert.equal(metrics(item).score,null);
  assert.equal(metrics(item).stars,0);
}
import {notebookData,notebookGuide} from "../app/notebook-passport.js";
const notebooks=seeds.filter(p=>p.cat==="laptop");
assert.equal(notebooks.length,10);
for(const item of notebooks){
 const data=notebookData(item);
 assert(data.example&&!item.hardwareCheck&&!item.laptopReport);
 assert(data.rows.length>=14&&data.rows.every(([,value,key])=>value&&data.panels[key]));
 assert.equal(data.panels.manual.length,11);
 assert.equal(data.rating.grade,item.grade);
 // Five example stages take 230 minutes with four 2-minute gaps.
 assert.equal(data.header.seconds,230*60+4*120);
 assert(matchesDiagnostics(item,{memory:8,maxTemp:79,passport:"example"}));
 assert(!matchesDiagnostics(item,{memory:128}));
 assert.equal(data.rating.score===null,item.exampleNotebook.battery<80);
 assert.equal(notebookGuide(item).tone==="ok",item.exampleNotebook.battery>=80);
}
console.log("Notebook passport details, filters and advice passed");
