import browCover from '../assets/service-0.jpg';
import phoneCover from '../assets/service-1.jpg';
import {serviceSpaces} from '../booking/presentationTemplates.mjs';
import {catalogCartItem} from '../mt/catalogCart';
import {formatUniversalMoney} from '../mt/universalProduct';
import {safeHighlightMedia} from '../social/livingHighlights';
import LoadingState from './LoadingState';
import DiscoverySections from './DiscoverySections';
import { cloneElement, isValidElement, lazy, Suspense, useEffect, useMemo, useRef, useState, useCallback, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Compass, Mic, Search, ShoppingBag, Utensils, Wrench, MapPin, MessageCircle, ArrowRight, Plus, ArrowLeft, Sparkles, LayoutGrid, Building2, Map as MapIcon, Maximize, Minimize } from "lucide-react";
import { useLivingSpaceNavigation, interpretSpaceCommand } from "../utopy/livingSpaceNavigation";
import { territorialCapabilities, territoryChoices } from "../utopy/territoryDiscovery";
import { explorerCategory, explorerModuleMatches } from "../utopy/livingExplorer";
import { explorationCategories, explorationNeedPatch, filterLivingExploration } from "../utopy/livingExploration";
import { useTerritorialBooking } from "../booking/useTerritorialBooking";
import { useContextualVoice } from "../utopy/useContextualVoice";
import "./livingExperience.css";
import "./intentHome.css";
import "./marketCatalog.css";
import { useMobilityCatalog } from "../mobility/useMobilityCatalog";
import {interpretLivingNeed} from "../utopy/needInterpreter.mjs";
import { useLivingJourney } from "./useLivingJourney";
import { businessRegistry, businessPath } from "../utopy/businessWorkspace";
import luaCover from '../assets/lua-hero-720.jpg';
import bassiCover from '../assets/bassi-hero-640.jpg';

const MapNeedEntry=lazy(()=>import("./MapNeedEntry"));
const CircularMapPanel = lazy(() => import("../pages/circularpanel"));

const icons = [Utensils, ShoppingBag, Wrench, Building2, Compass];
const servicePresentations = [
  ...serviceSpaces.map(space=>({...space,image:space.slug==='asteccell'?phoneCover:browCover})),
  { slug: 'lua', searchText:'Raquel Nails uñas manicura pedicura esmaltado nail art extensiones mantenimiento', title: 'LUA Centro Est\u00e9tico y Spa', catalogCategory: 'Est\u00e9tica y spa', image: luaCover },
  { slug: 'bassi', title: 'Bassi Coiffure', catalogCategory: 'Peluquer\u00eda', image: bassiCover },
];
const SectionIcon=({label}:{label:string})=>{const Icon=/comida|pizza|hamburg|cafe|bebida|pastel|ensalada/i.test(label)?Utensils:/servicio|belleza|corte|barber|masaje/i.test(label)?Wrench:/traslad|envio|delivery/i.test(label)?MapPin:ShoppingBag;return <Icon size={23} strokeWidth={1.5} aria-hidden="true"/>;};
type Props = { items: any[]; allLive: any[]; actorId?: string; highlights?: ReactNode; preferences?: ReactNode; onOpenItem: (raw: any) => void;onAddItem?:(raw:any)=>boolean; onOpenNode: (raw: any, name: string) => void; onMap: () => void; onCreate: () => void; onValue: () => void; onChat: () => void; catalogStatus?: string };

export default function TerritoryHome({ items, allLive, actorId, highlights, preferences, onOpenItem, onAddItem, onOpenNode, onCreate, onChat, catalogStatus }: Props) {
  const navigate = useNavigate();
  const [added,setAdded]=useState<Record<string,boolean>>({});
  const [navigation, update] = useLivingSpaceNavigation(actorId);
  const bookings = useTerritorialBooking(allLive, true);
  const mobilityRows=useMobilityCatalog(allLive);
  const rows = useMemo(() => {
    const unique = new Map<string, any>();
    for (const row of [...bookings.rows, ...items, ...mobilityRows, ...territorialCapabilities(allLive)]) if (!unique.has(row.id)) unique.set(row.id, row);
    for (const presentation of servicePresentations) {
      const href = (serviceSpaces.some(space=>space.slug===presentation.slug)?'/n/':'/') + presentation.slug;
      if (bookings.rows.some(row => row.viewKind === 'node' && (row.href === href || row.raw?.attrs?.slug === presentation.slug) && explorerModuleMatches(row, 'Servicios'))) continue;
      const id = 'presentation:' + presentation.slug;
      unique.set(id, { ...presentation, id, href, seller: presentation.slug==='lua'?'Estética y spa · Raquel Nails':presentation.catalogCategory, category: 'Servicios', viewKind: 'presentation' });
    }
    return [...unique.values()];
  }, [items, bookings.rows, mobilityRows, allLive]);
  const choices = useMemo(() => territoryChoices(rows), [rows]);
  const capabilityChoices=useMemo(()=>{const unique=new Map<string,any>();for(const row of rows){if(!['mobility','booking','capability'].includes(row.viewKind))continue;const label=String(row.catalogCategory||row.title||'').trim();if(label&&!unique.has(label))unique.set(label,row);}return [...unique.entries()].slice(0,8);},[rows]);
  const filtered = useMemo(() => filterLivingExploration(rows, navigation), [rows, navigation.query, navigation.explorerModule, navigation.explorerCategory, navigation.mtModule, navigation.mtCategory, navigation.territoryId, navigation.hiddenProductIds]);
  const subcategories = useMemo(() => [...new Set(filterLivingExploration(rows, { ...navigation, query:"",explorerCategory: "" }).map(explorerCategory).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")), [rows, navigation.query, navigation.explorerModule, navigation.territoryId, navigation.hiddenProductIds]);
  const catalog = useRef<HTMLElement>(null), map = useRef<HTMLElement>(null), orbit = useRef<HTMLDivElement>(null);
  const [subcategoriesOpen,setSubcategoriesOpen]=useState(false);
  const [mapReady, setMapReady] = useState(false), [mapVisible, setMapVisible] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  const mapProjection = useRef<'map' | 'orbit'>('map');
  const restoredScroll = useRef(false);
  const journey = useRef<HTMLDivElement>(null);
  const rememberScroll = useCallback((top: number) => update({ feedScroll: top }), [update]);
  useLivingJourney(journey, rememberScroll);
  useEffect(() => {
    if (restoredScroll.current || !rows.length) return;
    restoredScroll.current = true;
    if (!window.scrollY && navigation.feedScroll > 0) {
      const frame = requestAnimationFrame(() => window.scrollTo({ top: navigation.feedScroll, behavior: "instant" as ScrollBehavior }));
      return () => cancelAnimationFrame(frame);
    }
  }, [rows.length, navigation.feedScroll]);
  const preview=navigation.experienceMode!=="catalog";
  const mainStage=navigation.experienceMode==="explore"&&navigation.projection!=="feed"?"map":preview?"discover":"catalog";
  useEffect(() => {
    if (navigation.projection === 'map' || navigation.projection === 'orbit') mapProjection.current = navigation.projection;
    if (mainStage !== 'map') setMapExpanded(false);
  }, [mainStage, navigation.projection]);
  useEffect(() => {
    if (!mapExpanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMapExpanded(false); };
    window.addEventListener('keydown', escape);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', escape); };
  }, [mapExpanded]);
  const catalogRows=filtered;
  const limit = preview?6:navigation.catalogLimit || 12;
  const selectedCategory = navigation.explorerModule === "Inmuebles y veh\u00edculos" ? "Capital" : navigation.explorerModule || "";
  const reset = () => {
    setSubcategoriesOpen(false);
    update({ homeIntent: 'discover', query: '', explorerModule: '', explorerCategory: '', mtModule: '', mtCategory: '', experienceMode: undefined, projection: 'feed', needType: undefined });
  };
  const showView = (view: 'map' | 'catalog') => {
    setSubcategoriesOpen(false);
    update({ projection: view === 'map' ? mapProjection.current : 'feed', experienceMode: view === 'map' ? 'explore' : 'catalog', needType: undefined });
    if (view === 'map') setMapReady(true);
  };
  const chooseCategory = (label: string) => {
    if (label === 'Explorar') { reset(); return; }
    if (label === selectedCategory && mainStage === 'catalog') { setSubcategoriesOpen(value => !value); return; }
    setSubcategoriesOpen(false);
    update({ homeIntent: label === 'Servicios' ? 'services' : 'buy', explorerModule: label, explorerCategory: '', mtModule: '', mtCategory: '', experienceMode: 'catalog', projection: 'feed', catalogLimit: 12 });
  };
  const needRevision=useRef(0);
  const express = async (text: string, focus = false) => {
    const revision=++needRevision.current;
    if(!focus){update({query:text,...(!text.trim()?{homeIntent:'discover' as const,experienceMode:undefined,projection:'feed' as const,explorerModule:'',explorerCategory:''}:{})});return;}
    const command = interpretSpaceCommand(text);
    if (focus && command.create) { update({query:text});navigate('/market?account=1&space=workspace&task='+encodeURIComponent(command.task||'product')); return; }
    if (focus && command.projection) { update({homeIntent:command.projection==="feed"?"discover":"nearby", projection: command.projection,experienceMode:command.projection==="feed"?undefined:"explore" }); if(command.projection!=="feed")setMapReady(true); return; }
    const patch=explorationNeedPatch(command.query ?? text, rows);
    update({...patch,homeIntent:patch.explorerModule==='Servicios'?'services':'buy',...(!text.trim()?{experienceMode:undefined,projection:"feed" as const}:{})});
    if (focus || /^(?:quiero |necesito )?viajar[.!?]?$/i.test(text.trim())) { const need=await interpretLivingNeed(text,undefined);if(revision!==needRevision.current)return; const territorial=["mobility","delivery","shipment","distribution","nearby"].includes(need.type); if(territorial){update({homeIntent:"nearby",projection:"map",needType:need.type,explorerModule:"Explorar",experienceMode:"explore"});setMapReady(true);}  }
  };
  const voice = useContextualVoice(text => express(text, true));
  const choose = (row: any) => {
    update({ selectedRef: row.id });
    if (row.viewKind === "node" || row.viewKind === "presentation" || row.viewKind === "booking" || row.viewKind === "property" || row.viewKind === "mobility") navigate(row.href, { state: { returnTo: location.pathname + location.search, scrollY: window.scrollY, needOriginRef:navigation.needOriginRef,needDestinationRef:navigation.needDestinationRef,routeOrigin:navigation.routeOrigin,routeDestination:navigation.routeDestination } });
    else if (row.viewKind === "capability") onOpenNode(row.raw, row.seller);
    else onOpenItem(row.raw);
  };
  useEffect(() => {
    if (!rows.length && (bookings.loading || catalogStatus === "syncing")) return;
    const observer = new IntersectionObserver(entries => { const visible = entries[0].isIntersecting; setMapVisible(visible); if (visible) setMapReady(true); }, { rootMargin: "120px" });
    if (map.current) observer.observe(map.current);
    return () => observer.disconnect();
  }, [mainStage, Boolean(rows.length), bookings.loading, catalogStatus]);
  const visualRows=useMemo(()=>{const groups=new Map<string,any[]>();for(const row of filtered.filter(row=>Boolean(safeHighlightMedia(row.image)))){const key=String(row.sellerNodeId||row.seller||row.id);if(!groups.has(key))groups.set(key,[]);groups.get(key)!.push(row);}const result:any[]=[];while([...groups.values()].some(group=>group.length)){for(const group of groups.values()){if(group.length)result.push(group.shift());}}return result;},[filtered]);
  const contextualHighlights = isValidElement<{ catalogItems?: any[]; onOpenCatalogItem?:(row:any)=>void }>(highlights) ? cloneElement(highlights, { catalogItems: visualRows, onOpenCatalogItem:choose }) : highlights;
  return <div ref={journey} className="utopy-experience" data-main-stage={mainStage}>
    <nav className="ue-world-nav" aria-label="Navegación principal"><button type="button" aria-current="page" onClick={reset}>Descubrir</button><button type="button" onClick={()=>navigate('/market?account=1&space=workspace')}>Tu Espacio</button></nav>
    {mainStage==='map'?<button className="ue-change-intent" type="button" onClick={reset}><ArrowLeft size={16}/>Volver a descubrir</button>:<h1 className="ue-welcome-title">¿Qué necesitás?</h1>}
    <div className="ue-category-bar" hidden={mainStage==='discover'}><nav className="ue-categories" aria-label="Categorías principales">{explorationCategories.map((label, index) => { const Icon = icons[index]; return <button type="button" key={label} aria-pressed={selectedCategory === label} aria-expanded={selectedCategory===label&&subcategoriesOpen} onClick={() => chooseCategory(label)}><Icon size={20} strokeWidth={1.5}/><span>{label}</span></button>; })}</nav>
    {subcategoriesOpen?<div className="ue-category-band" role="group" aria-label="Subcategorías de la categoría activa">{subcategories.length?<><button type="button" onClick={()=>{update({explorerCategory:"",catalogLimit:12,experienceMode:"catalog"});setSubcategoriesOpen(false);}}><LayoutGrid size={23}/><span>Todo</span></button>{subcategories.map(label=><button type="button" key={label} aria-pressed={navigation.explorerCategory===label} onClick={()=>{update({explorerCategory:label,catalogLimit:12,experienceMode:"catalog"});setSubcategoriesOpen(false);}}><SectionIcon label={label}/><span>{label}</span></button>)}</>:<span>No hay subcategorías publicadas.</span>}<button type="button" aria-label="Cerrar subcategorías" onClick={()=>setSubcategoriesOpen(false)}>×</button></div>:null}</div>

    <form className="ue-assistant" role="search" onSubmit={event => { event.preventDefault(); express(navigation.query, true); }}>
      <Search size={18} strokeWidth={1.5} aria-hidden="true"/><input aria-label="¿Qué necesitás?" placeholder={'Contame qué buscás…'} maxLength={500} value={navigation.query} onChange={event => express(event.target.value)}/>
      <button type="button" aria-label={voice.listening ? "Dejar de escuchar" : "Expresar necesidad por voz"} aria-pressed={voice.listening} onClick={voice.start}><Mic size={20} strokeWidth={1.5}/></button><button type="submit" aria-label="Buscar opciones" disabled={!navigation.query.trim()}><ArrowRight size={19}/></button>
    </form>
    {mainStage==='discover'?<DiscoverySections rows={rows} actorId={actorId} onChoose={id=>{if(id==='food'||id==='buy'||id==='services'||id==='housing'){chooseCategory(id==='housing'?'Capital':id==='food'?'Comer':id==='buy'?'Comprar':'Servicios');return;}if(id==='nearby'){showView('map');return;}if(id==='delivery'||id==='travel'){update({query:'',homeIntent:'nearby',experienceMode:'explore',projection:'map',explorerModule:'Explorar',needType:id==='travel'?'mobility':'delivery'});setMapReady(true);return;}navigate('/market?account=1&space=workspace&task='+(id==='create'?'node':id==='collaborate'?'collaborate':'product'));}}/>:null}
    <div className="ue-view-switch" role="group" aria-label="Vista del Market">
      <button type="button" aria-label="Ver en mapa" title="Ver en mapa" aria-pressed={mainStage === 'map'} onClick={() => showView('map')}><MapIcon size={20} aria-hidden="true"/></button>
      <button type="button" aria-label="Ver en catálogo" title="Ver en catálogo" aria-pressed={mainStage === 'catalog'} onClick={() => showView('catalog')}><LayoutGrid size={20} aria-hidden="true"/></button>
    </div>
    {voice.notice ? <p className="ue-notice" role="status">{voice.notice}</p> : null}
    {mainStage==='discover'&&!visualRows.length&&(bookings.loading||catalogStatus==='syncing')?<LoadingState compact label="Descubriendo tu entorno"/>:null}
    {mainStage==='map'&&capabilityChoices.length>0&&<nav className="ue-capability-options" aria-label="Capacidades disponibles">{capabilityChoices.map(([label,row])=><button type="button" key={label} onClick={()=>express(row.viewKind==='mobility'?'Necesito un traslado':label,true)}>{row.viewKind==='mobility'?<MapPin size={15}/>:<Wrench size={15}/>}<span>{label}</span></button>)}</nav>}
    <div ref={orbit} hidden={!visualRows.length||mainStage!=='catalog'||navigation.homeIntent!=='buy'} data-journey-section="discover" className="ue-orbit" aria-label="Descubrimiento espacial"><div className="ue-orbit-motion">{contextualHighlights}</div></div>
    <section ref={catalog} hidden={mainStage!=='catalog'} data-journey-section="catalog" tabIndex={-1} className="ue-catalog" aria-label="Catálogo contextual">
      <div className="ue-catalog-tools">{selectedCategory==='Capital'?<nav className="ue-skylines-tools" aria-label="Skylines"><button type="button" onClick={()=>navigate('/skylines')}>Skylines</button><button type="button" onClick={()=>navigate('/skylines/capital')}>Capital</button></nav>:null}<span className="ue-result-count" role="status">{filtered.length} opciones{navigation.explorerCategory?` · ${navigation.explorerCategory}`:""}</span></div>
      <div className="ue-catalog-grid">{catalogRows.slice(0,limit).map(row=>{const physical=!['node','presentation','booking','property','mobility','capability'].includes(row.viewKind);const cartItem=physical?catalogCartItem(row.raw):null;const canAdd=!!onAddItem&&!!cartItem;const displayPrice=row.price||(cartItem?formatUniversalMoney(cartItem.price,cartItem.meta.currency):'');return <article className="ue-catalog-card" key={row.id}><button type="button" className="ue-catalog-item" aria-label={'Ver '+row.title} onClick={()=>choose(row)}><span className="ue-catalog-image">{row.image?<img src={row.image} alt="" loading="lazy" decoding="async" width="300" height="240"/>:row.tokens?<span style={{display:"grid",placeItems:"center",width:"100%",height:"100%",background:row.tokens.background,color:row.tokens.accent,fontSize:26,fontFamily:row.slug==="asteccell"?"system-ui":"Georgia"}}>{row.slug==="asteccell"?"⌁":"✧"} {row.catalogCategory}</span>:<ShoppingBag size={32} strokeWidth={1}/>}</span><span className="ue-catalog-copy"><b>{row.title}</b><small>{row.seller}</small>{displayPrice&&<strong>{displayPrice}</strong>}</span></button><button type="button" className="ue-catalog-action" aria-label={canAdd?'Agregar '+row.title+' al carrito':row.viewKind==='booking'?'Ver agenda de '+row.title:'Consultar '+row.title} onClick={()=>{if(canAdd){if(onAddItem?.(row.raw))setAdded(prior=>({...prior,[row.id]:true}));}else choose(row);}}>{canAdd?<><Plus size={16}/>{added[row.id]?'Agregado':'Agregar'}</>:row.viewKind==='presentation'?'Ver presentación':row.viewKind==='node'?'Ver nodo':row.viewKind==='booking'?'Ver agenda':'Consultar'}</button></article>;})}</div>
      <span className="ue-cart-feedback" role="status">{Object.keys(added).length?'Producto agregado al carrito':''}</span>
      {!filtered.length ? <p className="ue-notice" role="status">{bookings.loading || catalogStatus === "syncing" ? "Consultando publicaciones…" : "No hay opciones verificables para esta búsqueda."}</p> : null}
      {(preview||catalogRows.length>limit)?<button className="ue-more" type="button" onClick={()=>update({experienceMode:"catalog",catalogLimit:preview?12:limit+12})}>{preview?"Ver catálogo":"Ver más"}</button>:null}
    </section>
    <section ref={map} hidden={mainStage!=='map'} data-journey-section="map" className="ue-map" data-expanded={mapExpanded} aria-label="Mapa Vivo territorial">
      <button type="button" className="ue-map-expand" aria-label={mapExpanded ? "Salir de pantalla completa" : "Mapa a pantalla completa"} aria-pressed={mapExpanded} onClick={() => setMapExpanded(open => !open)}>{mapExpanded ? <Minimize size={19}/> : <Maximize size={19}/>}</button>
      {mapReady?<Suspense fallback={null}><MapNeedEntry showSearch={false} allLive={allLive} actorId={actorId||""} rows={filtered.filter(row => row.viewKind !== 'presentation')} onChoose={choose} onQuery={text=>express(text)}/></Suspense>:null}
      <div className="ue-map-surface">{mapReady ? <Suspense fallback={<LoadingState label="Abriendo mapa…"/>}><CircularMapPanel embedded mapExpanded={mapExpanded} discoveryItems={filtered} allLive={allLive} actorId={actorId || ""} overlaySuppressed={!mapVisible} hideActivityToggle onOpenNode={async (point: any) => { if (point.kind === "property") { const row = filtered.find(item => item.id === point.selectionRef); if (row) choose(row); return; } const node = point.nodeProjection; const entries = await businessRegistry(allLive); const entry = entries.find(item => item.nodeId === node?.nodeId); update({ selectedRef: point.selectionRef, feedScroll: window.scrollY }); if (entry) navigate(businessPath(entry), { state: { returnTo: location.pathname + location.search, scrollY: window.scrollY } }); else onOpenNode(node?.source || point.raw, node?.name || point.title); }} onOpenProduct={(raw: any) => { const row = filtered.find(item => item.raw?.id === raw?.id); if (row) choose(row); }} onOfferMaterial={(point: any) => { if(point.request){update({needTargetNode:point.nodeProjection?.nodeId||point.nodeProjection?.id||point.raw?.attrs?.nodeId,needType:"general",query:navigation.query||`Consulta sobre ${point.title}`});return;} const row = filtered.find(item => item.id === point.selectionRef); if (row) choose(row); }}/></Suspense> : <div className="ue-map-placeholder"><MapPin size={24} strokeWidth={1}/></div>}</div>
    </section>
    <details hidden={mainStage==='discover'} className="ue-context-options"><summary aria-label="Opciones de exploración">···</summary>{choices.length ? <label>Territorio<select aria-label="Elegir territorio" value={navigation.territoryId || ""} onChange={event => update({ territoryId: event.target.value, catalogLimit: 12 })}><option value="">Toda la red</option>{choices.map(choice => <option key={choice.id} value={choice.id}>{choice.label}</option>)}</select></label> : null}{preferences}<button type="button" onClick={onCreate}>Compartir una necesidad</button>{bookings.issues.length ? <p role="status">Hay nodos con conexión pendiente. Las reservas requieren confirmación de su nodo.</p> : null}{catalogStatus === "offline" || catalogStatus === "partial" ? <p role="status">Catálogo local disponible; sincronización pendiente.</p> : null}</details>
  </div>;
}
