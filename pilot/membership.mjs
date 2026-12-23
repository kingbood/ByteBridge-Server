// The pilot passes account ids from authenticated sessions. No price, role,
// discount or admission counter in a client request is authoritative.
const day=86_400_000
const paid=tier=>tier==='PRO'||tier==='BUSINESS'
const enabled=(cfg,key)=>!!cfg.flags?.[key]&&cfg.flags[key].mode!=='off'
function check(ok,status=400,message='Проверьте параметры подписки.'){
  if(!ok)throw Object.assign(Error(message),{status})
}
function integer(n,min,max){
  check(Number.isSafeInteger(n)&&n>=min&&n<=max)
  return n
}
function promoCode(value){
  check(typeof value==='string'&&/^[a-zA-Z0-9_-]{3,32}$/.test(value),400,'Проверьте формат промокода.')
  return value.toUpperCase()
}
function installation(id){
  check(typeof id==='string'&&/^[a-f0-9]{32}$/.test(id),400,'Некорректный идентификатор установки.')
  return id
}

// Calendar months use the original UTC day, without a permanent February shift.
function billingPeriod(anchor,now){
  const a=new Date(anchor),b=new Date(now)
  let index=(b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth()
  function month(n){
    const d=new Date(anchor)
    d.setUTCMonth(a.getUTCMonth()+n+1,0)
    d.setUTCDate(Math.min(a.getUTCDate(),d.getUTCDate()))
    return d.getTime()
  }
  if(month(index)>now)index--
  return [month(index),month(index+1)]
}
function effective(row,now){
  const plan=row?.tier||'FREE'
  const state=!row?'FREE':row.endsAt!==null&&row.endsAt<=now?'EXPIRED':row.state
  const tier=['ACTIVE','TRIAL','CANCELLED'].includes(state)?plan:'FREE'
  return {tier,plan,state,startsAt:row?.startsAt??null,endsAt:row?.endsAt??null}
}
function endOf(params,now,lifetime){
  check([params.days!==undefined,params.endsAt!==undefined,params.lifetime===true].filter(Boolean).length===1)
  if(params.lifetime===true){check(lifetime);return null}
  return params.days!==undefined?now+integer(params.days,1,36500)*day:integer(params.endsAt,now+1,253402300799999)
}

export function membership(db,clock,getConfig){
  const read=(sql,...args)=>db.prepare(sql).get(...args)
  const rows=(sql,...args)=>db.prepare(sql).all(...args)
  const run=(sql,...args)=>db.prepare(sql).run(...args)
  // BEGIN IMMEDIATE in server.mjs serializes contenders before reading counters.
  // The same guarantee applies when the service is used outside an HTTP handler.
  function write(fn){
    const nested=db.isTransaction
    db.exec(nested?'SAVEPOINT bb_membership_write':'BEGIN IMMEDIATE')
    try{
      const value=fn()
      db.exec(nested?'RELEASE bb_membership_write':'COMMIT')
      return value
    }catch(error){
      db.exec(nested?'ROLLBACK TO bb_membership_write; RELEASE bb_membership_write':'ROLLBACK')
      throw error
    }
  }
  function account(actor){
    const row=read('SELECT id,admin FROM accounts WHERE id=?',actor)
    check(row,404,'Аккаунт не найден.')
    return row
  }
  const assignment=actor=>read('SELECT * FROM bb_subscriptions WHERE actor=?',actor)
  const enrollment=actor=>read('SELECT * FROM bb_enrollments WHERE actor=?',actor)
  const founder=actor=>read('SELECT number,joinedAt,discount FROM bb_founders WHERE actor=? AND revokedAt IS NULL',actor)
  const tried=actor=>!!read('SELECT 1 FROM bb_trials WHERE actor=?',actor)
  const personal=actor=>read('SELECT discount FROM bb_discounts WHERE actor=?',actor)?.discount||0
  function audit(actor,issuer,action,before,after,reason=null){
    // Account links are nullable foreign keys. Do not retain duplicate ids in JSON.
    const snapshot=value=>JSON.stringify(value??null,(key,item)=>key==='actor'?undefined:item)
    run('INSERT INTO bb_membership_history(actor,issuer,action,created,before,after,reason) VALUES(?,?,?,?,?,?,?)',
      actor,issuer||null,action,clock(),snapshot(before),snapshot(after),reason)
  }
  function history(actor=null,limit=100){
    const sql='SELECT * FROM bb_membership_history'+(actor?' WHERE actor=?':'')+' ORDER BY id DESC LIMIT ?'
    return rows(sql,...(actor?[actor]:[]),integer(limit,1,500))
      .map(row=>({...row,before:JSON.parse(row.before),after:JSON.parse(row.after)}))
  }
  function current(actor,now=clock()){
    const {admin}=account(actor),member=enrollment(actor)
    const result=effective(assignment(actor),now)
    const anchor=result.startsAt??member?.joinedAt??0
    const [billingStart,billingEnd]=billingPeriod(anchor,now)
    return {...result,billingStart,billingEnd,beta:!!(!admin&&member?.closed&&member.kind==='participant'),
      founder:founder(actor)||null,personalDiscount:personal(actor),trialUsed:tried(actor)}
  }
  function betaStats(cfg=getConfig()){
    const {capacity,days,founderMax,founderDiscount}=cfg.beta
    const used=read("SELECT count(*) n FROM bb_enrollments WHERE closed=1 AND kind='participant'").n
    const {slots,active}=read('SELECT coalesce(max(number),0) slots,count(CASE WHEN revokedAt IS NULL THEN actor END) active FROM bb_founders')
    return {capacity,used,remaining:Math.max(0,capacity-used),days,founderMax,founderDiscount,
      founders:active,founderSlotsUsed:slots,founderRemaining:Math.max(0,founderMax-slots)}
  }
  function founders(){
    return rows('SELECT f.*,a.login FROM bb_founders f LEFT JOIN accounts a ON a.id=f.actor ORDER BY f.number')
  }
  function stats(){
    const out={FREE:0,PRO:0,BUSINESS:0,total:0,trial:0,active:0,cancelled:0,suspended:0,expired:0}
    const now=clock()
    for(const s of rows(`SELECT s.* FROM accounts a LEFT JOIN bb_subscriptions s ON s.actor=a.id
      LEFT JOIN bb_enrollments e ON e.actor=a.id WHERE a.admin=0 AND (e.kind IS NULL OR e.kind='participant')`)){
      const {tier,state}=effective(s.tier?s:null,now)
      out.total++
      out[tier]++
      if(state!=='FREE')out[state.toLowerCase()]++
    }
    return out
  }
  function setPlan(actor,issuer,action,row,reason=null){
    const prev=assignment(actor)
    run(`INSERT INTO bb_subscriptions(actor,tier,state,startsAt,endsAt,suspendedFrom,origin)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(actor) DO UPDATE SET tier=excluded.tier,state=excluded.state,
      startsAt=excluded.startsAt,endsAt=excluded.endsAt,suspendedFrom=excluded.suspendedFrom,origin=excluded.origin`,
      actor,row.tier,row.state,row.startsAt,row.endsAt,row.suspendedFrom??null,row.origin)
    audit(actor,issuer,action,prev,assignment(actor),reason)
  }
  function trial(actor,issuer,tier,now,endsAt,origin){
    check(!tried(actor),409,'Пробный период уже выдавался.')
    const status=effective(assignment(actor),now)
    check(status.state==='FREE'||status.state==='EXPIRED',409,'Уже есть действующая или приостановленная подписка.')
    run('INSERT INTO bb_trials(actor,tier,grantedAt,endsAt,origin) VALUES(?,?,?,?,?)',actor,tier,now,endsAt,origin)
    setPlan(actor,issuer,'trial',{tier,state:'TRIAL',startsAt:now,endsAt,origin})
  }
  function grantFounder(actor,issuer,cfg,now){
    check(enabled(cfg,'founderProgram'),409,'Программа основателей приостановлена.')
    check(!account(actor).admin&&enrollment(actor)?.kind==='participant'&&enrollment(actor).closed,409,'Нужен подтверждённый участник закрытой беты.')
    check(!read('SELECT number FROM bb_founders WHERE actor=?',actor),409,'Этому аккаунту уже присвоен номер.')
    check(betaStats(cfg).founderRemaining>0,409,'Свободных номеров основателей нет.')
    run('INSERT INTO bb_founders(actor,joinedAt,discount) VALUES(?,?,?)',actor,now,cfg.beta.founderDiscount)
    audit(actor,issuer,'founderGrant',null,founder(actor))
  }
  function betaTrial(actor,issuer,cfg,now){
    if(enabled(cfg,'betaPro')&&!tried(actor)&&['FREE','EXPIRED'].includes(effective(assignment(actor),now).state))
      trial(actor,issuer,'PRO',now,now+cfg.beta.days*day,'beta')
  }
  function admit(actor,{issuer=null,kind='participant'}={}){
    return write(()=>{
      const now=clock(),admin=account(actor).admin
      if(enrollment(actor))return current(actor)
      if(admin)kind='admin'
      else check(['participant','test','bot','technical'].includes(kind))
      const base=getConfig(),closed=base.registration==='invite'
      if(closed&&kind==='participant')check(betaStats(base).remaining>0,409,'Все места закрытой беты заняты.')
      run('INSERT INTO bb_enrollments(actor,kind,closed,joinedAt) VALUES(?,?,?,?)',actor,kind,+closed,now)
      audit(actor,issuer,'admit',null,{kind,closed})
      if(kind==='participant'){
        // Evaluate beta audience rules only after the admission record exists.
        const cfg=getConfig(actor)
        if(closed){
          if(enabled(cfg,'founderProgram')&&enabled(cfg,'founderAuto')&&betaStats(cfg).founderRemaining>0)
            grantFounder(actor,issuer,cfg,now)
          betaTrial(actor,issuer,getConfig(actor),now)
        }else if(enabled(cfg,'trialPro')&&cfg.beta.trialDays>0&&!tried(actor)&&!assignment(actor)){
          trial(actor,issuer,'PRO',now,now+cfg.beta.trialDays*day,'public')
        }
      }
      return current(actor,now)
    })
  }

  function devices(actor,sub=current(actor),cfg=getConfig(actor)){
    const max=cfg.plans[sub.tier].devices
    return rows('SELECT id,label,activatedAt,lastSeenAt FROM bb_devices WHERE actor=? ORDER BY activatedAt,rowid',actor)
      .map((item,i)=>({...item,enabled:i<max}))
  }
  function activate(actor,id,label=''){
    return write(()=>{
      installation(id)
      check(typeof label==='string'&&label.trim().length<=72&&!/[\x00-\x1f\x7f]/.test(label),400,'Проверьте название устройства.')
      const now=clock(),sub=current(actor,now),cfg=getConfig(actor),list=devices(actor,sub,cfg)
      const existing=list.find(item=>item.id===id)
      if(existing){
        check(existing.enabled,409,'Для устройства нет свободного места в тарифе.')
        run('UPDATE bb_devices SET lastSeenAt=? WHERE actor=? AND id=?',now,actor,id)
      }else{
        check(list.length<cfg.plans[sub.tier].devices,409,'Достигнут лимит устройств. Отключите одно из активных устройств.')
        run('INSERT INTO bb_devices(actor,id,label,activatedAt,lastSeenAt) VALUES(?,?,?,?,?)',actor,id,label.trim()||'ByteBridge Tester',now,now)
        audit(actor,actor,'activate',null,{id})
      }
      return devices(actor,sub,cfg)
    })
  }
  function removeDevice(actor,id,issuer){
    if(run('DELETE FROM bb_devices WHERE actor=? AND id=?',actor,installation(id)).changes)
      audit(actor,issuer,'deactivate',{id},null)
  }
  function deactivate(actor,id){
    return write(()=>{
      removeDevice(actor,id,actor)
      return devices(actor)
    })
  }
  function touch(actor,id){
    return write(()=>{
      const now=clock()
      const device=devices(actor,current(actor,now)).find(item=>item.id===installation(id))
      check(device?.enabled,403,'Устройство отключено или превышен лимит тарифа.')
      run('UPDATE bb_devices SET lastSeenAt=? WHERE actor=? AND id=?',now,actor,id)
      return {...device,lastSeenAt:now}
    })
  }
  function quota(actor,now=clock()){
    const sub=current(actor,now),cfg=getConfig(actor),plan=cfg.plans[sub.tier]
    const beta=cfg.registration==='invite'&&sub.beta
    const [startsAt,endsAt]=beta?billingPeriod(enrollment(actor).joinedAt,now):[sub.billingStart,sub.billingEnd]
    const item=(limit,used)=>({limit,used,remaining:Math.max(0,limit-used)})
    const allowance=(key,amount)=>item(amount,read('SELECT count(*) n FROM bb_usage WHERE actor=? AND benefit=? AND periodStart=?',actor,key,startsAt).n)
    const testQuota=cfg.flags.testQuotas?enabled(cfg,'testQuotas'):beta||cfg.mode==='public'
    const bumps=testQuota?cfg.beta.bumps:plan.bumps
    const promotions=testQuota||cfg.registration==='open'?cfg.beta.promotions:0
    return {startsAt,endsAt,
      bumps:allowance('bumps',enabled(cfg,'freeBumps')?bumps:0),
      promotions:allowance('promotions',enabled(cfg,'freePromotion')?promotions:0),
      devices:item(plan.devices,read('SELECT count(*) n FROM bb_devices WHERE actor=?',actor).n)}
  }
  function consume(actor,benefit,request){
    return write(()=>{
      check(['bumps','promotions'].includes(benefit)&&typeof request==='string'&&/^[\w.:-]{1,128}$/.test(request))
      const now=clock(),q=quota(actor,now)
      if(read('SELECT 1 FROM bb_usage WHERE actor=? AND benefit=? AND request=?',actor,benefit,request))
        return {...q,applied:false}
      check(q[benefit].remaining>0,409,'Квота исчерпана или услуга отключена.')
      run('INSERT INTO bb_usage(actor,benefit,request,periodStart,created) VALUES(?,?,?,?,?)',actor,benefit,request,q.startsAt,now)
      return {...quota(actor,now),applied:true}
    })
  }

  function promos(){return rows('SELECT * FROM bb_promos ORDER BY rowid DESC')}
  function editPromo(issuer,action,p){
    const code=promoCode(p.code)
    const before=read('SELECT * FROM bb_promos WHERE code=?',code)
    if(action==='promoCreate'){
      check(!before,409,'Такой промокод уже существует.')
      check(paid(p.tier))
      run('INSERT INTO bb_promos(code,tier,discount,expiresAt,maxUses) VALUES(?,?,?,?,?)',code,p.tier,
        integer(p.discount,1,100),integer(p.expiresAt,clock()+1,253402300799999),integer(p.maxUses,1,100000000))
    }else{
      check(before,404,'Промокод не найден.')
      run('UPDATE bb_promos SET disabled=1 WHERE code=?',code)
    }
    audit(null,issuer,action,before,read('SELECT * FROM bb_promos WHERE code=?',code))
    return promos()
  }
  function availablePromo(actor,code,now){
    const promo=read('SELECT * FROM bb_promos WHERE code=? AND disabled=0 AND expiresAt>?',code,now)
    const used=!!read('SELECT 1 FROM bb_redemptions WHERE actor=? AND code=?',actor,code)
    check(promo&&(used||promo.used<promo.maxUses),409,'Промокод недоступен.')
    return {...promo,redeemed:used}
  }
  function redeem(actor,value){
    return write(()=>{
      account(actor)
      check(enabled(getConfig(actor),'promoCodes'),403,'Промокоды отключены.')
      const now=clock(),code=promoCode(value)
      const {tier,discount,expiresAt,redeemed}=availablePromo(actor,code,now)
      if(!redeemed){
        check(run('UPDATE bb_promos SET used=used+1 WHERE code=? AND used<maxUses',code).changes,409,'Промокод исчерпан.')
        run('INSERT INTO bb_redemptions(actor,code,created) VALUES(?,?,?)',actor,code,now)
        audit(actor,actor,'promoRedeem',null,{tier,discount,expiresAt})
      }
      return {tier,discount,expiresAt}
    })
  }
  function quote(actor,tier,period,code=null){
    check((paid(tier)||tier==='FREE')&&['month','year'].includes(period))
    const cfg=getConfig(actor),now=clock()
    const base=integer(cfg.plans[tier][period],0,Math.floor(Number.MAX_SAFE_INTEGER/100)-1)
    let discount=0
    if(actor){
      account(actor)
      if(tier==='PRO')discount=Math.max(personal(actor),founder(actor)?.discount||0)
      const activated=read(`SELECT max(p.discount) value FROM bb_redemptions r JOIN bb_promos p ON p.code=r.code
        WHERE r.actor=? AND p.tier=? AND p.disabled=0 AND p.expiresAt>?`,actor,tier,now)
      discount=Math.max(discount,activated.value||0)
      if(code!=null&&code!==''){
        check(enabled(cfg,'promoCodes'),403,'Промокоды отключены.')
        const promo=availablePromo(actor,promoCode(code),now)
        check(promo.tier===tier,409,'Промокод не действует на этот тариф.')
        discount=Math.max(discount,promo.discount)
      }
    }
    // Round half up once to the nearest kopeck.
    const total=Math.floor((base*(100-discount)+50)/100)
    return {tier,period,base,discount,total,currency:'RUB'}
  }

  function stopRenewal(actor,issuer,now){
    const prev=assignment(actor),status=effective(prev,now)
    if(status.state==='CANCELLED')return
    check(['ACTIVE','TRIAL'].includes(status.state)&&prev.endsAt!==null,409,'Нет подписки с конечным сроком.')
    setPlan(actor,issuer,'cancel',{...prev,state:'CANCELLED'})
  }
  function cancel(actor){
    return write(()=>{
      const now=clock()
      account(actor)
      stopRenewal(actor,actor,now)
      return current(actor,now)
    })
  }
  function admin(issuer,target,action,params={}){
    return write(()=>{
      check(account(issuer).admin,403,'Только для администратора.')
      check(params&&typeof params==='object'&&!Array.isArray(params))
      if(action==='promoCreate'||action==='promoDisable')return editPromo(issuer,action,params)
      account(target)
      const now=clock(),cfg=getConfig(target),prev=assignment(target),status=effective(prev,now)
      const set=(change,reason)=>setPlan(target,issuer,action,{...prev,...change},reason)
      switch(action){
        case 'grant':
        case 'trial':{
          check(paid(params.tier))
          const end=endOf(params,now,action==='grant')
          if(action==='trial')trial(target,issuer,params.tier,now,end,'admin')
          else set({tier:params.tier,state:'ACTIVE',startsAt:now,endsAt:end,suspendedFrom:null,origin:'admin'})
          break
        }
        case 'extend':{
          check(prev&&prev.endsAt!==null&&status.state!=='SUSPENDED',409,'Нужна конечная дата действующей или истекшей подписки.')
          const expired=status.state==='EXPIRED'
          set({startsAt:expired?now:prev.startsAt,endsAt:Math.max(now,prev.endsAt)+integer(params.days,1,36500)*day,
            state:status.state==='TRIAL'?'TRIAL':'ACTIVE'})
          break
        }
        case 'cancel':
          stopRenewal(target,issuer,now)
          break
        case 'suspend':
          check(status.tier!=='FREE',409,'Подписка не активна.')
          set({state:'SUSPENDED',suspendedFrom:prev.state})
          break
        case 'resume':
          check(status.state==='SUSPENDED',409,'Нет приостановленной подписки.')
          set({state:prev.suspendedFrom,suspendedFrom:null})
          break
        case 'revoke':
          check(prev&&status.state!=='EXPIRED',409,'Отзывать нечего.')
          set({state:'EXPIRED',endsAt:now,suspendedFrom:null})
          break
        case 'personalDiscount':{
          const before=personal(target),discount=integer(params.discount,0,100)
          run('INSERT INTO bb_discounts(actor,discount) VALUES(?,?) ON CONFLICT(actor) DO UPDATE SET discount=excluded.discount',target,discount)
          audit(target,issuer,action,before,discount)
          break
        }
        case 'founderGrant':
          grantFounder(target,issuer,cfg,now)
          betaTrial(target,issuer,getConfig(target),now)
          break
        case 'founderRevoke':
        case 'founderRestore':{
          const reason=typeof params.reason==='string'&&params.reason.trim()
          check(reason&&reason.length<=300,400,'Укажите причину исправления.')
          const before=read('SELECT * FROM bb_founders WHERE actor=?',target)
          const revoke=action==='founderRevoke'
          check(before&&(before.revokedAt===null)===revoke,409,'Статус изменился. Обновите список.')
          if(!revoke)check(!account(target).admin&&enrollment(target)?.kind==='participant',409,'Статус доступен только участнику.')
          run('UPDATE bb_founders SET revokedAt=? WHERE actor=?',revoke?now:null,target)
          audit(target,issuer,action,before,{...before,revokedAt:revoke?now:null},reason)
          break
        }
        case 'deactivate':
          check(devices(target).some(d=>d.id===params.id),404,'Устройство не найдено.')
          removeDevice(target,params.id,issuer)
          break
        default:check(false,400,'Неизвестное действие с подпиской.')
      }
      return current(target,now)
    })
  }
  return {admit,current,betaStats,founders,stats,admin,cancel,history,promos,quote,redeem,devices,activate,deactivate,touch,quota,consume}
}
