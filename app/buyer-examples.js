// Fictional listings only. No fake signed report, serial number or test pass.
export const bbExamples = {
  "demo-vram":["gpu1","Ошибки видеопамяти",{"Ошибки памяти":"12"},{vramErrors:12}],
  "demo-heat":["cpu1","Падение скорости",{"Температура":"96 °C","Троттлинг":"Выявлен","Изменение скорости":"−23 %"}, {rateChangePct:-23,thermalFlags:1}],
  "demo-ram":["ram1","Сбои оперативной памяти",{"Ошибки памяти":"3"},{ramErrors:3}],
  "demo-wear":["ssd1","Износ SSD",{"Ресурс SMART":"8 %","Записано":"1 470 ТБ"},{percentageUsed:92}],
  "demo-read":["hdd0","Проблемы чтения",{"Нестабильные секторы":"6","Ошибки чтения":"2"},{pending:6,readErrors:2}]
};
export function bbIsExample(p){
  return p?.seller==="demo" && p.demo===true && !p.report && !p.hardwareCheck && Object.hasOwn(bbExamples,p.id);
}
export function bbAddExamples(list){
  list.push(...Object.entries(bbExamples).map(([id,[base,issue]],i)=>{
    const original=list.find(x=>x.id===base);
    return {...original,id,grade:null,city:"Москва",price:[15900,12500,4900,6300,1000][i],
      descr:"Демонстрационные данные. "+issue+". Это учебный пример для модели "+original.name+". Показатели вымышлены и относятся только к этому примеру. Товар не продаётся."};
  }));
}
export function bbExampleMetrics(p,metrics){
  const [, ,overrides]=bbExamples[p.id];
  const rows=metrics.rows.map(([key,value])=>[key,overrides[key]??value]);
  for(const entry of Object.entries(overrides))if(!rows.some(([key])=>key===entry[0]))rows.push(entry);
  return {...metrics,rows,score:null,grade:null,stars:0,hours:null,degradation:null};
}
