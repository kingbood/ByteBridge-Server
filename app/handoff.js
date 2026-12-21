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
  let done=false,timer
  const stop=()=>{
    done=true
    clearTimeout(timer)
    window.removeEventListener('bb-updating',stop)
    window.removeEventListener('bb-connected',stop)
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
  window.addEventListener('bb-updating',stop)
  window.addEventListener('bb-connected',stop)
  timer=setTimeout(fallback,3200)
  try{
    click(uri)
  }catch{fallback()}
}
