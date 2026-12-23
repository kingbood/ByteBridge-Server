import {createHash,randomUUID} from 'node:crypto'
import {requireThat as check} from './ledger.mjs'

const catalog={
 subscription:{
  salePro:'Новые продажи PRO',saleBusiness:'Новые продажи BUSINESS',monthly:'Оплата за месяц',yearly:'Оплата за год',
  trialPro:'Пробный PRO при открытой регистрации',trialBusiness:'Пробный BUSINESS',betaPro:'PRO для допущенных участников',
  promoCodes:'Применение промокодов',planPage:'Страница тарифов',testerOffers:'Платные предложения в тестере'},
 market:{
  limitListings:'Лимит активных объявлений',limitPhotos:'Лимит фотографий',limitVideos:'Лимит видеороликов',
  testQuotas:'Квоты беты вместо тарифных',paidBumps:'Платные поднятия',freeBumps:'Бесплатная квота поднятий',autoBumps:'Автоподнятие',
  paidPromotion:'Платное продвижение',freePromotion:'Бесплатная квота продвижения',
  promotionDiscount:'Скидка на продвижение',listingAnalytics:'Расширенная аналитика объявлений'},
 tester:{
  testerLimits:'Проверка тарифа для профессиональных функций',multiTest:'MULTI TEST',multiGpu:'MULTI-GPU',scenario:'Конструктор сценариев',
  queue:'Автоматическая очередь',loops:'Циклические испытания',compare:'Сравнение результатов',cloudHistory:'Облачная история',
  remote:'Удалённый мониторинг',pdf:'PDF-отчёты',corporate:'Корпоративные функции'},
 community:{
  founderProgram:'Программа основателей',founderAuto:'Автоматическая нумерация',earlyAccess:'Ранний доступ',
  votes:'Голосования',badges:'Значки основателей',feedback:'Обратная связь'}
}
export const testerKeys=Object.keys(catalog.tester).filter(k=>k!=='testerLimits')
const commerce=['salePro','saleBusiness','monthly','yearly','paidBumps','paidPromotion','testerOffers']
const unavailable=['votes','remote','corporate','multiTest','multiGpu','queue','loops','compare','cloudHistory','pdf']
const serviceDefaults=()=>({bumpIntervalHours:24,promotedPercent:20,durations:{1:24,3:72,7:168},testMode:false})
export const flags=Object.entries(catalog).flatMap(([group,items])=>Object.entries(items).map(([key,title])=>({
 key,title,group,ready:!commerce.includes(key)&&!unavailable.includes(key),billing:commerce.includes(key),
 oneTime:['paidBumps','paidPromotion'].includes(key)
})))
const modes=['closed','public','release','custom']
const tierKeys=['FREE','PRO','BUSINESS']
const int=(n,min=0,max=1000000)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k))
const invalid=(ok,what)=>check(ok,400,'Проверьте настройку «'+what+'».')
const dataHash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex')
const tier=(month,year,listings,photos,videos,bumps,discount,devices,staff,historyDays,features)=>({
 month,year,listings,photos,videos,bumps,discount,devices,staff,historyDays,features
})
export function template(mode='closed'){
 invalid(modes.includes(mode),'Этап запуска')
 const release=mode==='release',closed=mode==='closed'||mode==='custom'
 const on=['promoCodes','planPage','freeBumps','badges','feedback','earlyAccess','founderProgram','testerLimits']
 if(closed)on.push('betaPro','founderAuto','freePromotion')
 else on.push('limitListings','trialPro','salePro','monthly','yearly')
 if(release)on.push('saleBusiness','paidBumps','paidPromotion','promotionDiscount','limitPhotos','limitVideos','testerOffers')
 else on.push('freePromotion')
 const pro=['scenario','queue','loops','compare','multiTest','multiGpu','pdf','cloudHistory','promotionDiscount','autoBumps']
 const rules=Object.fromEntries(flags.map(({key})=>{
  const access=testerKeys.includes(key)?'plan':on.includes(key)?'all':'off'
  return [key,{mode:access,audience:'founders',users:[],percent:0,experimental:false}]
 }))
 rules.feedback.mode='group'
 rules.testQuotas.mode=closed?'group':release?'off':'all'
 rules.testQuotas.audience='beta'
 rules.earlyAccess.mode='group'
 rules.autoBumps.mode='plan'
 rules.promotionDiscount.mode='plan'
 rules.listingAnalytics.mode='all'
 if(release){rules.paidBumps.mode='paid';rules.paidPromotion.mode='paid'}
 return {mode,registration:closed?'invite':'open',businessApplication:mode==='public',
  beta:{capacity:100,days:90,founderMax:100,founderDiscount:30,trialDays:14,bumps:5,promotions:2},
  prices:{bump:2900,day1:4900,day3:12000,day7:24500},
  services:serviceDefaults(),
  plans:{FREE:tier(0,0,10,10,1,0,0,0,1,30,['cloudHistory']),
   PRO:tier(39900,399000,30,20,3,5,10,3,1,365,pro),
   BUSINESS:tier(99000,990000,100,30,5,20,20,10,5,1095,[...pro,'corporate','listingAnalytics'])},
  flags:rules}
}
export function validateConfig(c){
 const defaults=template()
 invalid(exact(c,Object.keys(defaults))&&modes.includes(c.mode)&&['invite','open'].includes(c.registration)&&typeof c.businessApplication==='boolean','Режим')
 invalid(exact(c.beta,Object.keys(defaults.beta))&&exact(c.plans,tierKeys)&&exact(c.flags,Object.keys(defaults.flags))&&exact(c.prices,Object.keys(defaults.prices)),'Структура')
 for(const [k,v] of Object.entries(c.beta))invalid(int(v,['capacity','days','founderMax'].includes(k)?1:0,k==='founderDiscount'?100:['days','trialDays'].includes(k)?3650:100000),k)
 invalid(c.beta.capacity>=c.beta.founderMax,'Число основателей больше числа участников')
 for(const [k,v] of Object.entries(c.prices))invalid(int(v,0,100000000),k)
 const s=c.services
 invalid(exact(s,Object.keys(defaults.services))&&exact(s.durations,['1','3','7'])&&typeof s.testMode==='boolean','Услуги')
 invalid(int(s.promotedPercent,0,20)&&int(s.bumpIntervalHours,1,8760),'Частота поднятий и доля продвижения')
 invalid(Object.values(s.durations).every(n=>int(n,1,8760))&&s.durations[1]<s.durations[3]&&s.durations[3]<s.durations[7],'Сроки продвижения по возрастанию')
 for(const [key,p] of Object.entries(c.plans)){
  invalid(exact(p,Object.keys(defaults.plans.FREE)),key)
  for(const [k,v] of Object.entries(p))if(k!=='features')invalid(int(v,k==='staff'?1:0,k==='discount'?100:['month','year'].includes(k)?100000000:100000),key+' '+k)
  invalid(key!=='FREE'||p.month===0&&p.year===0,'Бесплатный тариф')
  invalid(p.devices<=512,'Устройства')
  invalid(Array.isArray(p.features)&&new Set(p.features).size===p.features.length&&p.features.every(k=>typeof k==='string'&&Object.hasOwn(defaults.flags,k)),key+' права')
 }
 for(const {key,title,oneTime} of flags){
  const r=c.flags[key]
  invalid(exact(r,['mode','audience','percent','users','experimental'])&&(['off','all','plan','group','admin'].includes(r.mode)||oneTime&&r.mode==='paid'),title)
  invalid(['founders','beta','users','percent'].includes(r.audience)&&int(r.percent,0,100)&&typeof r.experimental==='boolean',title)
  invalid(Array.isArray(r.users)&&r.users.length<=500&&r.users.every(id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id)),title)
 }
 return c
}
export function cohort(key,actor){return parseInt(dataHash([key,actor]).slice(0,8),16)%100}
export function resolveFlags(c,u={}){
 const features=[],experimental=[]
 const entitled=new Set(c.plans[u.tier||'FREE'].features)
 function allow(key){
  const r=c.flags[key]
  if(r.mode==='off'||r.mode==='paid'||(r.experimental&&u.optout))return false
  if(r.mode==='all')return true
  if(r.mode==='admin')return !!u.admin
  if(r.mode==='plan')return entitled.has(key)
  if(!u.actor)return false
  if(u.admin)return true
  switch(r.audience){
   case 'users':return r.users.includes(u.actor)
   case 'founders':return !!u.founder
   case 'beta':return !!u.beta
   case 'percent':return cohort(key,u.actor)<r.percent
  }
  return false
 }
 for(const {key,ready} of flags){
  if(!ready)continue
  let allowed=allow(key)
  const rule=c.flags[key]
  if(testerKeys.includes(key)){
   if(rule.mode==='plan'&&(!allow('testerLimits')||(c.registration==='invite'&&u.beta)))allowed=true
   if(u.state==='SUSPENDED'&&rule.mode!=='all')allowed=false
   if(u.activated===false&&rule.mode!=='all'&&allow('testerLimits'))allowed=false
  }
  if(rule.experimental&&(u.optout||!allow('earlyAccess')))allowed=false
  if(allowed){features.push(key);if(rule.experimental)experimental.push(key)}
 }
 return {features,experimental}
}
export function configuration(db,clock){
 db.exec(`CREATE TABLE IF NOT EXISTS bb_revisions(
  revision INTEGER PRIMARY KEY, actor TEXT, stamp INTEGER NOT NULL, config TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS bb_controls(
  id INTEGER PRIMARY KEY,actor TEXT NOT NULL,stamp INTEGER NOT NULL,action TEXT NOT NULL,previous TEXT,following TEXT);
  CREATE TABLE IF NOT EXISTS bb_presets(name TEXT PRIMARY KEY,config TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS bb_schedule(id TEXT PRIMARY KEY,at INTEGER NOT NULL,actor TEXT NOT NULL,base INTEGER NOT NULL,config TEXT NOT NULL,status TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS bb_optout(actor TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE);
  CREATE TABLE IF NOT EXISTS bb_managers(actor TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE);`)
 const run=(s,...p)=>db.prepare(s).run(...p),one=(s,...p)=>db.prepare(s).get(...p),all=(s,...p)=>db.prepare(s).all(...p)
 run('INSERT OR IGNORE INTO bb_revisions VALUES(1,NULL,?,?)',clock(),JSON.stringify(template()))
 const audit=(actor,action,before=null,after=null)=>run('INSERT INTO bb_controls(actor,stamp,action,previous,following) VALUES(?,?,?,?,?)',actor,clock(),action,JSON.stringify(before),JSON.stringify(after))
 // Read early pilot drafts without rewriting historical revisions.
 function decode(value){
  const c=JSON.parse(value)
  if(!Object.hasOwn(c,'services')){
   c.services=serviceDefaults()
   // Preserve deliberately customized access rules in existing revisions.
   if(c.mode!=='custom'){
    const updated=template(c.mode)
    for(const key of ['autoBumps','promotionDiscount','listingAnalytics'])c.flags[key]=updated.flags[key]
    for(const tier of ['PRO','BUSINESS'])if(!c.plans[tier].features.includes('autoBumps'))c.plans[tier].features.push('autoBumps')
   }
  }
  c.flags.testQuotas??=template(c.mode==='custom'&&c.registration==='open'?'public':c.mode).flags.testQuotas
  return c
 }
 const current=()=>{const {revision,config}=one('SELECT revision,config FROM bb_revisions ORDER BY revision DESC LIMIT 1');return {revision,config:decode(config)}}
 const owner=id=>!!id&&id===process.env.BB_OWNER_ID
 const allowed=id=>!!one('SELECT 1 FROM accounts a JOIN members m ON m.id=a.id WHERE a.id=? AND a.admin=1 AND m.blocked=0',id)&&
   (owner(id)||!!one('SELECT 1 FROM bb_managers WHERE actor=?',id))
 function delegate(id,target,enabled){
  check(owner(id)&&allowed(id)&&typeof enabled==='boolean'&&target!==id,403)
  check(one('SELECT 1 FROM accounts WHERE id=? AND admin=1',target),404)
  const before=allowed(target)
  if(enabled)run('INSERT OR IGNORE INTO bb_managers VALUES(?)',target)
  else run('DELETE FROM bb_managers WHERE actor=?',target)
  audit(id,'delegate',{target,enabled:before},{target,enabled})
 }
 function validate(c){
  validateConfig(c)
  const prev=current().config
  const used=one("SELECT COUNT(*) n FROM bb_enrollments WHERE closed=1 AND kind='participant'").n
  const issued=one('SELECT COUNT(*) n FROM bb_founders').n
  invalid(c.beta.capacity>=used,'Уже занятые места')
  invalid(!issued||prev.beta.founderMax===c.beta.founderMax,'Число основателей фиксировано после первой выдачи')
  return c
 }
 function presetForMode(mode){
  const c=template(mode)
  const previous=current().config
  c.beta.founderMax=previous.beta.founderMax
  c.beta.capacity=previous.beta.capacity
  return c
 }
 function impact(from,to){
  const rows=all(`SELECT a.id actor,a.admin,s.tier,s.endsAt,s.state,
   f.number founder,e.closed=1 AND e.kind='participant' beta,o.actor IS NOT NULL optout
   FROM accounts a LEFT JOIN bb_subscriptions s ON s.actor=a.id
   LEFT JOIN bb_founders f ON f.actor=a.id AND f.revokedAt IS NULL
   LEFT JOIN bb_enrollments e ON e.actor=a.id LEFT JOIN bb_optout o ON o.actor=a.id`)
  const now=clock()
  const identify=(c,u)=>{
   const {features,experimental}=resolveFlags(c,u),p=c.plans[u.tier]
   return JSON.stringify([features,experimental,p.devices,p.historyDays,p.staff,
     ...['Listings','Photos','Videos'].map(n=>features.includes('limit'+n)?p[n.toLowerCase()]:null),
     features.includes('planPage')?[c.prices,...tierKeys.map(k=>[c.plans[k].month,c.plans[k].year])]:null,
     features.includes('freeBumps')?(features.includes('testQuotas')?c.beta.bumps:p.bumps):null,
     features.includes('freePromotion')?c.beta.promotions:null,
     features.includes('promotionDiscount')?p.discount:null,c.services.promotedPercent,
     features.includes('freeBumps')?c.services.bumpIntervalHours:null,
     features.includes('freePromotion')?c.services.durations:null,u.admin?c.services.testMode:null])
  }
  return rows.filter(u=>{
   if(!['TRIAL','ACTIVE','CANCELLED'].includes(u.state)||u.endsAt!==null&&u.endsAt<=now)u.tier='FREE'
   return identify(from,u)!==identify(to,u)
  }).length
 }
 function prepare(input){
  let c
  if(input.restore!=null){
   const row=one('SELECT config FROM bb_revisions WHERE revision=?',input.restore)
   check(row,404);c=decode(row.config)
  }else if(input.preset){
   const row=one('SELECT config FROM bb_presets WHERE name=?',input.preset)
   check(row,404);c=decode(row.config)
  }else if(input.mode)c=presetForMode(input.mode)
  else c={...input.config,mode:'custom'}
  validate(c)
  const {revision,config:before}=current()
  check(input.revision===revision,409,'Настройки изменились. Обновите данные.')
  const changed=Object.keys(c.flags).filter(k=>dataHash(before.flags[k])!==dataHash(c.flags[k]))
  const changedValues=[]
  function diff(a,b,prefix){
   for(const k of Object.keys(b)){
    if(typeof b[k]==='object'&&!Array.isArray(b[k]))diff(a[k],b[k],prefix+k+'.')
    else if(dataHash(a[k])!==dataHash(b[k]))changedValues.push({field:prefix+k,from:a[k],to:b[k]})
   }
  }
  diff(before,c,'')
  const affected=impact(before,c)
  const at=input.at??null
  invalid(at===null||int(at,clock()+1000,8640000000000000),'Дата переключения')
  return {config:c,revision,at,changed,changedValues,affected,confirmation:dataHash([revision,c,at,affected])}
 }
 function apply(actor,c,revision){
  const old=current()
  check(old.revision===revision,409)
  run('INSERT INTO bb_revisions VALUES(?,?,?,?)',revision+1,actor,clock(),JSON.stringify(c))
  audit(actor,'config',old.config,c)
  return revision+1
 }
 function confirm(actor,input){
  const p=prepare(input)
  check(input.confirmation===p.confirmation&&input.confirm===true,409,'Сначала проверьте последствия изменений.')
  if(!p.at)return apply(actor,p.config,p.revision)
  const id=randomUUID()
  run('INSERT INTO bb_schedule VALUES(?,?,?,?,?,?)',id,p.at,actor,p.revision,JSON.stringify(p.config),'pending')
  audit(actor,'schedule',null,{id,at:p.at,config:p.config})
  return p.revision
 }
 function due(){
  for(const row of all("SELECT * FROM bb_schedule WHERE status='pending' AND at<=? ORDER BY at,id",clock())){
   const c=decode(row.config)
   let status='conflict'
   if(allowed(row.actor)&&row.base===current().revision){
    let valid=false
    try{validate(c);valid=true}catch(e){if(!e.status)throw e}
    if(valid){apply(row.actor,c,row.base);status='applied'}
   }
   run('UPDATE bb_schedule SET status=? WHERE id=?',status,row.id)
   audit(row.actor,'schedule.'+status,{id:row.id,status:'pending'},{id:row.id,status})
  }
 }
 function preset(actor,name,config){
  invalid(typeof name==='string'&&name.trim().length>0&&name.length<=60,'Название набора')
  const c=validate({...config,mode:'custom'})
  check(!one('SELECT 1 FROM bb_presets WHERE name=?',name.trim()),409,'Название занято.')
  run('INSERT INTO bb_presets VALUES(?,?)',name.trim(),JSON.stringify(c))
  audit(actor,'preset',null,{name,config:c})
 }
 function cancel(actor,id){
  const r=run("UPDATE bb_schedule SET status='cancelled' WHERE id=? AND status='pending'",id)
  check(r.changes,409);audit(actor,'schedule.cancelled',{id,status:'pending'},{id,status:'cancelled'})
 }
 const info=()=>({...current(),flags,templates:Object.fromEntries(modes.map(m=>[m,presetForMode(m)])),
  presets:all('SELECT * FROM bb_presets ORDER BY name').map(r=>({...r,config:decode(r.config)})),
  schedule:all('SELECT id,at,status,actor,base FROM bb_schedule ORDER BY at DESC LIMIT 50'),
  history:all("SELECT * FROM bb_controls WHERE action!='view' ORDER BY id DESC LIMIT 100").map(r=>({...r,previous:JSON.parse(r.previous),following:JSON.parse(r.following)})),
  revisions:all('SELECT revision,actor,stamp FROM bb_revisions ORDER BY revision DESC LIMIT 100')})
 return {allowed,owner,delegate,audit,prepare,confirm,current,due,preset,cancel,info}
}
