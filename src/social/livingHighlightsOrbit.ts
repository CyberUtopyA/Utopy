import { publicHighlightEvidence, safeHighlightMedia, type LivingHighlight } from "./livingHighlights";
import { formatUniversalMoney, projectUniversalProduct } from "../mt/universalProduct";
import { productPathFor, profileHandleForIdentity, productTitle, slugifyProduct } from "../mt/productRoute";
import { readPublishedMerchandising } from "../mt/productMerchandising";

import { explorerCategory, explorerModuleMatches } from "../utopy/livingExplorer";
import { matchTerritoryQuery, mtIntentionMatches, territoryIdOf } from "../utopy/territoryDiscovery";
import type { LivingSpaceNavigation } from "../utopy/livingSpaceNavigation";

export type OrbitHighlight = LivingHighlight & { selectionRef: string; price?: string; thumbnail?: string };

/** Rows have already passed the existing product, public capability or booking adapter. */
export function projectCatalogOrbit(items: any[]): OrbitHighlight[] {
  const seen = new Set<string>();
  const slugCounts = new Map<string, number>();
  items.filter(row => !row.viewKind).forEach(row => { const slug = slugifyProduct(productTitle(row.raw)); slugCounts.set(slug, (slugCounts.get(slug) || 0) + 1); });
  return items.filter(item => item?.id && item.available !== false && !seen.has(item.id) && seen.add(item.id)).map<OrbitHighlight>(item => {
    const raw = item.raw || {}; const a = raw.attrs || {};
    const booking = item.viewKind === "booking";
    const mobility = item.viewKind === "mobility";const node=item.viewKind==="node";
    const capability = item.viewKind === "capability";
    const housing = Array.isArray(raw.rooms);
    const repeated = (slugCounts.get(slugifyProduct(productTitle(raw))) || 0) > 1;
    const path = node || booking || mobility ? item.href : capability ? `/${profileHandleForIdentity(raw, item.seller)}` : housing ? `/skylines/propiedad/${encodeURIComponent(raw.id)}` : productPathFor(raw, repeated ? [raw, raw] : []);
    const thumbnail = safeHighlightMedia(a.thumbnailUrl || a.poster || item.image);
    const summary = [a.description, raw.description, item.title].find(value => typeof value === "string" && value.trim()) || "";
    return { highlightId: `orbit:${item.id}`, selectionRef: item.id, nodeId: item.sellerNodeId || "", nodeName: item.seller || "", avatarRef: "", kind: booking ? "availability" : capability ? "capability" : "catalog", sourceRefs: [raw.id || item.id], title: item.title, summary, price: item.price, thumbnail, mediaRef: thumbnail, mediaType: "image", actionRefs: [{ kind: "open", label: node ? "Ver nodo" : mobility ? "Solicitar traslado" : booking ? item.bookable ? "Agendar" : "Consultar" : capability ? "Consultar" : housing ? "Ver espacio" : "Ver opciones", path }], createdAt: Date.parse(raw.meta?.updatedAt || "") || 0, context: [] };
  });
}

/** A view of the existing public highlights and source DVs, never a second catalog. */
export function projectHighlightsOrbit(highlights: LivingHighlight[], allLive: any[], navigation: Partial<LivingSpaceNavigation> = {}): OrbitHighlight[] {
  const sources = new Map<string, any>();
  for (const dv of allLive) {
    if (!dv?.id) continue;
    const prior = sources.get(dv.id);
    const version = (value: any) => Number(value?.revision ?? value?.meta?.revision ?? value?.meta?.version ?? 0);
    if (!prior || version(dv) > version(prior) || version(dv) === version(prior) && Date.parse(dv.meta?.updatedAt || "") > Date.parse(prior.meta?.updatedAt || "")) sources.set(dv.id, dv);
  }
  const products = [...sources.values()].filter(dv => /^(mt:producto|mt.product|product)$/.test(dv.kind));
  const result: OrbitHighlight[] = []; const seen = new Set<string>();
  for (const highlight of highlights) for (const ref of highlight.sourceRefs) {
    const dv = sources.get(ref); if (!dv || !publicHighlightEvidence(dv)) continue;
    if (navigation.hiddenProductIds?.includes(ref)) continue;
    const a = dv.attrs || {}; const product = /^(mt:producto|mt.product|product)$/.test(dv.kind);
    const view = product ? projectUniversalProduct(dv) : null;
    const key = product ? `${highlight.nodeId}:${view!.productId}` : ref;
    if (seen.has(key)) continue; seen.add(key);
    const title = view?.title || a.title || a.name || a.label || highlight.summary || highlight.title;
    const row = { id: ref, title, seller: highlight.nodeName, category: a.category || a.categoria || dv.meta?.category || dv.kind, viewKind: product ? "product" : "capability", raw: dv };
    if (navigation.hiddenProductIds?.some(id => id === ref || id === view?.productId)) continue;
    if (navigation.explorerModule && !explorerModuleMatches(row, navigation.explorerModule)) continue;
    if (navigation.explorerCategory && navigation.explorerCategory !== "__all__" && explorerCategory(row) !== navigation.explorerCategory) continue;
    if (navigation.mtModule && !mtIntentionMatches(row, navigation.mtModule)) continue;
    if (navigation.mtCategory && navigation.mtCategory !== "__all__" && (a.catalogCategory || explorerCategory(row) || title) !== navigation.mtCategory) continue;
    if (navigation.territoryId && territoryIdOf(dv) !== navigation.territoryId) continue;
    if (navigation.query && !matchTerritoryQuery(row, navigation.query)) continue;
    const thumbnail = safeHighlightMedia(a.thumbnailUrl || a.poster || view?.image || a.image || a.imagen || a.cover || (highlight.mediaType === "image" ? highlight.mediaRef : ""));
    result.push({ ...highlight, highlightId: `${highlight.highlightId}:orbit:${ref}`, selectionRef: ref, sourceRefs: [ref], title,
      summary: view?.description || a.description || highlight.summary, thumbnail,
      mediaRef: safeHighlightMedia(a.videoUrl) || thumbnail, mediaType: safeHighlightMedia(a.videoUrl) ? "video" : "image",
      price: view ? formatUniversalMoney(view.finalPrice, view.currency) : readPublishedMerchandising(dv).finalPrice != null ? formatUniversalMoney(readPublishedMerchandising(dv).finalPrice, a.currency) : undefined,
      actionRefs: view ? [{ kind: "open", label: "Ver opciones", path: productPathFor(dv, products) }] : highlight.actionRefs });
  }
  return result;
}
