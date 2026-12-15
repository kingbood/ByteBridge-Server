export const kinds={gpu:'Видеокарты',cpu:'Процессоры',ram:'Оперативная память',ssd:'SSD',hdd:'HDD',mb:'Материнские платы'}
export const units={gpu:'пар/с',cpu:'МиБ/с SHA-256',ram:'МиБ/с сверки',ssd:'МиБ/с чтения',hdd:'МиБ/с чтения',mb:'устройств PnP'}
export const weights={
 gpu:{'Память VRAM':25,'Рендеринг':20,'Охлаждение':20,'Производительность':15,'Частоты':10,'Вычисления':10},
 cpu:{'Вычисления':30,'Стабильность':20,'Все потоки':15,'Один поток':10,'Температура':15,'Частоты':10},
 ram:{'Шаблоны':35,'Адресация':20,'Стабильность':20,'Пропускная способность':10,'Задержки':10,'Профиль':5},
 ssd:{'Износ':25,'Целостность':25,'Резерв':15,'Чтение':10,'Стабильность':10,'Температура':10,'Предупреждения':5},
 hdd:{'Сектора':35,'Переназначения':20,'Ошибки чтения':20,'Отклик':10,'Стабильность':10,'Температура':5},
 mb:{'Стабильность':25,'PCIe':20,'Память':15,'Накопители':15,'Температура':10,'Сеть и звук':10,'BIOS':5}
}
export const round=n=>Math.round(n*100)/100
export function quantile(sorted,q){
 if(!sorted.length)return null
 const i=(sorted.length-1)*q,j=Math.floor(i)
 return sorted[j]+(sorted[Math.ceil(i)]-sorted[j])*(i-j)
}
const sorted=a=>a.slice().sort((x,y)=>x-y)
function fence(values){
 const v=sorted(values),med=quantile(v,.5),mad=quantile(sorted(v.map(x=>Math.abs(x-med))),.5)
 const q1=quantile(v,.25),q3=quantile(v,.75)
 return n=>v.length>=10&&(mad>0?Math.abs(n-med)>3.5*1.4826*mad:n<q1-1.5*(q3-q1)||n>q3+1.5*(q3-q1))
}
function summary(values){
 const a=sorted(values)
 if(!a.length)return null
 const percentile=p=>round(quantile(a,p))
 return {min:a[0],p10:percentile(.1),median:percentile(.5),p90:percentile(.9),max:a.at(-1),values:a.map(round)}
}
// Keep one median per physical unit within a single version and test configuration.
export function aggregate(rows){
 const groups=new Map()
 for(const r of rows){
  if(!groups.has(r.key))groups.set(r.key,[])
  groups.get(r.key).push(r)
 }
 return [...groups.values()].map(list=>{
  const {key,kind,model,build,profile}=list[0],devices=new Map(),ignored={},failures=new Map()
  function reject(reason){ignored[reason]=(ignored[reason]||0)+1}
  for(const r of list){
   if(r.unit&&r.fault){
    const id=JSON.stringify([r.unit,r.fault])
    if(!failures.has(id))failures.set(id,new Set())
    failures.get(id).add(r.job)
   }
   if(r.reason||!r.unit){reject(r.reason||'Нет идентификатора');continue}
   if(!Number.isFinite(r.speed)||r.speed<=0||(kind!=='mb'&&!(Number.isFinite(r.temp)&&r.temp>0&&r.temp<130))){reject('Нет сопоставимых замеров');continue}
   if(!devices.has(r.unit))devices.set(r.unit,[])
   devices.get(r.unit).push(r)
  }
  const anonymous=list.filter(r=>!r.unit&&r.reason==='Нет идентификатора экземпляра'&&Number.isFinite(r.speed)&&r.speed>0)
  const exploratory=anonymous.length?{count:anonymous.length,speed:summary(anonymous.map(r=>r.speed)),temp:summary(anonymous.map(r=>r.temp).filter(x=>Number.isFinite(x)&&x>0))}:null
  const points=[]
  for(const runs of devices.values()){
   const mid=k=>quantile(sorted(runs.map(r=>r[k])),.5)
   points.push({speed:mid('speed'),temp:kind==='mb'?null:mid('temp'),actor:runs[0].actor})
  }
  const high=fence(points.map(p=>p.speed)),hot=fence(points.map(p=>p.temp))
  const good=[],outliers=[]
  for(const p of points){
   if(high(p.speed)||hot(p.temp))outliers.push({temp:p.temp,speed:p.speed})
   else good.push(p)
  }
  const n=good.length,speed=summary(good.map(x=>x.speed)),temp=kind==='mb'?null:summary(good.map(x=>x.temp))
  const sources=new Map()
  for(const p of good)sources.set(p.actor,(sources.get(p.actor)||0)+1)
  const blocks=[]
  if(kind==='mb')blocks.push('Инвентаризация PnP не измеряет скорость')
  if(n<30)blocks.push('Нужно 30 разных экземпляров')
  if(sources.size<5||[...sources.values()].some(v=>v>n*.4))blocks.push('Нужно 5 участников, каждый до 40% выборки')
  if(speed&&(speed.p90-speed.p10)>.35*speed.median)blocks.push('Большой разброс скорости')
  if(outliers.length>points.length*.1)blocks.push('Более 10% выбросов')
  return {key,kind,model,profile,build,runs:list.length,exploratory,distinct:points.length,n,sources:sources.size,
   repeated:[...failures.values()].filter(s=>s.size>=2).length,ignored,outliers,blocks,speed,temp,
   level:n<10?'Сбор данных':n<30?'Предварительно':n<100?'Первичный диапазон':n<500?'Расширенная выборка':'Крупная выборка'}
 })
}
export function compareRun(speed,temp,rule){
 if(!rule||!(speed>0&&temp>0))return null
 const percent=round(speed/rule.median*100)
 return {revision:rule.revision,n:rule.n,percent,delta:round(temp-rule.tempMedian),
  low:percent<rule.minPercent,hot:temp>rule.maxTemp}
}
