import {LegalFooter} from '../legal/LegalFooter';
import LoadingState from '../components/LoadingState';
import {lazy,Suspense,useRef,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {Eye,EyeOff} from 'lucide-react';
import {rememberNodeHome} from '../utopy/preferredNode';
import {recoverNodeIdentity,registerInvitedAccess,recoverPersonalIdentity} from './identityAccessClient';
import {businessAccess,businessRegistry} from '../utopy/businessWorkspace';
import {mtLiveSnapshot} from '../mt/mt.liveStore';
import {fetchRemoteNode,refreshRemoteAdmin} from './adminClient';
import {sharedAccessOrigin} from './accessHostConfig.mjs';
import {nodePanelPath} from '../utopy/nodePanelRoute.mjs';
import '../components/interactiveFields.css';
const Signup=lazy(()=>import('../components/SimpleIdentitySignup'));
/** Existing identity recovery + current node permission, never creation or a grant. */
export default function NodeManagementLogin({entry,slug='',onAuthenticated}:{entry:any;slug?:string;onAuthenticated?:(target:any)=>void|Promise<void>}){
 const [phone,setPhone]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const lock=useRef(false),navigate=useNavigate();
 const [showPassword,setShowPassword]=useState(false),[creating,setCreating]=useState(false);
 const onlinePanel=new URL(slug?nodePanelPath(slug):'/mi-espacio',sharedAccessOrigin).href;
 const isLocal=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
 if(creating)return <Suspense fallback={<LoadingState label="Abriendo identidad..."/>}><Signup onRegistered={async()=>{if(onAuthenticated)await onAuthenticated(null);else window.location.assign('/mi-espacio');}}/><button type="button" onClick={()=>setCreating(false)}>Ya tengo una identidad: ingresar</button></Suspense>;
 return <section className="ui-identity-flow uif-simple nt-login"><header><small>UTOPY</small><h2>{onAuthenticated?'Ingresar con mi identidad':location.pathname==='/mi-espacio'?'Ingresar a Mi espacio':'Ingresar a mi negocio'}</h2><p>Ingresá con tu celular y contraseña para abrir tu gestión.</p></header><form onSubmit={async event=>{
  event.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setNotice('');
  try{
   if(onAuthenticated||!entry&&!slug&&location.pathname==='/mi-espacio'){await recoverPersonalIdentity(phone,password);setPassword('');if(onAuthenticated)await onAuthenticated(null);else window.location.assign('/mi-espacio');return;}
   const segments=location.pathname.split('/').filter(Boolean),link=slug||(segments[0]==='mi-espacio'?(segments[1]==='n'?segments[2]:''):segments[0]==='n'?segments[1]:'');
   const candidates=entry?[entry]:await businessRegistry(mtLiveSnapshot());
   for(const candidate of candidates){if(link&&candidate.manifest.attrs.slug!==link&&candidate.nodeId!==link)continue;let accepted=false;try{await refreshRemoteAdmin(candidate,true);accepted=!!await businessAccess(candidate,mtLiveSnapshot());}catch{}if(accepted){const context=await businessAccess(candidate,mtLiveSnapshot());if(context?.ownerDid!==candidate.manifest.meta.ownership.ownerDid)await registerInvitedAccess(candidate,phone,password);break;}}
   const target=await recoverNodeIdentity(link?null:entry,phone,password,link);setPassword('');
   await fetchRemoteNode(target.nodeId);const current=(await businessRegistry(mtLiveSnapshot())).find(node=>node.nodeId===target.nodeId);
   if(!current||!await businessAccess(current,mtLiveSnapshot()))throw Error('La cuenta no tiene un permiso vigente para gestionar este nodo.');
   await rememberNodeHome(target.manifest);navigate(nodePanelPath(target.manifest.attrs.slug||target.nodeId),{replace:true});
  }catch(error:any){setNotice(error?.name==='TimeoutError'?'El servidor tardó demasiado. Podés intentar otra vez.':error.message||'No pudimos ingresar. Intentá nuevamente.');}
  finally{lock.current=false;setBusy(false);}
 }}><label>Celular<input type="tel" inputMode="tel" required autoComplete="tel" placeholder="+595…" maxLength={30} disabled={busy} value={phone} onChange={event=>setPhone(event.target.value)}/></label><label>Contraseña<span className="uif-password"><input type={showPassword?"text":"password"} required autoComplete="current-password" maxLength={256} disabled={busy} value={password} onChange={event=>setPassword(event.target.value)}/><button type="button" aria-label={showPassword?"Ocultar contraseña":"Mostrar contraseña"} aria-pressed={showPassword} onClick={()=>setShowPassword(value=>!value)}>{showPassword?<EyeOff size={20}/>:<Eye size={20}/>}</button></span></label><button className="uif-save-backup" disabled={busy}>{busy?'Ingresando…':'Ingresar'}</button></form>{notice&&<p role="status">{notice}</p>}{isLocal&&<a className="uif-save-backup" href={onlinePanel}>Abrir panel online</a>}<p>Podés ingresar desde cualquier dispositivo.</p><button type="button" disabled={busy} onClick={()=>setCreating(true)}>Crear mi Identidad Viva</button><LegalFooter/></section>;
}
