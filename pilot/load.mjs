// Fixed loopback endpoint and a fresh disposable database, never the deployed service.
import {open} from './store.mjs'
import {application} from './server.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'bb-load-')),store=open(dir),origin='http://127.0.0.1:39149',srv=application(store,origin)
srv.listen(39149,'127.0.0.1')
await once(srv,'listening')
try{
 const cookies=[]
 for(let i=0;i<100;i++){
  const id='load'+i,session=randomBytes(32).toString('hex')
  store.db.prepare("INSERT INTO members(id,name,role,prefs) VALUES(?,?,'member','{}')").run(id,id)
  store.db.prepare("INSERT INTO accounts VALUES(?,?,?, ?,0)").run(id,id,'','')
  const {hash}=await import('./ledger.mjs')
  store.db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(session),id,Date.now()+300000)
  cookies.push('bb='+session)
 }
 const results=[]
 async function request(cookie,body){
  const start=performance.now()
  const res=await fetch(origin+'/api',{headers:{cookie,origin,'Content-Type':'application/json'},method:body?'POST':'GET',body:body&&JSON.stringify(body)})
  const data=await res.json()
  assert.equal(res.status,200);assert(data.me.id)
  results.push(performance.now()-start)
 }
 const start=performance.now()
 for(let n=0;n<6;n++)await Promise.all(cookies.map(cookie=>request(cookie,n===0?{type:'create',cat:'gpu',name:'Test',price:1000,city:'Москва'}:null)))
 results.sort((a,b)=>a-b)
 assert.equal(store.db.prepare('SELECT count(*) n FROM lots').get().n,100)
 console.log({requests:results.length,ms:Math.round(performance.now()-start),p50:Math.round(results[299]),p95:Math.round(results[569]),max:Math.round(results.at(-1))})
}finally{srv.close();store.db.close();rmSync(dir,{recursive:true,force:true})}
