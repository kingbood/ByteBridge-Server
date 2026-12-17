import palette from "./brand-colors.json" with {type:"json"};

// Strip branding is presentation only. Keep the listed board partner in the catalog.
const normalize = value => String(value ?? "").replace(/[®™]|\((?:r|tm)\)/gi," ")
  .normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const names = new Map(Object.keys(palette).map(name=>[normalize(name),name]));
const aliases = {
  "ge force":"NVIDIA", geforce:"NVIDIA", quadro:"NVIDIA", "нвидиа":"NVIDIA",
  radeon:"AMD", ryzen:"AMD", threadripper:"AMD", epyc:"AMD", "амд":"AMD",
  xeon:"Intel", pentium:"Intel", celeron:"Intel", "интел":"Intel",
  "wd":"Western Digital","wd black":"Western Digital", "wdblack":"Western Digital",
  "barracuda":"Seagate", "ironwolf":"Seagate", "firecuda":"Seagate",
  "skhynix":"SK hynix","hynix":"SK hynix","gskill":"G.Skill","team group":"TEAMGROUP",
  "t force":"TEAMGROUP","t create":"TEAMGROUP","fury":"Kingston","vengeance":"Corsair",
  "aorus":"Gigabyte","rog":"ASUS","tuf gaming":"ASUS","coolermaster":"Cooler Master",
  "fsp":"FSP Group","creative":"Creative Labs","tplink":"TP-Link","kingston fury":"Kingston"
};
for (const [key,name] of Object.entries(aliases)) names.set(key,name);
const maxWords = Math.max(...[...names.keys()].map(k=>k.split(" ").length));
function maker(text) {
  const tokens=text.split(" ");
  for(let n=Math.min(tokens.length,maxWords);n>0;n--){
    const found=names.get(tokens.slice(0,n).join(" "));
    if(found)return found;
  }
  return "";
}

// Board makers have their own identity even if the driver reports only the GPU.
const boardNames = new Map([
  "MSI","Sapphire","Gigabyte","ASRock","ASUS","PNY","XFX","PowerColor","ZOTAC",
  "ONIX","Lenovo","EVGA","Palit","Sparkle","Gainward","Inno3D","Acer","Yeston",
  "GALAX","MAXSUN","VisionTek","HP","KFA2","Colorful","Corsair","Galaxy","Biostar",
  "Diamond","Dell","HIS","SONNET","Matrox","Club 3D","BFG","ECS","Leadtek","Zogis",
  "Jaton","OcUK"
].map(b=>[normalize(b),b]));
const boardAliases = new Map([
  ["мси","MSI"],["эм эс ай","MSI"],["палит","Palit"],
  ["сапфир","Sapphire"],["асус","ASUS"],["гигабайт","Gigabyte"],
  ["micro star international","MSI"],["micro star","MSI"],["asustek","ASUS"],
  ["inno 3d","Inno3D"],["power color","PowerColor"],["as rock","ASRock"],
  ["aorus","Gigabyte"],["rog","ASUS"],["tuf gaming","ASUS"]
]);
function boardMaker(text) {
  const tokens=text.split(" ");
  let alias="";
  for(let i=0;i<tokens.length;i++){
    for(let n=Math.min(3,tokens.length-i);n>0;n--){
      const key=tokens.slice(i,i+n).join(" ");
      if(boardNames.has(key))return boardNames.get(key);
      alias ||= boardAliases.get(key);
    }
  }
  return alias;
}
function graphics(text) {
  // A bare family name such as GeForce still needs the chip vendor.
  const family=text.match(/\b(ge\s*force|quadro|tesla|nvs|titan|t(?:400|600|1000)|(?:gtx|rtx|gts|gt|mx)(?=\s*\d{3,4}|\b)|radeon|firepro|firegl|vega|rx(?=\s*\d{3,4}|\b)|arc|iris|uhd graphics|hd graphics)(?=\b|\d|gt|rtx|rx)/);
  if(family){
    if(/^(radeon|fire|vega|rx)/.test(family[1]))return "AMD";
    if(/^(arc|iris|uhd|hd )/.test(family[1]))return "Intel";
    return "NVIDIA";
  }
  return ({nvidia:"NVIDIA",intel:"Intel",amd:"AMD",ati:"AMD"})[text.match(/\b(nvidia|amd|ati|intel)\b/)?.[1]] || "";
}
export function brandOf(name,cat,detected) {
  const text=normalize(name), measured=normalize(detected);
  if(cat==="gpu"){
    const board=boardMaker(text)||boardMaker(measured);
    // Keep the requested Radeon branding for Sapphire graphics cards only.
    if(board==="Sapphire")return "AMD";
    return board||graphics(measured)||graphics(text)||maker(text)||maker(measured);
  }
  if(cat==="cpu"){
    for(const s of [measured,text]){
      if(/\b(?:ryzen|epyc|threadripper|athlon|phenom|fx \d|amd)\b/.test(s))return "AMD";
      if(/\b(?:intel|pentium|xeon|celeron|core (?:ultra|i[3579]|2)|i[3579] \d{3,5}[a-z]*)\b/.test(s))return "Intel";
    }
  }
  return maker(text)||maker(measured)||(!cat?graphics(text):"");
}
export function stripBrand({screen,current,draft,brands,models,results,cat,modal,pick,inventory,build}){
  if(screen==="lot")return brandOf(current?.name,current?.cat,current?.invalidSignature?null:current?.hardwareCheck?.model);
  if(screen==="sell")return brandOf(draft.name,draft.cat);
  if(screen==="catalog"){
    const selected=brands.at(-1);
    const model=models.filter(m=>!selected||m.startsWith(selected+" ")).at(-1);
    if(model)return brandOf(model,cat);
    if(selected)return brandOf(selected,cat);
    if(results.length===1)return brandOf(results[0].name,results[0].cat);
  }
  if(modal==="choose")return brandOf(inventory[pick][build[pick]]?.[0],pick);
  return "";
}
export function colorFor(brand){
  return Object.hasOwn(palette,brand)?palette[brand]:"#1f73c2";
}
