import {useState} from 'react';
import {identityAccessRequest} from './identityAccessClient';
import {changeRecoveryPassphrase} from '../utopy/ownership';
export default function NodePasswordSettings({entry}:{entry:any}){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 return <details className="lb-entry-help"><summary>Cambiar contraseña</summary><form onSubmit={async event=>{
  event.preventDefault();if(busy)return;const form=event.currentTarget,data=new FormData(form),phone=String(data.get('phone')),password=String(data.get('password')),next=String(data.get('next'));
  if(next!==data.get('confirm')){setNotice('Las contraseñas nuevas no coinciden.');return;}
  setBusy(true);setNotice('');try{await identityAccessRequest(entry,'identity.password',phone,password,{newPassword:next});form.reset();try{await changeRecoveryPassphrase(password,next);}catch{/* The server recovery remains authoritative; login can restore it again. */}setNotice('Contraseña actualizada. Usá la nueva en tu próximo ingreso.');}catch(error:any){setNotice(error.message);}finally{setBusy(false);}
 }}><label>Celular<input name="phone" type="tel" autoComplete="tel" required disabled={busy}/></label><label>Contraseña actual<input name="password" type="password" autoComplete="current-password" required disabled={busy}/></label><label>Nueva contraseña<input name="next" type="password" autoComplete="new-password" minLength={12} maxLength={256} required disabled={busy}/></label><label>Repetir nueva contraseña<input name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={256} required disabled={busy}/></label><button disabled={busy}>{busy?'Guardando…':'Guardar contraseña'}</button></form>{notice&&<p role="status">{notice}</p>}</details>;
}
