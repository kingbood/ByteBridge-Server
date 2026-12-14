import {createPublicKey,createHash,verify} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'

export const fingerprint=key=>createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex')
export function verifyPassport(packet,expected,id){
  const key=createPublicKey({key:Buffer.from(packet.publicKey,'base64'),type:'spki',format:'der'})
  if(fingerprint(key)!==expected||key.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('Другой ключ издателя')
  if(!verify('sha256',Buffer.from(packet.payload),{key,dsaEncoding:'ieee-p1363'},Buffer.from(packet.signature,'base64')))
    throw Error('Подпись не подтверждена')
  const passport=JSON.parse(packet.payload)
  if(passport.schema!==1||passport.order!==null||passport.id!==id||passport.summary.id!==id||passport.summary.state!=='completed')
    throw Error('Неверный номер или статус паспорта')
  return passport
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const [, ,file,expected,id]=process.argv
    if(!file||!expected||!id)throw Error('node pilot/verify.mjs passport.json ISSUER_SHA256 PASSPORT_ID')
    const p=verifyPassport(JSON.parse(readFileSync(file,'utf8')),expected,id)
    console.log('Подпись подтверждена',p.id,p.summary.model,new Date(p.stamp).toISOString())
    console.log('Отпечаток экземпляра в объявлении',p.device||'недоступен')
    console.log('Сверьте актуальный статус на сайте. Подлинность физических показаний не установлена.')
  }catch(e){console.error('Проверка не пройдена.',e.message);process.exitCode=1}
}
