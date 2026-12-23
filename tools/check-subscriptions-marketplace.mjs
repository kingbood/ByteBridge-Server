import {test} from "node:test";
import assert from "node:assert/strict";
import {badgeNumber,deviceCode,enabled,formatPrice,reportAttachment,seatCount,serverLink,subscriptionRequest} from "../app/subscriptions.js";

test("numbers and progress only come from coherent server snapshots",()=>{
  assert.equal(badgeNumber(1),"#001");
  assert.equal(badgeNumber(100),"#100");
  for(const n of [undefined,0,-1,"37",4.2])assert.equal(badgeNumber(n),"");
  assert.equal(seatCount(null),null);
  assert.equal(seatCount({capacity:100,used:1,remaining:100}),null);
  assert.equal(seatCount({capacity:100,used:99,remaining:1}).waiting,false);
  assert.equal(seatCount({capacity:100,used:100,remaining:0}).waiting,true);
  assert.equal(seatCount({capacity:120,used:101,remaining:19}).capacity,120);
});
test("membership flags, PRO price and device code are not inferred from a paid tier or a URL",()=>{
  assert.equal(enabled({tier:"PRO"},"planPage"),false);
  assert.equal(enabled({tier:"FREE",features:["planPage"]},"planPage"),true);
  assert.match(formatPrice(27930),/^279,30/);
  assert.match(formatPrice(279300),/^2\s793/);
  assert.equal(deviceCode("bb-device/ABCD1234"),"ABCD1234");
  for(const code of ["bb-device/abCD1234","bb-device/ABCD1234?token=leak","bb-device/ABCD1234/","tester-profile/ABCD1234"])
    assert.equal(deviceCode(code),"");
  assert.equal(serverLink("https://example.org","beta"),"https://example.org/#beta");
  for (const origin of ["http://localhost",null,"https://visitor@example.org/","https://example.org/?ref=tracking","//example.org"])
    assert.equal(serverLink(origin,"beta"),null);
  assert.equal(serverLink("https://example.org","bb-device/ABCD1234"),null);
});
test("explicit attachment consent, type and maximum size are checked before reading",async()=>{
  let reads=0;
  const file={name:"sample.json",size:96*1024,text:async()=>{reads++;return '{"errors":0}'}};
  assert.deepEqual(await reportAttachment(null,false),{});
  await assert.rejects(reportAttachment(file,false),/Подтвердите/);
  await assert.rejects(reportAttachment({...file,size:file.size+1},true),/96/);
  assert.equal(reads,0);
  assert.deepEqual(await reportAttachment(file,true),{report:{errors:0},consent:true});
  await assert.rejects(reportAttachment({...file,text:async()=>"[]"},true),/JSON/);
  await assert.rejects(reportAttachment({...file,text:async()=>"error"},true),/JSON/);
});
test("only fixed same-origin endpoints are used, and a failed confirmation never grants access",async()=>{
  const send=async(path,init)=>{
    assert.equal(path,"/v1/subscriptions/confirm");
    assert.equal(init.method,"POST");
    assert.equal(init.credentials,"same-origin");
    assert.equal(init.redirect,"error");
    assert.deepEqual(JSON.parse(init.body),{userCode:"ABCD1234"});
    return Response.json({ok:true});
  };
  assert.deepEqual(await subscriptionRequest("confirm",{userCode:"ABCD1234"},null,send),{ok:true});
  await assert.rejects(subscriptionRequest("../admin",{},null,send),/Неизвестное/);
  await assert.rejects(subscriptionRequest("me",{},null,()=>{throw Error("offline")}),/не отвечает/);
  await assert.rejects(subscriptionRequest("confirm",{},null,()=>Response.json({ok:false})),/не подтвердил/);
  await assert.rejects(subscriptionRequest("confirm",{},null,()=>Response.json({error:"Истекло"},{status:403})),/Истекло/);
});
