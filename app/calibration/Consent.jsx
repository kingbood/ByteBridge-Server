import React from 'react'
export async function request(data){
 const r=await fetch('/calibration',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const out=await r.json()
 if(!r.ok)throw Error(out.error||'Повторите запрос')
 return out
}
export function CalibrationConsent(){
 const [enabled,set]=React.useState(null),[busy,lock]=React.useState(false),[error,notify]=React.useState('')
 async function send(data){
  lock(true);notify('')
  try{set((await request(data)).enabled)}catch(e){notify(e.message)}finally{lock(false)}
 }
 React.useEffect(()=>{send({action:'status'})},[])
 return <details className="panel"><summary>Участие в калибровке · {enabled===null?'…':enabled?'Включено':'Выключено'}</summary>
  <p>По желанию разрешите использовать будущие проверки продавца для сравнения скорости и температуры. Учитываем характеристики, версию тестера, ошибки и код экземпляра для исключения повторов. В административной сводке нет серийных номеров и имён.</p>
  <p>При отключении исключим ваши прогоны из дальнейших расчётов. Опубликованные сводные диапазоны и паспорта останутся. На класс и доступ к продаже это не влияет.</p>
  <button className="secondary" disabled={busy} onClick={()=>send(enabled===null?{action:'status'}:{action:'consent',enabled:!enabled})}>{enabled===null?'Обновить':enabled?'Отключить и исключить мои прогоны':'Разрешить использование результатов'}</button>
  {error&&<p role="alert">{error}</p>}</details>
}
