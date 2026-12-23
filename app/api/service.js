import {notebookSnapshot,launchDigest,compareNotebook} from "../notebook-order.js";
import {validBuild} from "../build-selection.js";
import {bindNotebook,checkIdentity} from "../notebook-identity.js";
import {normalizeLaptop,laptopAdvice} from "../laptop.js";
import {bbConfirmModel} from "../model-review.js";
import {bbSamePlan} from "../order-profile.js";
import {savePhotos,exposePhotos} from "../photos.js";
import {archiveLot} from "./archive.js";
import { assessCondition, gradeFor } from "../condition.js";
import { mobileAgent, publishing, desktopOnly } from "../publishing.js";
import { badges, outcomes } from "../moderation.js";
import { models } from "../certification/engine.js";
import { issue } from "../certification/service.js";
import { readSigned, configured } from "../certification/signing.js";
import { isNewListing, untestedListing, listingFields, photo, profiles } from "./market.js";
import { cats, seeds } from "../parts.js";
const fail = (msg, status = 400) => Response.json({ error: msg }, { status });
const str = (s, n = 180) => typeof s === "string" ? s.trim().slice(0, n) : "";
export async function handleRequest(req, env, user) {
  const id = user?.userId;
  if (!id) return fail("Требуется вход", 401);
  const stmt = (sql, ...args) => env.DB.prepare(sql).bind(...args);
  const all = async (...q) => (await stmt(...q).all()).results;
  const one = (...q) => stmt(...q).first();
  const run = (...q) => stmt(...q).run();
  const post = req.method === "POST";
  if (
    post &&
    (!req.headers.get("content-type")?.includes("application/json") ||
      req.headers.get("sec-fetch-site") === "cross-site" ||
      (req.headers.has("origin") && req.headers.get("origin") !== new URL(req.url).origin))
  )
    return fail("Запрос отклонён", 403);
  // The trusted gateway supplies identity. No administrator by registration order.
  let me = await one("SELECT * FROM members WHERE id=?", id);
  if (!me) {
    await run(
      "INSERT OR IGNORE INTO members(id,name,role,prefs) VALUES(?,?,?,?)",
      id,
      user?.fullName || "Пользователь",
      id === env.BB_ADMIN_ID ? "admin" : "member",
      JSON.stringify({ registeredAt: Date.now() }),
    );
    me = await one("SELECT * FROM members WHERE id=?", id);
  }
  if (me.blocked) return fail("Профиль заблокирован", 403);
  const admin = id === env.BB_ADMIN_ID,
    now = Date.now(),
    uuid = crypto.randomUUID();
  const supportsUsed = cat => cat==="laptop" ? !!(env.BB_PAGES||env.BB_PILOT) :
    env.BB_PILOT ? env.BB_PILOT.supports(cat) : !env.BB_PAGES||["gpu","cpu","ram","ssd","hdd","mb"].includes(cat);
  const originalNotebook=(owner,lot,listing,ref)=>{
    if(!env.BB_PILOT)return true;
    try{
      return env.BB_PILOT.validNotebook(owner,lot,listing)&&JSON.stringify(notebookSnapshot(listing,lot))===ref;
    }catch{return false}
  };
  const validOriginal = async key => {
    const lot=await one("SELECT seller,data FROM lots WHERE id=?",key);
    if(!lot)return false;
    const d=JSON.parse(lot.data);
    if(isNewListing(d))return untestedListing(d);
    if(env.BB_PILOT){
      return d.cat==="laptop"?env.BB_PILOT.validNotebook(lot.seller,key,d):env.BB_PILOT.validSale(key);
    }
    const { reportId, cat } = d;
    const row = await one("SELECT * FROM gpu_reports WHERE lot=? AND orderId IS NULL ORDER BY created DESC,rowid DESC LIMIT 1",key);
    if (!row && !reportId) return !(configured(env) && cat === "gpu");
    return row?.id === reportId && !!await readSigned(env,row);
  };
  let next = null, session = null;
  if (post) {
    if (Number(req.headers.get("content-length")) > 3050000) return fail("Запрос слишком большой", 413);
    const raw = await req.text();
    if (raw.length > 3050000) return fail("Запрос слишком большой", 413);
    let a;
    try { a = JSON.parse(raw); } catch { return fail("Нужен JSON"); }
    if (!a || typeof a.type !== "string") return fail("Проверь формат запроса");
    if (publishing(a.type) && mobileAgent(req.headers.get("user-agent"),req.headers.get("sec-ch-ua-mobile"))) return fail(desktopOnly,403);
    if (a.id != null && typeof a.id !== "string") return fail("Некорректный идентификатор");
    const key = str(a.id);
    const count = await one("SELECT COUNT(*) AS n FROM activity WHERE actor=? AND created>?", id, now-60000);
    if (count.n >= 90) return fail("Слишком много действий, подожди минуту", 429);
    switch (a.type) {
      case "trash":
      case "recover": {
        const error=await archiveLot(a,key,admin,run,fail);
        if(error)return error;
        break;
      }
      case "support":
      case "reply": {
        const body = str(a.text,800);
        if (!body) return fail("Напишите сообщение");
        if (a.type === "support") {
          await run("INSERT INTO support (id,actor,body,created) VALUES(?,?,?,?)",uuid,id,body,now);
          next = uuid;
        } else {
          if (!admin) return fail("Нет доступа",403);
          const r = await run("UPDATE support SET reply=?,repliedAt=? WHERE id=? AND reply IS NULL",body,now,key);
          if (!r.meta.changes) return fail("Обращение уже закрыто");
        }
        break;
      }
      case "badge":
        if (!admin) return fail("Нет доступа",403);
        if (!badges.includes(a.badge) || !await one("SELECT id FROM members WHERE id=?",key))
          return fail("Проверьте статус и профиль");
        await run("INSERT OR REPLACE INTO seller_status VALUES(?,?)",key,a.badge);
        break;
      case "rules":
        if (!admin) return fail("Нет доступа",403);
        if (!Object.hasOwn(models,key) || ![60,120].includes(a.seconds) || typeof a.enabled !== "boolean")
          return fail("Проверьте профиль");
        await run("INSERT INTO rule_versions VALUES(?,?,?,?,?,?)",uuid,key,id,now,a.seconds,+a.enabled);
        break;
      case "session": {
        session = await issue(env,id,a.purpose,key);
        if (!session) return fail("Проверка недоступна для этой записи",403);
        break;
      }
      case "subscribe":
      case "unsubscribe": {
        if (!key || key !== a.id) return fail("Проверьте профиль продавца");
        if (a.type === "unsubscribe") {
          await run("DELETE FROM subscriptions WHERE subscriber=? AND seller=?", id, key);
          break;
        }
        // The local preview lets a single demo account play both sides of a sale.
        const preview = env.BB_DEMO && id === "local-preview" && key === id;
        const demoSeller = key === "demo" && (env.BB_DEMO || env.BB_SHOW_DEMO);
        if (!preview && (key === id || (!demoSeller && !await one(
          `SELECT m.id FROM members m JOIN lots l ON l.seller=m.id
           WHERE m.id=? AND m.blocked=0 AND (l.state='published'
             OR EXISTS (SELECT 1 FROM orders WHERE lot=l.id AND buyer=?)) LIMIT 1`, key, id))))
          return fail("Подписка на этот профиль недоступна", 403);
        await run("INSERT OR IGNORE INTO subscriptions(subscriber,seller,created) VALUES(?,?,?)",
          id, key, now);
        break;
      }
      case "linkTester": {
        if(!env.BB_PILOT||!/^([a-f0-9]{32})$/.test(a.installation)||typeof a.link!=="boolean")return fail("Проверьте ссылку из приложения.");
        const settings=JSON.parse(me.prefs);
        const ids=new Set(settings.linkedTesters||[]);
        if(a.link)ids.add(a.installation);else ids.delete(a.installation);
        if(ids.size>10)return fail("Уже привязано 10 установок. Отвяжите ненужную.");
        settings.linkedTesters=[...ids];
        await run("UPDATE members SET prefs=? WHERE id=?",JSON.stringify(settings),id);
        me.prefs=JSON.stringify(settings);
        break;
      }
      case "prefs": {
        const p = a.prefs || {};
        const build = validBuild(p.build);
        const savedBuilds = [];
        const seen = new Set();
        const candidates = Array.isArray(p.savedBuilds)
          ? p.savedBuilds
          : JSON.parse(me.prefs).savedBuilds || [];
        for (const candidate of candidates.slice(0, 30)) {
          if (typeof candidate?.id !== "string" || !/^[a-z0-9-]{1,60}$/i.test(candidate.id) || seen.has(candidate.id)) continue;
          const name = typeof candidate.name === "string" ? str(candidate.name, 60) : "";
          const saved = validBuild(candidate.build);
          if (!name || !Object.keys(saved).length) continue;
          seen.add(candidate.id);
          savedBuilds.push({ id: candidate.id, name, build: saved });
        }
        const fav = Array.isArray(p.fav)
          ? p.fav
              .filter((s) => typeof s === "string" && s.length < 50)
              .slice(0, 1000)
          : [];
        await run(
          "UPDATE members SET prefs=?,name=? WHERE id=?",
          JSON.stringify({ fav, build, ...(JSON.parse(me.prefs).linkedTesters?{linkedTesters:JSON.parse(me.prefs).linkedTesters}:{}), dark: !!p.dark, ...(savedBuilds.length ? { savedBuilds } : {}), ...(JSON.parse(me.prefs).registeredAt ? { registeredAt: JSON.parse(me.prefs).registeredAt } : {}) }),
          str(p.name, 60) || me.name,
          id,
        );
        if(env.BB_RECORD){
          const previous=new Set(JSON.parse(me.prefs).fav||[])
          for(const lot of new Set(fav))if(!previous.has(lot))env.BB_RECORD(id,lot,"favorite")
        }
        me = await one("SELECT * FROM members WHERE id=?", id);
        break;
      }
      case "beginLaptop":
      case "pinLaptop":
      case "attachLaptop": {
        const lot=await one("SELECT seller,state,data FROM lots WHERE id=?",key);
        const live=lot?.state==="published";
        if(!(env.BB_PAGES||env.BB_PILOT)||!lot||lot.seller!==id||(!live&&!["draft","ready"].includes(lot.state)))return fail("Нужен собственный черновик ноутбука.");
        const listing=JSON.parse(lot.data);
        if(listing.cat!=="laptop"||isNewListing(listing))return fail("Выберите ноутбук с обязательной проверкой.");
        const quick=a.type==="pinLaptop";
        const previous=listing.laptopReport;
        if(live&&(quick||previous?.schema!=="bb-laptop-basic-1"||!listing.notebookPin?.fingerprint))return fail("Обновить можно только базовый паспорт своего ноутбука.");
        if(env.BB_PILOT&&previous&&!env.BB_PILOT.validNotebook(id,key,listing))
          return fail("Нарушена подпись исходного паспорта.");
        if(a.type==="beginLaptop"){
          if(!env.BB_PILOT)return fail("Недоступно");
          session={secret:env.BB_PILOT.beginNotebook(id,key,now)};
          break;
        }
        const launch=env.BB_PILOT?.notebookSession(id,key,now);
        if(env.BB_PILOT&&!launch)return fail("Срок запуска истёк. Откройте тестер из этого объявления.");
        try{await bindNotebook(listing,a.report,key,now,quick,normalizeLaptop,lot.state==="draft",launch)}
        catch(e){return fail(e.message||"Не удалось подтвердить экземпляр.")}
        if(env.BB_PILOT){
          if(!quick&&listing.laptopReport?.complete&&
            !listing.laptopReport.stages.some(s=>s.kind==="gpu"&&s.values?.gpuProof===1))
            return fail("Для нового полного паспорта обновите тестер и пройдите проверку GPU.");
          env.BB_PILOT.endNotebook(id,key);
          listing.notebookSeal=env.BB_PILOT.signNotebook(id,key,listing);
        }
        if(quick){
          const pin=await run("UPDATE lots SET data=? WHERE id=? AND seller=? AND state=? AND data=?",JSON.stringify(listing),key,id,lot.state,lot.data);
          if(!pin.meta.changes)return fail("Черновик изменился.");
          next=key;break;
        }
        const r=listing.laptopReport;
        if(previous?.complete&&!r.complete)return fail("Базовый паспорт не заменяет полный.");
        if(live&&!r.complete)return fail("Объявление уже опубликовано. Для обновления пройдите полную проверку.");
        if(previous&&r.finished<=previous.finished)return fail("Этот отчёт уже прикреплён или устарел. Текущий паспорт сохранён.");
        if(await one("SELECT id FROM lots WHERE id<>? AND json_extract(data,'$.laptopReport.finished')=?",key,r.finished))return fail("Этот отчёт уже прикреплён.");
        const saved=await run("UPDATE lots SET data=?,state=? WHERE id=? AND seller=? AND state=? AND data=?",JSON.stringify(listing),live?"published":"ready",key,id,lot.state,lot.data);
        if(!saved.meta.changes)return fail("Черновик изменился.");
        next=key;break;
      }
      case "create": {
        // A server-side placeholder belongs to its seller. It cannot be
        // published until a signed job and the ordinary editor both finish.
        if(a.fromTester===true){
          if(!env.BB_PILOT||!Object.hasOwn(cats,a.cat)||!env.BB_PILOT.supports(a.cat))return fail("Для этой категории откройте обычное объявление.");
          const stub={cat:a.cat,name:"Проверка · "+cats[a.cat],city:"",price:0,descr:"",condition:"Б/у",testerDraft:true};
          await run("INSERT INTO lots VALUES(?,?,?,?,?,?)",uuid,id,JSON.stringify(stub),"draft",now,null);
          next=uuid;break;
        }
        if(a.cat==="laptop"&&!isNewListing(a)&&!env.BB_PAGES&&!env.BB_PILOT)return fail("Проверка ноутбуков доступна в локальной версии сайта.");
        if(!savePhotos(a,photo,null,null,env.BB_PILOT?30:10)) return fail("Неверные фотографии");
        const fields = listingFields(a);
        if (typeof a.cat !== "string" || !Object.hasOwn(cats, a.cat) || !str(a.name) || !fields)
          return fail("Проверь данные объявления и номер для связи");
        if (!isNewListing(fields)&&!supportsUsed(a.cat))
          return fail("Пока доступны видеокарты, процессоры, ОЗУ, SSD, HDD и материнские платы.");
        const data = { cat: a.cat, name: str(a.name), ...fields };
        let listingId=uuid;
        if(!isNewListing(data)&&env.BB_PAGES&&a.testId){
          try{listingId=globalThis.bbPages.archive.prepare(data,a.testId,true)??uuid}
          catch(e){return fail(e.message)}
        }
        await run("INSERT INTO lots VALUES(?,?,?,?,?,?)", listingId, id, JSON.stringify(data), (isNewListing(data)||data.hardwareCheck||data.laptopReport)?"ready":"draft", now, a.photos ? a.photo : photo(a.photo));
        if(!isNewListing(data)&&env.BB_PILOT&&a.cat==="laptop"&&a.beginLaptop===true)
          session={secret:env.BB_PILOT.beginNotebook(id,listingId,now)};
        next = listingId;
        break;
      }
      case "confirmModel": {
        const error=await bbConfirmModel(a,key,id,one,run,fail);
        if(error)return error;
        next=key;
        break;
      }
      case "edit": {
        const lot = await one("SELECT * FROM lots WHERE id=? AND seller=?", key, id);
        if (!lot) return fail("Нет доступа", 403);
        const old = JSON.parse(lot.data), fields = listingFields(a, old);
        if(old.cat==="laptop"&&lot.state==="draft"&&!old.notebookPin&&str(a.name))old.name=str(a.name);
        if(!savePhotos(a,photo,lot.photo,env.BB_PILOT ? data=>env.BB_PILOT.photoUrl(key,data):null,env.BB_PILOT?30:10)) return fail("Неверные фотографии");
        if (env.BB_PILOT && a.photo && a.photo === env.BB_PILOT.photoUrl(key,lot.photo)) delete a.photo;
        if (!fields || (!a.photos && a.photo && !photo(a.photo))) return fail("Проверь данные объявления");
        const changed=isNewListing(old)!==isNewListing(fields);
        if(changed&&lot.state==="hidden")return fail("Сначала обратитесь к модератору по поводу снятого объявления.");
        if(changed&&!isNewListing(fields)&&!supportsUsed(old.cat))return fail("Для этой категории проверка б/у пока недоступна.");
        // Copy only user-entered fields across the boundary. Do not delete
        // historic tests or orders, and never keep an old model seal on a new item.
        const data=changed?{cat:old.cat,name:str(a.name)||old.name,...fields,conditionEpoch:uuid}:{...old,...fields};
        const state=changed?(isNewListing(fields)?"ready":"draft"):lot.state;
        const edits=[stmt(`UPDATE lots SET data=?,photo=?,state=? WHERE id=? AND seller=? AND data=? AND state=?
          AND state IN ('draft','ready','published','hidden')`,
          JSON.stringify(data),a.photo===undefined?lot.photo:a.photos?a.photo:photo(a.photo),state,key,id,lot.data,lot.state)];
        if(changed&&!env.BB_PAGES)edits.push(stmt("UPDATE test_sessions SET expires=0 WHERE changes()=1 AND actor=? AND lot=? AND orderId IS NULL AND used IS NULL",id,key));
        const [r]=await env.DB.batch(edits);
        if (!r.meta.changes) return fail("Нельзя менять товар после бронирования");
        if(changed){
          if(env.BB_PILOT)env.BB_PILOT.detachListing(id,key,old);
          if(env.BB_PAGES)globalThis.bbPages?.archive?.detach?.(key,old);
        }
        next = key;
        break;
      }
      case "question":
      case "answer": {
        const body = str(a.text, 800);
        if (!body) return fail("Введите текст");
        const r = a.type === "question" ? await run(
          `INSERT INTO questions (id,lot,buyer,body,created)
           SELECT ?,id,?,?,? FROM lots WHERE id=? AND (seller!=? OR ?=1)
           AND (state='published' OR EXISTS(SELECT 1 FROM orders WHERE lot=lots.id AND buyer=?))
           AND seller IN (SELECT id FROM members WHERE blocked=0)`, uuid, id, body, now, key, id, env.BB_DEMO && id==="local-preview" ? 1 : 0, id)
          : await run(`UPDATE questions SET answer=? WHERE id=? AND answer IS NULL
            AND lot IN (SELECT id FROM lots WHERE seller=?)`, body, key, id);
        if (!r.meta.changes) return fail("Переписка недоступна", 403);
        if(env.BB_RECORD&&a.type==="question"&&!await one("SELECT 1 FROM questions WHERE lot=? AND buyer=? AND id<>? LIMIT 1",key,id,uuid))
          env.BB_RECORD(id,key,"dialog")
        break;
      }
      case "review": {
        const body = str(a.text, 800);
        if (!body || !Number.isInteger(a.stars) || a.stars < 1 || a.stars > 5)
          return fail("Добавь отзыв и оценку");
        const r = await run(`INSERT OR IGNORE INTO reviews
          SELECT orders.id,?,?,? FROM orders JOIN lots ON lots.id=orders.lot
          WHERE orders.id=? AND orders.buyer=? AND orders.state='done'`,
          a.stars, body, now, key, id);
        if (!r.meta.changes) return fail("Отзыв доступен один раз после завершения сделки");
        break;
      }
      case "test":
      case "publish":
      case "withdraw":
      case "hide":
      case "restore": {
        const lot = await one("SELECT seller,state,data FROM lots WHERE id=?", key);
        if (!lot || (lot.seller !== id && !admin))
          return fail("Нет доступа", 403);
        if (a.type==="test" && env.BB_PILOT) return fail("Нужен паспорт серверной проверки.");
        if (a.type==="test" && env.BB_PAGES)
          return fail("Откройте проверку в ByteBridge Hardware Tester.");
        if (a.type === "test" && configured(env) && JSON.parse(lot.data).cat === "gpu")
          return fail("Для видеокарты на стенде требуется отчёт Windows");
        const [from, to] = {
          test: ["draft", "ready"],
          publish: ["ready", "published"],
          withdraw: ["published", "ready"],
          hide: ["published", "hidden"],
          restore: ["hidden", "published"],
        }[a.type];
        if (
          lot.state !== from ||
          (["test", "publish", "withdraw"].includes(a.type) && lot.seller !== id) ||
          (["hide", "restore"].includes(a.type) && !admin)
        )
          return fail("Недоступное действие");
        if(to==="published"&&JSON.parse(lot.data).testerDraft){
          const d=JSON.parse(lot.data);
          if(!env.BB_PILOT||!d.hardwareCheck?.signed||d.hardwareCheck.state!=="completed"||!listingFields(d))
            return fail("Нужны завершённая проверка, цена и город.");
          if(!(await one("SELECT photo FROM lots WHERE id=?",key))?.photo)return fail("Добавьте хотя бы одну фотографию.");
        }
        if(a.type==="publish"&&env.BB_PAGES&&Date.now()>=Number(JSON.parse(lot.data).hardwareCheck?.finished)+604800000)return fail("Срок паспорта истёк. Пройдите проверку заново.");if(to==="published"&&JSON.parse(lot.data).modelReview)return fail("Сначала подтвердите модель, которую определил тестер.");
        if(to==="published"&&isNewListing(JSON.parse(lot.data))){
          if(!untestedListing(JSON.parse(lot.data)))return fail("Новое объявление должно быть без привязанного паспорта.");
        }else if(to==="published"&&JSON.parse(lot.data).cat==="laptop"){
          const listing=JSON.parse(lot.data);
          if(!listing.notebookPin)return fail("Для публикации запустите проверку из черновика в тестере 1.5.3 или новее.");
          try{checkIdentity(listing.name,normalizeLaptop(listing.laptopReport,key,now).info,listing.notebookPin)}
          catch{return fail("Повторите базовую или полную проверку ноутбука. Срок паспорта — 7 дней.")}
        }else if (to==="published" && env.BB_PAGES && JSON.parse(lot.data).hardwareCheck?.state!=="completed")
          return fail("Нужен завершённый отчёт тестера.");
        if (to === "published" && !await validOriginal(key)) return fail("Подпись не подтверждена");
        const update = stmt(
          "UPDATE lots SET state=? WHERE id=? AND state=? AND data=?",
          to,
          key,
          from,
          lot.data,
        );
        const writes = await env.DB.batch(a.type === "test"
          ? [update, stmt("INSERT INTO checks SELECT ?,?,?,?,? WHERE changes()=1",uuid,id,key,now,"DEMO")]
          : [update]);
        if (!writes[0].meta.changes) return fail("Статус изменился");
        next = key;
        break;
      }
      case "buy": {
        const demo = seeds.some((s) => s.id === key);
        if(demo&&env.BB_PILOT)return fail("Это пример каталога. Для пилота выберите объявление другого участника.");
        if (demo)
          await run(
            "INSERT INTO orders(id,buyer,lot,state,created) VALUES(?,?,?,'ordered',?)",
            uuid,
            id,
            key,
            now,
          );
        else {
          if (!await validOriginal(key)) return fail("Отчёт недоступен или подпись неверна");
          const simulate=env.BB_PAGES&&a.previewOrder===true;
          const original=await one("SELECT seller,data FROM lots WHERE id=?",key);
          const listing=original&&JSON.parse(original.data);
          let passport=listing?.hardwareCheck;
          if(listing?.cat==="laptop"&&!isNewListing(listing)){
            try{passport=notebookSnapshot(listing,key)}
            catch{return fail("Нужен паспорт ноутбука с подтверждённым отпечатком.")}
          }
          if(simulate&&((!passport&&!untestedListing(listing))||original.seller!==id))return fail("Нужен свой опубликованный товар с отчётом");
          const r = await env.DB.batch([
            stmt(
              "INSERT INTO orders(id,buyer,lot,state,created) SELECT ?,?,id,'ordered',? FROM lots WHERE id=? AND state='published' AND seller"+(simulate?"=":"!=")+"? AND seller IN (SELECT id FROM members WHERE blocked=0) AND data=?",
              uuid,
              id,
              now,
              key,
              id,
              original.data,
            ),
            stmt(
              "UPDATE lots SET state='reserved' WHERE id=? AND EXISTS(SELECT 1 FROM orders WHERE id=?)",
              key,
              uuid,
            ),
            ...(passport?[stmt("INSERT INTO order_passports(orderId,saleRef) SELECT id,? FROM orders WHERE id=?",env.BB_PILOT&&listing.cat!=="laptop"?passport.id:JSON.stringify(passport),uuid)]:[]),
          ]);
          if (!r[0].meta.changes) return fail("Товар недоступен");
        }
        next = uuid;
        break;
      }
      case "beginNotebookOrder":
      case "finishNotebookOrder": {
        if(!env.BB_PAGES&&!env.BB_PILOT)return fail("Недоступно");
        const row=await one("SELECT o.id,o.buyer,o.lot,p.saleRef,p.buyerReport FROM orders o JOIN order_passports p ON p.orderId=o.id WHERE o.id=? AND o.buyer=? AND o.state='received'",key,id);
        const sale=row&&row.saleRef?.startsWith("{")&&JSON.parse(row.saleRef);
        if(sale?.kind!=="laptop"||sale.lot!==row.lot)return fail("Нет паспорта в заказе.");
        if(env.BB_PILOT){
          const item=await one("SELECT seller,data FROM lots WHERE id=? AND state='reserved'",row.lot);
          if(!item||!originalNotebook(item.seller,row.lot,JSON.parse(item.data),row.saleRef))
            return fail("Привязка заказа к паспорту не подтверждена.");
        }
        let result;
        if(a.type==="beginNotebookOrder"){
          const secret=(crypto.randomUUID()+crypto.randomUUID()).replaceAll("-","");
          result={digest:await launchDigest(secret),started:now};
          session={secret};
        }else{
          try{
            const pending=JSON.parse(row.buyerReport);
            if(env.BB_PILOT&&!env.BB_PILOT.validNotebookOrder(row,row.saleRef,pending))
              return fail("Повторите сверку из заказа.");
            result=await compareNotebook(sale,pending,a,now);
          }
          catch(e){return fail(e.message)}
        }
        if(env.BB_PILOT)result=env.BB_PILOT.sealNotebookOrder(row,row.saleRef,result);
        const write=await run("UPDATE order_passports SET buyerReport=? WHERE orderId=? AND buyerReport IS ? AND EXISTS(SELECT 1 FROM orders WHERE id=? AND state='received')",JSON.stringify(result),key,row.buyerReport,key);
        if(!write.meta.changes)return fail("Заказ изменился. Обновите страницу.");
        break;
      }
      case "receive":
      case "check":
      case "dispute":
      case "resolve": {
        const order = await one("SELECT * FROM orders WHERE id=?", key);
        if (!order || (a.type === "resolve" ? !admin : order.buyer !== id))
          return fail("Нет доступа", 403);
        let confirmed = null, notebookConfirmation=null;
        let protectedCheck=false;
        if (a.type === "check") {
          const pin=await one("SELECT * FROM order_passports WHERE orderId=?",key);
          const saleRef=pin?.saleRef?.startsWith("{")&&JSON.parse(pin.saleRef);
          const reserved=await one("SELECT seller,data FROM lots WHERE id=? AND state='reserved'",order.lot);
          const item=JSON.parse(reserved?.data||"{}");
          const withoutTest=untestedListing(item);
          if(withoutTest){
            if(pin||a.confirmNew!==true||a.mismatch||a.reportId!=null)return fail("Подтвердите получение нового товара без проверки.");
            // Explicit acceptance is not a successful hardware check.
            protectedCheck=true;
          }else if(saleRef?.kind==="laptop"){
            const latest=JSON.parse(pin.buyerReport);
            if(saleRef.lot!==order.lot||latest?.comparison!=="MATCH"||a.confirm!==true||latest.id!==a.reportId||
              !originalNotebook(reserved?.seller,order.lot,item,pin.saleRef)||
              (env.BB_PILOT&&!env.BB_PILOT.validNotebookOrder(order,pin.saleRef,latest)))
              return fail("Сначала подтвердите совпадение ноутбука с паспортом.");
            notebookConfirmation=pin.buyerReport;
            protectedCheck=true;
          }else if(!pin&&env.BB_PAGES&&(seeds.find(s=>s.id===order.lot)?.cat==="laptop"||
            JSON.parse((await one("SELECT data FROM lots WHERE id=?",order.lot))?.data||"{}").cat==="laptop")){
            return fail("В заказе нет отпечатка ноутбука.");
          }else if(pin||env.BB_PILOT){
            const latest=pin?.buyerReport&&JSON.parse(pin.buyerReport);
            if(!latest||(!env.BB_PILOT&&!bbSamePlan(JSON.parse(pin.saleRef),latest.summary))||latest.comparison!=="MATCH"||latest.summary.state!=="completed"||latest.summary.errors!==0||
                a.confirm!==true||latest.id!==a.reportId||(env.BB_PILOT&&!env.BB_PILOT.validConfirmation(order,pin,latest)))
              return fail("Для завершения нужна последняя успешная сверка с исходным паспортом.");
            protectedCheck=true;
          }
          if (!seeds.some(s => s.id === order.lot) && !await validOriginal(order.lot))
            return fail("Нет подтверждения подписи");
          const sale = !withoutTest&&await one("SELECT * FROM gpu_reports WHERE lot=? AND orderId IS NULL ORDER BY created DESC,rowid DESC LIMIT 1",order.lot);
          if (sale) {
            const last = await one("SELECT * FROM gpu_reports WHERE orderId=? ORDER BY created DESC,rowid DESC LIMIT 1",key);
            const checked = await readSigned(env,last);
            if (!await readSigned(env,sale) || !checked || checked.comparison !== "MATCH" ||
                checked.result !== "PASS" || a.confirm !== true || checked.id !== a.reportId)
              return fail("Нужны совпадение устройства, полная повторная проверка и подтверждение последнего отчёта");
            confirmed = checked.id;
          }
        }
        const mismatch = !protectedCheck && !confirmed && a.type === "check" && a.mismatch;
        const [from, to] = {
          receive: ["ordered", "received"],
          check: ["received", mismatch ? "dispute" : "done"],
          dispute: ["received", "dispute"],
          resolve: ["dispute", "closed"],
        }[a.type];
        if (from !== order.state) return fail("Статус изменился");
        const note = mismatch ? "Демо • MISMATCH" : ["resolve","dispute"].includes(a.type) ? str(a.note, 600) : null;
        if (["resolve", "dispute"].includes(a.type) && !note)
          return fail("Добавь комментарий");
        const ops = [
          stmt(
            `UPDATE orders SET state=?,note=?,result=? WHERE id=? AND state=?
              AND (? IS NULL OR ?=(SELECT id FROM gpu_reports WHERE orderId=orders.id ORDER BY created DESC,rowid DESC LIMIT 1))
              AND (? IS NULL OR ?=(SELECT buyerReport FROM order_passports WHERE orderId=orders.id))`,
            to,
            a.type === "resolve" ? order.note : note,
            a.type === "resolve" ? note : null,
            key,
            from,
            confirmed,
            confirmed,
            notebookConfirmation,
            notebookConfirmation,
          ),
        ];
        if (a.type === "resolve") {
          const kind = a.kind ?? "reviewed";
          if (typeof kind !== "string" || !Object.hasOwn(outcomes,kind)) return fail("Неизвестный тип решения");
          ops.push(stmt("INSERT INTO decisions SELECT ?,? WHERE changes()=1",key,kind));
        }
        if (a.type === "check" && !confirmed && !protectedCheck)
          ops.push(stmt("INSERT INTO checks SELECT ?,?,?,?,? WHERE changes()=1",uuid,id,key,now,mismatch ? "DEMO MISMATCH" : "DEMO MATCH"));
        if (["done", "closed"].includes(to)) {
          const quarantined = to === "closed" && ["return","confirmed_swap"].includes(a.kind);
          ops.push(stmt("UPDATE lots SET state=? WHERE id=? AND changes()=1 AND EXISTS(SELECT 1 FROM orders WHERE id=? AND state=?)",
            quarantined ? "withheld" : "sold",order.lot,key,to));
        }
        const changes = await env.DB.batch(ops);
        if (!changes[0].meta.changes) return fail("Статус изменился");
        next = key;
        break;
      }
      case "block":
        if (!admin || key === id || key === env.BB_ADMIN_ID) return fail("Нет доступа", 403);
        await run(
          "UPDATE members SET blocked=1-blocked WHERE id=?",
          key,
        );
        break;
      default:
        return fail("Неизвестное действие");
    }
    await run("INSERT INTO activity VALUES(?,?,?,?,?)", crypto.randomUUID(), id, a.type, next || key, now);
  }
  const sellers = await profiles(all);
  const tickets = await all("SELECT * FROM support WHERE actor=? OR ? ORDER BY created DESC",id,+admin);
  const labels = new Map((await all("SELECT * FROM seller_status")).map(r => [r.seller,r.badge]));
  const versions = admin ? await all("SELECT * FROM rule_versions ORDER BY created DESC,rowid DESC LIMIT 100") : [];
  const rules = admin ? await Promise.all(Object.entries(models).map(async ([key,m]) => {
    const current = await one("SELECT * FROM rule_versions WHERE model=? ORDER BY created DESC,rowid DESC LIMIT 1",key);
    return {key, name:m.model, seconds:current?.seconds || 60, enabled:current ? !!current.enabled : true};
  })) : [];
  const duplicates = admin ? await all(`SELECT json_extract(payload,'$.deviceId') AS deviceId, COUNT(*) AS n
    FROM gpu_reports WHERE orderId IS NULL AND json_valid(payload) AND json_extract(payload,'$.identityLevel')='DEVICE'
    GROUP BY json_extract(payload,'$.deviceId') HAVING COUNT(*)>1`) : [];
  const popularity = Object.fromEntries((await all("SELECT lot,COUNT(*) AS n FROM orders GROUP BY lot")).map(x => [x.lot, x.n]));
  const subscriptions = await all(`SELECT s.seller AS id, s.created,
      CASE WHEN s.seller='demo' THEN 'Продавец ByteBridge' ELSE m.name END AS name
    FROM subscriptions s LEFT JOIN members m ON m.id=s.seller
    WHERE s.subscriber=? AND (m.blocked=0 OR (s.seller='demo' AND ?=1))
    ORDER BY s.created DESC, s.seller`, id, +(!!env.BB_DEMO || !!env.BB_SHOW_DEMO));
  const badge=env.BB_PILOT&&env.BB_FOUNDER_BADGES?",(SELECT number FROM bb_founders WHERE actor=questions.buyer AND revokedAt IS NULL) AS buyerFounder":"";
  const questions = await all(`SELECT id,lot,body,answer,created,(buyer=?) AS mine${badge} FROM questions
    WHERE buyer=? OR lot IN (SELECT id FROM lots WHERE seller=?) ORDER BY created DESC`, id, id, id);
  const activity = admin ? await all("SELECT * FROM activity ORDER BY created DESC LIMIT 100") : [];
  const orders = await all(
    "SELECT orders.*,(SELECT saleRef FROM order_passports WHERE orderId=orders.id) AS saleRef,(SELECT buyerReport FROM order_passports WHERE orderId=orders.id) AS comparisonData,(SELECT kind FROM decisions WHERE orderId=orders.id) AS decision,(SELECT stars FROM reviews WHERE orderId=orders.id) AS reviewed FROM orders WHERE buyer=? OR ? OR lot IN (SELECT id FROM lots WHERE seller=?) ORDER BY created DESC",
    id,
    +admin,
    id,
  );
  const lots = await all(
    "SELECT id,seller,data,state,created,"+(env.BB_PILOT?"bb_photo_url(id,photo) AS photo":"photo")+",(SELECT name FROM members WHERE id=lots.seller) AS sellerName,(SELECT MIN(checks.created) FROM checks WHERE checks.ref=lots.id AND checks.result='DEMO') AS checkedAt,publishedAt FROM lots LEFT JOIN (SELECT ref, MAX(created) AS publishedAt FROM activity WHERE action='publish' GROUP BY ref) ON ref=lots.id WHERE (state='published' AND seller IN (SELECT id FROM members WHERE blocked=0)) OR seller=? OR ? OR id IN (SELECT lot FROM orders WHERE buyer=?) ORDER BY created DESC",
    id,
    +admin,
    id,
  );
  lots.forEach(exposePhotos);
  const reports = await all(`SELECT r.* FROM gpu_reports r JOIN lots l ON l.id=r.lot
    WHERE ? OR l.seller=? OR EXISTS(SELECT 1 FROM orders WHERE lot=l.id AND buyer=?)
    OR (r.orderId IS NULL AND l.state='published') ORDER BY r.created DESC, r.rowid DESC`,+admin,id,id);
  const byLot = new Map(), byOrder = new Map(), history = new Map();
  for (const row of reports) {
    const list = row.orderId ? byOrder : byLot, ref = row.orderId || row.lot;
    if (list.has(ref) && !admin) continue;
    const report = await readSigned(env,row);
    if (!list.has(ref)) list.set(ref,report);
    if (admin) history.set(row.id,report);
  }
  const members = admin
    ? await all("SELECT id,name,blocked,CASE WHEN id=? THEN 'admin' ELSE 'member' END AS role FROM members", id)
    : [];
  const checks = await all(
    "SELECT * FROM checks WHERE actor=? OR ? ORDER BY created DESC",
    id,
    +admin,
  );
  const { registeredAt, ...preferences } = JSON.parse(me.prefs);
  return Response.json(
    {
      me: { id, name: me.name, admin, registeredAt: registeredAt || null, profile:sellers.get(id), badge:labels.get(id)||badges[0] },
      tickets, rules, versions, duplicates,
      prefs: preferences,
      showDemo:!!env.BB_SHOW_DEMO,pilot:Boolean(env.BB_PILOT),hardwareEnabled: configured(env), session,
      testerUrl: configured(env) && /^https:\/\//.test(env.BB_TESTER_URL || "") ? env.BB_TESTER_URL : null,
      localDemo: Boolean(env.BB_DEMO),
      trash: admin ? lots.filter(r=>r.state.startsWith("trash:")).map(({data,...r})=>({...JSON.parse(data),...r,state:r.state.slice(6)})) : [],
      lots: lots.filter(r=>!r.state.startsWith("trash:")).map(({ data, ...r }) => {
        const {reportId, ...listing} = JSON.parse(data);
        const fresh=isNewListing(listing);
        const detached=fresh||listing.conditionEpoch&&!reportId;
        const signed = !detached&&byLot.get(r.id);
        const report = signed && signed.id === reportId ? signed : null;
        const hasReport = !detached&&byLot.has(r.id) || Boolean(reportId);
        const invalidSignature=(fresh&&!untestedListing(listing))||(hasReport && !report)||Boolean(env.BB_PILOT&&(
          listing.hardwareCheck&&!env.BB_PILOT.validListing(r.id,listing)||
          listing.laptopReport&&!env.BB_PILOT.validNotebook(r.seller,r.id,listing)));
        if(env.BB_PILOT&&listing.cat==="laptop"){
          delete listing.notebookSeal;
          if(listing.laptopReport)listing.notebookBound=!invalidSignature;
          // A tampered notebook must not feed its score or measurements to
          // the catalogue, QR summary, history or alternative passport views.
          if(invalidSignature){
            delete listing.laptopReport;
            delete listing.notebookPin;
          }
          if(r.seller!==id){
            delete listing.notebookPin;
            if(listing.laptopReport)delete listing.laptopReport.info.fingerprint;
          }
        }
        const check=listing.hardwareCheck;
        const grade=listing.laptopReport?laptopAdvice(listing.laptopReport).grade:!invalidSignature&&check&&check.kind===listing.cat ? assessCondition(check).grade : null;
        return {
          ...listing, ...r, report, invalidSignature,
          checkedAt: fresh||invalidSignature?null:report?.created ?? (listing.conditionEpoch&&r.state==="draft"?null:r.checkedAt),
          grade: fresh||invalidSignature?null:report ? gradeFor(report.score).grade : grade,
          profile: sellers.get(r.seller) || null, badge:labels.get(r.seller)||badges[0],
          demo: !fresh&&!hasReport&&!listing.notebookBound,
        };
      }),
      questions, subscriptions, activity, popularity,
      detachedChecks:env.BB_PILOT?.detachedChecks?.(id)||[],
      orders: orders.map(({comparisonData,saleRef,...o}) => {
        let buyerReport=null,invalidSignature=byOrder.has(o.id) && !byOrder.get(o.id);
        const snapshot=saleRef?.startsWith("{")&&JSON.parse(saleRef);
        if(snapshot?.kind==="laptop"){
          let result=null;
          try{result=JSON.parse(comparisonData)}catch{}
          const signed=!!env.BB_PILOT&&env.BB_PILOT.validNotebookOrder(o,saleRef,result);
          const needsRepeat=!!env.BB_PILOT&&comparisonData!=null&&!signed;
          const notebookCheck=result?.comparison&&!needsRepeat?{
            id:result.id,comparison:result.comparison,finished:result.finished,signed
          }:null;
          return {...o,notebookName:snapshot.name,notebookCheck,notebookCheckUnverified:needsRepeat};
        }
        if(comparisonData){
          try{
            const r=JSON.parse(comparisonData);
            if(!env.BB_PILOT||env.BB_PILOT.validOrder(o,{saleRef},r))buyerReport=r;
            else invalidSignature=true;
          }catch{invalidSignature=true}
        }
        return {...o,buyerReport,recheck:byOrder.get(o.id),invalidSignature};
      }),
      members:members.map(m=>({...m,badge:labels.get(m.id)||badges[0]})),
      checks:admin ? checks.map(c => history.has(c.id)
        ? {...c, report:history.get(c.id), invalidSignature:!history.get(c.id)} : c) : checks,
      next,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
