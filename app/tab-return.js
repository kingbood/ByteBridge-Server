import {bbJobLifetime} from "./tester-profile.js";
export const resultTokenLimit=kind=>kind==="gpu"?52000:["ssd","hdd","mb"].includes(kind)?8040:1760;
// Only the initiating tab starts a receiver. Session storage survives a reload.
// Localhost receives a job-specific proof, never the AES key or listing data.
let stopReturn,connected
export function testerAnswered(id){
  return !!connected&&connected===id.replaceAll("-","")
}
export function clearAnswer(){connected=undefined}
export function receiveTesterResult(id,job,onResult){
  if(typeof window==='undefined'||window.location?.origin!=='https://kingbood.github.io'||window.top!==window)return
  const slot='bb.return.tab.v1', prefix='bytebridge.job.v1.'
  try{
    if(!id){
      if(location.hash.startsWith('#bb-result/'))return
      const route=/^#(product|orders)\/([a-f0-9-]{32,36})$/.exec(location.hash)
      const candidate=route?.[2].replaceAll('-','')
      const pending=candidate&&JSON.parse(localStorage.getItem(prefix+candidate))
      id=pending&&Boolean(pending.buyer)===(route[1]==='orders')?candidate:sessionStorage.getItem(slot)
      if(!id)return
      job=JSON.parse(localStorage.getItem(prefix+id))
    }
    if(!/^[a-f0-9]{32}$/.test(id)||!job||!/^[a-f0-9]{64}$/.test(job.key)||job.id.replaceAll('-','')!==id)return
    sessionStorage.setItem(slot,id)
  }catch{return}
  stopReturn?.()
  const port=40000+parseInt(id.slice(0,4),16)%8000
  const bytes=Uint8Array.from(job.key.match(/../g),n=>parseInt(n,16))
  const encode=text=>new TextEncoder().encode(text)
  let timer,inFlight=false,stopped=false,proof,profile
  function stop(){
    stopped=true;clearTimeout(timer)
    window.removeEventListener('focus',poll)
    document.removeEventListener('visibilitychange',wake)
  }
  function wake(){if(!document.hidden)poll()}
  function valid(){
    return !stopped && Date.now()-job.issued<bbJobLifetime(job.kind,!!job.buyer) && sessionStorage.getItem(slot)===id &&
      JSON.parse(localStorage.getItem(prefix+id))?.key===job.key
  }
  async function poll(){
    if(stopped||inFlight)return
    clearTimeout(timer);inFlight=true
    try{
      if(!valid()){stop();return}
      if(!proof){
        const k=await crypto.subtle.importKey('raw',bytes,{name:'HMAC',hash:'SHA-256'},false,['sign'])
        const mac=await crypto.subtle.sign('HMAC',k,encode('bb-tab-v1/'+id))
        const command=await crypto.subtle.sign('HMAC',k,encode('bb-profile-v1/'+id))
        profile='#bb-profile/'+Array.from(new Uint8Array(command),b=>b.toString(16).padStart(2,'0')).join('')
        proof=Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,'0')).join('')
      }
      const res=await fetch('http://127.0.0.1:'+port+'/bytebridge/result',{
        credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
        headers:{'X-ByteBridge-Job':proof},signal:AbortSignal.timeout(12000)
      })
      const start='#bb-result/'+id+'.',limit=start.length+resultTokenLimit(job.kind)
      if(res.status!==200||!(Number(res.headers.get('Content-Length'))<=limit))return
      const hash=await res.text()
      // Status hint only. The actual result must still authenticate below.
      if(hash==='#bb-updating'&&valid()){
        window.dispatchEvent(new CustomEvent('bb-updating',{detail:id}))
        return
      }
      if(hash==='#bb-connect'&&valid()){
        connected=id
        window.dispatchEvent(new Event('bb-connected'))
        return
      }
      if(hash===profile&&valid()){
        location.hash='profile'
        return
      }
      if(hash.length>limit||!hash.startsWith(start)||!/^[-_A-Za-z0-9]{40,52000}$/.test(hash.slice(start.length)))return
      // Authenticate before changing the URL. The normal return handler then
      // validates the report and re-reads the latest draft from local storage.
      const raw=Uint8Array.from(atob(hash.slice(start.length).replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
      const aes=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['decrypt'])
      await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.slice(0,12),additionalData:encode((job.buyer?'bb-order1/':'bb1/')+id+'/'+job.kind)},aes,raw.slice(12))
      if(!valid())return
      if(job.buyer&&res.headers.get("X-ByteBridge-Card")==="2"){
        try{sessionStorage.setItem("bb.card.v2",hash.slice(-24))}catch{}
      }
      // Persist a seller result in its originating tab before navigating. Long
      // reports should not depend on a second load of a large URL fragment.
      if(!job.buyer&&onResult){
        try{
          const lot=await onResult(hash)
          if(lot!==job.id)return
          stop();sessionStorage.removeItem(slot)
          history.replaceState(null,"",location.pathname+location.search+"#product/"+lot)
          try{window.focus()}catch{}
          location.reload()
          return
        }catch{ /* The callback route displays a validation or storage error. */ }
      }
      stop();sessionStorage.removeItem(slot)
      location.replace(hash)
    }catch{ /* Tester may still be running, or permission was declined. */ }
    finally{
      inFlight=false
      if(!stopped)timer=setTimeout(poll,document.hidden?8000:4000)
    }
  }
  stopReturn=stop
  window.addEventListener('focus',poll)
  document.addEventListener('visibilitychange',wake)
  timer=setTimeout(poll,1500)
}
