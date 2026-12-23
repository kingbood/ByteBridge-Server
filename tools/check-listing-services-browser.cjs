// End-to-end seller smoke test. All requests stay in a private loopback pilot.
// The member, three lots and session live only in the temporary SQLite DB.
const assert=require("node:assert/strict");
const {randomUUID,randomBytes}=require("node:crypto");
const {once}=require("node:events");
const {mkdtempSync,readFileSync,rmSync}=require("node:fs");
const {createServer}=require("node:net");
const {tmpdir}=require("node:os");
const path=require("node:path");
const {chromium}=require("playwright");

const host="127.0.0.1",root=path.resolve(__dirname,"..");
const read=name=>readFileSync(path.join(root,name),"utf8");
async function sources(){
  if(process.env.BB_TEST_SOURCES!=="1"){
    assert.ok(read("pilot/dist/client.js").includes("ls-dialog"),"Build pilot/dist first");
    return null;
  }
  const {build}=require("esbuild");
  const source=await build({stdin:{contents:read("pilot/client.jsx"),resolveDir:root,loader:"jsx"},
    bundle:true,write:false,minify:true,external:["fs","path","crypto"],
    define:{"process.env.NODE_ENV":JSON.stringify("production")}});
  const css=["globals","marketplace","account","dark-theme","passport-type","tester","admin","listing-services","promoted-feed"]
    .map(name=>read("app/"+name+".css")).join("\n")+read("pilot/pilot.css");
  return {js:source.outputFiles[0].text,css};
}
async function run(){
  const local=await sources();
  const probe=createServer();
  probe.listen(0,host);
  await once(probe,"listening");
  const port=probe.address().port,origin="http://"+host+":"+port;
  await new Promise(resolve=>probe.close(resolve));
  const prefix=path.resolve(tmpdir(),"bb-selling-ui-");
  const dir=mkdtempSync(prefix),oldOwner=process.env.BB_OWNER_ID;
  process.env.BB_OWNER_ID="owner";
  let server,browser,db,page,stage="setup";
  const errors=[];
  try{
    const {open}=await import("../pilot/store.mjs");
    const {application}=await import("../pilot/server.mjs");
    const {subscriptions}=await import("../pilot/subscriptions.mjs");
    const {hash}=await import("../pilot/ledger.mjs");
    const store=open(dir);
    db=store.db;
    const run=(s,...args)=>db.prepare(s).run(...args);
    for(const id of ["owner","seller"]){
      run("INSERT INTO accounts(id,login,admin) VALUES(?,?,?)",id,id,+(id==="owner"));
      run("INSERT INTO members(id,name,role,prefs) VALUES(?,?,?,'{}')",id,id,id==="owner"?"admin":"member");
    }
    const token=randomBytes(32).toString("hex");
    run("INSERT INTO sessions VALUES(?,?,?)",hash(token),"seller",Date.now()+3600000);
    for(let i=1;i<=3;i++){
      const lot={name:"Графический адаптер "+i,condition:"Новое",cat:"gpu",price:20000,city:"Москва",descr:"Запечатанный адаптер в заводской упаковке"};
      run("INSERT INTO lots(id,seller,state,data,created) VALUES(?,'seller','published',?,?)",randomUUID(),JSON.stringify(lot),Date.now()-i*1000);
    }
    const api=subscriptions(store);
    api.service.admit("seller");
    server=application(store,origin,null);
    server.listen(port,host);
    await once(server,"listening");
    browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
    const ctx=await browser.newContext({viewport:{width:1366,height:800},serviceWorkers:"block"});
    await ctx.route("**/*",route=>{
      const u=new URL(route.request().url());
      if(u.origin!==origin)return route.abort();
      if(local&&u.pathname==="/client.css")return route.fulfill({contentType:"text/css",body:local.css});
      if(local&&u.pathname==="/client.js")return route.fulfill({contentType:"application/javascript",body:local.js});
      return route.continue();
    });
    page=await ctx.newPage();
    page.setDefaultTimeout(25000);
    page.on("pageerror",err=>errors.push(err.message));
    page.on("response",response=>{
      const p=new URL(response.url()).pathname;
      if(response.status()>=400&&p.startsWith("/v1/subscriptions/"))errors.push([stage,p,response.status()]);
    });
    const button=(area,name)=>area.getByRole("button",{name,exact:true});
    const visible=async(area,text)=>area.getByText(text,{exact:false}).first().waitFor({state:"visible"});
    async function visit(name){
      await page.goto("about:blank");
      await page.goto(origin+"/#"+name);
    }
    async function shot(label,dialog=false){
      await page.evaluate(()=>document.fonts.ready);
      const data=await page.evaluate(()=>{
        const doc=document.documentElement;
        const overflow=[...document.querySelectorAll(".ls-dialog[open],.ls-packages button,.ls-table,.bb-tariff,.ls-pick,.ls-totals")]
          .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth]);
        return {width:doc.clientWidth,scroll:doc.scrollWidth,overflow};
      });
      if(data.width<data.scroll||data.overflow.length)errors.push([label,data]);
      if(process.env.BB_SHOTS)await page.screenshot({path:path.join(process.env.BB_SHOTS,"services-"+label+".png"),fullPage:!dialog});
    }
    stage="public plans";
    await visit("plans");
    await visible(page,"Подписки ByteBridge");
    await visible(page,"Экономия за год");
    assert.equal(await page.locator(".bb-tariff").count(),3);
    const tester=page.locator(".bb-tariff .ls-tester");
    assert.equal(await tester.count(),3);
    assert.equal(await tester.locator(".passport-digital").count(),3);
    assert.equal(await tester.locator(".ls-tester-lockup svg").count(),0);
    assert.equal(await tester.getByText("ПК с активацией PRO",{exact:true}).count(),3);
    assert.doesNotMatch(await page.locator(".ls-plans").innerText(),/Рекомендуем/i);
    assert.deepEqual(await tester.locator("div:last-child b").allTextContents(),["—","3","10"]);
    assert.deepEqual(await tester.locator("div:nth-child(4) b").allTextContents(),["—","Включён","Включён"]);
    assert.deepEqual(await tester.getByText("BETA",{exact:true}).count(),10);
    assert.equal(await tester.getByText("Выбор видеокарты",{exact:true}).count(),3);
    await page.locator(".ls-plans .bb-theme").click();
    for(const tab of ["Объявления","Продвижение","Тестер","BB Pro"]){
      const item=button(page.locator(".pro-tabs"),tab);
      await item.click();
      assert.equal(await item.getAttribute("aria-pressed"),"true");
    }
    await page.locator(".pro-jump").click();
    await ctx.addCookies([{name:"bb",value:token,url:origin,httpOnly:true,sameSite:"Strict"}]);
    stage="account plans from BB Pro";
    await visit("profile");
    await page.locator(".promo-pro").click();
    await visible(page,"Продавайте и проверяйте");
    await visible(page,"279,30");
    await button(page,"Год").click();
    assert.equal(await page.locator('.bb-tariff .scores>div:first-child[data-period="year"]').count(),3);
    await visible(page,"558,60");
    await shot("plans-wide");
    await page.evaluate(()=>document.documentElement.classList.remove("dark"));
    await shot("plans-light");
    await page.evaluate(()=>document.documentElement.classList.add("dark"));
    await page.setViewportSize({width:320,height:740});
    await shot("plans-mobile");
    await button(page.locator(".ls-plans"),"Подписка и услуги").click();
    await visible(page,"Услуги для объявлений");
    await shot("membership");
    stage="renewal priority";
    assert.equal(await page.locator(".ls-priority").count(),0);
    const {config,revision}=api.ctl.current();
    config.flags.limitListings.mode="all";
    config.plans.FREE.listings=1;
    const request={config,revision};
    api.ctl.confirm("owner",{...request,confirm:true,confirmation:api.ctl.prepare(request).confirmation});
    await page.reload();
    const priority=page.locator(".ls-priority");
    await priority.locator("summary").click();
    await priority.locator("input").last().check();
    assert.equal(await priority.locator("input:disabled").count(),2);
    await button(priority,"Сохранить выбор").click();
    await visible(priority,"Приоритет сохранён");
    assert.equal(api.web("me",{id:"seller"},{}).usage.listings.keep.length,1);
    stage="promotion";
    await visit("seller");
    await visible(page,"Мои объявления");
    const tile=page.locator(".cards .ls-actions").first();
    await shot("seller-mobile");
    await button(tile,"Продвинуть").click();
    const modal=page.locator("dialog.ls-dialog[open]");
    await visible(modal,"44,10");
    await visible(modal,"220,50");
    await modal.locator(".ls-packages button").nth(1).click();
    await visible(modal,"72 ч");
    await shot("quote-mobile",true);
    await page.setViewportSize({width:1366,height:800});
    await shot("quote-wide",true);
    await button(modal,"Продвинуть за счёт квоты").click();
    await visible(modal,"Продвижение активно");
    await visible(modal,"Уникальные просмотры");
    const services=()=>api.web("me",{id:"seller"},{}).services;
    const initial=services().active[0];
    assert.equal(initial.endsAt-initial.startsAt,72*3600000);
    await modal.locator(".ls-packages button").nth(2).click();
    await button(modal,"Продлить за счёт квоты").click();
    await visible(modal,"Бесплатное продвижение недоступно");
    assert.equal(services().active.length,1);
    assert.equal(services().active[0].endsAt-initial.endsAt,168*3600000);
    assert.equal(services().usage.promotions.remaining,0);

    stage="manual bump";
    await button(modal,"Поднять").click();
    await button(modal,"Использовать поднятие").click();
    await visible(modal,"Доступно через");
    assert.equal(services().usage.bumps.remaining,4);
    stage="autobump";
    await button(modal,"Автоподнятие").click();
    await button(modal,"Пн").click();
    await button(modal,"Ср").click();
    await modal.locator("input[type=time]").fill("12:30");
    await button(modal,"Сохранить расписание").click();
    await visible(modal,"Расписание сохранено");
    assert.deepEqual(services().schedules[0].weekdays,[1,3]);
    await button(modal,"Приостановить").click();
    await visible(modal,"Расписание приостановлено");
    assert.equal(services().schedules[0].status,"paused");
    await button(modal,"Возобновить").click();
    await visible(modal,"Расписание сохранено");
    assert.equal(services().schedules[0].status,"active");
    await button(modal,"Отключить").click();
    await visible(modal,"Расписание отключено");
    assert.equal(services().schedules.length,0);

    stage="statistics";
    await button(modal,"Статистика").click();
    await visible(modal,"Расходы на продвижение");
    await visible(modal,"История поднятий · 1");
    assert.equal(await modal.locator("tbody tr").count(),6);
    await page.setViewportSize({width:375,height:720});
    await shot("statistics",true);
    await button(modal,"Закрыть").click();
    await visit("membership");
    await visible(page,"Результаты и продление");
    assert.equal(services().history.length,3);
    assert.ok(services().history.every(row=>row.amount===0));
    assert.deepEqual(errors,[]);
    console.log("Real seller UI passed: annual savings, priority, extension, quota, scheduling, statistics, mobile and desktop");
  }catch(error){
    console.error(stage,JSON.stringify(errors));
    if(page&&!page.isClosed()){
      console.error("Alerts",await page.locator("[role=alert]").allTextContents().catch(()=>[]));
      console.error("Headings",await page.locator("h1,h2,h3").allTextContents().catch(()=>[]));
    }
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
run().catch(error=>{console.error(error.stack);process.exitCode=1});
