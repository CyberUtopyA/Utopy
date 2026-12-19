import {useEffect,useRef,useState} from 'react';
import type {RoutePoint} from '../utopy/livingSpaceNavigation';

export default function RoutePointPicker({field,near,onSelect,onMap,onClose}:{near?:{lat:number;lng:number};field:'origin'|'destination';onSelect:(point:RoutePoint)=>void;onMap:()=>void;onClose:()=>void}){
 const [query,setQuery]=useState(''),[results,setResults]=useState<RoutePoint[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const input=useRef<HTMLInputElement>(null),controller=useRef<AbortController|null>(null);
 useEffect(()=>{input.current?.focus({preventScroll:true});return()=>controller.current?.abort();},[]);
 const search=async()=>{
  if(query.trim().length<3){setNotice('Escribí al menos tres letras.');return;}
  controller.current?.abort();const request=new AbortController();controller.current=request;setBusy(true);setResults([]);setNotice('');
  try{
   const response=await fetch('/api/places/v1',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:query.trim(),near}),signal:request.signal});
   if(response.status===429)throw Error('Esperá un momento y volvé a buscar.');
   if(!response.ok)throw Error('No se pudo buscar. Podés elegir un punto directamente en el mapa.');
   const data=await response.json();if(controller.current!==request)return;
   const points=(Array.isArray(data.results)?data.results:[]).filter((p:any)=>typeof p.label==='string'&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180);
   setResults(points);if(!points.length)setNotice('No encontramos ese lugar. Probá agregar la ciudad o elegí un punto en el mapa.');
  }catch(error:any){if(!request.signal.aborted)setNotice(error.message);}finally{if(controller.current===request)setBusy(false);}
 };
 return <section className="ue-place-picker" role="dialog" aria-label={field==='origin'?'Buscar origen':'Buscar destino'}><header><b>{field==='origin'?'¿Desde dónde?':'¿A dónde?'}</b><button type="button" aria-label="Cerrar búsqueda de lugar" onClick={onClose}>×</button></header>
 <div className="ue-place-search"><input ref={input} aria-label="Dirección o lugar" placeholder="Dirección, lugar o ciudad" maxLength={200} value={query} onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();event.stopPropagation();void search();}if(event.key==='Escape'){event.preventDefault();onClose();}}}/><button type="button" disabled={busy} onClick={()=>void search()}>{busy?'Buscando…':'Buscar'}</button></div>
 <button className="ue-place-map" type="button" onClick={onMap}>Elegir cualquier punto en el mapa</button>
 <div className="ue-place-results">{results.map((point,index)=><button type="button" key={index} onClick={()=>onSelect(point)}>{point.label}</button>)}</div>{notice?<p role="status">{notice}</p>:null}
 <small>La búsqueda usa una zona aproximada para priorizar lugares cercanos en Photon. <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a></small></section>;
}
