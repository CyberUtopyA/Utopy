import LoadingState from './LoadingState';
import React, { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { projectLivingHighlights, highlightSession, readHighlightPreferences, writeHighlightPreferences, type HighlightPreferences } from "../social/livingHighlights";
import "./livingHighlights.css";
import "./livingHighlightsRail.css";
import LivingHighlightsOrbit from "./LivingHighlightsOrbit";
import { projectHighlightsOrbit, projectCatalogOrbit } from "../social/livingHighlightsOrbit";
import { useLivingSpaceNavigation } from "../utopy/livingSpaceNavigation";
const Viewer = lazy(() => import("./LivingHighlightsViewer"));

export default function LivingHighlights({ allLive, actor, navigationActorId, catalogItems, onOpenCatalogItem, nodeId, syncing = false, variant = "rail", children }: { allLive: any[]; actor?: any; navigationActorId?: string; catalogItems?: any[]; onOpenCatalogItem?:(item:any)=>void; nodeId?: string; syncing?: boolean; variant?: "rail" | "avatar"; children?: React.ReactNode }) {
  const actorId = String(actor?.actorId || actor?.id || "device");
  const [preferences, setPreferences] = useState(() => readHighlightPreferences(actorId));
  const [session, setSession] = useState<string[] | null>(null);
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [now, setNow] = useState(Date.now);
  useEffect(() => { setPreferences(readHighlightPreferences(actorId)); setSession(null); }, [actorId]);
  useEffect(() => { const status = () => { setOffline(!navigator.onLine); setNow(Date.now()); }; window.addEventListener("online", status); window.addEventListener("offline", status); window.addEventListener("focus", status); return () => { window.removeEventListener("online", status); window.removeEventListener("offline", status); window.removeEventListener("focus", status); }; }, []);
  const directCatalog = Boolean(catalogItems && variant === "rail" && !nodeId);
  const highlights = useMemo(() => directCatalog ? [] : projectLivingHighlights(allLive, { actor, preferences, now }), [directCatalog, allLive, actor, preferences, now]);
  const visible = useMemo(() => nodeId ? highlights.filter((h) => h.nodeId === nodeId) : highlights, [nodeId, highlights]);
  const [navigation, updateNavigation] = useLivingSpaceNavigation(navigationActorId ?? actor?.actorId ?? actor?.id ?? "");
  const orbit = useMemo(() => (catalogItems ? projectCatalogOrbit(catalogItems) : projectHighlightsOrbit(visible, allLive, navigation)).filter(item => !preferences.hidden.includes(item.highlightId) && !preferences.mutedNodes.includes(item.nodeId)), [catalogItems, visible, allLive, navigation.query, navigation.explorerModule, navigation.explorerCategory, navigation.mtModule, navigation.mtCategory, navigation.territoryId, navigation.hiddenProductIds, preferences.hidden, preferences.mutedNodes]);
  const rail = variant === "rail" && !nodeId;
  const openOrbit = (id?: string) => {
    const index = Math.max(0, orbit.findIndex(item => id ? item.highlightId === id : item.selectionRef === navigation.selectedRef));
    if (orbit[index]) updateNavigation({ selectedRef: orbit[index].selectionRef });
    setSession(orbit.slice(index, index + 15).map(item => item.highlightId));
  };
  const openCatalogAction=(highlight:any,ref:any)=>{if(ref.kind!=='open'||!onOpenCatalogItem)return false;const row=catalogItems?.find(item=>item.id===highlight.selectionRef||highlight.sourceRefs?.includes(item.raw?.id||item.id));if(!row)return false;setSession(null);onOpenCatalogItem(row);return true;};
  const update = (next: HighlightPreferences) => { writeHighlightPreferences(actorId, next); setPreferences(next); };
  // A single semantic-expiry timer, not polling or a new subscription.
  useEffect(() => { const next = highlights.map((h) => h.expiresAt).filter((at): at is number => Boolean(at && at > Date.now())).sort((a, b) => a - b)[0]; if (!next) return; const timer = window.setTimeout(() => setNow(Date.now()), Math.min(next - Date.now() + 10, 2_147_483_647)); return () => clearTimeout(timer); }, [highlights]);
  const open = (id?: string) => { setNow(Date.now()); setSession(highlightSession(visible, preferences, id)); };
  if (variant === "avatar") return <>
    {visible.length ? <button type="button" className="lh-profile-story" aria-label="Ver novedades de este perfil" onClick={() => open(nodeId)}>{children}<span className="lh-profile-story-dot" aria-hidden="true"/></button> : <span className="lh-profile-no-story">{children}</span>}
    {session ? <Suspense fallback={<LoadingState label="Abriendo novedades…"/>}><Viewer key={actorId} session={session} highlights={rail ? orbit : visible} allLive={allLive} preferences={preferences} onPreferences={update} onClose={() => setSession(null)} offline={offline} onOpenAction={openCatalogAction}/></Suspense> : null}
  </>;
  if (!(rail ? orbit.length : visible.length) && !session) return null;
  return <section className="living-highlights" aria-label="Novedades Vivas">
    {offline ? <p className="lh-status">Mostrando las últimas novedades disponibles.</p> : syncing ? <LoadingState compact label="Actualizando novedades"/> : null}
    {nodeId ? <div className="lh-profile-items">{visible.slice(0, 3).map((h) => <button type="button" key={h.highlightId} onClick={() => setSession([h.highlightId, ...visible.filter((other) => other.highlightId !== h.highlightId).map((other) => other.highlightId)].slice(0, 15))}>{h.mediaType === "image" && h.mediaRef ? <img src={h.mediaRef} alt="" loading="lazy"/> : <span>⌁</span>}<b>{h.title}</b></button>)}</div> : <LivingHighlightsOrbit items={orbit} selectedRef={navigation.selectedRef} onSelect={selectedRef => updateNavigation({ selectedRef })} onOpen={item => openOrbit(item.highlightId)}/>}
    {session ? <Suspense fallback={<div className="lh-backdrop"><div><LoadingState label="Preparando novedades"/><button type="button" className="lh-button" onClick={() => setSession(null)}>Cerrar</button></div></div>}><Viewer key={actorId} session={session} highlights={rail ? orbit : visible} allLive={allLive} preferences={preferences} onPreferences={update} onClose={() => setSession(null)} offline={offline} onOpenAction={openCatalogAction}/></Suspense> : null}
  </section>;
}
