import test from "node:test";
import assert from "node:assert/strict";
import {subscriptionRequest} from "../app/subscriptions.js";
import {allowance,dayCount,duration,keepOptions,offerFor,projectedRuns,scheduleLabel} from "../app/listing-services.js";

test("account quotes and public tariff amounts remain server values",()=>{
  const data={plans:{PRO:{month:39900,year:399000,annualSavings:79800}}};
  assert.equal(offerFor(data,"PRO"),data.plans.PRO);
  data.offer={month:27930,year:279300,annualSavings:55860};
  assert.equal(offerFor(data,"PRO"),data.offer);
  data.offers={PRO:{month:23940,year:239400,annualSavings:47880}};
  assert.equal(offerFor(data,"PRO"),data.offers.PRO);
  assert.equal(offerFor(data,"BUSINESS"),undefined);
  assert.deepEqual([1,3,7,11,21].map(dayCount),["1 день","3 дня","7 дней","11 дней","21 день"]);
  assert.equal(duration(86400001),"1 дн. 1 мин");
  assert.equal(duration(0),"0 мин");
});
test("no quota, manual credit or test switch bypasses the server decision",()=>{
  const data={usage:{bumps:{remaining:1},promotions:{remaining:0}},credits:2,controls:{bump:false,promotion:true,test:true}};
  assert.equal(allowance(data,"bump"),null);
  data.controls.bump=true;
  assert.equal(allowance(data,"bump"),"included");
  data.usage.bumps.remaining=0;
  assert.equal(allowance(data,"bump"),"credit");
  assert.equal(allowance(data,"promotion"),"test");
  data.controls.test=false;
  data.credits=0;
  assert.equal(allowance(data,"bump"),null);
  assert.equal(allowance(data,"promotion"),null);
});
test("renewal picks use only active server slots and disappear when limits are disabled",()=>{
  const listings={slots:[{lot:"a"},{lot:"b"}],keep:["a","a","old"],renewalLimit:1};
  assert.deepEqual(keepOptions({listings}).selected,["a"]);
  for(const renewalLimit of [null,undefined,2,10]){
    assert.equal(keepOptions({listings:{...listings,renewalLimit}}),null);
  }
  assert.equal(keepOptions({}),null);
});
test("autobump preview obeys a fixed timezone, weekdays, interval and exclusive period boundary",()=>{
  const now=Date.parse("2026-01-04T20:00:00Z");
  const cfg={time:"00:15",offset:180,weekdays:[1,3]};
  const detail={usage:{endsAt:Date.parse("2026-01-11T21:15:00Z")},bump:{intervalHours:24}};
  assert.equal(projectedRuns(cfg,detail,now),2);
  assert.equal(projectedRuns(cfg,detail,now,Date.parse("2026-01-06T00:00:00Z")),1);
  assert.equal(scheduleLabel(cfg),"Пн, Ср · 00:15 UTC+03:00");
  detail.bump.intervalHours=49;
  assert.equal(projectedRuns(cfg,detail,now),1);
  detail.bump.nextAt=Date.parse("2026-01-07T21:15:01Z");
  assert.equal(projectedRuns(cfg,detail,now),0);
  assert.equal(projectedRuns({...cfg,time:""},detail,now),null);
  assert.equal(scheduleLabel({...cfg,offset:-330}),"Пн, Ср · 00:15 UTC−05:30");
});
test("seller operations only use the signed-in session and never infer success from prices",async()=>{
  for(const action of ["services","boost","schedule","listingstats","keep","feed","events"]){
    await subscriptionRequest(action,{},null,async(path,options)=>{
      assert.equal(path,"/v1/subscriptions/"+action);
      assert.equal(options.mode,"same-origin");
      assert.equal(options.credentials,"same-origin");
      return Response.json({ok:true});
    });
  }
  await assert.rejects(subscriptionRequest("boost",{},null,async()=>Response.json({price:0})),/не подтвердил/);
  await assert.rejects(subscriptionRequest("billing",{},null,()=>assert.fail()),/Неизвестное/);
});
