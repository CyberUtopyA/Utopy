import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
try {
  const { projectLivingHighlights } = await server.ssrLoadModule("/src/social/livingHighlights.ts");
  const { projectHighlightsOrbit } = await server.ssrLoadModule("/src/social/livingHighlightsOrbit.ts");
  const now = Date.parse("2026-11-27T12:00:00Z");
  const meta = { scopes: ["public"], version: 1, updatedAt: new Date(now).toISOString() };
  const profile = { id: "profile:test", kind: "node.profile", attrs: { nodeId: "utopy.node.test", handle: "test", name: "Nodo de prueba" }, meta };
  const products = Array.from({ length: 12 }, (_, index) => ({ id: `product:${index}`, kind: "mt:producto", attrs: { sellerNodeId: "utopy.node.test", productId: `p:${index}`, title: `Pieza ${index}`, category: "Hogar", price: 15000 + index, currency: "PYG", image: "/test-image.webp", stockQty: 1, createdAt: meta.updatedAt }, meta }));
  const allLive = [profile, ...products];
  const highlights = projectLivingHighlights(allLive, { now });
  const orbit = projectHighlightsOrbit(highlights, allLive);
  assert.equal(highlights.length, 1, "La proyección de historias conserva su agrupación");
  assert.equal(orbit.length, 12, "El carrusel muestra los productos reales de cada grupo");
  assert.equal(new Set(orbit.map(item => item.selectionRef)).size, 12);
  assert.equal(orbit[0].title, "Pieza 0");
  assert.match(orbit[0].price, /15/);
  assert.equal(orbit[0].sourceRefs.length, 1);
  assert.equal(orbit[0].actionRefs[0].path, "/producto/pieza-0");
  assert.equal(projectHighlightsOrbit(highlights, [...allLive, ...products]).length, 12);
  assert.equal(projectHighlightsOrbit(highlights, allLive, { query: "Pieza" }).length, 12);
  assert.equal(projectHighlightsOrbit(highlights, allLive, { query: "Inexistente" }).length, 0);
  assert.equal(projectHighlightsOrbit(highlights, allLive, { explorerModule: "Comer" }).length, 0);
  assert.equal(projectHighlightsOrbit(highlights, allLive, { explorerModule: "Comprar", explorerCategory: "Hogar" }).length, 12);
  assert.equal(projectHighlightsOrbit(highlights, allLive, { hiddenProductIds: ["product:0"] }).length, 11);
  const revoked = { ...products[0], meta: { ...meta, scopes: ["private"], version: 2 } };
  assert.equal(projectHighlightsOrbit(highlights, [...allLive, revoked]).length, 11);
  const video = { ...products[0], attrs: { ...products[0].attrs, videoUrl: "https://example.test/video.mp4", poster: "/poster.webp" } };
  const videoOrbit = projectHighlightsOrbit(projectLivingHighlights([profile, video], { now }), [profile, video]);
  assert.equal(videoOrbit[0].thumbnail, "/poster.webp");
  assert.equal(videoOrbit[0].mediaType, "video");
  assert.equal(videoOrbit[0].selectionRef, products[0].id);
  console.log("Órbita: agrupación compatible, productos únicos, filtros compartidos, revocación, rutas y miniaturas aprobados.");
} finally { await server.close(); }
