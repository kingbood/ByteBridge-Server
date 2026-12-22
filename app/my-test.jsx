import React from "react";
import {Download} from "lucide-react";
import {TesterCard} from "./tester";
import {PassportFace} from "./passport-face";
import {OrderSeller} from "./details";
import {TestModel} from "./test-model";
import {validCycle} from "./tester-profile.js";

// Resolve only among the signed-in user's archive, listings and purchases.
// The route contains a reference, never a copy of the passport or its job key.
export function myTests(db,products){
  const archive=globalThis.bbPages?.archive;
  const entries=(archive?.list()||[]).map(report=>({key:"saved-"+report.historyId,report,standalone:!report.detached,detached:report.detached}));
  for(const {id,report} of db.detachedChecks||[])entries.push({key:"archived-"+id,report,detached:true});
  const linked=new Set();
  for(const p of db.lots){
    if(p.seller!==db.me.id||p.invalidSignature)continue;
    const report=p.hardwareCheck||p.laptopReport;
    if(p.laptopReport)linked.add(p.id.replaceAll("-",""));
    if(report)entries.push({key:"lot-"+p.id,report,p});
  }
  for(const o of db.orders){
    if(o.buyer!==db.me.id||o.invalidSignature)continue;
    const report=o.buyerReport?.summary||o.notebookCheck;
    const p=products.find(item=>item.id===o.lot);
    if(report)entries.push({key:"order-"+o.id,report,p,order:o.id,comparison:o.buyerReport?.comparison||o.notebookCheck?.comparison});
  }
  return entries.filter(e=>!e.standalone||!linked.has(e.report.notebook?.ticket)).sort((a,b)=>b.report.finished-a.report.finished);
}

const date=t=>new Date(t).toLocaleString("ru-RU",{dateStyle:"medium",timeStyle:"short"});
export function testInfo({report:r,p,order,comparison,standalone,detached}){
  const book=r.notebook||(r.schema==="bb-laptop-1"||r.schema==="bb-laptop-basic-1"?r:null);
  const kind=book?"laptop":r.kind||p?.cat;
  const model=r.model||[book?.info?.maker,book?.info?.family||book?.info?.model].filter(Boolean).join(" ")||p?.name||"Проверка";
  const basic=book?.schema==="bb-laptop-basic-1";
  const matchOnly=!!order&&!book&&!r.state;
  const failed=!book&&!matchOnly&&(r.state!=="completed"||r.errors>0||r.severity==="critical"||!validCycle(r));
  const expired=standalone&&!globalThis.bbPages.archive.fresh(r);
  const status=failed?"Не пройдена":basic?"Базовый паспорт · без оценки":order?
    (comparison==="MATCH"?"Экземпляр совпадает":comparison==="MISMATCH"?"Есть расхождения":"Совпадение не подтверждено"):
    expired?"Срок истёк":book?"Паспорт ноутбука":standalone?"Проверка пройдена":r.imported?"JSON без подтверждения":r.signed?"Подписанный отчёт":"Локальный отчёт";
  const seconds=r.elapsed??(book?(book.finished-book.started)/1000:0);
  const meta=[order?"Заказ":p?"Объявление":"",["","Basic","Standard","Pro"][r.level||book?.stages?.[0]?.level],
    seconds>0?(seconds<60?Math.ceil(seconds)+" с":Math.round(seconds/60)+" мин"):""].filter(Boolean).join(" · ");
  const info=detached?"Архив проверки. Отчёт отвязан от объявления.":!standalone?"":failed?"Публикация недоступна.":expired?"Для публикации нужен новый тест.":"Для публикации до "+date(r.finished+604800000);
  return {book,model,kind,failed,matchOnly,meta,status,info,when:r.finished?date(r.finished):"",
    usable:standalone&&!failed&&globalThis.bbPages.archive.usable(r),warn:failed||expired||order&&comparison!=="MATCH"};
}

function download(report,kind){
  const file=new Blob([JSON.stringify(report,null,2)],{type:"application/json;charset=utf-8"});
  const link=document.createElement("a");
  link.href=URL.createObjectURL(file);
  link.download="ByteBridge-"+kind+"-"+(report.finished||"report")+".json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

export function MyTest({db,products,route,go,open,dark,create,toast}){
  if(!db.me.id)return <p role="status">Откройте «Мои тесты» в своём профиле.</p>;
  const entry=myTests(db,products).find(e=>e.key===route);
  if(!entry)return <p>Проверка не найдена в этом профиле. Откройте её в браузере, в котором сохранили результат.</p>;
  const {p,report:r,order}=entry;
  const {book,kind,model,failed,matchOnly,meta,status,when,info,usable,warn}=testInfo(entry);
  const seller=p||{seller:db.me.id,profile:db.me.profile,badge:"Профиль продавца"};
  const item={id:order||p?.id||book?.ticket||String(r.finished).slice(-12),cat:kind,name:model,seller:seller.seller==="demo"?db.me.id:seller.seller,...(book?{laptopReport:book,notebookBound:!!p?.notebookBound}:{hardwareCheck:r})};
  return <>
    <div className="row flex itemhead"><h1>{model}</h1></div>
    <div className="detail product-detail my-test">
      <div className="leftcol">
        <div className="bb-media">
          <TestModel report={{...r,model,kind,notebook:book}} dark={dark}/>
          <small className="test-hint">Вращайте модель мышью или пальцем</small>
        </div>
        <section className="buybox">
          <div className="seller-card-status" data-state={warn?"warn":"passed"}>{status}</div>
          <div className="test-meta">{meta}{meta&&when?" · ":""}{when}</div>
          <OrderSeller p={seller} me={db.me} go={go}/>
          <button className="secondary" onClick={()=>download(book||r,kind)}><Download size={18}/>Скачать JSON</button>
          <small>В файле будут все данные этой проверки, сохранённые на сайте. Подробный журнал остаётся в тестере.</small>
          {info&&<small>{info}</small>}
          {usable&&<button className="primary" onClick={()=>create(r)}>Создать объявление</button>}
          {order?<button className="link" onClick={()=>go("orders/"+order)}>Открыть заказ</button>:
            p&&<button className="link" onClick={()=>open("lot",p.id)}>Открыть объявление</button>}
        </section>
      </div>
      <div className="bb-pass-column"><div className="rightcol" tabIndex={-1}>
        {book?<PassportFace p={item} toast={toast}/>:matchOnly?<section className="passport passport-gloss">
          <b>Сверка ноутбука</b><h2>{status}</h2><p>В заказе сохранён результат сверки экземпляра. Новую проверку под нагрузкой при сверке не проводили.</p>
        </section>:<TesterCard p={item} toast={toast} failure={failed?(r.reason?.trim()||(r.errors?"Ошибок в отчёте — "+r.errors:"Точная причина не сохранилась. Откройте подробный отчёт в тестере.")):""}/>}
      </div></div>
    </div>
  </>;
}
