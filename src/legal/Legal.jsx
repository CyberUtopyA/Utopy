import {useState,useEffect} from 'react';
import {lastManagedNode} from '../utopy/preferredNode';
import './legal.css';

import {withContact,version} from './content.mjs';
import {LegalFooter} from './LegalFooter';
const docs=withContact(__MARKET_PUBLIC_CONTACT__);
async function call(op,input,node=lastManagedNode()){
 const signed=op==='self'||op.startsWith('admin.');
 if(signed&&!node)throw Error('Abrí primero tu nodo en Mi espacio.');
 const {bookingRequest}=await import('../booking/client');
 return bookingRequest('/api/living-booking',node||'utopy.market','legal.'+op,input,signed);
}
export default function Legal({page}){
 const [title,...sections]=docs[page], [result,set]=useState(null),[busy,wait]=useState(false);
 useEffect(()=>{document.title=title+' · UTOPY';if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView();else window.scrollTo(0,0);set(null)},[page,title]);
 async function submit(e){
  e.preventDefault();if(busy)return;
  const op=e.nativeEvent.submitter.value,data=Object.fromEntries(new FormData(e.currentTarget));
  if(op==='self')delete data.contact;
  if(data.kind==='Eliminar'&&!confirm('¿Solicitar la eliminación de tu cuenta y credenciales?'))return;
  wait(true);
  try{set(await call(op,data))}catch{set({state:'No se confirmó la operación. Revisá el contacto, tu identidad o el código. Si ya solicitaste esta acción, consultá su estado.'})}finally{wait(false)}
 }
 return <main className="ut-legal"><a href="/market"><img src="/logo.svg" width="54" alt="UTOPY · Mercado"/></a><h1>{title}</h1><small>Vigencia · {version}</small>
 <nav aria-label="Índice"><ol>{sections.map(([h],i)=><li key={h}><a href={'#s'+i}>{h}</a></li>)}{page==='eliminar-datos'&&<li><a href="#solicitud">Crear o consultar una solicitud</a></li>}</ol></nav>
 {sections.map(([h,p],i)=><section id={'s'+i} key={h}><h2>{h}</h2><p>{p}</p></section>)}
 {page==='eliminar-datos'?<>
 <form id="solicitud" onSubmit={submit}><h2>Nueva solicitud</h2><label>Acción<select name="kind">{['Eliminar','Meta','WhatsApp','Revocar','Acceso','Rectificar','Consulta'].map(k=><option key={k} value={k}>{({Eliminar:'Eliminar mi cuenta',Meta:'Desvincular Meta y eliminar sus datos',WhatsApp:'Desvincular WhatsApp',Revocar:'Revocar consentimientos',Acceso:'Acceder a mis datos',Rectificar:'Rectificar mis datos',Consulta:'Solicitar contacto'})[k]}</option>)}</select></label>
 <button disabled={busy} value="self" formNoValidate>Firmar con Identidad Viva</button>
 <label>Sin sesión · correo o teléfono con + y país<input name="contact" required maxLength={160}/></label><button disabled={busy} value="open">Solicitar verificación</button></form>
 <div role="status">{result&&<p><strong>{result.state}</strong>{result.code&&<> · Guardá tu código de seguimiento:<br/><code>{result.code}</code></>}{result.events?.map((v,i)=><small key={i}><br/>{new Date(v.at).toLocaleString()} · {v.event}</small>)}</p>}</div>
 <form onSubmit={submit}><h2>Seguimiento</h2><label>Código de seguimiento<input required name="code" autoComplete="off"/></label><button disabled={busy} value="status">Consultar estado</button><label>Código recibido por correo o teléfono<input name="otp" autoComplete="one-time-code"/></label><button disabled={busy} value="verify">Verificar titularidad</button></form></>:<a href="/eliminar-datos">Contactar a UTOPY y ejercer mis derechos →</a>}
 <LegalFooter/></main>
}
export function LegalAdmin({node}){
 const [rows,set]=useState([]),[msg,notify]=useState('');
 async function run(action,id,nodeId){
  if(action==='process'&&!confirm('¿Verificaste titularidad, alcance, conservación y autorización? La eliminación de credenciales firmada es irreversible.'))return;
  if(action==='done'&&!confirm('¿Confirmás que la operación se completó y se informó al titular?'))return;
  try{
   const reasons=['Sin conservación','Obligación fiscal o contable','Reclamo o transacción pendiente','Investigación de fraude'];
   let reason=reasons[0];
   if(action==='done'&&!nodeId){
    const index=prompt(reasons.map((v,i)=>i+' · '+v).join('\n'));
    if(index===null||!/^[0-3]$/.test(index))return;
    reason=reasons[Number(index)];
   }
   const r=await call('admin.'+action,{id:id||'',node:nodeId||'',confirm:true,retained:reason!==reasons[0],reason},node);
   notify(r.otp?'Enviar únicamente al contacto registrado (15 min): '+r.otp:r.state||'Solicitudes: '+r.rows.length);
   set(r.rows||(await call('admin.list',{},node)).rows);
  }catch{notify('Operación no autorizada o no disponible.')}
 }
 return <details><summary>Privacidad y consentimientos</summary><LegalFooter/><p>Documentos · {version}</p><button onClick={()=>run('list')}>Consultar solicitudes</button><p role="status">{msg}</p>
 {rows.map(r=><section key={r.id}><h3>{r.kind} · {r.state}</h3>{r.contact}
 {r.events.map((e,i)=><p key={i}>{new Date(e.at).toLocaleString()} · {e.event}</p>)}
 {r.state==='Pendiente de verificación'&&<button onClick={()=>run('challenge',r.id)}>Generar código para entregar al titular</button>}
 {['Verificada','Contacto verificado'].includes(r.state)&&<button onClick={()=>run('process',r.id)}>Procesar solicitud</button>}
 {r.nodes.map(n=><p key={n.node}>{n.node} · {n.state} {n.state==='Pendiente'&&<button onClick={()=>run('done',r.id,n.node)}>Registrar respuesta</button>}</p>)}
 {r.state.startsWith('En revisión')&&<button onClick={()=>run('done',r.id)}>Confirmar cierre</button>}</section>)}</details>
}
