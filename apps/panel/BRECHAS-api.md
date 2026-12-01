# Panel · brechas con la API

Contrato: `docs/api/openapi.json` de la **segunda ronda** (ESTADO.md del 01/12/2026 12:08: 128 de 128 listos · 226 esquemas). Tipos en `src/datos/api/contrato.ts` (`npm run api:tipos`). Implementación en `src/datos/api/` (`cliente.ts`, `mapeo.ts`, `index.ts`); se elige con `CLOVER_DATOS=api` y `CLOVER_API_URL` (por omisión `http://127.0.0.1:8000`). Errores: `docs/api/ERRORES.md`; el panel traduce el `codigo` a `CodigoError` y muestra el `mensaje` tal cual.

Convención: ~~tachado~~ = lo pedía la primera ronda y **quedó resuelto en la segunda ronda**. Lo que no está tachado sigue faltando.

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
| A7 | Liquidación en el detalle del desembolso, con cuenta de destino, doble aprobación y línea del desembolso | `GET`/`POST /admin/rifas/{codigo}/liquidacion` |
| A10 · A12 | Bitácora paginada y filtrada en el servidor, detalle por id, exportación CSV (deja registro), integridad | `GET /admin/bitacora/eventos`, `…/eventos/{id}` · `POST /admin/bitacora/exportaciones` · `GET /admin/bitacora/integridad` |
| A11 | Tamaños, porcentajes y límites (todos los de A11, también plazo de entrega y umbral), categorías, matriz de permisos, equipo; **cambiar un parámetro con doble aprobación** (proponer, aprobar, rechazar) | `GET /tamanos-rifa` · `GET /parametros` · `GET /admin/permisos` · `GET /admin/equipo` · `/admin/aprobaciones` (`configuracion.cambiar_parametro`) |
| Todas | Banda de ensayo y hora del servidor | `GET /entorno` |

**Sigue con datos de ejemplo** (misma sesión: el token de la API se registra en el ejemplo): A2 (todo menos las cifras de A3–A6), A3 «ver documento completo» y «pasar a otra persona», A6 «pedir confirmación», A7 (todo menos la liquidación), A8, A9, A11 (loterías, tamaños, categorías, matriz y roles: se leen de la API pero no se cambian), A12 (todo menos la pestaña Bitácora), A13–A16.

**Prioridad de la tercera ronda del backend**

1. **A7–A9 (dinero):** desembolsos con doble aprobación sobre $ 20.000.000, conciliación, devoluciones, contracargos, entregas y reclamos. Hoy solo existe la liquidación.
2. **A12 fiscalización** (resumen, tablas, ficha, comprobantes, exportación con marca de agua).
3. **A2:** tablero (sorteos del día, alertas y su descarte) y `riesgo_alto` en `GET /admin/pendientes`.
4. **Responsable y asignación** en las colas (A3–A5, A9, A13–A16) y **sugerencias del asistente**.
5. **A3 con datos del proveedor** (imágenes, puntajes, intento) y lectura auditada del documento completo.
6. **Listas de motivos de dinero sin «otro»** (19 listas; ver §0.3): bloquea, por ejemplo, proponer un cambio de A11 con «Otro motivo».
7. **A11:** cambiar loterías, tamaños, categorías, matriz y roles (con doble aprobación donde aplique) y `vigente_desde` en el cambio de parámetros.
8. **A13–A16** (moderación y asistente).

---

## 0. Transversales

1. ~~**Roles.** La API tenía solo `administrador` y `fiscalizador`.~~ Resuelto en la segunda ronda: roles finos, `usuario.permisos`, `usuario.solo_lectura`, `usuario_panel`; cada `/admin/*` pide su permiso (`403 SIN_PERMISO` con `detalles.permiso`; `403 SOLO_LECTURA` al fiscalizador). El panel usa esos permisos y deja de validar el rol por su cuenta en lo que va a la API.
2. ~~**Equipo.** Santiago Mejía y Daniel Cárdenas no estaban sembrados; faltaba `GET /admin/equipo`.~~ Resuelto en la segunda ronda.
3. ~~**Motivo estructurado** y `GET /admin/motivos`.~~ Resuelto en la segunda ronda: `motivo_codigo` + `motivo_detalle` con mínimo en el servidor y 40 listas. **Comprobado en vivo:** 21 listas del panel son iguales a las del servidor (códigos y textos); `rechazo_perfil` suma en el servidor los 5 códigos viejos (no estorba). **Falta:** las 19 listas de dinero (`aprobar_desembolso`, `retener_desembolso`, `liberar_desembolso`, `devolucion`, `anular_boleto`, `partida_explicada`, `pedir_saldo_derechos`, `aceptar_contracargo`, `pedir_correccion`, `caso_incumplimiento`, `bloquear_cuenta`, `abrir_caso`, `retener_devolucion`, `levantar_bloqueo_cuenta`, `descartar_alerta`, `cerrar_sin_accion`, `levantar_bloqueo_chat`, `configuracion`) no traen la opción `otro` que el panel ofrece en todas. Manda el servidor: con «Otro motivo» responde `MOTIVO_DESCONOCIDO` y el panel muestra ese mensaje. Pido agregar `otro` a esas listas (o quitarlo del panel).
4. ~~**Doble aprobación** genérica.~~ Resuelto en la segunda ronda (`/admin/aprobaciones`, `MISMA_PERSONA`, `SEPARACION_DE_FUNCIONES`, `APROBACION_PENDIENTE`): el panel la usa en A4, A6 y A11. **Falta** registrar las acciones de A7 (desembolso mayor, devoluciones) y A15 (expulsión y su levantamiento).
5. ~~**Consultas que escriben en la bitácora** / `GET /admin/pendientes`.~~ Resuelto en la segunda ronda (`/admin/pendientes` y `/admin/bitacora/eventos` no auditan las consultas del equipo). **Falta:** `GET /admin/verificaciones` sigue dejando `panel.verificaciones_consultadas` en cada consulta (el panel ya hace una sola por pantalla), y `riesgo_alto` por cola en `/admin/pendientes`.
6. ~~**Filtros y orden en el servidor.**~~ Resuelto en la segunda ronda para A4 (`q`, `loteria`, `riesgo`, `orden`), A5 (`paso`, `modo`, `loteria`, `q`) y A10. **Falta:** `GET /admin/rifas` acepta un solo `estado` («Aprobadas» de A4 son nueve estados: el panel trae la lista y agrupa); `GET /admin/verificaciones` sin `q` ni `riesgo`; `responsable` en todas.
7. **Responsable y «revisando ahora».** Sigue sin existir (`responsable` llega siempre `null`). Pido `POST /admin/colas/{pantalla}/{id}/asignacion` `{ a: clave }`, `POST`/`DELETE …/toma`, y `responsable: { clave, nombre } | null`, `revisando: { clave, desde } | null` en las filas.
8. **Sugerencias del asistente.** Ninguna respuesta trae `sugerencia` (`{ accion, motivo, confianza: 0–100, senales: string[], modelo, cuando }`). ~~Riesgo derivado en el panel.~~ Resuelto en la segunda ronda: `riesgo` llega en A3 y A4.
9. ~~**Días hábiles y festivos.**~~ Resuelto en la segunda ronda (`GET /calendario/festivos` y los `vence` que calcula la API en A3, A4 y A5).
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
  - `imagenes: [{ codigo: "cedula_frente"|"cedula_reverso"|"selfie", url_firmada, tomada: datetime, prueba_de_vida?: int }]` (hoy «El proveedor no devolvió la imagen»); `pruebas: [{ codigo: "rostro"|"vida"|"documento"|"datos"|"edad"|"listas", valor: int|null, umbral: int|null, resultado_texto, estado }]`; `datos: { nacimiento: date, celular_verificado: date|null, correo_verificado: date|null, cuenta_creada: date, compras: { boletos, rifas }, reportes: int }`; `intento: { numero, maximo }`; `decidida_por: { clave, nombre }`.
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

- ~~Cuenta de destino, doble aprobación del desembolso y línea del desembolso en la liquidación.~~ Resuelto en la segunda ronda (`cuenta_destino`, `doble_aprobacion`, `linea_desembolso`).
- **Falta:** `GET /admin/finanzas?pestana=&segmento=&q=&loteria=&rifador=&umbral=&periodo=&pagina=`; desembolsos (`pedir`, aprobaciones con doble aprobación sobre el umbral, `retencion`), conciliación (partidas, anular boleto, explicar, cerrar, CSV), derechos (saldo, verificación), devoluciones (doble aprobación siempre), contracargos (respuesta, aceptación), corte de la pasarela; en la liquidación, recaudo de la pasarela, si está conciliada y los contracargos; `verificada` de la cuenta de destino; un listado de liquidaciones.

### A8 · Entregas

- **Falta todo:** `GET /admin/entregas?pestana=&vencidas=&q=&pagina=`; `GET /admin/entregas/{codigo}` (ganador, resultado, premio, documentos, lista de revisión, seguimiento, reclamo, desembolso); `POST …/cierre` `{ revision: string[] }` → `{ fila, sin_marcar }`; `…/correccion`, `…/incumplimiento`, `…/mensajes`.

### A9 · Reclamos y fraude

- **Falta todo:** `GET /admin/casos?pestana=casos|alertas|bloqueos&segmento=&mios=&q=&pagina=`; `GET /admin/casos/{id}`; `POST /admin/casos`, `…/resolucion`, `…/escalamiento`, `…/asignacion`, `…/decision`, `…/bloqueo`; `DELETE /admin/usuarios/{id}/bloqueo` `{ motivo }`.

### A10 · Bitácora

- ~~Paginación, `hasta`, filtros por rifa, quien y texto; actor con nombre; `rifa_codigo`; detalle por id; exportación que deja registro.~~ Resuelto en la segunda ronda (`/admin/bitacora/eventos`, `…/{id}`, `POST /admin/bitacora/exportaciones`).
- **Falta:** filtros por tipo de acción y origen en el servidor (con ellos el panel trae todas las páginas y filtra); `antes`, `despues`, `sesion`, `ip`, `pantalla` y el nombre de la rifa en el evento; exportar en PDF (`422 FORMATO_NO_DISPONIBLE`).

### A11 · Configuración

- ~~Matriz de permisos, equipo, `plazo_entrega_dias` y `umbral_doble_aprobacion`, cambiar un parámetro con doble aprobación.~~ Resuelto en la segunda ronda y conectado.
- **Falta:** `vigente_desde` en el cambio de un parámetro (hoy `datos = { valor }` y rige al aprobarse); cambiar loterías (habilitada, día, hora) y tamaños («por validar» → «habilitado») con doble aprobación; categorías (la lista única de `GET /categorias/catalogo` no tiene escritura), matriz y roles (`PATCH /admin/configuracion`); rifas abiertas por tamaño y por lotería; opción `otro` en la lista `configuracion` (§0.3).

### A12 · Fiscalización

- ~~El fiscalizador nunca escribe.~~ Resuelto en la segunda ronda (`403 SOLO_LECTURA`, probado en vivo) y sus consultas quedan en la bitácora (`fiscalizacion.consulta`).
- **Falta:** `GET /fiscalizacion/resumen`; `GET /fiscalizacion/{rifas,ventas,resultados,derechos}?desde&hasta&loteria&estado&rifador&q&pagina` (con totales de página); ficha y comprobantes (PDF) auditados; `POST /fiscalizacion/exportaciones` con marca de agua y huella. Hoy solo la pestaña Bitácora sale de la API; el encabezado y las otras cuatro pestañas son del ejemplo.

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

## 5. Historial (primera ronda y recorrido del 01/12/2026 08:05)

Del recorrido en el navegador de la mañana quedan abiertos: ~~bitácora sin código de rifa~~ (resuelto en la segunda ronda), ~~cada consulta del panel escribe en la bitácora~~ (resuelto salvo `/admin/verificaciones`), ~~no queda nada que decidir en la base de ensayo~~ (resuelto en la segunda ronda: casos sembrados con `--pendientes`), filtro de un solo estado en `GET /admin/rifas` (§0.6), evidencias sin datos en las rifas de las webs (A4), fechas del perfil en A3 y sorteos solo después del cierre (A6).
