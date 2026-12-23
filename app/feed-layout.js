// Only a permutation of the exact products admitted by the current filters
// can reach the renderer. The server response never supplies product data.
export function feedLayout(products,size,reply,sort){
  const limit=Math.min(size,products.length)
  const plain={main:products.slice(0,limit),block:[],placements:new Set(),ticket:null}
  // A pilot may explicitly opt into sample listings. They never reserve
  // advertising inventory, receive event tickets or enter the counters.
  if(products.some(p=>p.seller==='demo')){
    const real=products.filter(p=>p.seller!=='demo')
    const demo=new Set(plain.main.filter(p=>p.seller==='demo'))
    const out=feedLayout(real,limit-demo.size,reply,sort)
    if(!out.ticket)return plain
    const showing=new Set(out.main)
    let next=0
    out.main=sort==='relevant'?plain.main.map(p=>demo.has(p)?p:out.main[next++]).filter(Boolean):
      products.filter(p=>demo.has(p)||showing.has(p))
    return out
  }
  const {items,placements,separate,ticket}=reply||{}
  if(typeof ticket!=='string'||!ticket||!Array.isArray(items)||!Array.isArray(placements)||
     separate!==(sort!=='relevant')||items.length>limit||placements.length>Math.floor(items.length/5))return plain
  const allowed=new Map(products.map(p=>[p.id,p])),selected=new Set(placements),seen=new Set(items)
  if(selected.size!==placements.length||seen.size!==items.length||
     items.some(id=>!allowed.has(id))||placements.some(id=>!seen.has(id)))return plain
  const main=[],block=[]
  // Enforce the user's explicit comparator even if a stale server response
  // has positions for the same identifiers in a different sort order.
  for(const p of separate?products.filter(p=>seen.has(p.id)):items.map(id=>allowed.get(id))){
    if(separate&&selected.has(p.id))block.push(p)
    else main.push(p)
  }
  return {main,block,placements:selected,ticket}
}
