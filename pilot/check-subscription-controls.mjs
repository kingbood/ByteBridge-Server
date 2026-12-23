import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {open} from './store.mjs'
import {subscriptions} from './subscriptions.mjs'
import {operations} from './operations.mjs'

test('Delegation, preset conflicts, real seller limits, launch stages, invitation seats and rollback',t=>{
 const dir=mkdtempSync(join(tmpdir(),'bb-policy-'))
 let time=Date.now()
 const prev=process.env.BB_OWNER_ID
 process.env.BB_OWNER_ID='root'
 const store=open(dir,()=>time),{db}=store
 t.after(()=>{
  db.close();rmSync(dir,{recursive:true,force:true})
  if(prev===undefined)delete process.env.BB_OWNER_ID;else process.env.BB_OWNER_ID=prev
 })
 operations(store,join(dir,'empty'))
 const api=subscriptions(store)
 const admin=(action,data={},id='root')=>api.web('admin',{id},{action,...data})
 const bad=(op,status)=>assert.throws(op,e=>e.status===status)
 const run=(s,...p)=>db.prepare(s).run(...p)
 for(const id of ['root','manager','user','extra','technical']){
  const admin=['manager','root'].includes(id)
  run('INSERT INTO accounts(id,login,admin) VALUES(?,?,?)',id,id,+admin)
  run('INSERT INTO members(id,name,role) VALUES(?,?,?)',id,id,admin?'admin':'member')
 }
 const current=()=>api.ctl.current()
 const save=(data,id='root')=>{
  const input={...data,revision:current().revision}
  const preview=admin('preview',input,id)
  return admin('applyConfig',{...input,confirmation:preview.confirmation,confirm:true},id)
 }
 const edit=fn=>{const {config}=current();fn(config);save({config})}
 bad(()=>admin('view',{},'manager'),403)
 bad(()=>admin('delegate',{target:'user',enabled:true}),404)
 admin('delegate',{target:'manager',enabled:true})
 assert.equal(admin('view',{},'manager').owner,false)
 bad(()=>admin('delegate',{target:'root',enabled:false},'manager'),403)
 save({mode:'release',at:time+5000},'manager')
 admin('delegate',{target:'manager',enabled:false})
 time+=6000;api.ctl.due()
 assert.equal(current().revision,1)
 assert.equal(admin('view').schedule[0].status,'conflict')
 const config=current().config
 config.beta.capacity=1;config.beta.founderMax=1
 admin('savePreset',{name:'Tiny pilot',config})
 bad(()=>admin('savePreset',{name:'Tiny pilot',config}),409)
 save({preset:'Tiny pilot'})
 assert.equal(current().config.mode,'custom')
 api.service.admit('technical',{kind:'technical'})
 api.service.admit('root')
 assert.equal(api.publicInfo(true).used,0)
 admin('admit',{target:'user'})
 assert.equal(api.publicInfo(true).remaining,0)
 bad(()=>admin('admit',{target:'extra'}),409)
 assert.equal(api.apply({contact:'test@example.invalid'},true).waiting,true)
 assert.equal(api.service.current('user').founder.number,1)
 assert.equal(api.service.current('user').state,'TRIAL')
 bad(()=>edit(c=>{c.beta.capacity=2;c.beta.founderMax=2}),400)
 run("INSERT INTO lots(id,seller,state,data,created) VALUES('mine','user','published','{}',?)",time)
 run("INSERT INTO lots(id,seller,state,data,created) VALUES('extra','user','ready','{}',?)",time)
 const publish=()=>api.beforeMarket('user',{type:'publish',id:'  extra  ',tier:'BUSINESS',limit:999})
 publish()
 save({mode:'public'})
 assert.equal(api.registration(),false)
 const bumps=api.service.quota('extra').bumps.limit
 assert.equal(bumps,5)
 edit(c=>{c.prices.day1=5100})
 assert.equal(api.service.quota('extra').bumps.limit,bumps)
 save({mode:'public'})
 const rev=current().revision
 save({mode:'release'})
 assert.equal(current().config.mode,'release')
 assert.equal(api.publicInfo(true).payments,false)
 assert.ok(!api.rights('user').features.includes('salePro'))
 edit(c=>{c.plans.PRO.listings=1;c.plans.PRO.photos=1;c.flags.scenario.mode='group'
  c.flags.scenario.audience='users';c.flags.scenario.users=['user'];c.flags.scenario.experimental=true})
 bad(publish,409)
 bad(()=>api.beforeMarket('root',{type:'restore',id:'extra'}),409)
 bad(()=>api.beforeMarket('user',{type:'edit',photos:['p','p']}),409)
 assert.equal(db.prepare("SELECT count(*) n FROM lots WHERE seller='user'").get().n,2)
 assert.ok(api.rights('user').experimental.includes('scenario'))
 api.web('optout',{id:'user'},{optout:true})
 assert.ok(!api.rights('user').features.includes('scenario'))
 assert.ok(!api.rights('extra').features.includes('scenario'))
 save({restore:rev})
 assert.equal(current().config.mode,'public')
 publish()
 save({mode:'closed'})
 assert.equal(api.registration(),true)
 assert.equal(api.service.current('user').founder.discount,30)
 assert.equal(api.service.current('user').tier,'PRO')
 assert.equal(db.prepare("SELECT count(*) n FROM bb_trials WHERE actor='user'").get().n,1)
})
