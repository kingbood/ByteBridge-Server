import assert from "node:assert/strict";
import {brandOf, colorFor, stripBrand} from "../app/brand-identity.js";
import {inventory,swatches} from "../app/parts.js";
import data from "../public/data/parts.json" with {type:"json"};
import masks from "../app/brand-masks.json" with {type:"json"};
import marks from "../app/marks.json" with {type:"json"};


const manufacturers = new Set();
let total=0, graphical=0, colored=0;
for(const [cat,rows] of Object.entries(data)){
  for(const [brand,model] of rows){
    manufacturers.add(brand);
    const name=brand+" "+model;
    const mark=brandOf(name,cat);
    assert.ok(Object.hasOwn(swatches,brand),brand);
    const expected=cat==="gpu" && ["Sapphire","ATI"].includes(brand) ? "AMD" : brand;
    assert.equal(mark,expected,name);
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
  ["ASUS ROG Strix RTX 4070","ASUS"],["MSI Radeon RX 6600","MSI"],
  ["MSI GeForce RTX 4070","MSI"],["GeForce RTX 4060 (MSI)","MSI"],
  ["Palit GeForce GTX 1060","Palit"],["Палит RTX 3060","Palit"],
  ["NVIDIA GeForce RTX 4090 Palit","Palit"],["Intel Arc A750","Intel"],
  ["Radeon RX 6800","AMD"],["Gigabyte Radeon RX 7600","Gigabyte"],
  ["XFX GeForce 9800 GT","XFX"],["Sparkle Arc B580 TITAN","Sparkle"],
  ["ASUS","ASUS"],["MSI","MSI"],["Unknown",""]
])assert.equal(brandOf(name,"gpu"),expected,name);
assert.equal(brandOf("Sapphire","mb"),"Sapphire");
assert.equal(brandOf("PNY CS900","ssd"),"PNY");
assert.equal(brandOf("Cooler Master Hyper","cool"),"Cooler Master");
assert.equal(stripBrand({screen:"lot",current:{cat:"gpu",name:"MSI",hardwareCheck:{model:"GeForce GT 720M"}}}),"MSI");
assert.equal(stripBrand({screen:"sell",draft:{cat:"gpu",name:"Sapphire"}}),"AMD");
assert.equal(stripBrand({screen:"catalog",cat:"gpu",brands:["MSI"],models:["MSI GeForce RTX 4070"],results:[]}),"MSI");
assert.equal(stripBrand({screen:"catalog",cat:"gpu",brands:["ASUS"],models:[],results:[]}),"ASUS");
assert.equal(colorFor("NVIDIA"),"#76B900");
assert.equal(colorFor("AMD"),"#ED1C24");
assert.ok(marks.nvidia&&marks.amd&&marks.intel);
console.log({brands:manufacturers.size,total,graphical,colored,gpu:data.gpu.length});
assert.equal(colorFor("MSI"),"#FF0000");
assert.equal(colorFor("Palit"),"#439735");
assert.ok(marks.msi && masks.palit);
