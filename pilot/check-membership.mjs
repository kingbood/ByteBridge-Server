import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {membership} from './membership.mjs'
import {billingJournal} from './billing-journal.mjs'
import {template,validateConfig} from './subscription-policy.mjs'

const day=86400000,start=Date.UTC(2028,0,31,9,25)
const migration=readFileSync(new URL('../drizzle/0005_membership.sql',import.meta.url),'utf8')
function config(){
  return {
    registration:'invite',mode:'closed',beta:{capacity:100,days:90,founderMax:100,founderDiscount:30,trialDays:14,bumps:5,promotions:2},
    flags:Object.fromEntries(['freeBumps','freePromotion','founderAuto','founderProgram','trialPro','betaPro','promoCodes'].map(k=>[k,{mode:'all'}])),
    plans:{
      FREE:{month:0,year:0,devices:0,bumps:0},
      PRO:{month:39900,year:399000,devices:3,bumps:5},
      BUSINESS:{month:99000,year:990000,devices:10,bumps:20}
    }
  }
}

function setup(t,path=':memory:'){
  const db=new DatabaseSync(path),cfg=config()
  db.exec('PRAGMA foreign_keys=ON;PRAGMA journal_mode=WAL;PRAGMA busy_timeout=20000;')
  const insert=(id,admin=0)=>db.prepare('INSERT INTO accounts VALUES(?,?,?)').run(id,id,admin)
  db.exec(migration)
  db.exec('CREATE TABLE accounts(id TEXT PRIMARY KEY, login TEXT, admin INTEGER)')
  insert('admin',1)
  let time=start
  t.after(()=>db.close())
  return {db,cfg,insert,advance:ms=>time+=ms,m:membership(db,()=>time,()=>cfg)}
}
const slot=n=>n.toString(16).padStart(32,'0')
const rejected=(fn,status=409)=>assert.throws(fn,e=>e.status===status)
const storage=(db,sql)=>db.prepare(sql).get()
function compete(path,index,signal){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{path,index,signal}})
    worker.on('error',reject)
    worker.on('exit',code=>{if(code!==0)reject(Error('worker '+code))})
    worker.on('message',message=>{if(message==='ready')resolve(new Promise((done,fail)=>{
      worker.once('message',done)
      worker.on('error',fail)
    }))})
  })
}
if(!isMainThread){
  const {path,index,signal}=workerData
  const db=new DatabaseSync(path)
  db.exec('PRAGMA foreign_keys=ON;PRAGMA busy_timeout=20000')
  const m=membership(db,()=>start,config)
  const shared=new Int32Array(signal)
  parentPort.postMessage('ready')
  if(Atomics.add(shared,0,1)<3)Atomics.wait(shared,1,0,30000)
  else {Atomics.store(shared,1,1);Atomics.notify(shared,1)}
  const counts={joined:0,full:0,consumed:0,activated:0}
  const run=fn=>{try{return fn()}catch(err){if(err.status!==409)throw err}}
  for(let n=0;n<30;n++){
    if(run(()=>m.admit('u'+(index*30+n))))counts.joined++
    else counts.full++
    if(n===0&&run(()=>m.consume('owner','bumps','same'))?.applied)counts.consumed++
    if(run(()=>m.consume('owner','bumps','other-'+index+'-'+n))?.applied)counts.consumed++
    if(n===0&&run(()=>m.activate('owner',slot(index))))counts.activated++
  }
  db.close()
  parentPort.postMessage(counts)
}else{
  test('existing seller follows and legacy users survive the additive migration and switches of all four modes',t=>{
    const db=new DatabaseSync(':memory:')
    t.after(()=>db.close())
    db.exec('PRAGMA foreign_keys=ON')
    db.exec(readFileSync(new URL('../drizzle/0004_subscriptions.sql',import.meta.url),'utf8'))
    db.exec(`CREATE TABLE accounts(id TEXT PRIMARY KEY, login TEXT, admin INTEGER);
      INSERT INTO accounts VALUES('old','legacy',0),('admin','admin',1),('new','public',0);
      INSERT INTO subscriptions VALUES('old','admin',1234)`)
    db.exec(migration)
    let cfg=validateConfig(template('closed'))
    const m=membership(db,()=>start,()=>cfg)
    assert.equal(m.current('old').tier,'FREE')
    assert.equal(m.betaStats().used,0)
    m.admit('old')
    assert.equal(m.quote('old','PRO','year').total,279300)
    for(const mode of ['public','release','custom','closed']){
      cfg=validateConfig(template(mode))
      if(mode==='public')assert.equal(m.admit('new').endsAt,start+14*day)
      assert.equal(m.current('old').endsAt,start+90*day)
      assert.equal(m.current('old').founder.number,1)
      assert.equal(m.current('new').founder,null)
    }
    assert.equal(storage(db,"SELECT created FROM subscriptions WHERE subscriber='old'").created,1234)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  })
  test('100 unique closed-beta admissions under simultaneous writers, permanent numbers and quota contention',async t=>{
    const dir=mkdtempSync(join(tmpdir(),'bb-sub-test-')),path=join(dir,'db.sqlite')
    const {db,m,insert}=setup(t,path)
    t.after(()=>rmSync(dir,{recursive:true,force:true}))
    insert('owner')
    m.admin('admin','owner','grant',{tier:'PRO',lifetime:true})
    for(let i=0;i<120;i++)insert('u'+i)
    for(const kind of ['test','technical','bot']){
      insert(kind);m.admit(kind,{kind});assert.equal(m.current(kind).founder,null)
    }
    m.admit('admin')
    assert.equal(m.betaStats().used,0)
    const signal=new SharedArrayBuffer(8)
    const res=await Promise.all([0,1,2,3].map(i=>compete(path,i,signal)))
    for(const [key,n] of Object.entries({joined:100,full:20,consumed:5,activated:3}))
      assert.equal(res.reduce((sum,r)=>sum+r[key],0),n,key)
    assert.equal(m.betaStats().remaining,0)
    const list=m.founders()
    assert.deepEqual(list.map(r=>r.number),Array.from({length:100},(_,i)=>i+1))
    assert.equal(new Set(list.map(r=>r.actor)).size,100)
    for(const {actor} of list){
      const sub=m.admit(actor)
      assert.equal(sub.tier,'PRO')
      assert.equal(sub.endsAt,start+90*day)
      assert.equal(sub.founder.discount,30)
    }
    assert.equal(m.stats().trial,100)
    insert('denied')
    rejected(()=>m.admit('denied'))
    db.prepare('DELETE FROM accounts WHERE id=?').run(list[0].actor)
    assert.equal(m.founders()[0].actor,null)
    assert.equal(m.betaStats().founderRemaining,0)
    assert.equal(m.betaStats().used,100)
    rejected(()=>m.admit('denied'))
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  })
  test('independent founder terms, suspension, cancelled access and no repeat trial',t=>{
    const {db,cfg,m,insert,advance}=setup(t)
    insert('a')
    assert.equal(m.current('a').tier,'FREE')
    db.exec('BEGIN IMMEDIATE')
    m.admit('a')
    db.exec('ROLLBACK')
    assert.equal(m.betaStats().used,0)
    const sub=m.admit('a')
    assert.equal(sub.founder.number,1)
    assert.equal(sub.endsAt,start+90*day)
    cfg.beta.founderDiscount=40
    cfg.beta.days=5
    cfg.flags.betaPro.mode='off'
    assert.equal(m.current('a').founder.discount,30)
    assert.equal(m.quote('a','PRO','month').total,27930)
    assert.equal(m.quote('a','PRO','year').total,279300)
    assert.equal(m.quote('a','BUSINESS','month').total,99000)
    cfg.plans.PRO.month=38999
    assert.equal(m.quote('a','PRO','month').total,27299)
    const act=(action,p)=>m.admin('admin','a',action,p)
    assert.equal(act('suspend').tier,'FREE')
    assert.equal(act('resume').state,'TRIAL')
    assert.equal(m.cancel('a').tier,'PRO')
    assert.equal(m.cancel('a').endsAt,sub.endsAt)
    assert.equal(m.history('a').filter(e=>e.action==='cancel'&&e.issuer==='a').length,1)
    advance(90*day-1)
    assert.equal(m.current('a').tier,'PRO')
    advance(1)
    const expired=m.admit('a')
    assert.deepEqual([expired.tier,expired.state,expired.founder.discount],['FREE','EXPIRED',30])
    rejected(()=>act('trial',{tier:'PRO',days:1}))
    rejected(()=>m.admin('a','a','grant',{tier:'BUSINESS',lifetime:true}),403)
    assert.equal(act('personalDiscount',{discount:50}).personalDiscount,50)
    assert.equal(m.quote('a','PRO','month').total,19500)
    assert.equal(m.quote('a','BUSINESS','month').discount,0)
    assert.equal(act('extend',{days:10}).tier,'PRO')
    assert.equal(act('extend',{days:10}).endsAt,start+110*day)
    assert.equal(act('revoke').tier,'FREE')
    assert.equal(act('grant',{tier:'BUSINESS',lifetime:true}).endsAt,null)
    advance(1000*day)
    assert.equal(m.current('a').tier,'BUSINESS')
    assert.equal(m.current('a').founder.number,1)
    assert.equal(act('founderRevoke',{reason:'Проверено'}).founder,null)
    rejected(()=>act('founderGrant'))
    assert.equal(act('founderRestore',{reason:'Исправление'}).founder.number,1)
    assert.equal(m.history('a')[0].issuer,'admin')
    assert.equal(m.history('a')[0].reason,'Исправление')
    assert.equal(m.history('a').filter(x=>x.action==='trial').length,1)
    assert.equal(storage(db,'SELECT count(*) n FROM bb_orders').n,0)
  })

  test('monthly allowance, idempotency, disabled features and retained devices',t=>{
    const {db,cfg,m,insert,advance}=setup(t)
    insert('a');m.admit('a')
    for(let i=1;i<=3;i++)m.activate('a',slot(i))
    assert.equal(m.activate('a',slot(1)).length,3)
    rejected(()=>m.activate('a',slot(4)))
    rejected(()=>m.activate('a','forged'),400)
    assert.equal(m.quota('a').devices.remaining,0)
    assert.equal(m.consume('a','bumps','one').applied,true)
    assert.equal(m.consume('a','bumps','one').applied,false)
    assert.equal(m.quota('a').bumps.used,1)
    cfg.flags.freePromotion.mode='off'
    rejected(()=>m.consume('a','promotions','promo'))
    cfg.flags.freePromotion.mode='all'
    db.exec('BEGIN IMMEDIATE')
    m.consume('a','promotions','promo')
    db.exec('ROLLBACK')
    assert.equal(m.consume('a','promotions','promo').applied,true)
    assert.equal(m.quota('a').endsAt,Date.UTC(2028,1,29,9,25))
    advance(29*day)
    assert.equal(m.quota('a').bumps.used,0)
    assert.equal(m.quota('a').endsAt,Date.UTC(2028,2,31,9,25))
    assert.equal(m.consume('a','bumps','one').applied,false)
    advance(61*day)
    assert.equal(m.devices('a').length,3)
    rejected(()=>m.touch('a',slot(1)),403)
    m.admin('admin','a','grant',{tier:'BUSINESS',days:30})
    assert.equal(m.touch('a',slot(1)).enabled,true)
    for(let i=4;i<=10;i++)m.activate('a',slot(i))
    rejected(()=>m.activate('a',slot(11)))
    m.admin('admin','a','deactivate',{id:slot(1)})
    rejected(()=>m.touch('a',slot(1)),403)
    m.admin('admin','a','grant',{tier:'PRO',endsAt:start+120*day})
    assert.equal(m.devices('a').filter(x=>x.enabled).length,3)
  })
  test('manual grant, opt-out from automatic program, open access and promo redemption',t=>{
    const {cfg,m,insert,advance}=setup(t)
    cfg.flags.founderAuto.mode='off'
    cfg.flags.betaPro.mode='off'
    insert('a');insert('b')
    assert.equal(m.admit('a').founder,null)
    assert.equal(m.current('a').tier,'FREE')
    cfg.flags.founderProgram.mode='off'
    rejected(()=>m.admin('admin','a','founderGrant'))
    cfg.flags.founderProgram.mode='all'
    cfg.flags.betaPro.mode='all'
    assert.equal(m.admin('admin','a','founderGrant').founder.number,1)
    assert.equal(m.current('a').tier,'PRO')
    cfg.registration='open';cfg.mode='public'
    const open=m.admit('b')
    assert.equal(open.founder,null)
    assert.equal(open.endsAt,start+14*day)
    assert.equal(m.admit('a').founder.number,1)
    m.admin('admin',null,'promoCreate',{tier:'PRO',code:'bonus',discount:40,maxUses:1,expiresAt:start+day})
    assert.equal(m.quote('a','PRO','month','BONUS').discount,40)
    assert.equal(m.promos()[0].used,0)
    assert.equal(m.redeem('a','bonus').discount,40)
    assert.equal(m.redeem('a','bOnUs').discount,40)
    assert.equal(m.promos()[0].used,1)
    rejected(()=>m.redeem('b','BONUS'))
    assert.equal(m.quote('a','PRO','month').discount,40)
    advance(day)
    assert.equal(m.quote('a','PRO','month').discount,30)
    m.admin('admin',null,'promoDisable',{code:'bonus'})
    assert.equal(m.promos()[0].disabled,1)
    cfg.flags.promoCodes.mode='off'
    rejected(()=>m.redeem('a','bonus'),403)
    assert.equal(m.quote('a','PRO','month').discount,30)
  })
  test('billing journal has no live path, idempotent confirmations and refunds require an existing exact order',t=>{
    const {db,insert,m}=setup(t)
    insert('a')
    const journal=billingJournal(db,()=>start)
    const settled={orderId:'local-1',eventId:'ok-1',kind:'settled',amount:39900,currency:'RUB'}
    const order={id:'local-1',actor:'a',kind:'subscription',tier:'PRO',period:'month',amount:39900}
    assert.equal(journal.paymentsEnabled,false)
    rejected(()=>journal.confirmTest(settled),404)
    journal.stageTest(order)
    rejected(()=>journal.confirmTest({...settled,amount:1}))
    assert.equal(journal.confirmTest(settled).applied,true)
    assert.equal(journal.confirmTest(settled).applied,false)
    rejected(()=>journal.confirmTest({...settled,eventId:'ok-2'}))
    assert.equal(journal.confirmTest({...settled,kind:'refunded',eventId:'ref-1'}).applied,true)
    assert.equal(m.current('a').tier,'FREE')
    assert.equal(storage(db,'SELECT count(*) n FROM bb_orders WHERE test=0').n,0)
    assert.equal(storage(db,'SELECT count(*) n FROM bb_payment_events').n,2)
  })
}
