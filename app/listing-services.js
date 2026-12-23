// All amounts, including savings and discounts, come from the subscriptions API.
// Never derive a quote from the period length, nominal prices or local tier.
export function offerFor(data,tier){
  const plan=data.plans?.[tier];
  return data.offers?.[tier]||(tier==="PRO"&&data.offer)||plan;
}
export function allowance(detail,kind){
  const promotion=kind==="promotion";
  const remaining=detail.usage?.[promotion?"promotions":"bumps"]?.remaining;
  const credit=!promotion&&detail.credits>0;
  if(!detail.controls?.[kind])return null;
  if(remaining>0)return "included";
  if(credit)return "credit";
  return detail.controls.test?"test":null;
}
export function dateTime(stamp){
  return Number.isFinite(stamp)&&stamp>0?new Date(stamp).toLocaleString("ru-RU",{
    day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"
  }):"";
}
export function duration(ms){
  if(!Number.isFinite(ms)||ms<1)return "0 мин";
  const minutes=Math.ceil(ms/60000);
  const parts=[Math.floor(minutes/1440)+" дн.",Math.floor(minutes/60)%24+" ч",minutes%60+" мин"];
  return parts.filter(p=>!p.startsWith("0 ")).join(" ");
}
export function utc(offset){
  const n=Math.abs(offset);
  return "UTC"+(offset<0?"−":"+")+String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
}
export function dayCount(days){
  return days+" "+(days%10===1&&days%100!==11?"день":[2,3,4].includes(days%10)&&![12,13,14].includes(days%100)?"дня":"дней");
}
export const weekdays=["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
export const sources={included:"Включено в тариф",beta:"Квота беты",credit:"Отдельная квота",admin:"Назначено вручную",test:"Тестовый режим",auto:"По расписанию"};
export function scheduleLabel(schedule){
  return schedule.weekdays.map(day=>weekdays[day-1]).join(", ")+" · "+schedule.time+" "+utc(schedule.offset);
}
export function keepOptions(usage){
  const list=usage?.listings;
  const limit=list?.renewalLimit;
  if(!Number.isSafeInteger(limit)||limit<1||!Array.isArray(list.slots)||list.slots.length<=limit)return null;
  const allowed=new Set(list.slots.map(slot=>slot.lot));
  return {limit,slots:list.slots,selected:[...new Set(list.keep||[])].filter(id=>allowed.has(id))};
}
// Preview only. The server owns scheduling, quota use and the final nextAt.
export function projectedRuns({weekdays,time,offset},detail,now,expiresAt){
  const end=Math.min(detail.usage?.endsAt,expiresAt??Infinity);
  const gap=detail.bump?.intervalHours*3600000;
  if(!Number.isFinite(end)||!Number.isFinite(gap)||gap<0||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
  const [hours,minutes]=time.split(":").map(Number);
  const day=86400000,shift=offset*60000;
  let start=Math.floor((now+shift)/day)*day-shift+(hours*60+minutes)*60000;
  let threshold=Math.max(now+1,detail.bump.nextAt||0);
  let count=0;
  for(let at=start;at<end&&at<start+day*35;at+=day){
    if(at>=threshold&&weekdays.includes(new Date(at+shift).getUTCDay()||7)){
      count++;threshold=at+gap;
    }
  }
  return count;
}
