import {deterministicNeed} from './needInterpreter.mjs';
import { explorerCategory, explorerModuleMatches } from "./livingExplorer";
import { matchTerritoryQuery, mtIntentionMatches, territoryIdOf } from "./territoryDiscovery";
import type { LivingSpaceNavigation } from "./livingSpaceNavigation";
import { publicGeoPoint } from "./territorialCompatibility";

export const explorationCategories = ["Comer", "Comprar", "Servicios", "Capital", "Explorar"] as const;

/** Shared view filters over the existing catalog adapters. Owns no entities or subscriptions. */
export function filterLivingExploration(items: any[], navigation: Partial<LivingSpaceNavigation>) {
  const seen = new Set<string>();
  return items.filter(item => {
    if (!item?.id || seen.has(item.id) || item.available === false) return false;
    if (navigation.hiddenProductIds?.includes(item.id)) return false;
    if (navigation.explorerModule && !explorerModuleMatches(item, navigation.explorerModule)) return false;
    if (navigation.explorerCategory && navigation.explorerCategory !== "__all__" && explorerCategory(item) !== navigation.explorerCategory) return false;
    if (navigation.mtModule && !mtIntentionMatches(item, navigation.mtModule)) return false;
    if (navigation.mtCategory && navigation.mtCategory !== "__all__" && (item.catalogCategory || explorerCategory(item) || item.title) !== navigation.mtCategory) return false;
    if (navigation.territoryId && territoryIdOf(item.territorySource || item.raw) !== navigation.territoryId) return false;
    if (!(deterministicNeed(navigation.query || "").type === "mobility" && item.viewKind === "mobility") && !matchTerritoryQuery(item, navigation.query || "")) return false;
    seen.add(item.id); return true;
  });
}

/** Category follows matching published content; no list of professions or business names. */
export function explorationNeedPatch(query: string, items: any[]): Partial<LivingSpaceNavigation> {
  const matches = filterLivingExploration(items, { query });
  const modules = ["Comer", "Comprar", "Servicios"].filter(module => matches.length && matches.every(item => explorerModuleMatches(item, module)));
  return { query: query.slice(0, 500), explorerModule: modules.length === 1 ? modules[0] : "", explorerCategory: "", mtModule: "", mtCategory: "", exploreAll: !query.trim(), catalogLimit: 12, experienceMode: query.trim() ? "catalog" : "explore" };
}

/** Node/coordinate projection using the same filtered catalog and existing public identity. */
export function projectExplorationNodes(items: any[], nodes: any[], selectedRef = "") {
  const groups = new Map<string, any[]>();
  const properties: any[] = [];
  for (const item of items) {
    if (item.viewKind === 'property') {
      const coords = publicGeoPoint(item.territorySource || item.raw);
      properties.push({point:{id:`exploration:property:${item.id}`,selectionRef:item.id,kind:'property',title:item.title,subtitle:item.price || item.seller,raw:item.raw,image:item.image,lat:coords?.lat,lng:coords?.lng,catalogRows:[item]},domain:'spaces',score:0,distanceKm:null});
      continue;
    }
    const id = item.sellerNodeId || item.raw?.attrs?.nodeId;
    if (!id) continue;
    const rows = groups.get(id) || []; rows.push(item); groups.set(id, rows);
  }
  return [...properties, ...[...groups].map(([id, rows]) => {
    const row = rows.find(item => item.id === selectedRef) || rows[0];
    const node = nodes.find(item => [item.id, item.nodeId, item.actorId, ...(item.aliases || [])].includes(id));
    const coords = node?.presence || publicGeoPoint(row.territorySource || row.raw);
    return { point: { id: `exploration:${id}`, selectionRef: row.id, kind: "node", title: node?.name || row.seller, subtitle: `${rows.length} opciones publicadas`, raw: row.raw, nodeProjection: node, lat: coords?.lat, lng: coords?.lng, catalogRows: rows }, domain: "commerce", score: 0, distanceKm: null };
  })];
}
