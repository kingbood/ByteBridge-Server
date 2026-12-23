import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {open} from './store.mjs'
import {operations} from './operations.mjs'
import {subscriptions} from './subscriptions.mjs'
import {billingJournal} from './billing-journal.mjs'
import {statistics} from './subscription-stats.mjs'

test('Aggregate counts respect consent, time windows, excluded roles, privacy and settlement status',t=>{
  const dir=mkdtempSync(join(tmpdir(),'bb-stats-'))
  const day=86400000,now=Date.UTC(2028,4,14,12),clock=()=>now
  const store=open(dir,clock)
  const {db}=store
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})})
  const run=(s,...args)=>db.prepare(s).run(...args)
  const ops=operations(store,join(dir,'empty'))
  const {service}=subscriptions(store)
  const stats=()=>statistics(db,clock)
  for(const id of ['seller','buyer','other','admin','technical']){
    run('INSERT INTO accounts(id,login,admin) VALUES(?,?,?)',id,id,+(id==='admin'))
    run("INSERT INTO members(id,name,role) VALUES(?,?,'member')",id,id)
    if(id!=='other')service.admit(id,{kind:id==='technical'?'technical':'participant'})
  }
  service.admin('admin','buyer','grant',{tier:'BUSINESS',lifetime:true})
  const noData=stats()
  assert.equal(noData.audience['Зарегистрировано пользователей'],3)
  assert.equal(noData.audience['Основателей'],2)
  assert.equal(noData.tester['Подтверждённые запуски за 30 дней'],null)
  assert.equal(noData.monetization['Пользователи FREE'],1)
  assert.equal(noData.monetization['Пользователи PRO'],1)
  assert.equal(noData.monetization['Пользователи BUSINESS'],1)
  assert.equal(noData.market['Просмотры объявлений'],null)
  for(const status of ['pending','waiting','used'])
    run('INSERT INTO bb_requests(id,contact,status) VALUES(?,?,?)',status,status,status)
  for(const id of ['seller','admin'])
    run('INSERT INTO bb_feedback(id,actor) VALUES(?,?)',id,id)
  for(const [id,n] of [['buyer',0],['buyer',4],['other',12],['seller',5],['admin',0],['technical',0],['other',31]])
    run("INSERT INTO activity VALUES(?,?,'login',?,?)",id+n,id,id,now-n*day)
  run("INSERT INTO lots(id,seller,state,data,created) VALUES('lot','seller','published','{}',?)",now)
  run("INSERT INTO lots(id,seller,state,data,created) VALUES('hidden','seller','draft','{}',?)",now)
  run("INSERT INTO questions(id,buyer,lot,body,created) VALUES('q','buyer','lot','private-message',?)",now)
  run('UPDATE members SET prefs=? WHERE id=?',JSON.stringify({fav:['lot','lot','hidden','missing']}),'buyer')
  run("INSERT INTO orders(id,buyer,lot,state,created) VALUES('o','buyer','lot','paid',?)",now)
  run("INSERT INTO order_passports(orderId,saleRef) VALUES('o','check')")
  const {market,audience}=stats()
  assert.equal(market['Активные объявления'],1)
  assert.equal(market['Сохранений активных объявлений в избранном'],1)
  assert.equal(market['Вопросы покупателей за 30 дней'],1)
  assert.equal(market['Паспорта заказов'],1)
  assert.equal(audience['Активны за 24 часа'],1)
  assert.equal(audience['Активны за 7 дней'],2)
  assert.equal(audience['Активны за 30 дней'],3)
  assert.equal(audience['Активны в разные дни за 30 дней'],1)
  assert.equal(audience['Заявок всего'],3)
  assert.equal(audience['В листе ожидания'],1)
  assert.equal(audience['Обращений о развитии'],1)
  run("INSERT INTO diagnostics VALUES('seller'),('technical')")
  for(const [job,actor,kind,stage] of [
    ['consented','seller','gpu','completed'],['failed','seller','ram','fault'],
    ['notstarted','seller','cpu',null],['excluded','technical','gpu','completed'],
    ['private','buyer','cpu','completed']
  ]){
    run('INSERT INTO jobs(id,actor,kind,claimed) VALUES(?,?,?,?)',job,actor,kind,now)
    ops.issued(actor,job)
    if(stage)run('INSERT INTO attestations(id,job,actor,stamp,payload) VALUES(?,?,?,?,?)',job,job,actor,now,
      JSON.stringify({summary:{state:stage,reason:'private-reason'}}))
  }
  const {tester}=stats()
  assert.equal(tester['Пользователи тестера за 30 дней'],1)
  assert.equal(tester['Подтверждённые запуски за 30 дней'],2)
  assert.equal(tester['Завершённые проверки за 30 дней'],1)
  assert.equal(tester['Получено незавершённых отчётов за 30 дней'],1)
  assert.equal(tester['GPU · запусков за 30 дней'],1)
  assert.equal(tester['CPU · запусков за 30 дней'],0)
  assert.equal(tester['MULTI-GPU'],null)
  assert.doesNotMatch(JSON.stringify(stats()),/private-message|private-reason|seller|buyer/)
  run("DELETE FROM diagnostics WHERE actor='seller'")
  assert.equal(stats().tester['Подтверждённые запуски за 30 дней'],null)
  const journal=billingJournal(db,clock)
  journal.stageTest({id:'trial',kind:'subscription',actor:'seller',tier:'PRO',period:'month',amount:39900})
  journal.confirmTest({orderId:'trial',eventId:'test',kind:'settled',currency:'RUB',amount:39900})
  assert.equal(stats().monetization['Общая выручка, коп.'],0)
  // Seed the isolated database to check future aggregate semantics, never call a payment API.
  run("INSERT INTO bb_orders VALUES('paid','seller','promotion',NULL,NULL,4900,'settled','RUB',0,?)",now)
  assert.equal(stats().monetization['Общая выручка, коп.'],0)
  run("INSERT INTO bb_payment_events VALUES('fixture','e1','paid','settled',4900,?)",now)
  assert.equal(stats().monetization['Общая выручка, коп.'],4900)
  run("INSERT INTO bb_payment_events VALUES('fixture','e2','paid','refunded',4900,?)",now)
  assert.equal(stats().monetization['Общая выручка, коп.'],0)
})
