// Standalone UI contract smoke test. Playwright intercepts every request before
// navigation. No real account, production network, database or credentials.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const { chromium }=require("playwright");
const { build }=require("esbuild");
const root=path.resolve(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
async function client(){
  if(process.env.BB_TEST_PILOT_DIST==="1")return {js:read("pilot/dist/client.js"),css:read("pilot/dist/client.css")};
  const source=await build({
    stdin:{contents:read("pilot/client.jsx"),resolveDir:root,loader:"jsx"},
    bundle:true,write:false,minify:true,external:["fs","path","crypto"],
    define:{"process.env.NODE_ENV":JSON.stringify("production")}
  });
  const css=["globals","marketplace","account","dark-theme","passport-type","tester","admin","listing-services","promoted-feed"]
    .map(name=>read("app/"+name+".css")).join("\n")+read("pilot/pilot.css");
  return {js:source.outputFiles[0].text,css};
}
const fixture={
  mode:"closed",registration:"invite",registrationEnabled:true,founderOpen:true,autoPro:true,capacity:100,used:37,remaining:63,founderMax:100,founderDiscount:30,days:90,
  actor:"visitor",tier:"PRO",state:"TRIAL",endsAt:Date.now()+86400000*15,
  founder:{number:37,discount:30,joinedAt:Date.now()-86400000*75},
  devices:[{id:"abc",label:"Тестовый компьютер"}],
  plans:{PRO:{month:39900,year:399000,listings:30,photos:20,videos:3,bumps:5,discount:10,devices:3,staff:1,historyDays:365}},
  offer:{month:27930,year:279300},businessApplication:true,
  usage:{devices:{limit:3,used:1},listings:{limit:null,used:15}},
  features:["feedback","earlyAccess","badges","scenario","promoCodes","planPage"],experimental:["scenario"],optout:false
};
async function smoke(){
  const {js,css}=await client();
  const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
  try {
    const page=await browser.newPage({viewport:{width:1366,height:768}});
    page.setDefaultTimeout(30000);
    const calls=[],errors=[];
    let logged=false,outage=false;
    page.on("pageerror",error=>{errors.push(error.message);console.error(error.message)});
    const origin="https://bb-smoke.invalid";
    await page.route("**/*",route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin!==origin)return route.abort();
      const p=u.pathname;
      if(p==="/")return route.fulfill({contentType:"text/html; charset=utf-8",body:read("pilot/index.html")});
      if(p==="/client.css")return route.fulfill({contentType:"text/css",body:css});
      if(p==="/client.js")return route.fulfill({contentType:"application/javascript",body:js});
      if(p==="/auth/me")return route.fulfill({status:logged?200:401,json:logged?{id:"visitor",admin:false}:{}});
      if(p==="/auth/login"){logged=true;return route.fulfill({json:{ok:true}})}
      if(p==="/registration")return route.fulfill({json:{registration:true,invite:true}});
      if(p==="/api")return route.fulfill({json:{pilot:true,me:{id:"visitor",name:"Тест"},lots:[],checks:[],members:[],orders:[],prefs:{},subscriptions:[],tickets:[]}});
      if(p.startsWith("/v1/subscriptions/")){
        const op=p.split("/").at(-1), body=req.postDataJSON();
        calls.push({op,body});
        if(op==="status")return route.fulfill({json:{...fixture,offer:null}});
        if(op==="apply")return route.fulfill({json:{ok:true,waiting:!fixture.remaining}});
        if(!logged)return route.fulfill({status:401,json:{}});
        if(op==="me"&&outage)return route.fulfill({status:503,body:"Unavailable"});
        if(op==="optout"){
          fixture.optout=body.optout;
          fixture.features=fixture.features.filter(key=>key!=="scenario");
          fixture.experimental=[];
        }
        if(op==="deactivate")fixture.devices=[];
        return route.fulfill({json:op==="me"?fixture:{ok:true}});
      }
      return route.fulfill({status:404,body:""});
    });
    const text=term=>page.getByText(term,{exact:false}).first();
    const button=term=>page.getByRole("button",{name:term,exact:true});
    const navigate=async hash=>{await page.goto("about:blank");await page.goto(origin+"/#"+hash)};
    async function visible(selector){await page.locator(selector).first().waitFor({state:"visible"})}
    async function width(label){
      const size=await page.evaluate(()=>[document.documentElement.clientWidth,document.documentElement.scrollWidth]);
      assert.equal(size[0],size[1],label+" overflow "+size);
      if(process.env.BB_SHOTS)await page.screenshot({path:path.join(process.env.BB_SHOTS,"sub-"+label+".png"),fullPage:true});
    }
    await page.goto(origin+"/#beta");
    await text("37 из 100").waitFor();
    await width("beta-wide");
    await page.setViewportSize({width:375,height:720});
    await width("beta-mobile");
    await page.locator("[name=contact]").fill("mail@example.invalid");
    await page.getByRole("checkbox").check();
    await button("Подать заявку").click();
    await text("Заявка принята").waitFor();
    assert.equal(calls.find(c=>c.op==="apply").body.contact,"mail@example.invalid");
    Object.assign(fixture,{used:100,remaining:0,founderOpen:false});
    await page.reload();
    await button("Встать в очередь").waitFor();
    assert.equal(await button("Подать заявку").count(),0);
    await navigate("bb-device/ABCD1234");
    await text("После входа сверьте код").waitFor();
    await page.locator("input[name=login]").fill("test_visitor");
    await page.locator("input[name=password]").fill("test-only-fixture-code");
    await button("Войти").click();
    await visible(".bb-sub-device input");
    assert.equal(await page.locator(".bb-sub-device input").inputValue(),"ABCD1234");
    assert.equal(calls.filter(c=>c.op==="confirm").length,0);
    await button("Подтвердить вход").click();
    await text("Доступ подтверждён").waitFor();
    assert.deepEqual(calls.filter(c=>c.op==="confirm").map(c=>c.body),[{userCode:"ABCD1234"}]);
    await button("Подписка и устройства").click();
    await text("Дней бесплатного PRO").waitFor();
    await text("279,30").waitFor();
    await text("Активные объявления").waitFor();
    await text("Заявка на BUSINESS").click();
    await visible(".bb-sub .support-section textarea");
    await visible(".bb-sub-chips em");
    await width("membership-mobile");
    await button("Отключить").click();
    await button("Подтвердить отключение").click();
    await text("Устройство отключено").waitFor();
    assert.deepEqual(calls.find(c=>c.op==="deactivate").body,{targetId:"abc"});
    await page.getByRole("checkbox",{name:/Участвовать/}).click();
    await text("Выбор сохранён").waitFor();
    await visible(".bb-sub-tick input:not(:checked)");
    assert.equal(fixture.optout,true);
    assert.equal(await page.locator(".bb-sub-chips em").count(),0);
    await navigate("profile");
    await visible(".bb-sub-profile .bb-sub-founder");
    await width("profile-mobile");
    await button("Развитие ByteBridge").click();
    await page.locator("textarea[name=text]").fill("Предложение для команды");
    await page.locator(".bb-sub-form button.primary").click();
    await text("Сообщение передано").waitFor();
    assert.deepEqual(calls.find(c=>c.op==="feedback").body,{kind:"idea",text:"Предложение для команды"});
    await page.locator("select[name=kind]").selectOption("bug");
    await page.locator("textarea[name=text]").fill("Описание ошибки");
    await page.locator("input[name=report]").setInputFiles({name:"test.json",mimeType:"application/json",buffer:Buffer.from('{"errors":1}')});
    await page.locator(".bb-sub-form button.primary").click();
    assert.equal(calls.filter(c=>c.op==="feedback").length,1);
    await page.locator("input[name=consent]").check();
    await page.locator(".bb-sub-form button.primary").click();
    await page.locator("input[name=consent]").waitFor({state:"detached"});
    assert.deepEqual(calls.filter(c=>c.op==="feedback").at(-1).body,{kind:"bug",text:"Описание ошибки",consent:true,report:{errors:1}});
    outage=true;
    await navigate("membership");
    await text("Сервер подписок не отвечает").waitFor();
    assert.equal(await page.locator(".bb-sub-founder").count(),0);
    outage=false;
    Object.assign(fixture,{tier:"FREE",state:"EXPIRED",endsAt:Date.now()-1,features:["badges"]});
    await button("Повторить запрос").click();
    await text("Подписка завершилась").waitFor();
    await text("Пожизненная скидка").waitFor();
    assert.equal(await text("Тарифы ByteBridge").count(),0);
    assert.equal(await text("Дней бесплатного PRO").count(),0);
    await navigate("beta");
    await visible(".bb-sub-founder");
    assert.equal(await button("Встать в очередь").count(),0);
    if(process.env.BB_TEST_PAGES_DIST==="1"){
      const before=calls.length;
      await page.route(origin+"/demo/",route=>route.fulfill({contentType:"text/html; charset=utf-8",body:read(process.env.BB_PREVIEW_HTML||"index.html")}));
      await page.goto(origin+"/demo/#beta");
      await text("Сервер программы не подключён").waitFor();
      assert.equal(calls.length,before);
      assert.equal(await page.locator("input[name=contact]").count(),0);
      await page.goto(origin+"/demo/#profile");
      await page.locator(".promo-pro").click();
      await visible(".ls-plans .pro-tabs");
      assert.equal(await page.locator(".ls-tester-lockup").count(),3);
      await width("offline-plans-mobile");
      await page.goto(origin+"/demo/#build");
      await visible(".pc-config");
      await page.locator(".pc-config .link").first().click();
      await page.locator(".pc-progress .filled").first().waitFor({state:"attached"});
      assert.equal(calls.length,before);
    }
    assert.deepEqual(errors,[]);
    console.log("Beta, application, waitlist, login, manual code confirmation, price, device, opt-out, badge, feedback, consent, outage, expiry and recovery passed");
  }finally{await browser.close()}
}
smoke().catch(e=>{console.error(e.stack);process.exitCode=1});
