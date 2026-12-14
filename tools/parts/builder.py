"""Run with the same cache directory as refresh.py."""
from pathlib import Path
import json,re,sys
from refresh import rows,convert
base=Path(sys.argv[1])
fps=json.load(open("public/data/fps.json"))
cards={k:v for row in fps for k,v in row.get('vram',{}).items()}
result={}
for file,k in [('video-card','gpu'),('cpu','cpu'),('motherboard','mb'),('power-supply','psu'),('memory','ram'),('cpu-cooler','cool'),('internal-hard-drive','ssd'),('case','case')]:
 arr=result[k]=[]
 for r in json.load(open(base/(file+'.extra'))):
  s=r['specsNormalized']
  name=r['name']
  def val(x):
   v=s.get(x,{})
   if isinstance(v,list): v=v[0]
   return v.get('value') if isinstance(v,dict) else None
  def add(spec,img,*info):
   a=[name,None,spec,img,*info]
   if a not in arr: arr.append(a)
  if k=='gpu':
   chip=re.sub(r'GeForce |Radeon |\s+\d+GB| LHR','',s['Chipset']).lower()
   key=next((x for x in cards if x.lower()==chip and cards[x]==val('Memory')),None)
   if key and val('Length') and val('TDP'):
    _,brand,model=next(x for x in rows(k,convert(r,k)) if x[1] not in ['NVIDIA','AMD','Intel']) if s['Manufacturer'] not in ['NVIDIA','AMD','Intel'] else list(rows(k,convert(r,k)))[-1]
    name=brand+' '+model
    add(f"{key} · {val('Length')} мм · {val('TDP')} Вт",0,key,val('TDP'),val('Length'))
  if k=='cpu' and re.search(r'Ryzen [3579] |Core i[3579]-|Core Ultra',name) and s['Socket'] in ['AM4','AM5','LGA1700','LGA1851'] and val('TDP'):
   add(s['Socket']+' · TDP '+str(val('TDP'))+' Вт',1 if 'AMD' in name else 9,s['Socket'],val('TDP')*(1.4 if 'AMD' in name else 2))
  if k=='mb' and s['Socket / CPU'] in ['AM4','AM5','LGA1700','LGA1851'] and s['Form Factor'] in ['ATX','Micro ATX'] and '2280' in str(s.get('M.2 Slots')) and s.get('Memory Type') in ['DDR4','DDR5']:
   socket,mem,form=s['Socket / CPU'],s['Memory Type'],s['Form Factor'].replace('Micro ATX','mATX')
   add(' · '.join([socket,mem,form]),2,socket,mem,form,val('Memory Max') or 0,s.get('Memory Slots'))
  if k=='psu' and s.get('Type')=='ATX' and val('Wattage'):
   add(str(val('Wattage'))+' Вт · ATX',5,val('Wattage'))
  if k=='ram' and s['Form Factor'].startswith('288-pin DIMM') and 'Non-ECC' in s.get('ECC / Registered',''):
   n,size=map(int,re.findall(r'\d+',s['Modules'])[:2])
   add(s['Speed']+' · '+s['Modules'],3,s['Speed'][:4],size*n,n)
  if k=='cool' and val('Height') and not s.get('Water Cooled') and 'AM5' in s.get('CPU Socket',[]):
   add(str(val('Height'))+' мм',6,val('Height'),s['CPU Socket'])
  if k=='ssd' and s.get('NVME') and s.get('Form Factor')=='M.2-2280':
   add(s['Capacity']['unit'].join([str(val('Capacity')),''])+' · M.2 NVMe',4)
  if k=='case' and 'ATX' in s['Type'] and 'ATX' in s.get('Motherboard Form Factor',[]) and val('Maximum Video Card Length'):
   add('ATX · до '+str(val('Maximum Video Card Length'))+' мм',7,'ATX',val('Maximum Video Card Length'),None)
print({k:len(arr) for k,arr in result.items()})
Path('app/extended.json').write_text(json.dumps(result,ensure_ascii=False))
