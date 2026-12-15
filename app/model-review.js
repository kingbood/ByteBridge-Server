// Treat formatting and common vendor prefixes as aliases. Keep model suffixes (Ti, SUPER, XT, etc.).
function modelKey(name){
  return String(name??"").replace(/[®™]/g,"").normalize("NFKC").trim().toUpperCase()
    .replace(/\((?:R|TM)\)|[®™]/g,"")
    .replace(/^(?:(?:NVIDIA|GEFORCE|AMD|RADEON|INTEL)\s+)+/,"")
    .replace(/[^\p{L}\p{N}]+/gu,"");
}
export function bbApplyModel(data,detected,token){
  const declared=data.name;
  delete data.modelReview;
  if(!modelKey(declared)||modelKey(declared)!==modelKey(detected))
    data.modelReview={declared,detected,token};
  data.name=detected;
}
export async function bbConfirmModel(a,key,id,one,run,fail){
  const lot=await one("SELECT data FROM lots WHERE id=? AND seller=? AND state='ready'",key,id);
  if(!lot)return fail("Подтвердить модель может только продавец до публикации.",403);
  const data=JSON.parse(lot.data),review=data.modelReview;
  if(!review||!review.token||a.token!==review.token||review.detected!==data.name)
    return fail("Данные проверки изменились. Обновите страницу объявления.",409);
  delete data.modelReview;
  const saved=await run("UPDATE lots SET data=? WHERE id=? AND seller=? AND state='ready' AND data=?",JSON.stringify(data),key,id,lot.data);
  if(!saved.meta.changes)return fail("Объявление изменилось. Обновите страницу.",409);
}
