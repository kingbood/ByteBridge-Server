// Exercises the real React catalogue and slot service. Every browser request
// is intercepted. Fixture accounts and events only exist in SQLite :memory:.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {chromium}=require('playwright')
const {build}=require('esbuild')
const root=path.resolve(__dirname,'..')
const read=name=>fs.readFileSync(path.join(root,name),'utf8')
async function run(){
  const {promotedFeed}=await import('../pilot/promoted-feed.mjs')
  const {promotionSchema}=await import('../pilot/promotion-service.mjs')
  const db=new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE accounts(id TEXT PRIMARY KEY);
    CREATE TABLE members(id TEXT PRIMARY KEY,blocked INTEGER DEFAULT 0);
    CREATE TABLE lots(id TEXT PRIMARY KEY,seller TEXT,data TEXT,state TEXT,created INTEGER);`)
  promotionSchema(db)
  const insert=(s,...params)=>db.prepare(s).run(...params)
  const now=Date.now(),viewer='reader'
  for(const name of [viewer,...Array.from({length:10},(_,i)=>'seller-'+i)]){
    insert('INSERT INTO accounts VALUES(?)',name)
    insert('INSERT INTO members(id) VALUES(?)',name)
  }
  const lots=Array.from({length:40},(_,i)=>{
    const id='id-'+i,seller='seller-'+(i%10)
    const p={id,seller,sellerName:'Автор '+i,city:'Москва',cat:i<20?'gpu':'cpu',name:(i<20?'Radeon RX ':'Ryzen ')+(100+i),
      price:10000-i,state:'published',created:now-i*1000,spec:'8 ГБ',condition:'Б/у'}
    insert('INSERT INTO lots VALUES(?,?,?,?,?)',id,seller,JSON.stringify(p),p.state,p.created)
    insert("INSERT INTO bb_promotions VALUES(?,?,?,?,?,NULL,'beta')",'p'+i,seller,id,now-1000,now+3600000)
    return p
  })
  const api=promotedFeed({db}),origin='https://catalogue.invalid'
  const source=await build({stdin:{contents:read('pilot/client.jsx'),resolveDir:root,loader:'jsx'},write:false,
    bundle:true,minify:true,external:['fs','path','crypto'],define:{'process.env.NODE_ENV':'"production"'}})
  const css=['globals','marketplace','account','dark-theme','passport-type','tester','admin','listing-services','promoted-feed','service-admin']
    .map(file=>read('app/'+file+'.css')).join('\n')+read('pilot/pilot.css')
  const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true})
  const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'})
  const errors=[]
  let offline=false
  try{
    page.setDefaultTimeout(25000)
    page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url()),p=url.pathname
      if(url.origin!==origin)return route.abort()
      if(p==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:read('pilot/index.html')})
      if(p==='/client.js')return route.fulfill({contentType:'application/javascript',body:source.outputFiles[0].text})
      if(/^\/(parts\/)?p\d+\.webp$/.test(p)||p==='/manrope.ttf')
        return route.fulfill({path:path.join(root,'public',p)})
      if(p==='/client.css')return route.fulfill({contentType:'text/css',body:css})
      if(p==='/auth/me')return route.fulfill({json:{id:viewer,admin:false}})
      if(p==='/api')return route.fulfill({json:{pilot:true,me:{id:viewer,name:'Читатель'},lots,checks:[],members:[],orders:[],
        questions:[],subscriptions:[],tickets:[],prefs:{dark:false}}})
      if(p==='/data/parts.json')return route.fulfill({json:{gpu:[['Radeon','RX']],cpu:[['Ryzen','100']]}})
      if(p.startsWith('/v1/subscriptions/')){
        const action=p.split('/').at(-1)
        if(action==='feed'&&offline)return route.fulfill({status:503,json:{error:'Временно недоступно'}})
        if(action==='feed'||action==='events')return route.fulfill({json:api[action](viewer,req.postDataJSON())})
        return route.fulfill({json:{ok:true,tier:'FREE',features:[],state:'FREE',plans:{}}})
      }
      return route.fulfill({status:404,body:''})
    })
    const ready=async (n,slots)=>{
      await page.waitForFunction(([n,slots])=>document.querySelectorAll('[data-feed-lot]').length===n&&
        document.querySelectorAll('.bb-feed-label').length===slots,[n,slots])
      const ids=await page.locator('[data-feed-lot]').evaluateAll(nodes=>nodes.map(el=>el.dataset.feedLot))
      assert.equal(new Set(ids).size,n)
    }
    const capture=async width=>{
      await page.setViewportSize({width,height:width>600?768:812})
      await page.locator('.bb-feed').evaluate(el=>el.scrollIntoView())
      await page.waitForFunction(()=>document.querySelector('.bb-feed-block .part')?.naturalWidth>0)
      await page.evaluate(()=>document.fonts.ready)
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)
      assert(overflow<=1,'overflow at '+width+': '+overflow)
      if(process.env.BB_FEED_CAPTURE)await page.screenshot({path:path.join(process.env.BB_FEED_CAPTURE,'feed-'+width+'.png')})
    }
    await page.goto(origin+'/')
    await ready(15,3)
    await page.locator('.more > button.secondary').click()
    await ready(40,8)
    await page.goto(origin+'/#catalog')
    await ready(40,8)
    await page.locator('.search input').fill('Radeon')
    await ready(20,4)
    await page.locator('select[aria-label="Сортировка"]').selectOption('asc')
    await page.locator('.bb-feed-block').waitFor()
    await ready(20,4)
    assert.equal(await page.locator('.bb-feed-block [data-feed-lot]').count(),4)
    const main=await page.locator('.bb-feed > .cards [data-feed-lot]').evaluateAll(nodes=>nodes.map(el=>el.dataset.feedLot))
    assert.equal(main.length,16)
    assert.deepEqual(main,main.slice().sort((a,b)=>parseInt(b.slice(3))-parseInt(a.slice(3))))
    assert(main.every(id=>parseInt(id.slice(3))<20))
    for(const width of [1366,375])await capture(width)
    const link=page.locator('.bb-feed-block .hit').first()
    await link.scrollIntoViewIfNeeded()
    await page.waitForTimeout(1700)
    assert(api.summary().promoted.impressions>0,'visible promoted cards measured')
    await link.click()
    await page.waitForURL(/\/product\//)
    await page.waitForTimeout(400)
    assert.equal(api.summary().promoted.clicks,1)
    offline=true
    await page.goto(origin+'/#catalog')
    await page.waitForSelector('.bb-feed .card')
    await page.waitForTimeout(350)
    assert.equal(await page.locator('.bb-feed .card').count(),40)
    assert.equal(await page.locator('.bb-feed-label').count(),0)
    assert.deepEqual(errors,[])
    console.log('Home, catalogue, query, sort, visible impressions and click attribution, offline fallback, 1366 and 375 px passed')
  }finally{await browser.close();db.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
