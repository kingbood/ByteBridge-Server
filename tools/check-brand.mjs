import assert from "node:assert/strict";
import {brandOf, colorFor, stripBrand} from "../app/brand-identity.js";
import {inventory,swatches} from "../app/parts.js";
import data from "../public/data/parts.json" with {type:"json"};
import masks from "../app/brand-masks.json" with {type:"json"};
import marks from "../app/marks.json" with {type:"json"};

const gpus = ["NVIDIA","AMD","Intel"];
const manufacturers = new Set();
let total=0, graphical=0, colored=0;
for(const [cat,rows] of Object.entries(data)){
  for(const [brand,model] of rows){
    manufacturers.add(brand);
    const name=brand+" "+model;
    const mark=brandOf(name,cat);
    assert.ok(Object.hasOwn(swatches,brand),brand);
    if(cat==="gpu"){
      assert.ok(gpus.includes(mark),name);
      if(/GeForce|Quadro|NVS |T(?:400|600|1000)\b/i.test(model))assert.equal(mark,"NVIDIA",name);
      if(/Radeon|FirePro|Vega Frontier/i.test(model))assert.equal(mark,"AMD",name);
      if(/\bArc\b/i.test(model))assert.equal(mark,"Intel",name);
    }else assert.equal(mark,brand,name);
    assert.match(colorFor(mark),/^#[a-f0-9]{6}$/i);
    const slug=mark.toLowerCase().replace(/[^a-z0-9]/g,"");
    if(marks[slug]||masks[slug])graphical++;
    if(colorFor(mark).toLowerCase()!=="#1f73c2")colored++;
    total++;
  }
}
for(const [cat,items] of Object.entries(inventory))
  for(const [name] of items)assert.ok(brandOf(name,cat),name);
for(const [name,expected] of [
  ["GeForce GT 720M","NVIDIA"],["GeForce 720M","NVIDIA"],["GT720M","NVIDIA"],
  ["  GeForce® GTX 1070 Ti","NVIDIA"],["Sapphire","AMD"],["SAPPHIRE NITRO+ RX 580","AMD"],
  ["ASUS ROG Strix RTX 4070","NVIDIA"],["MSI Radeon RX 6600","AMD"],
  ["XFX GeForce 9800 GT","NVIDIA"],["Sparkle Arc B580 TITAN","Intel"],
  ["ASUS","ASUS"],["MSI","MSI"],["Unknown",""]
])assert.equal(brandOf(name,"gpu"),expected,name);
assert.equal(brandOf("Sapphire","mb"),"Sapphire");
assert.equal(brandOf("PNY CS900","ssd"),"PNY");
assert.equal(brandOf("Cooler Master Hyper","cool"),"Cooler Master");
assert.equal(stripBrand({screen:"lot",current:{cat:"gpu",name:"MSI",hardwareCheck:{model:"GeForce GT 720M"}}}),"NVIDIA");
assert.equal(stripBrand({screen:"sell",draft:{cat:"gpu",name:"Sapphire"}}),"AMD");
assert.equal(stripBrand({screen:"catalog",cat:"gpu",brands:["MSI"],models:["MSI GeForce RTX 4070"],results:[]}),"NVIDIA");
assert.equal(stripBrand({screen:"catalog",cat:"gpu",brands:["ASUS"],models:[],results:[]}),"ASUS");
assert.equal(colorFor("NVIDIA"),"#76B900");
assert.equal(colorFor("AMD"),"#ED1C24");
assert.ok(marks.nvidia&&marks.amd&&marks.intel);
console.log({brands:manufacturers.size,total,graphical,colored,gpu:data.gpu.length});
