import React, { useEffect, useMemo, useRef, useState } from "react";
import styled from "styled-components";
import { MapContainer, TileLayer, Marker, Polyline, ZoomControl, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { LocateFixed } from "lucide-react";
import "leaflet/dist/leaflet.css";
import { measureDev } from "../utils/devPerformance";
import { createTileRecoveryHandlers } from "./mapTileRecovery";

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const BACKUP_TILES = "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png";
const MAX_MARKERS = 160;

const Layer = styled.div`
  position:absolute;inset:0;
  .leaflet-container{width:100%;height:100%;background:#eef4f1;font-family:inherit}
  .leaflet-control-attribution{background:rgba(255,255,255,.78)!important;color:rgba(15,23,42,.55)!important;border-radius:999px 0 0 0;padding:3px 8px;font-size:10px}
  .leaflet-control-attribution a{color:#0891b2!important}
  .leaflet-control-zoom{border:0!important;overflow:hidden;border-radius:18px!important;box-shadow:0 12px 34px rgba(0,0,0,.16)}
  .leaflet-top.leaflet-left{top:auto;left:auto;right:14px;bottom:155px}
  .leaflet-control-zoom a{background:rgba(255,255,255,.88)!important;color:#172444!important;border:0!important}
`;

function Tiles({ onUnavailable, retry }) {
  const [backup, setBackup] = useState(false);
  useEffect(() => { setBackup(false); onUnavailable(false); }, [retry, onUnavailable]);
  const handlers = useMemo(() => createTileRecoveryHandlers({
    backup,
    onReady: () => onUnavailable(false),
    onFallback: () => setBackup(true),
    onUnavailable: () => onUnavailable(true),
  }), [backup, retry, onUnavailable]);
  return <TileLayer key={`${retry}:${backup ? "backup" : "main"}`} url={backup ? BACKUP_TILES : TILES} maxZoom={19} attribution={backup ? '&copy; OpenStreetMap contributors, Humanitarian OpenStreetMap Team' : '&copy; OpenStreetMap contributors'} eventHandlers={handlers} />;
}

function FocusAuthorizedOrigin({origin, restored}) {
  const map = useMap();
  const initial = useRef(restored ? `${origin?.lat}:${origin?.lng}` : null);
  useEffect(() => {
    const key = `${origin?.lat}:${origin?.lng}`;
    if (initial.current === key) return;
    initial.current = key;
    if (Number.isFinite(origin?.lat) && Number.isFinite(origin?.lng)) map.setView([origin.lat, origin.lng], Math.max(14, map.getZoom()), {animate:false});
  }, [map, origin?.lat, origin?.lng]);
  return null;
}

function MapPointSelection({picking,onPick,onCancel}){
  const control=useRef(null);
  const map=useMapEvents({click:event=>{if(picking){const point=map.wrapLatLng(event.latlng);onPick?.({lat:point.lat,lng:point.lng});}}});
  useEffect(()=>{if(control.current){L.DomEvent.disableClickPropagation(control.current);L.DomEvent.disableScrollPropagation(control.current);}},[picking]);
  useEffect(()=>{
    if(!picking)return;
    const drag=map.dragging.enabled(),zoom=map.touchZoom.enabled();
    map.dragging.enable();map.touchZoom.enable();map.getContainer().focus({preventScroll:true});
    const cancel=event=>{if(event.key==='Escape')onCancel?.();};window.addEventListener('keydown',cancel);
    return()=>{if(!drag)map.dragging.disable();if(!zoom)map.touchZoom.disable();window.removeEventListener('keydown',cancel);};
  },[map,picking]);
  return picking?<div ref={control} className="ue-map-pick"><b>{picking==='origin'?'Elegí el origen':'Elegí el destino'}</b><span>Mové el mapa y tocá un punto.</span><div><button type="button" onClick={event=>{event.stopPropagation();const center=map.wrapLatLng(map.getCenter());onPick?.({lat:center.lat,lng:center.lng});}}>Usar el centro</button><button type="button" onClick={event=>{event.stopPropagation();onCancel?.();}}>Cancelar</button></div></div>:null;
}

function EmbeddedMapGestures({ interactive, picking }) {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const pointer = window.matchMedia('(pointer: coarse)');
    function syncDragging() {
      if (interactive || picking || !pointer.matches) map.dragging.enable();
      else map.dragging.disable();
    }
    function wheel(event) {
      if (!interactive && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      map.setZoomAround(map.mouseEventToContainerPoint(event),
        Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), map.getZoom() - Math.sign(event.deltaY) * 0.5)));
    }
    syncDragging();
    pointer.addEventListener('change', syncDragging);
    container.addEventListener('wheel', wheel, { passive: false });
    return () => {
      pointer.removeEventListener('change', syncDragging);
      container.removeEventListener('wheel', wheel);
    };
  }, [map, interactive, picking]);
  return null;
}
const routeIcon=label=>L.divIcon({className:'utopy-route-marker',html:`<span>${label}</span>`,iconSize:[32,32],iconAnchor:[16,32]});
function FitPoints({ points, selected, preserveViewport, restored }) {
  const map = useMap();
  const initialized = useRef(restored);
  const geometry = JSON.stringify(points.map(point => [point.id, point.lat, point.lng]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
  const selection = JSON.stringify([selected?.id, selected?.lat, selected?.lng]);
  useEffect(() => {
    if (preserveViewport && initialized.current) return;
    const timer = window.setTimeout(() => {
      if (!points.length) return;
      initialized.current = true;
      map.invalidateSize({pan:false});
      if (!preserveViewport && selected && Number.isFinite(selected.lat) && Number.isFinite(selected.lng)) { map.setView([selected.lat, selected.lng], Math.max(map.getZoom(), 13)); return; }
      if (points.length === 1) { map.setView([points[0].lat, points[0].lng], 14); return; }
      if (points.length > 1) map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [72, 72], maxZoom: 14 });
    }, 80);
    const preserve = () => { if (preserveViewport) { initialized.current = true; window.clearTimeout(timer); } };
    const container = map.getContainer();
    container.addEventListener("pointerdown", preserve);
    container.addEventListener("wheel", preserve, {passive:true});
    return () => { window.clearTimeout(timer); container.removeEventListener("pointerdown", preserve); container.removeEventListener("wheel", preserve); };
  }, [map, geometry, selection, preserveViewport]);
  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>{if(entry.contentRect.width&&entry.contentRect.height)map.invalidateSize({animate:false,pan:true,debounceMoveend:true});});
    observer.observe(map.getContainer());return()=>observer.disconnect();
  },[map]);
  return null;
}

function Viewport({ onChange }) {
  const timer = useRef(null);
  const map = useMapEvents({ moveend: schedule, zoomend: schedule });
  function schedule() {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (!map.getContainer().clientWidth || !map.getContainer().clientHeight) return;
      const bounds = map.getBounds().pad(.18);
      const center = map.getCenter();
      onChange({ north: bounds.getNorth(), south: bounds.getSouth(), east: bounds.getEast(), west: bounds.getWest(), zoom: map.getZoom(), center: {lat:center.lat,lng:center.lng} });
    }, 140);
  }
  useEffect(() => { schedule(); return () => { if (timer.current) window.clearTimeout(timer.current); }; }, [map]);
  return null;
}

function CenterMapButton({ origin, selected, points }) {
  const map = useMap();
  const button = useRef(null);
  useEffect(() => { L.DomEvent.disableClickPropagation(button.current); }, []);

  function centerMap() {
    const target = [selected, origin].find(point => Number.isFinite(point?.lat) && Number.isFinite(point?.lng));
    if (target) map.panTo([target.lat, target.lng]);
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points.map(point => [point.lat, point.lng])), { padding: [48, 48], maxZoom: 14 });
    else if (points.length === 1) map.panTo([points[0].lat, points[0].lng]);
    else map.setView([-24.0676, -54.3101], 13);
  }

  return <button ref={button} className="ue-map-center" type="button" aria-label="Centrar mapa" title="Centrar mapa" onClick={centerMap}><LocateFixed size={19} aria-hidden="true"/></button>;
}

function family(kind) {
  if (/demand|need|intent/.test(kind)) return "need";
  if (/delivery/.test(kind)) return "delivery";
  if (/person|capability|work/.test(kind)) return "work";
  if (/node|offer/.test(kind)) return "offer";
  return kind;
}

function markersInView(points, viewport) {
  const visible = viewport ? points.filter((p) => p.lat <= viewport.north && p.lat >= viewport.south && p.lng <= viewport.east && p.lng >= viewport.west) : points;
  const zoom = viewport?.zoom || 13;
  const cell = zoom <= 10 ? .16 : zoom <= 12 ? .07 : zoom <= 14 ? .025 : zoom <= 15 ? .01 : 0;
  if (!cell) return [...visible].sort((a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)) || Number(b.timestamp || 0) - Number(a.timestamp || 0)).slice(0, MAX_MARKERS);
  const groups = new Map();
  for (const point of visible) {
    const key = `${family(point.kind)}:${Math.floor(point.lat / cell)}:${Math.floor(point.lng / cell)}`;
    const group = groups.get(key) || [];
    group.push(point); groups.set(key, group);
  }
  return Array.from(groups.entries()).map(([key, members]) => {
    if (members.length === 1) return members[0];
    const lead = members.find((point) => point.active) || members[0];
    return { ...lead, id: `cluster:${key}`, lat: members.reduce((sum, p) => sum + p.lat, 0) / members.length, lng: members.reduce((sum, p) => sum + p.lng, 0) / members.length, title: `${members.length} opciones cerca`, subtitle: "Acercate para verlas", clusterCount: members.length, clusterMembers: members, active: false };
  }).sort((a, b) => Number(b.clusterCount || 1) - Number(a.clusterCount || 1)).slice(0, MAX_MARKERS);
}

function symbol(kind) {
  if (/delivery/.test(kind)) return "🚚";
  if (/property/.test(kind)) return "🏠";
  if (/finance/.test(kind)) return "◈";
  if (/work|capability/.test(kind)) return "✦";
  if (/need|demand|intent/.test(kind)) return "◌";
  return "●";
}

function MapMarker({ point, onSelect }) {
  const map = useMap();
  const content = String(point.clusterCount || symbol(point.kind));
  const icon = useMemo(() => L.divIcon({ className: "utopy-geographic-marker", html: `<span>${content}</span>`, iconSize: [38, 38], iconAnchor: [19, 19] }), [content]);
  const click = () => {
    if (point.clusterMembers?.length > 1) map.fitBounds(L.latLngBounds(point.clusterMembers.map((member) => [member.lat, member.lng])), { padding: [54, 54], maxZoom: 16 });
    else onSelect(point);
  };
  return <Marker position={[point.lat, point.lng]} icon={icon} eventHandlers={{ click }} />;
}

export default function CircularGeographicMap({ points, selected, linkedPoints, liveMatches, onSelect, overlaySuppressed, origin, embedded = false, interactive = false, picking, onPick, onCancelPick, routeOrigin, routeDestination, onCenter, savedCenter, savedZoom }) {
  const [viewport, setViewport] = useState(null);
  useEffect(()=>{if(viewport)onCenter?.(viewport.center, viewport.zoom);},[viewport]);
  const [unavailable, setUnavailable] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const reconnect = () => setRetry(value => value + 1);
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, []);
  const rendered = useMemo(() => measureDev("utopy.map.markerDerivation", () => markersInView(points, viewport)), [points, viewport]);
  const restored=useRef(Number.isFinite(savedCenter?.lat)&&Number.isFinite(savedCenter?.lng));
  const center = restored.current ? [savedCenter.lat,savedCenter.lng] : origin && Number.isFinite(origin.lat) ? [origin.lat, origin.lng] : points.length ? [points[0].lat, points[0].lng] : [-24.0676, -54.3101];
  const selectedLocated = Number.isFinite(selected?.lat) && Number.isFinite(selected?.lng);
  return <Layer>
    <style>{`.utopy-geographic-marker{background:transparent;border:0}.utopy-geographic-marker span{width:38px;height:38px;display:grid;place-items:center;border-radius:50%;background:#fff;border:2px solid #ceb17d;box-shadow:0 7px 19px #18223830;color:#1b2740;font-weight:900;font-size:17px}`}</style>
    <MapContainer center={center} zoom={restored.current && Number.isFinite(savedZoom) ? savedZoom : 13} zoomControl={false} scrollWheelZoom={!embedded} dragging touchZoom zoomSnap={0.25} wheelDebounceTime={40} style={{ height: "100%", width: "100%" }}>
      {embedded && <EmbeddedMapGestures interactive={interactive} picking={Boolean(picking)}/>}
      <Tiles onUnavailable={setUnavailable} retry={retry} />
      {!overlaySuppressed ? <ZoomControl position="topleft" zoomInTitle="Acercar" zoomOutTitle="Alejar" /> : null}
      {embedded && <CenterMapButton origin={origin} selected={selected} points={points}/>}
      <FitPoints points={points} selected={selected} preserveViewport={embedded} restored={restored.current} /><FocusAuthorizedOrigin origin={origin} restored={restored.current}/>
      <MapPointSelection picking={picking} onPick={onPick} onCancel={onCancelPick}/>
      {routeOrigin&&Number.isFinite(routeOrigin.lat)&&Number.isFinite(routeOrigin.lng)?<Marker position={[routeOrigin.lat,routeOrigin.lng]} icon={routeIcon('A')} title={`Origen: ${routeOrigin.label}`} alt="Origen"/>:null}
      {routeDestination&&Number.isFinite(routeDestination.lat)&&Number.isFinite(routeDestination.lng)?<Marker position={[routeDestination.lat,routeDestination.lng]} icon={routeIcon('B')} title={`Destino: ${routeDestination.label}`} alt="Destino"/>:null}
      <Viewport onChange={setViewport} />
      {rendered.map((point) => <MapMarker key={point.id} point={point} onSelect={picking?point=>onPick?.({lat:point.lat,lng:point.lng}):onSelect} />)}
      {selectedLocated ? linkedPoints.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)).map((p) => <Polyline key={`link:${p.id}`} positions={[[selected.lat, selected.lng], [p.lat, p.lng]]} pathOptions={{ color: "#22a8a0", weight: 2, opacity: .7, dashArray: "7 8" }} />) : null}
      {selectedLocated ? liveMatches.filter((match) => Number.isFinite(match.point?.lat) && Number.isFinite(match.point?.lng)).map((match) => <Polyline key={`match:${match.id}`} positions={[[selected.lat, selected.lng], [match.point.lat, match.point.lng]]} pathOptions={{ color: "#8479d8", weight: 2, opacity: .6, dashArray: "4 8" }} />) : null}
    </MapContainer>
    {unavailable ? <div role="status" className="absolute bottom-24 left-1/2 z-[600] -translate-x-1/2 rounded-2xl bg-white/95 px-4 py-2 text-xs font-bold text-slate-700 shadow-lg">No pudimos cargar el fondo. Los nodos siguen disponibles. <button type="button" onClick={() => setRetry(value => value + 1)} className="min-h-11 px-3 underline">Reintentar</button></div> : null}
  </Layer>;
}
