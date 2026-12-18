// Названия и регионы по данным Википедии, сгруппированы для поиска.
// https://github.com/pensnarik/russian-cities/tree/e4ba0919bcdfb00debe96798a0810d9091a7bfc2 · https://creativecommons.org/licenses/by-sa/4.0/
import places from "./cities.json" with {type:"json"};
export const cityKey = (s="") => s.trim().toLowerCase().replaceAll("ё","е").replace(/[\s,‐‑–-]+/g," ");
const aliases={"Донецкая область":"ДНР Донецкая Народная Республика","Луганская область":"ЛНР Луганская Народная Республика","Крым":"Республика Крым","Ханты-Мансийский АО":"ХМАО Югра","Ямало-Ненецкий АО":"ЯНАО","Кемеровская область":"Кузбасс"};
const names={"Артёмовск, Донецкая область":"Бахмут","Красноармейск, Донецкая область":"Покровск","Димитров, Донецкая область":"Мирноград","Стаханов, Луганская область":"Кадиевка","Краснодон, Луганская область":"Сорокино","Торез, Донецкая область":"Чистяково"};
const counts = new Map();
for(const [city] of places) counts.set(cityKey(city), (counts.get(cityKey(city))||0)+1);
export const cities = places.map(([city,region]) => ({
  city,region,name:cityKey(city),area:cityKey(region+" "+(aliases[region]||"")+" "+(names[city+", "+region]||"")),
  value:counts.get(cityKey(city))>1 ? city+", "+region : city
}));

export function searchCities(input){
 const query=cityKey(input);
 if(!query)return cities;
 const groups=[[],[],[],[]];
 for(const c of cities){
  const rank=c.name===query||cityKey(c.value)===query?0:c.name.startsWith(query)?1:c.name.includes(query)?2:
    c.area.includes(query)||cityKey(c.value).includes(query)?3:-1;
  if(rank>=0)groups[rank].push(c);
 }
 return groups.flat();
}
