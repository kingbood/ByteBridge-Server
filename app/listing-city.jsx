import React from "react";
import {cityKey as key,searchCities} from "./city-search.js";
export default function ListingCity({value,onChange}) {
  const id=React.useId(), field=React.useRef(null), list=React.useRef(null);
  const [open,setOpen]=React.useState(false), [active,setActive]=React.useState(-1);
  const [limit,setLimit]=React.useState(60), [up,setUp]=React.useState(false);
  const [all,setAll]=React.useState(false);
  const query=all?"":key(value);
  const matches=React.useMemo(()=>searchCities(query),[query]);
  function show(full){
    const box=field.current.getBoundingClientRect();
    setUp(innerHeight-box.bottom<270 && box.top>innerHeight-box.bottom);
    setAll(full);setOpen(true);setActive(-1);setLimit(60);
    if(list.current)list.current.scrollTop=0;
  }
  function select(c){
    onChange(c.value);setOpen(false);setActive(-1);
  }
  React.useEffect(()=>{
    if(open&&active>=0) list.current?.children[active]?.scrollIntoView({block:"nearest"});
  },[open,active]);
  function keys(e){
    if(e.nativeEvent.isComposing)return;
    if(e.key==="Escape"&&open){e.preventDefault();e.stopPropagation();setOpen(false);return;}
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){
      e.preventDefault();
      if(!open){show(false);return;}
      if(!matches.length)return;
      const next=e.key==="ArrowDown"?Math.min(active+1,matches.length-1):Math.max(0,active-1);
      if(next>=limit)setLimit(limit+60);
      setActive(next);
    }else if(e.key==="Enter"&&open){
      e.preventDefault();
      if(matches.length&&(active>=0||query))select(matches[Math.max(0,active)]);
      else setOpen(false);
    }
  }
  return <div className="grow bb-city-field">
    <label htmlFor={id}>Город</label>
    <div className="bb-city-control">
      <input id={id} ref={field} required maxLength={60} value={value}
        role="combobox" aria-expanded={open} aria-autocomplete="list" autoComplete="off"
        aria-controls={open?id+"-list":undefined}
        aria-activedescendant={open&&active>=0?id+"-"+active:undefined}
        placeholder="Введите город" onFocus={()=>show(false)} onClick={()=>{if(!open)show(false)}}
        onBlur={()=>setOpen(false)} onKeyDown={keys}
        onChange={e=>{onChange(e.target.value);show(false)}}/>
      <button type="button" className="bb-city-toggle" aria-label="Список городов"
        aria-expanded={open} tabIndex={-1} onMouseDown={e=>e.preventDefault()}
        onClick={()=>{if(open)setOpen(false);else{field.current.focus();show(true)}}}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      {open&&<div className={"bb-city-menu"+(up?" above":"")}>
        <div ref={list} id={id+"-list"} role="listbox" aria-label="Города"
          onMouseDown={e=>e.preventDefault()}
          onScroll={e=>{const el=e.currentTarget;if(el.scrollTop+el.clientHeight>=el.scrollHeight-60&&limit<matches.length)setLimit(limit+60)}}>
          {matches.slice(0,limit).map((c,i)=><div key={c.value} role="option" id={id+"-"+i}
            aria-selected={value===c.value} className={i===active?"highlight":""}
            onClick={()=>select(c)}>
            <span>{c.city}</span>{c.city!==c.region&&<small>{c.region}</small>}
          </div>)}
        </div>
        {!matches.length&&<div role="status">Город не найден. Можно оставить свой вариант.</div>}
      </div>}
    </div>
  </div>;
}
