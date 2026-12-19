# Comunicación Viva compartida

El servidor existente de reservas expone también `POST /api/communication/v1`.
El cliente usa esta ruta por defecto, conservando endpoints publicados anteriores.
El proxy HTTPS debe enviar `/api/communication/` al mismo proceso privado de
`server/booking/run.mjs`. El proxy de Vite usa `127.0.0.1:8787` o la variable
de servidor `UTOPY_COMMUNICATION_PROXY`; no son configuraciones por negocio.

## Configuración única del host

El módulo privado indicado por `UTOPY_BOOKING_HOST_MODULE` debe exportar:

- El Runtime y `authorizeNode` existentes, con mandatos actuales para cada nodo.
- `communication.encryptionKey`: Buffer privado de 32 bytes; custodiar y respaldar
  fuera del frontend y de la base pública. Perder esta clave impide descifrar datos.
- `communication.credentialsFor(nodeId, channel)`: acceso a credenciales custodiadas
  por backend. Nunca resolver por nombre comercial ni devolver secretos al navegador.
- `communication.verifyConsent` y `communication.verifyOperation`: validación real
  del consentimiento, operación, permisos vigentes, límites y autorización de gasto.
- `communication.projectInbound`: puente idempotente hacia los hilos privados del
  inbox existente. Solo devolver `{verified:true, threadId}` tras confirmar publicación.

Configurar una sola `UTOPY_COMMUNICATION_PUBLIC_ORIGIN=https://dominio` permite
generar webhooks Telegram por identificador comprobado del bot:
`/api/communication/v1/webhook/telegram/:botId`.
La tabla de cuentas resuelve el nodeId; la firma/secret del webhook debe coincidir
con su conexión. Las rutas históricas siguen siendo compatibles.

El proceso consume la cola durable y reintenta las proyecciones pendientes. Los
envíos con resultado ambiguo no se reenvían automáticamente: requieren conciliación
para evitar duplicados. Conectar un canal no crea campañas ni automatizaciones.

## Estado real y pendientes

Telegram tiene adaptador Bot API. Chat y teléfono reutilizan funciones existentes.
Meta OAuth/Embedded Signup, Instagram, Messenger, SMS y correo todavía requieren
adaptadores oficiales. No deben anunciarse como conectados o automatizados.
La activación de automatizaciones continúa deshabilitada hasta integrar un ejecutor
autorizado y eventos reales. El puente del inbox requiere implementación del host.

No se verificó ningún proveedor real ni cuentas comerciales Bassi/LUA. Las pruebas
locales usan fixtures explícitas y verifican contratos, aislamiento y HTTP, no una
integración comercial. Para aceptación final faltan despliegue HTTPS, configuración
privada, autorización de cuentas reales y recepción/respuesta verificadas por nodo.

Prueba local: `node --experimental-sqlite tests/verify-communication-viva.mjs`.


Meta: el endpoint universal GET/POST ya está implementado en `/api/communication/v1/webhooks/meta`. La guía [META-WEBHOOK.txt](./META-WEBHOOK.txt) detalla variables privadas, proxy, idempotencia y pruebas. Esto no conecta automáticamente cuentas ni sustituye OAuth/Embedded Signup ni el puente real al inbox. La comprobación pública sobre market.utopy.live devolvió HTML de la SPA; sigue pendiente desplegar y verificar el backend HTTPS.
