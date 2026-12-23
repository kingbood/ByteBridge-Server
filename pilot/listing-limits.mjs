import {requireThat as check} from './ledger.mjs'
import {unpackPhotos} from '../app/photos.js'

const period=30*86400000
export function listingLimits({db,clock,ctl,rights}){
 const all=(q,...p)=>db.prepare(q).all(...p),one=(q,...p)=>db.prepare(q).get(...p),run=(q,...p)=>db.prepare(q).run(...p)
 db.exec(`CREATE TABLE IF NOT EXISTS bb_listing_slots(
  lot TEXT PRIMARY KEY REFERENCES lots(id) ON DELETE CASCADE,
  endsAt INTEGER NOT NULL, priority INTEGER NOT NULL DEFAULT 0
 );
 CREATE INDEX IF NOT EXISTS bb_slot_due ON bb_listing_slots(endsAt);
 CREATE INDEX IF NOT EXISTS bb_active_seller ON lots(seller,state);
 CREATE TRIGGER IF NOT EXISTS bb_release_slot AFTER UPDATE OF state ON lots
 WHEN old.state='published' AND new.state<>'published'
 BEGIN DELETE FROM bb_listing_slots WHERE lot=new.id; END;`)
 // Legacy listings have no end date. Grant a full window from first observation.
 function discover(){
  run(`INSERT OR IGNORE INTO bb_listing_slots(lot,endsAt)
   SELECT id,? FROM lots WHERE state='published'`,clock()+period)
 }
 discover()
 function rules(actor){
  const {tier,features}=rights(actor),{plans}=ctl.current().config,p=plans[tier]
  const limit=features.includes('limitListings')?p.listings:null
  return {tier,limit,renewalLimit:limit===null?null:Math.min(limit,plans.FREE.listings),
   media:{photos:features.includes('limitPhotos')?Math.min(30,p.photos):30,
    videos:features.includes('limitVideos')?Math.min(5,p.videos):5,maxBytes:3050000}}
 }
 function rows(actor){
  return all(`SELECT l.id lot,s.endsAt,s.priority FROM lots l JOIN bb_listing_slots s ON s.lot=l.id
   WHERE l.seller=? AND l.state='published' ORDER BY s.priority DESC,l.created DESC,l.id`,actor)
 }
 function usage(actor){
  const {limit,renewalLimit,media}=rules(actor),slots=rows(actor)
  return {media,listings:{used:one("SELECT count(*) n FROM lots WHERE seller=? AND state='published'",actor).n,limit,renewalLimit,
   slots:slots.map(({lot,endsAt})=>({lot,endsAt})),keep:slots.filter(x=>x.priority).map(x=>x.lot)}}
 }
 function keep(actor,lots){
  const {listings:{slots,renewalLimit}}=usage(actor)
  check(renewalLimit!==null&&Array.isArray(lots)&&lots.length<=renewalLimit&&new Set(lots).size===lots.length&&
    lots.every(id=>slots.some(x=>x.lot===id)),409,'Выберите свои активные объявления в пределах нового лимита.')
  run('UPDATE bb_listing_slots SET priority=0 WHERE lot IN (SELECT id FROM lots WHERE seller=?)',actor)
  for(const [i,id] of lots.entries())run('UPDATE bb_listing_slots SET priority=? WHERE lot=?',lots.length-i,id)
  return {ok:true}
 }
 function due(){
  const now=clock()
  for(const {seller} of all(`SELECT DISTINCT l.seller FROM bb_listing_slots s JOIN lots l ON l.id=s.lot
    JOIN accounts a ON a.id=l.seller WHERE s.endsAt<=? AND l.state='published'`,now)){
   const {limit}=rules(seller),active=rows(seller)
   const keep=new Set(active.slice(0,limit??active.length).map(x=>x.lot))
   for(const {lot,endsAt} of active){
    if(endsAt>now)continue
    if(keep.has(lot))run('UPDATE bb_listing_slots SET endsAt=? WHERE lot=?',endsAt+(1+Math.floor((now-endsAt)/period))*period,lot)
    else{
     const paid=one('SELECT endsAt FROM bb_promotions WHERE lot=? AND stoppedAt IS NULL AND endsAt>?',lot,now)
     if(paid)run('UPDATE bb_listing_slots SET endsAt=? WHERE lot=?',paid.endsAt,lot)
     else run("UPDATE lots SET state='ready' WHERE id=? AND state='published'",lot)
    }
   }
  }
 }
 function before(actor,b){
  if(!['create','edit','restore','publish'].includes(b?.type))return
  // Only moderation can restore hidden listings. Leave unauthorized requests
  // to the existing action check without disclosing the seller's plan or caps.
  if(b.type==='restore'&&!one('SELECT id FROM accounts WHERE id=? AND admin=1',actor))return
  const key=typeof b.id==='string'?b.id.trim().slice(0,180):''
  const publish=b.type==='publish'||b.type==='restore'
  const row=b.type==='create'?null:one('SELECT seller,state,photo,data FROM lots WHERE id=?',key)
  if(publish&&!row||row&&b.type!=='restore'&&row.seller!==actor)return
  const seller=row?.seller??actor
  if(!one('SELECT id FROM accounts WHERE id=?',seller))return
  const {tier,limit,media}=rules(seller)
  if(publish&&limit!==null&&row.state!=='published'){
   const n=one("SELECT count(*) n FROM lots WHERE seller=? AND state='published'",seller).n
   check(n<limit,409,'Достигнут лимит опубликованных объявлений. Тариф '+tier+' — '+limit+'. Снимите одно объявление или откройте «Подписка и услуги».')
  }
  const photos=publish?unpackPhotos(row.photo).length:Array.isArray(b.photos)?b.photos.length:b.photo?1:0
  const videos=publish?JSON.parse(row.data).videos:b.videos
  check(photos<=media.photos,409,'Достигнут лимит фотографий тарифа. Доступно '+media.photos+'.')
  check(videos===undefined||Array.isArray(videos)&&videos.length<=media.videos,409,'Превышен лимит видео тарифа. Доступно '+media.videos+'.')
 }
 return {usage,before,keep,due,discover}
}
