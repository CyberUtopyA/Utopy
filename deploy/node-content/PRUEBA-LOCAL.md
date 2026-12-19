# Acceso rápido y ruleta: prueba local

Desde CMD, en la raíz del proyecto:

    node --experimental-sqlite scripts/start-node-trial.mjs --lua-phone=+595991000001 --bassi-phone=+595991000002

Reemplazar ambos números por los elegidos. El primer arranque genera contraseñas
aleatorias de 24 caracteres y las muestra únicamente en la terminal.
Abrir http://127.0.0.1:5180/prueba-gestion.

- Ingresar con celular y contraseña temporal.
- Cambiar contraseña desde el mismo panel; persiste al reiniciar.
- Crear un sorteo, premios, stock, cupos, giros, fecha y condiciones.
- Confirmar los premios y abrir las inscripciones.
- Salir y usar «Probar inscripción como clienta» con otro número.
- Inscribirse, girar y revisar el resultado registrado.

Los datos se guardan en .utopy-local-trial/trial.sqlite dentro de la carpeta
personal del usuario, fuera del código y de public. --data-dir permite
elegir una carpeta privada distinta. Los reinicios conservan las contraseñas;
no se imprimen nuevamente ni se guardan en texto plano.

Es un host explícito de simulación en loopback, con sesiones HttpOnly,
SameSite=Strict, validación de origen, firmas de solicitudes, contraseñas scrypt
y permisos separados por nodo. Sus autorizaciones de prueba
no se importan a los nodos reales ni se publican en Micelio. No enviar SMS,
procesar pagos ni ofrecer premios reales desde esta prueba. Los números
no se consideran verificados. No exponer este host en Internet.

La pantalla de prueba solo se incluye en desarrollo. El servidor productivo
no importa el módulo de acceso de prueba. Agenda, multimedia y ruleta
reutilizan los componentes y la SQLite existentes; multimedia requiere su
proveedor real y procesador, no se simula una subida exitosa.

## Ruleta compartida

NodeRaffles se monta en el handler de reservas existente y usa sus permisos,
transacciones y outbox DV. No contiene nombres de negocios.
Gestionar → Sorteos permite configurar campañas gratuitas en cualquier nodo;
los nodos de reservas muestran las campañas abiertas en su inicio.

El servidor elige premios con crypto.randomInt, descuenta stock, impide
exceder cupos/giros y conserva idempotencia por participante y petición.
El resultado es personal, no negociable y pendiente de entrega. No acredita
dinero ni afirma que un premio fue entregado. La rueda es una representación
ilustrativa: los pesos y el stock determinan el resultado.

Para producción siguen siendo necesarios el host con autorizaciones reales,
la vinculación de los nodos y del acceso/recuperación por teléfono, verificación
del número, control de cuentas abusivas y revisión de las condiciones aplicables
antes de ofrecer premios reales. Esta prueba no sustituye esos servicios.
