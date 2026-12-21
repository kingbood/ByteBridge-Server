import {test} from 'node:test'
import assert from 'node:assert/strict'
import {handoff} from '../app/handoff.js'
test('installer fallback, app focus, explicit retry, hidden tab and OS callback',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const files=[],links=[]
  globalThis.window=new EventTarget()
  globalThis.document=Object.assign(new EventTarget(),{
    body:{appendChild(){}},
    createElement:()=>({remove(){},click(){if(this.download)files.push(this.download);else links.push(this.href)}})
  })
  const start=(action='auto')=>handoff(action,'bytebridge://order/gpu/id/key','/setup.exe','job.exe')
  const tick=()=>t.mock.timers.tick(3300)
  start()
  assert.deepEqual(links,['bytebridge://order/gpu/id/key'])
  assert.equal(files.length,0)
  tick()
  assert.equal(files.length,1)
  start()
  window.dispatchEvent(new Event('blur'))
  tick()
  assert.equal(files.length,1)
  start()
  start('open')
  tick()
  assert.equal(links.at(-1),'bytebridge://order/gpu/id/key')
  start()
  window.dispatchEvent(new Event('bb-connected'))
  tick()
  assert.equal(files.length,1)
  start()
  window.dispatchEvent(new Event('bb-updating'))
  tick()
  assert.equal(files.length,1)
  start('download')
  tick()
  assert.equal(files.length,2)
  start()
  document.hidden=true
  document.dispatchEvent(new Event('visibilitychange'))
  document.hidden=false
  tick()
  assert.equal(files.length,2)
  navigator.msLaunchUri=(_,ok)=>ok()
  start()
  navigator.msLaunchUri=(_,ok,fail)=>fail()
  start()
  tick()
  assert.deepEqual(files,Array(3).fill('job.exe'))
})

test('reopen a pending order and authenticate a profile request without consuming the result',async t=>{
  const {createHmac}=await import('node:crypto')
  const {receiveTesterResult,testerAnswered,clearAnswer}=await import('../app/tab-return.js')
  const id='bc'.repeat(16),key='ad'.repeat(32)
  const job={id,issued:Date.now(),kind:'gpu',key,buyer:true}
  const mac=tag=>createHmac('sha256',Buffer.from(key,'hex')).update(tag+id).digest('hex')
  const storage=new Map()
  const original='#orders/'+id
  globalThis.location={origin:'https://kingbood.github.io',hash:original}
  globalThis.window=Object.assign(new EventTarget(),{location})
  globalThis.window.top=window
  globalThis.document=new EventTarget()
  globalThis.localStorage={getItem:k=>k==='bytebridge.job.v1.'+id?JSON.stringify(job):null}
  globalThis.sessionStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
  t.mock.timers.enable({apis:['setTimeout']})
  let next,answer='#bb-profile/'+mac('bb-tab-v1/')
  const requests=[]
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    requests.push(options.headers['X-ByteBridge-Job'])
    return {status:200,headers:new Headers(),async text(){next();return answer}}
  })
  const poll=async()=>{
    const done=new Promise(resolve=>{next=resolve})
    t.mock.timers.tick(4100)
    await done
    await new Promise(resolve=>setImmediate(resolve))
  }
  receiveTesterResult()
  await poll()
  assert.equal(location.hash,original)
  assert.equal(testerAnswered(id),false)
  let updating
  window.addEventListener('bb-updating',e=>updating=e.detail)
  answer='#bb-updating'
  await poll()
  assert.equal(updating,id)
  assert.equal(testerAnswered(id),false)
  assert.equal(location.hash,original)
  answer='#bb-connect'
  await poll()
  assert.equal(testerAnswered(id),true)
  assert.equal(testerAnswered('ab'.repeat(16)),false)
  assert.equal(location.hash,original)
  clearAnswer()
  assert.equal(testerAnswered(id),false)
  answer='#bb-profile/'+mac('bb-profile-v1/')
  await poll()
  assert.equal(location.hash,'profile')
  assert.equal(sessionStorage.getItem('bb.return.tab.v1'),id)
  assert.deepEqual(requests,Array(4).fill(mac('bb-tab-v1/')))
})
