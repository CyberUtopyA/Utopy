# Movilidad Viva · MVP

## Cambios

- Contrato `utopy.mobility/1`; no usa la habilitación de Falcon Delivery.
- `POST /api/mobility/v1` en el servidor existente, con la misma Identidad Viva,
  firmas de solicitudes, mandatos, SQLite privado, transacciones y publicación DV.
- Servicio publicado por manifiestos verificables → Servicios / Traslados,
  búsqueda, catálogo, órbita y popup del mapa. No se generan proveedores de muestra.
- Solicitud a un nodo seleccionado → propuestas de sus conductores autorizados →
  aceptación explícita → reserva de dos minutos → confirmación del conductor →
  inicio → finalización. Las propuestas vencen a los diez minutos.
- Índices únicos para conductor y vehículo activos, control de versión,
  idempotencia, límites por pasajero e historial persistente.
- Cancelar durante un viaje solicita confirmación del conductor y conserva la
  asignación hasta resolverla; no libera ficticiamente un vehículo en movimiento.
- Puntos de recogida/destino desde nodos publicados o ubicación solicitada al usuario.
  Antes de asignar, los conductores ven zonas redondeadas y no las etiquetas precisas.
- Ubicación de cada local: Mi Nodo → Gestionar → Ubicación, DV público firmado,
  punto fijo independiente de la ubicación personal y consentimiento explícito.
- Reporte privado de incidentes, cancelación y compartir referencia mediante el
  selector del dispositivo. No se divulgan teléfonos ni coordenadas en esa referencia.
- Eventos privados con `threadId`, participantes y esquema en el mismo journal DV.
  El inbox y Micelio utilizan el Runtime existente; no hay un inbox alternativo.
- La finalización conserva `paymentStatus:unconfirmed`; nunca confirma un cobro.

## Configuración del host y límites operativos

El módulo privado del servidor debe exportar `mobility.verifyEligibility(input)`.
Sin él, toda solicitud real queda bloqueada. La respuesta debe contener:

```js
{
  verified: true,
  nodeId, passengerTransport: true, complianceRef, validUntil,
  // Al comprobar un conductor:
  driverActorId, driverVerified: true, vehicleVerified: true, vehicleId
}
```

El host debe comprobar evidencias administrativas vigentes y revocaciones, no
confiar en una casilla declarada por el propietario. `vehicleId` debe ser estable
entre nodos del mismo host. Los permisos `mobility.drive` se verifican por los
mandatos existentes; `mobility.self` solo permite actuar como pasajero propio.
Publicar la capacidad en un manifiesto no concede por sí solo esa autorización.

Para varios nodos, `runtimeForNode(nodeId)` debe devolver el Runtime autorizado
de ese nodo. El host nunca firma sus eventos con la identidad de otro negocio.
La exclusión transaccional actual cubre el host compartido; servidores independientes
necesitan una autoridad operativa común por conductor/vehículo antes del lanzamiento.

Opcional: `mobility.notificationFor(event)` devuelve mensajes con `nodeId`, canal,
destinatario, texto y operación autorizada. Solo recibe el evento sin coordenadas.
Los mensajes entran a la cola existente de Comunicación Viva, que vuelve a comprobar
conexión, consentimiento y operación. No hay aviso externo confirmado sin proveedor.
Un fallo de este puente no detiene los otros mensajes ya autorizados.

## Dependencias pendientes

- Despliegue HTTPS del servidor, Runtime y mandatos de nodos reales.
- Comprobador administrativo real de conductor, vehículo y requisitos aplicables.
- Confirmación territorial/municipal antes de cualquier lanzamiento. Revisión nacional
  preliminar: [Ley 5016, tránsito y seguridad vial](https://www.bacn.gov.py/leyes-paraguayas/4418/ley-n-5016-nacional-de-),
  [Ley 1590, sistema de transporte](https://www.bacn.gov.py/leyes-paraguayas/1669/ley-n-1590-regula-el-sistema-nacional-de-transporte-y-crea-la-direccion-nacional-de-transporte-dinatran-y-la-secretaria-metropolitana-de-transporte-smt),
  [reforma 7617/2026](https://www.bacn.gov.py/leyes-paraguayas/12961/texto).
  Estas fuentes no sustituyen la determinación del permiso aplicable al servicio
  concreto ni verifican una habilitación de Salto del Guairá u otra municipalidad.
- Proyección y entrega operativas por Runtime/inbox/canales reales del host.
- Geocodificación libre, selección de puntos del viaje sobre el mapa, cálculo de
  rutas y seguimiento en vivo: segunda etapa; no se simulan.
- Pagos electrónicos, comisiones y comprobantes confirmados por proveedor: pendientes.
- No hay conductores reales conectados ni viaje comercial validado en esta entrega.

## Pruebas

`node --experimental-sqlite tests/verify-mobility.mjs`

Prueba SQLite en archivo y HTTP local: consentimiento, ubicaciones, propuesta,
aceptación concurrente, asignación única, vencimiento, privacidad, revocación,
aislamiento por nodo/rol/pasajero, cancelación, reapertura y pago no confirmado.
Usa un verificador administrativo de fixture; no es evidencia de un traslado real.

Las ubicaciones de Bassi y LUA no se han inventado. Requieren vincular sus nodeId
reales y publicar la ubicación autorizada en Mi Nodo → Gestionar → Ubicación.

## Origen y destino libres

El mapa permite elegir coordenadas manualmente (A/B), usar su centro por teclado o buscar un lugar mediante Photon. El texto se envía solo al pulsar Buscar, mediante POST a /api/places/v1; no hay consultas por cada tecla ni GPS preciso enviado al proveedor: solo una zona aproximada redondeada a 0,01 grados para priorizar cercanos. La selección permanece en memoria en el contexto del actor y pasa al formulario de traslado, que vuelve a pedir consentimiento. No publica ubicaciones en el nodo ni calcula rutas o disponibilidad.

El handler compartido vive en server/booking/place-search.mjs, se monta también en Vite y en el servidor existente. En producción hay que dirigir /api/places/v1 a ese servidor. UTOPY_PLACE_SEARCH_URL permite sustituir el endpoint Photon; el servidor limita solicitudes y usa una caché efímera acotada. El servicio público tiene [límites y disponibilidad sin garantía](https://github.com/komoot/photon#demo-server); para volumen se debe configurar un proveedor/instancia propio. El selector manual funciona aunque la búsqueda externa falle. Los resultados incluyen atribución OpenStreetMap.
