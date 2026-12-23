// Keep the legacy single JPEG representation. Only multi-photo rows need an array.
export function unpackPhotos(value){
  return !value?[]:value.startsWith('[')?JSON.parse(value):[value]
}
export function packPhotos(list){
  return list.length>1?JSON.stringify(list):list[0]||null
}
export function exposePhotos(row){
  if(row.photo?.startsWith('[')){
    row.photos=unpackPhotos(row.photo)
    row.photo=row.photos[0]
  }
}
export function savePhotos(input,validate,previous,photoUrl,limit=10){
  if(input.photos===undefined)return true
  if(!Array.isArray(input.photos)||input.photos.length>limit)return false
  const allowed=new Map()
  if(photoUrl)for(const data of unpackPhotos(previous))allowed.set(photoUrl(data),data)
  const items=input.photos.map(src=>allowed.get(src)||validate(src))
  if(items.some(src=>!src))return false
  input.photo=packPhotos(items)
  return true
}
