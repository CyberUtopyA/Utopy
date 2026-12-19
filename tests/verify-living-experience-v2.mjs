import assert from "node:assert/strict";
import { createServer } from "vite";
const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
try {
  const { filterLivingExploration: filter, explorationNeedPatch: need, projectExplorationNodes } = await server.ssrLoadModule("/src/utopy/livingExploration.ts");
  const { projectCatalogOrbit } = await server.ssrLoadModule("/src/social/livingHighlightsOrbit.ts");
  const { canonicalSpaceRef } = await server.ssrLoadModule("/src/utopy/livingSpaceNavigation.ts");
  const {isPublicLivingDV}=await server.ssrLoadModule('/src/utopy/livingNodeProjection.ts');
  const {discoverySlugs,refreshDiscoveryNodes}=await server.ssrLoadModule('/src/booking/discoverySources.ts');
  assert.deepEqual(discoverySlugs({schema:'utopy.discovery.sources/1',slugs:['bassi','lua','bassi','../private','https://bad.test']}),['bassi','lua']);
  assert.deepEqual(discoverySlugs({slugs:['bassi']}),[]);
  const loaded=[];const hydration=await refreshDiscoveryNodes(async()=>({ok:true,json:async()=>({schema:'utopy.discovery.sources/1',slugs:['bassi','lua']})}),async slug=>{loaded.push(slug);if(slug==='lua')throw Error('offline');return {public:true};});assert.deepEqual(loaded,['bassi','lua']);assert.equal(hydration[0].status,'fulfilled');assert.equal(hydration[1].status,'rejected');
  const {projectTerritorialNodes}=await server.ssrLoadModule('/src/booking/territorialBooking.ts');
  const entry=(nodeId,name,activity,status='active')=>({nodeId,name,slug:name.toLowerCase(),manifest:{id:nodeId,kind:'node.manifest',attrs:{nodeId,activity,status,capabilities:[activity]},meta:{scopes:['public']}}});
  const published=[entry('n:bassi','Bassi','Barberia y cortes'),entry('n:lua','LUA','Masajes y estetica'),entry('n:new','Nuevo','Programacion'),entry('n:paused','Pausado','Spa','paused')];
  const publicNodes=projectTerritorialNodes(published);
  assert.equal(publicNodes.length,3);
  assert.equal(filter(publicNodes,{query:'Necesito un servicio de peluqueria'})[0]?.title,'Bassi');
  assert.equal(filter(publicNodes,{query:'Spa'})[0]?.title,'LUA');
  assert.equal(filter(publicNodes,{query:'programacion'})[0]?.title,'Nuevo');
  assert.equal(filter(publicNodes,{query:'hamburguesa'}).length,0);
  assert.equal(filter(publicNodes,{explorerModule:'Servicios'}).length,3);
  assert.equal(projectTerritorialNodes([...published,entry('n:auto','Agregado','Electricidad')]).length,4);
  const raw = (id, category) => ({ id, kind: "mt:producto", attrs: { title: id, category, sellerNodeId: "node:test" }, meta: { scopes: ["public"] } });
  const food = { id: "food:1", title: "Hamburguesa", category: "Comida", seller: "Nodo de prueba", sellerNodeId: "node:test", raw: raw("food:1", "Comida") };
  const booking = { id: "service:1", title: "Masaje", category: "Bienestar", catalogCategory: "Bienestar", viewKind: "booking", bookable: true, href: "/n/test?service=1", seller: "Nodo de prueba", sellerNodeId: "node:test", raw: { id: "manifest:test", kind: "node.manifest", attrs: { nodeId: "node:test" }, meta: { scopes: ["public"] } } };
  const haircut = { ...booking, id: "service:2", title: "Peluquería", catalogCategory: "Belleza", bookable: false, href: "/n/test?service=2" };
  const item = { id: "product:1", title: "Lámpara", category: "Hogar", seller: "Otro nodo", sellerNodeId: "node:other", raw: raw("product:1", "Hogar") };
  const rows = [food, booking, haircut, item, food];
  assert.equal(filter(rows, {}).length, 4, "Una opción no se duplica");
  assert.deepEqual(filter(rows, { explorerModule: "Comer" }).map(row => row.id), [food.id]);
  assert.deepEqual(filter(rows, { explorerModule: "Servicios", explorerCategory: "Belleza" }).map(row => row.id), [haircut.id]);
  assert.equal(need("Tengo hambre", rows).explorerModule, "Comer");
  assert.equal(need("Quiero un masaje", rows).explorerModule, "Servicios");
  assert.equal(need("Busco peluquería", rows).explorerModule, "Servicios");
  assert.equal(filter(rows, need("Necesito algo inexistente", rows)).length, 0);
  assert.equal(filter(rows, { hiddenProductIds: [food.id] }).length, 3);
  const filtered = filter(rows, need("Quiero un masaje", rows));
  const orbit = projectCatalogOrbit(filtered);
  assert.deepEqual(orbit.map(row => row.selectionRef), filtered.map(row => row.id));
  assert.deepEqual(orbit[0].context, [], "El visor recibe el contrato completo, sin contexto inventado");
  assert.equal(orbit[0].actionRefs[0].label, "Agendar");
  assert.equal(orbit[0].actionRefs[0].path, booking.href);
  assert.equal(projectCatalogOrbit([haircut])[0].actionRefs[0].label, "Consultar");
  const nodes = projectExplorationNodes(filtered, [], booking.id);
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].point.lat, undefined, "No se inventa ubicación");
  assert.equal(canonicalSpaceRef(nodes[0].point), booking.id, "Mapa y carrusel seleccionan la misma referencia");
  const located = projectExplorationNodes([food], [{ id: "node:test", name: "Nodo de prueba", presence: { lat: -25.3, lng: -57.6 } }]);
  assert.equal(located[0].point.lat, -25.3);
  const properties = [
    {id:'property:1',title:'Espacio uno',viewKind:'property',sellerNodeId:'node:test',raw:{location:[-25.31,-57.61]}},
    {id:'property:2',title:'Espacio dos',viewKind:'property',sellerNodeId:'node:test',raw:{location:[-25.32,-57.62]}},
    {id:'property:3',title:'Espacio sin nodo',viewKind:'property',raw:{location:[-25.33,-57.63]}},
    {id:'property:4',title:'Sin coordenadas',viewKind:'property',raw:{}},
  ];
  const mappedProperties = projectExplorationNodes([...properties,food],[]);
  assert.equal(mappedProperties.length,5,'Las propiedades mantienen su ubicación individual, sin agruparse por comercio');
  assert.equal(mappedProperties[0].point.kind,'property');
  assert.equal(mappedProperties[0].point.lat,-25.31);
  assert.equal(mappedProperties[1].point.lat,-25.32);
  assert.equal(mappedProperties[2].point.lat,-25.33,'No se exige un nodo vendedor para ubicar una propiedad publicada');
  assert.equal(mappedProperties[3].point.lat,undefined,'No inventar posiciones');
  assert.equal(canonicalSpaceRef(mappedProperties[0].point),'property:1');
  const mobility={id:'mobility:test',title:'Traslados',seller:'Nodo de prueba',category:'Servicios',catalogCategory:'Traslados',viewKind:'mobility',href:'/n/test?mobility=1',raw:{id:'manifest:mobility',kind:'node.manifest',attrs:{capabilities:['utopy.mobility/1']}}};
  assert.equal(filter([mobility],need('Necesito un transporte',[mobility])).length,1);
  assert.equal(filter([mobility],need('Llevame al centro',[mobility])).length,1);
  assert.equal(projectCatalogOrbit([mobility])[0].actionRefs[0].label,'Solicitar traslado');
  assert.equal(projectCatalogOrbit([mobility])[0].actionRefs[0].path,mobility.href);
  assert.equal(isPublicLivingDV({kind:'node.location',attrs:{publicLocation:true}}),false,'Location needs explicit public scope');
  assert.equal(isPublicLivingDV({kind:'node.location',attrs:{publicLocation:true},meta:{scopes:['participants']}}),false);
  assert.equal(isPublicLivingDV({kind:'node.location',attrs:{publicLocation:true},meta:{scopes:['public']}}),true);
  console.log("Living Experience V2: categorías, necesidades naturales, resultados únicos, reservas reales y sincronización mapa/carrusel aprobados.");
} finally { await server.close(); }
