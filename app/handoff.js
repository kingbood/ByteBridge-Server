// The browser cannot query the Windows protocol registry. Watch only the
// current user gesture, and keep a direct download available if it is blocked.
let cancelPending
export function handoff(action,uri,installer,filename,onDownload){
  cancelPending?.()
  function click(href,name){
    const link=document.createElement('a')
    link.href=href
    if(name)link.download=name
    link.rel='noreferrer'
    document.body.appendChild(link)
    try{link.click()}finally{link.remove()}
  }
  const download=()=>{click(installer,filename);onDownload?.()}
  if(action==='open')return click(uri)
  if(action!=='auto')return download()
  let done=false,timer,frame
  const stop=()=>{
    done=true
    clearTimeout(timer)
    if(frame)setTimeout(()=>frame.remove(),5000)
    window.removeEventListener('blur',stop)
    window.removeEventListener('pagehide',stop)
    window.removeEventListener('hashchange',stop)
    document.removeEventListener('visibilitychange',visibility)
    if(cancelPending===stop)cancelPending=null
  }
  function visibility(){if(document.hidden)stop()}
  function fallback(){
    if(done)return
    stop()
    if(!document.hidden)download()
  }
  cancelPending=stop
  window.addEventListener('pagehide',stop)
  window.addEventListener('hashchange',stop)
  document.addEventListener('visibilitychange',visibility)
  if(typeof navigator.msLaunchUri==='function'){
    try{navigator.msLaunchUri(uri,stop,fallback);return}catch{}
  }
  window.addEventListener('blur',stop)
  timer=setTimeout(fallback,3200)
  try{
    // Do not navigate away from the draft if no handler is registered.
    frame=document.createElement('iframe')
    frame.hidden=true
    frame.referrerPolicy='no-referrer'
    frame.src=uri
    document.body.appendChild(frame)
  }catch{fallback()}
}
