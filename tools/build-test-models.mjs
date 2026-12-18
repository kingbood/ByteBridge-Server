// Run with the path to the matching Tester checkout. Uses its pinned Three.js.
import {readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {build} from "esbuild";
const dir=resolve(process.argv[2],"Scenes");
const source=await readFile(resolve(dir,"scene.js"),"utf8");
// A single paused renderer copies frames to the visible cards on demand.
const input=source.replace("window.bbModels={models,resolve}","")
 .replace("window.createHardwareScene=create","window.createTestPreview=create")
 .replace("return {select,reset,view,setTheme,",`return {paint(target,report,dark,x,y){
    const item=resolve(report.kind,report).item
    select(report.kind,item)
    paused=true;setTheme(dark);suspend()
    turn=x;tilt=y;draw(0)
    if(target.width!==canvas.width||target.height!==canvas.height){
      target.width=canvas.width;target.height=canvas.height
    }
    const ctx=target.getContext('2d')
    ctx.clearRect(0,0,target.width,target.height);ctx.drawImage(canvas,0,0)
    target.dataset.profile=canvas.dataset.profile
  },select,reset,view,setTheme,`)
if(!input.includes("paint(target")||!input.includes("window.createTestPreview"))throw Error("Check scene.js API")
await build({stdin:{contents:input,resolveDir:dir},bundle:true,minify:true,loader:{".svg":"text"},format:"iife",banner:{js:"/*! Three.js "+(await readFile(resolve(dir,"node_modules/three/LICENSE"),"utf8")).trim()+" */"},legalComments:"inline",outfile:"public/about/test-models.js"})
const output="public/about/test-models.js";
await writeFile(output,(await readFile(output,"utf8")).replace(/[ \t]+$/gm,""));
