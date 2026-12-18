import assert from "node:assert/strict";
import {assembly} from "../app/notebook-flight.js";
for(const basic of [false,true]){
 const frame=assembly(basic);
 const sample=p=>{
  const {points,field,pitch,yaw,roll}=frame(p,0);
  assert(points.length>8000&&points.length%8===0);
  assert(points.every(Number.isFinite));
  assert([field,pitch,yaw,roll].every(Number.isFinite));
  assert(field>=45);
  return {field,points:points.slice()};
 };
 const start=sample(0);
 for(let i=1;i<=28;i++)sample(i/4);
 const end=sample(7);
 assert.equal(start.field,end.field);
 assert.notDeepEqual(start.points,end.points);
 assert.deepEqual(sample(0),start);
 for(let i=3;i<=6;i++){
  const close=sample(i);
  assert(close.field<60);
  sample(i+.5);
  assert.deepEqual(sample(i),close);
 }
}
console.log("Forward and reverse notebook camera paths passed");
