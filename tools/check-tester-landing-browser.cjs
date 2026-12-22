// Run after both builds. Set BB_WEB_RELEASE to the local release directory,
// CHROME to Chrome's executable and BB_SHOTS to save optional screenshots.
const fs=require("node:fs");
const path=require("node:path");
const http=require("node:http");
const assert=require("node:assert/strict");
const { chromium }=require("playwright");
const root=path.resolve(__dirname,"..");
const release=path.resolve(process.env.BB_WEB_RELEASE||root);
const shots=process.env.BB_SHOTS;
const version=JSON.parse(fs.readFileSync(path.join(release,"tester-release.json"),"utf8")).version;
const types={json:"application/json",js:"text/javascript",css:"text/css",ttf:"font/ttf",woff2:"font/woff2",
  svg:"image/svg+xml",webp:"image/webp",html:"text/html",exe:"application/octet-stream"};
const calls=[];
let available=true;
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,"http://127.0.0.1").pathname;
  const pages=pathname.startsWith("/ByteBridge/");
  const file=pages?pathname.slice("/ByteBridge/".length):pathname.slice(1);
  const deny=()=>{res.writeHead(404);res.end()};
  calls.push(req.method+" "+pathname);
  if(!/^[a-zA-Z0-9._/-]*$/.test(file)||file.includes("..")||file.startsWith("/"))return deny();
  let src;
  if(file==="tester-release.json"||file==="ByteBridge-Setup.exe"){
    if(!available||file.endsWith(".exe")&&req.method!=="HEAD")return deny();
    src=path.join(release,file);
  }else if(!file)src=path.join(root,pages?"index.html":"pilot/dist/index.html");
  else if(!pages&&["client.js","client.css"].includes(file))src=path.join(root,"pilot/dist",file);
  else src=path.join(root,"public",file.replace(/^public\//,""));
  const type=types[path.extname(src).slice(1)];
  if(!type||!fs.statSync(src,{throwIfNoEntry:false})?.isFile())return deny();
  res.writeHead(200,{"content-type":type,"content-length":fs.statSync(src).size,"cache-control":"no-store"});
  if(req.method==="HEAD")return res.end();
  const stream=fs.createReadStream(src);
  stream.on("error",()=>res.destroy());
  res.on("close",()=>stream.destroy());
  stream.pipe(res);
});

(async()=>{
  let browser;
  try{
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
    const host="http://127.0.0.1:"+server.address().port;
    browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:["--disable-background-networking"]});
    const p=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:"reduce"});
    p.setDefaultTimeout(20000);
    const errors=[];
    p.on("pageerror",error=>errors.push(String(error)));
    await p.route("**/*",route=>{
      const url=new URL(route.request().url());
      return url.origin===host||["blob:","data:"].includes(url.protocol)?route.continue():route.abort();
    });
    if(shots)fs.mkdirSync(shots,{recursive:true});
    if(process.env.BB_CHECK_NEW==="1"){
      await require("./new-listing-flow.cjs")(p,host+"/ByteBridge/",shots);
      assert.deepEqual(errors,[]);
      return;
    }
    for(const pilot of [false,true]){
      calls.length=0;
      const base=host+(pilot?"/":"/ByteBridge/");
      await p.goto(base+"#tester");
      const button=p.locator('.tt-download a[download]');
      await button.waitFor();
      assert.equal(await button.getAttribute("href"),"./ByteBridge-Setup.exe?v="+version);
      assert.equal(await button.getAttribute("download"),"ByteBridge-Setup.exe");
      assert.equal(await p.locator(".tt-picker button").count(),6);
      if(!pilot)assert.equal(await p.locator('.stripnav button[aria-current="page"]').getAttribute("aria-label"),"ByteBridge Tester");
      await p.locator(".tt-preview canvas").waitFor();
      await p.evaluate(()=>document.fonts.ready);
      for(const [width,height] of [[1366,768],[320,640],[390,844]]){
        await p.setViewportSize({width,height});
        const bounds=await p.evaluate(()=>{
          const html=document.documentElement;
          const link=document.querySelector(".tt-download a").getBoundingClientRect();
          return [html.scrollWidth,html.clientWidth,Math.round(link.bottom),innerHeight];
        });
        assert(bounds[0]<=bounds[1]+1&&bounds[2]<=bounds[3],"Layout "+JSON.stringify(bounds));
        if(shots&&width!==320)await p.screenshot({path:path.join(shots,(pilot?"guest":"pages")+"-"+width+".png"),fullPage:true});
      }
      for(const [i,title] of ["Видеопамять","Стресс-тест","Тест памяти","SSD","HDD","Устройства"].entries()){
        const tab=p.locator(".tt-picker button").nth(i);
        await tab.click();
        assert.equal(await tab.getAttribute("aria-pressed"),"true");
        assert((await p.innerText("#tt-example")).includes(title));
      }
      await p.setViewportSize({width:1366,height:768});
      const dark=await p.locator("html").evaluate(n=>n.classList.contains("dark"));
      await p.locator(pilot?".tt-toggle":".bb-theme").first().click();
      await p.waitForFunction(d=>document.documentElement.classList.contains("dark")!==d,dark);
      await p.waitForTimeout(500);
      if(shots)await p.screenshot({path:path.join(shots,(pilot?"guest":"pages")+"-alternate.png"),fullPage:true});
      await p.locator(".tt-heading button").click();
      await p.waitForURL(base+"#tester-guide");
      await p.locator(".jr-back").click();
      await p.waitForURL(base+"#tester");
      await button.waitFor();
      if(pilot){
        assert(!calls.some(s=>/\/(auth|api|jobs|registration)\b/.test(s)),calls.join(", "));
        available=false;
        await p.reload();
        await p.locator(".tt-download button").waitFor();
        assert.equal(await button.count(),0);
        available=true;
        await p.locator(".tt-download button").click();
        await button.waitFor();
      }else{
        await p.locator('.stripnav [aria-label="Журнал"]').click();
        await p.waitForURL(base+"#hub");
        await p.locator('.stripnav [aria-label="ByteBridge Tester"]').click();
        await button.waitFor();
      }
      console.log(pilot?"Pilot public page OK":"Pages OK");
    }
    assert.deepEqual(errors,[]);
  }finally{
    await browser?.close();
    server.closeAllConnections();
    server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
