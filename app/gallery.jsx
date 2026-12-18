import React from "react"
function images(p){return p.photos || (p.photo?[p.photo]:[])}
export function Gallery({p,Photo}){
  const [at,select]=React.useState(null),touch=React.useRef(null)
  const list=images(p),count=list.length||1,i=Math.min(at,count-1)
  const step=d=>select(Math.min(count-1,Math.max(0,i+d)))
  return <div className="bb-gallery">
    {p.cat==="laptop"&&p.seller!=="demo"&&!list.length&&!p.photo?
      <div className="productphoto" style={{cursor:"default"}}><Photo p={p}/></div>:
    <button className="productphoto" aria-label="Увеличить фото" onClick={()=>select(0)}><Photo p={p}/></button>}
    {count>1&&<div className="bb-thumbs">{list.slice(1,4).map((src,n)=>
      <button key={n} onClick={()=>select(n+1)} aria-label={'Фото '+(n+2)+' из '+count}>
        <img src={src} alt=""/>{n===2&&count>4&&<span>+{count-4}</span>}
      </button>)}</div>}
    {at!==null&&<dialog className="bb-lightbox" aria-label={p.name} ref={el=>{if(el&&!el.open)el.showModal()}}
      onClose={()=>select(null)} onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}
      onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}}}>
      <div className="bb-stage" onTouchStart={e=>{touch.current=e.touches.length===1?e.touches[0]:null}}
        onTouchEnd={e=>{const a=touch.current,b=e.changedTouches[0];touch.current=null
          if(a&&Math.abs(a.clientX-b.clientX)>Math.max(40,Math.abs(a.clientY-b.clientY)))step(a.clientX>b.clientX?1:-1)}}>
        <Photo p={{...p,photo:list[i]}}/>
      </div>
      <button className="bb-close" aria-label="Закрыть" onClick={e=>e.currentTarget.closest('dialog').close()}>×</button>
      {count>1&&<div className="bb-nav"><button aria-label="Предыдущее фото" disabled={!i} onClick={()=>step(-1)}>‹</button>
        <span aria-live="polite">{i+1} / {count}</span>
        <button aria-label="Следующее фото" disabled={i===count-1} onClick={()=>step(1)}>›</button></div>}
    </dialog>}
  </div>
}
async function encode(file){
  const bitmap=await createImageBitmap(file)
  try{
    const c=document.createElement('canvas')
    for(const max of [1440,1120,900,720,540]){
      const scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height))
      c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale))
      c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height)
      const data=c.toDataURL('image/jpeg',.81)
      if(data.length<300000&&data.startsWith('data:image/jpeg;'))return data
    }
    throw Error()
  }finally{bitmap.close()}
}
export function PhotoEditor({draft,change,toast}){
  const list=images(draft),[busy,set]=React.useState(false)
  const save=photos=>change(old=>({...old,photos,photo:photos[0]||null}))
  async function add(e){
    const files=Array.from(e.target.files)
    e.target.value=''
    if(list.length+files.length>10)return toast('Можно добавить до 10 фотографий')
    set(true)
    try{
      const next=[...list]
      for(const file of files)next.push(await encode(file))
      save(next)
    }catch{toast('Не удалось прочитать фото. Выберите другое изображение.')}
    finally{set(false)}
  }
  return <div className="bb-editphotos" aria-busy={busy}>
    <label>Фотографии · {list.length} / 10
      <input type="file" accept="image/*" multiple disabled={busy||list.length>=10} onChange={add}/>
    </label>
    <small>{busy?'Обрабатываем фотографии…':'Первое фото — обложка. Нажмите на снимок, чтобы сделать его главным.'}</small>
    <div>{list.map((src,i)=><div key={i}>
      <button type="button" disabled={busy} aria-label={'Сделать главным фото '+(i+1)} onClick={()=>save([src,...list.filter((_,n)=>n!==i)])}><img src={src} alt=""/></button>
      <button type="button" disabled={busy} aria-label={'Удалить фото '+(i+1)} onClick={()=>save(list.filter((_,n)=>n!==i))}>×</button>
    </div>)}</div>
  </div>
}
