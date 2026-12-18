import React from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import {ArrowDown,ArrowUpRight,ArrowRight,Plus,Check,Pause,Play,X,List,MousePointerClick,Star} from "lucide-react";
import Logo from "../app/logo";
import {TesterCard} from "../app/tester";
import {exampleCard} from "../app/passport-example";
import {animate} from "./animation";

const $=q=>document.querySelector(q);
const all=q=>[...document.querySelectorAll(q)];
const icons={down:ArrowDown,exit:ArrowUpRight,arrow:ArrowRight,plus:Plus,check:Check,pause:Pause,play:Play,x:X,list:List,pointer:MousePointerClick};
const grades=all(".grades button");
const example=exampleCard();
flushSync(()=>{
  createRoot($("#brandmark")).render(<Logo/>);
  createRoot($("#sample")).render(<TesterCard p={{seller:"demo",id:"gpu0",index:0,cat:"gpu"}} example={example}/>);
  for(const node of all("[data-icon]")){
    const Icon=icons[node.dataset.icon];
    createRoot(node).render(<Icon aria-hidden="true"/>);
  }
  for(const row of grades){
    const lit=Number(row.dataset.lit);
    createRoot(row.querySelector(".star-set")).render([1,2,3,4,5].map(n=><Star key={n} fill={n<=lit?"currentColor":"none"}/>));
    row.setAttribute("aria-label",row.querySelector("b").textContent+", "+lit+" из 5. "+row.lastElementChild.textContent);
  }
});
const rail=all(".rail a"),next=$(".g-next"),drawer=$("#drawer");
let current=-1;
function highlight(i){
  if(current===i)return;
  current=i;
  for(const [j,a] of rail.entries()){
    if(j===i)a.setAttribute("aria-current","step");
    else a.removeAttribute("aria-current");
  }
  const end=i===rail.length-1;
  next.href=rail[end?0:i+1].hash;
  next.classList.toggle("back",end);
  next.querySelector("span").textContent=end?"В начало":"Листайте вниз";
}
const updateStars=animate(highlight);
for(const row of grades){
  row.onclick=()=>{
    for(const btn of grades)btn.setAttribute("aria-pressed",btn===row);
    updateStars(+row.dataset.lit);
  };
}
const checks=all(".g-check input");
for(const c of checks)c.onchange=()=>{$(".g-check output").textContent=checks.filter(q=>q.checked).length+" / 3"};
function sheet(id){
  const body=document.getElementById(id);
  if(!body?.classList.contains("sheet"))return;
  drawer.replaceChildren(body.cloneNode(true));
  drawer.firstElementChild.removeAttribute("id");
  drawer.setAttribute("aria-label",body.querySelector("h2").textContent);
  if(!drawer.open)drawer.showModal();
  drawer.scrollTop=0;
  drawer.querySelector("button").focus({preventScroll:true});
}
drawer.onclick=e=>{
  if((e.target===drawer&&e.clientX<drawer.getBoundingClientRect().left)||e.target.closest("[data-close],a[href^='#']"))drawer.close();
};
document.addEventListener("click",e=>{
  const btn=e.target.closest("[data-sheet]");
  if(btn)sheet(btn.dataset.sheet);
  const link=e.target.closest("#sample a.bb-preview");
  if(link){
    e.preventDefault();
    sheet(link.closest(".pp-panel").querySelector(".pp-steps")?"formula":"score");
  }
});
$("#show-stars").onclick=e=>{
  e.preventDefault();
  const btn=$(".pp-rating-toggle");
  if(!btn.matches("[aria-expanded=true]"))btn.click();
  requestAnimationFrame(()=>btn.scrollIntoView({block:"start"}));
};
function deepLink(){
  const key=location.hash.slice(1);
  if(!key)return;
  if(key==="other")return $("#cpu").scrollIntoView();
  sheet(key);
}
addEventListener("hashchange",deepLink);
deepLink();
