import {totp} from './accounts.mjs'
function currentCode(encoded,time){
  const bits=[...encoded].map(c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('')
  return totp(Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2))),Math.floor(time/30000))
}
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {generateKeyPairSync,sign,verify,createPublicKey,randomBytes} from 'node:crypto'
import {open,saveCopy} from './store.mjs'
import {application} from './server.mjs'
import {compare} from '../app/identity.js'
import {bbLoadSummary} from '../app/tester-profile.js'
import {hash,measuredLoadTimes} from './ledger.mjs'
import {verifyPassport} from './verify.mjs'
const vendor='NVIDIA',model='GeForce RTX 2060'
const facts={'PCI ID':'VEN_10DE&DEV_1F08&SUBSYS_12345678','VRAM, МиБ':'6144',VBIOS:'1.01','Источник отпечатка':'UUID GPU'}
function gpuProof(samples,seconds,v){
  Object.assign(v,{
    gpuProof:1,sceneFrames:v.dxFrames*2,sceneAvg:v.dxFrames*4/seconds,
    gpuShared:0,vramTotalMiB:6144,vramBufferMiB:4096,vramCheckedMiB:4096,vramCoveragePct:66.66,
    vramSegments:256,vramHostWords:24*256*256,
    gfxVersion:1,gfxSec:30,gfxPairs:600,gfxFps:40,gfxErrors:0,gfxIterations:96
  });
  Object.assign(v,measuredLoadTimes(samples,v.dxMode,v,seconds));
}
const original={kind:'gpu',seconds:1200,values:{dxMode:2,dxWidth:640,dxHeight:360,renderSec:600},state:'completed',model,facts,errors:0,unit:hash('first')}
test('Load coverage counts adjacent render samples and never bridges missing readings',()=>{
  const samples=[[0,90],[1,95],[3,98],[5.001,91],[6.006,93],[7,null],[8,90],[9.004,95],[10,90,'bench'],[11,94],[12,89]]
    .map(([sec,load,phase='render'])=>({sec,load,phase}))
  assert.deepEqual(measuredLoadTimes(samples,3),{dxObservedSec:6,dxHighSec:5,dxLongestHighSec:3,dxTargetSec:3})
  assert.deepEqual(measuredLoadTimes([{sec:0,phase:'render',load:40},{sec:2,phase:'render',load:60}],1),
    {dxObservedSec:2,dxHighSec:0,dxLongestHighSec:0,dxTargetSec:2})
})
test('Adaptive GPU windows count measured time, not target settings or pulse counts',()=>{
  const render=(sec,load)=>({sec,load,phase:'render'})
  const intensive=[render(0,90),render(1,95),render(2,99),render(3,100)]
  assert.equal(measuredLoadTimes(intensive,3).dxTargetSec,1)
  assert.equal(measuredLoadTimes(intensive,3,{dxAdaptive:1}).dxTargetSec,3)
  const limited=[render(0,70),render(1,88),render(2,100),render(3,69),render(4,70),render(5,70),render(8,78),render(9,78)]
  const counters={dxPulseCount:0,dx70Sec:4,dx70LongestSec:2}
  assert.deepEqual(measuredLoadTimes(limited,2,counters),
    {dxObservedSec:6,dxHighSec:0,dxLongestHighSec:0,dxTargetSec:2,dx70Sec:4,dx70LongestSec:2})
  assert(!('dx70Sec' in measuredLoadTimes(limited,2,{dxPulseCount:0})))
  for(const gap of [render(2,NaN),render(2,null),render(2,101),render(1,80),render(.8,80),{sec:2,phase:'idle',load:99}]){
    const t=measuredLoadTimes([render(0,70),render(1,75),gap,render(3.1,70),render(4.1,71)],2,counters)
    assert.equal(t.dx70LongestSec,1)
  }
  const almost=Array.from({length:61},(_,n)=>render(n===60?59.999:n,77))
  assert.equal(measuredLoadTimes(almost,2,counters).dx70LongestSec,59.99)
})
test('Identity, stable configuration and health stay separate',()=>{
  const verdict=b=>compare(original,{...original,...b}).comparison
  assert.equal(verdict({peaks:{temp:53,mhz:1500}}),'MATCH')
  assert.equal(verdict({unit:hash('second')}),'MISMATCH')
  assert.equal(verdict({unit:null}),'UNVERIFIABLE')
  assert.equal(verdict({unit:hash('board'),facts:{...facts,'Источник отпечатка':'Номер платы'}}),'UNVERIFIABLE')
  assert.equal(verdict({facts:{...facts,VBIOS:'1.02'}}),'PARTIAL MATCH')
  assert.equal(verdict({facts:{...facts,'VRAM, МиБ':'12288'}}),'MISMATCH')
  assert.equal(verdict({state:'fault',errors:2}),'PARTIAL MATCH')
  assert.equal(verdict({facts:{...facts,'PCI ID':'VEN_10DE&DEV_1F00'}}),'MISMATCH')
  assert.equal(compare(null,original).comparison,'UNVERIFIABLE')
})
test('Two accounts, live checkpoints, signed passports, recheck, dispute and restore',async t=>{
  let time=Date.now()
  const dir=mkdtempSync(join(tmpdir(),'bb-private-')),store=open(dir,()=>time)
  const origin='http://127.0.0.1:39147'
  const server=application(store,origin)
  server.listen(39147,'127.0.0.1');await once(server,'listening')
  t.after(()=>{server.close();store.db.close()})
  const guide=await fetch(origin+'/method.html')
  const html=await guide.text(),script=html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
  assert.equal(guide.status,200)
  assert(script&&html.includes('id="condition"')&&html.includes('id="gpu"'))
  assert(guide.headers.get('content-security-policy').includes("'sha256-"+Buffer.from(hash(script.replace(/\r\n?/g,'\n')),'hex').toString('base64')+"'"))
  async function req(path,data,cookie='',status=200,headers={}){
    const res=await fetch(origin+path,{method:data?'POST':'GET',headers:{...(data?{'content-type':'application/json'}:{}),
      ...(!path.startsWith('/v1/')?{origin}:{}),cookie,...headers},body:data?JSON.stringify(data):undefined})
    const d=await res.json()
    assert.equal(res.status,status,path+' '+JSON.stringify(d).slice(0,200))
    return res.headers.get('set-cookie')?.split(';')[0]||d
  }
  const register=async login=>{
    const data={login,invite:store.invite(login==='moderator'),password:randomBytes(14).toString('hex'),terms:'beta-1',privacy:'beta-1'}
    if(login==='moderator')data.otp=currentCode(store.security.adminKey(data.invite),time)
    const cookie=await req('/auth/register',data)
    await req('/auth/register',{...data,login:login+'2'},'',403)
    return cookie
  }
  const seller=await register('seller'),buyer=await register('buyer')
  const moderator=await register('moderator')
  const cal=(user,action,more={},status=200)=>req('/calibration',{action,...more},user,status)
  await cal(seller,'list',{},403)
  await cal(buyer,'approve',{},403)
  assert.equal((await cal(seller,'status')).enabled,false)
  assert.equal((await cal(seller,'consent',{enabled:true})).enabled,true)
  await req('/api',null,'',401)
  const action=(cookie,type,id,details={},status=200)=>req('/api',{type,id,...details},cookie,status)
  const api=async cookie=>req('/api',null,cookie)
  const create=async(name='Draft')=> (await action(seller,'create','',{name,cat:'gpu',price:9999,city:'Москва'})).next
  const job=(user,ref,purpose='sale',code=200)=>req('/jobs',{ref,purpose},user,code)
  // Mobile clients can manage existing items and orders but cannot post.
  const mobile={'user-agent':'Mozilla/5.0 (iPhone) Mobile'}
  await req('/api',{type:'create',name:'Draft',cat:'gpu',price:9999,city:'Москва'},seller,403,mobile)
  await req('/api',null,seller,200,mobile)
  const ops=(user,data,status=200)=>req('/operations',data,user,status)
  await ops(seller,{action:'status'},403)
  const options=(await ops(moderator,{action:'status'})).settings
  await ops(moderator,{action:"save",settings:{...options,minimum:"bad"}},400)
  const configure=(changes,revision)=>ops(moderator,{action:'save',settings:{...options,...changes,revision}})
  await configure({maintenance:true},0)
  await req('/api',null,seller,503)
  await configure({publishing:false,registration:false},1)
  await action(seller,'create','',{name:'Draft',cat:'gpu',price:9999,city:'Москва'},403)
  assert.equal((await req('/registration')).registration,false)
  await configure({invite:false,demo:true},2)
  assert.equal((await api(seller)).showDemo,true)
  // The legacy system switch cannot bypass the owner's closed-beta policy.
  await req('/auth/register',{login:'guest',terms:'beta-1',privacy:'beta-1',password:randomBytes(16).toString('hex')},'',403)
  await configure({},3)
  assert(!(await api(seller)).showDemo)
  await ops(seller,{action:'diagnostics',enabled:true})
  const first=await create('GTX 1070')
  await req('/api',{type:'publish',id:first},seller,403,{'sec-ch-ua-mobile':'?1'})
  const image='data:image/jpeg;base64,'+Buffer.from([255,216,255,217]).toString('base64')
  const pic=(await action(seller,'edit',first,{photo:image})).lots.find(l=>l.id===first).photo
  assert(pic.startsWith('/photos/'+first+'?v='))
  const checkPicture=async (user,status)=>{
    const resp=await fetch(origin+pic,{headers:{cookie:user}})
    assert.equal(resp.status,status)
    if(status===200){
      assert.equal(resp.headers.get('content-type'),'image/jpeg')
      assert.equal(Buffer.from(await resp.arrayBuffer()).toString('base64'),image.slice(23))
    }
  }
  await checkPicture('',401)
  await checkPicture(buyer,404)
  await checkPicture(seller,200)
  const extra='data:image/jpeg;base64,'+Buffer.from([255,216,255,1,217]).toString('base64')
  const series=(await action(seller,'edit',first,{photos:[pic,extra,image,extra,image]})).lots.find(l=>l.id===first)
  assert.equal(series.photos.length,5)
  assert.equal(series.photo,pic)
  assert.equal((await fetch(origin+series.photos[1],{headers:{cookie:buyer}})).status,404)
  assert.equal((await fetch(origin+series.photos[1],{headers:{cookie:seller}})).status,200)
  // Closed beta has no commercial photo cap. The pilot still enforces its hard limit.
  for(const size of [11,30]){
    const updated=await action(seller,'edit',first,{photos:Array(size).fill(pic)})
    assert.equal(updated.lots.find(l=>l.id===first).photos.length,size)
  }
  await action(seller,'edit',first,{photos:Array(31).fill(pic)},400)
  await action(seller,'edit',first,{photos:['/photos/other']},400)
  await action(seller,'edit',first,{photos:[pic],price:9999})
  await action(seller,'test',first,{},400)
  await job(buyer,first,'sale',403)
  await req('/api',{type:'publish',id:first},seller,403,{origin:'https://example.invalid'})
  const expired=await job(seller,first)
  time+=901000
  async function report(user,ref,unit,temp,{fail=false,incomplete=false,stale=false,seconds=1200,width=640}={}){
    const p=user===seller?'sale':'recheck'
    const params={ref,purpose:p}
    const {active}=await req('/jobs/active',params,user)
    const {ticket}=active?await req('/jobs',{...params,replace:active},user):await job(user,ref,p)
    const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
    const publicKey=pair.publicKey.export({format:'der',type:'spki'}).toString('base64')
    const claim=(ticket,code=200)=>req('/v1/claim',{ticket,publicKey,build:'0.9.2'},'',code)
    if(ref===first&&temp===41)await claim(expired.ticket,409)
    const a=await claim(ticket)
    if(user===buyer&&temp===46)assert.deepEqual(a.sellerPlan,{kind:'gpu',seconds:1800,gpuMode:2,renderWidth:3840})
    await claim(ticket,409)
    await job(user,ref,p,423)
    assert.equal((await req('/jobs/active',params,user)).active,a.job)
    assert.equal((await req('/jobs/active',params,user===buyer?seller:buyer)).active,null)
    await req('/jobs',{...params,replace:'outdated'},user,423)
    const started=new Date(time).toISOString()
    assert.equal(a.purpose,p)
    const envelope=m=>{
      const bytes=Buffer.from(JSON.stringify({job:a.job,...m}))
      const signature=sign('sha256',bytes,{key:pair.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64')
      return {payload:bytes.toString('base64'),signature}
    }
    const post=(body,code=201)=>req('/v1/reports',body,'',code)
    const samples=[]
    let nonce=a.challenge,seq=0,offset=0
    for(let i=0;i<=seconds;i++){
      if(i)time+=1000
      samples.push({sec:i,temp:temp+(i%7),...(i>=seconds*.3&&i<seconds*.8?{load:76}:{}),phase:i===0?'idle':i<seconds*.1?'vram':i<seconds*.3?'stress':i<seconds*.8?'render':i<seconds*.9?'warmVram':'bench'})
      if(!incomplete&&i%15===0){
        const body=envelope({seq,nonce,samples:samples.slice(offset)})
        const route='/v1/checkpoint'
        nonce=(await req(route,body)).nonce
        if(seq===0)await req(route,body,'',409)
        seq++;offset=samples.length
      }
    }
    const r={version:'0.8.0',started,finished:new Date(time).toISOString(),plan:{kind:'gpu',seconds,gpuMode:2,renderWidth:width,write:false},passes:457,
      condition:{grade:'A',score:100},state:'completed',elapsed:seconds,reason:'Test',vendor,model,errors:0,missing:[],samples,unitHash:unit,configuration:hash('cfg'),snapshot:hash('snap'),
      facts,results:{stopC:80,idleC:temp,meanC:samples.slice(1).reduce((a,s)=>a+s.temp,0)/seconds,marginC:80-temp-6,activeSec:325,gpuPreflightErrors:0,vramPatterns:12,vramSegments:4,vramHostWords:24576,vramRetentionRounds:2,vramHostCoverageKiB:96,gpuMemoryBusyPeakPct:85,vramAddressRounds:4,vramWalkingRounds:4,gpuPciePeakGen:3,gpuPciePeakWidth:16,gpuMemoryBusBits:192,gpuVramPeakUsedMiB:3572.41,dxFrames:600,dxPixels:600*width*width*9/16,dxWidth:width,dxHeight:width*9/16,dxFps:20,dxActiveSec:30,dxErrors:0,dxMode:2,dxLoad:76,vramSec:seconds*.1,stressSec:seconds*.2,renderSec:seconds*.5,warmVramSec:seconds*.1,benchSec:seconds*.1,vramRounds:24,vramInitialRounds:12,vramWarmRounds:12,integerRuns:8,vramErrors:0,computeErrors:0,integerErrors:0,tempSamples:seconds,
        ...Object.fromEntries(Array.from({length:seconds/60},(_,i)=>['minute'+(i+1),temp+6])),vramBufferMiB:64,checkedGflops:200}}
    gpuProof(samples,seconds,r.results)
    if(fail)Object.assign(r.results,{
      vramInitialCheckedMiB:4096,vramWarmCheckedMiB:4096,vramInitialErrors:0,vramWarmErrors:0,
      dx12Available:1,dx12Batches:3,dx12Checks:196608,dx12Errors:0,dx12Sec:1.75,
      rtBatches:1,rtChecks:65536,rtHits:32896,rtMisses:32640,rtErrors:0,rtSec:1.25,
      vkAvailable:1,vkApiMajor:1,vkApiMinor:2,vkBatches:2,vkChecks:262144,vkErrors:0,vkSec:2.5
    })
    const packet=report=>envelope({report,seq,last:nonce,challenge:a.challenge})
    if(fail){
      await post({...packet(r),signature:Buffer.alloc(64).toString('base64')},403)
      await post(packet({...r,errors:1}),400)
      // The top-level error count is still zero, so these must be caught
      // from the actual readback counters before creating a sale passport.
      for(const field of [{dx12Errors:1},{rtErrors:1},{vkErrors:1},{vramInitialErrors:1},{vramWarmErrors:1},
        {vramWarmCheckedMiB:0},{vramInitialCheckedMiB:2048},{rtHits:0},{vkChecks:0},{dx12Batches:4}])
        await post(packet({...r,results:{...r.results,...field}}),400)
      for(const field of [{gpuProof:undefined,gfxVersion:undefined,gfxFps:undefined,gfxPairs:undefined,vramCheckedMiB:undefined,dxProfileSec:undefined},
      {gpuProof:0},{gfxErrors:1},{gfxVersion:2},{gfxFps:39},{gfxSec:29},{gfxIterations:32},{gfxPairs:0},
      {dxProfileSec:0},{dxProfileLongestSec:59.99},{dxObservedSec:539},{dxProfileLongestSec:350},{vramCheckedMiB:64},
      {vramBufferMiB:64,vramCheckedMiB:64,vramSegments:4,vramHostWords:24576,vramCoveragePct:1.04},{vramTotalMiB:4096,vramCoveragePct:100},
      {dxMode:1},{dxMode:0},{dxLoad:91},{renderSec:599},{vramPatterns:11},{vramHostWords:512},{vramRetentionRounds:3},{gpuMemoryBusyPeakPct:101},{gpuPciePeakWidth:33},{gpuVramPeakUsedMiB:-1},{vramWalkingRounds:9},{vramSegments:8},{dxFrames:59},{dxErrors:1},{dxWidth:320},{dxPixels:0},{dxActiveSec:601},{dxHresult:42},{renderSec:0},{slowdownFlags:1},{sensorLosses:1},{idleC:3},{meanC:1},{marginC:19},{rateChangePct:10},{vramWarmRounds:7},{integerErrors:1},{minute8:1},{tempSamples:700},{vramErrors:1}])await post(packet({...r,results:{...r.results,...field}}),400)
      await post(packet({...r,version:'0.7.0'}),400)
      await post(packet({...r,plan:{...r.plan,extended:true}}),400)
      await post(packet({...r,plan:{...r.plan,combined:true}}),400)
      for(const local of [{scenario:true},{localSensors:true},{cpuProfile:'auto'},{cpuThreads:1}]){
        await post(packet({...r,plan:{...r.plan,...local}}),400)
      }
      // Internally consistent claims still have to match the checkpointed readings.
      await post(packet({...r,results:{...r.results,dxHighSec:500,dxLongestHighSec:500,dxTargetSec:20}}),400)
      await post(packet({...r,results:{...r.results,dxTargetSec:345}}),400)
      await post(packet({...r,samples:samples.map(s=>s.phase==='render'?{...s,phase:'stress'}:s)}),400)
      await post(packet({...r,elapsed:600}),400)
      await post(packet({...r,samples:samples.map((s,i)=>i===1?{...s,temp}:s)}),409)
      await post(packet({...r,plan:{...r.plan,kind:'ram'}}),400)
    }
    if(stale){await post(packet(r),409);return}
    const result=await post(packet(r))
    if(p==='sale'&&result.state==='completed'){
      const handoff=await req('/jobs/'+a.job,null,user)
      assert.equal(handoff.sellerListing,true)
      assert.equal(handoff.sellerDraft,unit===hash('new device'))
    }
    assert.equal((await post(packet(r))).duplicate,true)
    await post(packet({...r,passes:9999}),409)
    return result
  }
  await action(seller,'create','',{name:'Case',cat:'case',price:9999,city:'Москва'},400)
  const receipt=await report(seller,first,original.unit,41,{fail:true})
  const view=await cal(moderator,'list')
  assert.equal(view.groups.length,1)
  assert.equal(view.groups[0].build,'0.9.2')
  assert(!JSON.stringify(view).includes(original.unit))
  await cal(moderator,'approve',{key:view.groups[0].key,revision:0,note:'too little data'},409)
  await cal(seller,'consent',{enabled:false})
  assert.equal((await cal(moderator,'list')).groups.length,0)
  const pub='/passport/'+receipt.id
  await req(pub,null,'',404)
  const ready=(await api(seller)).lots.find(p=>p.id===first)
  assert.equal(ready.modelReview.declared,'GTX 1070')
  assert.equal(ready.modelReview.detected,model)
  await action(seller,'publish',first,{},400)
  await action(seller,'edit',first,{price:9999,modelReview:null})
  await action(seller,'publish',first,{},400)
  await action(buyer,'confirmModel',first,{token:receipt.id},403)
  await action(seller,'confirmModel',first,{token:'expired'},409)
  await action(seller,'confirmModel',first,{token:ready.modelReview.token})
  assert.equal((await api(seller)).lots.find(p=>p.id===first).state,'ready')
  await action(seller,'publish',first)
  await checkPicture(buyer,200)
  const packet=await req(pub)
  assert(verify('sha256',Buffer.from(packet.payload),{key:createPublicKey({key:Buffer.from(packet.publicKey,'base64'),type:'spki',format:'der'}),dsaEncoding:'ieee-p1363'},Buffer.from(packet.signature,'base64')))
  assert(!JSON.stringify(packet).includes(original.unit))
  const trusted=hash(Buffer.from(packet.publicKey,'base64'))
  assert.equal(verifyPassport(packet,trusted,receipt.id).lot,first)
  assert.throws(()=>verifyPassport(packet,hash('other'),receipt.id))
  assert.throws(()=>verifyPassport({...packet,payload:packet.payload+' '},trusted,receipt.id))
  assert.throws(()=>verifyPassport(packet,trusted,first))
  assert(!packet.payload.includes(original.unit))
  assert.equal(JSON.parse(packet.payload).summary.identified,true)
  const rating=JSON.parse(packet.payload).summary.condition
  assert.deepEqual([rating.version,rating.score,rating.grade,rating.stars],['BB-2',100,'A',5])
  assert.notEqual(rating.confidence,'высокая')
  assert.ok(rating.coverage>0&&rating.coverage<100)
  assert.equal((await api(buyer)).lots[0].grade,rating.grade)
  assert.equal(JSON.parse(packet.payload).ticks,81)
  assert.equal(JSON.parse(packet.payload).summary.values.gpuProof,1)
  assert.equal(JSON.parse(packet.payload).summary.values.gfxFps,40)
  const measured=JSON.parse(packet.payload).summary.values
  for(const [key,value] of Object.entries({dx12Checks:196608,dx12Errors:0,dx12Sec:1.75,dx12Batches:3,
      rtChecks:65536,rtErrors:0,rtHits:32896,rtMisses:32640,vkChecks:262144,vkErrors:0,vkApiMinor:2,
      vramInitialCheckedMiB:4096,vramWarmCheckedMiB:4096,vramInitialErrors:0,vramWarmErrors:0}))
    assert.equal(measured[key],value,key)
  assert.equal(JSON.parse(packet.payload).summary.values.dxProfileSec,599)
  assert.equal(JSON.parse(packet.payload).summary.values.dxMode,2)
  assert.equal(JSON.parse(packet.payload).summary.values.dxLoad,76)
  await action(seller,'edit',first,{hardwareCheck:{model:'other'},price:11111})
  assert.equal((await api(buyer)).lots[0].hardwareCheck.model,model)
  assert(!(await api(buyer)).me.admin)
  const purchase=async ref=>{
    const order=(await action(buyer,'buy',ref)).next
    await job(buyer,order,'recheck',403)
    await action(buyer,'receive',order)
    await job(seller,order,'recheck',403)
    await action(buyer,'check',order,{},400)
    return order
  }
  const ord=await purchase(first)
  const mismatch=await report(buyer,ord,hash('second'),42)
  assert.equal(mismatch.comparison,'MISMATCH')
  assert.equal(mismatch.card.rows.length,22)
  assert.equal(mismatch.card.rows.find(r=>r[0]==="GPU ≥ 90 %")[1],"0 с")
  assert(mismatch.card.groups.flatMap(([,rows])=>rows).some(([label])=>label.includes('Уникальная выборка VRAM')))
  assert(Buffer.byteLength(JSON.stringify(mismatch))<65536)
  assert.equal((await api(buyer)).orders[0].state,'dispute')
  await action(buyer,'resolve',ord,{note:'no'},403)
  const other=await create('rtx2060')
  await report(seller,other,original.unit,41,{stale:true})
  await report(seller,other,original.unit,43,{seconds:1800,width:3840})
  assert.equal(store.db.prepare("select count(*) n from activity where action='duplicate-unit-review' and ref=?").get(other).n,1)
  await action(seller,'publish',other)
  const ord2=await purchase(other)
  const missing=await report(buyer,ord2,null,44)
  assert.equal(missing.comparison,'UNVERIFIABLE')
  await action(buyer,'check',ord2,{reportId:missing.id,confirm:true},400)
  await ops(buyer,{action:'diagnostics',enabled:true})
  const gap=await report(buyer,ord2,original.unit,45,{incomplete:true})
  assert.equal(gap.state,'incomplete')
  assert.equal(gap.comparison,'PARTIAL MATCH')
  assert((await ops(moderator,{action:'status'})).errors.length>0)
  await ops(buyer,{action:'diagnostics',enabled:false})
  assert.equal((await ops(moderator,{action:'status'})).errors.length,0)
  const lighter=await report(buyer,ord2,original.unit,46,{seconds:1200,width:1920})
  assert.equal(lighter.comparison,'PARTIAL MATCH')
  await action(buyer,'check',ord2,{reportId:lighter.id,confirm:true},400)
  const good=await report(buyer,ord2,original.unit,47,{seconds:1800,width:3840})
  assert.equal(good.comparison,'MATCH')
  await action(buyer,'check',ord2,{reportId:missing.id,confirm:true},400)
  const saved=store.db.prepare('select buyerReport from order_passports where orderId=?').get(ord2).buyerReport
  const setReport=store.db.prepare('update order_passports set buyerReport=? where orderId=?')
  setReport.run(JSON.stringify({...JSON.parse(saved),message:'unverified'}),ord2)
  const altered=(await api(buyer)).orders.find(o=>o.id===ord2)
  assert.equal(altered.invalidSignature,true)
  assert.equal(altered.buyerReport,null)
  await action(buyer,'check',ord2,{reportId:good.id,confirm:true},400)
  setReport.run(saved,ord2)
  await action(buyer,'check',ord2,{reportId:good.id,confirm:true})
  assert.equal((await api(seller)).orders.find(o=>o.id===ord2).state,'done')
  const installation='a'.repeat(32)
  await action(seller,'linkTester','',{installation,link:true})
  assert.deepEqual((await api(seller)).prefs.linkedTesters,[installation])
  assert(!(await api(buyer)).prefs.linkedTesters?.length)
  await action(seller,'linkTester','',{installation,link:false})
  assert.deepEqual((await api(seller)).prefs.linkedTesters,[])
  const draft=(await action(seller,'create','',{fromTester:true,cat:'gpu'})).next
  assert(!(await api(buyer)).lots.some(l=>l.id===draft))
  await action(seller,'publish',draft,{},400)
  const confirmation=await report(seller,draft,hash('new device'),48)
  const edited=(await api(seller)).lots.find(l=>l.id===draft)
  assert.equal(edited.state,'ready')
  assert.equal(edited.name,model)
  assert.equal(edited.hardwareCheck.id,confirmation.id)
  assert.equal(confirmation.face.code,'GPU-'+new Date(edited.hardwareCheck.finished).getUTCFullYear()+'-'+draft.replaceAll('-','').slice(0,12).toUpperCase())
  assert.equal(confirmation.face.score,edited.hardwareCheck.condition.score)
  assert.equal(confirmation.face.vbios,'unknown')
  assert.equal(confirmation.face.sessionBound,edited.hardwareCheck.sessionBound===true)
  assert.equal(edited.price,0)
  await action(seller,'publish',draft,{},400)
  await action(seller,'edit',draft,{city:'Москва',price:9999})
  await action(seller,'publish',draft,{},400)
  await action(seller,'edit',draft,{photo:image})
  assert(!(await api(buyer)).lots.some(l=>l.id===draft))
  await action(seller,'publish',draft)
  const save=join(dir,'saved')
  await saveCopy(store,save)
  const restored=open(save)
  assert.equal(restored.authority.passport(receipt.id).signature,packet.signature)
  assert.equal(restored.db.prepare('select count(*) n from sessions').get().n,0)
  restored.db.close()
  store.db.prepare("UPDATE attestations SET evidence='changed' WHERE id=?").run(receipt.id)
  await req(pub,null,'',404)
  assert.equal((await api(buyer)).lots.find(l=>l.id===first).invalidSignature,true)
})

test('Only public update channels and content-addressed objects are served',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'bb-update-')),store=open(dir)
  const origin='http://127.0.0.1:39148'
  const server=application(store,origin,join(dir,'ByteBridge-Setup.exe'))
  server.listen(39148,'127.0.0.1');await once(server,'listening')
  t.after(()=>{server.close();store.db.close()})
  mkdirSync(join(dir,'updates','objects'),{recursive:true})
  const obj='objects/'+'a'.repeat(64)+'.bin'
  for(const name of ['stable.json','dev.json',obj,'private.pem','objects/bad.bin']){
    writeFileSync(join(dir,'updates',name),'test')
    const r=await fetch(origin+'/updates/'+name)
    if(name==='private.pem'||name==='objects/bad.bin')assert.notEqual(r.status,200)
    else {assert.equal(r.status,200);assert.equal(await r.text(),'test')}
  }
})

for(const interrupted of [false,true])test('Level plans bind signed duration, checkpoints and buyer settings for every category'+(interrupted?' after restart':''),t=>{
  let time=Date.now()
  const {db,authority}=open(mkdtempSync(join(tmpdir(),'bb-levels-')),()=>time)
  t.after(()=>db.close())
  // Simulate the Windows protocol without waiting through the 24-hour budgets.
  db.exec('BEGIN')
  const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
  const publicKey=pair.publicKey.export({format:'der',type:'spki'}).toString('base64')
  function run(kind,level,seconds,step,phases,extra,results,passes=1024,elapsed=seconds,order=null){
    const ref=order??randomBytes(18).toString('hex')
    const actor=order?'buyer':'seller'
    if(!order)db.prepare('INSERT INTO lots(id,seller,data,state,created) VALUES(?,?,?,?,?)')
      .run(ref,actor,JSON.stringify({name:model,cat:kind}),'draft',time)
    const {ticket}=authority.issue(actor,{ref,purpose:order?'recheck':'sale'})
    const {job,challenge,sellerPlan}=authority.claim({ticket,publicKey})
    assert(db.prepare('SELECT expires FROM jobs WHERE id=?').get(job).expires>time+seconds*1000)
    if(order)assert.deepEqual(sellerPlan,{kind,seconds,gpuMode:0,renderWidth:0,level})
    const envelope=data=>{
      const bytes=Buffer.from(JSON.stringify({job,...data}))
      return {payload:bytes.toString('base64'),signature:sign('sha256',bytes,{key:pair.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64')}
    }
    const plan={kind,level,seconds,write:false,...(kind==='gpu'?{gpuMode:results.dxMode,renderWidth:results.dxWidth}:{})}
    const start=time,samples=[],temp=order?32:30
    const binding=interrupted?hash('device/'+job):undefined
    let nonce=challenge,seq=0,next=0,offset=0,pause=0
    for(let sec=0;;sec=Math.min(sec+step,elapsed)){
      const phase=phases(sec)
      // A single short burst. The two boundary intervals do not count as either 70–85 or 90+.
      const load=results.dxPulseCount===1?(sec>=900&&sec<=908?100:75):results.dxLoad
      samples.push({sec,phase,...(kind==='mb'?{}:{temp}),...(phase==='render'?{load}:phase==='gpuWarmup'?{load:100}:{}),
        ...(results.dxMode===3?{hotspot:48,memoryC:44}:{}),
        ...(kind==='ram'?{hotspot:null,memoryC:35,mhz:1800,memoryMhz:null,watts:null,rpm:null,load:40,rate:null}:{})})
      time=start+sec*1000+pause
      if(sec>=next){
        nonce=authority.receive(envelope({seq:seq++,nonce,binding,samples:samples.slice(offset)}),true).nonce
        offset=samples.length;next=sec+15
      }
      if(interrupted&&sec===(results.dxWarmupSec?1890:120)){
        // The worker has a safe checkpoint. Simulate an additional
        // live packet after that point, then a reboot before another safe save.
        const tail=[{...samples.at(-1),sec:sec+15}]
        time+=15000
        authority.receive(envelope({seq,nonce,binding,samples:tail}),true)
        pause=3600000
        time=start+sec*1000+pause
        const packet={resume:true,binding,challenge,atSec:sec,offset:samples.length,request:hash('restart')}
        const restart=changes=>authority.receive(envelope({...packet,...changes}),true)
        assert.throws(()=>restart({binding:hash('changed')}),{status:409})
        assert.throws(()=>restart({atSec:sec+75}),{status:409})
        const accepted=restart({})
        assert.throws(()=>restart({}),{status:409})
        assert.notEqual(nonce,accepted.nonce)
        assert.equal(accepted.seq,seq)
        assert.equal(accepted.count,offset)
        nonce=accepted.nonce
        samples.push({...samples[0],sec})
        if(results.smartSamples)results.smartSamples++
        results.resumeCount=1
      }
      if(sec===elapsed)break
    }
    if(['gpu','ram','cpu'].includes(kind))Object.assign(results,{
      idleC:temp,meanC:temp,marginC:results.stopC-temp,activeSec:seconds/2,tempSamples:samples.length-1-(interrupted?1:0),
      ...Object.fromEntries(Array.from({length:Math.min(30,seconds/60)},(_,i)=>['minute'+(i+1),temp]))
    })
    if(kind==='gpu')gpuProof(samples,seconds,results)
    const report={version:'0.8.0',started:new Date(start).toISOString(),finished:new Date(time).toISOString(),
      plan,samples,passes,elapsed,results,facts:extra,model,vendor,state:'completed',reason:'',errors:0,missing:[],
      unitHash:hash(kind),configuration:hash('cfg'),snapshot:hash('snap')}
    const submit=changes=>authority.receive(envelope({challenge,last:nonce,seq,report:{...report,...changes}}),false)
    const reject=(changes,status=400)=>assert.throws(()=>submit(changes),{status})
    if(kind==='cpu'){
      for(const value of [-1,4,1.5,'1',null])reject({plan:{...plan,level:value}})
      reject({plan:{...plan,seconds:seconds+1}})
      for(const local of [{localTask:'cpu'},{cpuWork:'cores'},{cacheLevel:1},{cacheKiB:16},{steady:true},{ramMiB:64}])
        reject({plan:{...plan,...local}})
      if(results.cpuEngine===2){
        for(const invalid of [{cpuLogicalTested:9},{cpuCoreErrors:1},{cpuCoreComplete:3},{cpuMixedChecks:0},{cpuLowBatches:0}])
          reject({results:{...results,...invalid}})
      }
      if(order)reject({plan:{...plan,level:0}},409)
      else reject({results:{...results,rampSec:99}})
    }
    if(kind==='ssd'){
      reject({plan:{...plan,write:true}})
      reject({results:{...results,extendedComplete:0}})
      reject({results:{...results,readCoveragePct:99.99}})
      reject({results:{...results,smartSamples:2}})
    }
    if(results.dxMode===3){
      reject({results:{...results,dxAdaptive:2}})
      if(results.dxLoad>95)reject({results:{...results,dxAdaptive:undefined}})
    }
    if(results.dxWarmupSec){
      for(const dxWarmupSec of [-1,60.01,59.999,undefined,58])
        reject({results:{...results,dxWarmupSec}})
      reject({elapsed:seconds})
      reject({samples:samples.map(s=>s.phase==='gpuWarmup'?{...s,phase:'render'}:s)})
      reject({samples:samples.map(s=>s.sec===1650?{...s,temp:results.stopC}:s)})
      reject({samples:samples.map(s=>s.sec===1651?{...s,temp:null}:s)})
      reject({samples:samples.map(s=>s.sec===1652?{...s,sec:1648}:s)})
      reject({samples:samples.map(s=>s.sec===1700?{...s,load:0}:s)})
      reject({results:{...results,dxObservedSec:seconds/2+1}})
    }
    if(results.dx70Sec!=null){
      reject({results:{...results,dx70LongestSec:800}})
      reject({results:{...results,dxAdaptive:1}})
      reject({results:{...results,dxPulseCount:undefined}})
      reject({results:{...results,dx70Sec:1234,dx70LongestSec:1234}})
    }
    if(kind==='mb')reject({results:{...results,boardPnpScans:1}})
    if(kind==='ram'){
      reject({results:{...results,minute30:55}})
      if(results.ramProof){
        reject({plan:{...plan,localTask:'ram',ramPercent:80}})
        reject({plan:{...plan,ramAutoTime:true}})
        reject({plan:{...plan,ramThreads:2}})
        reject({results:{...results,ramHoldSec:9}})
        reject({results:{...results,ramCompletedPatterns:10}})
        reject({results:{...results,ramCoveragePct:50}})
        if(interrupted)reject({results:{...results,ramSeriesBase:6}})
      }
    }
    if(interrupted){
      reject({results:{...results,resumeCount:0}},409)
      assert.equal(db.prepare('SELECT paused FROM recovery_keys WHERE job=?').get(job).paused,pause)
    }
    const answer=submit({})
    assert.equal(answer.state,'completed',kind)
    const record=authority.read(answer.id).a
    assert.equal(record.live,true)
    assert.equal(record.summary.level,level)
    assert.equal(record.summary.seconds,seconds)
    if(results.dxWarmupSec){
      assert.equal(record.summary.elapsed,seconds+60)
      assert.equal(record.summary.values.dxFlowVersion,1)
      assert.equal(record.summary.values.dxCalReady,0)
      assert.equal(record.summary.values.dxCalLoad,32)
      assert.equal(record.summary.values.dxLoad,77)
      assert.equal(record.summary.values.dxHighSec,0)
      assert.equal(record.summary.values.dxProfileSec,seconds/2-(interrupted?2:1))
      assert.equal(record.summary.values.tBin15,temp)
      assert.equal(record.summary.values.dxMin0%128,78)
    }
    if(results.dxPulseCount===1){
      const evidence=bbLoadSummary(record.summary)
      assert(evidence.adaptive.passed)
      assert.equal(evidence.status,'Не подтверждена')
    }
    if(order){
      assert.equal(answer.comparison,kind==='cpu'?'UNVERIFIABLE':'MATCH')
      if(kind==='cpu')assert.equal(record.summary.identified,false)
      assert(answer.card.rows.some(([title])=>title==='Уровень'))
      assert(Buffer.byteLength(JSON.stringify(answer))<=65536)
    }
    return {ref,id:answer.id}
  }
  // A new CPU report and an older buyer client must remain interoperable,
  // including when the signed seller test continues from a checkpoint.
  const cpuProof={cpuEngine:2,workers:8,cpuPeakWorkers:8,cpuLowBatches:4,cpuHighBatches:12,
    cpuCoreAvailable:1,cpuCoreComplete:1,cpuCoreErrors:0,cpuLogicalTotal:8,cpuLogicalTested:8,
    cpuPhysicalTotal:4,cpuPhysicalTested:4,cpuLogicalSkipped:0,cpuCoreBatches:8,cpuCoreSec:.15,
    cpuMixedMiB:64,cpuMixedChecks:65536,cpuCacheL1Checks:128,cpuCacheL2Checks:256,cpuCacheL3Checks:0,
    cpuVectorErrors:0,cpuFpuChecks:2048,cpuSse2Checks:2048,cpuAvxChecks:0,cpuAvx2Checks:0,cpuAvx512Checks:0}
  const cpu=order=>run('cpu',1,900,1,t=>!t?'idle':t<30?'ramp':t<720?'stress':'bench',
    {'Ядра':'4','Потоки':'8'},{stopC:82,sha256MiBs:100,shaErrors:0,cpuFloatErrors:0,cpuFloatChecks:16384,
      cpuIntegerChecks:16384,cpuIntegerErrors:0,rampSec:30,stressSec:690,benchSec:180,...(order?{}:cpuProof)},1024,900,order)
  const {ref,id}=cpu()
  const order=randomBytes(18).toString('hex')
  db.prepare("UPDATE lots SET state='reserved' WHERE id=?").run(ref)
  db.prepare("INSERT INTO orders(id,buyer,lot,state,created) VALUES(?,'buyer',?,'received',?)").run(order,ref,time)
  db.prepare('INSERT INTO order_passports(orderId,saleRef) VALUES(?,?)').run(order,id)
  cpu(order)
  run('mb',2,1800,15,()=> 'pnp',{BIOS:'1.2','Опрошено устройств PnP':'82'},
    {pnpGroupErrors:0,boardPnpErrors:0,boardObservationSec:1800,boardPnpScans:41,boardPnpDevices:82,boardPnpAdded:0,boardPnpRemoved:0})
  run('ram',3,14400,.75,t=>!t?'idle':t%60<30?'fill':'verify',{'ОЗУ, МиБ':'8192'},
    {stopC:70,ramPatterns:12,ramErrors:0,bufferMiB:64,ramVerifiedMiB:65536,fillSec:7200,verifySec:7200})
  run('ram',1,1800,1,t=>!t?'idle':t%60<30?'fill':'verify',{'ОЗУ, МиБ':'16384'},
    {stopC:70,ramPatterns:12,ramErrors:0,bufferMiB:8192,ramVerifiedMiB:16*8192,fillSec:900,verifySec:900,
      ramSeriesBase:interrupted?4:0,
      ramEngine:2,ramWorkers:4,ramThreadLimit:8,ramStage:6,ramHoldSec:10,ramHoldTargetSec:10,
      ramControllerDone:1,ramControllerMiB:8192,ramRetentionDone:1,ramRetentionMiB:8192,
      ramProof:1,ramCompletedPatterns:12,ramTargetMiB:8192,ramCheckedMiB:8192,ramLimit:0,ramCoveragePct:80,
      ramInversions:16,ramRestoredMiB:8*8192,availableRamMiB:10240,availableCommitMiB:12288,
      ramMinMiB:1550,commitMinMiB:3700},16)
  run('gpu',3,5400,1,t=>!t?'idle':t<540?'vram':t<1620?'stress':t<1680?'gpuWarmup':t<4380?'render':t<4920?'warmVram':'bench',
    facts,{stopC:80,gpuPreflightErrors:0,vramPatterns:12,dxWarmupSec:60,dxWarmupDraws:200,dxWarmupReady:0,
      dxFlowVersion:1,dxCalReady:0,dxCalLoad:32,dxCalIterations:96,dxCalBatch:1,dxCalLatencyMs:35,
      dxFrames:600,dxPixels:600*3840*2160,dxWidth:3840,dxHeight:2160,dxFps:20,dxActiveSec:30,dxErrors:0,dxMode:2,dxLoad:77,
      vramSec:540,stressSec:1080,renderSec:2700,warmVramSec:540,benchSec:540,vramRounds:24,vramInitialRounds:12,vramWarmRounds:12,
      integerRuns:8,vramErrors:0,computeErrors:0,integerErrors:0,checkedGflops:312},1024,5460)
  for(const evidence of [
    {}, // Plain standard mode without pulse extensions.
    {dxLoad:76,dxPulseCount:2,dxObservedSec:1349,dxTargetSec:1349,dxHighSec:0,dxLongestHighSec:0},
    {dxLoad:75.17,dxPulseCount:1,dxObservedSec:1349,dxTargetSec:1339,dxHighSec:8,dxLongestHighSec:8,dx70Sec:1349,dx70LongestSec:1349},
    {dxLoad:86,dxPulseCount:0,dxObservedSec:1349,dxTargetSec:0,dxHighSec:0,dxLongestHighSec:0,dx70Sec:1349,dx70LongestSec:1349},
    ...[94,99,100].map(dxLoad=>({dxMode:3,dxLoad,dxAdaptive:1,dxObservedSec:1349,dxHighSec:1349,dxLongestHighSec:1349,dxTargetSec:1349}))
  ])run('gpu',2,2700,1,t=>!t?'idle':t<270?'vram':t<810?'stress':t<2160?'render':t<2430?'warmVram':'bench',
    facts,{stopC:80,gpuPreflightErrors:0,vramPatterns:12,vramSegments:4,vramHostWords:24576,
      dxFrames:600,dxPixels:600*640*360,dxWidth:640,dxHeight:360,dxFps:20,dxActiveSec:30,dxErrors:0,dxMode:2,dxLoad:77,...evidence,
      vramSec:270,stressSec:540,renderSec:1350,warmVramSec:270,benchSec:270,vramRounds:24,vramInitialRounds:12,vramWarmRounds:12,
      integerRuns:8,vramErrors:0,computeErrors:0,integerErrors:0,vramBufferMiB:64,checkedGflops:200})
  const disk={'Ёмкость, байт':String(1024*1048576),SMART:'Good','Интерфейс':'SATA'}
  const read={readMaxMs:4,readP50Ms:1,readP95Ms:2,readP99Ms:3,readMeanMs:1,readIOPS:50,readErrors:0,slowReads:0}
  run('hdd',2,3600,1,t=>t?'read':'smart',disk,{...read,stopC:48,pending:0,reallocated:0,
    smartSamples:3603,readOps:512,readUniqueMiB:512,sampleMiB:512,sampleReadMiBs:40,readCoveragePct:50,readSec:3600},512,3602)
  run('ssd',3,86400,24,t=>t?'extended':'smart',disk,{...read,stopC:60,smartSamples:86000,readOps:1024,
    readUniqueMiB:1024,extendedMiB:1024,extendedReadMiBs:40,readCoveragePct:100,readSec:86398,extendedComplete:1})
  db.exec('ROLLBACK')
})
