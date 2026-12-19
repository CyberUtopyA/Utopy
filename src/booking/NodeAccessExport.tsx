import {useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {connectNodeAccess,suggestedNodeSlug} from './connectNodeAccess';
import {sharedAccessOrigin} from './accessHostConfig.mjs';
/** Compatibility name retained; activation no longer downloads operator files. */
export default function NodeAccessExport({entry}:{entry:any}){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[onlinePanel,setOnlinePanel]=useState(''),navigate=useNavigate();
 return <details className="lb-entry-help"><summary>Conectar mi nodo</summary><form onSubmit={async event=>{
  event.preventDefault();if(busy)return;const form=event.currentTarget,f=new FormData(form);setBusy(true);setNotice('');
  try{const result=await connectNodeAccess(entry,String(f.get('phone')),String(f.get('password')),String(f.get('slug')),f.get('consent')==='on');form.reset();setNotice('Tu nodo ya está conectado. Podés gestionar desde cualquier dispositivo.');const panel=new URL('/mi-espacio/n/'+encodeURIComponent(result.slug),sharedAccessOrigin);if(panel.origin!==location.origin)setOnlinePanel(panel.href);else navigate(panel.pathname,{replace:true});}
  catch(error:any){setNotice(error.message);}finally{setBusy(false);}
 }}><p>Conectá tu nodo con tu misma identidad.</p><label>Celular<input name="phone" type="tel" autoComplete="tel" required disabled={busy}/></label><label>Contraseña de tu identidad<input name="password" type="password" minLength={12} maxLength={256} required autoComplete="current-password" disabled={busy}/></label><details><summary>Mi enlace</summary><label>Dirección del nodo<input name="slug" defaultValue={suggestedNodeSlug(entry)} pattern="[a-z0-9][a-z0-9-]*" maxLength={64} required disabled={busy}/></label></details><label><input name="consent" type="checkbox" required disabled={busy}/> Autorizo conectar este nodo y conservar mi recuperación cifrada en el servidor.</label><button disabled={busy}>{busy?'Conectando…':'Conectar mi nodo'}</button></form>{notice&&<p role="status">{notice}</p>}{onlinePanel&&<a className="utopy-button" href={onlinePanel}>Abrir mi nodo online</a>}</details>;
}
