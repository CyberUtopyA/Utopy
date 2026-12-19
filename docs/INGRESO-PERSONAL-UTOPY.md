# Ingreso personal y autorizacion entre aplicaciones

Se reutiliza NodeIdentityAccess, su almacenamiento SQLite, scrypt, limites de intentos y el respaldo utopy.wallet.recovery/2. No se crea otro sistema de cuentas.

- identity.account.enroll registra una identidad personal sin negocio. Requiere alta automatica habilitada en el host, consentimiento y un DV firmado que vincula actor, hash del celular y hash del respaldo. Se valida la posesion de la raiz del respaldo. El celular queda expresamente no verificado.
- identity.account.login recupera el mismo respaldo cifrado con celular y contrasena. No requiere un negocio ni otorga permisos. Puede devolver los manifiestos existentes que la identidad tenga autorizados.
- Mi espacio y la ventana de autorizacion usan este ingreso personal. El panel de un negocio sigue validando el nodo y su permiso vigente.
- Crear mi Identidad Viva registra el respaldo cifrado en el servidor existente. Un error remoto no se presenta como registro exitoso.
- La ventana de autorizacion conserva su ruta al ingresar, reintenta el handshake y recibe confirmacion o rechazo de Studio. Una solicitud consumida no puede reenviarse. El servidor conserva las validaciones de firma, nonce, origen, vigencia y confianza.

Despliegue: actualizar el frontend Market, server/booking/identity-access.mjs y server/booking/http.mjs en el servidor Node existente y reiniciar ese servicio. Mantener la base, identidades y configuracion. Habilitar enrollmentEnabled mediante la configuracion existente para admitir nuevas altas. No desplegar fuentes del servidor dentro del directorio publico. Actualizar tambien el frontend Fundacion.

La confianza de Identidad Viva del Runtime en Fundacion sigue siendo necesaria. Este cambio no genera snapshots ni claves de produccion ni sustituye esa conexion. Ver lyv/docs/studio-identity-trust-deploy.md en el workspace. Si falta, el ingreso muestra el rechazo en lugar de quedar esperando.

Correo y CI no se anuncian como identificadores de ingreso. Requieren vinculacion con la identidad y mecanismos reales de verificacion/recuperacion; el CI no es una contrasena. No se implementa un proveedor SMS o correo inexistente.

Validacion: tests/verify-node-identity-access.mjs cubre HTTP real, inscripcion personal firmada, independencia de negocio, vinculacion del numero, contrasenas, permisos, persistencia y revocacion. tests/verify-identity-session-ui.mjs usa el componente real en Edge con servicios sustituidos y comprueba handshake, recuperacion sin navegacion, prueba y rechazo explicito. No constituye verificacion del hosting ni de una cuenta de produccion.
