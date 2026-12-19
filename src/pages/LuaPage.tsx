import {addRaquelToLua} from '../booking/presentationTemplates.mjs';
import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {mtLiveSnapshot,mtLiveSubscribe} from '../mt/mt.liveStore';
import {businessAccess,businessRegistry,type BusinessEntry} from '../utopy/businessWorkspace';
import {acquireLiveSymbiosis} from '../utopy/liveSymbiosis.singleton';
import BookingExperience from '../booking/BookingExperience';
import {luaBookingPreset} from '../booking/lua.preset';
import luaHero from '../assets/lua-hero-1200.jpg';
import luaHeroMobile from '../assets/lua-hero-720.jpg';
import luaLogo from '../assets/lua-logo-display.png';
import {fetchRemoteNode,fetchRemoteNodeBySlug} from '../booking/adminClient';



/** Public alias, not a second node, automatic owner grant or trust by business name. */
export default function LuaPage(){

 const [all,setAll]=useState<any[]>(mtLiveSnapshot),[nodeId,setNodeId]=useState(''),[entry,setEntry]=useState<BusinessEntry|null>(null),[checking,setChecking]=useState(false);
 useEffect(()=>{if(!nodeId)void fetchRemoteNodeBySlug('lua').then(manifest=>setNodeId(previous=>previous||manifest.attrs.nodeId)).catch(()=>{});if(nodeId)void fetchRemoteNode(nodeId).catch(()=>{});},[nodeId]);
 useEffect(()=>{let release=()=>{};try{release=acquireLiveSymbiosis();}catch{console.warn('[LUA] Red no disponible; se mantiene la presentación.');}const stop=mtLiveSubscribe(setAll);let active=true;void fetch('/lua-node.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(value=>{if(active&&typeof value?.nodeId==='string')setNodeId(value.nodeId);}).catch(()=>{});return()=>{active=false;stop();release();};},[]);
 useEffect(()=>{let active=true;void(async()=>{
  const entries=await businessRegistry(all);let selected:BusinessEntry|null=null;
  if(nodeId)selected=entries.find(item=>item.nodeId===nodeId)||null;
  else{const own=(await Promise.all(entries.filter(item=>item.manifest.attrs?.bookingPreparationKey==='lua-editorial-spa').map(async item=>await businessAccess(item,all)?item:null))).filter(Boolean) as BusinessEntry[];if(own.length===1)selected=own[0];}

  if(active){setEntry(selected);setChecking(false);}
 })().catch(()=>{if(active){setEntry(null);setChecking(false);}});return()=>{active=false;};},[all,nodeId]);
 if(checking)return <p role="status">Abriendo LUA…</p>;
 const presentation={nodeId:'',name:'LUA Centro Estético y Spa',manifest:{attrs:{booking:addRaquelToLua(luaBookingPreset(''))}}};
 return <main className="lua-direct"><BookingExperience key={entry?.nodeId||'lua-presentation'} entry={entry||presentation} heroFallback={luaHero} heroSrcSetFallback={`${luaHeroMobile} 720w, ${luaHero} 1200w`} logoFallback={luaLogo} heroBrand manageHref="/lua/panel"/><footer style={{textAlign:'center',padding:'18px'}}><Link to="/lua/panel" style={{display:'inline-flex',alignItems:'center',justifyContent:'center',minHeight:44,padding:'10px 24px',borderRadius:24,background:'#655040',color:'#fff',textDecoration:'none',fontWeight:600}}>Gestionar LUA</Link>{!entry?<p>Presentación de LUA. Las reservas se habilitarán cuando el nodo conecte su agenda.</p>:null}</footer></main>;
}
