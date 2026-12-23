import {randomUUID} from 'node:crypto'
import {hash,requireThat as check} from './ledger.mjs'
import {configuration,resolveFlags} from './subscription-policy.mjs'
import {testerPortal} from './tester-subscriptions.mjs'
import {membership} from './membership.mjs'
import {statistics,monthly,setCosts} from './subscription-stats.mjs'
import {promotionService} from './promotion-service.mjs'
import {promotedFeed} from './promoted-feed.mjs'
import {listingLimits} from './listing-limits.mjs'

export const publicPlans=c=>Object.fromEntries(Object.entries(c.plans).map(([name,p])=>
 [name,{...p,features:p.features.filter(k=>c.flags[k]?.mode!=='off'),annualSavings:Math.max(0,p.month*12-p.year)}]))

const text=(s,n,min=0)=>{check(typeof s==='string'&&s.trim().length>=min&&s.length<=n,400,'Проверьте длину поля.');return s.trim()}
export function subscriptions(store){
 const {db,clock}=store
 const run=(s,...p)=>db.prepare(s).run(...p),one=(s,...p)=>db.prepare(s).get(...p),all=(s,...p)=>db.prepare(s).all(...p)
 const ctl=configuration(db,clock)
 db.exec(`CREATE TABLE IF NOT EXISTS bb_requests(id TEXT PRIMARY KEY,contact TEXT NOT NULL COLLATE NOCASE UNIQUE,note TEXT,createdAt INTEGER,status TEXT,invitation TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS bb_invite_kind(code TEXT PRIMARY KEY,kind TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS bb_feedback(id TEXT PRIMARY KEY,actor TEXT REFERENCES accounts(id) ON DELETE CASCADE,kind TEXT,text TEXT,createdAt INTEGER,status TEXT,reply TEXT,report TEXT);
 CREATE TABLE IF NOT EXISTS bb_feedback_links(duplicate TEXT PRIMARY KEY REFERENCES bb_feedback(id) ON DELETE CASCADE,
 original TEXT NOT NULL REFERENCES bb_feedback(id) ON DELETE CASCADE,CHECK(duplicate<>original));`)
 const service=membership(db,clock,actor=>{
  const c=ctl.current().config
  if(!actor)return c
  const allowed=rights(actor).features
  for(const [key,r] of Object.entries(c.flags))if(!allowed.includes(key))r.mode='off'
  // During closed beta an admitted participant can use the ready professional
  // tools on the beta device allowance even after the initial grant expires.
  const sub=service.current(actor)
  if(c.registration==='invite'&&sub.beta&&sub.tier==='FREE'&&sub.state!=='SUSPENDED')
   c.plans.FREE.devices=c.plans.PRO.devices
  return c
 })
 function rights(actor,activated){
  const {revision,config}=ctl.current()
  const profile=service.current(actor)
  const optout=!!one('SELECT actor FROM bb_optout WHERE actor=?',actor)
  const admin=!!one('SELECT admin FROM accounts WHERE id=?',actor)?.admin
  return {...profile,actor,optout,revision,...resolveFlags(config,{...profile,actor,optout,admin,activated})}
 }
 const portal=testerPortal(store,service,rights)
 const promotions=promotionService({db,clock,service,ctl,rights})
 const feed=promotedFeed({db,clock,share:()=>ctl.current().config.services.promotedPercent,
  validate:(row,d)=>(!d.hardwareCheck||store.authority.validListing(row.id,d))&&
   (!d.laptopReport||store.authority.validNotebook(row.seller,row.id,d))})
 const limits=listingLimits({db,clock,ctl,rights})
 function registration(){return ctl.current().config.registration==='invite'}
 function enroll(actor,invite){
  const digest=hash(invite||'')
  const kind=one('DELETE FROM bb_invite_kind WHERE code=? RETURNING kind',digest)?.kind
  run("UPDATE bb_requests SET status='used',invitation=NULL,contact='used-'||id,note='' WHERE invitation=?",digest)
  return service.admit(actor,{kind:kind||'participant'})
 }
 function visible(actor){
  return rights(actor).features.includes('badges')
 }
 function publicInfo(enabled){
  const {config:c,revision}=ctl.current()
  const seats=service.betaStats(c),{features}=resolveFlags(c)
  return {...seats,mode:c.mode,registration:c.registration,registrationEnabled:enabled,revision,features,
   founderOpen:c.registration==='invite'&&features.includes('founderProgram')&&features.includes('founderAuto')&&seats.founderRemaining>0,
   autoPro:features.includes('betaPro'),plans:features.includes('planPage')?publicPlans(c):null,prices:c.prices,durations:c.services.durations,
   payments:false,businessApplication:c.businessApplication}
 }
 function apply(b,enabled){
  const contact=text(b.contact,160,3),note=text(b.note??'',1000)
  const info=publicInfo(enabled)
  check(info.registration==='invite'&&enabled,403,'Приём заявок временно закрыт.')
  const waiting=info.remaining===0
  run('INSERT OR IGNORE INTO bb_requests(id,contact,note,createdAt,status) VALUES(?,?,?,?,?)',randomUUID(),contact,note,clock(),waiting?'waiting':'pending')
  return {ok:true,waiting}
 }
 function detail(actor){
  const c=ctl.current().config
  const sub=rights(actor)
  const additionalFounders=sub.features.includes('badges')?Object.fromEntries(all('SELECT actor,number FROM bb_founders WHERE revokedAt IS NULL AND actor IS NOT NULL').map(f=>[f.actor,f.number])):{}
  const offers=Object.fromEntries(['PRO','BUSINESS'].map(tier=>{
   const month=service.quote(actor,tier,'month')
   const year=service.quote(actor,tier,'year').total
   return [tier,{month:month.total,year,annualSavings:Math.max(0,month.total*12-year),discount:month.discount}]
  }))
  const feedback=sub.features.includes('feedback')?all(`SELECT f.id,f.kind,f.text,f.createdAt,
   coalesce(o.status,f.status) status,CASE WHEN o.id IS NULL THEN f.reply ELSE o.reply END reply,l.duplicate IS NOT NULL merged
   FROM bb_feedback f LEFT JOIN bb_feedback_links l ON l.duplicate=f.id LEFT JOIN bb_feedback o ON o.id=l.original
   WHERE f.actor=? OR (l.duplicate IS NULL AND f.kind='idea' AND f.status IN ('planned','development','done'))
   ORDER BY f.createdAt DESC LIMIT 100`,actor):[]
  const {media,listings}=limits.usage(actor)
  return {...sub,devices:service.devices(actor),usage:{...service.quota(actor),listings},media,services:promotions.summary(actor),
   prices:c.prices,plans:sub.features.includes('planPage')?publicPlans(c):null,offers,offer:offers.PRO,additionalFounders,feedback,founderMax:c.beta.founderMax,payments:false,businessApplication:c.businessApplication}
 }
 function actions(id,b){
  const {action,target,params={}}=b
  check(ctl.allowed(id),403,'Нет полномочий управления монетизацией.')
  check(typeof action==='string'&&params&&typeof params==='object'&&!Array.isArray(params))
  if(action==='preview')return ctl.prepare(b)
  if(action==='service')return promotions.admin(id,b)
  if(action==='applyConfig')return {revision:ctl.confirm(id,b)}
  if(action==='savePreset'){ctl.preset(id,b.name,b.config);return {ok:true}}
  if(action==='cancelSchedule'){ctl.cancel(id,b.id);return {ok:true}}
  if(action==='delegate'){ctl.delegate(id,target,b.enabled);return {ok:true}}
  if(action==='costs'){
   const before=monthly(db,clock),after=setCosts(db,clock,params)
   ctl.audit(id,'costs',before,after)
   return after
  }
  if(action==='view'){
   const query=text(b.query||'',80)
   const users=all(`SELECT a.id,a.login,a.admin,m.name,m.blocked FROM accounts a JOIN members m ON m.id=a.id
    WHERE instr(lower(a.login),lower(?)) OR instr(lower(m.name),lower(?)) OR a.id=? ORDER BY a.login LIMIT 120`,query,query,query)
    .map(row=>({...row,manager:ctl.allowed(row.id),...service.current(row.id)}))
   const person=target&&one('SELECT id,login FROM accounts WHERE id=?',target)
   ctl.audit(id,'view',null,{target:person?.id??null})
   return {...ctl.info(),owner:ctl.owner(id),users,
    person:person?{...person,...service.current(target),devices:service.devices(target),usage:service.quota(target),history:service.history(target)}:null,
    founders:service.founders(),stats:service.stats(),beta:service.betaStats(),promos:service.promos(),timeline:service.history(),
    metrics:statistics(db,clock),monthly:monthly(db,clock),payments:false,services:promotions.adminStats(),traffic:feed.summary(),
    listings:all("SELECT l.id,l.seller,json_extract(l.data,'$.name') name,a.login FROM lots l JOIN accounts a ON a.id=l.seller JOIN members m ON m.id=l.seller WHERE l.state='published' AND m.blocked=0 AND (? IS NULL OR l.seller=?) ORDER BY l.created DESC LIMIT 200",person?.id??null,person?.id??null),
    requests:all("SELECT id,contact,note,status,createdAt FROM bb_requests WHERE status NOT IN ('used','rejected') ORDER BY createdAt LIMIT 200"),
    feedback:all('SELECT id,actor,text,kind,createdAt,status,reply,(report IS NOT NULL) AS attached,original FROM bb_feedback LEFT JOIN bb_feedback_links ON duplicate=id ORDER BY createdAt DESC LIMIT 100')}
  }
  if(action==='approve'||action==='reject'||action==='invite'){
   const req=action==='invite'?null:one('SELECT id,status,invitation FROM bb_requests WHERE id=?',b.id)
   check(action==='invite'||req&&['pending','waiting','approved'].includes(req.status),404)
   if(req?.invitation)run('DELETE FROM invites WHERE code=?',req.invitation)
   const kind=action==='invite'?b.kind:'participant'
   check(['participant','test','bot','technical'].includes(kind))
   if(action==='reject'){
    run("UPDATE bb_requests SET status='rejected',contact='rejected-'||id,note='',invitation=NULL WHERE id=?",b.id)
    ctl.audit(id,'reject',{id:req.id,status:req.status},{status:'rejected'});return {ok:true}
   }
   if(registration()&&kind==='participant')check(service.betaStats().remaining>0,409,'Места закончились.')
   const invite=store.invite(false),digest=hash(invite)
   if(req)run("UPDATE bb_requests SET status='approved',invitation=? WHERE id=?",digest,b.id)
   if(kind!=='participant')run('INSERT INTO bb_invite_kind VALUES(?,?)',digest,kind)
   ctl.audit(id,action,req?{id:req.id,status:req.status}:null,{kind,request:req?.id,status:'approved'})
   return {invite}
  }
  if(action==='merge'){
   const before=one('SELECT original FROM bb_feedback_links WHERE duplicate=?',b.id)
   check(one("SELECT id FROM bb_feedback WHERE id=? AND kind='idea'",b.id),404)
   if(b.original===null){
    check(before,409)
    run('DELETE FROM bb_feedback_links WHERE duplicate=?',b.id)
   }else{
    check(!before&&typeof b.original==='string'&&b.id!==b.original&&
     one("SELECT id FROM bb_feedback WHERE id=? AND kind='idea'",b.original)&&
     !one('SELECT 1 FROM bb_feedback_links WHERE original=? OR duplicate=?',b.id,b.original),409,'Выберите самостоятельное предложение.')
    run('INSERT INTO bb_feedback_links VALUES(?,?)',b.id,b.original)
   }
   ctl.audit(id,'merge',{id:b.id,original:before?.original??null},{id:b.id,original:b.original})
   return {ok:true}
  }
  if(action==='report'||action==='moderate'){
   const f=one('SELECT * FROM bb_feedback WHERE id=?',b.id)
   check(f,404)
   if(action==='report'){ctl.audit(id,'report',null,{id:b.id});return {report:JSON.parse(f.report)}}
   check(!one('SELECT 1 FROM bb_feedback_links WHERE duplicate=?',b.id),409,'Измените статус основного предложения.')
   const status=b.status,reply=text(b.reply||'',2000)
   check(['review','planned','development','done','rejected'].includes(status))
   run('UPDATE bb_feedback SET status=?,reply=? WHERE id=?',status,reply,b.id)
   ctl.audit(id,'moderate',{id:b.id,status:f.status,reply:f.reply},{status,reply});return {ok:true}
  }
  if(action==='admit'){
   check(typeof target==='string'&&registration(),400)
   return service.admit(target,{issuer:id})
  }
  if(action==='trial')check(rights(target).features.includes(params.tier==='PRO'?'trialPro':'trialBusiness'),403,'Пробный период выключен.')
  if(action==='deactivate')portal.revoke(target,params.id)
  return service.admin(id,target,action,params)
 }
 function web(action,actor,b){
  const id=actor.id
  switch(action){
   case 'admin':return actions(id,b)
   case 'me':return detail(id)
   case 'services':return promotions.detail(id,b.lot)
   case 'boost':return promotions.use(id,b)
   case 'schedule':return promotions.auto(id,b)
   case 'keep':return limits.keep(id,b.lots)
   case 'feed':return feed.feed(id,b)
   case 'events':return feed.events(id,b)
   case 'listingstats':{
    const report=feed.stats(id,b)
    // Keep service reports available independently of subsequent plan changes.
    if(!rights(id).features.includes('listingAnalytics')&&!one("SELECT id FROM bb_promotions WHERE actor=? AND lot=? LIMIT 1",id,b.lot))
     return {ok:true,basic:true,total:report.total,spend:report.spend,bumps:report.bumps}
    return report
   }
   case 'usage':return detail(id).usage
   case 'features':return rights(id)
   case 'confirm':return portal.confirm(id,b.userCode)
   case 'optout':
    check(typeof b.optout==='boolean')
    run(b.optout?'INSERT OR IGNORE INTO bb_optout VALUES(?)':'DELETE FROM bb_optout WHERE actor=?',id)
    return {ok:true}
   case 'feedback':{
    check(rights(id).features.includes('feedback'),403)
    check(['idea','bug'].includes(b.kind))
    const report=b.report===undefined?null:JSON.stringify(b.report)
    if(report!==null)check(b.consent===true&&b.report&&typeof b.report==='object'&&!Array.isArray(b.report)&&Buffer.byteLength(report)<=98304)
    run("INSERT INTO bb_feedback VALUES(?,?,?,?,?,'review','',?)",randomUUID(),id,b.kind,text(b.text,4000,3),clock(),report)
    return {ok:true}
   }
   case 'activate':return {devices:service.activate(id,b.deviceId,b.label)}
   case 'deactivate':service.deactivate(id,b.targetId);portal.revoke(id,b.targetId);return {ok:true}
   case 'redeem':return {ok:true,...service.redeem(id,b.code)}
   case 'quote':return service.quote(id,b.tier,b.period,b.code)
   case 'cancel':return service.cancel(id)
   default:check(false,404)
  }
 }
 function due(){limits.due();promotions.due()}
 return {ctl,service,portal,rights,registration,enroll,publicInfo,apply,web,visible,
  beforeMarket:limits.before,afterMarket:limits.discover,record:feed.record,due}
}
