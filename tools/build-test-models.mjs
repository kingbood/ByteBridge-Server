// Run with the path to the matching Tester checkout. Uses its pinned Three.js.
import {readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {build} from "esbuild";
const dir=resolve(process.argv[2],"Scenes");
const source=await readFile(resolve(dir,"scene.js"),"utf8");
// A single paused renderer copies frames to the visible cards on demand.
const input="import './laptops.js';\n"+source.replace("window.bbModels={models,resolve}","")
 .replace("window.createHardwareScene=create","window.createTestPreview=create")
 .replace("return {select,reset,view,setTheme,",`let body,notebook
  const studio=new T.Scene(),lens=new T.PerspectiveCamera(36,1,1,3000)
  const light=new T.DirectionalLight(0xfffaff,2.35),rim=new T.DirectionalLight(0xcde3ff,2)
  light.position.set(-2,4,3);rim.position.set(1,1,-1)
  studio.add(light,rim,new T.HemisphereLight(0xffffff,0x96a6cf,2))
  return {paint(target,report,dark,x,y){
    if(report.notebook){
      const choice=window.Laptop3D.identify({...report.notebook.info,gpu:report.notebook.stages.at(-1).model})
      if(!renderer||!choice)throw Error('3D unavailable')
      if(choice!==body){
        notebook?.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()})
        if(notebook)studio.remove(notebook)
        const model=window.Laptop3D.build(choice)
        model.position.copy(new T.Box3().setFromObject(model,true).getCenter(new T.Vector3())).negate()
        notebook=new T.Group();notebook.add(model);studio.add(notebook);body=choice
      }
      paused=true;fit();suspend()
      lens.aspect=camera.aspect;lens.position.z=Math.max(780,960/lens.aspect);lens.updateProjectionMatrix()
      notebook.rotation.set(.38+y,-.48+x,0,'XYZ')
      renderer.render(studio,lens)
      canvas.dataset.profile=choice.name
    }else{
    const item=resolve(report.kind,report).item
    select(report.kind,item)
    paused=true;setTheme(dark);suspend()
    turn=x;tilt=y;draw(0)
    }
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
