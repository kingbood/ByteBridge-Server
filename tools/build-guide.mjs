import {build} from "esbuild";
import {gradeBands} from "../app/condition.js";
import {join} from "node:path";
import {readFile, writeFile} from "node:fs/promises";

// One offline document. The demo mounts the actual passport component without
// loading marketplace data, touching a draft or contacting the tester.
export async function buildGuide(root,css,embedded){
  const read=name=>readFile(join(root,"guide",name),"utf8");
  const js=await build({entryPoints:[join(root,"guide/main.jsx")],bundle:true,write:false,
    minify:true,target:"es2020",define:{"process.env.NODE_ENV":'"production"'}});
  for(const name of Object.keys(embedded).filter(k=>k.startsWith("/fonts/")&&k.endsWith(".ttf")))
    css=css.replaceAll(name,embedded[name]);
  const script=js.outputFiles[0].text.replace(/<\/script/gi,"<\\/script");
  const styles=css+"\n"+await read("style.css");
  const html=(await read("story.html")).replace("<!--STYLE--><!--GUIDE-->",()=>'<style>'+styles+'</style>');
  for(const [i,[low,grade,stars]] of gradeBands.entries()){
    const top=i?gradeBands[i-1][0]-1:100;
    const row=html.split('data-lit="'+stars+'"')[1]?.split('</button>')[0];
    if(!row?.includes('<b>'+grade+'</b>')||!row.includes('<strong>'+low+'–'+top+'</strong>'))
      throw Error("Guide grade does not match BB-1: "+grade);
  }
  await writeFile(join(root,"method.html"),html.replace("<!--APP-->",()=>'<script>'+script+'</script>'));
}
