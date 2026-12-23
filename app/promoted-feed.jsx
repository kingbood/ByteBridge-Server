import React,{useEffect,useRef,useState} from 'react'
import {subscriptionRequest} from './subscriptions.js'
import {feedLayout} from './feed-layout.js'

const send=(batch,ticket)=>subscriptionRequest('events',{ticket,events:batch}).catch(()=>{})

// Opens from outside the feed (including direct product URLs) are views,
// not ad clicks. A feed click already counts the corresponding unique view.
export function useListingViews(pilot,viewer,screen,current){
  const clicked=useRef(null)
  const id=screen==='lot'&&current?.state==='published'&&!current.invalidSignature?current.id:null
  useEffect(()=>{
    if(!pilot||!viewer||!id||current.seller===viewer||current.seller==='demo')return
    if(clicked.current!==id)send([{lot:id,kind:'view'}])
    clicked.current=null
  },[pilot,viewer,id])
  return id=>{clicked.current=id}
}

function watchCards(root,ticket,activate){
  const pending=new Map(),seen=new Set(),visible=new Set(),batch=[]
  let flushTimer
  function flush(){
    clearTimeout(flushTimer)
    if(batch.length)send(batch.splice(0),ticket)
  }
  function queue(node,kind){
    const lot=node.dataset.feedLot
    if(kind==='impression'){
      if(seen.has(lot))return
      seen.add(lot)
    }
    batch.push({lot,kind})
    if(kind==='click'||batch.length>=32)flush()
    else if(batch.length===1)flushTimer=setTimeout(flush,250)
  }
  function visibility(node){
    clearTimeout(pending.get(node))
    pending.delete(node)
    if(!visible.has(node)||document.hidden||seen.has(node.dataset.feedLot))return
    pending.set(node,setTimeout(()=>{
      pending.delete(node)
      if(!document.hidden&&visible.has(node))queue(node,'impression')
    },1000))
  }
  const obs=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries){
      const node=entry.target
      if(entry.isIntersecting&&entry.intersectionRatio>=0.5)visible.add(node)
      else visible.delete(node)
      visibility(node)
    }
  },{threshold:[0,0.5]}):null
  for(const node of root.querySelectorAll('[data-feed-lot]'))obs?.observe(node)
  function click(e){
    const card=e.target.closest('[data-feed-lot]')
    if(!card)return
    if(e.target.closest('a.hit')){
      if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&e.button===0)activate(card.dataset.feedLot)
      queue(card,'click')
    }else if(e.target.closest('button.heart')){
      queue(card,'impression')
      flush()
    }
  }
  const visibilityChange=()=>visible.forEach(visibility)
  document.addEventListener('visibilitychange',visibilityChange)
  root.addEventListener('click',click,true)
  return ()=>{
    obs?.disconnect()
    document.removeEventListener('visibilitychange',visibilityChange)
    root.removeEventListener('click',click,true)
    pending.forEach(clearTimeout)
    flush()
  }
}

export function CatalogFeed({products,cards,viewer,sort,region,home=false,size=products.length,activate}){
  const ref=useRef(null)
  const [page,setPage]=useState(null)
  // Keep the search text, PC build and diagnostic preferences on the client.
  // Search and catalogue filters run first, then the server reserves slots.
  const ids=products.filter(p=>p.seller!=='demo').map(p=>p.id)
  const actualSize=products.slice(0,size).filter(p=>p.seller!=='demo').length
  const request=JSON.stringify({ids,sort,region:region||'',home,size:actualSize})
  const key=viewer+':'+request
  const ready=actualSize>0&&ids.length<=5000
  useEffect(()=>{
    if(!ready)return
    const controller=new AbortController()
    let timer
    async function refresh(){
      setPage(null)
      const started=Date.now()
      try{
        const reply=await subscriptionRequest('feed',JSON.parse(request),controller.signal)
        if(controller.signal.aborted)return
        const delay=reply.until-(reply.now??started)-(Date.now()-started)
        if(delay>0)setPage({key,reply})
        timer=setTimeout(refresh,delay>0?Math.min(600000,delay):1000)
      }catch{ /* Network failure leaves the original catalogue usable. */ }
    }
    timer=setTimeout(refresh,100)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[key,ready])
  const layout=feedLayout(products,size,ready&&page?.key===key?page.reply:null,sort)
  const active=useRef(activate)
  active.current=activate
  useEffect(()=>{
    if(layout.ticket&&ref.current)return watchCards(ref.current,layout.ticket,id=>active.current(id))
  },[layout.ticket])
  return <div ref={ref} className="bb-feed">
    {layout.block.length>0&&<section aria-label="Продвигаемые объявления" className="bb-feed-block">
      <h2>Продвигаемые объявления</h2>
      {cards(layout.block,false,layout.placements)}
    </section>}
    {layout.main.length>0&&cards(layout.main,false,layout.ticket?layout.placements:null)}
    {!layout.main.length&&!layout.block.length&&cards([])}
  </div>
}
