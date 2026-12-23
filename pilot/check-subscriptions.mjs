import test from 'node:test'
import assert from 'node:assert/strict'
import {createPublicKey,randomBytes,verify} from 'node:crypto'
import {mkdtempSync,rmSync,copyFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {open} from './store.mjs'
import {application} from './server.mjs'
import {hash} from './ledger.mjs'
import {resolveFlags,template,validateConfig,cohort} from './subscription-policy.mjs'

const professional=['multiTest','multiGpu','scenario','queue','loops','compare']
test('Desktop entitlements distinguish plan, beta, device, overrides and explicit suspension',()=>{
 const config=template()
 const access=overrides=>resolveFlags(config,{actor:'user',tier:'FREE',activated:true,...overrides}).features.filter(key=>professional.includes(key)).sort()
 const full=[...professional].sort()
 assert.deepEqual(access({}),[])
 for(const tier of ['PRO','BUSINESS']){
  assert.deepEqual(access({tier}),full)
  assert.deepEqual(access({tier,activated:false}),[])
 }
 assert.deepEqual(access({beta:true,state:'EXPIRED'}),full)
 assert.deepEqual(access({beta:true,state:'SUSPENDED'}),[])
 for(const key of professional){
  config.flags[key].mode='off'
  assert.deepEqual(access({tier:'PRO',beta:true}),full.filter(k=>k!==key))
  config.flags[key].mode='plan'
 }
 config.registration='open'
 assert.deepEqual(access({beta:true,state:'EXPIRED'}),[])
})
test('Policies have closed defaults; dormant flags stay inert and experiments are stable',()=>{
 const c=template(),u={actor:'u',tier:'PRO',beta:true,founder:{number:1}}
 const enabled=()=>resolveFlags(c,u).features
 for(const mode of ['closed','public','release','custom']){
  const preset=validateConfig(template(mode)),f=resolveFlags(preset,u).features
  assert.ok(f.includes('scenario'))
  for(const k of ['salePro','votes','paidPromotion','corporate','remote','cloudHistory','pdf','paidBumps'])assert.ok(!f.includes(k))
 }
 assert.ok(!enabled().includes('limitListings'))
 c.flags.scenario.mode='off';assert.ok(!enabled().includes('scenario'))
 Object.assign(c.flags.scenario,{mode:'group',audience:'percent',percent:cohort('scenario','u')+1,experimental:true})
 assert.ok(enabled().includes('scenario'));assert.ok(!resolveFlags(c,{...u,optout:true}).features.includes('scenario'))
 c.flags.scenario.percent--;assert.ok(!enabled().includes('scenario'))
 c.flags.scenario.mode='admin';assert.ok(!enabled().includes('scenario'));assert.ok(resolveFlags(c,{...u,admin:true}).features.includes('scenario'))
 c.flags.scenario.mode='all'
 assert.ok(!resolveFlags(c,{tier:'FREE',activated:false}).features.includes('scenario'),'early access still required')
 c.flags.scenario.experimental=false
 assert.ok(resolveFlags(c,{tier:'FREE',activated:false}).features.includes('scenario'))
 c.plans.PRO.month=4.5;assert.throws(()=>validateConfig(c))
})

test('Isolated pilot HTTP: owner, invitation, signed device, server controls, expiry and rollback',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'bb-membership-'))
 let now=Date.now()
 const previous=process.env.BB_OWNER_ID
 process.env.BB_OWNER_ID='owner'
 const sample=process.env.BB_TEST_EXCHANGE
 if(sample)copyFileSync(join(sample,'sub-test.pem'),join(dir,'subscription-key.pem'))
 const store=open(dir,()=>now),{db}=store
 const port=39158, origin='http://127.0.0.1:'+port,server=application(store,origin)
 server.listen(port,'127.0.0.1');await once(server,'listening')
 t.after(()=>{server.close();db.close();rmSync(dir,{recursive:true,force:true})
  if(previous===undefined)delete process.env.BB_OWNER_ID;else process.env.BB_OWNER_ID=previous})
 // Isolate admin authorization from the separate end-to-end TOTP suite.
 for(const actor of ['owner','moderator']){
  db.prepare('INSERT INTO accounts VALUES(?,?,NULL,NULL,1)').run(actor,actor)
  db.prepare("INSERT INTO members(id,name,role,prefs) VALUES(?,?,'admin','{}')").run(actor,actor)
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(actor),actor,now+400*86400000)
 }
 let cookie=''
 const req=async(method,b={},auth=cookie,expected=200)=>{
  const headers={'content-type':'application/json'}
  if(auth!=='native'&&!auth.startsWith('Bearer '))Object.assign(headers,{origin,cookie:auth})
  if(auth.startsWith('Bearer '))headers.authorization=auth
  const path=method.startsWith('/')?method:'/v1/subscriptions/'+method
  const r=await fetch(origin+path,{method:'POST',headers,body:JSON.stringify(b)})
  const result=await r.json()
  assert.equal(r.status,expected,method+': '+JSON.stringify(result).slice(0,200))
  if(method==='/auth/register'&&r.ok)cookie=r.headers.get('set-cookie').split(';')[0]
  return result
 }
 const admin=(action,data={},status=200)=>req('admin',{action,...data},'bb=owner',status)
 const initial=await req('status')
 assert.equal(initial.remaining,100);assert.equal(initial.mode,'closed');assert.equal(initial.payments,false)
 await req('admin',{action:'view'},'bb=moderator',403)
 await req('apply',{contact:'participant@example.test'})
 const view=await admin('view')
 const costs={...view.monthly.costs,server:140000}
 const params={month:view.monthly.month,version:0,costs}
 await req('admin',{action:'costs',params},'bb=moderator',403)
 assert.equal((await admin('costs',{params})).total,140000)
 await admin('costs',{params},409)
 assert.equal((await admin('view')).history.find(x=>x.action==='costs').following.total,140000)
 const {invite}=await admin('approve',{id:view.requests[0].id})
 assert.equal((await req('status')).used,0)
 const credentials={login:'participant',password:randomBytes(18).toString('hex'),terms:'beta-1',privacy:'beta-1'}
 await req('/auth/register',credentials,'',403)
 await req('/auth/register',{...credentials,invite})
 const me=await req('me'),target=me.actor
 assert.equal(me.tier,'PRO');assert.equal(me.founder.number,1)
 assert.equal(me.offer.month,27930);assert.equal(me.offer.year,279300)
 assert.equal(me.offers.PRO.discount,30);assert.equal(me.offers.BUSINESS.month,99000)
 await admin('promoCreate',{params:{tier:'BUSINESS',discount:20,code:'BUSINESS20',expiresAt:now+86400000,maxUses:1}})
 await req('redeem',{code:'BUSINESS20'})
 assert.equal((await req('me')).offers.BUSINESS.month,79200)
 assert.equal(me.endsAt-now,90*86400000);assert.equal((await req('status')).remaining,99)
 await req('admin',{action:'grant',target,params:{tier:'BUSINESS',lifetime:true}},cookie,403)
 await req('feedback',{kind:'bug',text:'Отчёт',report:{test:1}},cookie,400)
 await req('feedback',{kind:'idea',text:'Сохранить формат',report:{test:1},consent:true})
 assert.equal((await req('me')).feedback.length,1)
 const original=(await req('me')).feedback[0].id
 await req('feedback',{kind:'idea',text:'Повтор предложения'})
 const duplicate=(await req('me')).feedback.find(f=>f.id!==original).id
 await admin('merge',{id:duplicate,original})
 await admin('merge',{id:original,original:duplicate},409)
 await admin('moderate',{id:original,status:'planned',reply:'В плане'})
 const merged=(await req('me')).feedback.find(f=>f.merged)
 assert.equal(merged.reply,'В плане');assert.ok(!('report' in merged))
 await admin('merge',{id:duplicate,original:null})
 const deviceId='a'.repeat(32),label='Tester'
 const pair=await req('pair',{deviceId,label},'native')
 const poll={deviceId,deviceCode:pair.deviceCode}
 assert.ok((await req('poll',poll,'native')).pending)
 await req('confirm',{userCode:pair.userCode})
 await req('confirm',{userCode:pair.userCode},cookie,409)
 const reply=await req('poll',poll,'native'),token='Bearer '+reply.token
 await req('poll',poll,'native',401)
 function claims({proof}){
  const payload=Buffer.from(proof.payload,'base64url')
  assert.ok(verify('sha256',payload,{key:createPublicKey(store.subscriptionKey),dsaEncoding:'ieee-p1363'},Buffer.from(proof.signature,'base64url')))
  return JSON.parse(payload)
 }
 const c=claims(reply)
 assert.equal(c.actor,target);assert.equal(c.tier,me.tier);assert.ok(c.activated&&professional.every(feature=>c.features.includes(feature)))
 assert.ok(c.expiresAt<=now+72*3600000)
 if(sample)writeFileSync(join(sample,'sub-test-proof.json'),JSON.stringify({proof:reply.proof,devices:reply.devices}))
 await req('sync',{deviceId:'b'.repeat(32)},token,401)
 await req('sync',{deviceId},'native',401)
 const sync=async()=>claims(await req('sync',{deviceId,tier:'BUSINESS',features:['remote']},token))
 assert.equal((await sync()).tier,'PRO')
 await req('activate',{deviceId:'b'.repeat(32),label})
 await req('activate',{deviceId:'c'.repeat(32),label})
 await req('activate',{deviceId:'d'.repeat(32),label},cookie,409)
 await req('deactivate',{deviceId,targetId:'b'.repeat(32)},token)
 assert.equal((await req('usage')).devices.used,2)
 const submit=async input=>{
  const preview=await admin('preview',input)
  await admin('applyConfig',{...input,confirmation:preview.confirmation,confirm:true})
 }
 await admin('applyConfig',{mode:'release',revision:1},409)
 const config=structuredClone(view.config)
 config.flags.scenario.mode='off'
 config.plans.PRO.month=40000
 config.beta.founderDiscount=50
 await submit({config,revision:1})
 assert.ok(!(await sync()).features.includes('scenario'))
 assert.equal((await req('me')).offer.month,28000)
 await admin('preview',{revision:1,mode:'public'},409)
 await submit({revision:2,restore:1})
 assert.ok((await sync()).features.includes('scenario'))
 await submit({revision:3,mode:'public',at:now+60000})
 now+=61000
 assert.equal((await req('status')).mode,'public')
 await admin('grant',{target,params:{tier:'BUSINESS',days:7}})
 assert.equal((await sync()).tier,'BUSINESS')
 await admin('extend',{target,params:{days:5}})
 await req('cancel')
 assert.equal((await sync()).state,'CANCELLED')
 await admin('revoke',{target})
 assert.equal((await sync()).tier,'FREE')
 assert.equal((await req('me')).founder.discount,30)
 await admin('grant',{target,params:{tier:'PRO',days:1}})
 assert.ok((await sync()).features.includes('scenario'))
 now+=86400001
 assert.equal((await sync()).state,'EXPIRED')
 await req('logout',{deviceId},token)
 await req('sync',{deviceId},token,401)
 const next=await req('/auth/register',{...credentials,login:'another'},'')
 assert.ok(next.ok)
 assert.equal((await req('me')).endsAt-now,14*86400000)
})
