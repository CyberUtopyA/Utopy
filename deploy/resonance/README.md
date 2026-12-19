# Resonancia y entrada territorial

La entrada Explorar conserva la experiencia y abre el mapa geográfico. El formulario usa el estado de exploración del actor; no agrega catálogo, identidad, inbox ni mapa. Origen y destino publicados se entregan al flujo de Traslados existente mediante el estado de navegación. No hay geocodificador ni cálculo de rutas nuevo.

## Contratos y consentimiento

`utopy.need/1`, `utopy.proposal/1` y `utopy.agreement/1` son esquemas de los DVs existentes `need.publish`, `work.quote`, `agreement.signature`, `work.status`, `work.outcome`, `work.outcome.verified` y `work.cancelled`. Se publican con `publishAuthorizedDV` hacia el store y transporte existentes. Solo se proyectan firmas verificadas. Las solicitudes se dirigen a los nodos verificables de los resultados actuales; conservan alcance de participantes. No incluyen coordenadas personales.

Una propuesta fija su hash de condiciones, participantes requeridos, capacidades y precio opcional en unidades menores. Cada nodo y solicitante firma por separado. La autoridad del nodo requiere el permiso existente de la identidad, no basta con conocer su ID. Una colaboración no se considera aceptada mientras falte una firma. Cada proveedor declara su propia ejecución/finalización; quien solicita confirma el resultado. No se emiten movimientos económicos ni asignaciones de recursos automáticamente. Estos registros son declaraciones firmadas, no prueba física de ejecución.

La interfaz de respuesta está en Gestionar → Trabajos. Las solicitudes y propuestas del solicitante están dentro del mapa. Se reutilizan los registros de conversaciones/trabajos existentes, sin un inbox paralelo. Para proponer, las capacidades referidas deben tener firmas verificables. El flujo universal bloquea movilidad, delivery, envíos y distribución: esas actividades conservan sus circuitos de elegibilidad/asignación y no se habilitan por un acuerdo genérico.

## Intérprete opcional de SYMBIOSIS

El núcleo existente `SymbiosisCore` admite `needInterpreter` y expone `interpretNeed`. El adaptador del host `server/booking/need-interpreter.mjs` admite un endpoint compatible con chat completions de llama.cpp y un modelo elegido por el operador. No se instala ni descarga un modelo. La salida solo admite tipo y restricciones; no ejecuta acciones ni publica DVs. Campos desconocidos, respuesta inválida, fallo o timeout vuelven a reglas deterministas. No se envía texto a un proveedor sin que el host lo configure.

Evaluación preliminar: [Qwen3-1.7B-GGUF oficial](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF), variante cuantizada Q4 como candidata, contexto inicial 2048 y concurrencia 1 para medir antes de habilitar. Este equipo dispone de unos 5.9 GiB de RAM total; no se encontró llama-server, llama-cli ni Ollama en PATH. No se ejecutó benchmark y no se promete latencia ni memoria disponible. El adaptador permanece opcional; la UI funciona con reglas y búsqueda actuales.

## Verificación y dependencias

`node tests/verify-need-journey.mjs` valida contratos individuales y colaborativos, consentimiento incompleto, hash de condiciones, cancelación, confirmación final y fallback del intérprete. Es evidencia del contrato, no de una operación con proveedores reales.

Pendiente para operación de extremo a extremo: nodos/capacidades firmados y autorizaciones vigentes que publiquen propuestas reales; conectividad Seed/Micelio (el host remoto no resuelve en este entorno); servidor de movilidad con elegibilidad habilitada; adaptadores reales de delivery/envíos/distribución; geocodificación/rutas; motor neuronal instalado/configurado y medido; pruebas con cuentas/nodos operativos y Android físico. La propuesta universal no reemplaza reservas transaccionales de disponibilidad ni una asignación exclusiva de vehículos. Pagos electrónicos continúan sujetos al proveedor y confirmaciones existentes.
