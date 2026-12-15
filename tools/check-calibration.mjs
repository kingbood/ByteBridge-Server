import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {aggregate,weights,quantile} from '../app/calibration/stats.js'
import {references} from '../app/calibration/refs.js'
import {calibration} from '../pilot/calibration.mjs'
import {requireThat as check} from '../pilot/ledger.mjs'
test('source coverage, six weight sets, exclusion and median per unit',()=>{
 for(const [kind,w] of Object.entries(weights)){
  assert.equal(Object.values(w).reduce((a,b)=>a+b),100)
  assert(references.some(r=>r.kind===kind))
 }
 assert(references.every(r=>new URL(r.source).protocol==='https:'))
 assert.equal(quantile([1,5,7,9],.5),6)
 const rows=Array.from({length:50},(_,i)=>({key:'v1',kind:'gpu',unit:String(i),actor:i%7,temp:65,speed:30}))
 rows.push(...Array(70).fill({...rows[0],speed:32}),{...rows[2],unit:null},{...rows[2],unit:'x',speed:100})
 rows.push(...[1,2].map(job=>({...rows[3],unit:'z',reason:'ошибка',fault:'dxErrors',job})))
 const g=aggregate(rows)[0]
 assert.equal(g.n,49)
 assert.equal(g.speed.median,30)
 assert.equal(g.outliers.length,2)
 assert.equal(g.repeated,1)
 assert.equal(g.blocks.length,0)
 assert(aggregate(rows.map(r=>({...r,actor:1})))[0].blocks.length)
})
test('rules use a current snapshot, exact build and consent; no retroactive regrading',()=>{
 const db=new DatabaseSync(':memory:')
 db.exec('CREATE TABLE members(id TEXT,blocked INTEGER);CREATE TABLE attestations(job TEXT,actor TEXT,id TEXT,stamp INTEGER)')
 const reports=new Map(), admin={admin:1,id:'admin'}
 const c=calibration(db,{clock:()=>1000,read:id=>reports.get(id),audit:()=>{},pepper:'local',check})
 const view=()=>c.api(admin,{action:'list'})
 const sample=()=>({version:'0.8.0',identified:true,model:'RTX 4070',kind:'gpu',seconds:900,state:'completed',condition:{score:94},values:{dxFrames:600,dxActiveSec:30,dxFps:20,dxWidth:640,dxHeight:360,vramBufferMiB:128},peaks:{temp:65},facts:{'PCI ID':'VEN_10DE&DEV_1F06&SUBSYS_12345678',VBIOS:'A','OpenCL · драйвер':'X'}})
 for(let i=0;i<6;i++){
  const id='u'+i
  db.prepare('INSERT INTO members VALUES(?,0)').run(id)
  c.api({id},{action:'consent',enabled:true})
 }
 function add(i,version='0.9.2',ord=null){
  const job='job'+i,user='u'+(i%6),s=sample()
  c.issue(user,job,ord);c.claim(job,version);c.attach(job,s,false)
  db.prepare('INSERT INTO attestations VALUES(?,?,?,?)').run(job,user,job,i)
  reports.set(job,{unit:'private'+i,a:{summary:s,order:ord}})
  return s
 }
 for(let i=0;i<31;i++)add(i)
 const group=view().groups[0]
 assert.equal(group.n,31)
 const form={action:'approve',revision:0,key:group.key,digest:group.digest,minPercent:90,maxTemp:70,note:'bench A'}
 assert.throws(()=>c.api(admin,{...form,minPercent:101}))
 add(31)
 assert.throws(()=>c.api(admin,form))
 form.digest=view().groups[0].digest
 c.api(admin,form)
 assert.throws(()=>c.api(admin,form))
 assert(!reports.get('job1').a.summary.calibration)
 const s=add(32)
 assert.equal(s.calibration.percent,100)
 assert.equal(s.condition.score,94)
 assert(!add(33,'0.9.3').calibration)
 assert(!add(34,'0.9.2','buyer').calibration)
 assert.equal(view().groups.length,2)
 c.api(admin,{action:'retire',revision:1,key:group.key,note:'bench B'})
 assert(!add(35).calibration)
 assert.equal(s.calibration.revision,1)
 assert.equal(view().history.length,2)
 const n=view().groups[0].n
 c.api({id:'u0'},{action:'consent',enabled:false})
 c.api({id:'u0'},{action:'consent',enabled:true})
 assert(view().groups[0].n<n)
 assert(!JSON.stringify(view()).includes('private'))
 db.close()
})
