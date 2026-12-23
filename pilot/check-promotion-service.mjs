import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {open} from './store.mjs'
import {subscriptions} from './subscriptions.mjs'
import {template,validateConfig} from './subscription-policy.mjs'
import {promotionService} from './promotion-service.mjs'

const minute=60000,hour=60*minute,day=24*hour
const start=Date.UTC(2028,0,31,8,55)
const denied=(fn,status=409)=>assert.throws(fn,{status})
function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'bb-promotions-'))
  let now=start
  const clock=()=>now
  const store=open(dir,clock)
  const {db}=store
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})})
  const run=(s,...args)=>db.prepare(s).run(...args)
  const one=(s,...args)=>db.prepare(s).get(...args)
  const {ctl,rights,service}=subscriptions(store)
  const api=promotionService({db,clock,service,ctl,rights})
  for(const id of ['owner','moderator','seller','business','free']){
    const admin=id==='owner'||id==='moderator'
    run('INSERT INTO accounts(id,login,admin) VALUES(?,?,?)',id,id,+admin)
    run("INSERT INTO members(id,name,role) VALUES(?,?,'member')",id,id)
    if(id==='seller')service.admit(id)
    for(let i=1;i<=8;i++)
      run("INSERT INTO lots(id,seller,state,data,created) VALUES(?,?,'published','{}',?)",id+i,id,now-day)
  }
  run("INSERT INTO bb_managers VALUES('owner')")
  service.admin('owner','business','grant',{tier:'BUSINESS',days:366})
  const configure=(patch,mode)=>{
    const {config,revision}=ctl.current()
    const c=mode?template(mode):config
    patch(c)
    const b={config:validateConfig(c),revision}
    ctl.confirm('owner',{...b,confirm:true,confirmation:ctl.prepare(b).confirmation})
  }
  return {api,ctl,service,clock,db,dir,run,one,configure,advance:ms=>now+=ms}
}
const promo=(lot,days,request)=>({lot,kind:'promotion',days,request})
const bump=(lot,request)=>({lot,kind:'bump',request})
const rule=(lot,weekdays=[1,2,3,4,5,6,7])=>({lot,status:'active',weekdays,time:'12:00',offset:180})

if(!isMainThread){
  const {dir,i,signal}=workerData
  const clock=()=>start
  const store=open(dir,clock)
  store.db.exec('PRAGMA busy_timeout=20000')
  const api=promotionService({db:store.db,clock,...subscriptions(store)})
  const shared=new Int32Array(signal)
  if(Atomics.add(shared,0,1)<2)Atomics.wait(shared,1,0,25000)
  else{Atomics.store(shared,1,1);Atomics.notify(shared,1)}
  let success=0
  try{
    api.use('seller',bump('seller1','same-operation'))
    try{
      api.use('seller',bump('seller'+(i+2),'distinct-'+i))
      success++
    }catch(error){if(error.status!==409)throw error}
  }finally{store.db.close()}
  parentPort.postMessage(success)
}else{

test('Quotes for all tiers are in kopecks, discounts are independent and extension retains a single campaign',t=>{
  const {api,configure,advance,one,clock}=setup(t)
  for(const [actor,prices] of [['seller',[4410,10800,22050]],['free',[4900,12000,24500]],['business',[3920,9600,19600]]]){
    const summary=api.summary(actor)
    assert.deepEqual(summary.quotes.map(q=>q.total),prices)
    assert.deepEqual(summary.quotes.map(q=>q.savingPercent),[0,18,29])
    assert.deepEqual(summary.quotes.map(q=>q.endsAt),[1,3,7].map(d=>start+d*day))
    assert.equal(summary.bump.price,2900)
  }
  const first=api.use('seller',{...promo('seller1',1,'p1'),discount:100,amount:0,durationHours:999,tier:'BUSINESS'})
  assert.equal(first.active.endsAt,start+day)
  assert.equal(first.history[0].total,4410)
  assert.equal(first.history[0].amount,0)
  assert.equal(first.history[0].source,'beta')
  assert.equal(first.usage.promotions.used,1)
  advance(hour)
  assert.equal(api.use('seller',promo('seller1',1,'p1')).usage.promotions.used,1)
  denied(()=>api.use('seller',promo('seller1',3,'p1')))
  assert.equal(first.quotes[1].startsAt,start+day)
  const extended=api.use('seller',promo('seller1',3,'p2'))
  assert.equal(extended.active.id,first.active.id)
  assert.equal(extended.active.endsAt,start+4*day)
  assert.equal(api.summary('seller').active.length,1)
  denied(()=>api.use('seller',promo('seller1',7,'p3')))
  assert.equal(api.adminStats().active,1)
  configure(c=>{c.services.durations[7]=144;c.prices.day7=20001;c.flags.promotionDiscount.mode='off'})
  assert.equal(api.detail('seller','seller1').quotes[2].total,20001)
  assert.equal(api.detail('seller','seller1').active.endsAt,start+4*day)
  const grant=promo('seller1',7,'owner-grant')
  api.admin('owner',grant)
  api.admin('owner',grant)
  const result=api.detail('seller','seller1')
  assert.equal(result.active.endsAt,start+10*day)
  assert.equal(result.usage.promotions.used,2)
  assert.equal(result.history[0].durationHours,144)
  assert.deepEqual(api.adminStats().popularity.map(q=>q.count),[1,1,1])
  assert.equal(one("SELECT count(*) n FROM bb_controls WHERE action='service.promotion'").n,1)
  advance(start+10*day-clock())
  assert.equal(api.detail('seller','seller1').active,null)
  assert.equal(api.summary('seller').active.length,0)
  api.admin('owner',promo('seller1',1,'new'))
  assert.notEqual(api.detail('seller','seller1').active.id,first.active.id)
  assert.equal(one('SELECT count(*) n FROM bb_orders').n,0)
})

test('Published ownership, moderation, roles, test mode and grant checks are server-side',t=>{
  const {api,configure,run,one}=setup(t)
  denied(()=>api.use('free',promo('seller1',1,'spoof')),404)
  denied(()=>api.use('seller',promo('seller1',2,'bad')),400)
  denied(()=>api.admin('moderator',promo('seller1',1,'bad')),403)
  denied(()=>api.admin('owner',{...promo('seller1',3,'bad'),target:'business'}),400)
  denied(()=>api.use('seller',{kind:'credit',target:'seller',count:999,request:'forged'}),400)
  for(const state of ['sold','reserved','draft','hidden','trash:published']){
    run("UPDATE lots SET state=? WHERE id='seller1'",state)
    denied(()=>api.use('seller',promo('seller1',3,state)))
    denied(()=>api.admin('owner',bump('seller1',state)))
  }
  run("UPDATE lots SET state='published' WHERE id='seller1'")
  run("UPDATE members SET blocked=1 WHERE id='seller'")
  denied(()=>api.admin('owner',promo('seller1',1,'blocked')),403)
  run("UPDATE members SET blocked=0 WHERE id='seller'")
  assert.equal(api.summary('seller').usage.promotions.used,0)
  // Administrative accounts normally receive beta group permissions.
  // Disable this allowance to isolate the independent test-mode path.
  configure(c=>{c.flags.testQuotas.mode='off'})
  denied(()=>api.use('owner',bump('owner1','no-test')))
  configure(c=>{c.services.testMode=true})
  denied(()=>api.use('free',{...promo('free1',1,'forged'),test:true}))
  denied(()=>api.use('moderator',bump('moderator1','nondelegated')))
  const testResult=api.use('owner',promo('owner1',7,'for-test'))
  assert.equal(testResult.controls.test,true)
  assert.equal(testResult.active.source,'test')
  assert.equal(testResult.history[0].amount,0)
  assert.equal(api.use('owner',bump('owner1','test-bump')).history[0].source,'test')
  denied(()=>api.use('owner',bump('owner1','too-soon')))
  assert.equal(one('SELECT count(*) n FROM bb_payment_events').n,0)
})

test('Manual lifting, cooldown, atomic rollback, quota priority, grants and renewal at a UTC calendar boundary',t=>{
  const {api,db,configure,run,one,advance,service}=setup(t)
  configure(c=>{c.beta.bumps=1})
  const credit={kind:'credit',target:'seller',count:2,request:'gift-2'}
  api.admin('owner',credit)
  api.admin('owner',credit)
  denied(()=>api.admin('owner',{...credit,count:4}))
  assert.equal(api.summary('seller').credits,2)
  db.exec("CREATE TRIGGER reject_bump BEFORE INSERT ON bb_bumps BEGIN SELECT RAISE(ABORT,'forced failure'); END")
  assert.throws(()=>api.use('seller',bump('seller1','retry')),/forced failure/)
  assert.equal(service.quota('seller').bumps.used,0)
  db.exec('DROP TRIGGER reject_bump')
  const result=api.use('seller',bump('seller1','retry'))
  assert.equal(result.bump.nextAt,start+day)
  assert.equal(result.usage.bumps.used,1)
  assert.equal(result.credits,2)
  assert.equal(api.use('seller',bump('seller1','retry')).credits,2)
  assert.equal(one("SELECT created FROM lots WHERE id='seller1'").created,start-day)
  assert.equal(one("SELECT created FROM bb_bumps WHERE lot='seller1'").created,start)
  denied(()=>api.use('seller',bump('seller1','too-fast')))
  denied(()=>api.admin('owner',bump('seller1','too-fast')))
  advance(day-1)
  denied(()=>api.use('seller',bump('seller1','still-fast')))
  advance(1)
  const extra=api.use('seller',bump('seller1','bonus'))
  assert.equal(extra.credits,1)
  assert.equal(extra.history[0].source,'credit')
  assert.equal(extra.usage.bumps.used,1)
  advance(28*day)
  const renewed=api.summary('seller')
  assert.equal(renewed.credits,0)
  assert.equal(renewed.usage.bumps.remaining,1)
  assert.equal(renewed.usage.startsAt,Date.UTC(2028,1,29,8,55))
  configure(c=>{c.services.bumpIntervalHours=12})
  assert.equal(api.use('seller',bump('seller1','new-period')).bump.nextAt,renewed.usage.startsAt+12*hour)
  denied(()=>api.use('seller',{...bump('seller2','exhausted'),confirm:true,amount:2900}))
  assert.equal(one('SELECT count(*) n FROM bb_orders').n,0)
  run("UPDATE lots SET state='sold' WHERE id='seller1'")
  assert.equal(api.detail('seller','seller1').history.length,3)
})

test('Recurring schedules use included lifts only, respect multiple weekdays, pauses and expiration',t=>{
  const {api,advance,configure,service}=setup(t)
  configure(c=>{c.beta.bumps=2})
  denied(()=>api.auto('free',rule('free1')))
  denied(()=>api.auto('seller',rule('seller1',[1,1])),400)
  denied(()=>api.auto('seller',{...rule('seller1'),time:'24:00'}),400)
  api.admin('owner',{kind:'credit',target:'seller',count:4,request:'gift'})
  const saved=api.auto('seller',rule('seller1',[1,3,7]))
  assert.equal(saved.auto.nextAt,start+5*minute)
  assert.equal(saved.auto.planned,13)
  assert.equal(api.due(),0)
  advance(5*minute)
  assert.equal(api.due(),1)
  assert.equal(api.due(),0)
  assert.equal(api.detail('seller','seller1').auto.nextAt,start+2*day+5*minute)
  assert.equal(api.auto('seller',{lot:'seller1',status:'paused'}).auto.nextAt,null)
  advance(2*day)
  assert.equal(api.due(),0)
  api.auto('seller',rule('seller1'))
  api.auto('seller',rule('seller2'))
  advance(day)
  assert.equal(api.due(),1)
  const overview=api.summary('seller')
  assert.equal(overview.schedules.filter(s=>s.status==='paused').length,2)
  assert.equal(overview.credits,4)
  assert.equal(overview.usage.bumps.remaining,0)
  assert.equal(overview.history.filter(e=>e.source==='auto').length,2)
  assert.equal(api.auto('seller',{lot:'seller2',status:'off'}).auto,null)
  service.admin('owner','business','grant',{tier:'BUSINESS',days:1})
  api.auto('business',rule('business1',[7]))
  advance(day)
  assert.equal(api.due(),0)
  const paused=api.detail('business','business1').auto
  assert.equal(paused.status,'paused')
  assert.deepEqual(paused.weekdays,[7])
  assert.equal(service.current('business').tier,'FREE')
  assert.equal(api.summary('business').history.length,0)
})

test('A missed slot is skipped and a manual lift updates the scheduled cooldown',t=>{
  const {api,advance,service}=setup(t)
  api.auto('seller',rule('seller1'))
  advance(11*minute)
  assert.equal(api.due(),0)
  assert.equal(service.quota('seller').bumps.used,0)
  const manual=api.use('seller',bump('seller1','manual'))
  assert.equal(manual.auto.nextAt,start+2*day+5*minute)
  advance(2*day-6*minute)
  assert.equal(api.due(),1)
  assert.equal(service.quota('seller').bumps.used,2)
})

test('Annual plan monthly allowance and explicit administrative actions never produce charges',t=>{
  const {api,service,configure,advance,one}=setup(t)
  configure(()=>{},'release')
  assert.equal(api.summary('free').usage.bumps.remaining,0)
  assert.equal(api.summary('seller').usage.bumps.remaining,5)
  assert.equal(api.summary('business').usage.bumps.remaining,20)
  assert.equal(api.summary('business').usage.promotions.remaining,0)
  api.use('business',bump('business1','first'))
  assert.equal(api.summary('business').usage.bumps.remaining,19)
  advance(29*day)
  assert.equal(api.summary('business').usage.bumps.remaining,20)
  api.admin('owner',promo('free1',3,'sample'))
  api.admin('owner',bump('free1','manual'))
  assert.equal(api.summary('free').active.length,1)
  assert.equal(service.quota('free').bumps.used,0)
  assert.equal(one('SELECT count(*) n FROM bb_orders').n,0)
})

test('Concurrent SQLite writers apply one retry and cannot overspend the final lift',async t=>{
  const {api,dir,configure,one}=setup(t)
  configure(c=>{c.beta.bumps=2})
  const signal=new SharedArrayBuffer(8)
  const attempts=await Promise.all([0,1,2].map(i=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{dir,i,signal}})
    worker.on('error',reject)
    worker.on('message',resolve)
    worker.on('exit',code=>{if(code)reject(Error('worker '+code))})
  })))
  assert.equal(attempts.reduce((sum,n)=>sum+n,0),1)
  assert.equal(one('SELECT count(*) n FROM bb_bumps').n,2)
  assert.equal(api.summary('seller').history.length,2)
  assert.equal(api.summary('seller').usage.bumps.remaining,0)
})
}
