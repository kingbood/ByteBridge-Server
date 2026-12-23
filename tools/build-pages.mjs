import { template } from "../pilot/subscription-policy.mjs";
import { publicPlans } from "../pilot/subscriptions.mjs";
import { build } from "esbuild";
import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { basename, join } from "node:path";

import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const pilot=process.argv.includes("--pilot");
const defaults=template();
const previewPlans={features:["planPage"],plans:publicPlans(defaults),prices:defaults.prices,durations:defaults.services.durations};
const offline=process.argv.includes("--offline");
const hosted=!pilot&&!offline;
// Preview the hosted artifact without overwriting tracked pages or the guide.
const preview=hosted&&process.argv.includes("--preview");
const output=preview?join(root,"pilot/dist/pages"):root;
if(preview)await mkdir(output,{recursive:true});
const mime = { webp: "image/webp", mp4: "video/mp4", ttf: "font/ttf", txt: "text/plain" };
const embedded = {};
for (const name of ["hero.webp", "new-year-bb.webp", "holiday-offers.webp", "manrope.ttf", "data/parts-license.txt", ...(await readdir(join(root, "public"))).filter((file) => /^p[0-9]+\.webp$/.test(file)), ...await mediaList("parts"), ...await mediaList("guides"), ...await mediaList("journal"), ...(await mediaList("fonts")).filter(name=>name.endsWith(".ttf"))]) {
  const format = name.split(".").at(-1);
  embedded["/" + name] = `data:${mime[format]};base64,${(await readFile(join(root, "public", name))).toString("base64")}`;
}
async function mediaList(directory) {
  return (await readdir(join(root, "public", directory))).map((name) => directory + "/" + name);
}
const data = {};
for (const file of ["parts.json", "fps.json"]) {
  data["/data/" + file] = JSON.parse(await readFile(join(root, "public/data", file), "utf8"));
}
// Only ship paths on Pages. Resolve relative to the repository, including deep links.
const assets=hosted?Object.fromEntries(Object.keys(embedded).map(path=>[
  path,path.startsWith("/journal/")?"."+path:"./public"+path
])):embedded;
const migrations = await Promise.all((await readdir(join(root, "drizzle")))
  .filter(name => /^\d+_.*\.sql$/.test(name)).sort()
  .map(name => readFile(join(root, "drizzle", name), "utf8")));
const bootstrap = `
import React from "react";
import { createRoot } from "react-dom/client";
import sqlite from "sql.js/dist/sql-asm.js";
import { handleRequest } from "./app/api/service.js";
import Shop from "./app/shop.jsx";
import { canPost, publishing, desktopOnly } from "./app/publishing.js";
import { testerPages, bbReceiveStandalone } from "./app/tester-pages.js";
const standaloneHash=location.hash.startsWith("#bb-history/")?location.hash:"";if(standaloneHash)history.replaceState(null,"",location.pathname+location.search+"#profile");
const callback = location.hash.startsWith("#bb-result/") ? location.hash : "";
if(callback) history.replaceState(null,"",location.pathname+location.search+"#home");
const storageKey = "bytebridge.local-demo.sqlite";
async function start() {
  const SQL = await sqlite();
  let db, persisted = null;
  try {
    const saved = persisted = localStorage.getItem(storageKey);
    if (saved) db = new SQL.Database(Uint8Array.from(atob(saved), char => char.charCodeAt(0)));
  } catch {
    // A copy in private browsing can still use the in-memory database.
  }
  const migrations = ${JSON.stringify(migrations)};
  // Existing demos predate user_version and already contain migration zero.
  const version = db ? db.exec("PRAGMA user_version")[0].values[0][0] || 1 : 0;
  if (!db) db = new SQL.Database();
  for (let i = version; i < migrations.length; i++) {
    db.run("BEGIN;" + migrations[i] + "; PRAGMA user_version=" + (i + 1) + "; COMMIT;");
  }
  function select(query, params, first) {
    const statement = db.prepare(query, params);
    try {
      if (first) return statement.step() ? statement.getAsObject() : null;
      const rows = [];
      while (statement.step()) rows.push(statement.getAsObject());
      return { results: rows };
    } finally {
      statement.free();
    }
  }
  function refresh(){
    let value;
    try{value=localStorage.getItem(storageKey)}catch{return}
    if(value===persisted)return;
    if(!value)throw Error("База очищена в другой вкладке. Обновите страницу.");
    const newer=new SQL.Database(Uint8Array.from(atob(value),char=>char.charCodeAt(0)));
    db.close();db=newer;persisted=value;
  }
  function persist(){
    const bytes=db.export();
    let raw="";
    for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
    const value=btoa(raw);
    localStorage.setItem(storageKey,value);
    persisted=value;
  }
  const locked=fn=>navigator.locks?navigator.locks.request(storageKey,fn):Promise.resolve().then(fn);
  const env = {
    BB_ADMIN_ID: "local-preview",
    BB_DEMO: true,
    BB_PAGES: true,
    DB: {
      prepare: (query) => ({ bind: (...params) => ({
        first: () => select(query, params, true),
        all: () => select(query, params, false),
        run: () => {
          db.run(query, params);
          return { meta: { changes: db.getRowsModified() } };
        }
      }) }),
      batch: (operations) => {
        db.run("BEGIN");
        try {
          const results = operations.map(operation => operation.run());
          db.run("COMMIT");
          return results;
        } catch (error) {
          db.run("ROLLBACK");
          throw error;
        }
      },
    },
  };
  const assets = ${JSON.stringify(assets)};
  const catalog = ${JSON.stringify(hosted?{}:data)};
  window.byteBridgeAsset = (path) => assets[path] ?? path;
  // Remote dictionaries must never hold the local SQLite transaction lock.
  const apiFetch = (path, init) => locked(async () => {
    refresh();
    if (Object.hasOwn(catalog, path)) return Response.json(catalog[path]);
    if (path !== "/api") return new Response(null, { status: 404 });
    const request = new Request("https://bytebridge.local/api", init);
    if(request.method==="POST"&&!canPost()&&publishing((await request.clone().json().catch(()=>null))?.type))
      return Response.json({error:desktopOnly},{status:403});
    const response = await handleRequest(request, env, {userId:"local-preview", fullName:"Демо-профиль"});
    if (response.ok && request.method === "POST") {
      try { persist(); }
      catch {
        // Keep the previous persisted database, including any earlier checks.
        if (persisted) {persisted=null;refresh();}
        return Response.json({error:"Не удалось сохранить данные. Разрешите хранилище сайта или освободите место."},{status:507});
      }
    }
    return response;
  });
  window.byteBridgeFetch = (path,init) => ${hosted} && (path==="/data/parts.json"||path==="/data/fps.json")
    ? fetch("./public"+path,init) : apiFetch(path,init);
  const bridge=window.bbPages=testerPages({
    one:(sql,params)=>select(sql,params,true),run:(sql,params)=>db.run(sql,params),persist,refresh,locked
  });
  if(standaloneHash){bridge.showTests=true;await bbReceiveStandalone(bridge,standaloneHash)}
  if(callback){
    const note=document.createElement("div");
    note.className="bb-result-banner";
    note.setAttribute("role","status");
    try{
      const id=await bridge.openResult(callback);
      history.replaceState(null,"",location.pathname+location.search+(id.startsWith("orders/")?"#"+id:"#product/"+id));
      note.textContent=id.startsWith("orders/")?"Сверка с паспортом сохранена в заказе.":"Результаты проверки прикреплены к объявлению № "+id.slice(0,8)+".";
      setTimeout(()=>note.remove(),12000);
    }catch(error){
      // Never retain an unsaved ready transition, even if the quota was reached.
      if(persisted){persisted=null;refresh();}
      note.setAttribute("role","alert");
      note.textContent="Отчёт не прикреплён. "+(error.name==="Error"?error.message:"Проверьте доступ к хранилищу и повторите возврат из клиента.");
    }
    document.getElementById("bytebridge").before(note);
  }
  window.addEventListener("storage",event=>{
    if(event.key===storageKey)window.dispatchEvent(new Event("bb-refresh"));
  });
  window.addEventListener("hashchange",()=>{
    if(location.hash.startsWith("#bb-result/")||location.hash.startsWith("#bb-history/"))location.reload();
  });
  const product = location.hash.match(/^#product\\/([a-z0-9-]+)$/i)?.[1];
  createRoot(document.getElementById("bytebridge")).render(<Shop initialId={product} />);
}
start().catch(error => {
  console.error(error);
  document.getElementById("bytebridge").textContent = "Не удалось открыть сайт. Обновите страницу или откройте её в Chrome или Edge.";
});
`;

const result = await build({
  absWorkingDir: root,
  stdin: { contents: pilot?await readFile(join(root,"pilot/client.jsx"),"utf8"):bootstrap, resolveDir: root, loader: "jsx" },
  platform: "browser",
  charset:"utf8",
  external: ["fs", "path", "crypto"],
  bundle: true,
  minify: true,
  write: false,
  define: { __BB_PLAN_PREVIEW__:JSON.stringify(pilot?null:previewPlans), "process.env.NODE_ENV": JSON.stringify("production") },
  plugins: [{
    name: "standalone-file",
    setup(builder) {
      builder.onLoad({filter: /[\\/](shop|details|content|promotions|account)\.jsx$/}, async ({path}) => {
        let source = await readFile(path, "utf8");
        source = source.replace(/src="(\/[^"]+)"/g, 'src={window.byteBridgeAsset("$1")}');
        if (basename(path) === "account.jsx") source = source.replace(/<a href="\/signout-with-chatgpt[^"]*"[^>]*>[\s\S]*?<\/a>/, "");
        if (basename(path) === "promotions.jsx") source = source.replace('item.art < 0 ? "/new-year-bb.webp" : "/holiday-offers.webp"', 'window.byteBridgeAsset(item.art < 0 ? "/new-year-bb.webp" : "/holiday-offers.webp")');
        if (basename(path) === "shop.jsx") {
          source = source
            .replaceAll("fetch(", "window.byteBridgeFetch(")
            .replace('p.photo || (dark ? "/parts/p" : "/p") + n + ".webp"', 'p.photo || window.byteBridgeAsset((dark ? "/parts/p" : "/p") + n + ".webp")')
            .replace('location.pathname.match(/^\\/product', 'location.hash.match(/^#product')
            .replaceAll('"/product/"', '"#product/"')
            .replace('location.pathname !== "#product/"', 'location.hash !== "#product/"')
            .replace('s === "home" ? "/" : "/#" + s', '"#" + s')
            .replace(/\{!db\.me\.id && \(\s*<a[\s\S]*?signin-with-chatgpt[\s\S]*?<\/a>\s*\)\}/, "")
            .replace(/<a\s+href="\/signout-with-chatgpt[^"]*"[\s\S]*?<\/a>/, "");
        }
        if (basename(path) === "content.jsx") {
          source = source
            .replace('src={`/guides/${id}.mp4`}', 'src={window.byteBridgeAsset(`/guides/${id}.mp4`)}')
            .replace('src={`/guides/${id}.webp`}', 'src={window.byteBridgeAsset(`/guides/${id}.webp`)}')
            .replace('poster={`/guides/${id}.webp`}', 'poster={window.byteBridgeAsset(`/guides/${id}.webp`)}');
        }
        if (basename(path) === "details.jsx") {
          source = source.replace('href="/data/parts-license.txt"', 'href={window.byteBridgeAsset("/data/parts-license.txt")} download="parts-license.txt"');
        }
        return {contents: source, loader: "jsx"};
      });
    }
  }]
});
let css = (await readFile(join(root, "app/globals.css"), "utf8"))
  .replace("/manrope.ttf", embedded["/manrope.ttf"]) +
  await readFile(join(root, "app/marketplace.css"), "utf8") + await readFile(join(root, "app/account.css"), "utf8") + await readFile(join(root, "app/dark-theme.css"), "utf8") + await readFile(join(root, "app/passport-type.css"), "utf8") + await readFile(join(root, "app/tester.css"), "utf8") + await readFile(join(root, "app/admin.css"), "utf8");
css+=await readFile(join(root,"app/listing-services.css"),"utf8");
css+=await readFile(join(root,"app/promoted-feed.css"),"utf8");
css+=await readFile(join(root,"app/service-admin.css"),"utf8");
const {buildGuide}=await import("./build-guide.mjs");
if(!pilot&&!preview)await buildGuide(root,css,embedded);
if(pilot){
  const out=join(root,"pilot/dist");
  await mkdir(out,{recursive:true});
  await writeFile(join(out,"client.js"),result.outputFiles[0].contents);
  await writeFile(join(out,"client.css"),css+await readFile(join(root,"pilot/pilot.css"),"utf8"));
  await writeFile(join(out,"index.html"),await readFile(join(root,"pilot/index.html"),"utf8"));
  process.exit(0);
}
if(hosted){
  css=css.replaceAll(embedded["/manrope.ttf"],"./public/manrope.woff2")
    .replace(/url\("\/fonts\/([a-zA-Z-]+)\.ttf"\) format\("truetype"\)/g,'url("./public/fonts/$1.woff2") format("woff2")');
}
for (const name of ["/fonts/Anton-Regular.ttf", "/fonts/PixelifySans.ttf", "/fonts/Oswald.ttf"]) css = css.replaceAll(name, assets[name]);
const script = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
await writeFile(join(output, offline?"offline.html":"index.html"), `<!doctype html>
<html lang="ru" class="dark">
<head>
<meta charset="utf-8">
<script>try{document.documentElement.classList.toggle("dark",localStorage.getItem("bytebridge.guide.theme")!=="light")}catch{}</script>
${hosted?'<link rel="preload" href="./public/manrope.woff2" as="font" type="font/woff2" crossorigin>':""}
<link rel="stylesheet" href="./about/story.css?v=softedge1">
<script type="module" src="./about/story.js?v=frames1"></script>
<meta name="bytebridge-build" content="tester-pages-0.8.0">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ByteBridge · Локальная демоверсия</title>
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${(await readFile(join(root,"public/favicon.svg"))).toString("base64")}">
<style>${css}
.local-demo { margin: 0; padding: 8px 12px; text-align: center; color: var(--muted); font: 600 12px/1.5 system-ui; }
</style>
</head>
<body>
<p class="local-demo">Демоверсия · Ваши объявления, заказы и сборки видны только в этом профиле браузера на этом устройстве.</p>
${await readFile(join(root,"tools/pages-loader.html"),"utf8")}
<script>${script}</script>
</body>
</html>`);
if(hosted){
  const {gzipSync}=await import("node:zlib");
  const html=await readFile(join(output,"index.html"));
  const bytes=gzipSync(html).length;
  console.log("Pages HTML (gzip):",bytes,"bytes");
  if(html.includes(embedded["/hero.webp"])||html.includes(embedded["/manrope.ttf"]))
    throw Error("Pages must load product images and fonts separately");
}
