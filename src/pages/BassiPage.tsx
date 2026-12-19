import {useEffect,useState} from 'react';
import {mtLiveSnapshot,mtLiveSubscribe} from '../mt/mt.liveStore';
import {businessAccess,businessRegistry,type BusinessEntry} from '../utopy/businessWorkspace';
import {acquireLiveSymbiosis} from '../utopy/liveSymbiosis.singleton';
import {fetchRemoteNode,fetchRemoteNodeBySlug} from '../booking/adminClient';
import BookingExperience from '../booking/BookingExperience';

import {bassiBookingPreset} from '../booking/bassi.preset';
import bassiHero from '../assets/bassi-hero-941.jpg';
import bassiHeroMobile from '../assets/bassi-hero-640.jpg';
import bassiLogo from '../assets/bassi-logo-display.png';
import '../booking/bassiEditorial.css';

export default function BassiPage(){

 const [all,setAll]=useState<any[]>(mtLiveSnapshot),[nodeId,setNodeId]=useState(''),[entry,setEntry]=useState<BusinessEntry|null>(null),[error,setError]=useState('');
 useEffect(()=>{let active=true;const stop=mtLiveSubscribe(setAll);let release=()=>{};try{release=acquireLiveSymbiosis();}catch{}void fetch('/bassi-node.json',{cache:'no-store'}).then(async r=>{if(!r.ok)return;const value=await r.json();if(active&&typeof value.nodeId==='string')setNodeId(value.nodeId);}).catch(()=>{});return()=>{active=false;stop();release();};},[]);
 useEffect(()=>{if(!nodeId)void fetchRemoteNodeBySlug('bassi').then(manifest=>setNodeId(previous=>previous||manifest.attrs.nodeId)).catch(()=>{});if(nodeId)void fetchRemoteNode(nodeId).catch(()=>setError('No pudimos conectar el nodo. Reintentá más tarde.'));},[nodeId]);
 useEffect(()=>{let active=true;void(async()=>{const entries=await businessRegistry(all);let selected=nodeId?entries.find(e=>e.nodeId===nodeId):null;
  if(!nodeId){const own=(await Promise.all(entries.filter(e=>e.manifest.attrs.bookingPreparationKey==='bassi-commercial').map(async e=>await businessAccess(e,all)?e:null))).filter(Boolean) as BusinessEntry[];if(own.length===1)selected=own[0];}
  if(active){setEntry(selected||null);}
 })().catch(()=>{if(active)setError('No se pudo verificar el acceso.');});return()=>{active=false;};},[all,nodeId]);
 const publishedMedia={slug:'bassi',url:'/assets/node-media/bassi/feed.json'};
 const presentation={nodeId:'',slug:'bassi',name:'Bassi Coiffure',manifest:{attrs:{publishedMedia,booking:bassiBookingPreset('')}}};
 const publicEntry=entry?{...entry,manifest:{...entry.manifest,attrs:{...entry.manifest.attrs,...((entry.slug||entry.manifest.attrs.slug)==='bassi'?{publishedMedia}:{})}}}:presentation;
 return <main className="bassi-direct">{error?<p role="status">{error}</p>:null}<BookingExperience key={entry?.nodeId||'bassi-presentation'} entry={publicEntry} heroFallback={bassiHero} heroSrcSetFallback={`${bassiHeroMobile} 640w, ${bassiHero} 941w`} logoFallback={bassiLogo} heroBrand manageHref="/bassi/panel"/></main>;
}
