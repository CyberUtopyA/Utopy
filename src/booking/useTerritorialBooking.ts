import {useEffect,useState,useRef} from 'react';
import {businessRegistry} from '../utopy/businessWorkspace';
import {loadTerritorialBookingCatalog,projectTerritorialNodes} from './territorialBooking';
import {startVisiblePolling} from '../utils/visiblePolling.mjs';
import {refreshDiscoveryNodes} from './discoverySources';
export function useTerritorialBooking(allLive:any[],enabled:boolean){
 useEffect(()=>{if(!enabled)return;let busy=false;return startVisiblePolling(()=>{if(busy)return;busy=true;void refreshDiscoveryNodes().catch(()=>{}).finally(()=>{busy=false;});},120000);},[enabled]);
 const source=useRef(allLive);source.current=allLive;
 const sourceKey=allLive.filter(dv=>/node\.manifest$|booking\.catalog|wallet\.device\.revoked|wallet\.root\.rotated/.test(String(dv.kind))).map(dv=>`${dv.id}:${dv.meta?.version}:${dv.meta?.updatedAt||dv.meta?.ts}:${dv.attrs?.status}`).sort().join('|');
 const [state,setState]=useState<{rows:any[];issues:any[];loading:boolean}>({rows:[],issues:[],loading:false});
 useEffect(()=>{if(!enabled)return;let active=true,busy=false;setState({rows:[],issues:[],loading:true});
 const refresh=async()=>{if(busy||document.hidden)return;busy=true;setState(prior=>({...prior,loading:true}));try{const entries=await businessRegistry(source.current);const nodes=projectTerritorialNodes(entries);if(active)setState(prior=>({...prior,rows:[...nodes,...prior.rows.filter(row=>row.viewKind!=='node'&&nodes.some(node=>node.sellerNodeId===row.sellerNodeId))]}));const result=await loadTerritorialBookingCatalog(entries.filter(entry=>nodes.some(row=>row.sellerNodeId===entry.nodeId)));if(active)setState({...result,rows:[...nodes.map(node=>({...node,searchText:[node.searchText,...result.rows.filter(row=>row.sellerNodeId===node.sellerNodeId).map(row=>[row.title,row.catalogCategory].join(' '))].join(' ')})),...result.rows],loading:false});}catch{if(active)setState({rows:[],issues:[{nodeId:'',name:'Red',message:'No se pudieron verificar los nodos de agenda.'}],loading:false});}finally{busy=false;}};
 const stop=startVisiblePolling(()=>void refresh(),60000);return()=>{active=false;stop();};
 },[sourceKey,enabled]);return state;
}
