import LoadingState from '../components/LoadingState';
﻿import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { requireActiveSessionIdentity, signIdentitySessionProof } from "../utopy/ownership";
import { resolveCurrentIdentityContext } from "../utopy/identityContext";
import { mtLiveSnapshot } from "../mt/mt.liveStore";

const Login = lazy(() => import('../booking/NodeManagementLogin'));
const Wallet = lazy(() => import('../utopy/WalletPanel'));
const ORIGINS = ['https://studio.utopy.space', 'https://fundacion.utopy.live', 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5448', 'http://127.0.0.1:5448'];
export default function IdentitySessionSigner() {
  const [challenge, setChallenge] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Conectando con la aplicaci\u00f3n...');
  const [recover, setRecover] = useState(false);
  const [login, setLogin] = useState(false);
  const active = useRef<any>(null);
  const pending = useRef(false);
  const timeout = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    const ready = () => ORIGINS.forEach(origin => window.opener?.postMessage({ type: 'identity.session.ready' }, origin));
    const receive = (event: MessageEvent) => {
      if (!ORIGINS.includes(event.origin) || event.source !== window.opener) return;
      if (event.data?.type === 'identity.session.result' && pending.current && event.origin === active.current?.origin && event.data.challengeId === active.current.challengeId) {
        clearTimeout(timeout.current); pending.current = false; setBusy(false);
        if(event.data.ok){setStatus('Identidad confirmada. Volviendo a la aplicaci\u00f3n...');window.close();}
        else {setError(event.data.error || 'La aplicaci\u00f3n no pudo aceptar tu identidad.');setStatus('Volv\u00e9 a la aplicaci\u00f3n e intent\u00e1 nuevamente.');active.current=null;setChallenge(null);}
        return;
      }
      const value = event.data?.challenge;
      if (event.data?.type !== 'identity.session.challenge' || value?.audience !== new URL(event.origin).host || !/^[a-f0-9]{64}$/.test(value.nonce || '') || !/^[a-f0-9]{32}$/.test(value.challengeId || '') || !Number.isFinite(Date.parse(value.expiresAt)) || Date.parse(value.expiresAt) <= Date.now() || Date.parse(value.expiresAt) > Date.now() + 125000) return;
      if(pending.current)return;
      active.current={...value,origin:event.origin};setChallenge(active.current);setStatus('Us\u00e1 tu misma identidad para continuar.');setError('');
    };
    window.addEventListener('message', receive);ready();
    const retry=setInterval(ready,1500);
    const missing=setTimeout(()=>{if(!active.current)setError('No pudimos conectar con la aplicaci\u00f3n. Abr\u00ed Ingresar desde Studio o Fundaci\u00f3n y permit\u00ed la ventana de acceso.');},10000);
    return () => {window.removeEventListener('message', receive);clearInterval(retry);clearTimeout(missing);clearTimeout(timeout.current);pending.current=false;};
  }, []);
  const continueSession = async () => {
    const current=active.current;
    if(pending.current)return;
    if(!current){setError('Volv\u00e9 a la aplicaci\u00f3n y abr\u00ed Ingresar para conectar tu identidad.');return;}
    pending.current=true;setBusy(true);setError('');setStatus('Verificando tu identidad...');
    timeout.current=setTimeout(()=>{pending.current=false;setBusy(false);setError('La confirmaci\u00f3n tard\u00f3 demasiado. Volv\u00e9 a la aplicaci\u00f3n e intent\u00e1 nuevamente.');},20000);
    try {
      if(!window.opener || window.opener.closed)throw new Error('La ventana de la aplicaci\u00f3n se cerr\u00f3. Volv\u00e9 a abrir Ingresar.');
      if(Date.parse(current.expiresAt)<=Date.now())throw new Error('La solicitud venci\u00f3. Volv\u00e9 a la aplicaci\u00f3n e intent\u00e1 nuevamente.');
      try{await requireActiveSessionIdentity();}catch{setLogin(true);throw new Error('Ingres\u00e1 con tu celular y contrase\u00f1a para recuperar tu misma identidad.');}
      const identity=await resolveCurrentIdentityContext({allLive:mtLiveSnapshot()});
      const {origin,...payload}=current;
      const proof=await signIdentitySessionProof({kind:'identity.session.proof',...payload,actorId:identity.actorId,issuedAt:new Date().toISOString()});
      if(!pending.current || active.current!==current || Date.parse(current.expiresAt)<=Date.now())return;
      setStatus('Esperando confirmaci\u00f3n de la aplicaci\u00f3n...');
      window.opener.postMessage({type:'identity.session.proof',proof},origin);
    } catch(cause:any){clearTimeout(timeout.current);pending.current=false;setBusy(false);setError(cause?.message || 'No pudimos confirmar tu identidad.');}
  };
  return <section className="mx-auto my-12 max-w-md rounded-[32px] bg-white p-8 shadow-xl"><h1 className="text-2xl font-bold">Ingresar con tu Identidad Viva</h1><p className="my-4 text-slate-500">Una sola identidad para MS Market, Studio y Fundación UTOPY.</p><p role="status" aria-live="polite">{status}</p>{error?<p role="alert">{error}</p>:null}<button type="button" disabled={busy} onClick={()=>setLogin(!login)}>Ingresar con celular y contraseña</button>{login?<Suspense fallback={<LoadingState label="Cargando acceso..."/>}><Login entry={null} onAuthenticated={async()=>{setLogin(false);setError('');setStatus('Tu identidad está lista. Tocá Continuar.');}}/></Suspense>:null}<button type="button" disabled={busy} onClick={()=>setRecover(!recover)}>Recuperar mi identidad con un respaldo</button>{recover?<Suspense fallback={<LoadingState label="Cargando identidad..."/>}><Wallet compact/></Suspense>:null}<div className="flex gap-3"><button disabled={!challenge||busy} onClick={()=>void continueSession()} className="rounded-full bg-indigo-600 px-6 py-3 text-white">{busy?'Confirmando...':'Continuar'}</button><button onClick={()=>{pending.current=false;clearTimeout(timeout.current);window.opener?.postMessage({type:'identity.session.cancelled'},active.current?.origin||ORIGINS[0]);window.close();}} className="rounded-full border px-6 py-3">Cancelar</button></div></section>;
}
