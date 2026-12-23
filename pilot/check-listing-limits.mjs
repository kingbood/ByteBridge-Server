import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {application} from './server.mjs'
import {open} from './store.mjs'
import {subscriptions} from './subscriptions.mjs'
import {hash} from './ledger.mjs'

const day=86_400_000
const data={cat:'gpu',name:'GPU',condition:'Новое',price:13500,city:'Москва'}
const photos=n=>Array.from({length:n},(_,i)=>'data:image/jpeg;base64,'+Buffer.from([255,216,255,i,255,217]).toString('base64'))
const videos=n=>Array.from({length:n},(_,i)=>'https://youtu.be/'+String(i).padStart(11,'0'))
const actors=[['free',10,10,1],['pro',30,20,3],['business',100,30,5]]

async function fixture(t,port,seed,mode='release'){
  const dir=mkdtempSync(join(tmpdir(),'bb-listing-limits-'))
  let now=Date.now()
  const store=open(dir,()=>now),{db}=store
  const run=(s,...args)=>db.prepare(s).run(...args)
  const one=(s,...args)=>db.prepare(s).get(...args)
  const insert=(actor,id,state='published',extra={})=>run(
    'INSERT INTO lots(id,seller,state,data,created) VALUES(?,?,?,?,?)',id,actor,state,JSON.stringify({...data,...extra}),now-60*day)
  const origin='http://127.0.0.1:'+port
  let server
  t.after(async()=>{
    if(server?.listening)await new Promise(resolve=>server.close(resolve))
    db.close()
    rmSync(dir,{recursive:true,force:true})
  })
  for(const [actor] of [...actors,['owner']]){
    run('INSERT INTO accounts(id,login,admin) VALUES(?,?,?)',actor,actor,+(actor==='owner'))
    run('INSERT INTO members(id,name,role) VALUES(?,?,?)',actor,actor,actor==='owner'?'admin':'member')
    run('INSERT INTO sessions VALUES(?,?,?)',hash(actor),actor,now+365*day)
  }
  seed(insert)
  const {ctl,service}=subscriptions(store)
  run("INSERT INTO bb_managers VALUES('owner')")
  const input={mode,revision:1}
  ctl.confirm('owner',{...input,confirmation:ctl.prepare(input).confirmation,confirm:true})
  for(const actor of ['pro','business'])
    service.admin('owner',actor,'grant',{tier:actor.toUpperCase(),days:5})
  server=application(store,origin)
  server.listen(port,'127.0.0.1')
  await once(server,'listening')
  async function post(actor,path,b={},status=200){
    const res=await fetch(origin+(path==='api'?'/api':'/v1/subscriptions/'+path),{
      method:'POST',headers:{origin,cookie:'bb='+actor,'content-type':'application/json'},body:JSON.stringify(b)})
    const body=await res.json()
    if(status===null)return {status:res.status,body}
    assert.equal(res.status,status,[actor,path,b.type,body.error].filter(Boolean).join(' '))
    return body
  }
  return {post,one,service,advance:ms=>now+=ms,now}
}

test('Concurrent HTTP publications reserve exactly one last slot on FREE, PRO and BUSINESS',async t=>{
  const {post,one,now}=await fixture(t,39164,insert=>{
    for(const [actor,limit] of actors){
      for(let i=1;i<limit;i++)insert(actor,actor+i)
      for(const state of ['sold','reserved','draft','hidden','trash:published','ready'])insert(actor,actor+'-'+state,state)
      for(let i=0;i<3;i++)insert(actor,actor+'-new'+i,'ready')
    }
  })
  for(const [actor,limit] of actors){
    const initial=(await post(actor,'usage')).listings
    assert.equal(initial.used,limit-1)
    assert.equal(initial.limit,limit)
    assert.ok(initial.slots.every(row=>row.endsAt===now+30*day))
    const results=await Promise.all([0,1,2].map(i=>post(actor,'api',{type:'publish',id:'  '+actor+'-new'+i+'  '},null)))
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409,409])
    const current=(await post(actor,'me')).usage.listings
    assert.equal(current.used,limit)
    assert.equal(current.slots.length,limit)
    await post(actor,'api',{type:'restore',id:actor+'-hidden'},400)
    await post(actor==='free'?'pro':'free','api',{type:'restore',id:actor+'-hidden'},403)
    await post('owner','api',{type:'restore',id:actor+'-hidden'},409)
    await post(actor,'api',{type:'withdraw',id:actor+'1'})
    await post('owner','api',{type:'restore',id:actor+'-hidden'})
    assert.equal((await post(actor,'usage')).listings.used,limit)
    assert.equal(one("SELECT count(*) n FROM lots WHERE seller=? AND state='published'",actor).n,limit)
  }
})

test('Media limits on create, edit and publish are taken from the server for each plan',async t=>{
  const {post}=await fixture(t,39165,()=>{})
  for(const [actor,,p,v] of actors){
    const input={...data,type:'create',photos:photos(p),videos:videos(v)}
    const {next:id}=await post(actor,'api',input)
    assert.ok(id)
    await post(actor,'api',{...input,photos:photos(p+1),tier:'BUSINESS'},409)
    await post(actor,'api',{...input,videos:videos(v+1)},409)
    await post(actor,'api',{type:'edit',id,photos:photos(p+1)},409)
    await post(actor,'api',{type:'edit',id,videos:videos(v+1)},409)
    await post(actor,'api',{type:'publish',id})
    const info=await post(actor,'me')
    assert.deepEqual(info.media,{photos:p,videos:v,maxBytes:3050000})
  }
})

test('A downgrade respects the running period, user priorities, promotion expiry and subsequent reactivation',async t=>{
  const {post,one,service,advance,now}=await fixture(t,39166,insert=>{
    for(let i=1;i<=13;i++)insert('pro','lot-'+i)
    insert('free','outside')
    insert('pro','preexisting-video','ready',{videos:videos(2)})
  })
  const chosen=Array.from({length:10},(_,i)=>'lot-'+(i+4))
  const keep=lots=>post('pro','keep',{lots})
  await post('pro','keep',{lots:['outside']},409)
  await post('pro','keep',{lots:['lot-1','lot-1']},409)
  await post('pro','keep',{lots:['lot-1',...chosen]},409)
  await keep(chosen)
  advance(5*day)
  const downgraded=await post('pro','me')
  assert.equal(downgraded.tier,'FREE')
  assert.equal(downgraded.usage.listings.used,13)
  assert.deepEqual(downgraded.usage.listings.keep,chosen)
  assert.ok(downgraded.usage.listings.slots.every(x=>x.endsAt===now+30*day))
  await post('pro','api',{type:'publish',id:'preexisting-video'},409)
  advance(24*day)
  await post('owner','admin',{action:'service',kind:'promotion',lot:'lot-2',days:3,request:'retained'})
  advance(day)
  const protectedSlots=(await post('pro','usage')).listings
  assert.equal(protectedSlots.used,11)
  assert.equal(protectedSlots.slots.find(s=>s.lot==='lot-2').endsAt,now+32*day)
  advance(2*day)
  const after=(await post('pro','usage')).listings
  assert.equal(after.used,10)
  assert.deepEqual(after.keep,chosen)
  assert.equal(one("SELECT count(*) n FROM lots WHERE seller='pro'").n,14)
  assert.equal(one("SELECT state FROM lots WHERE id='lot-2'").state,'ready')
  await post('pro','api',{type:'withdraw',id:chosen[0]})
  await post('pro','api',{type:'publish',id:'preexisting-video'},409)
  service.admin('owner','pro','grant',{tier:'PRO',days:90})
  for(const id of ['preexisting-video','lot-2',chosen[0]])await post('pro','api',{type:'publish',id})
  const restored=await post('pro','me')
  assert.equal(restored.usage.listings.limit,30)
  assert.equal(restored.usage.listings.used,12)
  assert.equal(restored.usage.listings.slots.find(s=>s.lot==='lot-2').endsAt,now+62*day)
  assert.equal(one("SELECT count(*) n FROM lots WHERE seller='pro'").n,14)
})

test('Closed beta ignores commercial caps and still enforces technical media constraints',async t=>{
  const {post,advance}=await fixture(t,39167,insert=>{
    for(let i=0;i<11;i++)insert('free','active'+i)
  },'closed')
  const base={...data,type:'create',photos:photos(30),videos:videos(5)}
  const {next:id}=await post('free','api',base)
  await post('free','api',{type:'publish',id})
  await post('free','api',{...base,photos:photos(31)},409)
  await post('free','api',{...base,videos:videos(6)},409)
  await post('free','api',{...base,videos:['https://example.invalid/video']},400)
  advance(65*day)
  const {listings}=await post('free','usage')
  assert.equal(listings.used,12)
  assert.equal(listings.limit,null)
})
