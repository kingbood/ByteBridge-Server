// Real pilot + Chromium, in an isolated database. Run after building pilot/dist.
// No external requests or pre-existing accounts, server or session keys.
const assert=require("node:assert/strict");
const {randomBytes}=require("node:crypto");
const {once}=require("node:events");
const {mkdtempSync,readFileSync,rmSync}=require("node:fs");
const {createServer}=require("node:net");
const {tmpdir}=require("node:os");
const path=require("node:path");
const {chromium}=require("playwright");

const host="127.0.0.1";
async function availablePort(){
  const probe=createServer();
  probe.listen(0,host);
  await once(probe,"listening");
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  return port;
}

async function test(){
  const bundle=readFileSync(path.resolve(__dirname,"../pilot/dist/client.js"),"utf8");
  assert.ok(bundle.includes("bm-banner"),"Rebuild pilot/dist before running the browser test.");
  const oldOwner=process.env.BB_OWNER_ID;
  process.env.BB_OWNER_ID="owner";
  const prefix=path.resolve(tmpdir(),"bb-monetization-ui-");
  const dir=mkdtempSync(prefix);
  const errors=[],steps=[];
  let db,server,browser,step="start",admin,guest;
  try{
    const {open}=await import("../pilot/store.mjs");
    const {application}=await import("../pilot/server.mjs");
    const {hash}=await import("../pilot/ledger.mjs");
    const store=open(dir);
    db=store.db;
    const port=await availablePort(),origin="http://"+host+":"+port;
    server=application(store,origin,null);
    server.listen(port,host);
    await once(server,"listening");

    const button=(area,name)=>area.getByRole("button",{name,exact:true});
    const text=(area,label)=>area.getByText(label,{exact:false}).first();
    const visible=locator=>locator.waitFor({state:"visible"});
    const note=name=>{step=name;steps.push(name)};
    const navigate=async(page,hash)=>{
      await page.goto("about:blank");
      await page.goto(origin+"/#"+hash);
    };
    async function session(page,id){
      // Emulate the successful admin login from the separate authentication suite.
      const token=randomBytes(32).toString("hex");
      db.prepare("INSERT INTO accounts VALUES(?,?,NULL,NULL,1)").run(id,id);
      db.prepare("INSERT INTO members(id,name,role,prefs) VALUES(?,?,'admin','{}')").run(id,id);
      db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(hash(token),id,Date.now()+3600000);
      await page.context().addCookies([{name:"bb",value:token,url:origin,httpOnly:true,sameSite:"Strict"}]);
    }
    async function pageFor(actor){
      const ctx=await browser.newContext({viewport:{width:1366,height:768},serviceWorkers:"block"});
      await ctx.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      const page=await ctx.newPage();
      page.setDefaultTimeout(30000);
      page.on("pageerror",error=>errors.push([step,actor,error.message]));
      page.on("response",response=>{
        const url=new URL(response.url());
        if(response.status()>=400&&url.pathname.startsWith("/v1/subscriptions/")&&
          !(step==="restricted administrator"&&response.status()===403))
          errors.push([step,actor,url.pathname,response.status()]);
      });
      return page;
    }
    async function width(page,label){
      const result=await page.evaluate(()=>{
        const doc=document.documentElement;
        return {viewport:doc.clientWidth,width:doc.scrollWidth,
          boxes:[...document.querySelectorAll(".ad-shell,.ad-nav,.ad-main,.bm,.bm-banner,.bm-save,.bm-users,dialog[open]")]
            .map(el=>[el.className,el.clientWidth,el.scrollWidth])};
      });
      if(result.width>result.viewport+1)errors.push([label,"horizontal overflow",result]);
      if(process.env.BB_SHOTS)await page.screenshot({path:path.join(process.env.BB_SHOTS,"money-"+label+".png"),fullPage:true});
    }
    async function status(mode){
      const r=await fetch(origin+"/v1/subscriptions/status",{
        method:"POST",headers:{origin,"content-type":"application/json"},body:"{}",redirect:"error"
      });
      assert.equal(r.status,200);
      const data=await r.json();
      assert.equal(data.mode,mode);
      assert.equal(data.payments,false);
      return data;
    }
    browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
    guest=await pageFor("participant");
    admin=await pageFor("owner");
    await session(admin,"owner");
    const menu=admin.locator(".ad-nav"),panel=admin.locator(".bm");
    const center="Центр управления монетизацией";
    const dialog=panel.getByRole("dialog",{name:"Последствия изменений"});
    const choose=name=>button(panel,name).click();
    const active=()=>visible(panel.locator("fieldset:not([disabled])"));
    async function openSection(label){
      await button(menu,label).click();
      await active();
    }
    async function preview(next,oldMode){
      await choose("Проверить изменения");
      await visible(text(dialog,next));
      await visible(text(dialog,"Затронуто аккаунтов"));
      await status(oldMode);
    }
    async function commit(label,mode){
      await button(dialog,"Подтвердить изменения").click();
      await visible(text(panel.locator(".bm-banner"),label));
      await active();
      return status(mode);
    }

    note("public application");
    const initial=await status("closed");
    assert.equal(initial.remaining,100);
    await navigate(guest,"beta");
    await visible(text(guest,"0 из 100"));
    await guest.locator("input[name=contact]").fill("pilot-member@example.invalid");
    await guest.getByRole("checkbox").check();
    await button(guest,"Подать заявку").click();
    await visible(text(guest,"Заявка принята"));
    assert.equal((await status("closed")).used,0);

    note("approve invitation");
    await navigate(admin,"admin");
    await openSection(center);
    await visible(text(panel.locator(".bm-banner"),"Закрытая бета"));
    await width(admin,"center");
    await choose("Продвижения");
    await visible(text(panel,"Активировать или продлить"));
    await choose("Поднятия");
    await visible(text(panel,"Выдать поднятия"));
    await choose("Статистика монетизации");
    await visible(text(panel,"Эффективность объявлений"));
    await width(admin,"services");
    await choose("Основатели ByteBridge");
    await visible(text(panel,"pilot-member@example.invalid"));
    await choose("Одобрить");
    const code=panel.locator(".bm-notice code");
    await visible(code);
    const invite=(await code.innerText()).trim();
    assert.ok(invite);
    assert.equal((await status("closed")).used,0);

    note("participant registration");
    await navigate(guest,"membership");
    await button(guest,"Регистрация по приглашению").click();
    await guest.locator("input[name=login]").fill("bridge_member");
    await guest.locator("input[name=password]").fill(randomBytes(20).toString("hex"));
    await guest.locator("input[name=invite]").fill(invite);
    await guest.locator("[name=privacy]").check();
    await guest.locator("[name=terms]").check();
    await button(guest,"Зарегистрироваться").click();
    await button(guest,"Код сохранён, продолжить").click();
    await visible(text(guest.locator(".bb-sub-view"),"ByteBridge PRO"));
    await visible(text(guest,"#001"));
    await visible(text(guest,"279,30"));
    assert.equal((await status("closed")).used,1);
    async function passports(size,light=false){
      await guest.setViewportSize({width:size,height:800});
      await guest.evaluate(light=>document.documentElement.classList.toggle("dark",!light),light);
      const plans=guest.locator(".bb-sub-plans");
      await plans.scrollIntoViewIfNeeded();
      await guest.evaluate(async()=>{await document.fonts.ready});
      assert.equal(await plans.locator(".passport-gloss").count(),3);
      assert.equal(await plans.locator('[aria-current=true] .bb-tier-title .passport-hardware').innerText(),"PRO");
      assert.equal(await plans.locator("s").count(),2);
      assert.deepEqual(await plans.locator("h3").allTextContents(),["FREE","PRO","BUSINESS"]);
      assert.doesNotMatch(await plans.innerText(),/passport|паспорт|membership|0?[123]\s*\/\s*0?3\b/i);
      assert.doesNotMatch((await plans.locator(".bb-tier-title").allInnerTexts()).join(" "),/byte\s*bridge/i);
      assert.equal(await plans.getByRole("heading",{name:"Byte Bridge Tester"}).count(),3);
      assert.doesNotMatch(await plans.innerText(),/Рекомендуем/i);
      assert.equal(await plans.locator(".bb-tier-title .sample").count(),1);
      assert.equal(await plans.locator("[aria-current=true] .bb-tier-title .sample").innerText(),"Текущий");
      const result=await plans.evaluate(el=>({
        fonts:document.fonts.check("60px Anton"),
        overflow:[...el.querySelectorAll(".bb-tariff,.passport-hardware,.scores strong,dl")].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className)
      }));
      assert.equal(result.fonts,true);
      assert.deepEqual(result.overflow,[]);
      assert.equal(await plans.locator(".scores strong").evaluateAll(items=>items.every(el=>el.clientHeight<=Math.ceil(parseFloat(getComputedStyle(el).lineHeight))+1)),true);
      if(process.env.BB_SHOTS)await plans.screenshot({path:path.join(process.env.BB_SHOTS,"tariffs-"+size+(light?"-light":"")+".png")});
    }
    await passports(1366,true);
    for(const size of [1366,920,320,375])await passports(size);
    await guest.setViewportSize({width:375,height:720});
    await width(guest,"member");

    note("grant BUSINESS");
    await openSection("Подписки");
    await panel.locator("input[type=search]").fill("bridge_member");
    await choose("Найти");
    await active();
    await panel.locator(".bm-list button").filter({hasText:"bridge_member"}).click();
    await visible(text(panel,"bridge_member · PRO"));
    await panel.getByLabel("Тариф",{exact:false}).first().selectOption("BUSINESS");
    await panel.getByLabel("Срок",{exact:false}).first().selectOption("lifetime");
    await choose("Выдать BUSINESS");
    await visible(text(panel,"bridge_member · BUSINESS"));
    await active();
    await admin.setViewportSize({width:375,height:720});
    await width(admin,"accounts-mobile");
    await guest.reload();
    await visible(text(guest.locator(".bb-sub-view"),"ByteBridge BUSINESS"));
    await visible(text(guest,"без ограничения срока"));
    await visible(text(guest,"#001"));
    await guest.setViewportSize({width:320,height:720});
    const activeTitle=guest.locator(".bb-tariff[aria-current=true] .bb-tier-title");
    assert.equal(await activeTitle.locator("h3").innerText(),"BUSINESS");
    assert.equal(await activeTitle.locator(".sample").innerText(),"Текущий");
    assert.ok(await activeTitle.evaluate(el=>el.scrollWidth<=el.clientWidth+1));

    note("preview and publish public mode");
    await openSection(center);
    await choose("Публичная бета");
    await preview("Публичная бета","closed");
    await width(admin,"preview-mobile");
    const changed=await commit("Публичная бета","public");
    assert.equal(changed.registration,"open");
    assert.equal(changed.revision,initial.revision+1);
    await guest.reload();
    await visible(text(guest,"Заявка на BUSINESS"));

    note("experiment audience");
    await choose("Возможности тестера");
    const rule=panel.locator(".bm-line").filter({hasText:"Конструктор сценариев"});
    await rule.getByLabel("Доступ").selectOption("group");
    await rule.getByLabel("Аудитория").selectOption("percent");
    await rule.getByLabel("Доля, %").fill("38");
    await rule.getByRole("checkbox").check();
    await width(admin,"audience-mobile");
    await preview("Пользовательский режим","public");
    await visible(text(dialog,"38"));
    await commit("Пользовательский режим","custom");
    const config=()=>JSON.parse(db.prepare("SELECT config FROM bb_revisions ORDER BY revision DESC LIMIT 1").get().config);
    assert.equal(config().flags.scenario.percent,38);
    assert.equal(config().flags.scenario.audience,"percent");
    assert.equal(config().flags.scenario.experimental,true);

    note("restore original revision");
    await choose("История изменений");
    const row=panel.locator(".bm-line").filter({hasText:"Версия "+initial.revision+" ·"});
    await button(row,"Восстановить").click();
    await visible(text(dialog,"Закрытая бета"));
    await status("custom");
    const restored=await commit("Закрытая бета","closed");
    assert.equal(restored.revision,initial.revision+3);
    assert.equal(restored.used,1);
    assert.equal(restored.remaining,99);
    assert.equal(config().flags.scenario.mode,"plan");
    await guest.reload();
    await visible(text(guest.locator(".bb-sub-view"),"ByteBridge BUSINESS"));
    await visible(text(guest,"#001"));
    await visible(text(guest,"279,30"));
    await choose("Аналитика");
    await visible(text(panel,"Аналитика развития ByteBridge"));
    await panel.locator("summary").filter({hasText:"Расходы проекта"}).click();
    await panel.getByLabel("Сервер",{exact:true}).fill("20.75");
    await choose("Сохранить расходы");
    await visible(text(panel.locator(".bm-cards"),"20,75"));
    await active();
    await width(admin,"analytics-mobile");

    note("restricted administrator");
    await guest.context().clearCookies();
    await session(guest,"moderator");
    await navigate(guest,"admin");
    await button(guest.locator(".ad-nav"),center).click();
    await visible(text(guest.locator(".bm [role=alert]"),"Нет полномочий"));
    assert.equal(await guest.locator(".bm fieldset").count(),0);
    assert.deepEqual(errors,[]);
    console.log("Real pilot UI passed: "+steps.join(", "));
  }catch(error){
    console.error("Stage:",step);
    for(const page of [admin,guest]){
      if(!page||page.isClosed())continue;
      const alerts=await page.locator("[role=alert]").allTextContents().catch(()=>[]);
      if(alerts.length)console.error("Visible alerts:",alerts);
    }
    if(errors.length)console.error(JSON.stringify(errors));
    throw error;
  }finally{
    try{if(browser)await browser.close()}
    finally{
      if(server?.listening){
        const stopped=once(server,"close");
        server.close();
        server.closeAllConnections();
        await stopped;
      }
      db?.close();
      if(oldOwner===undefined)delete process.env.BB_OWNER_ID;
      else process.env.BB_OWNER_ID=oldOwner;
      if(dir.startsWith(prefix)&&path.dirname(dir)===path.dirname(prefix))
        rmSync(dir,{recursive:true,force:true,maxRetries:3});
    }
  }
}
test().catch(error=>{console.error(error.stack);process.exitCode=1});
