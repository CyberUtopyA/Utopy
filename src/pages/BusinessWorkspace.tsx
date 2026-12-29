import {LegalAdmin} from '../legal/Legal';
import {serviceSpaces} from '../booking/presentationTemplates.mjs';
import LoadingState from '../components/LoadingState';
import {requestLivingNeed} from '../utopy/needJourney';
import {useLivingSpaceNavigation} from '../utopy/livingSpaceNavigation';
import ProductionIntent from '../components/ProductionIntent';
import ExpansionVivaAccess from '../components/ExpansionVivaAccess';
import {rememberNodeHome,lastManagedNode,rememberManagedNode} from '../utopy/preferredNode';
import '../components/tuEspacio.css';
import ManagementSidebar from '../components/ManagementSidebar';
import NodeNavigation from '../components/NodeNavigation';
import NodeRafflePanel from '../components/NodeRafflePanel';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import { mtLiveSnapshot, mtLiveSubscribe, mtLiveSetAccessContext } from '../mt/mt.liveStore';
import { acquireLiveSymbiosis } from '../utopy/liveSymbiosis.singleton';
import { BUSINESS_CONFIGURATIONS, isCommercialWorkspaceEntry, searchBusinessEcosystem, businessAccess, businessPath, businessRegistry, belongsToBusiness, explicitPublic, validBusinessGrant, type BusinessEntry } from '../utopy/businessWorkspace';
import { publishAuthorizedDV, verifyAuthorizedDV } from '../utopy/authorizedPublish';
import { buildNodeAuthorizationDV, buildNodeAuthorizationRevokedDV, resolveCurrentIdentityContext, deriveActorIdForOwnerDid, type CurrentIdentityContext } from '../utopy/identityContext';
import { resolveLivingIdentity } from '../social/liveProfile';
import {refreshRemoteAdmin,fetchRemoteNodeBySlug,fetchRemoteNode} from '../booking/adminClient';
import {findBusinessEntry} from '../utopy/businessWorkspace';
import { projectUniversalProduct, formatUniversalMoney } from '../mt/universalProduct';
import bassiLogo from '../assets/bassi-logo-display.png';
import '../components/businessWorkspace.css';
import SpaceLauncher from '../components/SpaceLauncher';
import {hasMobility} from '../mobility/client';
import {profileHandleForIdentity} from '../mt/productRoute';
import { Package2, Coins, Megaphone, Boxes, ArrowLeft, ArrowUpRight, Fingerprint, Network, Plus, Search, ShieldCheck, Sparkles, Store, X } from 'lucide-react';
const ProductionPanel=lazy(()=>import('./ProducirPanel'));
const productionTools=[
 {id:'producto',label:'Producto',icon:Package2},
 {id:'oferta',label:'Oferta',icon:Coins},
 {id:'necesidad',label:'Necesidad',icon:Megaphone},
 {id:'produccion',label:'Producción',icon:Boxes},
] as const;
const Composer=lazy(()=>import('../social/LiveNetworkPanel'));
const LivingCollaboration=lazy(()=>import('../components/LivingCollaboration'));
const NodeContentManager = lazy(()=>import('../media/NodeContentManager'));
const NodeMediaFeed = lazy(()=>import('../media/NodeMediaFeed'));
const LivingNeedJourney=lazy(()=>import("../components/LivingNeedJourney"));
const Queue = lazy(() => import('../mt/ProducerQueuePanel'));
const Automation = lazy(() => import('../components/LivingAutomationPanel'));
const Wallet = lazy(() => import('../utopy/WalletPanel'));
const NodeLivingInterface = lazy(() => import('../components/NodeLivingInterface'));
const AvailabilityControl = lazy(() => import('../components/CapabilityAvailabilityControl'));
const BookingExperience = lazy(() => import('../booking/BookingExperience'));
const BookingSetup = lazy(() => import('../booking/BookingSetup'));
const NodeAccessConnect = lazy(() => import('../booking/NodeAccessExport'));
const NodeManagementLogin = lazy(() => import('../booking/NodeManagementLogin'));
const NodeAdminDelegation = lazy(() => import('../components/NodeAdminDelegation'));
const ProfileQuickView = lazy(() => import('../components/LivingProfileQuickView'));
const BookingDataExport = lazy(()=>import('../booking/BookingDataExport'));
const NodeLocationSettings=lazy(()=>import('../components/NodeLocationSettings'));
const MobilityPanel=lazy(()=>import('../components/MobilityPanel'));
const Communication=lazy(()=>import('../components/CommunicationViva'));
const Conversations=lazy(()=>import('../components/GlobalConversationsModal'));

const isBassi = (entry: BusinessEntry) => entry.slug.toLowerCase() === 'bassi';
function workspaceLogo(entry: BusinessEntry) {
  const {attrs} = entry.manifest;
  return isBassi(entry) ? bassiLogo : attrs.booking?.presentation?.logo || attrs.logo;
}

export default function BusinessWorkspace({ manage: requestedManage = false, embedded = false, onClose,onProfile,onProfileMode,onValue,initialIntent='',renderPublication,catalogStatus,active=true }: { manage?: boolean; embedded?: boolean;catalogStatus?:string;initialIntent?:string;renderPublication?:(actor:any,text:string,onDraft:(text:string)=>void)=>ReactNode; onClose?: () => void;onProfile?:()=>void;onProfileMode?:(mode:"public"|"resume"|"work"|"private")=>void;onValue?:()=>void;active?:boolean }) {
  const [nodeAccountRequest,setNodeAccountRequest]=useState(0);
  const [identityOpen,setIdentityOpen]=useState(false);
  const [producing,setProducing]=useState(false),[productionText,setProductionText]=useState(''),[productionContext,setProductionContext]=useState<string|null>(null);
  const [collaborating,setCollaborating]=useState(false),[nodeTask,setNodeTask]=useState(''),[lastNode,setLastNode]=useState('');
  useEffect(()=>{setLastNode(lastManagedNode());},[]);
  const { slug: routeSlug } = useParams();
  const navigate=useNavigate(),location=useLocation();
  const openSpace=(path:string)=>{onClose?.();navigate(path,{state:{returnTo:location.pathname+location.search,scrollY:window.scrollY}});};
  const [embeddedSlug,setEmbeddedSlug] = useState('');
  const slug = embedded ? embeddedSlug : routeSlug;
  useEffect(()=>{if(slug)void fetchRemoteNodeBySlug(slug).catch(()=>fetchRemoteNode(slug)).catch(()=>{});},[slug]);
  const manage = embedded ? Boolean(embeddedSlug) : requestedManage;
  const [allLive,setAllLive] = useState<any[]>(mtLiveSnapshot);
  const [registry,setRegistry] = useState<BusinessEntry[]>([]);
  const [identity,setIdentity] = useState<CurrentIdentityContext|null>(null);
  const [records,setRecords] = useState<any[]>([]);
  const [checking,setChecking] = useState(true);
  const [verifiedBoundary,setVerifiedBoundary]=useState('');
  const [notice,setNotice] = useState('');
  const [section,setSection] = useState('Hoy');
  const [automation,setAutomation] = useState(false);
  const [conversationOpen,setConversationOpen]=useState(false);
  const [ecosystemQuery,setEcosystemQuery] = useState('');
  const [busy,setBusy] = useState(false);
  const running = useRef(false);
  const openedContext = useRef<string | null>(null);
  const [accessClock,setAccessClock] = useState(0);
  const checkedSource = useRef<any>(null);
  const checkedRoute = useRef('');
  const checkedSecurity=useRef('');
  const [subject,setSubject] = useState('');
  const [role,setRole] = useState('worker');
  const [until,setUntil] = useState('');
  const [grantConsent,setGrantConsent] = useState(false);
  const [managed,setManaged] = useState<BusinessEntry[]>([]);
  const [viewer,setViewer]=useState<CurrentIdentityContext|null>(null);
  const [personalNavigation,updatePersonalNavigation]=useLivingSpaceNavigation(viewer?.actorId||'');
  const [profileOpen,setProfileOpen]=useState(false),[profileMode,setProfileMode]=useState<'public'|'resume'|'work'|'private'|undefined>();
  const ownProfile=viewer?resolveLivingIdentity(viewer.actorId,allLive):null;
  useEffect(()=>{let active=true,request=0;const refresh=()=>{const ticket=++request;setViewer(null);setIdentity(null);setRecords([]);setVerifiedBoundary('');setProfileOpen(false);setManaged([]);setAccessClock(value=>value+1);void resolveCurrentIdentityContext({allLive:mtLiveSnapshot()}).then(value=>{if(active&&ticket===request)setViewer(value);}).catch(()=>{});};refresh();window.addEventListener('utopy.wallet.changed',refresh);return()=>{active=false;++request;window.removeEventListener('utopy.wallet.changed',refresh);};},[]);
  const [spacesOpen,setSpacesOpen] = useState(false);
  const [productionTool,setProductionTool]=useState<typeof productionTools[number]['id']|null>(null);
  const [spacesView,setSpacesView] = useState<'find'|'create'|'prepare'>('create');
  const [searchMode,setSearchMode]=useState<'find'|'supply'|'collaborate'|'nodes'>('find');
  const [spacesQuery,setSpacesQuery] = useState('');
  const spacesDialog=useRef<HTMLElement>(null);
  const visibleSpaces=spacesQuery.trim()?searchBusinessEcosystem(registry,spacesQuery):managed;
  const orderedManaged=[...managed].sort((a,b)=>Number(b.nodeId===lastNode)-Number(a.nodeId===lastNode));
  const openManaged=(item:BusinessEntry)=>{rememberManagedNode(item.nodeId);setLastNode(item.nodeId);void rememberNodeHome(item.manifest);if(embedded)setEmbeddedSlug(item.slug);else openSpace(businessPath(item,true));};
  const chooseIntent=(id:string,text='')=>{if(text)updatePersonalNavigation({query:text});if(id==='find'){setSpacesView('find');setSpacesOpen(true);return;}if(id==='communication'){setConversationOpen(true);return;}if(id==='product'){setProductionText(text||initialIntent||personalNavigation.query);setProductionContext('');setProducing(true);setSpacesOpen(false);return;}if(id==='collect'){if(onValue)onValue();else openSpace('/market?account=1&space=value');return;}if(id==='resume'||id==='service'){if(onProfileMode)onProfileMode(id==='resume'?'resume':'work');else{setProfileMode(id==='resume'?'resume':'work');setProfileOpen(true);}return;}if(id==='collaborate'){setSpacesOpen(false);setProducing(false);setCollaborating(true);return;}if(id==='node'){setSpacesView('prepare');setSpacesOpen(true);return;}setNodeTask(id);setSearchMode('nodes');setSpacesView('find');setSpacesOpen(true);};
  useEffect(()=>{const task=new URLSearchParams(location.search).get('task');if(!slug&&task&&['product','service','content','schedule','collaborate','resume','node','collect','find','communication'].includes(task))chooseIntent(task);},[location.search,slug]);
  const entry = findBusinessEntry(registry,slug);
  const config = entry?.configuration ? BUSINESS_CONFIGURATIONS[entry.configuration] : null;
  const hasBooking=Boolean(entry?.manifest.attrs?.booking)||Boolean(entry?.manifest.attrs?.capabilities?.some((c:any)=>(typeof c==='string'?c:c.id)==='living-booking'));
  const focusedSection=nodeTask==='content'?'Contenido':nodeTask==='schedule'?'Horarios':'Centro';
  const ecosystemMatches = searchBusinessEcosystem(registry,ecosystemQuery);
  useEffect(()=>{if(!active)return;let alive=true;const refresh=()=>{if(!alive||document.visibilityState==='hidden')return;for(const item of registry)if(!slug||item.nodeId===entry?.nodeId)void refreshRemoteAdmin(item).catch(()=>{});};const timer=window.setInterval(refresh,120000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{alive=false;window.clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};},[registry,slug,entry?.nodeId,active]);
  useEffect(()=>{if(hasBooking&&identity)setSection(focusedSection);},[slug,identity?.actorId,hasBooking,focusedSection]);
  const priorSpaceSlug=useRef(slug);
  useEffect(()=>{if(priorSpaceSlug.current===slug)return;priorSpaceSlug.current=slug;setSpacesOpen(false);setSpacesQuery('');},[slug]);

  useEffect(() => { if(!active)return;setAllLive(mtLiveSnapshot());const release = acquireLiveSymbiosis(); const stop = mtLiveSubscribe(setAllLive); return () => { stop(); release(); }; },[active]);
  useEffect(() => {
    if (!manage || !entry || !identity) return;
    const now = Date.now();
    const deadlines = identity.authorizations.filter(grant=>grant.nodeId===entry.nodeId).map(grant=>new Date(grant.validUntil || '').getTime());
    if (entry.manifest.meta?.ttl_ms) deadlines.push(new Date(entry.manifest.meta.updatedAt || entry.manifest.meta.ts).getTime()+Number(entry.manifest.meta.ttl_ms));
    const next = Math.min(...deadlines.filter(value=>Number.isFinite(value) && value>now));
    if (!Number.isFinite(next)) return;
    const timer=window.setTimeout(()=>setAccessClock(value=>value+1),Math.min(next-now+1,2_147_483_647));
    return ()=>window.clearTimeout(timer);
  },[manage,entry,identity]);
  useEffect(() => {
    if(!active){setChecking(true);return;}
    let current = true;
    const routeKey = `${slug || ''}:${manage}`;
    const security=allLive.filter(dv=>/authorization|identity\.link/.test(String(dv.kind))||/node\.manifest$/.test(String(dv.kind))&&(!slug||dv.attrs?.slug===slug||dv.attrs?.nodeId===slug||dv.attrs?.nodeId===entry?.nodeId)).map(dv=>[dv.id,dv.meta?.version,dv.meta?.updatedAt,dv.meta?.ownership?.signature]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])));
    const securityKey=JSON.stringify([security,accessClock]);
    if (checkedSource.current !== allLive || checkedRoute.current !== routeKey || checkedSecurity.current !== securityKey) {
      if(checkedRoute.current!==routeKey||checkedSecurity.current!==securityKey)setChecking(true);
      checkedSecurity.current=securityKey;
      // Keep task state mounted during background verification; hide it until verified.
      // A route/identity boundary still discards its prior projection immediately.
      if(checkedRoute.current !== routeKey){setIdentity(null);setRecords([]);setManaged([]);}
      checkedSource.current=allLive; checkedRoute.current=routeKey;
    }
    void (async () => {
      const entries = (await businessRegistry(allLive)).filter(isCommercialWorkspaceEntry);
      await Promise.all(entries.filter(item=>!slug||item.manifest.attrs.slug===slug||item.nodeId===slug).map(item=>refreshRemoteAdmin(item).catch(()=>{})));
      const currentLive=mtLiveSnapshot();
      const selected = findBusinessEntry(entries,slug);
      const context = selected && manage ? await businessAccess(selected,currentLive) : null;
      const allowed = !slug ? (await Promise.all(entries.map(async item => {try{return await businessAccess(item,currentLive) ? item : null;}catch{return null;}}))).filter(Boolean) as BusinessEntry[] : [];
      const privateRecords = context && selected ? (await Promise.all(allLive.filter(dv => belongsToBusiness(dv,selected.nodeId)).map(async dv => {
        const scopes = dv.meta?.scopes || [];
        const participants = dv.attrs?.participants || [];
        const canRead = explicitPublic(dv) || (scopes.includes('private') ? dv.attrs?.actorId === context.actorId : participants.includes(context.actorId) || participants.includes(selected.nodeId));
        if (!canRead) return null;
        let result;try{result=await verifyAuthorizedDV(dv,allLive);}catch{return null;}
        return result.accepted && result.proof === 'verified' ? dv : null;
      }))).filter(Boolean) : [];
      if (current) {
        setRegistry(entries); setIdentity(context); setManaged(allowed); setRecords(privateRecords);
        if (context && selected) { openedContext.current=context.actorId; mtLiveSetAccessContext({actorId:context.actorId,nodeId:selected.nodeId}); }
        else if (openedContext.current) { const actorId=openedContext.current; openedContext.current=null; mtLiveSetAccessContext({actorId}); }
      }
    })().catch(() => { if (current) {
      setIdentity(null); setRecords([]); setManaged([]); setRegistry([]);
      if (openedContext.current) { const actorId=openedContext.current; openedContext.current=null; mtLiveSetAccessContext({actorId}); }
      setNotice('No pudimos verificar el acceso. No se habilitaron operaciones.');
    } }).finally(() => { if (current) {setChecking(false);setVerifiedBoundary(routeKey);} });
    return () => { current = false; };
  },[allLive,slug,manage,accessClock,active]);
  useEffect(() => {
    return () => { if (openedContext.current) { const actorId=openedContext.current; openedContext.current=null; mtLiveSetAccessContext({actorId}); } };
  },[slug,manage]);
  useEffect(() => { setAutomation(false); setSection(focusedSection); setSubject(''); setGrantConsent(false); },[slug]);

  const perform = async (operation: () => Promise<void>) => {
    if (running.current) return;
    running.current = true; setBusy(true); setNotice('');
    try { await operation(); } catch(error: any) { setNotice(error?.message || 'No pudimos completar esta acción.'); }
    finally { running.current = false; setBusy(false); }
  };
  const requestAccess=(item:BusinessEntry)=>perform(async()=>{if(!window.confirm('Enviar una solicitud de acceso al responsable de este nodo?'))return;const owner=await deriveActorIdForOwnerDid(item.manifest.meta.ownership.ownerDid);await requestLivingNeed({text:'Solicito acceso para administrar '+item.name,participants:[owner],type:'general',originRef:item.nodeId,destinationRef:''});setNotice('Solicitud firmada para el responsable. Solo su invitacion aceptada puede conceder administracion.');});
  const membership = (revoke?: any) => perform(async () => {
    if (!entry || !grantConsent) throw Error('Revisá y confirmá la autorización.');
    const current = await businessAccess(entry,mtLiveSnapshot(),'node.authorization');
    if (!current || entry.manifest.meta?.ownership?.ownerDid !== current.ownerDid) throw Error('Solo la identidad controladora puede administrar estos permisos.');
    if (current.wallet.custody !== 'device') throw Error('Una identidad temporal no puede emitir permisos de negocio.');
    if (!revoke && (!/^actor:utopy:[a-z0-9]+$/i.test(subject) || !until || new Date(until).getTime() <= Date.now())) throw Error('Indicá una identidad UTOPY y un vencimiento futuro.');
    // Initial delegation is intentionally read-only; a role label does not grant execution.
    const dv = revoke ? buildNodeAuthorizationRevokedDV({authorizationId:revoke.id,actorId:revoke.attrs.actorId,nodeId:entry.nodeId}) : buildNodeAuthorizationDV({actorId:subject,nodeId:entry.nodeId,roles:[role],allowedActions:['node.workspace.read'],validUntil:new Date(until).toISOString(),issuedByActorId:current.actorId});
    await publishAuthorizedDV({dv,allLive:mtLiveSnapshot(),actingAsNodeId:entry.nodeId,targetNodeId:entry.nodeId,action:dv.kind,requiredAuthority:entry.nodeId,sensitivity:'sensitive',localOnly:true});
    setSubject(''); setGrantConsent(false); setNotice('Permiso firmado localmente. No implica entrega a otro dispositivo ni confirmación del receptor.');
  });

  const presentation=serviceSpaces.find(space=>space.slug===slug);
  const publicRecords = entry ? allLive.filter(dv => explicitPublic(dv) && belongsToBusiness(dv,entry.nodeId)) : [];
  const products = publicRecords.filter(dv=>['mt:producto','producto','market.product'].includes(dv.kind)).map(dv=>projectUniversalProduct(dv));
  if(!manage&&presentation&&!embedded&&(!entry||hasBooking)){
    const technical=slug==='asteccell';
    const booking={nodeId:'',name:presentation.title,presentation:{preset:technical?'technical':'brow'},resources:[],gallery:[],timeZone:'America/Asuncion',
      services:technical?[]:presentation.offerings.map((name,i)=>({id:'brow-'+i,name,category:'Cejas',price:null,durationMinutes:null,active:false,professionalIds:[]}))};
    const space=entry?{...entry,workshopProducts:products}:{slug,nodeId:'',name:presentation.title,manifest:{attrs:{booking,slug}}};
    return <main className={technical?'tech-space':'brow-space'}><Suspense fallback={<LoadingState label="Abriendo servicios…"/>}><BookingExperience key={space.nodeId||slug} entry={space}/></Suspense></main>;
  }
    return <main className={`ub-workspace utopy-ui ${!slug?'ub-console':''}`}>
    {embedded ? embeddedSlug ? <header className="ub-header"><button type="button" onClick={() => embeddedSlug ? setEmbeddedSlug("") : onClose?.()}>← {embeddedSlug ? "Mi Nodo" : "Mi Espacio"}</button></header> : null : entry ? <NodeNavigation accountRequest={nodeAccountRequest} name={entry.name} logo={workspaceLogo(entry)||""} canManage={!!identity} managing={manage} onPublic={()=>navigate(businessPath(entry))} onManage={()=>navigate(businessPath(entry,true))}/> : <header className="ub-header"><>{(location.state as any)?.returnTo&&String((location.state as any).returnTo).startsWith("/")&&!String((location.state as any).returnTo).startsWith("//")?<button type="button" onClick={()=>navigate((location.state as any).returnTo,{state:{scrollY:(location.state as any).scrollY}})}><ArrowLeft size={16}/> Volver al nodo</button>:<Link to="/market"><ArrowLeft size={16}/> MS Market</Link>}</>{!slug?<button className="ub-console-avatar" type="button" disabled={!viewer} aria-label="Abrir mi perfil" onClick={()=>setProfileOpen(true)}>{ownProfile?.avatar?<img src={ownProfile.avatar} alt=""/>:<Fingerprint size={30} strokeWidth={1.3}/>}<span>{ownProfile?.name&&ownProfile.name!=='Persona'?ownProfile.name:'Mi perfil'}</span></button>:null}<Link to="/mi-espacio"><Network size={16}/> Mi espacio</Link></header>}
    {notice && <p className="utopy-notice" role="status">{notice}</p>}
    {checking && <div className="ub-verifying"><LoadingState compact label="Verificando permisos"/></div>}
    <div className="ub-content" ref={element=>element?.toggleAttribute('inert',checking)} style={{...(Boolean(slug)&&verifiedBoundary!==`${slug || ''}:${manage}`?{visibility:'hidden' as const}:{}),...(checking?{pointerEvents:'none' as const}:{})}} aria-busy={checking}>
    {!slug ? <>
      <section className="ub-console-title"><span className="ub-eyebrow">UTOPY</span><h1>Mi Espacio</h1></section>

      <div hidden={spacesOpen||producing||collaborating}><SpaceLauncher image={ownProfile?.avatar} onNavigate={openSpace} onIdentity={()=>setIdentityOpen(value=>!value)} onPublicProfile={()=>{if(onProfile)onProfile();else{setProfileMode(undefined);setProfileOpen(true);}}} onConversations={()=>setConversationOpen(true)} onOrders={()=>openSpace('/market?tab=mis_pedidos')}/></div>
      {identityOpen&&<details id="mi-identidad" className="utopy-card ub-identity-details" open={identityOpen} onToggle={event=>setIdentityOpen(event.currentTarget.open)}><summary><span className="ub-node-avatar"><Fingerprint size={23}/></span><span><b>Tu Identidad Viva</b><small>Ingresar, recuperar y cuidar tus accesos</small></span><Plus size={19} className="ub-accordion-indicator"/></summary>{identityOpen&&<div className="ub-accordion-body"><Suspense fallback={<LoadingState label="Preparando tu identidad"/>}><NodeManagementLogin entry={null}/><details><summary>Dispositivos y respaldo</summary><Wallet compact/></details></Suspense></div>}</details>}
      <section id="mis-nodos" hidden={producing||collaborating||spacesOpen} className="ub-section" aria-labelledby="my-nodes-title"><div className="ub-section-heading"><div><span className="ub-eyebrow">Tu espacio de trabajo</span><h2 id="my-nodes-title">Mis nodos</h2></div></div>
      {checking&&!managed.length&&<div className="utopy-space-placeholder" role="status" aria-label="Verificando tus nodos"><i/><i/><i/></div>}<div className="ub-grid">{orderedManaged.map(item => <Link className="utopy-card ub-business" key={item.nodeId} to={businessPath(item,true)} onClick={event=>{event.preventDefault();openManaged(item);}}><div className="ub-business-top">{workspaceLogo(item)?<img style={isBassi(item) ? {background:"#201b18"} : undefined} src={workspaceLogo(item)} alt={item.name} loading="lazy"/>:<span className="ub-node-avatar" aria-hidden="true">{item.name.slice(0,1)}</span>}<ArrowUpRight size={19}/></div><h3>{item.name}</h3><p>{item.manifest.attrs?.workspaceIntent||'Tu espacio de administración'}</p><span className="ub-node-status"><i/>{item.manifest.attrs?.setupOnly?'En preparación':'Ver estado del negocio'}</span></Link>)}<button type="button" className="ub-launcher-action" onClick={()=>{setSpacesView('create');setSpacesOpen(true);}}><Plus/>Centro de Producción</button><button type="button" className="ub-launcher-action" onClick={()=>setCollaborating(true)}><Network/>Colaborar</button></div>
      </section>
      {producing&&<section className="ub-production-view" aria-label="Crear publicación"><header className="ub-spaces-heading"><h2>Crear publicación</h2><button type="button" className="ub-icon-button" aria-label="Volver al Centro de Producción" onClick={()=>{setProducing(false);setSpacesView('create');setSpacesOpen(true);}}><ArrowLeft size={20}/></button></header><label className="ub-publish-as">Publicar como<select className="utopy-input" value={productionContext||''} onChange={event=>setProductionContext(event.target.value)}><option value="">Mi perfil personal</option>{orderedManaged.map(node=><option key={node.nodeId} value={node.nodeId}>{node.name}</option>)}</select></label>{productionContext&&!managed.some(node=>node.nodeId===productionContext)?<p role="status">El permiso de este nodo ya no está vigente.</p>:<Suspense fallback={<LoadingState label="Preparando editor"/>}>{renderPublication?renderPublication({...viewer,nodeId:productionContext||null},productionText,setProductionText):<Composer key={productionContext||'personal'} allLive={allLive} activeActor={{...viewer,nodeId:productionContext||null}} initialView="publish" minimalEmbed initialText={productionText} onDraftTextChange={setProductionText}/>}</Suspense>}</section>}
      {collaborating?<><button className="utopy-button" type="button" onClick={()=>setCollaborating(false)}>Volver a Tu Espacio</button><Suspense fallback={<LoadingState label="Buscando capacidades verificables..."/>}><LivingCollaboration catalogStatus={catalogStatus} allLive={allLive} actorId={viewer?.actorId||''}/></Suspense></>:null}
      <section ref={spacesDialog} hidden={!spacesOpen} className="ub-centro-vivo" aria-labelledby="ub-spaces-title">
      <header className="ub-spaces-heading"><div><h2 id="ub-spaces-title">Centro de Producción</h2></div><button type="button" className="ub-icon-button" aria-label="Cerrar espacios" onClick={()=>setSpacesOpen(false)}><X size={22}/></button></header>
      <div className="ub-spaces-switch" role="group" aria-label="Centro de Producción"><button type="button" aria-pressed={spacesView==='find'} onClick={()=>{setNodeTask('');setSpacesView('find');}}><Search size={18}/>Buscar</button><button type="button" aria-pressed={spacesView!=='find'} onClick={()=>setSpacesView('create')}><Plus size={18}/>Crear</button></div>
      <div className="ub-spaces-body">
      {spacesView==='create'&&<>
        <div className="ub-production-tools" role="group" aria-label="Crear y gestionar">
          {productionTools.map(({id,label,icon:Icon})=><button key={id} type="button" aria-pressed={productionTool===id} onClick={()=>setProductionTool(current=>current===id?null:id)}><Icon size={34} strokeWidth={1.6}/><b>{label}</b></button>)}
        </div>
        {productionTool&&<Suspense fallback={<LoadingState label="Abriendo herramientas…"/>}>
          <ProductionPanel currentCajero={null} tool={productionTool} actorId={viewer?.actorId} onManage={section=>openSpace('/market?tab=mis_pedidos&section='+section)}/>
        </Suspense>}
      </>}
      <ExpansionVivaAccess allLive={allLive} actorId={viewer?.actorId||''}/>
      {spacesView==='create'?<section className="ub-create-choices" aria-label="Qué querés crear"><button type="button" onClick={()=>chooseIntent('product')}><Sparkles size={27}/><span><b>Publicación</b><small>Producto, servicio, contenido, necesidad o excedente</small></span><ArrowUpRight size={18}/></button><button type="button" onClick={()=>setSpacesView('prepare')}><Store size={27}/><span><b>Mi nodo</b><small>Tu espacio, con tu identidad</small></span><ArrowUpRight size={18}/></button></section>:spacesView==='find'?<section className="ub-form">
        <div className="utopy-capacity-groups" role="group" aria-label="Qué querés buscar">
          <button type="button" aria-pressed={searchMode==='find'} onClick={()=>{setNodeTask('');setSearchMode('find');}}>Encontrar</button>
          <button type="button" aria-pressed={searchMode==='supply'} onClick={()=>{setNodeTask('');setSearchMode('supply');}}>Abastecerme</button>
          <button type="button" aria-pressed={searchMode==='collaborate'} onClick={()=>{setNodeTask('');setSearchMode('collaborate');}}>Colaborar</button>
          <button type="button" aria-pressed={searchMode==='nodes'} onClick={()=>setSearchMode('nodes')}>Mis nodos y permisos</button>
        </div>
        {searchMode!=='nodes'&&<Suspense fallback={<LoadingState label="Consultando publicaciones"/>}><LivingCollaboration catalogStatus={catalogStatus} key={searchMode} mode={searchMode} allLive={allLive} actorId={viewer?.actorId||''}/></Suspense>}
        <div hidden={searchMode!=='nodes'}><label htmlFor="ub-spaces-search">Buscá entre tus nodos</label><input id="ub-spaces-search" type="search" className="utopy-input" value={spacesQuery} onChange={event=>setSpacesQuery(event.target.value)} placeholder="Nombre o qué hacés…" maxLength={160}/><div className="ub-grid" aria-live="polite">{visibleSpaces.map(item=><article key={item.nodeId}><Link className="ub-product" key={item.nodeId} to={businessPath(item,managed.some(node=>node.nodeId===item.nodeId))} onClick={event=>{setSpacesOpen(false);event.preventDefault();if(managed.some(node=>node.nodeId===item.nodeId))openManaged(item);else{onClose?.();navigate(businessPath(item,false));}}}><span className="ub-node-avatar" aria-hidden="true">{item.name.slice(0,1)}</span><b>{item.name}</b><span>{managed.some(node=>node.nodeId===item.nodeId)?'Gestionar':'Visitar nodo'} <ArrowUpRight size={15}/></span></Link>{!managed.some(node=>node.nodeId===item.nodeId)&&<button type="button" className="utopy-button" disabled={busy||!viewer} onClick={()=>void requestAccess(item)}>Solicitar acceso</button>}</article>)}</div>{!visibleSpaces.length?<p>{managed.length?'No encontramos un espacio con ese nombre.':'Todavía no tenés negocios vinculados en este dispositivo.'}</p>:null}<details><summary>Invitaciones y permisos</summary><Suspense fallback={<LoadingState label="Abriendo invitaciones…"/>}><NodeAdminDelegation allLive={allLive}/></Suspense></details><button className="utopy-button" type="button" onClick={()=>setSpacesView('prepare')}>Preparar un nuevo espacio <Plus size={16}/></button></div></section>:<>
      <Suspense fallback={<LoadingState label="Abriendo agendamiento…"/>}><BookingSetup/></Suspense>
      </>}
      </div></section>

    </> : !entry&&manage ? <Suspense fallback={<LoadingState label="Abriendo acceso..."/>}><NodeManagementLogin entry={null} slug={slug}/></Suspense> : !entry ? <section className="utopy-card"><h1>Espacio no disponible</h1><p>No hay una presentación vigente y verificable con este enlace. No se seleccionó otro negocio en su lugar.</p><Link to="/mi-espacio">Volver a mis negocios</Link></section> : manage && !identity ? <section className="utopy-card"><Suspense fallback={<LoadingState label="Abriendo acceso…"/>}><NodeManagementLogin entry={entry} slug={slug}/></Suspense><p>Usá la identidad autorizada por el responsable del negocio. Cambiar el enlace o el almacenamiento del navegador no concede permisos.</p><Link to={businessPath(entry)}>Ver presentación pública</Link></section> : <>
      <section hidden={manage} className="utopy-card"><small>{manage ? 'Mi espacio de trabajo' : 'Espacio del negocio'}</small><h1>{entry.name}</h1><p>{entry.manifest.attrs?.setupOnly ? 'En preparación · espacio local, no habilitado para recibir operaciones.' : 'Capacidades y datos publicados por este negocio.'}</p><Link to={businessPath(entry,!manage)}>{manage ? 'Ver espacio público' : 'Administrar este negocio'}</Link></section>
      {manage && identity ? <>
        {!entry.manifest.attrs.endpoints?.identityAccess&&entry.manifest.meta?.ownership?.ownerDid===identity.ownerDid&&<Suspense fallback={<LoadingState label="Abriendo acceso…"/>}><NodeAccessConnect entry={entry}/></Suspense>}
        <div className="ub-management-layout"><ManagementSidebar name={entry.name} value={section} onChange={setSection} items={(['Centro',...(hasBooking?['Agenda','Servicios','Horarios',...(entry.manifest.attrs.workspaceCapabilities?.includes('catalog')?['Catálogo']:[]),'Contenido','Sorteos','Ubicaci\u00f3n','Comunicación','Configuración']:['Hoy','Ubicaci\u00f3n','Trabajos','Agenda',...(hasMobility(entry)?['Traslados']:[]),'Catálogo','Contenido','Sorteos','Comunicación','Procedimientos','Configuraci\u00f3n'])])}/><div className="ub-management-main">
        {section==='Centro'&&<section aria-label="Centro Vivo del nodo"><div className="ub-node-context">{(workspaceLogo(entry))&&<img style={isBassi(entry) ? {background:"#201b18"} : undefined} src={workspaceLogo(entry)} alt=""/>}<h1>{entry.name}</h1></div><ProductionIntent actorId={identity.actorId} contextId={entry.nodeId} allowedActions={['product','service','content',...(hasBooking?['schedule']:[]),'communication','collaborate']} onChoose={(id,text)=>{if(text)setProductionText(text);setSection(({product:'Publicar',service:hasBooking?'Servicios':'Hoy',content:'Contenido',schedule:'Horarios',communication:'Comunicación',collaborate:'Trabajos'} as Record<string,string>)[id]||'Centro');}}/><div className="ub-node-actions">{(hasBooking?['Agenda','Servicios','Horarios','Contenido','Comunicación']:['Trabajos','Catálogo','Contenido','Comunicación']).map(task=><button className="utopy-button" key={task} type="button" onClick={()=>setSection(task)}>{task==='Contenido'?'Publicar fotos o video':task}</button>)}</div><button type="button" className="utopy-button" onClick={()=>setSection('Trabajos')}>Buscar colaboración</button></section>}
        {section==='Publicar'&&<section><button type="button" className="utopy-button" onClick={()=>setSection('Centro')}>Volver al nodo</button><Suspense fallback={<LoadingState label="Preparando editor..."/>}><Composer key={entry.nodeId} allLive={allLive} activeActor={{...identity,nodeId:entry.nodeId}} initialView="publish" minimalEmbed initialText={productionText} onDraftTextChange={setProductionText}/></Suspense></section>}
        {section==='Traslados'&&hasMobility(entry)?<Suspense fallback={<LoadingState label="Abriendo traslados..."/>}><MobilityPanel key={entry.nodeId+identity.actorId} entry={entry} allLive={allLive} manage/></Suspense>:null}
        {section==='Ubicaci\u00f3n'?<Suspense fallback={<LoadingState label="Abriendo..."/>}><NodeLocationSettings key={entry.nodeId} entry={entry} allLive={allLive}/></Suspense>:null}
        {section==='Sorteos'?<NodeRafflePanel key={entry.nodeId} entry={entry} manage/>:null}
        {section==='Contenido'?<Suspense fallback={<LoadingState label="Abriendo contenido…"/>}><NodeContentManager key={entry.nodeId} entry={entry}/></Suspense>:null}
        {section==='Comunicación'?<Suspense fallback={<LoadingState label="Abriendo Comunicación Viva…"/>}><Communication key={`${identity.actorId}:${entry.nodeId}`} entry={entry} actorId={identity.actorId} allLive={allLive} onChat={()=>setConversationOpen(true)}/></Suspense>:null}
        {hasBooking&&<div hidden={!['Agenda','Servicios','Horarios','Configuración'].includes(section)}><Suspense fallback={<LoadingState label="Abriendo tu panel…"/>}><BookingExperience hideNavigation compactManagement managementTab={section==='Agenda'?'agenda':section==='Servicios'?'services':section==='Horarios'?'schedule':'profile'} onOpenAccount={embedded?()=>onClose?.():()=>setNodeAccountRequest(value=>value+1)} key={`${identity.actorId}:${entry.nodeId}`} entry={entry} manage/></Suspense></div>}
        {section==='Hoy' && <Suspense fallback={<LoadingState label="Abriendo tus herramientas…"/>}><AvailabilityControl key={`presence:${identity.actorId}:${entry.nodeId}`} entry={entry} allLive={allLive}/><NodeLivingInterface key={`${identity.actorId}:${entry.nodeId}`} entry={entry} records={records} actorId={identity.actorId} canConfigure={entry.manifest.meta?.ownership?.ownerDid===identity.ownerDid || identity.authorizations.some(grant=>validBusinessGrant(grant,entry.nodeId,identity.actorId,'composition.publish'))}/></Suspense>}
        {section==='Trabajos'?<Suspense fallback={null}><LivingNeedJourney allLive={allLive} actorId={identity.actorId} nodeId={entry.nodeId}/></Suspense>:null}
        {section==='Trabajos' && <Suspense fallback={<LoadingState label="Abriendo trabajos…"/>}><Queue allLive={records} actorId={identity.actorId} nodeId={entry.nodeId} hideOpen readOnly/></Suspense>}
        {section==='Procedimientos' && <section className="utopy-card"><h2>Mi forma de trabajar</h2>{config && <ol>{config.steps.map(step=><li key={step}>{step}</li>)}</ol>}<p>La secuencia es una guía configurable, no una automatización activa. No inventa tiempos, precios ni resultados.</p><button className="utopy-button" onClick={()=>setAutomation(true)}>Expresar mi procedimiento</button></section>}
        {section==='Configuración' && entry.manifest.meta?.ownership?.ownerDid===identity.ownerDid && <Suspense fallback={<LoadingState label="Abriendo administración…"/>}><NodeAdminDelegation entry={entry} allLive={allLive}/></Suspense>}
        {manage&&section==='Configuración'&&<LegalAdmin node={entry.nodeId}/>}
        {section==='Configuración'&&hasBooking?<Suspense fallback={<LoadingState label="Abriendo respaldo…"/>}><BookingDataExport entry={entry}/></Suspense>:null}
        {section==='Configuración' && <section className="utopy-card ub-form"><h2>Permisos de consulta</h2><p>Esta opción sólo concede lectura. Para administrar agenda, servicios y fotos usá la invitación con aceptación de arriba.</p>
          {entry.manifest.meta?.ownership?.ownerDid === identity.ownerDid ? <><label className="utopy-field">Identidad de la persona<input className="utopy-input" value={subject} onChange={event=>setSubject(event.target.value)} placeholder="Identidad UTOPY del operador"/></label><label className="utopy-field">Responsabilidad<select className="utopy-input" value={role} onChange={event=>setRole(event.target.value)}><option value="worker">Operador</option><option value="manager">Encargado</option><option value="owner">Responsable</option></select></label><label className="utopy-field">Hasta cuándo<input className="utopy-input" type="datetime-local" value={until} onChange={event=>setUntil(event.target.value)}/></label><label><input type="checkbox" checked={grantConsent} onChange={event=>setGrantConsent(event.target.checked)}/> Confirmo esta modificación de permisos.</label><button className="utopy-button" disabled={busy || !grantConsent} onClick={()=>void membership()}>Autorizar consulta</button>{records.filter(dv=>dv.kind==='node.authorization' && dv.attrs?.nodeId===entry.nodeId && !records.some(revocation=>revocation.kind==='node.authorization.revoked' && revocation.attrs?.authorizationId===dv.id)).map(dv=><div key={dv.id}><span>Operador {String(dv.attrs?.actorId || '').slice(-8)} · Consulta hasta {dv.attrs?.validUntil ? new Date(dv.attrs.validUntil).toLocaleDateString('es-PY') : 'sin vencimiento'}</span><button className="utopy-button" disabled={busy || !grantConsent} onClick={()=>void membership(dv)}>Revocar</button></div>)}</> : <p>Solo el controlador del nodo puede cambiar estos permisos.</p>}
        </section>}
      {(manage&&section==='Catálogo') && <section className="utopy-card"><h2>Catálogo público</h2>{products.length ? <div className="ub-grid">{products.map(product=>product && <Link className="ub-product" key={product.id} to={`/producto/${encodeURIComponent(product.productId || product.id)}`}><b>{product.title}</b><span>{formatUniversalMoney(product.finalPrice,product.currency)}</span></Link>)}</div> : <p>No hay productos publicados. No se inventaron precios ni disponibilidad.</p>}</section>}
        </div></div>
      </> : null}
      {!manage&&hasMobility(entry)?<Suspense fallback={<LoadingState label="Abriendo traslados..."/>}><MobilityPanel key={entry.nodeId+(viewer?.actorId||'')} entry={entry} allLive={allLive}/></Suspense>:null}
      {!manage&&!hasBooking?<NodeRafflePanel entry={entry}/>:null}
      {!manage&&!hasBooking?<Suspense fallback={null}><NodeMediaFeed key={entry.nodeId} entry={entry}/></Suspense>:null}
      {!manage&&hasBooking?<Suspense fallback={<LoadingState label="Abriendo servicios…"/>}><BookingExperience hideNavigation onOpenAccount={embedded?()=>onClose?.():()=>setNodeAccountRequest(value=>value+1)} key={entry.nodeId} entry={{...entry,workshopProducts:products}}/></Suspense>:null}
      {(!manage&&!hasBooking) && <section className="utopy-card"><h2>Catálogo público</h2>{products.length ? <div className="ub-grid">{products.map(product=>product && <Link className="ub-product" key={product.id} to={`/producto/${encodeURIComponent(product.productId || product.id)}`}><b>{product.title}</b><span>{formatUniversalMoney(product.finalPrice,product.currency)}</span></Link>)}</div> : <p>No hay productos publicados. No se inventaron precios ni disponibilidad.</p>}</section>}
      {!manage && !entry.manifest.attrs?.setupOnly && <Link className="utopy-button" to={`/market?tab=crear&createWith=${encodeURIComponent(entry.manifest.id)}`}>Consultar qué necesito</Link>}
      {automation && identity && <Suspense fallback={<LoadingState label="Abriendo procedimiento…"/>}><Automation allLive={records} actorId={identity.actorId} suggestions={config ? [...config.steps] : []} node={{nodeId:entry.nodeId,capabilities:entry.manifest.attrs?.capabilities || []}} onClose={()=>setAutomation(false)}/></Suspense>}
    </>}
    </div>
    {conversationOpen?<Suspense fallback={<LoadingState label="Abriendo conversaciones…"/>}><Conversations open onClose={()=>setConversationOpen(false)} from="market" returnTo={window.location.pathname+window.location.search} onOpenProfile={()=>{setConversationOpen(false);setProfileOpen(true);}}/></Suspense>:null}
    {profileOpen&&viewer?<Suspense fallback={<LoadingState label="Abriendo tu perfil…"/>}><ProfileQuickView open own initialProfileMode={profileMode} allLive={allLive} activeActor={{id:viewer.actorId,actorId:viewer.actorId}} onClose={()=>setProfileOpen(false)}/></Suspense>:null}
  </main>;
}
