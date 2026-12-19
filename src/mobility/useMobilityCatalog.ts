import {useEffect,useState} from 'react';
import {businessRegistry,businessPath} from '../utopy/businessWorkspace';
import {hasMobility} from './client';
export function useMobilityCatalog(allLive:any[]){
 const [rows,setRows]=useState<any[]>([]);
 useEffect(()=>{let active=true;void businessRegistry(allLive).then(entries=>{if(active)setRows(entries.filter(entry=>hasMobility(entry)&&!entry.manifest.attrs.setupOnly&&entry.manifest.attrs.simulation!==true).map(entry=>({id:`mobility:${entry.nodeId}`,viewKind:'mobility',title:'Traslados',seller:entry.name,sellerNodeId:entry.nodeId,category:'Servicios',catalogCategory:'Traslados',raw:entry.manifest,href:`${businessPath(entry)}?mobility=1`,available:true})));}).catch(()=>{if(active)setRows([]);});return()=>{active=false;};},[allLive]);
 return rows;
}
