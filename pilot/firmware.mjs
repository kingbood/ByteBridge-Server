import {createHash,createPublicKey,verify} from "node:crypto";
import {readFileSync,statSync} from "node:fs";
import {join} from "node:path";
import {boardId,firmwareStatus} from "../app/firmware.js";

const sha=data=>createHash("sha256").update(data).digest("hex");
const hex=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const field=s=>typeof s==="string"&&s.trim().length>0&&s.length<=100&&!/[\x00-\x1f]/.test(s);
const noReference=()=>null;

// A separate, operator-approved catalog key. Neither a client-provided
// certificate nor the signature on the diagnostic report is an approval of
// the firmware itself. Bad or expired catalogs never produce a positive match.
export function firmwareLookup(packet,pin){
  if(!hex(pin)||!packet)return noReference;
  try{
    const key=createPublicKey({type:"spki",format:"der",key:Buffer.from(packet.publicKey,"base64")});
    const issuer=sha(key.export({type:"spki",format:"der"}));
    if(issuer!==pin||key.asymmetricKeyType!=="ec"||key.asymmetricKeyDetails?.namedCurve!=="prime256v1")return noReference;
    const bytes=Buffer.from(packet.payload,"base64");
    if(bytes.length>4194304||!verify("sha256",Buffer.concat([Buffer.from("ByteBridge/vbios/v1\0"),bytes]),
      {key,dsaEncoding:"ieee-p1363"},Buffer.from(packet.signature,"base64")))return noReference;
    const data=JSON.parse(bytes.toString("utf8"));
    if(data.schema!==1||!Number.isSafeInteger(data.issued)||!Number.isSafeInteger(data.expires)||data.expires<=data.issued||
       !Array.isArray(data.entries)||data.entries.length>20000)return noReference;
    const index=new Map(),catalog=sha(bytes);
    for(const row of data.entries){
      const id=boardId(row.pci);
      if(!id?.sub||id.full!==row.pci||!hex(row.sha256)||!Number.isSafeInteger(row.bytes)||row.bytes<512||row.bytes>4194304||
         !field(row.model)||!field(row.version)||!field(row.manufacturer)||!field(row.source)||new URL(row.source).protocol!=="https:")return noReference;
      if(!index.has(row.pci))index.set(row.pci,new Map());
      const key=row.bytes+"-"+row.sha256,board=index.get(row.pci);
      if(board.has(key))return noReference;
      board.set(key,row);
    }
    return (report,now)=>{
      if(report.kind!=="gpu"||!Number.isSafeInteger(now)||now<data.issued||now>=data.expires)return null;
      const {primary,image,usable}=firmwareStatus(report);
      if(!usable)return null;
      const board=index.get(primary.full);
      if(!board)return null;
      const match=board.get(report.values.vbiosImageBytes+"-"+image);
      return {issuer,catalog,digest:image,board:primary.full,status:match?"match":"different",
        ...(match?{manufacturer:match.manufacturer,model:match.model,version:match.version,source:match.source}:{})};
    };
  }catch{return noReference;}
}
export function localFirmwareLookup(directory){
  const pin=process.env.BB_VBIOS_SIGNER_SHA256;
  if(!hex(pin))return noReference;
  try{
    const file=join(directory,"vbios.catalog.json");
    const stat=statSync(file);
    if(!stat.isFile()||stat.size>6*1024*1024)return noReference;
    return firmwareLookup(JSON.parse(readFileSync(file,"utf8")),pin);
  }catch{return noReference;}
}
