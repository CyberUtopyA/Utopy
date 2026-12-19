import { ImagePlus, Store, Wrench, Image as ImageIcon, ShoppingBag } from 'lucide-react';
import { uploadConversationReferences } from '../components/ConversationReferences';
import luaCover from '../assets/lua-hero-720.jpg';
import bassiCover from '../assets/bassi-hero-640.jpg';
import './bookingSetup.css';
import {useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {createBookingNode} from './activate';
import NodeAccessExport from './NodeAccessExport';
import {createEncryptedRecovery,getWalletStatus} from '../utopy/ownership';
import {connectNodeAccess,suggestedNodeSlug} from './connectNodeAccess';
import {sharedAccessOrigin} from './accessHostConfig.mjs';
const templates = [{"id":"brow","label":"Devora Gauto","image":""},{"id":"technical","label":"ASTECCELL","image":""},
 {id:'standard', label:'Mi propio nodo'},
 {id:'lua-inspired', label:'Estilo LUA', image:luaCover},
 {id:'bassi-editorial-salon', label:'Estilo Bassi', image:bassiCover},
 {id:'editorial', label:'Editorial'},
];

function ImageField({ label, square = false, onChange }: { label: string; square?: boolean; onChange: (file: File | null) => void }) {
 const [preview, setPreview] = useState('');
 const [file, setFile] = useState<File | null>(null);
 const [scale, setScale] = useState(1);
 const [error, setError] = useState('');
 useEffect(() => { if (!file) return; const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url); }, [file]);
 useEffect(() => {
   if (!file) return;
   let cancelled = false;
   void createImageBitmap(file).then(async bitmap => {
     try {
       const canvas = document.createElement('canvas');
       canvas.width = square ? 384 : 1080;
       canvas.height = square ? 384 : 608;
       const ratio = Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height) * scale;
       const width = bitmap.width * ratio, height = bitmap.height * ratio;
       canvas.getContext('2d')?.drawImage(bitmap, (canvas.width-width)/2, (canvas.height-height)/2, width, height);
       const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', .88));
       if (!cancelled && blob) onChange(new File([blob], square ? 'logo.webp' : 'portada.webp', { type: blob.type }));
     } finally { bitmap.close(); }
   }).catch(() => { if (!cancelled) setError('No se pudo abrir la imagen.'); });
   return () => { cancelled = true; };
 }, [file, scale, onChange, square]);
 return <div className="ub-activation-media">
   <label className={'ub-image-choice'+(square?' is-square':'')}>
     {file && preview ? <img src={preview} alt="" style={{scale}}/> : <><ImagePlus size={25}/><span>{label}</span></>}
     <input type="file" aria-label={label} accept="image/png,image/jpeg,image/webp" onChange={event => {
       const next = event.target.files?.[0]; if (!next) return;
       if (next.size > 8 * 1024 * 1024) { setError('La imagen debe pesar hasta 8 MB.'); return; }
       setError(''); setScale(1); onChange(null); setFile(next);
     }}/>
   </label>
   {file && <><label className="ub-crop">Recortar {square ? 'logo' : 'portada'}<input type="range" min="1" max="2.5" step=".05" value={scale} onChange={event => { onChange(null); setScale(+event.target.value); }}/></label><button type="button" onClick={() => { setFile(null); setError(''); onChange(null); }}>Quitar {square ? 'logo' : 'portada'}</button></>}
   {error && <p role="alert">{error}</p>}
 </div>;
}

export default function BookingSetup({entry,initialTemplate='',initialName='',initialSlug=''}:{entry?:any;initialTemplate?:string;initialName?:string;initialSlug?:string}){
 const navigate=useNavigate(),pending=useRef<any>(null),running=useRef(false);
 const [template,setTemplate]=useState(initialTemplate||'standard'),[name,setName]=useState(initialName),[phone,setPhone]=useState(''),[password,setPassword]=useState('');
 const [consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[created,setCreated]=useState<any>(null);
 const [capabilities,setCapabilities]=useState<string[]>(['booking']),[activity,setActivity]=useState(''),[logo,setLogo]=useState(''),[step,setStep]=useState(0);
 const [cover,setCover]=useState(''),[logoFile,setLogoFile]=useState<File|null>(null),[coverFile,setCoverFile]=useState<File|null>(null);
 const uploaded=useRef(new Map<File,string>());
 const lua=template==='lua-editorial-spa';
 if(entry)return <section className="utopy-card ub-form"><NodeAccessExport entry={entry}/></section>;
 const save=async()=>{if(running.current||!consent)return;running.current=true;setBusy(true);setNotice('');try{
  if(!(await getWalletStatus()).recoveryReady)await createEncryptedRecovery(password);
  async function hosted(file: File | null, url: string) {
   if (!file) return url;
   const cached=uploaded.current.get(file);
   if(cached)return cached;
   const [asset]=await uploadConversationReferences([file]);
   uploaded.current.set(file,asset.url);
   return asset.url;
  }
  const manifest=pending.current||await createBookingNode(name,lua,consent,template,{activity,logo:await hosted(logoFile,logo),cover:await hosted(coverFile,cover),capabilities});
  pending.current=manifest;setCreated(manifest);
  const node={nodeId:manifest.attrs.nodeId,slug:manifest.attrs.slug,name:manifest.attrs.nodeName,manifest};
  const connected=await connectNodeAccess(node,phone,password,initialSlug||suggestedNodeSlug(node),consent);setCreated(connected.manifest);setPassword('');setConsent(false);setNotice('Tu nodo ya está conectado. Podés ingresar con tu celular y contraseña.');
  const panel=new URL('/mi-espacio/n/'+encodeURIComponent(connected.manifest.attrs.slug),sharedAccessOrigin);
  if(panel.origin===location.origin)navigate(panel.pathname,{replace:true});
 }catch(error:any){setNotice(error.message);}finally{running.current=false;setBusy(false);}};
 return <section className="utopy-card ub-form ub-node-activation"><h2>Tu espacio vivo</h2>
 <div hidden={step!==0}>
   <div className="ub-activation-brand"><ImageField label="Añadir logo" square onChange={setLogoFile}/><div><label>Nombre del nodo<input className="utopy-input" maxLength={100} value={name} onChange={event=>setName(event.target.value)} placeholder="Tu nombre, negocio o comunidad" disabled={lua}/></label></div></div>
   <ImageField label="Añadir portada" onChange={setCoverFile}/>
   <details><summary>Usar imágenes externas</summary><label>Logo (HTTPS)<input type="url" value={logo} onChange={event=>setLogo(event.target.value)}/></label><label>Portada (HTTPS)<input type="url" value={cover} onChange={event=>setCover(event.target.value)}/></label></details>
   <fieldset><legend>Presentación</legend><div className="ub-activation-templates">{templates.map(option=><button key={option.id} type="button" aria-pressed={template===option.id} onClick={()=>setTemplate(option.id)}>{option.image?<img src={option.image} alt=""/>:<Store size={22}/>}<span>{option.label}</span></button>)}</div></fieldset>
   <button type="button" className="utopy-button" disabled={!lua&&name.trim().length<2} onClick={()=>setStep(1)}>Continuar</button>
 </div>
 {step===1?<><label>Actividad o propósito (opcional)<input maxLength={500} value={activity} onChange={event=>setActivity(event.target.value)}/></label><fieldset><legend>¿Qué querés habilitar?</legend><div className="ub-activation-templates">{[['booking','Servicios y agenda',Wrench],['content','Contenido Vivo',ImageIcon],['catalog','Productos y catálogo',ShoppingBag]].map(([id,label,icon])=>{const Icon=icon as typeof Wrench;return <button key={String(id)} type="button" aria-pressed={capabilities.includes(String(id))} onClick={()=>setCapabilities(prior=>prior.includes(String(id))?prior.filter(value=>value!==id):[...prior,String(id)])}><Icon size={22}/>{String(label)}</button>;})}</div></fieldset>
 <button type="button" className="utopy-button" onClick={()=>setStep(0)}>Volver</button><button type="button" className="utopy-button" disabled={!capabilities.length} onClick={()=>setStep(2)}>Conectar mi identidad</button></>:null}
 {step===2&&<>
 <label>Celular<input type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} disabled={busy}/></label><label>Contraseña<input type="password" minLength={12} maxLength={256} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/></label>
 <label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Administro este nodo y autorizo conectarlo con mi identidad y recuperación cifrada.</label>
 <button type="button" className="utopy-button" disabled={busy||!consent||!phone||password.length<12||!lua&&name.trim().length<2} onClick={()=>void save()}>{busy?'Conectando…':'Activar mi nodo'}</button>
 <button type="button" className="utopy-button" disabled={busy||Boolean(pending.current)} onClick={()=>setStep(1)}>Volver</button></>}
 {notice&&<p role="status">{notice}</p>}{created&&<>{new URL(sharedAccessOrigin).origin!==location.origin?<a className="utopy-button" href={new URL('/mi-espacio/n/'+encodeURIComponent(created.attrs.slug),sharedAccessOrigin).href}>Abrir mi nodo online</a>:<Link className="utopy-button" to={'/mi-espacio/n/'+encodeURIComponent(created.attrs.slug)}>Abrir mi nodo</Link>}<NodeAccessExport entry={{nodeId:created.attrs.nodeId,slug:created.attrs.slug,name:created.attrs.nodeName,manifest:created}}/></>}
 </section>;
}
