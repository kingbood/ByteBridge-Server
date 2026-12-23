import {membership} from './membership.mjs'

const day=86_400_000
const participants=`WITH users AS (
  SELECT a.id FROM accounts a LEFT JOIN bb_enrollments e ON e.actor=a.id
  WHERE a.admin=0 AND (e.kind IS NULL OR e.kind='participant')
)`

// For both period and lifetime figures, use the settlement timestamp rather
// than the date the order was initiated. A refunded order contributes nothing.
function settledRevenue(db,now,start=0){
  return db.prepare(participants+`, real AS (
    SELECT o.* FROM bb_orders o JOIN users u ON u.id=o.actor
    WHERE o.test=0 AND o.state='settled' AND o.amount>0 AND o.currency='RUB'
    AND EXISTS (SELECT 1 FROM bb_payment_events e WHERE e.orderId=o.id AND e.kind='settled'
      AND e.amount=o.amount AND e.provider!='local-test' AND e.created BETWEEN ? AND ?)
    AND NOT EXISTS (SELECT 1 FROM bb_payment_events e WHERE e.orderId=o.id AND e.kind='refunded')
  ) SELECT coalesce(sum(CASE WHEN kind IN ('subscription','renewal','change') THEN amount END),0) AS plans,
    coalesce(sum(CASE WHEN kind='bump' THEN amount END),0) AS bumps,
    coalesce(sum(CASE WHEN kind='promotion' THEN amount END),0) AS ads,
    coalesce(sum(amount),0) AS total FROM real`).get(start,now)
}

const categories=['server','storage','domain','signing','services','other']
const monthOf=now=>new Date(now).toISOString().slice(0,7)
function ensureCosts(db){
  db.exec(`CREATE TABLE IF NOT EXISTS bb_monthly_costs(
    month TEXT PRIMARY KEY, version INTEGER NOT NULL CHECK(version>0),
    ${categories.map(k=>k+' INTEGER NOT NULL CHECK('+k+'>=0)').join(',')}
  ) STRICT`)
}
export function monthly(db,clock=Date.now){
  const now=clock(),month=monthOf(now)
  ensureCosts(db)
  const row=db.prepare('SELECT * FROM bb_monthly_costs WHERE month=?').get(month)
  const costs=Object.fromEntries(categories.map(k=>[k,row?.[k]??0]))
  const total=row?categories.reduce((sum,k)=>sum+costs[k],0):null
  const revenue=settledRevenue(db,now,Date.parse(month+'-01T00:00:00Z')).total
  return {month,revenue,total,costs,version:row?.version??0}
}

// Called in the same transaction as the authenticated administrative audit.
// Both first write and subsequent edits require the observed revision.
export function setCosts(db,clock,input){
  const now=clock(),{month,costs,version}=input??{}
  const conflict=()=>{throw Object.assign(Error('Месяц или расходы изменились. Обновите данные.'),{status:409})}
  if(typeof month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||
    !Number.isSafeInteger(version)||version<0||version===Number.MAX_SAFE_INTEGER||
    !costs||typeof costs!=='object'||Array.isArray(costs)||Object.keys(costs).length!==categories.length||
    !categories.every(k=>Object.hasOwn(costs,k)&&Number.isSafeInteger(costs[k])&&costs[k]>=0)||
    !Number.isSafeInteger(categories.reduce((sum,k)=>sum+costs[k],0)))
    throw Object.assign(Error('Введите все шесть сумм в целых неотрицательных копейках.'),{status:400})
  if(month!==monthOf(now))conflict()
  ensureCosts(db)
  const amounts=categories.map(k=>costs[k])
  const updated=version===0
    ?db.prepare(`INSERT INTO bb_monthly_costs(month,version,${categories.join(',')})
      VALUES(?,1,?,?,?,?,?,?) ON CONFLICT(month) DO NOTHING`).run(month,...amounts)
    :db.prepare(`UPDATE bb_monthly_costs SET version=version+1,${categories.map(k=>k+'=?').join(',')}
      WHERE month=? AND version=?`).run(...amounts,month,version)
  if(!updated.changes)conflict()
  return monthly(db,()=>now)
}

// Keep aggregation on the pilot. Only counts, never report bodies, account
// labels or device and session identifiers, leave this module.
export function statistics(db,clock=Date.now){
  const now=clock(),since=now-30*day
  const get=(sql,...args)=>db.prepare(sql).get(...args)
  const count=(sql,...args)=>get(sql,...args).n
  const table=name=>!!get("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",name)
  const plans=membership(db,()=>now).stats()
  const activity=get(participants+`, active AS (
    SELECT x.actor,max(x.created) AS last,count(DISTINCT x.created / 86400000) AS days
    FROM activity x JOIN users u ON u.id=x.actor
    WHERE x.created>? AND x.created<=? AND x.action NOT LIKE 'tester-%' GROUP BY x.actor
  )
    SELECT count(*) AS monthly,count(CASE WHEN last>? THEN 1 END) AS weekly,
    count(CASE WHEN last>? THEN 1 END) AS daily,count(CASE WHEN days>=2 THEN 1 END) AS returnedCount
    FROM active`,since,now,now-7*day,now-day)
  const requests=table('bb_requests')?get(`SELECT count(*) AS total,
    count(CASE WHEN status='pending' THEN 1 END) AS pending,
    count(CASE WHEN status='waiting' THEN 1 END) AS waiting FROM bb_requests`):null
  const audience={
    'Зарегистрировано пользователей':plans.total,
    'Активны за 24 часа':activity.daily,
    'Активны за 7 дней':activity.weekly,
    'Активны за 30 дней':activity.monthly,
    'Активны в разные дни за 30 дней':activity.returnedCount,
    'Основателей':count(participants+' SELECT count(*) n FROM bb_founders f JOIN users u ON f.actor=u.id WHERE f.revokedAt IS NULL'),
    'Заявок всего':requests?.total??null,
    'Заявок на рассмотрении':requests?.pending??null,
    'В листе ожидания':requests?.waiting??null,
    'Обращений о развитии':table('bb_feedback')?count(participants+' SELECT count(*) n FROM bb_feedback f JOIN users u ON f.actor=u.id'):null
  }
  // An issued ticket does not prove a launch. Count only jobs with evidence of
  // a checkpoint or a submitted result, from the opt-in table, while consent lasts.
  const consent=table('diagnostics')?count(participants+' SELECT count(*) n FROM diagnostics d JOIN users u ON u.id=d.actor'):null
  const summaries=consent&&['diagnostic_jobs','jobs','ticks','attestations'].every(table)
    ?db.prepare(participants+`, started AS (
      SELECT d.actor,j.kind,
      CASE WHEN json_valid(a.payload) THEN json_extract(a.payload,'$.summary.state') END AS result
      FROM diagnostic_jobs d JOIN users u ON u.id=d.actor JOIN diagnostics opt ON opt.actor=d.actor
      JOIN jobs j ON j.id=d.job AND j.actor=d.actor
      LEFT JOIN attestations a ON a.job=d.job AND a.actor=d.actor
      WHERE d.stamp>? AND d.stamp<=? AND j.claimed IS NOT NULL AND
        (a.id IS NOT NULL OR EXISTS (SELECT 1 FROM ticks t WHERE t.job=d.job))
    )
    SELECT kind,count(*) AS runs,count(CASE WHEN result='completed' THEN 1 END) AS finished,
      count(CASE WHEN result IS NOT NULL AND result!='completed' THEN 1 END) AS incomplete,
      count(DISTINCT actor) AS people FROM started GROUP BY kind
    UNION ALL SELECT NULL,count(*),count(CASE WHEN result='completed' THEN 1 END),
      count(CASE WHEN result IS NOT NULL AND result!='completed' THEN 1 END),
      count(DISTINCT actor) FROM started`).all(since,now):null
  const total=summaries?.find(item=>item.kind===null)
  const tester={
    'Дали согласие на диагностику':consent,
    'Пользователи тестера за 30 дней':total?.people??null,
    'Подтверждённые запуски за 30 дней':total?.runs??null,
    'Завершённые проверки за 30 дней':total?.finished??null,
    'Получено незавершённых отчётов за 30 дней':total?.incomplete??null
  }
  for(const [kind,name] of Object.entries({gpu:'GPU',cpu:'CPU',ram:'ОЗУ',ssd:'SSD',hdd:'HDD',mb:'Материнская плата'}))
    tester[name+' · запусков за 30 дней']=summaries?(summaries.find(row=>row.kind===kind)?.runs??0):null
  Object.assign(tester,{'MULTI TEST':null,'MULTI-GPU':null,'Конструктор сценариев':null,'Сбои приложения':null})

  const published=participants+`, publicLots AS (
    SELECT l.id,l.created FROM lots l JOIN users u ON l.seller=u.id JOIN members m ON m.id=l.seller
    WHERE m.blocked=0 AND l.state='published'
  )`
  const listings=get(published+' SELECT count(*) AS active,count(CASE WHEN created>? AND created<=? THEN 1 END) AS recent FROM publicLots',since,now)
  const market={
    'Активные объявления':listings.active,
    'Из них созданы за 30 дней':listings.recent,
    'Просмотры объявлений':null,
    'Сохранений активных объявлений в избранном':count(published+`
      SELECT count(*) n FROM (SELECT DISTINCT m.id,l.id FROM members m JOIN users u ON u.id=m.id
        JOIN json_each(CASE WHEN json_valid(m.prefs) THEN m.prefs ELSE '{}' END,'$.fav') f
        JOIN publicLots l ON l.id=f.value WHERE f.type='text' AND typeof(f.key)='integer')`),
    'Вопросы покупателей за 30 дней':count(participants+` SELECT count(*) n FROM questions q
      JOIN users u ON u.id=q.buyer JOIN lots l ON l.id=q.lot JOIN users s ON s.id=l.seller
      WHERE q.created>? AND q.created<=? AND q.buyer!=l.seller`,since,now),
    'Паспорта заказов':count(participants+` SELECT count(*) n FROM order_passports p JOIN orders o ON o.id=p.orderId
      JOIN users u ON u.id=o.buyer JOIN lots l ON l.id=o.lot JOIN users s ON s.id=l.seller`)
  }
  const revenue=settledRevenue(db,now)
  const monetization={
    'Пользователи FREE':plans.FREE,'Пользователи PRO':plans.PRO,'Пользователи BUSINESS':plans.BUSINESS,
    'Пробный период':plans.trial,'Действующие назначения':plans.active,
    'Отключено продление, срок не истёк':plans.cancelled,'Истекшие назначения':plans.expired,
    'Приостановленные подписки':plans.suspended,
    'Конверсия пробного периода в покупку':null,'Повторные покупки':null,
    'Подписки, коп.':revenue.plans,'Продвижение, коп.':revenue.ads,'Поднятия, коп.':revenue.bumps,
    'Общая выручка, коп.':revenue.total
  }
  return {audience,tester,market,monetization}
}
