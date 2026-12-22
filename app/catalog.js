import { checkedTime, metrics } from "./passport.js";
import { isNewListing } from "./api/market.js";

export function matchesDiagnostics(p, filters) {
  const { condition, maxTemp, memory, since, passport, test } = filters;
  if (condition && condition !== (p.condition || "Б/у")) return false;
  if (isNewListing(p)) return !since&&!maxTemp&&!memory&&(!passport||passport==="none")&&(!test||test==="untested");
  const stamp = checkedTime(p);
  if (since && (!stamp || stamp < Date.parse(since + "T00:00:00+03:00"))) return false;
  if (passport && passport !== (p.report || p.hardwareCheck || p.laptopReport ? "report" : p.seller === "demo" ? "example" : "none")) return false;
  if (test && test !== (p.report?.result || (p.laptopReport?.complete&&p.laptopReport.stages.every(s=>s.severity==="ok")?"PASS":null) || ({completed:"PASS",fault:"FAIL",incomplete:"INCOMPLETE"})[p.hardwareCheck?.state] || (p.seller === "demo" ? "demo" : "untested"))) return false;
  if (maxTemp || memory) {
    const { rows } = metrics(p);
    const temp = p.cat==="laptop"?Math.max(...rows.filter(([key])=>/^Пик (CPU|GPU)$/.test(key)).map(([,value])=>parseFloat(value))):rows.find(([key]) => key.startsWith("Температура"))?.[1];
    if (maxTemp && !Number.isFinite(parseFloat(temp))) return false;
    if (maxTemp && !(parseFloat(temp) <= Number(maxTemp))) return false;
    const capacity = rows.find(([key]) => ["Видеопамять","Объём","Оперативная память"].includes(key))?.[1];
    const match = capacity?.replace(/(\d)\s+(?=\d)/g,"$1").match(/^([\d.,]+)\s*(ГБ|ГиБ|ТБ)/);
    if (memory && (!match || parseFloat(match[1].replace(",", ".")) * (match[2] === "ТБ" ? 1024 : 1) < Number(memory))) return false;
  }
  return true;
}
export function compareListings(sort, popularity = {}) {
  const score = p => metrics(p).score ?? -1;
  return (a, b) => {
    if (sort === "asc") return a.price - b.price;
    if (sort === "desc") return b.price - a.price;
    if (sort === "rating") return score(b) - score(a);
    if (sort === "popular") return (popularity[b.id] || 0) - (popularity[a.id] || 0);
    return (b.created || 0) - (a.created || 0);
  };
}
