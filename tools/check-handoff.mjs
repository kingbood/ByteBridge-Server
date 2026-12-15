import {test} from 'node:test'
import assert from 'node:assert/strict'
import {handoff} from '../app/handoff.js'
test('installer fallback, app focus, explicit retry, hidden tab and OS callback',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const files=[],frames=[]
  globalThis.window=new EventTarget()
  globalThis.document=Object.assign(new EventTarget(),{
    body:{appendChild(el){if(el.src)frames.push(el.src)}},
    createElement:()=>({remove(){},click(){files.push(this.download)}})
  })
  const start=(action='auto')=>handoff(action,'bytebridge://order/gpu/id/key','/setup.exe','job.exe')
  const tick=()=>t.mock.timers.tick(3300)
  start()
  assert.deepEqual(frames,['bytebridge://order/gpu/id/key'])
  assert.equal(files.length,0)
  tick()
  assert.equal(files.length,1)
  start()
  window.dispatchEvent(new Event('blur'))
  tick()
  assert.equal(files.length,1)
  start()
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
