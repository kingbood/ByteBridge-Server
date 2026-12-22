// node --test tools/check-new-listings.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {mkdtempSync, rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {handleRequest} from "../app/api/service.js";
import {open} from "../pilot/store.mjs";
import {isNewListing, conditions} from "../app/api/market.js";
import {matchesDiagnostics} from "../app/catalog.js";
import {cats, slots} from "../app/parts.js";
import {testerPages} from "../app/tester-pages.js";

const fields={name:"Factory sealed",city:"Москва",price:12500,condition:"Новое"};
const supported=["gpu","cpu","ram","ssd","hdd","mb","laptop"];
const modes=["Pages","Pilot","Worker"];

function fixture(t,mode) {
  const temp=mkdtempSync(join(tmpdir(),"bb-new-listing-"));
  const {db,DB,authority}=open(temp);
  const old=globalThis.bbPages;
  t.after(()=>{globalThis.bbPages=old;db.close();rmSync(temp,{recursive:true,force:true})});
  const env={DB,BB_PILOT:mode==="Pilot"?authority:null,BB_PAGES:mode==="Pages",BB_ADMIN_ID:"admin"};
  if(env.BB_PAGES){
    const one=(sql,args)=>db.prepare(sql).get(...args);
    const run=(sql,args)=>db.prepare(sql).run(...args);
    globalThis.bbPages=testerPages({one,run,refresh(){},persist(){},locked:fn=>fn()});
  }
  async function req(actor,type,id,args={},status=200){
    const response=await handleRequest(new Request("https://localhost/api",type?{
      method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({type,id,...args})
    }:{}),env,{userId:actor});
    const result=await response.json();
    assert.equal(response.status,status,mode+" "+type+" "+(result.error||""));
    return result;
  }
  return {req,db,authority};
}

test("only explicit new condition, no configurator slot changes",()=>{
  assert.equal(conditions[0],"Б/у");
  for(const condition of [null,undefined,...conditions])assert.equal(isNewListing({condition}),condition==="Новое");
  assert.deepEqual(slots,["gpu","cpu","mb","ram","ssd","psu","cool","case"]);
});

test("pilot · a detached notebook stays private to its owner",async t=>{
  const {req,db,authority}=fixture(t,"Pilot");
  const owner="notebook-owner";
  const id=(await req(owner,"create",null,{...fields,cat:"laptop",condition:"Б/у"})).next;
  const entry={...fields,cat:"laptop",condition:"Б/у",notebookPin:{maker:"Example"},
    laptopReport:{schema:"bb-laptop-basic-1",finished:Date.now(),info:{maker:"Example",fingerprint:"private-value"}}};
  entry.notebookSeal=authority.signNotebook(owner,id,entry);
  db.prepare("UPDATE lots SET data=? WHERE id=?").run(JSON.stringify(entry),id);
  const launch=authority.beginNotebook(owner,id,Date.now());
  assert(launch);
  const result=await req(owner,"edit",id,{condition:"Новое"});
  assert.equal(result.detachedChecks.length,1);
  assert.deepEqual(result.detachedChecks[0].report,entry.laptopReport);
  assert(!authority.notebookSession(owner,id,Date.now()));
  await req(owner,"publish",id);
  const visitor=await req("visitor");
  assert.deepEqual(visitor.detachedChecks,[]);
  assert(!JSON.stringify(visitor).includes("private-value"));
});

for(const mode of modes){
  test(mode+" · all categories may be new, no report, grade or verification",async t=>{
    const {req,db}=fixture(t,mode);
    for(const cat of Object.keys(cats)){
      const seller="seller-"+cat;
      const created=await req(seller,"create",null,{...fields,cat,beginLaptop:true,testId:"invalid",
        hardwareCheck:{signed:true},grade:"A",reportId:"made-up",laptopReport:{complete:true}});
      const id=created.next;
      assert(!created.session);
      assert.equal(created.lots.find(p=>p.id===id).state,"ready");
      await req(seller,"test",id,{},400);
      await req(seller,"publish",id);
      const item=(await req("buyer")).lots.find(p=>p.id===id);
      assert(isNewListing(item));
      assert.equal(item.state,"published");
      assert(!item.grade&&!item.checkedAt&&!item.hardwareCheck&&!item.report&&!item.laptopReport&&!item.demo&&!item.invalidSignature);
      assert(matchesDiagnostics(item,{condition:"Новое",test:"untested",passport:"none"}));
      for(const filters of [{condition:"Как новое"},{passport:"report"},{test:"PASS"},{since:"2000-01-01"},{maxTemp:100}])
        assert(!matchesDiagnostics(item,filters));
    }
    assert.equal(db.prepare("SELECT COUNT(*) n FROM checks").get().n,0);
  });

  test(mode+" · personal acceptance creates no hardware evidence, existing orders stay locked",async t=>{
    const {req,db,authority}=fixture(t,mode);
    for(const cat of ["gpu","laptop","case"]){
      const id=(await req("seller","create",null,{...fields,cat})).next;
      await req("seller","publish",id);
      const order=(await req("buyer","buy",id)).next;
      await req("seller","edit",id,{condition:"Б/у"},400);
      await req("buyer","receive",order);
      await req("buyer","check",order,{confirm:true},400);
      if(mode==="Pilot")assert.throws(()=>authority.issue("buyer",{ref:order,purpose:"recheck"}));
      if(mode!=="Worker")await req("buyer","beginNotebookOrder",order,{},400);
      const done=await req("buyer","check",order,{confirmNew:true});
      assert.equal(done.orders.find(o=>o.id===order).state,"done");
      assert.equal(done.lots.find(p=>p.id===id).state,"sold");
    }
    for(const name of ["order_passports","checks"])
      assert.equal(db.prepare("SELECT COUNT(*) n FROM "+name).get().n,0);
  });

  test(mode+" · reclassifying detaches evidence, cancels pending work, requires a fresh used listing check",async t=>{
    const {req,db,authority}=fixture(t,mode);
    const id=(await req("seller","create",null,{...fields,cat:"gpu",condition:"Как новое"})).next;
    await req("seller","publish",id,{condition:"Новое"},400);
    const job=mode==="Pilot"?authority.issue("seller",{ref:id,purpose:"sale"}):null;
    const prev={cat:"gpu",name:"Old",city:"Москва",price:500,condition:"Б/у",
      hardwareCheck:{kind:"gpu",model:"Old",state:"incomplete",finished:Date.now()},
      spec:"old",modelReview:{model:"Old"},testerDraft:true,notebookPin:{},notebookSeal:"old"};
    db.prepare("UPDATE lots SET data=? WHERE id=?").run(JSON.stringify(prev),id);
    const changed=await req("seller","edit",id,fields);
    const item=changed.lots.find(p=>p.id===id);
    assert(isNewListing(item));
    for(const key of ["hardwareCheck","modelReview","spec","testerDraft","notebookPin","notebookSeal"])
      assert(!Object.hasOwn(item,key),key);
    if(job){
      assert.equal(db.prepare("SELECT expires FROM jobs WHERE id=?").get(job.job).expires,0);
      assert.throws(()=>authority.issue("seller",{ref:id,purpose:"sale"}));
    }
    if(mode==="Pages"){
      const archive=globalThis.bbPages.archive;
      const old=archive.list().find(r=>r.model==="Old");
      assert(old&&!archive.usable(old));
      assert.throws(()=>archive.prepare(item,old.historyId));
    }
    await req("seller","publish",id);
    const edited=await req("seller","edit",id,{condition:"Б/у"});
    assert.equal(edited.lots.find(p=>p.id===id).state,"draft");
    assert(!(await req("buyer")).lots.some(p=>p.id===id));
    await req("seller","publish",id,{},400);
    if(mode!=="Worker")await req("seller","test",id,{},400);
    for(const cat of supported){
      if(mode==="Worker"&&cat==="laptop")continue;
      const other=(await req("other","create",null,{...fields,cat,condition:"Как новое"})).next;
      await req("other","publish",other,{},400);
    }
    if(mode!=="Worker")await req("other","create",null,{...fields,cat:"case",condition:"Б/у"},400);
  });
}
