# Panel · brechas con la API

**Al 25/12/2026.** Contrato: `docs/api/openapi.json` (477 esquemas, 567 rutas; migración `0038`). Los tipos de `src/datos/api/contrato.ts` ya se regeneraron. Con `CLOVER_DATOS=api` el panel **no mezcla datos de ejemplo**: lo que no tiene ruta sale vacío o dice «todavía no está disponible».

Lo de esta sección manda. Lo que sigue, desde «Rondas anteriores», es historial del 01/12/2026 y ya no describe el panel.

## Conectado el 25/12/2026

| Pantalla | Qué | Rutas |
| --- | --- | --- |
| `/automatica` | Resumen, áreas (también Fotos), mínimos, probar un mínimo, casos, muestra al azar, apagar, encender con dos personas | `/admin/revision-automatica/…` |
| `/respaldos` | Casos, compra con dos personas, tope, póliza, fondo, anular, reporte en PDF y Excel | `/admin/respaldos/…` |
| `/regalos` | Cola, detener, comprobar, resolver, pedir prueba, sancionar | `/admin/regalos/…` |
| `/juego` | Resumen, autoexclusiones, ver datos con motivo, pedidos a soporte, compras por devolver, cuentas repetidas, regresos, informe y constancia | `/admin/juego/…` |
| `/configuracion?pestana=juego` | Reglas de Tu control y montos de cada país; se proponen y los aprueba otra persona | `/admin/configuracion` (`parametros[].rango`), `/admin/aprobaciones` |
| `/perfiles/videollamadas` | Agendar, aprobar, rechazar, no llegó | `/admin/videollamadas/…` |
| `/finanzas/cuentas` y ficha de Perfiles | Confirmar o devolver la cuenta bancaria, con la certificación | `/admin/cuentas-bancarias/…` |
| `/videos/fotos` | Publicar o rechazar fotos de grupos y novedades | `/admin/fotos/…` |
| `/finanzas`, segmento «Solos» | Pagos que salen solos: frenar uno o apagarlos | `/admin/finanzas/…` |
| `/sorteos/reprogramar` y `/sorteos/avisos` | Reprogramar el sorteo al azar con motivo y franja; avisos a la autoridad | `/admin/transparencia/…` |
| `/configuracion` | Todo sale de una sola lectura. Países y página de resultados de cada lotería, con doble aprobación | `/admin/configuracion/…` |
| `/rifas`, `/entregas`, `/autorizaciones` | Combos y entrega por premio, compra mínima, lugar de venta, respaldo, piso del premio y documentos que arma el servidor | `/admin/rifas/{codigo}/documentos` y las rutas que trae |
| Archivos | Radicado, respuesta de la autoridad, evidencias, cotización y actas se suben de verdad | `POST /archivos` |
| `/configuracion` · Ventas | Suspender (inmediato) y reanudar (dos personas), con el aviso si nadie más puede aprobar | `/admin/ventas/suspension` |
| `/configuracion` · Países y Equipo | Cambiar un país y el correo de la autoridad, con dos personas; nota cuando falta la segunda persona | `/admin/configuracion/cambios`, `segunda_aprobacion` |
| `/finanzas` · Derechos y Comisiones | Colas con filtros y reportes en PDF y Excel, también el de compradores | `/admin/finanzas/{derechos,comisiones,compradores}…` |
| `/finanzas` · Conciliación y Contracargos | Buscador y filtros por lotería y rifador | `q`, `loteria`, `rifador` |
| `/finanzas` · Derechos | Segmento «Girados», registrar el giro con su soporte, aprobarlo o rechazarlo con otra persona y ver el giro hecho | `POST /admin/finanzas/derechos/{rifa}/giro`, propósito `soporte_giro` |
| `/sorteos` | Pedirle la confirmación a una persona de `pueden_confirmar`; se ve a quién y cuándo. Pedirla no confirma | `POST /admin/sorteos/{id}/pedidos-confirmacion` |
| `/respaldos` | «Valor comercial del equivalente» y «Por qué es equivalente» salen solo con «No, uno equivalente» | `PUT /admin/respaldos/casos/{codigo}/cotizacion` |
| Desembolsos, Videos, Sanciones, Soporte, Fiscalización | `liquidacion.aplica_derechos`, chequeo `sello`, `retiro`, `vence_en`, `respuesta_antes_de` y `rifa_nombre` | los detalles que ya se leían |
| `/finanzas/cortes`, `/entregas/premios` | Cortes leídos con rango de fechas, reintentar una devolución y reporte de premios | `/admin/finanzas/cortes`, `…/reintento`, `/admin/entregas/reporte-premios` |
| `/perfiles`, `/rifas`, `/autorizaciones` | Pasar el caso; en Perfiles, documento completo con motivo, nacimiento, intento, compras y reportes | `…/asignacion`, `…/documento`, `/admin/asignaciones/personas` |
| `/perfiles/bloqueos` | Bloquear una cuenta, levantar el bloqueo y ver la lista | `/admin/bloqueos`, `/admin/usuarios/{codigo}/bloqueo` |
| `/rifas` | Territorio autorizado, solo en rifas autorizadas | `/admin/rifas/{codigo}/territorio` |
| `/entregas` | Escribirle al rifador y abrir el caso por incumplimiento | `…/mensajes`, `…/incumplimiento` |
| `/videos` | Qué premio sale, retirar un video, pesos de Descubrir con ejemplo | `…/premios`, `…/retiro`, `/admin/descubrir…` |
| `/reportes`, `/reclamos` | Conversación reportada, ocultar o mostrar una pregunta, escribir en un caso, volver a evaluar fraude | `…/conversacion`, `…/ocultamiento`, `/admin/casos/{codigo}/mensajes`, `/admin/fraude/evaluaciones` |
| `/sanciones` | La advertencia propuesta desde un chat se aprueba o se rechaza en Pendientes | `sancion.advertir` |
| `/regalos` | Cuarto motivo por fuera, `misma_direccion`; uno desconocido sale como «por otro motivo». Lo que la persona agrega al reclamo | `por_fuera`, `reclamo.informacion[]` |
| `/configuracion` · Países | Cuántas personas pidieron «Avísame cuando abran» | `interesados` |
| `/bitacora` | Tipo, evento y origen se filtran en el servidor, también al exportar | `/admin/bitacora/eventos`, `…/exportaciones` |
| `/fiscalizacion` | Boletos sellados paginados y con búsqueda; cada comprobante baja del archivo que da la ficha | `/admin/transparencia/autoridad/boletos`, `comprobantes[].archivo` |
| `/sorteos/transmision`, `/sellado`, `/sorteos/avisos`, `/asistente/riesgo` | Inicio y fin, CSV del sellado, liberar un correo, cola de riesgo | `/admin/transparencia/…`, `/admin/avisos/…`, `/admin/asistente/riesgo/…` |

## Sin ruta en el servidor

| Dónde | Qué falta | Qué ve la persona |
| --- | --- | --- |
| Sanciones | Deshacer un levantamiento | Dice que ponga la sanción otra vez |

`/admin/piloto/invitados` tiene pantalla desde el 30/12/2026: Perfiles · Invitados. `/admin/piloto/envios` sigue sin pantalla.

## Lo que el servidor debe corregir

Nada abierto. Resueltos el 25/12/2026 (ver `docs/api/CAMBIOS.md`): la explicación de una aprobación en rojo queda en la bitácora, los filtros `solo_adultos` y `sin_efectivo` de videos y el «la» delante de todo premio. Finanzas responde en 0,03 a 0,1 s en el servidor: los 2 s que se vieron eran de la máquina de desarrollo cargada.

## Reglas nuevas del panel

- Permisos `cuentas.confirmar` y `fotos.decidir` en `src/reglas/permisos.ts`. Los de `revision.*`, `respaldos.*`, `regalos.*`, `juego.*` y `descubrir.*` solo llegan del servidor: con datos de ejemplo esas pantallas no salen en el menú.
- El código del boleto llega sin prefijo. El panel no lo agrega ni lo quita.
- El número completo de un documento vuelve al diálogo, se oculta a los 30 segundos y no va en ninguna dirección.
- Abrir un perfil queda en la bitácora; el historial del perfil no muestra esas consultas.
- La página de resultados la propone quien tenga `configuracion.proponer`. Si solo la pidiera superadministración y hubiera una sola persona con ese rol, nadie podría aprobarla.

---

# Rondas anteriores (historial, 01/12/2026)

Contrato: `docs/api/openapi.json` de la **tercera ronda** (01/12/2026: módulo «dinero y entrega», registro del jugador, piloto cerrado · 268 esquemas, 199 operaciones). Las rutas de A7, A8 y A6 «no vendido» no tienen `response_model`: el panel lee su forma de `backend/app/modulos/dinero_entrega` (`src/datos/api/dinero.ts`, campo por campo y sin romper si falta uno). Tipos en `src/datos/api/contrato.ts` (`npm run api:tipos`). Implementación en `src/datos/api/` (`cliente.ts`, `mapeo.ts`, `index.ts`, `dinero.ts`); se elige con `CLOVER_DATOS=api` y `CLOVER_API_URL` (por omisión `http://127.0.0.1:8000`). Errores: `docs/api/ERRORES.md`; el panel traduce el `codigo` a `CodigoError` y muestra el `mensaje` tal cual.

Convención: ~~tachado~~ = lo pedía una ronda anterior y **quedó resuelto** (se dice en cuál). Lo que no está tachado sigue faltando. Los pedidos nuevos de la tercera ronda, con ruta y campo exactos, están en **§6**.

## Resumen

**Conectado a la API**

| Pantalla | Qué | Rutas |
| --- | --- | --- |
| A1 | Usuario + contraseña → código del correo (buzón en ensayo); sesión con `permisos` y `solo_lectura` del servidor; cierre por inactividad (vuelve a `/ingreso?motivo=inactividad`); salir | `POST /acceso/panel/ingreso` · `POST /acceso/panel/segundo-factor` · `GET /usuarios/yo` · `DELETE /acceso/sesiones/actual` |
| Menú y A2 | Pendientes, vencen hoy y más antiguo de A3–A6 (no escribe en la bitácora) | `GET /admin/pendientes` |
| Equipo | Personas del panel (menús de «pasar a», A11) | `GET /admin/equipo` |
| A3 | Cola (con `riesgo`), detalle con historial, aprobar (`nota`, `confirma_revision`), rechazar (`motivo_codigo`, `motivo_detalle`, `permitir_nuevo_intento`) | `GET /admin/verificaciones` · `POST …/decision` · `GET /admin/bitacora/eventos` |
| A4 | Cola sin N+1 (filtros `q`, `loteria`, `riesgo`, `orden`), expediente, aprobar, devolver (`motivos[]`), rechazar (`motivo_codigo`), reapertura con doble aprobación | `GET /admin/rifas` · `GET /admin/rifas/{codigo}` · `POST …/decision` · `POST …/reapertura`, `…/aprobacion`, `…/rechazo` · `GET /admin/aprobaciones` |
| A5 | Cola por paso, detalle, radicar (con cuerpo; en ensayo `esperar_respuesta`), registrar la respuesta del operador, respuesta simulada, desistir | `GET /admin/tramites` · `POST …/radicacion` · `POST …/respuesta-operador` · `POST /ensayo/operador/{codigo}/respuesta` · `POST …/desistimiento` |
| A6 | Cola, calendario, detalle (anteriores, nueva captura, comprador, vendidos), capturas con número, serie, número y fecha del sorteo de la lotería, pedir nueva captura, confirmar, corrección con doble aprobación, cierre de ventas y reporte previo | `GET /admin/sorteos`, `…/calendario`, `…/{id}` · `POST …/capturas`, `…/pedidos-captura`, `…/confirmacion`, `…/correccion`, `…/correccion/aprobacion`, `…/correccion/rechazo` · `GET /admin/aprobaciones/{id}` · `POST /admin/rifas/{codigo}/cierre-ventas`, `…/reporte-previo` |
| Común | Parámetros con fuente, texto y referencia (sin inventar los que faltan, §6.1); festivos de este año y el siguiente | `GET /parametros` · `GET /calendario/festivos?anio=` |
| A1 | Sesión reemplazada: `401 SESION_REEMPLAZADA` → `motivoCierre() = "reemplazada"` | (cualquier ruta con sesión) |
| A6 | Ganador no vendido: fila «Reprogramar» (en «Pendientes» si espera decisión, en «Próximos» si ya hay nuevo intento), detalle con `reprogramacion` (nueva fecha, lotería, decisión); el ganador no vendido sale con `vendido: false`; `503 MODULO_NO_DISPONIBLE` = «todavía no disponible» (el detalle sigue sin la reprogramación) | `GET /admin/rifas/{codigo}/ganador-no-vendido` · `POST …/resolucion` (extra `resolverGanadorNoVendido` del repositorio «api»: la interfaz común no tiene la operación, §4) |
| A7 | Encabezado (pendientes, partidas, desembolsos por aprobar, corte, conteos por pestaña y segmento); **desembolsos** (cola por segmento y umbral, detalle con liquidación, cuenta, chequeos, quién pidió; pedir, aprobar, retener, liberar; la segunda aprobación sobre el umbral va por `/admin/aprobaciones`); **conciliación** (cola, detalle con partidas; anular boleto, explicar, pedir devolución desde la partida, conciliar); **devoluciones** (cola, detalle; aprobar —la segunda por `/admin/aprobaciones`—, retener); **contracargos** (cola, detalle, responder con evidencias, aceptar) | `GET /admin/finanzas/resumen` · `/admin/finanzas/desembolsos…` (`/solicitud`, `/aprobacion`, `POST`/`DELETE /retencion`) · `/admin/finanzas/conciliacion…` (`/partidas/{id}/anulacion`, `/explicacion`, `/devolucion`, `/cierre`) · `/admin/finanzas/devoluciones…` · `/admin/finanzas/contracargos…` (`/respuesta`, `/aceptacion`) · `POST /admin/aprobaciones/{id}/aprobacion` |
| A8 | Cola por pestaña con conteos, vencidas y búsqueda; estado del premio y plazo de reclamo; detalle (ganador, resultado, premio, documentos, lista de revisión, seguimiento, historial); cerrar (devuelve lo que quedó sin marcar), pedir corrección, abrir caso por incumplimiento | `GET /admin/entregas`, `…/{codigo}` · `POST …/cierre`, `…/correccion`, `…/incumplimiento` |
| A10 · A12 | Bitácora paginada y filtrada en el servidor, detalle por id, exportación en PDF, Excel y CSV (deja registro), integridad | `GET /admin/bitacora/eventos`, `…/eventos/{id}` · `POST /admin/bitacora/exportaciones` · `GET /admin/bitacora/integridad` |
| A11 | Tamaños, porcentajes y límites (todos los de A11, también plazo de entrega y umbral), categorías, matriz de permisos, equipo; **cambiar un parámetro con doble aprobación** (proponer, aprobar, rechazar); interruptor de ventas leído de `ventas_suspendidas` si existe (hoy no existe: ventas activas y «Suspender» bloqueado, §6.1) | `GET /tamanos-rifa` · `GET /parametros` · `GET /admin/permisos` · `GET /admin/equipo` · `/admin/aprobaciones` (`configuracion.cambiar_parametro`) |
| Todas | Banda de ensayo y hora del servidor | `GET /entorno` |

**Sigue con datos de ejemplo** (misma sesión: el token de la API se registra en el ejemplo): A2 (todo menos las cifras de A3–A6), A3 «ver documento completo» y «pasar a otra persona», A6 «pedir confirmación», A7 pestañas «Derechos» y «Comisiones», A8 «escribir al rifador», A9, A11 (loterías, tamaños, categorías, matriz y roles: se leen de la API pero no se cambian), A12 (todo menos la pestaña Bitácora), A13–A16.

**Prioridad de la tercera ronda del backend**

1. ~~**A7–A8 (dinero):** desembolsos con doble aprobación, conciliación, devoluciones, contracargos y entregas.~~ Llegó en la tercera ronda y está conectado. **Bloqueante:** en la API de `:8000` falta la migración `dinero_entrega_0002` (§6.0). Siguen faltando A9 y las pestañas «Derechos» y «Comisiones».
1. **Parámetros de la norma Coljuegos** que todavía no están en `GET /parametros` (§6.1).
2. **A12 fiscalización** (resumen, tablas, ficha, comprobantes, exportación con marca de agua).
3. **A2:** tablero (sorteos del día, alertas y su descarte) y `riesgo_alto` en `GET /admin/pendientes`.
4. **Responsable y asignación** en las colas (A3–A5, A9, A13–A16) y **sugerencias del asistente**.
5. **Hecho el 28/12/2026.** A3 con las fotos, los puntajes y el intento, y lectura auditada del documento completo.
6. **Listas de motivos de dinero sin «otro»** (19 listas; ver §0.3): bloquea, por ejemplo, proponer un cambio de A11 con «Otro motivo».
7. **A11:** cambiar loterías, tamaños, categorías, matriz y roles (con doble aprobación donde aplique) y `vigente_desde` en el cambio de parámetros.
8. **A13–A16** (moderación y asistente).

---

## 0. Transversales

1. ~~**Roles.** La API tenía solo `administrador` y `fiscalizador`.~~ Resuelto en la segunda ronda: roles finos, `usuario.permisos`, `usuario.solo_lectura`, `usuario_panel`; cada `/admin/*` pide su permiso (`403 SIN_PERMISO` con `detalles.permiso`; `403 SOLO_LECTURA` al fiscalizador). El panel usa esos permisos y deja de validar el rol por su cuenta en lo que va a la API.
2. ~~**Equipo.** Santiago Mejía y Daniel Cárdenas no estaban sembrados; faltaba `GET /admin/equipo`.~~ Resuelto en la segunda ronda.
3. ~~**Motivo estructurado** y `GET /admin/motivos`.~~ Resuelto en la segunda ronda: `motivo_codigo` + `motivo_detalle` con mínimo en el servidor y 40 listas. **Comprobado en vivo:** 21 listas del panel son iguales a las del servidor (códigos y textos); `rechazo_perfil` suma en el servidor los 5 códigos viejos (no estorba). ~~**Falta:** las 19 listas de dinero~~ Resuelto en la tercera ronda (CAMBIOS 01/12: las listas de dinero traen `otro`). Lista anterior, para referencia: (`aprobar_desembolso`, `retener_desembolso`, `liberar_desembolso`, `devolucion`, `anular_boleto`, `partida_explicada`, `pedir_saldo_derechos`, `aceptar_contracargo`, `pedir_correccion`, `caso_incumplimiento`, `bloquear_cuenta`, `abrir_caso`, `retener_devolucion`, `levantar_bloqueo_cuenta`, `descartar_alerta`, `cerrar_sin_accion`, `levantar_bloqueo_chat`, `configuracion`) no traen la opción `otro` que el panel ofrece en todas. Manda el servidor: con «Otro motivo» responde `MOTIVO_DESCONOCIDO` y el panel muestra ese mensaje. Pido agregar `otro` a esas listas (o quitarlo del panel).
4. ~~**Doble aprobación** genérica.~~ Resuelto en la segunda ronda (`/admin/aprobaciones`, `MISMA_PERSONA`, `SEPARACION_DE_FUNCIONES`, `APROBACION_PENDIENTE`): el panel la usa en A4, A6 y A11. ~~**Falta** registrar las acciones de A7.~~ Resuelto en la tercera ronda (`desembolso.aprobar_mayor` y la de devoluciones; el panel las usa). **Falta** A15 (expulsión y su levantamiento).
5. ~~**Consultas que escriben en la bitácora** / `GET /admin/pendientes`.~~ Resuelto en la segunda ronda (`/admin/pendientes` y `/admin/bitacora/eventos` no auditan las consultas del equipo). **Falta:** `GET /admin/verificaciones` sigue dejando `panel.verificaciones_consultadas` en cada consulta (el panel ya hace una sola por pantalla), y `riesgo_alto` por cola en `/admin/pendientes`.
6. ~~**Filtros y orden en el servidor.**~~ Resuelto en la segunda ronda para A4 (`q`, `loteria`, `riesgo`, `orden`), A5 (`paso`, `modo`, `loteria`, `q`) y A10. **Falta:** `GET /admin/rifas` acepta un solo `estado` («Aprobadas» de A4 son nueve estados: el panel trae la lista y agrupa); `GET /admin/verificaciones` sin `q` ni `riesgo`; `responsable` en todas.
7. **Responsable y «revisando ahora».** Sigue sin existir (`responsable` llega siempre `null`). Pido `POST /admin/colas/{pantalla}/{id}/asignacion` `{ a: clave }`, `POST`/`DELETE …/toma`, y `responsable: { clave, nombre } | null`, `revisando: { clave, desde } | null` en las filas.
8. **Sugerencias del asistente.** Ninguna respuesta trae `sugerencia` (`{ accion, motivo, confianza: 0–100, senales: string[], modelo, cuando }`). ~~Riesgo derivado en el panel.~~ Resuelto en la segunda ronda: `riesgo` llega en A3 y A4.
9. ~~**Días hábiles y festivos.**~~ Resuelto en la segunda ronda (`GET /calendario/festivos` y los `vence` que calcula la API en A3, A4 y A5). Desde la tercera ronda el panel los lee con `festivos()`.
10. ~~**Ids legibles en la bitácora.**~~ Resuelto en la segunda ronda (`codigo` «BT-…», `actor { nombre, clave, roles }`, `rifa_codigo`). **Falta:** el nombre de la rifa en el evento (la tabla de A10 muestra el código dos veces).
11. ~~**Fechas en UTC.**~~ Resuelto en la segunda ronda (todo con `-05:00`).

## 1. Pantalla por pantalla

### A1 · Ingreso

- ~~Contraseña + segundo factor obligatorio, bloqueo a los 5 intentos, cierre por inactividad.~~ Resuelto en la segunda ronda y conectado: usuario y contraseña → código al correo (en ensayo, el buzón) → sesión. `401 CREDENCIALES_INVALIDAS` muestra los intentos que quedan; `423 CUENTA_BLOQUEADA` lleva a «Cuenta bloqueada»; `401 NO_AUTENTICADO` con `motivo: "inactividad"` vuelve a `/ingreso?motivo=inactividad` («pasaron 15 minutos sin actividad»).
- **Falta:** el segundo factor llega solo al correo (el diseño habla de app autenticadora); recuperar la contraseña (el diseño pide un enlace que manda un superadministrador) no tiene ruta.

### A2 · Tablero

- ~~Pendientes de A3–A6 con `por_pagina=1`.~~ Resuelto en la segunda ronda: `GET /admin/pendientes` (pendientes, vencen hoy, más antiguo).
- **Falta:** `GET /admin/tablero` → `{ cifras: { pendientes, colas, vencen_hoy, primero_que_vence: { vence, cola }, sorteos_hoy, alertas_abiertas, alertas_del_asistente }, sorteos_del_dia: { hoy: [...], anoche: [...], manana }, alertas: [{ id, cuando, texto, origen, sugerencia?, enlace, rifa? }] }`; `POST /admin/alertas/{id}/descarte` `{ motivo_codigo, motivo_detalle? }` y `…/reapertura`; `riesgo_alto` por cola; las colas A7–A16 en `/admin/pendientes`.

### A3 · Perfiles

- ~~Motivos: la API aceptaba 5 y el panel tiene 9.~~ Resuelto en la segunda ronda (lista `rechazo_perfil` con los 9 del panel y los 5 viejos).
- ~~`permitir_nuevo_intento` y su bloqueo por motivo; nota mínima y casilla al aprobar con el proveedor en revisión manual.~~ Resuelto en la segunda ronda (`NUEVO_INTENTO_NO_PERMITIDO`, `CONFIRMACION_REQUERIDA`, nota de 20).
- ~~`riesgo` en la fila.~~ Resuelto en la segunda ronda.
- **Falta:**
  - **Hecho el 28/12/2026** (`imagenes` y `revision_automatica.puntajes`; ver `docs/api/CAMBIOS.md`). Se había pedido así: `imagenes: [{ codigo: "cedula_frente"|"cedula_reverso"|"selfie", url_firmada, tomada: datetime, prueba_de_vida?: int }]` (hoy «El proveedor no devolvió la imagen»); `pruebas: [{ codigo: "rostro"|"vida"|"documento"|"datos"|"edad"|"listas", valor: int|null, umbral: int|null, resultado_texto, estado }]`; `datos: { nacimiento: date, celular_verificado: date|null, correo_verificado: date|null, cuenta_creada: date, compras: { boletos, rifas }, reportes: int }`; `intento: { numero, maximo }`; `decidida_por: { clave, nombre }`.
  - Verificación de **compradores** (la cola solo trae rifadores).
  - `POST /admin/verificaciones/{id}/documento` → `{ documento: string }` (lectura auditada). Hoy «Ver completo» sale del ejemplo.
  - Cada consulta de la cola escribe `panel.verificaciones_consultadas` (§0.5).

### A4 · Revisión de rifas

- ~~Fila con `rifador_codigo`, `reglas_que_fallan`, `riesgo`, `vence`, `vendidos` (sin N+1).~~ Resuelto en la segunda ronda.
- ~~Devolver con `motivos[]` y rechazar con `motivo_codigo`.~~ Resuelto en la segunda ronda.
- ~~Reapertura con doble aprobación; quien rechazó no pide, no aprueba ni decide la revisión reabierta.~~ Resuelto en la segunda ronda y probado en vivo.
- **Falta:**
  - En la fila de «Rechazadas» y «Devueltas»: `rechazo` / `devolucion` `{ quien: { clave, nombre }, cuando, motivo_codigo, motivo_texto, motivo_detalle }`. Hoy la columna «Motivo del rechazo» sale «—» (el detalle lo saca del historial).
  - Filtro por varios estados (§0.6).
  - Detalle: `creada_en`, factura con datos (`numero`, `fecha`, `emisor`, `a_nombre_de`, `valor`; en rifas de las webs `evidencias[].datos` llega `{}`), póliza (`tomador`, `vigencia_desde`), pagos con su movimiento (`MV-…`) y si están conciliados, `rifador.sanciones`, `sugerencia` y `redaccion_sugerida`, `apelacion`.

### A5 · Autorizaciones

- ~~`GET /admin/tramites`, radicación con cuerpo, `respuesta-operador`, `desistimiento`, respuesta simulada en ensayo.~~ Resuelto en la segunda ronda y probado en vivo. Nota: sin `paso`, `/admin/tramites` devuelve solo los pendientes; «Autorizadas» y «Negadas» se piden con `paso=` (el panel lo hace así).
- **Falta:** documentos del trámite con `listo` (solicitud, reglamento, factura, póliza, derechos, certificado; hoy el panel deriva 4); `respuesta` de la fila con forma fija (`{ tipo, cuando, numero, fecha_resolucion, vigente_hasta, observacion, simulada }`; hoy es un objeto libre); en modo Aliado y Propio el operador real sigue sin integrar (`OPERADOR_NO_DISPONIBLE`).

### A6 · Sorteos

- ~~Número y fecha del sorteo de la lotería en la captura; `anteriores[]`; `comprador { codigo, alias }`, `comprado_en`, `valor`; `vendidos`; pedir nueva captura; corrección con doble aprobación; calendario.~~ Resuelto en la segunda ronda y probado en vivo.
- **Falta:**
  - Cierre de ventas automático a la hora `cierre_ventas_en` (hoy es un `POST` a mano; el sorteo no existe hasta entonces y el panel muestra esas rifas en «Próximos» con el detalle de cada una).
  - `POST /admin/sorteos/{id}/pedido-confirmacion` `{ a: clave }` (aviso interno; hoy sale del ejemplo) y asignación previa `{ fuente_1, fuente_2, confirma }`.
  - En la corrección, cada fuente nueva con quién la capturó (`capturado_por`); hoy las dos quedan a nombre de quien pidió la corrección.
  - La casilla «Revisé las dos evidencias» al confirmar la exige solo el panel (`reviso_evidencias` sí se valida en la corrección).

### A7 · Finanzas

- ~~Cuenta de destino, doble aprobación del desembolso y línea del desembolso en la liquidación.~~ Resuelto en la segunda ronda.
- ~~Desembolsos, conciliación, devoluciones, contracargos, encabezado y doble aprobación sobre el umbral.~~ Resuelto en la tercera ronda y conectado (§ Resumen). Estados nuevos que el panel ya muestra: desembolso «En transferencia» y «Devuelto por el banco»; devolución «En pago», «Falló el pago» y «Anulada»; contracargo «Ganado» y «Perdido».
- **Falta** (detalle en §6.3): pestañas «Derechos» y «Comisiones»; descargar el corte de la pasarela y exportar partidas (CSV); recaudo de la pasarela por rifa en el desembolso; `cargos` (gastos de administración y timbre, A-21) en la liquidación; si el banco verificó el pago del contracargo; pedir una devolución por usuario y número de boleto (hoy pide UUID de boletos: el panel solo la pide desde una partida); `GET /admin/finanzas/desembolsos?segmento=retenidos` responde 500 en `:8000` (§6.0).

### A8 · Entregas

- ~~Cola, detalle, cerrar, pedir corrección, incumplimiento.~~ Resuelto en la tercera ronda y conectado, **pero** en `:8000` toda la familia `/admin/entregas*` responde `500` (§6.0); probado solo con `fetch` simulado.
- **Falta** (detalle en §6.4): `codigo` de entrega del ganador (A-18) en el detalle; el plazo de la declaración juramentada (A-19) en el detalle (la clave `declaracion` se reutiliza para el texto del acta y se pierde la del resumen); datos del registro del jugador (A-05); «escribir al rifador» (`…/mensajes`).

### A9 · Reclamos y fraude

- **Falta todo:** `GET /admin/casos?pestana=casos|alertas|bloqueos&segmento=&mios=&q=&pagina=`; `GET /admin/casos/{id}`; `POST /admin/casos`, `…/resolucion`, `…/escalamiento`, `…/asignacion`, `…/decision`, `…/bloqueo`; `DELETE /admin/usuarios/{id}/bloqueo` `{ motivo }`.

### A10 · Bitácora

- ~~Paginación, `hasta`, filtros por rifa, quien y texto; actor con nombre; `rifa_codigo`; detalle por id; exportación que deja registro.~~ Resuelto en la segunda ronda (`/admin/bitacora/eventos`, `…/{id}`, `POST /admin/bitacora/exportaciones`).
- **Falta:** filtros por tipo de acción y origen en el servidor (con ellos el panel trae todas las páginas y filtra); `antes`, `despues`, `sesion`, `ip`, `pantalla` y el nombre de la rifa en el evento. Exportar en PDF, Excel y CSV ya funciona.

### A11 · Configuración

- ~~Matriz de permisos, equipo, `plazo_entrega_dias` y `umbral_doble_aprobacion`, cambiar un parámetro con doble aprobación.~~ Resuelto en la segunda ronda y conectado.
- **Falta:** `vigente_desde` en el cambio de un parámetro (hoy `datos = { valor }` y rige al aprobarse); cambiar loterías (habilitada, día, hora) y tamaños («por validar» → «habilitado») con doble aprobación; categorías (la lista única de `GET /categorias/catalogo` no tiene escritura), matriz y roles (`PATCH /admin/configuracion`); rifas abiertas por tamaño y por lotería; opción `otro` en la lista `configuracion` (§0.3).

### A12 · Fiscalización

- ~~El fiscalizador nunca escribe.~~ Resuelto en la segunda ronda (`403 SOLO_LECTURA`, probado en vivo) y sus consultas quedan en la bitácora (`fiscalizacion.consulta`).
- **Falta:** `GET /fiscalizacion/resumen`; `GET /fiscalizacion/{rifas,ventas,resultados,derechos}?desde&hasta&loteria&estado&rifador&q&pagina` (con totales de página); ficha y comprobantes (PDF) auditados; `POST /fiscalizacion/exportaciones` con marca de agua y huella. Ya van por la API las exportaciones (`POST /fiscalizacion/exportaciones`), el acta y el estado de cada comprobante; sin ruta: sorteos, transmisiones, sellos en PDF y Excel, y los demás comprobantes (el panel lo dice, no entrega uno de ejemplo). De las tablas, solo la pestaña Bitácora sale de la API; el encabezado y las otras cuatro pestañas son del ejemplo.

### A13 · Moderación de videos · A14 · Reportes · A15 · Sanciones · A16 · Calidad del asistente

- **Falta todo** (sin cambios desde la primera ronda): las rutas de `plan/g3.md` («Operaciones que le pediremos a la API»): videos (cola, detalle, aprobar con deshacer, rechazar, tomar), reportes (cola, detalle, sancionar, descartar, pasar a reclamos), sanciones (cola, detalle, apelaciones, levantamiento con doble aprobación, segunda aprobación de expulsión) y asistente (conversaciones, corrección, escalamiento, cierre, consumo y límite).

## 2. Reglas: quién las valida

| Regla | Dónde | Hoy |
| --- | --- | --- |
| Rol por persona (matriz de A11) | todas las escrituras de la API | ~~solo el panel~~ servidor (`403 SIN_PERMISO`) |
| Fiscalización solo lee | todas | ~~solo el panel~~ servidor (`403 SOLO_LECTURA`) |
| Motivo de la lista + texto mínimo | A3, A4, A5, A6, A11 | ~~solo el panel~~ servidor (`MOTIVO_REQUERIDO`, `MOTIVO_DESCONOCIDO`) |
| Nota y casilla al aprobar con el proveedor en revisión manual | A3 | ~~solo el panel~~ servidor |
| Doble aprobación, quien pide no aprueba | A4, A6, A11 | ~~no existía~~ servidor (`MISMA_PERSONA`); A7 y A15 siguen sin backend |
| Separación de funciones | A4 (reapertura), A6 | servidor (`SEPARACION_DE_FUNCIONES`) |
| Premio mayor de 4 cifras y serie de 3 | A6 | servidor (`RESULTADO_INVALIDO`) |
| Casilla «Revisé las dos evidencias» al confirmar | A6 | solo el panel |
| Segundo factor y bloqueo | A1 | ~~no existía~~ servidor |

## 3. Pruebas en vivo (segunda ronda, 01/12/2026)

Contra `http://127.0.0.1:8000` (no se arrancó, reinició ni sembró nada; no hizo falta reponer pendientes). Todo pasa por el repositorio del panel. Las contraseñas se leen en tiempo de ejecución de `backend/credenciales-ensayo.example.env` y el código del buzón; ninguno de los dos se imprime ni queda en archivos. Capturas a 1440 × 900 en `plan/vivo2/` (revisadas: no muestran contraseñas ni códigos); informe en `plan/vivo2/informe.txt`.

**Decisiones (`herramientas/decisiones.vivo.ts`, 5 de 5 en verde, 12:36):**

- **A1:** ingreso de dos pasos de agomez, jtorres, vortiz, dcardenas y fiscal.01.
- **A3:** fiscal.01 aprueba → `403 SOLO_LECTURA` («Tu rol es de solo lectura: no puedes cambiar nada.»); agomez aprueba US-200065 con nota y `confirma_revision`; jtorres rechaza US-200066 con `cedula_borrosa` y nuevo intento. Capturas `a3-1-antes-de-rechazar.png`, `a3-2-despues-de-rechazar.png`.
- **A4:** agomez devuelve RF-00208 con `[fotos_insuficientes]` (`a4-1-devuelta.png`) y rechaza RF-00207 con `documentos_falsos`; agomez pide la reapertura → `409 SEPARACION_DE_FUNCIONES`; jtorres la pide (1 de 2) y la aprueba él mismo → `409 MISMA_PERSONA` (`a4-2-reapertura-quien-pide-no-aprueba.png`); vortiz da la segunda; agomez decide la revisión reabierta → `SEPARACION_DE_FUNCIONES`; jtorres aprueba RF-00207.
- **A5:** jtorres radica RF-00207 con `esperar_respuesta` (`a5-1-esperando-respuesta.png`) y registra «autorizada» con Res. 0101 de 2026 (`a5-2-respuesta-registrada.png`, `a5-3-autorizadas.png`); vortiz radica RF-00241, simula «con observaciones» sin registrar y la registra (la rifa vuelve a «devuelta»).
- **A6:** RF-00244: jtorres captura la fuente 1 (4985 · 087, sorteo 4612); él mismo intenta la 2 → `SEPARACION_DE_FUNCIONES`; agomez (aprobó la rifa) → `SEPARACION_DE_FUNCIONES`; vortiz captura la 2 (`a6-1-dos-fuentes.png`); dcardenas confirma (el 85 no se vendió: la API programa un segundo sorteo; `a6-2-confirmado.png`). RF-00243: fuentes 7314 y 7341 → confirmar da «Las dos fuentes no coinciden»; dcardenas pide nueva captura de la fuente 2; vortiz recaptura 7314; dcardenas confirma. RF-00245: dcardenas confirma (gana el 0090); jtorres pide la corrección de la serie 531 → 532 (1 de 2); jtorres la aprueba → `MISMA_PERSONA`; dcardenas (confirmó el original) → `SEPARACION_DE_FUNCIONES` (`a6-3-correccion-pendiente-quien-pide-no-aprueba.png`); fiscal.01 → `SOLO_LECTURA`; vortiz da la segunda aprobación: premio 5290 serie 532, ganador 0090, 2 capturas anteriores (`a6-4-correccion-aprobada.png`).
- **A12:** fiscal.01 sin acciones en la bitácora (`a12-fiscalizador-solo-lectura.png`).

**Lecturas (`herramientas/probar-api.vivo.ts`, 4 de 4):** sesión de jtorres con 31 permisos del servidor; `/admin/pendientes`; equipo de 7 personas; colas de A3–A6; calendario de diciembre; bitácora (376 eventos, íntegra); A11 con los 8 ajustes de la API; comparación de las 40 listas de motivos (§0.3). Solo escribió el ingreso y el cierre de sesión.

**Corregido en el panel durante las pruebas en vivo:**
- A5 «Autorizadas» y «Negadas» salían vacías: sin `paso`, la API devuelve solo los pendientes. Ahora se piden con `paso=`.
- A5: el número de autorización registrado (Res. 0101) manda sobre el que trajo la respuesta simulada (Res. 0000).
- A10/A12: textos para las acciones nuevas de la bitácora (`aprobacion.*`, `sorteo.corregido`, `operador.*`, `fiscalizacion.consulta`…).

**No probado en vivo** (sí con `fetch` simulado): desistir de un trámite, exportar la bitácora, proponer y aprobar un cambio de parámetro en A11 (habría cambiado un porcentaje compartido) y rechazar una reapertura o una corrección.

## 4. Pedidos a la sesión

1. ~~**A1 con la API** sin contraseña.~~ Hecho en esta ronda (lo toqué yo, como pediste): `src/acciones/sesion.ts` vuelve a exigir la contraseña y vuelve a A1 si el código venció o se acabaron los intentos; `src/locales/sesion.ts` lleva a `/ingreso?motivo=inactividad` cuando el servidor cerró la sesión; `src/app/ingreso/page.tsx` y `src/locales/operacion/Ingreso.tsx` reciben `codigoPorCorreo` y `minutosInactividad` (15 con la API, 30 con el ejemplo). `RepositorioComun` suma `motivoCierre(token)`; el ejemplo responde `null`.
2. **Operaciones comunes sin token.** `pendientes()`, `rifa(id)`, `bitacora(filtro)` y `equipo()` no reciben token; `datos/api` lee la cookie `clover_panel_sesion` con `next/headers`. Propongo que reciban `token`.
3. **Operaciones de la API que no están en la interfaz** (hoy solo en `RepositorioApi`): `cerrarVentas` (A6), `calcularLiquidacion` (A7), `integridadBitacora` (A10/A12), `motivosApi` y `aprobacionesPendientes`.
4. **Botones que con la API caen al ejemplo:** «Ver completo» (documento, A3), «Pasar a otra persona» (A3–A5) y «Pedir confirmación» (A6). Con `CLOVER_DATOS=api` conviene ocultarlos hasta que el backend los tenga.
5. **Listas de motivos:** las pantallas usan las constantes locales. Coinciden con el servidor salvo «otro» en las 19 listas de dinero (§0.3); el servidor manda y su mensaje se muestra.
6. **Tipos que piden datos que la API no trae** (van vacíos): `DatosPerfil.nacimiento` y `cuentaCreada`, `poliza.vigenciaDesde`, `CuentaDestino.verificada`, `Aprobacion.quien` cuando quien actuó no es del equipo. Propongo hacerlos opcionales o mostrar «—».
7. **`DetalleDesembolso` sin línea de tiempo:** los pasos hechos de `linea_desembolso` van al historial; los pendientes no se ven. Sugiero un campo `pasos: PasoLineaTiempo[]`.
8. **Ids de A11:** los cambios de la API se llaman `DA-…`; el tipo `IdCambioConfiguracion` es `` `CF-${string}` ``. Va forzado; sugiero aceptar `DA-…`.
9. **A6 · confirmación con ganador no vendido:** al confirmar RF-00244 y RF-00243 la API abrió el segundo sorteo (intento 2); el panel muestra el intento nuevo en «Próximos». Si la pantalla debe mostrar también el intento 1 ya confirmado, hace falta decidir cómo (hoy se ve solo el último).

10. **Estado «Cancelada» (tercera ronda).** La API ya tiene `rifa_estado = "cancelada"` (ganador no vendido con «devolver a los compradores»). `EstadoRifa` del panel no lo tiene y agregarlo exige `ESTADO_RIFA` en `src/locales/operacion/piezas.tsx` y `src/locales/dinero/control/piezas.tsx`, que no son míos: hoy `mapeo.estadoRifa` lo muestra como «Suspendida». Pido sumar `cancelada` («Cancelada», tono alerta) al tipo y a esas dos tablas; luego cambio el mapeo en una línea.
11. **Toqué `src/datos/tipos/dinero.ts` (imprescindible):** sumé los estados que la API ya devuelve y sus etiquetas: desembolso `en_transferencia` («En transferencia») y `devuelto_banco` («Devuelto por el banco»); devolución `en_pago`, `fallida` («Falló el pago») y `anulada`; contracargo `ganado` y `perdido`; entrega `prescrito`. Sin ellos `ETIQUETA_*[estado]` daba `undefined` y la pantalla se rompía. No cambié nada más del tipo.
12. **Operación que falta en la interfaz:** decidir el ganador no vendido (A6). Está como extra `resolverGanadorNoVendido(token, id, opcion, nota?)` del repositorio «api»; si la pantalla va a tener el botón, conviene subirla a `RepositorioOperacion` (el ejemplo respondería con la regla).
13. **Boleto «anulado» y pago «devuelto»:** ningún tipo del panel tiene estado de boleto ni de pago, así que no hay dónde se vean mal. En la bitácora (A10) ya salen con texto («Anuló un boleto», «Devolvió un pago» y las demás acciones del módulo).

## 5. Historial (primera ronda y recorrido del 01/12/2026 08:05)

Del recorrido en el navegador de la mañana quedan abiertos: ~~bitácora sin código de rifa~~ (resuelto en la segunda ronda), ~~cada consulta del panel escribe en la bitácora~~ (resuelto salvo `/admin/verificaciones`), ~~no queda nada que decidir en la base de ensayo~~ (resuelto en la segunda ronda: casos sembrados con `--pendientes`), filtro de un solo estado en `GET /admin/rifas` (§0.6), evidencias sin datos en las rifas de las webs (A4), fechas del perfil en A3 y sorteos solo después del cierre (A6).

## 6. Tercera ronda (01/12/2026): lo que falta, como pedido a la integradora

### 6.0 Bloqueante en `:8000`

- `GET /admin/entregas`, `GET /admin/entregas/{codigo}`, `GET /admin/entregas/reporte-premios` y `GET /admin/finanzas/desembolsos?segmento=retenidos` → **500**. `backend/api-8000.err.log`: `psycopg.errors.UndefinedColumn: column de_entregas.prescrita_en does not exist`. Falta aplicar la migración `dinero_entrega_0002` en la base de `:8000` (yo no corro migraciones). El panel muestra el `mensaje` del 500 («Algo salió mal de nuestro lado…») sin romperse.

### 6.1 Parámetros de la norma (`GET /parametros`)

El panel muestra lo que dice la API y no inventa valores. Comprobado en vivo (46 claves): **no existen** todavía:

| Pedido | Clave que falta | Hoy en la API |
| --- | --- | --- |
| A-01 cierre de ventas | `cierre_ventas_regla` (p. ej. `"dia_habil_anterior"`) y `cierre_ventas_hora` (`"HH:MM"`) | solo `cierre_ventas_horas_antes = 3` (supuesto) |
| A-02 plazo para reclamar el premio | `plazo_reclamo_premio_meses` | `plazo_reclamo_premio_dias = 30` (supuesto) |
| A-14 interruptor general de ventas | `ventas_suspendidas` (bool) + `POST /admin/ventas/suspension` y `DELETE /admin/ventas/suspension` `{motivo_codigo, motivo_detalle}` con doble aprobación | no existe; A11 muestra ventas activas y «Suspender»/«Reanudar» bloqueados |
| A-19 declaración juramentada | `declaracion_jurada_dias_habiles` | no existe |
| A-21 gastos y timbre | `gastos_administracion_pb`, `timbre_pb`, `timbre_umbral_uvt`, `uvt_valor` | no existen |

### 6.2 A6 · ganador no vendido

- `GET /admin/rifas/{codigo}/ganador-no-vendido`: sumar `resolucion.quien { clave, nombre }` y `resolucion.cuando` también cuando la decide la **regla** automática (hoy `reprogramacion.solicitada.quien` queda vacío) y `nuevo_intento.creado_en`.
- Trámite `solicitar_reprogramacion` ante el operador (A5): no tiene ruta; el panel no muestra la respuesta del operador.
- `rifa_estado = "cancelada"`: el panel no tiene ese estado en `EstadoRifa` y hoy lo muestra como «Suspendida» (pedido a la sesión, §4).

### 6.3 A7

- `GET /admin/finanzas/derechos?pagina=` y `GET /admin/finanzas/comisiones?pagina=` (filas con `rifa`, `porcentaje`, `pagado`, `causado`, `saldo`, `estado`, `acciones`): las dos pestañas salen del ejemplo.
- `GET /admin/finanzas/cortes/{fecha}.csv` (descargar el corte) y `GET /admin/finanzas/conciliacion/{codigo}/partidas.csv`.
- Desembolso: `liquidacion.recaudo_pasarela` (hoy se usa `vendido`) y `liquidacion.cargos: [{ codigo: "gastos_administracion"|"timbre", porcentaje, base, valor }]` (A-21).
- Contracargo: `pago.verificado_banco: bool` y `pago.verificado_en` (hoy «sin verificación»).
- `POST /admin/finanzas/devoluciones` acepta `boletos: [uuid]`; pedir que acepte también `{ usuario: "US-…", boletos: [número] }` (el panel tiene usuario y número, no UUID). Mientras tanto, «Pedir devolución» solo funciona desde una partida de conciliación.
- Resumen: `corte` llega `null` en ensayo (el panel muestra «—»); los conteos de `pestanas.conciliacion` dan 0 con 15 rifas en la lista.

### 6.4 A8

- Detalle `GET /admin/entregas/{codigo}`: `codigo_entrega { valor, generado_en, usado_en }` (A-18); `plazo_declaracion { vence, vencida, dias_habiles }` (A-19) en una clave distinta de `declaracion`, que hoy trae el texto del acta y pisa la del resumen.
- A-05 registro del jugador: `GET /admin/usuarios/{codigo}/registro-jugador` → `{ tipo_documento, documento_ultimos4, nombres, apellidos, nacimiento, municipio, confirmado_en }` (auditada). Hoy solo existe `GET /cuenta/jugador` para la propia persona, así que `ganador.datos` va vacío.
- `POST /admin/entregas/{codigo}/mensajes` `{ a: "rifador", texto }` («Escribir al rifador»; hoy bloqueado con razón «estado»).

### 6.5 Otras que siguen sin ruta

- A-07 alerta de ingreso bloqueado: `GET /admin/alertas?tipo=ingreso_bloqueado` (o en `/admin/pendientes`).
- A-10 estados Coljuegos de los números: `GET /admin/rifas/{codigo}/numeros` → `{ conteo: { disponible, reservado, vendido, anulado }, ... }` (hoy `DetalleSorteo.numeros` sale solo con «Vendida», «No vendida» y «Disponible» del reporte o de `vendidos`/`emitidos`; sin «Autorizada», «Reservada» ni «Ganadora»). En A6 `venta` (A-01/A-15) y `boleteria` (A-22, la API da conteos pero no la lista de números) quedan vacíos.
- A-15 inicio de venta: `fecha_inicio_venta` y `acto_autorizacion` en `GET /admin/rifas/{codigo}` (calendario de venta de G1).
- A-22 reportes de boletería: `GET /admin/rifas/{codigo}/reportes-ventas` (lista) y `GET …/reportes-ventas/{id}.pdf`.
- A-25 eventos por usuario: filtro `usuario=US-…` en `GET /admin/bitacora/eventos`.

### 6.6 Llegó después del encargo (no conectado en esta ronda)

CAMBIOS.md tiene una entrada más nueva, «Módulo soporte_control» (A9 casos y bloqueos, A10 bitácora en PDF, A11 escritura con `POST /admin/configuracion/cambios`, A12 fiscalización completa, `otro` en 6 listas más). No la conecté: no estaba en el encargo y `:8000` todavía no la sirve (no aparecen los parámetros `sop_*`).

## 7. Pruebas de la tercera ronda

**Con `fetch` simulado** (`src/datos/api/dinero.test.ts`, 17 pruebas): parámetros y festivos; `SESION_REEMPLAZADA`; A8 cola, detalle, cerrar con `sin_marcar`, corrección, incumplimiento y el 500; A7 cola y «Derechos» del ejemplo, detalle del desembolso por `MV-…`, aprobar 1 (módulo) y 2 (`/admin/aprobaciones`, con `MISMA_PERSONA`), retener y liberar (`DELETE` con el motivo en la consulta), conciliación (detalle, explicar, conciliar), devoluciones (segunda aprobación; pedir sin partida → bloqueado), contracargos; A6 reprogramación, conteo de números, 503 y `resolverGanadorNoVendido` (con `YA_RESUELTO` y 503); A11 sin `ventas_suspendidas`.

**En vivo, solo lecturas** (`herramientas/dinero.vivo.ts`, dcardenas, 4 de 4; solo escribió el ingreso y la salida):

- `parametros()`: 46 claves; faltan las 9 de §6.1. `festivos()`: 36 fechas (2026 y 2027).
- A7: conciliación con 15 rifas (RF-00142: «con diferencia», diferencia 0, sin partidas); desembolsos «por aprobar», devoluciones y contracargos vacíos; segmento «retenidos» → 500 (§6.0); «Derechos» del ejemplo.
- A8: 500 en las tres pestañas (§6.0).
- A6: RF-00243 y RF-00244 salen con «Reprogramar» en «Próximos», segundo intento el 05/12 (Boyacá) y el 04/12 (Medellín).
- No hice ninguna acción en vivo: las de A7 necesitan un desembolso por aprobar o una partida abierta (no hay en la base), y A8 está caído.

