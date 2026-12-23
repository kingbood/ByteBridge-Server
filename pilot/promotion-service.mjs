import {randomUUID} from 'node:crypto'
import {hash,requireThat as check} from './ledger.mjs'

const minute=60_000,hour=60*minute,day=24*hour
const options=[1,3,7]
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const validKey=v=>typeof v==='string'&&/^[\w.:-]{1,128}$/.test(v)
const live='p.stoppedAt IS NULL AND p.startsAt<=? AND p.endsAt>?'
const visible="JOIN lots l ON l.id=p.lot AND l.seller=p.actor AND l.state='published' JOIN members m ON m.id=l.seller AND m.blocked=0"
const campaign='p.id,p.lot,p.startsAt,p.endsAt,p.source'
const noQuota='Включённые поднятия закончились. Покупки требуют отдельного подтверждения и пока недоступны.'
const unavailable='Услуга доступна только для опубликованного объявления.'

export function promotionSchema(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS bb_promotions(
      id TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      lot TEXT NOT NULL REFERENCES lots(id) ON DELETE CASCADE, startsAt INTEGER NOT NULL,
      endsAt INTEGER NOT NULL CHECK(endsAt>startsAt), stoppedAt INTEGER, source TEXT NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS bb_open_promotion ON bb_promotions(lot) WHERE stoppedAt IS NULL;
    CREATE INDEX IF NOT EXISTS bb_seller_promotions ON bb_promotions(actor,endsAt);
    CREATE TABLE IF NOT EXISTS bb_bumps(
      id TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      lot TEXT NOT NULL REFERENCES lots(id) ON DELETE CASCADE, created INTEGER NOT NULL, source TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS bb_bump_rank ON bb_bumps(lot,created DESC);
    CREATE TABLE IF NOT EXISTS bb_bump_credits(
      id TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      remaining INTEGER NOT NULL CHECK(remaining>=0), expiresAt INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS bb_available_credits ON bb_bump_credits(actor,expiresAt);
    CREATE TABLE IF NOT EXISTS bb_bump_schedules(
      lot TEXT PRIMARY KEY REFERENCES lots(id) ON DELETE CASCADE,
      actor TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('active','paused')),
      weekdays TEXT NOT NULL, time TEXT NOT NULL, offset INTEGER NOT NULL,
      nextAt INTEGER, reason TEXT NOT NULL DEFAULT '');
    CREATE INDEX IF NOT EXISTS bb_schedule_time ON bb_bump_schedules(status,nextAt);
    CREATE INDEX IF NOT EXISTS bb_seller_schedules ON bb_bump_schedules(actor);
    CREATE TABLE IF NOT EXISTS bb_promotion_log(
      id TEXT PRIMARY KEY, actor TEXT REFERENCES accounts(id) ON DELETE SET NULL,
      issuer TEXT REFERENCES accounts(id) ON DELETE SET NULL, scope TEXT NOT NULL, request TEXT NOT NULL,
      lot TEXT REFERENCES lots(id) ON DELETE SET NULL, kind TEXT NOT NULL CHECK(kind IN ('promotion','credit','bump')),
      days INTEGER, count INTEGER NOT NULL, created INTEGER NOT NULL, endsAt INTEGER,
      source TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 0 CHECK(amount=0),
      durationHours INTEGER, base INTEGER, discount INTEGER, total INTEGER,
      UNIQUE(issuer,scope,request));
    CREATE INDEX IF NOT EXISTS bb_seller_services ON bb_promotion_log(actor,created DESC);
    CREATE INDEX IF NOT EXISTS bb_lot_services ON bb_promotion_log(lot,created DESC);`)
}

// Fixed local offset, in minutes east of UTC. ISO weekdays 1 (Mon) .. 7 (Sun).
function slot(s,from){
  const shift=s.offset*minute
  const [h,m]=s.time.split(':').map(Number)
  let at=Math.floor((from+shift)/day)*day-shift+h*hour+m*minute
  if(at<from)at+=day
  for(let i=0;i<7;i++,at+=day)if(s.weekdays.includes(new Date(at+shift).getUTCDay()||7))return at
  check(false,400,'Проверьте дни расписания.')
}
function schedule(row,until,interval){
  if(!row)return null
  const {lot,status,time,offset,nextAt,reason}=row
  const result={lot,status,weekdays:JSON.parse(row.weekdays),time,offset,nextAt,reason,planned:0}
  if(nextAt!==null)for(let at=nextAt;at<until;at=slot(result,at+interval))result.planned++
  return result
}

export function promotionService({db,clock,service,ctl,rights}){
  promotionSchema(db)
  const one=(sql,...args)=>db.prepare(sql).get(...args)
  const all=(sql,...args)=>db.prepare(sql).all(...args)
  const run=(sql,...args)=>db.prepare(sql).run(...args)
  function write(fn){
    const nested=db.isTransaction
    db.exec(nested?'SAVEPOINT bb_promotion_write':'BEGIN IMMEDIATE')
    try{
      const answer=fn()
      db.exec(nested?'RELEASE bb_promotion_write':'COMMIT')
      return answer
    }catch(error){
      db.exec(nested?'ROLLBACK TO bb_promotion_write; RELEASE bb_promotion_write':'ROLLBACK')
      throw error
    }
  }
  function seller(actor){
    check(validKey(actor)&&one('SELECT 1 FROM accounts a JOIN members m ON m.id=a.id WHERE a.id=? AND m.blocked=0',actor),403,'Нет доступа к услугам.')
  }
  function listing(lot,actor){
    check(validKey(lot),400,'Укажите объявление.')
    const row=one('SELECT seller,state FROM lots WHERE id=?',lot)
    check(row&&(actor===undefined||actor===row.seller),404,'Объявление не найдено.')
    return row
  }
  function context(actor,now){
    seller(actor)
    const {tier,state,features,endsAt}=rights(actor)
    const {config:c}=ctl.current()
    const {bumpIntervalHours:intervalHours,durations,testMode}=c.services
    const usage=service.quota(actor,now)
    const credits=one('SELECT coalesce(sum(remaining),0) n FROM bb_bump_credits WHERE actor=? AND expiresAt>?',actor,now).n
    const discount=features.includes('promotionDiscount')?c.plans[tier].discount:0
    const bump={price:c.prices.bump,intervalHours}
    const test=!!testMode&&ctl.allowed(actor)
    const quotes=options.map(days=>{
      const base=c.prices['day'+days],durationHours=durations[days]
      const total=Math.floor((base*(100-discount)+50)/100)
      const perDay=Math.round(total*24/durationHours)
      return {days,durationHours,base,discount,total,perDay,startsAt:now,endsAt:now+durationHours*hour}
    })
    for(const q of quotes){
      const reference=quotes[0].total*q.durationHours
      q.savingPercent=reference?Math.max(0,Math.round((reference-q.total*quotes[0].durationHours)*100/reference)):0
    }
    return {usage,credits,discount,bump,quotes,test,features,tier,state,endsAt,interval:intervalHours*hour}
  }
  function current(lot,now){
    return one('SELECT '+campaign+' FROM bb_promotions p WHERE p.lot=? AND '+live,lot,now,now)||null
  }
  function cooldown(lot,now,interval){
    const at=one('SELECT created FROM bb_bumps WHERE lot=? ORDER BY created DESC LIMIT 1',lot)?.created
    return at!=null&&at+interval>now?at+interval:null
  }
  const scheduleRow=lot=>one('SELECT * FROM bb_bump_schedules WHERE lot=?',lot)
  const horizon=c=>Math.min(c.usage.endsAt,c.endsAt??Infinity)
  function availability(c,published,nextAt){
    const blocked=!published?unavailable:c.state==='SUSPENDED'?'Подписка приостановлена.':''
    const bumpReason=blocked||(nextAt?'До следующего поднятия ещё не прошёл установленный интервал.':'')||
      (c.usage.bumps.remaining||c.credits||c.test?'':noQuota)
    const promotionReason=blocked||(c.usage.promotions.remaining||c.test?'':'Бесплатное продвижение недоступно. Покупки пока отключены.')
    const autoReason=blocked||(c.tier==='FREE'?'Для автоподнятия нужна действующая подписка PRO или BUSINESS.':
      !c.features.includes('autoBumps')?'Автоподнятие отключено.':!c.usage.bumps.remaining?'Включённые поднятия закончились.':'')
    return {bump:!bumpReason,bumpReason,promotion:!promotionReason,promotionReason,auto:!autoReason,autoReason,test:c.test}
  }
  function history(actor,lot){
    const columns='id,lot,kind,days,count,created,endsAt,source,amount,durationHours,base,discount,total'
    return actor===undefined
      ?all('SELECT '+columns+',actor,issuer FROM bb_promotion_log ORDER BY created DESC,rowid DESC LIMIT 150')
      :all('SELECT '+columns+' FROM bb_promotion_log WHERE actor=?'+(lot?' AND lot=?':'')+
        ' ORDER BY created DESC,rowid DESC LIMIT 100',actor,...(lot?[lot]:[]))
  }
  function summary(actor){
    const now=clock(),c=context(actor,now)
    const {usage,credits,discount,bump,quotes}=c
    const active=all('SELECT '+campaign+' FROM bb_promotions p '+visible+' WHERE p.actor=? AND '+live+' ORDER BY p.endsAt',actor,now,now)
    const schedules=all('SELECT * FROM bb_bump_schedules WHERE actor=? ORDER BY nextAt,lot',actor)
      .map(row=>schedule(row,horizon(c),c.interval))
    return {active,history:history(actor),schedules,usage,credits,discount,bump,quotes}
  }
  function detail(actor,lot){
    const row=listing(lot,actor)
    const now=clock(),c=context(actor,now)
    const {usage,credits,discount}=c
    const active=current(lot,now)
    const nextAt=cooldown(lot,now,c.interval)
    const quotes=active?c.quotes.map(q=>({...q,startsAt:active.endsAt,endsAt:active.endsAt+q.durationHours*hour})):c.quotes
    return {ok:true,lot,active,usage,credits,discount,quotes,bump:{...c.bump,nextAt},history:history(actor,lot),
      auto:schedule(scheduleRow(lot),horizon(c),c.interval),controls:availability(c,row.state==='published',nextAt)}
  }
  function adminStats(){
    const now=clock()
    return {active:one('SELECT count(*) n FROM bb_promotions p '+visible+' WHERE '+live,now,now).n,
      bumps:one('SELECT count(*) n FROM bb_bumps').n,
      scheduled:one("SELECT count(*) n FROM bb_bump_schedules WHERE status='active'").n,
      history:history(),popularity:options.map(days=>({days,count:one("SELECT count(*) n FROM bb_promotion_log WHERE kind='promotion' AND days=?",days).n}))}
  }

  // Every monetary operation is deliberately absent. A quote is retained for
  // transparency. The only settlement amount possible in this ledger is zero.
  function perform(issuer,input,scope){
    const {kind,request}=input
    const grant=scope==='admin',automatic=scope==='auto'
    const credit=kind==='credit',promotion=kind==='promotion'
    check(validKey(request),400,'Укажите ключ операции.')
    check(kind==='bump'||promotion||(grant&&credit),400,'Проверьте вид услуги.')
    const days=promotion?input.days:null,count=credit?input.count:1
    check((!promotion||options.includes(days))&&integer(count,1,1000),400,'Проверьте срок или количество.')
    const lot=credit?null:input.lot
    const listingRow=credit?null:listing(lot,grant?undefined:issuer)
    const actor=credit?input.target:listingRow.seller
    check(validKey(actor)&&(!grant||input.target==null||input.target===actor),400,'Проверьте получателя.')
    const replay=one('SELECT * FROM bb_promotion_log WHERE issuer=? AND scope=? AND request=?',issuer,scope,request)
    if(replay){
      check(replay.actor===actor&&replay.lot===lot&&replay.kind===kind&&replay.days===days&&replay.count===count,
        409,'Ключ уже использован для другой операции.')
      return
    }
    const now=clock(),c=context(actor,now),id=randomUUID()
    const before=grant?(promotion?current(lot,now):credit?{credits:c.credits}:{nextAt:cooldown(lot,now,c.interval)}):null
    let endsAt=null,quote=null,source='admin'
    if(credit){
      endsAt=c.usage.endsAt
      run('INSERT INTO bb_bump_credits VALUES(?,?,?,?)',id,actor,count,endsAt)
    }else{
      check(listingRow.state==='published',409,unavailable)
      const nextAt=cooldown(lot,now,c.interval)
      if(!promotion)check(!nextAt,409,'Срок следующего поднятия ещё не наступил.')
      if(!grant){
        const controls=availability(c,true,nextAt)
        const key=automatic?'auto':kind
        check(controls[key],409,controls[key+'Reason'])
        const quota=promotion?'promotions':'bumps'
        if(c.usage[quota].remaining){
          const used=service.consume(actor,quota,'boost:'+id)
          check(used.applied&&used.startsAt===c.usage.startsAt,409,'Расчётный период изменился. Обновите данные.')
          if(!promotion&&!used.bumps.remaining)
            run("UPDATE bb_bump_schedules SET status='paused',nextAt=NULL,reason='Включённые поднятия закончились.' WHERE actor=? AND status='active'",actor)
          source=automatic?'auto':c.features.includes('testQuotas')?'beta':'included'
        }else if(!promotion&&c.credits&&!automatic){
          const used=run(`UPDATE bb_bump_credits SET remaining=remaining-1 WHERE id=(
            SELECT id FROM bb_bump_credits WHERE actor=? AND expiresAt>? AND remaining>0 ORDER BY expiresAt,rowid LIMIT 1)`,actor,now)
          check(used.changes,409,noQuota)
          source='credit'
        }else{
          check(!automatic&&c.test,409,noQuota)
          source='test'
        }
      }
      if(promotion){
        quote=c.quotes.find(q=>q.days===days)
        const previous=current(lot,now)
        endsAt=(previous?.endsAt??now)+quote.durationHours*hour
        if(previous)run('UPDATE bb_promotions SET endsAt=? WHERE id=?',endsAt,previous.id)
        else{
          run('UPDATE bb_promotions SET stoppedAt=endsAt WHERE lot=? AND stoppedAt IS NULL AND endsAt<=?',lot,now)
          run('INSERT INTO bb_promotions VALUES(?,?,?,?,?,NULL,?)',id,actor,lot,now,endsAt,source)
        }
      }else{
        run('INSERT INTO bb_bumps VALUES(?,?,?,?,?)',id,actor,lot,now,source)
        const row=!automatic&&scheduleRow(lot)
        if(row?.status==='active'&&row.nextAt<now+c.interval){
          const nextAt=slot({...row,weekdays:JSON.parse(row.weekdays)},now+c.interval)
          run('UPDATE bb_bump_schedules SET nextAt=? WHERE lot=?',nextAt,lot)
        }
      }
    }
    run(`INSERT INTO bb_promotion_log(id,actor,issuer,scope,request,lot,kind,days,count,created,endsAt,source,durationHours,base,discount,total)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,id,actor,issuer,scope,request,lot,kind,days,count,now,endsAt,source,
      quote?.durationHours??null,quote?.base??(credit?null:c.bump.price),quote?.discount??0,quote?.total??(credit?null:c.bump.price))
    if(grant||source==='test')ctl.audit(issuer,'service.'+kind,before,{actor,lot,id,days,count,endsAt,source})
  }
  function use(actor,input){
    return write(()=>{
      perform(actor,input,'manual')
      return detail(actor,input.lot)
    })
  }
  function admin(issuer,input){
    return write(()=>{
      check(ctl.allowed(issuer),403,'Нет полномочий управления услугами.')
      perform(issuer,input,'admin')
      return {ok:true,services:adminStats()}
    })
  }
  function pause(lot,reason){
    run("UPDATE bb_bump_schedules SET status='paused',nextAt=NULL,reason=? WHERE lot=?",reason,lot)
  }
  function auto(actor,input){
    return write(()=>{
      const {lot,status,time,weekdays,offset}=input
      const row=listing(lot,actor),now=clock(),c=context(actor,now)
      check(['active','paused','off'].includes(status))
      if(status==='off')run('DELETE FROM bb_bump_schedules WHERE lot=? AND actor=?',lot,actor)
      else if(status==='paused'){
        check(scheduleRow(lot),404,'Расписание не найдено.')
        pause(lot,'Приостановлено владельцем.')
      }else{
        const controls=availability(c,row.state==='published',null)
        check(controls.auto,409,controls.autoReason)
        check(typeof time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&integer(offset,-720,840)&&
          Array.isArray(weekdays)&&integer(weekdays.length,1,7)&&new Set(weekdays).size===weekdays.length&&
          weekdays.every(d=>integer(d,1,7)),400,'Проверьте дни, время и часовой пояс.')
        const nextAt=slot(input,cooldown(lot,now,c.interval)??now+1)
        run(`INSERT INTO bb_bump_schedules(lot,actor,status,weekdays,time,offset,nextAt)
          VALUES(?,?,?,?,?,?,?) ON CONFLICT(lot) DO UPDATE SET status='active',weekdays=excluded.weekdays,
          time=excluded.time,offset=excluded.offset,nextAt=excluded.nextAt,reason=''`,
          lot,actor,status,JSON.stringify([...weekdays].sort()),time,offset,nextAt)
      }
      return detail(actor,lot)
    })
  }
  function due(){
    const now=clock()
    const jobs=all(`SELECT s.*,l.state,l.seller,m.blocked FROM bb_bump_schedules s
      JOIN lots l ON l.id=s.lot JOIN members m ON m.id=s.actor
      LEFT JOIN bb_subscriptions a ON a.actor=s.actor
      WHERE s.status='active' AND (s.nextAt<=? OR a.endsAt<=? OR a.state='SUSPENDED' OR a.actor IS NULL
        OR m.blocked<>0 OR l.state<>'published' OR l.seller<>s.actor)
      ORDER BY s.nextAt,s.lot LIMIT 100`,now,now)
    let applied=0
    for(const row of jobs){
      const {actor,lot,nextAt}=row
      if(row.blocked||row.seller!==actor||row.state!=='published'){pause(lot,unavailable);continue}
      const c=context(actor,now)
      const controls=availability(c,true,null)
      if(!controls.auto){pause(lot,controls.autoReason);continue}
      const rule={...row,weekdays:JSON.parse(row.weekdays)}
      const waiting=cooldown(lot,now,c.interval)
      // No catch-up batch after maintenance. Missed slots and a previous
      // billing period must never be charged against a new quota.
      if(!waiting&&now-nextAt<5*minute&&nextAt>=c.usage.startsAt){
        perform(actor,{lot,kind:'bump',request:hash(JSON.stringify([lot,nextAt]))},'auto')
        applied++
        if(!service.quota(actor).bumps.remaining){pause(lot,'Включённые поднятия закончились.');continue}
      }
      const next=slot(rule,cooldown(lot,now,c.interval)??now+1)
      run('UPDATE bb_bump_schedules SET nextAt=? WHERE lot=?',next,lot)
    }
    return applied
  }
  return {summary,detail,use,admin,adminStats,auto,due:()=>write(due)}
}
