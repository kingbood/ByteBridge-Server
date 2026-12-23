// The marketplace and the diagnostic app consume the same server decisions.
// No plan, discount, right, cap or account token is persisted in the browser.
export const deviceCode = route => /^bb-device\/([A-Z0-9]{8})$/.exec(route)?.[1] || "";
export const badgeNumber = n => Number.isSafeInteger(n) && n > 0 ? "#" + String(n).padStart(3,"0") : "";
export const enabled = (record,key) => record?.features?.includes(key) === true;
export const formatPrice = n => Number.isSafeInteger(n) && n >= 0
  ? (n / 100).toLocaleString("ru-RU",{style:"currency",currency:"RUB",minimumFractionDigits:n % 100 ? 2 : 0})
  : "Нет цены";
export const formatDate = ms => Number.isFinite(ms) && ms > 0
  ? new Date(ms).toLocaleDateString("ru-RU",{day:"numeric",month:"long",year:"numeric"})
  : "";
export function serverLink(origin,route) {
  if (!["beta","membership","bb-device"].includes(route)) return null;
  try {
    const url = new URL(origin);
    if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||url.pathname!=="/")return null;
    return url.origin+"/#"+route;
  } catch { return null; }
}
export function seatCount(data){
  if(![data?.capacity,data?.used,data?.remaining].every(n=>Number.isSafeInteger(n)&&n>=0) ||
     data.used+data.remaining!==data.capacity) return null;
  return {capacity:data.capacity,used:data.used,remaining:data.remaining,waiting:data.remaining===0};
}
export async function reportAttachment(file,consent){
  if(!file?.name)return {};
  if(!consent)throw Error("Подтвердите отправку отчёта или уберите файл.");
  if(file.size>96*1024)throw Error("Размер отчёта превышает 96 КиБ.");
  let report;
  try{report=JSON.parse(await file.text())}catch{throw Error("Файл не удалось открыть как JSON.")}
  if(!report || typeof report!=="object" || Array.isArray(report))throw Error("Ожидается отчёт в формате JSON.");
  return {report,consent:true};
}
export async function subscriptionRequest(action,body={},signal,request=fetch) {
  if(!["status","me","apply","confirm","optout","feedback","redeem","deactivate",
    "services","boost","schedule","listingstats","keep","feed","events"].includes(action))
    throw Error("Неизвестное действие");
  let response,payload;
  try{
    response=await request("/v1/subscriptions/"+action,{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),
      signal,credentials:"same-origin",mode:"same-origin",cache:"no-store",redirect:"error"
    });
    payload=await response.json();
  }catch(error){
    if(signal?.aborted)throw error;
    throw Error("Сервер подписок не отвечает. Повторите попытку позже.");
  }
  if(!response.ok||payload?.error)throw Error(typeof payload?.error==="string"?payload.error:
    response.status===401?"Войдите в ByteBridge заново.":"Сейчас запрос не выполнен.");
  if(!payload||typeof payload!=="object"||(["status","me"].indexOf(action)===-1&&payload.ok!==true))
    throw Error("Сервер не подтвердил действие.");
  return payload;
}
