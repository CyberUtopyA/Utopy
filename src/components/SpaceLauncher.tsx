import {useState} from 'react';
import {LayoutGrid,MessageCircle,ShoppingBag,UserRound} from 'lucide-react';
import {orderedSpaces,publicSpaceShortcuts} from '../utopy/spaceLauncher';
import './spaceLauncher.css';

export default function SpaceLauncher({image,onNavigate,onIdentity,onPublicProfile,onConversations,onOrders,nodesOnly=false,excludePaths=[]}:{nodesOnly?:boolean;excludePaths?:string[];image?:string;onNavigate:(path:string)=>void;onIdentity:()=>void;onPublicProfile:()=>void;onConversations:()=>void;onOrders:()=>void}){
 const [lastSpace]=useState(()=>{try{return localStorage.getItem('utopy:last-public-space')||'';}catch{return '';}});
 return <nav className={`us-launcher ${nodesOnly?"us-node-launcher":"us-personal-launcher"}`} aria-label={nodesOnly?"Nodos disponibles":"Opciones personales"}>
  {nodesOnly?orderedSpaces(publicSpaceShortcuts,lastSpace).filter(item=>!excludePaths.includes(item.path)).map(item=><button type="button" key={item.id} aria-label={`Abrir ${item.name}`} onClick={()=>{try{localStorage.setItem('utopy:last-public-space',item.path);}catch{}onNavigate(item.path);}}><span className="us-launcher-art"><img src={item.image} alt="" loading="lazy" decoding="async"/></span><b>{item.name}</b>{lastSpace===item.path?<small>Reciente</small>:null}</button>):null}
  {!nodesOnly?<><button type="button" onClick={onIdentity}><span className="us-launcher-art">{image?<img src={image} alt=""/>:<UserRound size={34} strokeWidth={1.3}/>}</span><b>Mi identidad</b></button>
  <button type="button" onClick={onPublicProfile}><span className="us-launcher-art"><LayoutGrid size={34} strokeWidth={1.3}/></span><b>Perfil Vivo</b></button>
  <button type="button" onClick={onConversations}><span className="us-launcher-art"><MessageCircle size={34} strokeWidth={1.3}/></span><b>Conversaciones</b></button>
  <button type="button" onClick={onOrders}><span className="us-launcher-art"><ShoppingBag size={34} strokeWidth={1.3}/></span><b>Mis pedidos</b></button></>:null}
 </nav>;
}
