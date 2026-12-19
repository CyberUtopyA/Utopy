import {Smartphone,Wrench,Timer,RefreshCw,ShieldCheck,UserRound,ArrowLeft,Check} from 'lucide-react';
import {Link} from 'react-router-dom';
import {repairSymptoms} from './presentationTemplates.mjs';
﻿import {useState,useEffect} from 'react';
import {bookingRequest} from './client';
const stages=['Solicitud','Recepcionado','Diagnóstico','Presupuesto','Autorización','Reparación','Pruebas','Listo para retirar','Entregado'];
const duration=(ms:number)=>[Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':');
export default function Workshop({endpoint,nodeId,admin=false,products=[],name='ASTECCELL',logo=''}:any){
 const [mode,setMode]=useState(''),[rows,setRows]=useState<any[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[offset,setOffset]=useState(0),[now,tick]=useState(Date.now()),[budget,setBudget]=useState('');
 const [opened,open]=useState(''),[device,setDevice]=useState(''),[symptom,setSymptom]=useState(''),[compare,setCompare]=useState<string[]>([]),[query,search]=useState('');
 const list=admin?'Cola':'Seguimiento';
 useEffect(()=>{if(!rows.length||mode&&mode!==list)return;const timer=setInterval(()=>tick(Date.now()+offset),1000);return()=>clearInterval(timer)},[mode,offset,list,rows.length]);
 async function run(action:string,o?:any,data:any={}){
 setBusy(true);setError('');
 try{
 const request=(input:any)=>bookingRequest(endpoint,nodeId,'workshop',input,true);
 if(action!==list){
  const id=o?.id||crypto.randomUUID();
  await request({action,id,...(o?{version:o.version}:{}),...data});
  open(id);setDevice('');setSymptom('');
 }
 setMode(list);
 const result=await request({action:list});setRows(result.orders);setOffset(result.now-Date.now());tick(result.now);
 }catch(e:any){setError(e.message)}finally{setBusy(false)}
 }
 const online=Boolean(endpoint&&nodeId);
 useEffect(()=>{
  if(admin||!online)return;
  let active=true;
  const refresh=()=>{if(document.hidden)return;bookingRequest(endpoint,nodeId,'workshop',{action:list},true).then(r=>{if(active){setRows(old=>old.some(o=>r.orders.some((n:any)=>n.id===o.id&&n.version<o.version))?old:r.orders);setOffset(r.now-Date.now());tick(r.now)}}).catch(()=>{if(active)setRows([])})};
  refresh();const timer=setInterval(refresh,30000);return()=>{active=false;clearInterval(timer)};
 },[admin,online,endpoint,nodeId,list]);
 const shown=products.filter((p:any)=>p&&p.title.toLowerCase().includes(query.toLowerCase())&&(!budget||p.currency==='PYG'&&p.finalPrice!=null&&p.finalPrice<=+budget));
 const icons=[Smartphone,Wrench,Timer,RefreshCw];
 return <section className={admin?'workshop':'workshop tech'}>
 {!admin&&<header><Link to="/market" aria-label="Volver al mercado"><ArrowLeft/></Link>{logo?<img src={logo} alt={name}/>:<b>{name==='ASTECCELL'?<>ASTEC<span>CELL</span></>:name}</b>}<ShieldCheck/><Link to="/mi-espacio" aria-label="Mi espacio"><UserRound/></Link></header>}
 {admin&&<h2>{admin?'Taller · órdenes':'Servicio técnico'}</h2>}
 <fieldset disabled={busy}><nav>{(admin?[list]:['Comprar','Reparar',list,'Renovar']).map((a,i)=>{const Icon=icons[i];return <button type="button" key={a} aria-pressed={mode===a} onClick={()=>{open("");setError('');if(a===list&&online)run(a);else setMode(mode===a?'':a)}}><Icon size={21}/>{a}</button>})}</nav>
 {!admin&&!mode&&<div className="techHero"><small>SERVICIO TÉCNICO</small><h1>Tu celular,<br/>en buenas manos.</h1><button onClick={()=>setMode('Reparar')}>Solicitar reparación →</button></div>}
 {!admin&&(!mode||mode===list)&&!rows.length&&!busy&&<section className="identity-track"><ShieldCheck/><h2>Mis reparaciones</h2><p>{online?'Consultá tus órdenes con tu Identidad Viva.':'El taller aún no habilitó la consulta con Identidad Viva.'}</p>{online&&mode!==list&&<button onClick={()=>run(list)}>Consultar mis órdenes</button>}</section>}
 {mode==='Comprar'&&<section><h2>Catálogo</h2>{!products.length?<p>Todavía no hay productos publicados.</p>:<>
 <input placeholder="Buscar modelo" value={query} onChange={e=>search(e.target.value)}/><input type="number" min="0" placeholder="Hasta Gs." value={budget} onChange={e=>setBudget(e.target.value)}/>
 {compare.length===2&&<button onClick={()=>setCompare([])}>Cerrar comparación</button>}
 <div className="tech-products">{(compare.length===2?products.filter((p:any)=>p&&compare.includes(p.id)):shown).map((p:any)=><section key={p.id}>
 <Link to={'/producto/'+encodeURIComponent(p.productId||p.id)}>{p.image&&<img src={p.image} loading="lazy" alt=""/>}<b>{p.title}</b></Link>
 <p>{p.finalPrice==null?'Consultar precio':p.finalPrice.toLocaleString('es-PY')+' '+p.currency}</p>{p.stock!=null&&<small>Stock: {p.stock}</small>}
 {compare.length===2&&<p>{p.description}</p>}<button aria-pressed={compare.includes(p.id)} onClick={()=>setCompare(compare.includes(p.id)?compare.filter(id=>id!==p.id):[...compare,p.id])}>{compare.includes(p.id)?'Quitar':'Comparar'}</button></section>)}</div>{!shown.length&&compare.length<2&&<p>Sin coincidencias.</p>}</>}</section>}
 {['Reparar','Renovar'].includes(mode)&&<form key={mode} onSubmit={e=>{e.preventDefault();run(mode,null,Object.fromEntries(new FormData(e.currentTarget)))}}>
 <label>1 · Marca y modelo</label><input required value={device} onChange={e=>setDevice(e.target.value)} name="device" placeholder="Marca y modelo · sin IMEI ni claves"/>
 {device.trim()&&<>{mode==='Reparar'?<><label>2 · ¿Qué le pasa?</label><select required value={symptom} onChange={e=>setSymptom(e.target.value)} name="detail"><option value="">Elegí el síntoma</option>{repairSymptoms.map(v=><option key={v}>{v}</option>)}</select></>:<input required name="detail" placeholder="Almacenamiento y estado"/>}
 {!online&&<p>El taller todavía no recibe solicitudes en línea.</p>}<button disabled={!online||mode==="Reparar"&&!symptom}>{mode==='Reparar'?'Solicitar recepción':'Solicitar tasación'}</button></>}</form>}
 {online&&mode===list&&!busy&&!error&&!rows.length&&<p>Sin solicitudes.</p>}
 {(mode===list||!mode)&&rows.filter(o=>mode||o.kind==='Reparar'&&o.stage<8).map(o=>{
 const s=o.stage,q=o.quote,elapsed=(o.end||now)-o.received;
 const button=(a:string,label=a)=><button type="button" key={a} onClick={()=>run(a,o)}>{label}</button>;
 if(o.kind==='Renovar')return <article key={o.id}><small>Tasación · {o.id}</small><h3>{o.device}</h3>{o.detail}
 {o.offer?<p>{o.offer.final?'Oferta definitiva':'Estimación'} · {o.offer.type} · {o.offer.amount} Gs. · {o.offer.terms} {o.answer}</p>:<p>Pendiente de evaluación</p>}
 {admin&&o.answer!=='Aprobar'&&<form onSubmit={e=>{e.preventDefault();const d:any=Object.fromEntries(new FormData(e.currentTarget));run('Ofertar',o,{...d,amount:+d.amount,final:d.final==='on'})}}>
 <select name="type">{['Compra','Parte de pago','Intercambio','Reparar antes de vender'].map(t=><option key={t}>{t}</option>)}</select><input required type="number" min="0" name="amount" placeholder="Monto Gs."/><input name="note" required placeholder="Condiciones"/><label><input type="checkbox" name="final"/> Oferta definitiva</label><button>Enviar</button></form>}
 {!admin&&o.offer?.final&&!o.answer&&<>{button('Aprobar')}{button('Rechazar')}</>}</article>
 const next=['Esperar recepción','Esperar diagnóstico','Esperar presupuesto','Revisar presupuesto',o.answer==='Aprobar'?'Esperar inicio':o.answer==='Rechazar'?'Esperar revisión':'Responder presupuesto',o.timer==='wait'?'Esperar repuestos':'Ver avance','Esperar pruebas','Retirar equipo','Ver garantía'][s];
 if(!admin&&(!mode||opened!==o.id))return <button key={o.id} className="order-summary" onClick={()=>{open(o.id);setMode(list)}}><Smartphone/><b>{o.device} · {stages[s]}</b><span>{o.received?duration(Math.max(0,elapsed))+' desde recepción':'Solicitud enviada'}</span><span>{s>=7?stages[s]:q?'Entrega estimada: '+new Date(q.eta).toLocaleString():'Pendiente de diagnóstico'}</span><small>{next} →</small></button>;
 return <article key={o.id}>{!admin&&<button onClick={()=>open('')}>← Mis órdenes</button>}<small>{o.kind} · {o.id}</small><h3>{o.device} · {stages[s]}</h3>{o.detail}
 <Tracker order={o} now={now}/>{o.received&&<><b>{duration(Math.max(0,elapsed))} · </b>Desde recepción · {o.tech}
 <p>Trabajo {duration(o.work+(o.timer==='work'?now-o.since:0))} · Repuestos {duration(o.wait+(o.timer==='wait'?now-o.since:0))}</p></>}
 {q?<div>{q.diagnosis}<p>Repuestos {q.parts} + mano de obra {q.labor} = {q.parts+q.labor} Gs.</p>Garantía: {q.warranty}<p>Entrega estimada: {new Date(q.eta).toLocaleString()} · {s>=7?stages[s]:Date.parse(q.eta)<now?'Atrasado':duration(Date.parse(q.eta)-now)}</p>{o.answer&&('Respuesta: '+o.answer)} {o.question}</div>:<p>Pendiente de diagnóstico</p>}
 {o.tests&&<p>Informe de pruebas: {o.tests}</p>}
 <details><summary>Historial</summary>{o.history.map((h:any,i:number)=><p key={i}>{new Date(h.at).toLocaleString()} · {stages[h.stage]} · {h.action} {h.note}</p>)}</details>
 {!admin&&s===4&&!o.answer&&<>{button('Aprobar')}{button('Rechazar')}<form onSubmit={e=>{e.preventDefault();run('Consultar',o,Object.fromEntries(new FormData(e.currentTarget)))}}><input required name="note" placeholder="Tu pregunta"/><button>Consultar</button></form></>}
 {admin&&<>
 {[0,6].includes(s)&&<form onSubmit={e=>{e.preventDefault();run('Avanzar',o,Object.fromEntries(new FormData(e.currentTarget)))}}><input required name="note" placeholder={s?'Resultados de pruebas':'Técnico asignado'}/><button>{stages[s+1]}</button></form>}
 {[1,3,5,7].includes(s)&&button('Avanzar',s===5?'Finalizar reparación':stages[s+1])}
 {[2,3,4].includes(s)&&o.answer!=='Aprobar'&&<form onSubmit={e=>{e.preventDefault();const d:any=Object.fromEntries(new FormData(e.currentTarget));run('Cotizar',o,{...d,parts:+d.parts,labor:+d.labor,eta:new Date(d.eta).toISOString()})}}>
 <input required name="note" placeholder="Diagnóstico y repuestos"/><input required type="number" min="0" name="parts" placeholder="Repuestos Gs."/><input required type="number" min="0" name="labor" placeholder="Mano de obra Gs."/><input required name="warranty" placeholder="Garantía"/><input required type="datetime-local" name="eta"/><button>Cotizar</button></form>}
 {o.answer==='Aprobar'&&[4,5].includes(s)&&button('Iniciar')}{s===5&&<>{button('Pausar')}{button('Repuestos')}</>}
 </>}</article>})}</fieldset><p role="status">{error}</p></section>
}

function Tracker({order:o,now=0}:any){
 const eta=Date.parse(o?.quote?.eta),remaining=eta-now,span=eta-o?.received;
 const progress=span>0?Math.max(0,Math.min(1,1-remaining/span)):0;
 return <><div className="dial" style={{background:'conic-gradient(#60e4be '+progress*360+'deg,#31504a 0)'}}><div><small>TIEMPO ESTIMADO</small><b>{!o?'—':o.stage===8?'Entregado':o.stage===7?'Listo':!eta?'Pendiente':remaining<=0?'En demora':Math.ceil(remaining/60000)+' min'}</b><small>{o.stage>=7?'':!eta?'De diagnóstico':'Restante'}</small></div></div>
 <ol>{stages.slice(1).map((title,i)=>{const event=o?.history.find((h:any)=>h.stage===i+1);return <li key={title} className={event?'done':''}><i>{event&&<Check size={13}/>}</i>{title}<small>{o?.stage===i+1&&!o.end?'Actual':event?new Date(event.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):o?'Pendiente':'—'}</small></li>})}</ol></>
}