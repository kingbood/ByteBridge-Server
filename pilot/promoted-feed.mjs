import {randomUUID,randomInt} from 'node:crypto'
import {requireThat as check} from './ledger.mjs'

const minute=60_000, windowMs=30*minute
const sorts=['relevant','new','asc','desc','rating','popular']
const key=v=>typeof v==='string'&&/^[\w.:-]{1,80}$/.test(v)
const region=v=>String(v||'').trim().toLowerCase().replaceAll('ё','е').replace(/[\s,‐‑–-]+/g,' ')
const active="p.stoppedAt IS NULL AND p.startsAt<=? AND p.endsAt>?"
const publicLot="FROM lots l JOIN members m ON m.id=l.seller AND m.blocked=0"
const listing="l.state='published' AND json_valid(l.data) AND COALESCE(json_extract(l.data,'$.invalidSignature'),0)=0"

// The API runs inside the existing authenticated BEGIN IMMEDIATE transaction.
// Page tickets are short-lived and process-local. They are never analytics:
// a slot is charged with a viewable impression only after the browser event.
export function promotedFeed({db,clock=Date.now,share=()=>20,validate=()=>true}){
  db.exec(`CREATE TABLE IF NOT EXISTS bb_listing_events(
    viewer TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    lot TEXT NOT NULL REFERENCES lots(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('impression','view','click','favorite','dialog')),
    campaign TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL,
    bucket INTEGER NOT NULL, PRIMARY KEY(viewer,lot,kind,bucket,campaign)
  );
  CREATE INDEX IF NOT EXISTS bb_listing_metrics ON bb_listing_events(lot,created);
  CREATE INDEX IF NOT EXISTS bb_listing_rotation ON bb_listing_events(campaign,kind,created);
  CREATE INDEX IF NOT EXISTS bb_listing_attribution ON bb_listing_events(viewer,lot,created DESC);`)
  const all=(q,...args)=>db.prepare(q).all(...args)
  const one=(q,...args)=>db.prepare(q).get(...args)
  const tickets=new Map()
  function viewer(actor){
    check(typeof actor==='string'&&one('SELECT id FROM members WHERE id=? AND blocked=0',actor),403)
  }
  function visible(r){
    const data=JSON.parse(r.data)
    return data&&typeof data==='object'&&!data.invalidSignature&&validate(r,data)
  }
  function feed(actor,{ids,size=ids?.length,sort='relevant',region:city='',home=false}={}){
    viewer(actor)
    check(Array.isArray(ids)&&ids.length<=5000&&ids.every(key)&&sorts.includes(sort)&&
      Number.isSafeInteger(size)&&size>=0&&size<=5000&&typeof home==='boolean'&&
      typeof city==='string'&&city.length<=160)
    const now=clock(),local=region(city)
    // Only IDs left by the existing search, diagnostic and build compatibility
    // filters can participate. SQL independently rechecks public eligibility.
    const distinct=[...new Set(ids)]
    const rows=all(`SELECT l.id,l.seller,l.created,p.id AS campaign,p.endsAt,
      CASE WHEN p.id IS NOT NULL THEN l.data END AS data,
      json_extract(l.data,'$.publishedAt') AS publishedAt,json_extract(l.data,'$.city') AS city,
      (SELECT max(b.created) FROM bb_bumps b WHERE b.lot=l.id AND b.actor=l.seller AND b.created<=?) AS bumped,
      (SELECT count(*) FROM bb_listing_events e WHERE e.campaign=p.id AND e.kind='impression') AS served
      FROM json_each(?) j JOIN lots l ON l.id=j.value JOIN members m ON m.id=l.seller AND m.blocked=0
      LEFT JOIN bb_promotions p ON p.lot=l.id AND p.actor=l.seller AND ${active}
      WHERE ${listing} ORDER BY j.key`,now,JSON.stringify(distinct),now,now)
    const pool=[]
    for(const row of rows){
      const nearby=!local||region(row.city)===local
      if(!home&&!nearby)continue
      // The signed catalogue can include large diagnostic reports. Recheck
      // attestations only for promotion candidates and when recording events.
      if(row.campaign&&!visible(row))continue
      const initial=Number(row.publishedAt)||row.created
      pool.push({...row,data:undefined,nearby,rankAt:Math.max(initial,row.bumped||0)})
    }
    const limit=Math.min(size,pool.length)
    const configured=share()
    const percent=Number.isFinite(configured)?Math.max(0,Math.min(20,configured)):0
    const cap=Math.floor(limit*percent/100)
    const eligible=pool.filter(x=>x.campaign&&x.seller!==actor&&x.nearby)
    // Give each seller just one candidate. A seller with many listings should
    // not have more chances than one with a single listing in an equal tie.
    const bySeller=new Map()
    for(const x of eligible){
      const group=bySeller.get(x.seller)||{served:0,tie:randomInt(0x7fffffff),items:[]}
      group.served+=x.served
      group.items.push({...x,tie:randomInt(0x7fffffff)})
      bySeller.set(x.seller,group)
    }
    const rotation=(a,b)=>a.served-b.served||a.tie-b.tie
    const selected=new Map()
    for(const group of [...bySeller.values()].sort(rotation).slice(0,cap)){
      const item=group.items.sort(rotation)[0]
      selected.set(item.id,item)
    }
    const separate=sort!=='relevant'
    if(!separate)pool.sort((a,b)=>Number(b.nearby)-Number(a.nearby)||b.rankAt-a.rankAt)
    const placements=separate?pool.filter(r=>selected.has(r.id)).map(r=>r.id):[...selected.keys()]
    const items=pool.filter(r=>!selected.has(r.id)).slice(0,limit-placements.length).map(r=>r.id)
    if(separate)items.unshift(...placements)
    else placements.forEach((id,i)=>items.splice(1+Math.floor(i*limit/placements.length),0,id))
    const ticket=randomUUID(),until=Math.min(now+10*minute,...[...selected.values()].map(x=>x.endsAt))
    for(const [id,p] of tickets)if(p.until<=now)tickets.delete(id)
    while(tickets.size>=256)tickets.delete(tickets.keys().next().value)
    const lanes=new Map(items.map(id=>[id,selected.get(id)?.campaign||'']))
    tickets.set(ticket,{actor,lanes,until})
    return {ok:true,ticket,now,until,items,placements,separate}
  }
  const insert=db.prepare(`INSERT OR IGNORE INTO bb_listing_events(viewer,lot,kind,campaign,created,bucket)
    VALUES(?,?,?,?,?,?)`)
  function save(viewer,lot,kind,campaign,now){
    const once=kind==='favorite'||kind==='dialog'
    const since=once?0:now-windowMs+1
    if(one(`SELECT 1 FROM bb_listing_events WHERE viewer=? AND lot=? AND kind=? AND created>=?
       AND (? OR campaign=?) LIMIT 1`,viewer,lot,kind,since,Number(once),campaign))return 0
    return Number(insert.run(viewer,lot,kind,campaign,now,once?0:Math.floor(now/windowMs)).changes)
  }
  function live(actor,lot,campaign,now){
    const row=one(`SELECT l.id,l.seller,l.data,p.id AS campaign ${publicLot}
      LEFT JOIN bb_promotions p ON p.lot=l.id AND p.actor=l.seller AND ${active}
      WHERE ${listing} AND l.id=? AND l.seller!=?`,now,now,lot,actor)
    return row&&(!campaign||campaign===row.campaign)&&visible(row)
  }
  function events(actor,{ticket,events}={}){
    viewer(actor)
    check(Array.isArray(events)&&events.length>0&&events.length<=40&&
      events.every(e=>key(e?.lot)&&['impression','click','view'].includes(e.kind)))
    const now=clock(),page=tickets.get(ticket)
    if(ticket!==undefined)check(page&&page.actor===actor&&now<page.until,409,'Обновите выдачу.')
    check(events.every(e=>e.kind==='view'?ticket===undefined:page?.lanes.has(e.lot)),400)
    let accepted=0
    for(const {lot,kind} of events){
      const campaign=page?.lanes.get(lot)||''
      if(!live(actor,lot,campaign,now))continue
      // A quick click also proves the card was seen. Never let a click or a
      // retried browser batch count a second impression.
      if(kind==='click')save(actor,lot,'impression',campaign,now)
      accepted+=save(actor,lot,kind,campaign,now)
    }
    return {ok:true,accepted}
  }
  // Internal only, called after the marketplace accepts an actual action.
  function record(actor,lot,kind){
    if(!key(lot)||!['dialog','favorite'].includes(kind))return false
    const now=clock()
    if(!live(actor,lot,'',now))return false
    const recent=one(`SELECT campaign FROM bb_listing_events
      WHERE viewer=? AND lot=? AND kind IN ('click','impression','view') AND created>?
      ORDER BY created DESC,rowid DESC LIMIT 1`,actor,lot,now-windowMs)
    return !!save(actor,lot,kind,recent?.campaign||'',now)
  }
  function metrics(lot,from,to,lane=''){
    const row=one(`SELECT count(*) FILTER(WHERE kind='impression') AS impressions,
      count(*) FILTER(WHERE kind='click') AS clicks,
      count(DISTINCT CASE WHEN kind IN ('click','view') THEN viewer END) AS uniqueViews,
      count(*) FILTER(WHERE kind='favorite') AS favorites,
      count(*) FILTER(WHERE kind='dialog') AS dialogs
      FROM bb_listing_events WHERE created>=? AND created<?
      ${lot?'AND lot=?':''} ${lane}`,from,to,...(lot?[lot]:[]))
    return {...row,ctr:row.impressions?Math.round(10000*row.clicks/row.impressions)/100:null}
  }
  function summary(from=0,to=clock()+1,lot=null){
    // Ledger amount is constrained to zero while real payments are disabled.
    // The quote, founder discount and test service price are never turnover.
    const spend=one(`SELECT coalesce(sum(amount),0) AS n FROM bb_promotion_log
      WHERE kind='promotion' AND source='payment' AND created>=? AND created<? ${lot?'AND lot=?':''}`,
      from,to,...(lot?[lot]:[])).n
    return {organic:metrics(lot,from,to,"AND campaign=''"),promoted:metrics(lot,from,to,"AND campaign!=''"),
      total:metrics(lot,from,to),spend}
  }
  function stats(actor,{lot}={}){
    viewer(actor)
    check(key(lot)&&one('SELECT id FROM lots WHERE id=? AND seller=?',lot,actor),404,'Объявление недоступно.')
    const now=clock()
    const history=all('SELECT created,source FROM bb_bumps WHERE actor=? AND lot=? ORDER BY created DESC',actor,lot)
    const result={ok:true,...summary(0,now+1,lot),bumps:history,current:null,comparison:null}
    const last=one('SELECT * FROM bb_promotions WHERE lot=? AND actor=? AND startsAt<=? ORDER BY startsAt DESC LIMIT 1',lot,actor,now)
    if(!last)return result
    const start=last.startsAt,end=Math.min(now+1,last.stoppedAt??last.endsAt,last.endsAt)
    const durationMs=end-start
    if(!last.stoppedAt&&last.endsAt>now)result.current=metrics(lot,start,end)
    if(durationMs<=0||one(`SELECT id FROM bb_promotions WHERE lot=? AND startsAt<?
      AND min(endsAt,coalesce(stoppedAt,endsAt))>? LIMIT 1`,lot,start,start-durationMs))return result
    const before=metrics(lot,start-durationMs,start),during=metrics(lot,start,end)
    if(before.impressions>=10&&during.impressions>=10)result.comparison={before,during,durationMs}
    return result
  }
  return {feed,events,record,stats,summary}
}
