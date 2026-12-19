import {useEffect,useState} from 'react';
import {bookingEndpoint,bookingRequest} from '../booking/client';
import {businessAccess,type BusinessEntry} from '../utopy/businessWorkspace';
import {publishAuthorizedDV} from '../utopy/authorizedPublish';
import {publicGeoPoint} from '../utopy/territorialCompatibility';
import './mobility.css';

export default function NodeLocationSettings({entry,allLive}:{entry:BusinessEntry;allLive:any[]}){
 const prior=allLive.find(dv=>dv.id===`node.location:${entry.nodeId}`),point=publicGeoPoint(prior||entry.manifest);
 const [lat,setLat]=useState(point?String(point.lat):''),[lng,setLng]=useState(point?String(point.lng):''),[label,setLabel]=useState(prior?.attrs?.label||''),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const endpoint=bookingEndpoint(entry),[version,setVersion]=useState(0),[loading,setLoading]=useState(!!endpoint);
 useEffect(()=>{let active=true;if(endpoint)bookingRequest(endpoint,entry.nodeId,'location.get',{},false).then(value=>{if(active&&value){setLat(String(value.geo.lat));setLng(String(value.geo.lng));setLabel(value.label);setVersion(value.version);}}).catch(error=>{if(active)setNotice(error.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[endpoint,entry.nodeId]);
 return <form className="um-mobility" onSubmit={async event=>{event.preventDefault();if(busy)return;setBusy(true);try{
  if(!consent||!lat.trim()||!lng.trim()||!Number.isFinite(Number(lat))||!Number.isFinite(Number(lng))||Math.abs(Number(lat))>90||Math.abs(Number(lng))>180)throw Error('Confirmá un punto válido del local.');
  if(!await businessAccess(entry,allLive,'node.location.publish'))throw Error('Tu identidad no puede publicar la ubicación del nodo.');
  if(endpoint){const saved=await bookingRequest(endpoint,entry.nodeId,'location.save',{lat:Number(lat),lng:Number(lng),label:label.trim(),consent:true,version},true);setVersion(saved.version);setNotice('Ubicación guardada en el servidor del negocio.');setConsent(false);return;}
  await publishAuthorizedDV({dv:{id:`node.location:${entry.nodeId}`,kind:'node.location',attrs:{nodeId:entry.nodeId,nodeName:entry.name,label:label.trim(),publicLocation:true,locationVisibility:'public',geo:{lat:Number(lat),lng:Number(lng)}},traits:['node:location'],meta:{...prior?.meta,authority:entry.nodeId,originNode:entry.nodeId,ns:'utopy:identity',scopes:['public'],version:Number(prior?.meta?.version||0)+1,updatedAt:new Date().toISOString()}},allLive,actingAsNodeId:entry.nodeId,requiredAuthority:entry.nodeId,action:'node.location.publish',sensitivity:'relationship'});
  setNotice('Ubicación pública firmada y publicada. Su difusión depende de la conexión del nodo.');setConsent(false);
 }catch(error:any){setNotice(error.message);}finally{setBusy(false);}}}>
 <h2>Ubicación del nodo</h2><p>Publicá el punto real del local. No se usa la ubicación personal automáticamente.</p><label>Referencia pública<input disabled={loading} value={label} maxLength={200} onChange={event=>setLabel(event.target.value)}/></label><label>Latitud<input disabled={loading} required type="number" step="any" min="-90" max="90" value={lat} onChange={event=>setLat(event.target.value)}/></label><label>Longitud<input disabled={loading} required type="number" step="any" min="-180" max="180" value={lng} onChange={event=>setLng(event.target.value)}/></label>
 <button type="button" onClick={()=>{if(!navigator.geolocation){setNotice('Ingresá las coordenadas verificadas del local.');return;}navigator.geolocation.getCurrentPosition(position=>{setLat(String(position.coords.latitude));setLng(String(position.coords.longitude));setConsent(false);},()=>setNotice('No se obtuvo permiso o ubicación.'),{enableHighAccuracy:false,timeout:10000});}}>Pedir permiso para usar el punto donde estoy</button>
 <label className="um-consent"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/>Confirmo que es el local del nodo y autorizo mostrar este punto públicamente.</label><button type="submit" disabled={busy||loading||!consent}>Publicar ubicación del local</button>{notice?<p role="status">{notice}</p>:null}</form>;
}
