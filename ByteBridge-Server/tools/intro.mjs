import sharp from "sharp"
import {spawn} from "node:child_process"
import {once} from "node:events"
const encode=spawn("ffmpeg",["-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s","1080x720","-r","30","-i","-","-c:v","libx264","-crf","17","-pix_fmt","yuv420p","-movflags","+faststart","public/intro.mp4"],{stdio:['pipe','inherit','inherit']})
const bg=await sharp('public/hero.webp').resize(1080,720).png().toBuffer()
const ease=t=>1-(1-Math.max(0,Math.min(t,1)))**3
for(let i=0;i<174;i++){
 const t=i/30,k=ease((t-1.6)*2.1),v=ease((t-3.55)*2.1),x=115+850*t/1.6
 const label=t<1.65?"Диагностика видеокарты":t<3.6?"Цифровой паспорт":"Проверка при получении"
 const svg='<svg width="1080" height="720" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="l"><stop stop-color="#00ffcb" stop-opacity="0"/><stop offset="1" stop-color="#00ffcb" stop-opacity=".5"/></linearGradient></defs><g font-family="DejaVu Sans" font-weight="bold" fill="#003f49">'+
 '<g opacity="'+(1-k)+'"><rect x="'+(x-165)+'" width="165" height="720" fill="url(#l)"/><rect x="'+x+'" width="5" height="720" fill="#70ffef"/></g>'+
 '<rect width="1080" height="720" fill="#012e37" opacity="'+k*.52+'"/><g transform="translate(0 '+(100-100*k)+')" opacity="'+k+'"><rect x="236" y="106" width="608" height="425" rx="38" fill="white"/><text x="288" y="190" font-size="35">ByteBridge</text><text x="288" y="253" font-size="30">GeForce RTX 4070</text><text x="288" y="300" font-size="22" fill="#537078">BB-4070 • Демо</text><rect x="286" y="346" width="506" height="3" fill="#cfe4e4"/><text x="288" y="416" font-size="26">'+(v?'Паспорт совпадает':'Ошибок не найдено')+'</text><text x="288" y="468" font-size="23" fill="#008878">'+(v?'Покупатель подтвердил':'Пример проверки')+'</text><circle cx="731" cy="228" r="52" fill="#c5f6e8"/><text x="707" y="249" font-size="58" fill="#008878">A</text><g opacity="'+v+'"><circle cx="734" cy="436" r="'+(v*52)+'" fill="#009982"/><path d="M709 435l18 18 32-37" fill="none" stroke="white" stroke-width="9" stroke-linecap="round"/></g></g>'+
 '<rect x="216" y="585" width="648" height="90" rx="45" fill="#003f49"/><text text-anchor="middle" x="540" y="641" font-size="32" fill="#fff">'+label+'</text></g></svg>'
 const frame=await sharp(bg).composite([{input:Buffer.from(svg)}]).removeAlpha().raw().toBuffer()
 if(!encode.stdin.write(frame))await once(encode.stdin,'drain')
}
encode.stdin.end()