import fs from 'node:fs'
import {resolve} from 'node:path'
import {buildSync} from 'esbuild'
const dir=resolve(process.argv[2]||'../testpc/Scenes'),thumbs=resolve(process.argv[3]||'tools/notebook-thumbs')
const read=file=>fs.readFileSync(file,'utf8')
const source=read(dir+'/laptops.js')
const js=buildSync({stdin:{contents:source,resolveDir:dir},bundle:true,minify:true,legalComments:'inline',write:false}).outputFiles[0].text
const images=JSON.parse(read(dir+'/laptops.json')).map((p,i)=>'data:image/webp;base64,'+fs.readFileSync(thumbs+'/nb'+(i+1)+'.webp').toString('base64'))
fs.writeFileSync('laptops.html',read('tools/notebooks.html').replace('FONTDATA',fs.readFileSync('public/manrope.ttf').toString('base64')).replace('THUMBDATA',JSON.stringify(images)).replace('RENDERER',()=>js.replace(/<\/script/gi,'<\\/script')))
