import {useState,useEffect} from 'react';
import {lastManagedNode} from '../utopy/preferredNode';
import './legal.css';

const version='29 de diciembre de 2026 · v1';
const docs={
 privacidad:['Política de privacidad',
 ['Responsable y contacto','UTOPY gestiona MS Market y los servicios centrales de Identidad Viva. Cada comercio, profesional o causa decide cómo trata los datos que recibe para atenderte. Para contactar al equipo central, usá el formulario de derechos al pie de esta página. Indicá el canal asociado a tu cuenta, sin adjuntar contraseñas ni comprobantes.'],
 ['Qué información usamos','Según lo que hagas, podemos tratar nombre, teléfono, correo, identificadores de Identidad Viva, claves públicas, dispositivos, permisos y registros de acceso. Sirven para reconocer tu cuenta, verificar autorizaciones, recuperar el acceso y prevenir fraude.'],
 ['Operaciones y comunicaciones','Los nodos que elegís reciben los datos necesarios para pedidos, reservas, entregas, suscripciones, donaciones o reclamos. Mensajes, archivos y comprobantes pueden contener datos de contacto y referencias de pago. Evitá enviar datos de terceros o información bancaria innecesaria.'],
 ['Meta, WhatsApp y otros proveedores','Cuando elegís estos canales, Meta y el proveedor correspondiente pueden procesar el número, identificadores, contenido, adjuntos y estados de entrega, incluso fuera de Paraguay. Los proveedores de alojamiento, pagos y mensajería aplican también sus políticas. Aceptar una operación no autoriza publicidad. Podés retirar tu consentimiento para comunicaciones opcionales sin cancelar pedidos ni impedir avisos necesarios.'],
 ['Almacenamiento y protección','La información se distribuye entre tu dispositivo, los servidores de UTOPY y los nodos que intervienen. Usamos permisos y verificaciones de identidad para limitar el acceso. Conservamos los datos mientras sean necesarios para el servicio y, después, solo cuando corresponda por obligaciones legales, auditorías, controversias o prevención de fraude. Las copias de respaldo pueden persistir hasta su rotación.'],
 ['Cookies y almacenamiento local','El navegador puede guardar sesiones, preferencias, información de identidad y recursos en caché. Podés borrarlos en sus ajustes; podrías perder el acceso desde ese dispositivo. Borrar el navegador no elimina tu cuenta del servidor.'],
 ['Tus derechos','Podés solicitar acceso, rectificación, eliminación o revocación. Verificamos la titularidad antes de actuar y comunicamos el resultado mediante el código de seguimiento. Los nodos independientes pueden requerir una gestión adicional.']],
 terminos:['Términos y condiciones',
 ['Quién presta cada servicio','UTOPY administra la plataforma, Identidad Viva y la comunicación entre nodos. Cada nodo independiente responde por su oferta, precios, disponibilidad, habilitaciones, entrega, garantías y atención. Si UTOPY figura como proveedor directo, responde por esa prestación.'],
 ['Identidad Viva y uso permitido','Usá información propia y mantené bajo tu control las claves y dispositivos. Informá accesos indebidos. No suplantes identidades, eludas permisos, difundas contenido ilícito ni uses Comunicación Viva para acosar o enviar mensajes no solicitados.'],
 ['Productos, servicios y suscripciones','Antes de confirmar, revisá proveedor, precio total, moneda, entrega, duración, renovación y forma de cancelar. Solo corresponde cobrar lo aceptado. Guardá la constancia de cada transacción. Presentar un comprobante no equivale a confirmar un pago.'],
 ['Cancelaciones y reclamos','Contactá al proveedor desde el nodo de la operación con su referencia. Para problemas de plataforma usá el formulario de contacto. Cancelar una suscripción no elimina obligaciones ya devengadas. Las condiciones particulares no reducen derechos irrenunciables del consumidor.'],
 ['Fundación UTOPY y causas solidarias','Revisá el organizador, destino del aporte y bases de cada causa. Una donación no implica un premio. Rifas, sorteos y otras actividades reguladas requieren las autorizaciones correspondientes y el cumplimiento de restricciones de edad y territorio.'],
 ['Contenido y responsabilidad','Los derechos sobre marcas, software y publicaciones pertenecen a sus titulares. Publicá solo material que estés autorizado a usar. Cada parte responde por sus actos y obligaciones; la intermediación no excluye responsabilidades legales de UTOPY.'],
 ['Ley y jurisdicción','Se aplica la legislación paraguaya, incluidas las normas de consumo y comercio electrónico que correspondan. Las controversias se someten a las autoridades y tribunales competentes, sin excluir fueros ni garantías obligatorias.']],
 'eliminar-datos':['Eliminar mis datos de UTOPY',
 ['Cómo solicitarlo','Elegí una acción. Con Identidad Viva, usá el dispositivo vinculado a tu nodo. Sin sesión, ingresá el correo o teléfono internacional asociado. El equipo debe enviarte un código por ese canal. Guardá el código de seguimiento por separado: no lo compartas.'],
 ['Datos de Meta y WhatsApp','Para retirar datos recibidos de Meta, elegí Meta. Para desvincular WhatsApp, elegí WhatsApp. Podés además quitar la aplicación en la configuración de aplicaciones y sitios web de Meta o bloquear el contacto en WhatsApp. Esto no borra las copias de otros destinatarios.'],
 ['Qué se elimina','Eliminar incluye las credenciales de acceso. No podrás recuperarlas con esa contraseña. Revisamos los datos de cada nodo y las obligaciones de conservación antes del cierre. Las transacciones, comprobantes o registros necesarios para cumplir la ley o investigar fraude pueden quedar restringidos en lugar de borrarse.']]
};
export function LegalFooter(){return <footer className="legal-links"><a href="/privacidad">Privacidad</a><a href="/terminos">Términos</a><a href="/eliminar-datos">Eliminar mis datos</a></footer>}
async function call(op,input,node=lastManagedNode()){
 const signed=op==='self'||op.startsWith('admin.');
 if(signed&&!node)throw Error('Abrí primero tu nodo en Mi espacio.');
 const {bookingRequest}=await import('../booking/client');
 return bookingRequest('/api/living-booking',node||'utopy.market','legal.'+op,input,signed);
}
export default function Legal({page}){
 const [title,...sections]=docs[page], [result,set]=useState(null),[busy,wait]=useState(false);
 useEffect(()=>{document.title=title+' · UTOPY';window.scrollTo(0,0);set(null)},[page,title]);
 async function submit(e){
  e.preventDefault();if(busy)return;
  const op=e.nativeEvent.submitter.value,data=Object.fromEntries(new FormData(e.currentTarget));
  if(op==='self')delete data.contact;
  if(data.kind==='Eliminar'&&!confirm('¿Solicitar la eliminación de tu cuenta y credenciales?'))return;
  wait(true);
  try{set(await call(op,data))}catch{set({state:'No se confirmó la operación. Revisá el contacto, tu identidad o el código. Si ya solicitaste esta acción, consultá su estado.'})}finally{wait(false)}
 }
 return <main className="ut-legal"><a href="/market"><img src="/logo.svg" width="54" alt="UTOPY · Mercado"/></a><h1>{title}</h1><small>Actualización · {version}</small>
 {sections.map(([h,p])=><section key={h}><h2>{h}</h2><p>{p}</p></section>)}
 {page==='eliminar-datos'?<>
 <form onSubmit={submit}><h2>Nueva solicitud</h2><label>Acción<select name="kind">{['Eliminar','Meta','WhatsApp','Revocar','Acceso','Rectificar','Consulta'].map(k=><option key={k} value={k}>{({Eliminar:'Eliminar mi cuenta',Meta:'Desvincular Meta y eliminar sus datos',WhatsApp:'Desvincular WhatsApp',Revocar:'Revocar consentimientos',Acceso:'Acceder a mis datos',Rectificar:'Rectificar mis datos',Consulta:'Solicitar contacto'})[k]}</option>)}</select></label>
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
