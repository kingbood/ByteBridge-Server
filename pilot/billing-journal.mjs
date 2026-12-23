// No payment adapter and no HTTP entry point. Test receipts are permanently
// marked and have no authority to change access, quota, balances or revenue.
export function billingJournal(db,clock){
  const read=(sql,...args)=>db.prepare(sql).get(...args)
  const run=(sql,...args)=>db.prepare(sql).run(...args)
  function check(condition,status=409){
    if(!condition)throw Object.assign(Error('Операция недоступна.'),{status})
  }
  const id=value=>typeof value==='string'&&/^[\w.:-]{1,128}$/.test(value)
  const money=value=>Number.isSafeInteger(value)&&value>=0
  function stageTest({id:key,actor,kind,amount,tier=null,period=null}){
    check(id(key)&&money(amount)&&read('SELECT id FROM accounts WHERE id=?',actor),400)
    const service=['bump','promotion'].includes(kind)
    check(service?tier===null&&period===null:
      ['subscription','renewal','change'].includes(kind)&&['PRO','BUSINESS'].includes(tier)&&['month','year'].includes(period),400)
    check(run(`INSERT INTO bb_orders(id,actor,kind,tier,period,amount,state,test,created)
      VALUES(?,?,?,?,?,?,'pending',1,?) ON CONFLICT(id) DO NOTHING`,key,actor,kind,tier,period,amount,clock()).changes)
  }
  function confirmTest({orderId,eventId,kind,amount,currency}){
    check(id(orderId)&&id(eventId)&&money(amount)&&currency==='RUB'&&['settled','cancelled','refunded'].includes(kind),400)
    const nested=db.isTransaction
    db.exec(nested?'SAVEPOINT bb_test_receipt':'BEGIN IMMEDIATE')
    try{
      const order=read('SELECT * FROM bb_orders WHERE id=? AND test=1',orderId)
      check(order,404)
      check(amount===order.amount&&currency===order.currency)
      const event=read("SELECT * FROM bb_payment_events WHERE provider='local-test' AND eventId=?",eventId)
      if(event)check(event.orderId===orderId&&event.kind===kind&&event.amount===amount)
      else{
        const prior=kind==='refunded'?'settled':'pending'
        check(run('UPDATE bb_orders SET state=? WHERE id=? AND state=? AND test=1',kind,orderId,prior).changes)
        run(`INSERT INTO bb_payment_events(provider,eventId,orderId,kind,amount,created)
          VALUES('local-test',?,?,?,?,?)`,eventId,orderId,kind,amount,clock())
      }
      db.exec(nested?'RELEASE bb_test_receipt':'COMMIT')
      return {applied:!event}
    }catch(error){
      db.exec(nested?'ROLLBACK TO bb_test_receipt; RELEASE bb_test_receipt':'ROLLBACK')
      throw error
    }
  }
  return Object.freeze({paymentsEnabled:false,stageTest,confirmTest})
}
