import { useCallback, useSyncExternalStore } from "react";
import {interpretProductionIntent} from './productionIntent.mjs';

export type RoutePoint={label:string;lat:number;lng:number;source?:string};
export type LivingSpaceNavigation = {
  routeOrigin?:RoutePoint;routeDestination?:RoutePoint;mapPicking?:"origin"|"destination"|"";
  query: string; mode: string; projection: "feed" | "orbit" | "map";
  selectedRef: string; feedScroll: number; exploreAll: boolean; homeFilter: string;
  personalized?: boolean; hiddenProductIds?: string[];
  explorerModule?: string; explorerCategory?: string;
  mtModule?: string; mtCategory?: string; territoryId?: string;
  experienceMode?: "explore" | "catalog";
  homeIntent?: 'welcome'|'buy'|'services'|'nearby'|'discover';
  catalogLimit?: number;
  conversationOpen?: boolean;
  mapOrigin?:{lat:number;lng:number};
  mapCenter?:{lat:number;lng:number};
  mapZoom?:number;
  needTargetNode?:string;needType?: string;needOriginRef?: string;needDestinationRef?: string;
};
const initial: LivingSpaceNavigation = { query: "", mode: "all", projection: "feed", selectedRef: "", feedScroll: 0, exploreAll: false, homeFilter: "Todo" };
// UI navigation only. Entities remain in mt.liveStore; private intent is not persisted or replicated.
const contexts = new Map<string, LivingSpaceNavigation>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export function canonicalSpaceRef(point: any): string {
  return String(point?.selectionRef || point?.raw?.id || point?.sourceDvId || point?.id || "");
}
export function useLivingSpaceNavigation(actorId = "") {
  const key = actorId || "anonymous";
  const state = useSyncExternalStore(subscribe, () => contexts.get(key) || initial, () => initial);
  const update = useCallback((patch: Partial<LivingSpaceNavigation>) => {
    const prior = contexts.get(key) || initial;
    if (Object.entries(patch).every(([field, value]) => prior[field as keyof LivingSpaceNavigation] === value)) return;
    contexts.set(key, { ...prior, ...patch });
    while (contexts.size > 8) contexts.delete(contexts.keys().next().value!);
    listeners.forEach((listener) => listener());
  }, [key]);
  return [state, update] as const;
}
export function interpretSpaceCommand(value: string): { projection?: LivingSpaceNavigation["projection"]; query?: string; create?: boolean; task?:string } {
  const text = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  if (/^(?:quiero )?ver donde queda/.test(text)) return { projection: "map" };
  if (/^mostrame lo que necesito[.!?]?$/.test(text)) return { query: "" };
  if (/^(?:llevame|ir|mostrame|ver|abrir).*(?:orbita|mapa circular)/.test(text)) return { projection: "orbit" };
  if (/^(?:llevame|ir|mostrame|ver|abrir).*(?:donde queda|geografico|el mapa)/.test(text)) return { projection: "map" };
  if (/^(?:llevame|ir|mostrame|ver|abrir).*(?:feed|inicio)/.test(text)) return { projection: "feed" };
  const actions=interpretProductionIntent(text);
  const explicit:Record<string,RegExp>={node:/crear|nuevo|empresa/,content:/subir|publicar|crear/,schedule:/cambiar|editar|actualizar/,find:/mi nodo|vincular/,communication:/responder|abrir|mis mensajes|mis conversaciones/,resume:/ofrecer|mi curriculum|mis habilidades/,service:/ofrecer|atender/,collect:/cobrar|mi valor/,collaborate:/colabor/,product:/vender|publicar/};
  const task=['node','content','schedule','find','communication','resume','service','collect','collaborate','product'].find(id=>actions.some(action=>action.id===id)&&explicit[id].test(text));
  if(task)return {create:true,task};
  return { query: value.trim().slice(0, 500) };
}
