import {useEffect,useState,type ReactNode} from 'react';
import NodeTrialPage from './NodeTrialPage';
/** Development bridge to the existing loopback trial, never an authorization grant. */
export default function TrialManagementRoute({slug,children}:{slug:string;children:ReactNode}){
 const [trial,setTrial]=useState<boolean|null>(null);
 useEffect(()=>{
  let active=true;const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),3000);
  if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname)){setTrial(false);clearTimeout(timer);return;}
  void fetch('/api/trial/session',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}',signal:abort.signal}).then(async response=>{
   const data=await response.json();if(active)setTrial(response.ok&&data.simulation===true||response.status===403&&data.error==='FORBIDDEN');
  }).catch(()=>{if(active)setTrial(false);}).finally(()=>clearTimeout(timer));
  return()=>{active=false;abort.abort();clearTimeout(timer);};
 },[]);
 if(trial===null)return <p role="status">Abriendo el ingreso al nodo…</p>;
 return trial?<NodeTrialPage nodeSlug={slug} managementEntry/>:children;
}
