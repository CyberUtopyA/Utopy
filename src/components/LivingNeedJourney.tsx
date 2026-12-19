import {useNavigate} from 'react-router-dom';
import {useEffect,useState,useRef,useMemo} from 'react';
import {humanCapabilityRecord} from '../utopy/livingNodeUX';
import {readCapabilityContracts} from '../mt/utopy.symbiosis';
import {projectLivingNodes} from '../utopy/livingNodeProjection';
import {verifiedNeedRecords,actOnLivingProposal,proposeLivingNeed} from '../utopy/needJourney';
import {schemas,projectAgreement} from '../utopy/needContracts.mjs';

/** A view of the existing signed records, shared by requester and node workspace. */
export default function LivingNeedJourney({allLive,actorId,nodeId}:{allLive:any[];actorId:string;nodeId?:string}){
 const [records,setRecords]=useState<any[]>([]),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [needId,setNeedId]=useState(''),[conditions,setConditions]=useState(''),[selected,setSelected]=useState<string[]>([]),[partial,setPartial]=useState(false);
 const [price,setPrice]=useState(''),[currency,setCurrency]=useState('PYG');
 const nodes=useMemo(()=>projectLivingNodes(allLive),[allLive]);
 const nodeName=(id:string)=>nodes.find(node=>[node.id,node.nodeId].includes(id))?.name||'Nodo participante';
 const lock=useRef(false),navigate=useNavigate();
 useEffect(()=>{let active=true;void verifiedNeedRecords(allLive).then(values=>{if(active)setRecords(values);}).catch(()=>{if(active)setRecords([]);});return()=>{active=false;};},[allLive]);
 const authority=nodeId||actorId;
 const needs=records.filter(dv=>dv.attrs.schema===schemas.need&&dv.attrs.participants.includes(authority));
 const proposals=records.filter(dv=>dv.attrs.schema===schemas.proposal&&dv.attrs.participants.includes(authority));
 const need=needs.find(dv=>dv.id===needId);
 const sources=need?allLive.filter(dv=>need.attrs.participants.includes(dv.meta?.authority)&&/capability|manifest|^living\.resume$/.test(dv.kind)&&readCapabilityContracts(dv).length>0&&Boolean(humanCapabilityRecord(dv))&&dv.attrs?.status!=='withdrawn'):[];
 const run=async(task:()=>Promise<any>)=>{if(lock.current)return;lock.current=true;setBusy(true);setNotice('');try{await task();setNotice('Registrado con tu identidad.');}catch(error:any){setNotice(error.message||'No se confirmó.');}finally{lock.current=false;setBusy(false);}};
 const action=(proposal:any,op:string)=>{if(!window.confirm(op==='accept'?'¿Aceptás estas condiciones exactas? No se realizará ningún cobro.':op==='cancel'?'¿Registrar la cancelación y avisar a los participantes?':'¿Confirmás este estado del compromiso?'))return;void run(()=>actOnLivingProposal(proposal.id,op,nodeId));};
 if(!needs.length&&!proposals.length)return null;
 return <details className="un-journey"><summary>{nodeId?'Solicitudes y propuestas':'Mis solicitudes'} · {needs.length}</summary>
 {<form onSubmit={event=>{event.preventDefault();if(!need)return;void run(()=>proposeLivingNeed(need,authority,selected.map(id=>{const dv=sources.find(item=>item.id===id);return {nodeId:dv.meta.authority,capabilityRef:id,summary:humanCapabilityRecord(dv)};}),conditions,price.trim()?{amount:Math.round(Number(price)*(currency==='PYG'?1:100)),currency}:null,partial));}}>
 <label>Solicitud<select required value={needId} onChange={event=>{setNeedId(event.target.value);setSelected([]);}}><option value="">Elegir solicitud</option>{needs.map(dv=><option key={dv.id} value={dv.id}>{dv.attrs.text}</option>)}</select></label>
 {need?<><p>{need.attrs.text}</p><fieldset><legend>Servicios y aportes · cada participante debe confirmar</legend>{sources.map(dv=><label key={dv.id}><input type="checkbox" checked={selected.includes(dv.id)} onChange={event=>setSelected(prior=>event.target.checked?[...prior,dv.id]:prior.filter(id=>id!==dv.id))}/>{humanCapabilityRecord(dv)}</label>)}</fieldset><label>Condiciones<textarea required maxLength={1000} value={conditions} onChange={event=>setConditions(event.target.value)}/></label><details><summary>Precio opcional</summary><label>Importe acordado<input type="number" min="0" step={currency==="PYG"?"1":"0.01"} value={price} onChange={event=>setPrice(event.target.value)}/></label><label>Moneda<select value={currency} onChange={event=>setCurrency(event.target.value)}><option>PYG</option><option>BRL</option><option>USD</option></select></label></details><label><input type="checkbox" checked={partial} onChange={event=>setPartial(event.target.checked)}/>Propuesta parcial</label><button disabled={busy||!selected.length}>Proponer</button></>:null}</form>}
 {proposals.map(proposal=>{const state=projectAgreement(proposal,records),a=proposal.attrs;return <article key={proposal.id}><b>{a.partial?'Propuesta parcial':'Propuesta'} · {nodeName(a.proposer)}</b><p>{a.conditions}</p><button type="button" onClick={()=>navigate(`/conversacion/${encodeURIComponent(proposal.meta.threadId)}`,{state:{returnTo:location.pathname+location.search,scrollY:window.scrollY}})}>Conversar</button><ul>{a.steps.map((step:any,index:number)=><li key={index}>{nodeName(step.nodeId)}: {step.summary}</li>)}</ul>{a.price?<p>{new Intl.NumberFormat('es',{style:'currency',currency:a.price.currency}).format(a.price.amount/(a.price.currency==='PYG'?1:100))}</p>:null}<small>{state.cancelled?'Cancelado':state.confirmed?'Confirmado por quien solicitó':state.completed?'Esperando confirmación final':state.started?'En ejecución':state.accepted?'Aceptado por todos':`${state.signers.length} de ${state.parties.length} aceptaciones`}</small>
 {!state.cancelled&&!state.confirmed?<div className="un-actions">{!state.signers.includes(authority)?<button disabled={busy} onClick={()=>action(proposal,'accept')}>Aceptar condiciones</button>:null}{state.accepted&&state.providers.includes(authority)?<><button disabled={busy} onClick={()=>action(proposal,'start')}>Iniciar</button><button disabled={busy} onClick={()=>action(proposal,'complete')}>Finalizar mi parte</button></>:null}{state.completed&&authority===a.requester?<button disabled={busy} onClick={()=>action(proposal,'confirm')}>Confirmar resultado</button>:null}<button disabled={busy} onClick={()=>action(proposal,'cancel')}>Cancelar</button></div>:null}</article>;})}
 {notice?<p role="status">{notice}</p>:null}</details>;
}
