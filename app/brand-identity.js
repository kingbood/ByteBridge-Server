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

const partners = new Map([
  ...["Sapphire","PowerColor","XFX","HIS","VisionTek","ATI"].map(b=>[b,"AMD"]),
  ...["ZOTAC","EVGA","Palit","Gainward","Inno3D","GALAX","KFA2","PNY","Galaxy","BFG","Zogis"].map(b=>[b,"NVIDIA"]),
  ["ONIX","Intel"]
]);
function graphics(text) {
  // Prefer the actual family over the board partner (e.g. older XFX GeForce).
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
    const chip=graphics(measured)||graphics(text);
    if(chip)return chip;
    const vendor=maker(text)||maker(measured);
    return partners.get(vendor)||vendor;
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
