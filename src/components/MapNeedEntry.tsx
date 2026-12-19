import LoadingState from './LoadingState';
import {useMemo,useState,useEffect,lazy,Suspense} from 'react';
import {LocateFixed} from 'lucide-react';
import {projectLivingNodes} from '../utopy/livingNodeProjection';
import {businessRegistry} from '../utopy/businessWorkspace';
import {requestLivingNeed} from '../utopy/needJourney';
import {useLivingSpaceNavigation} from '../utopy/livingSpaceNavigation';
const RoutePointPicker=lazy(()=>import('./RoutePointPicker'));
const LivingNeedJourney=lazy(()=>import('./LivingNeedJourney'));

export default function MapNeedEntry({allLive,actorId,rows,onChoose,onQuery,showSearch=true}:{allLive:any[];actorId:string;rows:any[];onChoose:(row:any)=>void;onQuery:(text:string)=>void;showSearch?:boolean}){
 const [nav,update]=useLivingSpaceNavigation(actorId),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[choosing,setChoosing]=useState(false);
 const points=useMemo(()=>projectLivingNodes(allLive).filter(node=>Number.isFinite(node.presence?.lat)&&Number.isFinite(node.presence?.lng)),[allLive]);
 const [editing,setEditing]=useState<'origin'|'destination'|null>(null);
 const type=nav.needType||'nearby';
 const [expanded,setExpanded]=useState(type!=='nearby');
 useEffect(()=>{setExpanded(type!=='nearby');},[type,nav.needTargetNode]);
 useEffect(()=>{if(nav.routeOrigin||nav.routeDestination)setExpanded(true);},[nav.routeOrigin,nav.routeDestination]);
 const locate=()=>{if(!navigator.geolocation){setNotice('Ubicación no disponible.');setExpanded(true);return;}navigator.geolocation.getCurrentPosition(position=>update({mapOrigin:{lat:position.coords.latitude,lng:position.coords.longitude},routeOrigin:{label:'Mi ubicación',lat:position.coords.latitude,lng:position.coords.longitude,source:'geolocation'},needOriginRef:'',projection:'map'}),()=>{setNotice('No se obtuvo permiso para usar tu ubicación.');setExpanded(true);},{enableHighAccuracy:false,timeout:10000,maximumAge:60000});};
 const request=async()=>{
  if(busy)return;setNotice('');
  if(type==='nearby'){onQuery(nav.query);return;}
  if(['mobility','delivery','shipment','distribution'].includes(type)){
   const compatible=rows.filter(row=>type==='mobility'?row.viewKind==='mobility':row.viewKind==='capability'&&row.raw?.attrs?.requestEndpoint);
   if(!compatible.length){setNotice('No hay un canal de solicitud habilitado entre estos resultados. Podés consultar un nodo del mapa.');return;}
   if(compatible.length===1){onChoose(compatible[0]);return;}setChoosing(true);return;
  }
  if(!nav.query.trim()){setNotice('Contame qué necesitás.');return;}
  const entries=await businessRegistry(allLive);
  const participants=[...new Set(rows.map(row=>row.sellerNodeId).filter(id=>(!nav.needTargetNode||id===nav.needTargetNode)&&entries.some(entry=>entry.nodeId===id)))].slice(0,24) as string[];
  if(!participants.length){setNotice('No encontramos nodos verificables para enviar esta solicitud.');return;}
  if(!window.confirm('¿Enviar esta necesidad a los nodos compatibles? Solo sus participantes podrán leerla.'))return;
  setBusy(true);try{await requestLivingNeed({text:nav.query,participants,type:'general',originRef:nav.needOriginRef||'',destinationRef:nav.needDestinationRef||''});setNotice('Solicitud registrada. Las propuestas aparecerán cuando un nodo responda.');}catch(error:any){setNotice(error.message||'No se envió la solicitud.');}finally{setBusy(false);}
 };
 return <>{!showSearch&&<button className="ue-map-locate" type="button" aria-label={'Usar mi ubicaci\u00f3n'} onClick={locate}><LocateFixed size={19}/></button>}{showSearch&&<form className="ue-map-search" role="search" onSubmit={event=>{event.preventDefault();setExpanded(true);onQuery(nav.query);}}> <input aria-label="Necesidad en el mapa" placeholder="¿Qué necesitás?" value={nav.query} maxLength={500} onChange={event=>onQuery(event.target.value)}/><button type="button" aria-label="Usar mi ubicación" onClick={locate}><LocateFixed size={19}/></button></form>}<details className="ue-map-intent" open={expanded} onToggle={event=>setExpanded(event.currentTarget.open)}><summary>{type==='nearby'?'Opciones y resultados':'Solicitud y propuestas'}</summary><form onSubmit={event=>{event.preventDefault();void request().catch(()=>setNotice('No pudimos verificar los nodos. Intentá nuevamente.'));}}>
 <div className="ue-map-route"><button type="button" className="ue-route-field" aria-label="Elegir origen" onClick={()=>setEditing('origin')}>{nav.routeOrigin?.label||points.find(point=>point.id===nav.needOriginRef)?.name||'Origen'}</button><button type="button" className="ue-route-field" aria-label="Elegir destino" onClick={()=>setEditing('destination')}>{nav.routeDestination?.label||points.find(point=>point.id===nav.needDestinationRef)?.name||'Destino'}</button></div>
 {editing?<Suspense fallback={<LoadingState label="Abriendo búsqueda…"/>}><RoutePointPicker key={editing} field={editing} near={nav.routeOrigin||nav.mapCenter||nav.mapOrigin} onClose={()=>setEditing(null)} onMap={()=>{update({mapPicking:editing,projection:'map'});setEditing(null);setExpanded(false);}} onSelect={point=>{update({[editing==='origin'?'routeOrigin':'routeDestination']:point,[editing==='origin'?'needOriginRef':'needDestinationRef']:'',mapOrigin:{lat:point.lat,lng:point.lng},mapPicking:'',projection:'map'});setEditing(null);}}/></Suspense>:null}
 <div className="ue-map-request"><select aria-label="Tipo de necesidad" value={type} onChange={event=>{update({needType:event.target.value,needTargetNode:"",projection:'map'});setChoosing(false);}}><option value="mobility">Traslado</option><option value="delivery">Delivery</option><option value="shipment">Envío</option><option value="distribution">Distribución</option><option value="nearby">Explorar cerca</option><option value="general">Otra necesidad</option></select><button disabled={busy}>{busy?'Verificando…':type==='nearby'?'Ver opciones':'Solicitar'}</button></div>
 </form>{choosing?<div className="un-actions">{rows.filter(row=>type==='mobility'?row.viewKind==='mobility':row.viewKind==='capability'&&row.raw?.attrs?.requestEndpoint).map(row=><button key={row.id} onClick={()=>onChoose(row)}>{row.seller||row.title}</button>)}</div>:null}{notice?<p role="status">{notice}</p>:null}
 <Suspense fallback={null}><LivingNeedJourney allLive={allLive} actorId={actorId}/></Suspense></details></>;
}
