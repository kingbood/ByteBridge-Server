import {build} from 'esbuild';
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {resolve} from 'node:path';
const css=['globals','marketplace','account','dark-theme','passport-type','tester','admin'].map(file=>read('app/'+file+'.css','utf8')).join('\n')
.replace(/url\(["']?\/(manrope|fonts\/[\w-]+)\.ttf["']?\)/g,(_,name)=>'url("data:font/ttf;base64,'+read('public/'+name+'.ttf').toString('base64')+'")');
const result=await build({stdin:{resolveDir:resolve('.'),loader:'jsx',contents:`
import React from "react"
import {createRoot} from "react-dom/client"
import {TesterGuide} from "./app/tester-guide"
import {Journal} from "./app/journal"
import {WhyGuide} from "./app/why-guide"
import {NotebookGuide} from "./app/notebook-guide"
const root=createRoot(document.querySelector("main"))
const views={"tester-guide":TesterGuide,hub:Journal,"why-bytebridge":WhyGuide,"notebook-guide":NotebookGuide}
function go(name){if(Object.hasOwn(views,name))location.hash=name;else location.href="https://kingbood.github.io/ByteBridge/#"+name}
function show(){const id=location.hash.slice(1);const Page=Object.hasOwn(views,id)?views[id]:TesterGuide;root.render(<Page go={go}/>);window.scrollTo(0,0)}
window.onhashchange=show;show()
document.querySelector("#theme").onclick=()=>document.documentElement.classList.toggle("dark")
`},write:false,bundle:true,minify:true,define:{'process.env.NODE_ENV':'"production"'}});
const js=result.outputFiles[0].text.replaceAll('</script','<\\/script').replaceAll('./method.html?v=guide14','https://kingbood.github.io/ByteBridge/method.html?v=guide14');
write('ByteBridge-Journal.html',`<!doctype html><html lang="ru" class="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ByteBridge · Как проверить свой ПК</title><style>${css}
body{margin:0}main,.bbbrand{width:min(92%,1330px);margin:auto}.bbbrand{display:flex;align-items:center;justify-content:space-between;font:800 21px Manrope;padding:20px 0;border-bottom:1px solid #8797a342}.bbbrand button{font:700 14px Manrope;color:inherit;background:transparent;padding:8px}.bbbrand span{color:#519ce5}
</style><body><div class="bbbrand"><a href="#tester-guide">ByteBridge <span>Tester</span></a><button type="button" id="theme">Сменить тему</button></div><main></main><script>${js}</script></body></html>`);
