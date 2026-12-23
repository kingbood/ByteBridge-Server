import {operations} from './operations.mjs'
import {subscriptions} from './subscriptions.mjs'
import {nativeMethods} from './tester-subscriptions.mjs'
import {unpackPhotos} from "../app/photos.js"
import {createServer} from 'node:http'
import {promisify} from 'node:util'
import {createHash,randomBytes,randomUUID,scrypt,timingSafeEqual} from 'node:crypto'
import {readFileSync,createReadStream,statSync,existsSync} from 'node:fs'
import {join,resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {handleRequest} from '../app/api/service.js'
import {hash,reportBytes,requireThat as check} from './ledger.mjs'
import {open,root} from './store.mjs'
const derive=promisify(scrypt)
async function body(req,n){
  check(req.headers['content-type']?.split(';')[0]==='application/json',415)
  check(Number(req.headers['content-length']||0)<=n,413)
  let size=0,all=[]
  for await (const part of req){size+=part.length;check(size<=n,413);all.push(part)}
  try{
    const b=JSON.parse(Buffer.concat(all).toString())
    check(b&&typeof b==='object'&&!Array.isArray(b))
    return b
  }catch{check(false)}
}
const types={bin:'application/octet-stream',webp:'image/webp',svg:'image/svg+xml',mp4:'video/mp4',ttf:'font/ttf',json:'application/json',txt:'text/plain',exe:'application/octet-stream',html:'text/html; charset=utf-8',js:'application/javascript',css:'text/css'}
function file(req,res,path){
  const stat=existsSync(path)&&statSync(path)
  check(stat&&stat.isFile(),404)
  let start=0,end=stat.size-1,code=200
  if(req.headers.range){
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range)
    check(range,416)
    start=Number(range[1]);if(range[2])end=Math.min(end,Number(range[2]))
    check(start<=end,416)
    code=206;res.setHeader('content-range','bytes '+start+'-'+end+'/'+stat.size)
  }
  res.writeHead(code,{'Content-Type':types[path.split('.').at(-1)],'Content-Length':end-start+1,'Accept-Ranges':'bytes'})
  if(req.method==='HEAD')return res.end()
  const r=createReadStream(path,{start,end});r.on('error',()=>res.destroy());res.on('close',()=>r.destroy());r.pipe(res)
}
export function application(store,origin,installer=process.env.BB_SETUP){
  const {db,authority,DB,clock}=store,url=new URL(origin)
  const subs=subscriptions(store)
  const ops=operations(store,join(dirname(installer||join(root,'ByteBridge-Setup.exe')),'tester-release.json'))
  const notice={
    operator:process.env.BB_OPERATOR||'',contact:process.env.BB_CONTACT||'',retention:process.env.BB_RETENTION||''
  }
  const local=/^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin)
  check(url.origin===origin&&(local||url.protocol==='https:'))
  // The standalone demo is a fixed offline document. Authorize its bundled
  // script by hash only on this route, leaving the marketplace CSP intact.
  const demoPath=join(root,'ByteBridge-3D.html')
  function scriptHashes(file){
    if(!existsSync(file))return ''
    return Array.from(readFileSync(file,'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g),
      m=>"'sha256-"+createHash('sha256').update(m[1].replace(/\r\n?/g,'\n')).digest('base64')+"'").join(' ')
  }
  const demoHash=scriptHashes(demoPath)
  const guide=join(root,'method.html')
  const guideHash=scriptHashes(guide)
  const cookie=local?'bb':'__Host-bb'
  const read=(sql,...args)=>db.prepare(sql).get(...args)
  const run=(sql,...args)=>db.prepare(sql).run(...args)
  let queue=Promise.resolve()
  const tx=fn=>{
    const result=queue.then(async()=>{
      db.exec('BEGIN IMMEDIATE')
      try{
        subs.ctl.due()
        if(!ops.settings().maintenance)subs.due()
        const r=await fn()
        db.exec(r instanceof Response&&!r.ok?'ROLLBACK':'COMMIT')
        return r
      }catch(e){db.exec('ROLLBACK');throw e}
    })
    queue=result.catch(()=>{})
    return result
  }
  const counts=new Map()
  function rate(key,n){
    const now=clock()
    if(counts.size>10000)for(const [k,v] of counts)if(v.until<=now)counts.delete(k)
    const v=counts.get(key)
    if(!v||v.until<=now)counts.set(key,{n:1,until:now+60000})
    else check(++v.n<=n,429,'Слишком много запросов. Подождите минуту.')
  }
  let pendingAuth=0
  const server=createServer(async(req,res)=>{
    const send=(status,value)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(value))}
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self' http://127.0.0.1:*/bytebridge/; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; object-src 'none'; frame-src 'self' bytebridge:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    try{
      const path=new URL(req.url,origin).pathname,post=req.method==='POST'
      const method=/^\/v1\/subscriptions\/([a-z]+)$/.exec(path)?.[1]
      const command=method==='deactivate'&&req.headers.authorization?'deactivate-native':method
      const native=nativeMethods.includes(command)||['/v1/claim','/v1/reports','/v1/checkpoint'].includes(path)
      const photoId=!post&&/^\/photos\/([a-f0-9-]{36})$/.exec(path)?.[1]
      const ip=local?req.socket.remoteAddress:req.headers['x-real-ip']||req.socket.remoteAddress
      check(req.headers.host===url.host,403)
      if(!post){
        check(['GET','HEAD'].includes(req.method),405)
        if(/^\/about\/(story\.css|story\.js|cloud\.js|night\.js|tag[123]\.svg)$/.test(path))return file(req,res,join(root,'public',path))
        if(path==='/registration')return send(200,await tx(()=>{const {registration,maintenance}=ops.settings();return {invite:subs.registration(),registration:registration&&!maintenance,notice}}))
        if(path==='/health')return send(200,{ok:true})
        if(path==='/'||/^\/product\/[a-zA-Z0-9-]+\/?$/.test(path))return file(req,res,join(root,'pilot/dist','index.html'))
        if(['/client.js','/client.css'].includes(path))return file(req,res,join(root,'pilot/dist',path))
        if(path==='/public/manrope.ttf')return file(req,res,join(root,'public/manrope.ttf'))
        if(/^\/fonts\/(?:Anton-Regular|PixelifySans|Oswald)\.ttf$/.test(path))
          return file(req,res,join(root,'public',path.slice(1)))
        if(path==='/method.html'){
          if(guideHash)res.setHeader('Content-Security-Policy',res.getHeader('Content-Security-Policy')+` ; script-src ${guideHash}`)
          return file(req,res,guide)
        }
        if(/^\/updates\/(?:(?:stable|dev)\.json|objects\/[a-f0-9]{64}\.bin)$/.test(path)){
          check(installer||local,404)
          res.setHeader('Cache-Control',path.endsWith('.json')?'no-store':'public, max-age=31536000, immutable')
          return file(req,res,join(dirname(installer||join(root,'ByteBridge-Setup.exe')),path.slice(1)))
        }
        if(path==='/tester-release.json'){
          const manifest=join(dirname(installer||join(root,'ByteBridge-Setup.exe')),'tester-release.json')
          check((installer||local)&&existsSync(manifest),404)
          const version=JSON.parse(readFileSync(manifest,'utf8')).version
          check(typeof version==='string'&&/^\d+\.\d+\.\d+$/.test(version),503)
          res.setHeader('Cache-Control','no-store')
          return send(200,{version})
        }
        if(path==='/ByteBridge-Setup.exe'){
          check(installer||local,503,'Сначала соберите клиент для своего домена')
          return file(req,res,installer||join(root,'ByteBridge-Setup.exe'))
        }
        if(path==='/ByteBridge-3D.html'){
          check(demoHash,404)
          res.setHeader('Content-Security-Policy',res.getHeader('Content-Security-Policy')+` ; script-src ${demoHash}`)
          return file(req,res,demoPath)
        }
        if(/^\/[a-zA-Z0-9_/-]+\.(ttf|webp|svg|txt|mp4|json)$/.test(path))return file(req,res,join(root,'public',path))
        if(/^\/passport\/[a-f0-9-]{36}$/.test(path)){
          rate('passport'+ip,90)
          return send(200,await tx(()=>authority.passport(path.slice(10))))
        }
        check(photoId||path==='/api'||path==='/auth/me'||/^\/jobs\/[a-f0-9-]{36}$/.test(path),404)
      }
      if(post)check(native?!req.headers.origin:req.headers.origin===origin&&!['cross-site','same-site'].includes(req.headers['sec-fetch-site']),403)
      const sid=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1)
      const setSession=s=>res.setHeader('Set-Cookie',cookie+'='+s+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(s?28800:0)+(local?'':'; Secure'))
      if(post&&method){
        rate('subscription:'+method+':'+ip,method==='apply'?8:method==='confirm'?12:method==='pair'?30:240)
        const data=await body(req,method==='admin'||method==='feed'?262144:method==='feedback'?120000:method==='keep'?16384:4096)
        const answer=await tx(()=>{
          const policy=ops.settings()
          if(method==='status'||method==='plans')return subs.publicInfo(policy.registration&&!policy.maintenance)
          if(method==='apply')return subs.apply(data,policy.registration&&!policy.maintenance)
          if(native){
            check(!policy.maintenance,503)
            return subs.portal.native(command,data,req.headers.authorization)
          }
          const actor=read('SELECT a.id,a.admin,m.blocked FROM sessions s JOIN accounts a ON a.id=s.actor JOIN members m ON m.id=a.id WHERE s.id=? AND s.expires>?',hash(sid||''),clock())
          check(actor&&!actor.blocked,401,'Войдите в профиль')
          check(!policy.maintenance||actor.admin,503)
          return subs.web(method,actor,data)
        })
        return send(200,answer)
      }
      if(post&&native){
        rate('native'+ip,240)
        const data=await body(req,path==='/v1/reports'?reportBytes:path==='/v1/checkpoint'?70000:4096)
        const result=await tx(()=>{
          if(path!=='/v1/claim')return authority.receive(data,path==='/v1/checkpoint')
          ops.claim(data)
          const assignment=authority.claim(data)
          ops.started(assignment.job,data)
          return assignment
        })
        return send(path==='/v1/reports'?201:200,result)
      }
      if(post&&['/auth/register','/auth/login','/auth/reset','/auth/recovery','/auth/delete'].includes(path)){
        rate('login'+ip,15)
        const a=await body(req,2048)
        const reg=path==='/auth/register',reset=path==='/auth/reset'
        const self=path==='/auth/recovery'||path==='/auth/delete'
        const loggedIn=()=>read('SELECT a.* FROM sessions s JOIN accounts a ON a.id=s.actor WHERE s.id=? AND s.expires>?',hash(sid||''),clock())
        const login=self?(await tx(loggedIn))?.login:String(a.login||'').trim().toLowerCase()
        if(self)check(login,401,'Войдите в профиль')
        check(/^[a-z0-9_]{3,30}$/.test(login)&&typeof a.password==='string'&&a.password.length>=12&&a.password.length<=160,400,'Логин от 3 до 30 символов. Пароль от 12 до 160 символов.')
        rate('user'+login,8)
        const row=await tx(()=>read('SELECT * FROM accounts WHERE login=?',login))
        const salt=!reset&&row?row.salt:randomBytes(16).toString('hex')
        check(pendingAuth<3,429)
        pendingAuth++
        let pwd
        try{pwd=await derive(a.password,salt,64,{N:32768,r:8,p:3,maxmem:67108864})}finally{pendingAuth--}
        const session=randomBytes(32).toString('hex')
        const result=await tx(()=>{
          let id=row?.id,recovery
          const {security}=store
          if(reg){
            const policy=ops.settings()
            check(policy.registration&&!policy.maintenance,403,'Регистрация временно закрыта')
            check(a.invite==null||typeof a.invite==='string',400,'Проверьте код приглашения.')
            const invite=!subs.registration()&&!a.invite?{admin:0}:read('DELETE FROM invites WHERE code=? AND expires>? RETURNING admin',hash(String(a.invite)),clock())
            check(invite&&!row&&!read('SELECT id FROM accounts WHERE login=?',login),403,'Проверьте приглашение или выберите другой логин.')
            id=randomUUID()
            recovery=security.enroll(id,invite.admin,a)
            run('INSERT INTO accounts VALUES(?,?,?,?,?)',id,login,salt,pwd.toString('hex'),invite.admin)
            run('INSERT INTO members(id,name,role,prefs) VALUES(?,?,?,?)',id,login,invite.admin?'admin':'member',JSON.stringify({registeredAt:clock()}))
            subs.enroll(id,a.invite)
          }else{
            // The async password hash must not race a reset, logout or deletion.
            const current=self?loggedIn():read('SELECT * FROM accounts WHERE id=?',id||'')
            const error=reset?'Проверьте логин и резервный код.':'Проверьте логин и пароль.'
            check(row&&current&&current.id===id&&current.pwd===row.pwd&&current.admin===row.admin,403,error)
            if(reset)security.verifyRecovery(id,a.recovery)
            else check(timingSafeEqual(pwd,Buffer.from(row.pwd,'hex')),403,error)
            if(row.admin)security.factor(id,a.otp)
            if(path==='/auth/delete'){
              check(a.confirm===true,400,'Подтвердите удаление аккаунта.')
              const lots=db.prepare('SELECT id FROM lots WHERE seller=?').all(id).map(lot=>lot.id)
              security.remove(id)
              ops.online.delete(id)
              return {deleted:true,id,lots}
            }
            if(reset||self){
              recovery=security.recovery(id)
              run('DELETE FROM sessions WHERE actor=?',id)
              subs.portal.revoke(id)
              if(reset)run('UPDATE accounts SET pwd=?,salt=? WHERE id=?',pwd.toString('hex'),salt,id)
            }
          }
          check(!read('SELECT blocked FROM members WHERE id=?',id)?.blocked,403)
          run('DELETE FROM sessions WHERE expires<=? OR id=?',clock(),hash(sid||''))
          run('INSERT INTO sessions VALUES(?,?,?)',hash(session),id,clock()+28800000)
          run('INSERT INTO activity VALUES(?,?,?,?,?)',randomUUID(),id,path.slice(6),id,clock())
          return {ok:true,recovery}
        })
        setSession(result.deleted?'':session)
        return send(200,result)
      }
      const data=post?await body(req,path==='/api'?3050000:2048):null
      const result=await tx(async()=>{
        const actor=read('SELECT a.id,a.admin,m.blocked FROM sessions s JOIN accounts a ON a.id=s.actor JOIN members m ON m.id=a.id WHERE s.id=? AND s.expires>?',hash(sid||''),clock())
        check(actor&&!actor.blocked,401,'Войдите в профиль')
        if(post&&path==='/auth/logout'){run('DELETE FROM sessions WHERE id=?',hash(sid));setSession('');return {ok:true}}
        if(!post&&path==='/auth/me')return {id:actor.id,admin:!!actor.admin,notice}
        rate('api'+actor.id,180)
        ops.online.set(actor.id,clock())
        if(post&&path==='/operations')return ops.api(actor,data)
        const policy=ops.settings()
        check(!policy.maintenance||actor.admin,503,'Идут технические работы. Повторите позже.')
        if(post&&path==='/api'&&['create','publish'].includes(data.type))check(policy.publishing,403,'Публикация временно приостановлена')
        if(photoId){
          const item=read(`SELECT l.photo FROM lots l JOIN members m ON m.id=l.seller
            WHERE l.id=? AND (l.seller=? OR ? OR (l.state='published' AND m.blocked=0)
            OR EXISTS (SELECT 1 FROM orders WHERE lot=l.id AND buyer=?))`,photoId,actor.id,actor.admin,actor.id)
          const src=unpackPhotos(item?.photo).find(v=>authority.photoUrl(photoId,v)===req.url)
          check(src?.startsWith('data:image/jpeg;base64,'),404)
          const data=Buffer.from(src.slice(23),'base64')
          check(data[0]===255&&data[1]===216&&data[2]===255,404)
          return data
        }
        if(post&&path==='/calibration')return authority.cal.api(actor,data)
        if(post&&path==='/jobs/active'){
          check(typeof data.ref==='string'&&data.ref.length===36)
          const query=data.purpose==='recheck'?'ord=?':'lot=? AND ord IS NULL'
          const row=read('SELECT id FROM jobs WHERE actor=? AND '+query+' AND received IS NULL AND claimed IS NOT NULL AND expires>?',actor.id,data.ref,clock())
          return {active:row?.id||null}
        }
        if(post&&path==='/jobs'){
          check(local||installer&&existsSync(installer),503,'Сборка тестера для этого домена не подключена.')
          const issued=authority.issue(actor.id,data);ops.issued(actor.id,issued.job);return issued
        }
        if(!post&&path.startsWith('/jobs/')){
          const j=read('SELECT received,expires,lot,ord FROM jobs WHERE id=? AND actor=?',path.slice(6),actor.id)
          check(j,404)
          const listing=j.received&&!j.ord&&read("SELECT json_extract(data,'$.testerDraft') AS stub FROM lots WHERE id=? AND seller=? AND state='ready' AND json_extract(data,'$.hardwareCheck.id')=? AND json_extract(data,'$.hardwareCheck.state')='completed'",j.lot,actor.id,j.received)
          return {done:!!j.received,expired:j.expires<=clock(),...(listing?{sellerListing:true,sellerDraft:!!listing.stub}:{})}
        }
        check(path==='/api',404)
        subs.beforeMarket(actor.id,data)
        const request=new Request(origin+'/api',post?{method:'POST',headers:{'content-type':'application/json',origin,
          'user-agent':req.headers['user-agent']||'','sec-ch-ua-mobile':req.headers['sec-ch-ua-mobile']||''},body:JSON.stringify(data)}:{})
        const response=await handleRequest(request,{DB,BB_SHOW_DEMO:policy.demo,BB_PILOT:authority,BB_RECORD:subs.record,BB_FOUNDER_BADGES:subs.visible(actor.id),BB_ADMIN_ID:actor.admin?actor.id:null},{userId:actor.id})
        if(post&&response.ok&&['publish','restore','cancel','resolve'].includes(data.type))subs.afterMarket()
        return response
      })
      if(Buffer.isBuffer(result)){
        res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':result.length,'Cross-Origin-Resource-Policy':'same-origin'})
        return res.end(req.method==='HEAD'?undefined:result)
      }
      if(result instanceof Response)return send(result.status,await result.json())
      return send(200,result)
    }catch(error){
      if(res.headersSent)return res.destroy()
      if(!error.status)console.error('request failed',error.code||error.name)
      send(error.status||500,{error:error.status?error.message:'Операция недоступна'})
    }
  })
  // Use the same serialized writer as interactive requests, including on idle servers.
  const timer=setInterval(()=>tx(()=>{}).catch(e=>console.error('scheduled services',e.code||e.name)),60000)
  timer.unref()
  server.once('close',()=>clearInterval(timer))
  return server
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.umask(0o077)
  const origin=process.env.BB_ORIGIN||'http://127.0.0.1:39141'
  application(open(),origin).listen(39141,'127.0.0.1',()=>console.log('ByteBridge pilot',origin))
}
