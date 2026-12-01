# Compradores móvil · brechas con la API

Lo que las pantallas de la app móvil necesitan y no está, o no está completo, en el repositorio de datos (`@clover/datos-compradores`) ni en el contrato (`docs/api/openapi.json`). Mientras tanto todo corre con los datos de ejemplo.

## Cómo se activa la API

- `EXPO_PUBLIC_DATOS=api` y `EXPO_PUBLIC_API_URL=http://localhost:8000` en `.env`. En el emulador de Android, `localhost` se cambia solo por `10.0.2.2` (`src/datos/repositorio.tsx`).
- Se usa `crearRepositorioApi({ baseUrl, respaldo: crearRepositorioEjemplo() })`. El respaldo cubre lo que el contrato no ofrece (lo social, el premio C12–C14 y Descubrir). **Eso significa que en modo API esas pantallas siguen mostrando datos de ejemplo.**
- No pude probar contra la API real: su base de datos (puerto 55432) dejó de aceptar conexiones cuando se llenó el disco.

## Sesión

- **Token en memoria:** no hay `expo-secure-store` en `docs-ui/VERSIONES.md`. Al cerrar la app se pierde la sesión. Falta un almacén seguro y pasarlo con `token` y `guardarToken`.

## Por pantalla

| Pantalla | Falta |
| --- | --- |
| C2 y C4 | Disponibilidad **en vivo** (hoy C4 revisa cada 15 s y C2 muestra «En vivo» con datos que no se actualizan). Hace falta un canal (WebSocket o SSE) o una ruta liviana de conteos. |
| C5 | Simular «Documento ya registrado» y los enlaces a Términos y Política (no hay documentos publicados). |
| C6 y C31 | En producción, `abrirPasarela` con la vista web de la pasarela (no está conectado: la app usa la pasarela simulada). Nequi y Daviplata necesitan volver a la app por enlace profundo. |
| C7 | Generar el PDF del boleto («Guardar PDF» comparte la imagen; no hay `expo-print`). |
| C9 y C10 | «Resultado nuevo sin ver» (para la marca en la lista y en la pestaña Boletos). |
| C12 a C14 | No están en el contrato: verificación en persona, motivo del rechazo y fecha de envío, fecha de cada paso, respuestas a un reclamo de entrega. |
| C13 | Subir las fotos de verificación como archivos (hoy el repositorio recibe rutas locales). |
| C16 | Respuestas de un reclamo de cuenta y su hilo; cambiar correo o celular con código. |
| C17 | Descubrir no está en el contrato. Falta la URL del video (`Video.fuente`) servida por un servicio de video. |
| C19 | Estado «rifador suspendido»; lista propia de rifas pasadas y entregas (hoy reusa `/rifas?rifador=`). |
| C21 y C22 | Guardar el perfil (alias, ciudad), subir la foto, seguidores y seguir a un comprador (`seguir` solo acepta rifadores). `PerfilComprador` no tiene foto. |
| C24 a C28 | Lo social no está en el contrato. Faltan: chat en tiempo real, crear una conversación nueva, enviar fotos, silenciar y archivar, descripción del grupo, invitar a un grupo existente, quitar miembros, salir de un grupo, «grupo en revisión». |
| C29 | Saber si ya se reportó algo («Ya reportado»). |
| C30 | El asistente real (hoy responde con guion). Debe seguir firmando «Asistente de Clover · IA». |
| Notificaciones | Registrar el token de push del teléfono en el servidor. Hoy solo hay avisos locales (`expo-notifications`). |
| Todas | Un indicador de conexión: no hay estados «sin conexión» en C9, C10, C24, C25, C26 y C30. |
