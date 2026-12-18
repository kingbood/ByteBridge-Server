import assert from "node:assert/strict";
import {bbChecks,bbGuide} from "../app/buyer-guide.js";
import {bbExamples,bbIsExample} from "../app/buyer-examples.js";
import {seeds,cats} from "../app/parts.js";
import {metrics} from "../app/passport.js";
const now=Date.now();
const guide=(cat,values={},overrides={},extra={})=>bbGuide({cat,...extra},
  {kind:cat,values,finished:now,signed:true,errors:0,state:"completed",...overrides},
  ()=>({score:93}),()=>({status:"Подтверждена"}),now);
for(const cat of Object.keys(cats)){
  assert.ok(bbChecks[cat]);
  const a=bbGuide({cat},null);
  assert.equal(a.tone,"check");
  assert.ok(a.problems[0].effect&&a.problems[0].question);
}
for(const [cat,values] of [["gpu",{vramErrors:1,dxErrors:2}],["ram",{ramErrors:1}],["cpu",{cpuFp64Errors:1}],["ssd",{percentageUsed:100}],["hdd",{pending:2}]]){
  assert.equal(guide(cat,values).tone,"review");
}
assert.equal(guide("cpu").tone,"ok");
assert.equal(guide("mb").tone,"check");
assert.equal(guide("gpu",{vramErrors:2,dxErrors:1},{signed:false}).problems.filter(p=>p.level===2).length,2);
assert.equal(guide("gpu",{},{},{invalidSignature:true}).tone,"review");
assert.equal(guide("cpu",{},{finished:now-604800000}).tone,"check");
assert.equal(guide("cpu",{stopC:90},{peaks:{temp:84}}).tone,"check");
assert.equal(guide("cpu",{},{state:"incomplete"}).tone,"check");
assert.equal(seeds.filter(bbIsExample).length,5);
for(const p of seeds.filter(bbIsExample)){
  const [,,fields,values]=bbExamples[p.id];
  const m=metrics(p);
  assert.equal(m.score,null);
  for(const [name,value] of Object.entries(fields))assert.equal(Object.fromEntries(m.rows)[name],value);
  assert.notEqual(bbGuide(p,{kind:p.cat,values},null,null,0,true).tone,"ok");
  assert.ok(!bbIsExample({...p,seller:"user"}));
}
console.log("Buyer advice and five example passports passed");
assert.equal(guide("cpu").title,"Хороший результат проверки");
assert.equal(guide("gpu",{vramErrors:12}).title,"Требуется дополнительная проверка");
assert.equal(guide("ssd",{criticalWarning:1}).title,"Обнаружены ошибки");
assert.equal(guide("cpu",{},{severity:"critical"}).tone,"bad");
assert.equal(bbGuide({cat:"cpu"},null).title,"Стоит уточнить детали");
assert.equal(bbGuide({cat:"cpu"},{kind:"cpu",state:"completed",errors:0,finished:now,signed:true},()=>({score:89}),null,now).title,"Можно рассмотреть покупку");
