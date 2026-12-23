import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {promotionSchema} from './promotion-service.mjs'
import {promotedFeed} from './promoted-feed.mjs'
import {feedLayout} from '../app/feed-layout.js'

const hour=3_600_000
function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE members(id TEXT PRIMARY KEY,blocked INTEGER DEFAULT 0);
    CREATE TABLE accounts(id TEXT PRIMARY KEY);
    CREATE TABLE lots(id TEXT PRIMARY KEY,seller TEXT,state TEXT,created INTEGER,data TEXT);`)
  promotionSchema(db)
  const run=(s,...p)=>db.prepare(s).run(...p)
  const state={now:1_800_000_000_000,rate:20}
  const products=Array.from({length:40},(_,i)=>({id:'lot-'+i,price:200+i,cat:i%2?'cpu':'gpu',
    grade:i%4?'B':'A',seller:'seller-'+(i%12),name:'Товар '+i,city:i<30?'Орёл':'Тула'}))
  for(let i=0;i<12;i++){
    for(const user of ['seller-'+i,'user-'+i]){
      run('INSERT INTO members(id) VALUES(?)',user)
      run('INSERT INTO accounts VALUES(?)',user)
    }
  }
  for(const [i,p] of products.entries())run("INSERT INTO lots VALUES(?,?,'published',?,?)",p.id,p.seller,state.now-hour-i,JSON.stringify(p))
  const ids=products.map(p=>p.id)
  const promote=(i,ends=state.now+hour)=>run("INSERT INTO bb_promotions VALUES(?,?,?,?,?,NULL,'beta')",
    'promo-'+i,products[i].seller,ids[i],state.now,ends)
  const api=promotedFeed({db,clock:()=>state.now,share:()=>state.rate,validate:(r,d)=>!d.bad})
  const page=(params={},viewer='user-0')=>api.feed(viewer,{ids,...params})
  const track=(p,lot,kind='impression',viewer='user-0')=>api.events(viewer,{ticket:p.ticket,events:[{lot,kind}]}).accepted
  return {api,products,ids,promote,run,state,page,track}
}

test('Cap at 20%, no duplicates or repeated seller, lower admin cap and no campaign stacking',t=>{
  const {products,ids,promote,state,page}=setup(t)
  products.forEach((_,i)=>promote(i))
  for(const [rate,size,expected] of [[20,20,4],[20,40,8],[20,4,0],[20,15,3],[10,40,4],[0,20,0],[100,20,4]]){
    state.rate=rate
    const r=page({size,ids:[...ids,...ids]})
    assert.equal(r.placements.length,expected)
    assert.equal(new Set(r.items).size,size)
    assert.equal(new Set(r.placements.map(id=>products.find(p=>p.id===id).seller)).size,expected)
    assert(r.placements.every(id=>r.items.includes(id)))
  }
})

test('All selected filters constrain candidates; city, sold, invalid, hidden and blocked are excluded',t=>{
  const {products,ids,promote,page,run}=setup(t)
  products.forEach((_,i)=>promote(i))
  const subset=products.filter(p=>p.cat==='gpu'&&p.price<=226&&p.grade==='A'&&p.name.includes('Товар')).map(p=>p.id)
  const filtered=page({ids:subset,region:'ОРЕЛ'})
  assert.deepEqual(filtered.items.slice().sort(),subset.slice().sort())
  assert.equal(filtered.placements.length,1)
  assert(filtered.placements.every(id=>subset.includes(id)))
  run("UPDATE lots SET state='sold' WHERE id='lot-0'")
  run("UPDATE lots SET state='hidden' WHERE id='lot-1'")
  run("UPDATE members SET blocked=1 WHERE id='seller-2'")
  run("UPDATE lots SET data=json_set(data,'$.bad',1) WHERE id='lot-3'")
  const r=page({region:'орёл'})
  assert(!r.items.some(id=>ids.slice(0,4).includes(id)||ids.indexOf(id)>=30))
  const home=page({region:'Тула',home:true})
  assert(home.placements.length>0&&home.placements.every(id=>ids.indexOf(id)>=30))
  assert.throws(()=>page({},'seller-2'))
  assert.throws(()=>page({ids:['../bad']}))
})

test('Rotation uses actually seen promoted impressions; one seller gets at most one slot',t=>{
  const {ids,page,promote,track}=setup(t)
  promote(0);promote(1)
  const first=page({size:5})
  assert.equal(first.placements.length,1)
  assert.equal(track(first,first.placements[0]),1)
  assert.equal(track(first,first.placements[0]),0)
  assert.equal(track(first,first.placements[0],'click'),1)
  const next=page({size:5})
  assert.notEqual(next.placements[0],first.placements[0])
  assert(ids.includes(next.placements[0]))
})

test('Bump affects only relevance and never changes publication; explicit sorts keep separate blocks',t=>{
  const {products,ids,promote,page,run,state}=setup(t)
  run("INSERT INTO bb_bumps VALUES('b','seller-3','lot-39',?,'beta')",state.now)
  assert.equal(page().items[0],ids[39])
  assert.deepEqual(page({sort:'new'}).items,ids)
  for(const i of [1,9,14,32])promote(i)
  for(const sort of ['asc','desc','new','rating','popular']){
    const source=sort==='desc'?products.slice().reverse():products
    const response=page({ids:source.map(p=>p.id),sort})
    const {main,block}=feedLayout(source,40,response,sort)
    assert.equal(block.length,4)
    assert.deepEqual(main,source.filter(p=>!response.placements.includes(p.id)))
    assert.deepEqual(block,source.filter(p=>response.placements.includes(p.id)))
    const stale=feedLayout(source,40,{...response,items:['invalid',...ids.slice(1)]},sort)
    assert.deepEqual(stale.main,source)
    assert.equal(stale.ticket,null)
  }
  assert.deepEqual(feedLayout(products,15,null,'relevant').main,products.slice(0,15))
  const demo={id:'example',seller:'demo'}
  const mixed=[demo,...products]
  for(const sort of ['asc','relevant']){
    const layout=feedLayout(mixed,21,page({size:20,sort}),sort)
    assert.equal(layout.main[0],demo)
    assert.equal(layout.main.length+layout.block.length,21)
    assert(!layout.placements.has('example'))
  }
})

test('Only delivered active slots, no own views, no fabricated contacts, active expiration and stale tickets',t=>{
  const {api,ids,promote,page,run,state,track}=setup(t)
  const lot=ids[0]
  promote(0,state.now+1000)
  const owner=page({},'seller-0')
  assert.equal(owner.placements.length,0)
  assert.equal(track(owner,lot,'click','seller-0'),0)
  const r=page({size:5})
  assert.throws(()=>track(r,ids[35]))
  assert.throws(()=>track(r,lot,'click','user-1'))
  assert.throws(()=>track(r,lot,'dialog'))
  assert.throws(()=>api.stats('user-1',{lot}))
  assert.equal(api.stats('seller-0',{lot}).total.impressions,0)
  assert.equal(api.stats('seller-0',{lot}).total.ctr,null)
  state.now+=1000
  assert.throws(()=>track(r,lot))
  const now=page()
  assert(!now.placements.includes(lot))
  assert.equal(api.stats('seller-0',{lot}).current,null)
  run("UPDATE lots SET state='sold' WHERE id=?",lot)
  assert.equal(track(now,lot),0)
  assert.equal(api.record('user-0',lot,'favorite'),false)
})

test('Organic, promoted and unique metrics, CTR, contacts, spend and comparable time windows',t=>{
  const {api,ids,promote,page,run,state,track}=setup(t)
  const lot=ids[0],owner='seller-0',stats=()=>api.stats(owner,{lot})
  run("INSERT INTO bb_bumps VALUES('first','seller-0',?,?,'beta')",lot,state.now)
  for(let i=0;i<10;i++){
    const viewer='user-'+i,p=page({},viewer)
    assert.equal(track(p,lot,'impression',viewer),1)
    if(i===0)track(p,lot,'click',viewer)
  }
  api.events('user-1',{events:[{kind:'view',lot}]})
  assert.equal(stats().total.uniqueViews,2)
  state.now+=hour
  promote(0,state.now+2*hour)
  assert.equal(stats().comparison,null)
  for(let i=0;i<10;i++){
    const viewer='user-'+i,p=page({},viewer)
    assert.equal(track(p,lot,i<3?'click':'impression',viewer),1)
    assert.equal(track(p,lot,'impression',viewer),0)
  }
  for(const kind of ['favorite','dialog']){
    assert(api.record('user-2',lot,kind))
    assert(!api.record('user-2',lot,kind))
    assert(!api.record(owner,lot,kind))
  }
  state.now+=hour
  const report=stats()
  assert.deepEqual(report.promoted,{impressions:10,clicks:3,uniqueViews:3,favorites:1,dialogs:1,ctr:30})
  assert.equal(report.organic.ctr,10)
  assert.equal(report.total.ctr,20)
  assert.equal(report.total.uniqueViews,3)
  assert.deepEqual(report.total,api.summary().total)
  assert.deepEqual(report.current,report.promoted)
  assert.equal(report.comparison.before.impressions,10)
  assert.equal(report.comparison.during.impressions,10)
  assert.equal(report.bumps.length,1)
  assert.equal(report.spend,0)
  run("UPDATE lots SET state='archived' WHERE id=?",lot)
  assert.deepEqual(stats().promoted,report.promoted)
})
