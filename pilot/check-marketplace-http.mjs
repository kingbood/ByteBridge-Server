import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {open} from './store.mjs'
import {application} from './server.mjs'
import {termsVersion,totp} from './accounts.mjs'

const minute=60_000,day=24*60*minute
function authenticator(enrollment,now){
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits=Array.from(enrollment,c=>alphabet.indexOf(c).toString(2).padStart(5,'0')).join('')
  return totp(Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2))),Math.floor(now/30000))
}

test('Pilot marketplace HTTP: authenticated publishing, services, feed attribution, quotas and retained entitlements',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'bb-marketplace-http-'))
  let now=Math.ceil(Date.now()/minute)*minute
  const previous=process.env.BB_OWNER_ID
  const store=open(dir,()=>now),{db}=store
  const port=39162,origin='http://127.0.0.1:'+port,server=application(store,origin)
  t.after(async()=>{
    if(server.listening)await new Promise(resolve=>server.close(resolve))
    db.close()
    rmSync(dir,{recursive:true,force:true})
    if(previous===undefined)delete process.env.BB_OWNER_ID
    else process.env.BB_OWNER_ID=previous
  })
  server.listen(port,'127.0.0.1')
  await once(server,'listening')
  async function post(cookie,method,data={},expected=200){
    const path=method.startsWith('/')?method:'/v1/subscriptions/'+method
    const response=await fetch(origin+path,{method:'POST',
      headers:{'content-type':'application/json',origin,cookie},body:JSON.stringify(data)})
    const body=await response.json()
    assert.equal(response.status,expected,[method,data.type,body.error||'Unexpected response'].filter(Boolean).join(' '))
    return method==='/auth/register'?response.headers.get('set-cookie').split(';')[0]:body
  }
  async function register(login,invite,admin=false){
    const user={login,invite,password:randomBytes(20).toString('hex'),terms:termsVersion,privacy:termsVersion}
    if(admin)user.otp=authenticator(store.security.adminKey(invite),now)
    return post('','/auth/register',user)
  }
  const owner=await register('market_owner',store.invite(true),true)
  process.env.BB_OWNER_ID=(await post(owner,'me')).actor
  const admin=(action,data={})=>post(owner,'admin',{action,...data})
  const invite=async()=> (await admin('invite',{kind:'participant'})).invite
  const seller=await register('market_seller',await invite())
  const buyer=await register('market_buyer',await invite())
  const sell=(type,b={},expected=200)=>post(seller,'/api',{type,...b},expected)
  const me=()=>post(seller,'me')
  const before=await me()
  assert.equal(before.tier,'PRO')
  assert.equal(before.founder.number,1)
  assert.equal(before.offer.month,27930)
  assert.equal(before.offers.PRO.annualSavings,55860)
  assert.equal(before.services.discount,10)
  assert.equal(before.payments,false)
  assert.equal(before.usage.listings.limit,null)
  assert.equal(before.usage.devices.limit,3)
  assert.ok(before.features.includes('scenario'))
  assert.ok(!before.features.includes('paidPromotion'))
  assert.equal((await post('','status')).used,2)
  for(const name of ['services','boost','schedule','admin','feed','events','listingstats'])
    await post('',name,{},401)

  const listing={cat:'gpu',name:'GPU',condition:'Новое',city:'Москва',price:20000}
  const draft=(await sell('create',{...listing,condition:'Б/у'})).next
  await post(seller,'boost',{kind:'bump',lot:draft,request:'draft'},409)
  const ids=[]
  for(let i=1;i<=5;i++){
    const {next}=await sell('create',{...listing,name:'GPU '+i,price:20000+i})
    assert.ok(next)
    await sell('publish',{id:next})
    ids.push(next)
  }
  const [lot,scheduled,organic]=ids
  const listed=await me()
  assert.equal(listed.usage.listings.used,ids.length)
  assert.deepEqual(listed.usage.listings.slots.map(s=>s.lot).sort(),[...ids].sort())
  assert.ok(listed.usage.listings.slots.every(s=>s.endsAt===now+30*day))
  assert.equal((await post(seller,'usage')).bumps.remaining,5)
  assert.equal((await post(seller,'features')).tier,'PRO')
  const detail=await post(seller,'services',{lot})
  assert.deepEqual(detail.quotes.map(q=>q.total),[4410,10800,22050])
  assert.equal(detail.bump.price,2900)
  assert.equal(detail.active,null)
  for(const action of ['services','listingstats','schedule'])
    await post(buyer,action,{lot,status:'off'},404)
  const purchase={lot,kind:'promotion',days:1,request:'same',price:1,discount:100,quota:99}
  await post(buyer,'boost',purchase,404)
  const [a,b]=await Promise.all([post(seller,'boost',purchase),post(seller,'boost',purchase)])
  assert.equal(a.active.id,b.active.id)
  assert.equal(a.active.endsAt,now+day)
  assert.equal(b.usage.promotions.used,1)
  assert.equal(b.history[0].total,4410)
  assert.equal(b.history[0].amount,0)
  const extended=await post(seller,'boost',{...purchase,days:3,request:'extend'})
  assert.equal(extended.active.endsAt,now+4*day)
  assert.equal(extended.usage.promotions.remaining,0)
  await post(seller,'boost',{...purchase,request:'paid',paid:true,confirmed:true,amount:4900},409)
  await post(seller,'purchase',{lot,kind:'promotion',amount:4900},404)
  const credit={kind:'credit',request:'gift',count:2,target:listed.actor}
  await post(seller,'admin',{action:'service',...credit},403)
  await admin('service',credit)
  await admin('service',credit)
  await admin('service',{kind:'promotion',lot,days:7,request:'admin-extend'})
  const granted=await me()
  assert.equal(granted.services.credits,2)
  assert.equal(granted.services.active.length,1)
  assert.equal(granted.services.active[0].endsAt,now+11*day)
  assert.equal(granted.services.history.filter(r=>r.kind==='credit').length,1)
  assert.deepEqual(granted.usage.promotions,granted.services.usage.promotions)
  const lift={lot,kind:'bump',request:'lift'}
  const bumped=await post(seller,'boost',lift)
  assert.equal(bumped.bump.nextAt,now+day)
  assert.equal(bumped.usage.bumps.remaining,4)
  await post(seller,'boost',{...lift,request:'too-soon'},409)
  const time=new Date(now+minute).toISOString().slice(11,16)
  const rule={lot:scheduled,status:'active',weekdays:[1,2,3,4,5,6,7],offset:0,time}
  const scheduledAt=await post(seller,'schedule',rule)
  assert.equal(scheduledAt.auto.nextAt,now+minute)
  now+=minute
  const ran=await me()
  assert.equal(ran.usage.bumps.remaining,3)
  assert.equal(ran.services.history.filter(r=>r.source==='auto').length,1)
  assert.equal((await post(seller,'schedule',{lot:scheduled,status:'paused'})).auto.nextAt,null)
  assert.equal((await post(seller,'schedule',{lot:scheduled,status:'off'})).auto,null)

  const page=await post(buyer,'feed',{ids:[...ids,lot,draft],size:5,sort:'relevant',region:'Москва'})
  assert.deepEqual(page.placements,[lot])
  assert.deepEqual([...page.items].sort(),[...ids].sort())
  const self=await post(seller,'feed',{ids,size:5})
  assert.deepEqual(self.placements,[])
  const clicks={ticket:page.ticket,events:[{lot,kind:'impression'},{lot,kind:'click'},{lot:organic,kind:'impression'}]}
  await post(seller,'events',clicks,409)
  assert.equal((await post(seller,'events',{events:[{lot,kind:'view'}]})).accepted,0)
  await post(buyer,'events',{events:[{lot,kind:'favorite'}]},400)
  await post(buyer,'events',{events:[{lot,kind:'dialog'}]},400)
  assert.equal((await post(buyer,'events',clicks)).accepted,3)
  assert.equal((await post(buyer,'events',clicks)).accepted,0)
  const prefs=fav=>post(buyer,'/api',{type:'prefs',prefs:{fav}})
  await prefs([lot])
  await prefs([])
  await prefs([lot])
  await post(buyer,'/api',{type:'question',id:lot,text:'Есть ли коробка?'})
  await post(buyer,'/api',{type:'question',id:lot,text:'Когда можно забрать?'})
  const stats=await post(seller,'listingstats',{lot})
  assert.equal(stats.promoted.impressions,1)
  assert.equal(stats.promoted.clicks,1)
  assert.equal(stats.promoted.uniqueViews,1)
  assert.equal(stats.promoted.favorites,1)
  assert.equal(stats.promoted.dialogs,1)
  assert.equal(stats.promoted.ctr,100)
  assert.equal(stats.organic.impressions,0)
  assert.equal(stats.bumps.length,1)
  assert.equal(stats.spend,0)
  assert.equal((await post(seller,'listingstats',{lot:organic})).organic.impressions,1)
  const report=await admin('view')
  assert.equal(report.services.active,1)
  assert.equal(report.services.bumps,2)
  assert.equal(report.traffic.total.dialogs,1)
  assert.equal(report.monthly.revenue,0)
  assert.equal(db.prepare('SELECT count(*) n FROM bb_orders').get().n,0)
  assert.equal(db.prepare('SELECT count(*) n FROM bb_payment_events').get().n,0)
  await sell('hide',{id:lot},400)
  await post(owner,'/api',{type:'hide',id:lot})
  assert.equal((await me()).usage.listings.used,4)
  assert.equal((await me()).services.active.length,0)
  assert.ok(!(await post(buyer,'feed',{ids})).items.includes(lot))
  await post(owner,'/api',{type:'restore',id:lot})
  await admin('revoke',{target:listed.actor})
  const ended=await me()
  assert.equal(ended.tier,'FREE')
  assert.equal(ended.founder.discount,30)
  assert.equal(ended.offer.month,27930)
  assert.equal(ended.usage.listings.used,5)
  assert.equal(ended.services.active.length,1)
  assert.equal((await post(seller,'listingstats',{lot})).promoted.dialogs,1)
  const config=structuredClone(report.config)
  config.flags.listingAnalytics.mode='off'
  const edit={config,revision:report.revision}
  const {confirmation}=await admin('preview',edit)
  await admin('applyConfig',{...edit,confirmation,confirm:true})
  const basic=await post(seller,'listingstats',{lot:organic})
  assert.equal(basic.basic,true)
  assert.equal(basic.total.impressions,1)
  assert.equal(basic.organic,undefined)
  assert.equal((await post(seller,'listingstats',{lot})).promoted.dialogs,1)
  now+=11*minute
  await post(buyer,'events',clicks,409)
})
