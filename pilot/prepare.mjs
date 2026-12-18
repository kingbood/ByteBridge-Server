// Run from a trusted checkout. Nothing is installed or uploaded to the VPS.
import {execFileSync} from 'node:child_process'
import {readFileSync,existsSync,mkdtempSync,copyFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
const root=fileURLToPath(new URL('../',import.meta.url))
const [domain,existing]=process.argv.slice(2)
assert(domain?.length<=253&&/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain),'Укажите только домен беты в нижнем регистре')
const repo='kingbood/ByteBridge-Tester'
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8'}).trim()
const api=path=>JSON.parse(gh('api','repos/'+repo+'/'+path))
const {version}=JSON.parse(readFileSync(join(root,'pilot/version.json')))
const out=join(root,'ByteBridge-'+domain+'-'+version+'.zip')
assert(!existsSync(out),'Архив уже существует. Сохраните его отдельно.')
const ref=api('commits/main').sha
assert.equal(api('releases/tags/v'+version).target_commitish,ref,'Нужна соответствующая опубликованная версия тестера на main')
const temp=mkdtempSync(join(tmpdir(),'bb-deploy-'))
execFileSync(process.execPath,['pilot/package.mjs'],{cwd:root,stdio:'inherit'})
execFileSync('unzip',['-q',join(root,'ByteBridge-Pilot.zip'),'-d',temp])
const cwd=join(temp,'ByteBridge-Pilot')
const runs=()=>api('actions/workflows/release.yml/runs?branch=main&event=workflow_dispatch&per_page=20').workflow_runs
let id=existing
if(!id){
  const before=new Set(runs().map(r=>r.id))
  gh('workflow','run','release.yml','-R',repo,'--ref','main','-f','pilot_domain='+domain)
  for(let n=0;n<30&&!id;n++){
    await wait(4000)
    const created=runs().filter(r=>r.head_sha===ref&&!before.has(r.id))
    assert(created.length<=1,'Несколько одновременных сборок. Укажите номер запуска вторым аргументом.')
    id=created[0]?.id
  }
}
assert(/^\d+$/.test(String(id)),'Запуск не найден. Повторите команду с номером запуска GitHub Actions.')
const run=api('actions/runs/'+id)
assert(run.head_sha===ref&&run.event==='workflow_dispatch'&&run.path==='.github/workflows/release.yml'&&run.head_branch==='main')
console.log(run.html_url)
execFileSync('gh',['run','watch',String(id),'-R',repo,'--exit-status','-i','15'],{stdio:'inherit'})
execFileSync('gh',['run','download',String(id),'-R',repo,'-n','ByteBridge-Pilot-Windows','-D',cwd],{stdio:'inherit'})
execFileSync('bash',['pilot/deploy.sh',domain,'check'],{cwd,stdio:'inherit'})
execFileSync('zip',['-qr','bundle.zip','ByteBridge-Pilot'],{cwd:temp})
copyFileSync(join(temp,'bundle.zip'),out,1)
console.log(out)
