import {inventory,slots,problems,power,cats} from "./parts.js";
const key="bytebridge.builder.listings.v1";
const normalize=s=>s.toLowerCase().replace(/[^а-яa-z0-9ё]/gi,"");
function match(slot,name,index){
 const same=row=>row&&normalize(row[0])===normalize(name);
 if(Number.isInteger(index)&&same(inventory[slot][index]))return index;
 const hits=inventory[slot].flatMap((row,i)=>same(row)?[i]:[]);
 return hits.length===1?hits[0]:null;
}
export function selection(p){
 const name=p.name.trim().slice(0,220);
 return {listingId:p.id,index:match(p.cat,name,p.index),name,price:p.price,
  spec:typeof p.spec==="string"?p.spec.slice(0,400):"",img:Number.isInteger(p.img)&&p.img>=0&&p.img<10000?p.img:null};
}
export function validBuild(value){
 const result={};
 for(const k of slots){
  const v=value?.[k];
  if(Number.isInteger(v)&&inventory[k][v])result[k]=v;
  else if(typeof v?.listingId==="string"&&/^[a-z0-9-]{1,100}$/i.test(v.listingId)&&typeof v.name==="string"&&v.name.trim()&&Number.isFinite(v.price)&&v.price>=0&&v.price<=1e9)
   result[k]=selection({...v,id:v.listingId,cat:k});
 }
 return result;
}
const draftKey=user=>user?key+"."+user:key;
export function loadDraft(user){
 try{const s=localStorage.getItem(draftKey(user));return s===null?null:validBuild(JSON.parse(s))}catch{return null}
}
export function storeDraft(build,user){localStorage.setItem(draftKey(user),JSON.stringify(validBuild(build)))}
export function evaluateBuild(build,live){
 const rows={},base={},missing=[],unavailable=[],changes=[];
 let total=0,unpriced=0;
 for(const k of slots){
  const v=build[k];
  if(v==null)continue;
  const item=v.listingId?live.find(p=>p.id===v.listingId&&p.cat===k):null;
  const index=v.listingId?v.index:v;
  const reference=inventory[k][index];
  const row=reference?[...reference]:[];
  if(v.listingId){
   const valid=item&&normalize(item.name)===normalize(v.name);
   if(!valid)unavailable.push(k);
   else if(v.price!==item.price)changes.push(k);
   row[0]=v.name;row[1]=valid?item.price:v.price;row[2]=v.spec||row[2];row[3]=v.img??row[3];
   row.photo=valid?item.photo:null;
  }
  if(!row[0])continue;
  rows[k]=row;
  if(reference)base[k]=index;else missing.push(cats[k]);
  if(Number.isFinite(row[1]))total+=row[1];else unpriced++;
 }
 const issues=problems(base);
 if(missing.length)issues.push("Не хватает характеристик для проверки — "+missing.join(", ")+". Сверьте их с продавцом.");
 if(unavailable.length)issues.push("Снято с продажи или недоступно — "+unavailable.map(k=>cats[k]).join(", ")+". В сумме оставлена сохранённая цена.");
 return {rows,base,total,issues,missing,unavailable,changes,unpriced,count:Object.keys(rows).length,
  watts:base.cpu!=null&&base.gpu!=null?power(base):null};
}
export function compatibleCandidate(base,p){
 const next=selection(p);
 if(next.index===null)return false;
 const existing=problems({...base,[p.cat]:undefined});
 return problems({...base,[p.cat]:next.index}).every(item=>existing.includes(item));
}
