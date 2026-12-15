import {build} from 'esbuild'
import {execFileSync} from 'node:child_process'
import {mkdirSync,cpSync,readdirSync,mkdtempSync,writeFileSync,copyFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const tmp=mkdtempSync(join(tmpdir(),'bytebridge-release-'))
const name='ByteBridge-Pilot',out=join(tmp,name)
execFileSync(process.execPath,['tools/build-pages.mjs','--pilot'],{cwd:root,stdio:'inherit'})
const include=(file,target=file)=>{
  const path=join(out,target)
  mkdirSync(dirname(path),{recursive:true})
  cpSync(join(root,file),path,{recursive:true,filter:f=>f!==join(root,'public','intro.mp4')})
}
for(const f of ['deploy.sh','restore.sh','load.mjs','operations.mjs','calibration.mjs','server.mjs','store.mjs','verify.mjs','ledger.mjs','check.mjs','README.md','bytebridge.service','Caddyfile.example','backup.sh','bytebridge-backup.service','bytebridge-backup.timer','dist/index.html','dist/client.css','dist/client.js'])include('pilot/'+f)
for(const f of readdirSync(join(root,'drizzle')))if(/^\d+_.*\.sql$/.test(f))include('drizzle/'+f)
for(const f of ['app/calibration/stats.js','app/photos.js','app/identity.js','app/order-profile.js','app/model-review.js','app/tester-metrics.js','app/tester-profile.js','app/condition.js','method.html','ByteBridge-3D.html','public'])include(f)
for(const n of ['zod','react','react-dom','scheduler','lucide-react','qrcode.react'])include('node_modules/'+n+'/LICENSE','licenses/'+n+'.txt')
writeFileSync(join(out,'package.json'),JSON.stringify({name:'bytebridge-pilot',private:true,type:'module',version:'1.0.0',engines:{node:'>=24'}},null,2))
await build({entryPoints:[join(root,'app/api/service.js')],platform:'node',target:'node24',format:'esm',bundle:true,outfile:join(out,'app/api/service.js')})
execFileSync(process.execPath,['--test','pilot/check.mjs'],{cwd:out,stdio:'inherit'})
execFileSync('zip',['-qr',name+'.zip',name],{cwd:tmp})
copyFileSync(join(tmp,name+'.zip'),join(root,name+'.zip'))
console.log('Packaged',name+'.zip')
