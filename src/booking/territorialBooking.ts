import {bookingEndpoint,bookingRequest} from './client';
import {businessPath,type BusinessEntry} from '../utopy/businessWorkspace';
import {safeHighlightMedia} from '../social/livingHighlights';
/** Entries come exclusively from the signature-checked public business registry. */
export function projectTerritorialNodes(entries:BusinessEntry[]){
 return entries.filter(entry=>{const a=entry.manifest.attrs||{};return !a.setupOnly&&!a.simulation&&!a.demonstrationSet&&a.active!==false&&!['revoked','inactive','disabled','deleted','paused'].includes(a.status);}).map(entry=>{
  const a=entry.manifest.attrs||{},presentation=a.booking?.presentation||a.presentation||{};
  const declarations=[a.activity,a.workspaceIntent,a.description,a.bio,...(Array.isArray(a.capabilities)?a.capabilities.map((c:any)=>typeof c==='string'?c:[c.label,c.name,c.description].filter(Boolean).join(' ')):[]),...(Array.isArray(a.categories)?a.categories:[])].filter(value=>typeof value==='string');
  return {id:`node:${entry.nodeId}`,title:entry.name,seller:entry.name,sellerNodeId:entry.nodeId,category:String(a.activity||a.category||''),catalogCategory:String(a.category||''),searchText:declarations.join(' '),image:safeHighlightMedia(presentation.logo||a.logo||a.avatar||presentation.hero),viewKind:'node',entry,raw:entry.manifest,href:businessPath(entry)};
 });
}
/** Read-only adapter of the existing public catalog. Never derives free slots
 * from schedules, imports private contacts or creates another booking store. */
export function projectTerritorialBooking(entry:BusinessEntry,catalog:any){
 if(catalog?.schema!=='utopy.living-booking/1'||catalog.nodeId!==entry.nodeId||!Array.isArray(catalog.services)||catalog.services.length>100)throw Error('El catálogo no corresponde a este nodo.');
 return catalog.services.filter((s:any)=>s.visible!==false&&typeof s.id==='string'&&typeof s.name==='string').map((s:any)=>({id:`${entry.nodeId}:${s.id}`,title:s.name,searchText:[s.description,...(catalog.resources||[]).filter((r:any)=>r.kind==="professional"&&s.professionalIds?.includes(r.id)).map((r:any)=>r.name)].filter(Boolean).join(" "),seller:entry.name,sellerNodeId:entry.nodeId,category:String(s.category||'Servicios'),catalogCategory:String(s.category||''),price:s.price===null?'Consultar precio':typeof s.price==='number'?new Intl.NumberFormat('es-PY',{style:'currency',currency:['PYG','USD','BRL'].includes(s.currency)?s.currency:'PYG'}).format(s.price/(s.currency==='PYG'?1:100)):'Consultar precio',image:s.image||entry.manifest.attrs?.booking?.presentation?.logo||entry.manifest.attrs?.logo||'',viewKind:'booking',bookable:s.active===true&&Number(s.durationMinutes)>0&&Array.isArray(s.professionalIds)&&s.professionalIds.length>0,entry,serviceId:s.id,raw:entry.manifest,territorySource:entry.manifest,href:`${businessPath(entry)}?service=${encodeURIComponent(s.id)}&from=mt`}));
}
export async function loadTerritorialBookingCatalog(entries:BusinessEntry[],request=bookingRequest,endpointFor=bookingEndpoint){
 const rows:any[]=[],issues:{nodeId:string;name:string;message:string}[]=[];let cursor=0;
 const eligible=entries.filter(entry=>entry.manifest.attrs?.simulation!==true&&!entry.manifest.attrs?.demonstrationSet&&(entry.manifest.attrs?.booking||entry.manifest.attrs?.capabilities?.some((c:any)=>(typeof c==='string'?c:c.id)==='living-booking')));
 await Promise.all(Array.from({length:Math.min(2,eligible.length)},async()=>{while(cursor<eligible.length){const entry=eligible[cursor++],endpoint=endpointFor(entry);if(!endpoint){issues.push({nodeId:entry.nodeId,name:entry.name,message:'Agenda sin conexión pública configurada.'});continue;}try{rows.push(...projectTerritorialBooking(entry,await request(endpoint,entry.nodeId,'catalog')));}catch{issues.push({nodeId:entry.nodeId,name:entry.name,message:'No se pudo consultar su agenda. No se confirma disponibilidad.'});}}}));
 return {rows,issues};
}
