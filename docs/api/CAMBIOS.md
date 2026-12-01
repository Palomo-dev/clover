# Cambios del contrato de la API · para las apps

Cada cambio dice la fecha, qué cambia, a qué apps afecta y qué deben hacer. Los cambios son **aditivos**
salvo donde se dice lo contrario; lo viejo sigue funcionando.

Apps: **CM** compradores móvil · **CW** compradores web · **RM** rifadores móvil · **RW** rifadores web ·
**P** panel.

## 01/12/2026 · Preparación de la prioridad 3 (módulos)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `GET /admin/rifas/{codigo}` (A4) trae el campo nuevo **`sugerencia`**: `null` hoy; cuando llegue el asistente, `{accion, motivo, confianza (0–100), senales, modelo, cuando}`. Es una sugerencia: nunca decide. | P | Nada por ahora. Mostrarla solo si no es `null`. |
| `POST /archivos`: la lista de `proposito` deja de ser cerrada; los módulos nuevos agregarán los suyos (p. ej. videos o adjuntos). Los nueve de hoy siguen igual. | Todas las que suben archivos | No validar `proposito` contra una lista fija en el cliente; regenerar tipos cuando lleguen los módulos. |

Las reglas para los cinco módulos nuevos (y cómo llegan sus cambios a este archivo) están en
[`docs/backend-modulos.md`](../backend-modulos.md).

## 01/12/2026 · Segunda ronda

### Transversales (integrador)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Fechas con zona de Bogotá.** Toda fecha sale ahora con `-05:00` (antes, las que venían directo de la base salían en UTC, `Z` o `+00:00`). Es el mismo instante, solo cambia la zona escrita. | Todas | Nada si ya parsean ISO 8601 con zona. Pueden quitar las conversiones manuales a Bogotá. |
| **`Content-Type: application/json; charset=utf-8`** en todas las respuestas. La API ya mandaba UTF-8 correcto; el `charset` evita que un cliente decodifique la «ú» como Latin-1. | Todas (RW reportó `Ãºltimas`) | Nada. Si un cliente forzaba Latin-1, quitarlo. |
| **Errores documentados en el OpenAPI:** cada ruta declara 400, 401, 403, 404, 409, 422 y 429 con el esquema `ErrorRespuesta` (`{"error": {"codigo", "mensaje", "detalles"}}`). Lista de códigos estables en `docs/api/ERRORES.md`. | Todas | Regenerar tipos (`npm run contrato` / `api:tipos`). |
| **Lista ÚNICA de categorías:** `GET /categorias/catalogo` → `categorias` (`codigo`, `nombre`, `grupo`, `grupo_nombre`, `estado`, `disponible_para_crear`) y `grupos` (`codigo`, `nombre`, `categorias`). Son 11: las 8 de R7 más Videojuegos, Herramientas y Viajes («por validar»). Los chips de C1 son los `grupos` («Tecnología» = Celulares + Computadores y tecnología). | CW, CM, RW, RM, P | **Incompatible en el contenido, no en la forma:** CW y CM tienen nombres propios («Tecnología», «Hogar», «Deportes y bicicletas»): úsenlos como **grupos** (`grupo`) y dejen de traducir a mano. `GET /categorias` (lista de nombres) sigue igual, ahora con 10 u 11 nombres. Para filtrar en C1 usen `grupo=` o `categorias=` (ver abajo). |
| `GET /calendario/festivos?anio=` → `[{fecha, nombre}]` (Colombia 2026 y 2027). | P, RW | Contar días hábiles con esta lista (o usar los `vence` que ya calcula la API). |
| Parámetros nuevos en `GET /parametros`: `umbral_doble_aprobacion` ($ 20.000.000), `plazo_entrega_dias` (30), `plazo_reclamo_premio_dias` (30), `verificacion_dias_habiles` (2), `verificacion_videollamada_dias_habiles` (3), `verificacion_hora_limite` («18:00»). Todos «supuesto». | RW, RM, P, CW | Leerlos de aquí en lugar de fijarlos en la app. |
| **Equipo del panel con roles finos:** agomez y jtorres (operaciones), crios (finanzas), smejia (moderación, nuevo), vortiz (cumplimiento), dcardenas (superadministrador, nuevo), fiscal.01 (fiscalización). Ya no tienen el rol `administrador`. Usuarios y contraseñas de ensayo en `backend/credenciales-ensayo.example.env`. | P | El panel ya mapea por correo; ahora la API decide con la misma matriz (ver «Panel y roles»). |
| **Pendientes sembrados** en ensayo: 2 por cola (A3, A4, A5, A6 por capturar, A6 por confirmar). Se repone con `python -m scripts.sembrar --pendientes` en `backend\`. | P | Probar las decisiones en vivo. Quien aprobó esas rifas es agomez: ella no puede capturar ni confirmar sus sorteos. |

### Panel y roles (A1, A2, A10, A11 y doble aprobación)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Ingreso A1:** `POST /acceso/panel/ingreso` `{usuario, contrasena}` (usuario = «agomez» o el correo) → `{intento, canal, destino (enmascarado), expira_en, intentos_restantes}`, y `POST /acceso/panel/segundo-factor` `{intento, codigo}` → `{token, expira_inactividad, usuario}`. Contraseña con Argon2id; al 5.º fallo seguido, `423 CUENTA_BLOQUEADA` por 30 minutos; error genérico `401 CREDENCIALES_INVALIDAS` con `detalles.intentos_restantes`. | P | Cambiar la pantalla de ingreso: usuario + contraseña → código del buzón (en ensayo). Las contraseñas de ensayo están en `backend/credenciales-ensayo.example.env`. |
| **Cierre por inactividad:** las sesiones del panel se cierran a los 15 minutos sin actividad y duran como máximo 12 horas; la respuesta es `401 NO_AUTENTICADO` con `detalles.motivo = "inactividad"`. | P | Al recibir ese 401, volver a A1 con el mensaje. |
| El ingreso del panel **solo con código** (`POST /acceso/sesiones` con `app: "panel"`) sigue en ensayo y en local, ahora como sesión `panel_codigo` (también con cierre por inactividad). En producción responde `403 INGRESO_CON_CONTRASENA`. | P | Puede seguir usándose en ensayo mientras se cambia A1. |
| **Permisos por la matriz de A11 en el servidor.** Cada ruta `/admin/*` pide su permiso (los mismos nombres de `apps/panel/src/reglas/permisos.ts`). Sin el permiso → `403 SIN_PERMISO` con `detalles.permiso`; el fiscalizador en cualquier escritura → `403 SOLO_LECTURA`. **Cambio de comportamiento:** finanzas y moderación ya no ven `GET /admin/rifas` ni A6; cumplimiento captura pero no confirma; el reloj de ensayo pide `ensayo.reloj` (operaciones y superadministrador). | P | Usar `usuario.permisos` y `usuario.solo_lectura` (nuevos en `UsuarioPublico`) para mostrar u ocultar acciones. |
| `UsuarioPublico` (todas las rutas que lo devuelven) suma `permisos: string[]`, `solo_lectura: bool` y `usuario_panel`. | P | Aditivo. |
| `GET /admin/permisos` (matriz), `GET /admin/equipo` (personas con rol de panel, `usuario_panel`/`clave`, `segundo_factor`, `bloqueado_hasta`). | P | Leer de aquí en vez de `datos/api/equipo.ts`. |
| `GET /admin/pendientes` → `{A3, A4, A5, A6, aprobaciones}` con `pendientes`, `vencen_hoy`, `vencidos`, `mas_antiguo`. **No escribe en la bitácora.** | P | Usarlo para el menú y A2 en lugar de pedir cada cola con `por_pagina=1`. |
| `GET /admin/motivos?lista=` → `[{lista, codigo, texto, minimo_detalle, detalle_opcional}]`. Son las 40 listas del panel (sacadas de `apps/panel/src/datos/tipos/*.ts`) más los 5 códigos viejos de A3. | P | Leer las listas de aquí. |
| **Doble aprobación genérica:** `GET /admin/aprobaciones/acciones`, `POST /admin/aprobaciones` `{accion, objeto_id, motivo_codigo, motivo_detalle, datos}`, `GET /admin/aprobaciones` (paginado; filtros `estado`, `accion`, `objeto_tipo`, `objeto_id`, `rifa_codigo`), `GET /admin/aprobaciones/{id o DA-…}` (con `puedes_aprobar` y `razon`), `POST …/aprobacion` `{nota}`, `POST …/rechazo` `{motivo_codigo, motivo_detalle}`, `POST …/cancelacion`. Quien pide no aprueba ni rechaza (`409 MISMA_PERSONA`); separación por acción (`409 SEPARACION_DE_FUNCIONES`); una sola pendiente por acción y objeto (`409 APROBACION_PENDIENTE`). Acciones registradas: `configuracion.cambiar_parametro`, `rifa.reabrir`, `sorteo.corregir`. | P | Usar estas rutas para A4 (reapertura), A6 (corrección) y A11 (cambiar un parámetro). A7 y A15 llegan con sus módulos. |
| **Bitácora:** `GET /admin/bitacora/eventos` (paginado; filtros `desde`, `hasta`, `entidad`, `entidad_id`, `actor_id`, `rifa_codigo`, `quien`, `accion` exacta o prefijo, `q`), con `codigo` («BT-0000039»), `actor {id, codigo, nombre, clave, roles}` y `rifa_codigo`; `GET /admin/bitacora/eventos/{id}`; `POST /admin/bitacora/exportaciones` → CSV con BOM y registro «bitacora.exportada». Las consultas del fiscalizador quedan en la bitácora (`fiscalizacion.consulta`); las del equipo, no. `GET /admin/bitacora` (forma vieja) no cambia. | P | Pasar A10 a `/eventos`. El PDF responde `422 FORMATO_NO_DISPONIBLE`. |

### Panel · A3, A4 y A5

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| A3 `POST /admin/verificaciones/{id}/decision` acepta además `motivo_codigo` + `motivo_detalle` (lista `rechazo_perfil`, mínimo 20), `permitir_nuevo_intento` (se bloquea con `cedula_alterada`, `menor_de_edad`, `cedula_registrada`: `422 NUEVO_INTENTO_NO_PERMITIDO`), `nota` y `confirma_revision`. Aprobar cuando el proveedor no aprobó solo pide una nota de 20 caracteres (en `nota` o en el `motivo` viejo); **si se manda `confirma_revision`, debe ser `true`** (`422 CONFIRMACION_REQUERIDA`). Las filas de `GET /admin/verificaciones` suman `riesgo` y `permitir_nuevo_intento`. | P, RW, RM | P: mandar `confirma_revision: true` y la nota. RW/RM: R4 muestra los 9 motivos nuevos con su texto, y `puede_reintentar: false` cuando no se permite (`409 VERIFICACION_SIN_NUEVO_INTENTO` al reenviar). |
| A4 `GET /admin/rifas`: filas con `rifador_codigo`, `loteria_codigo`, `reglas_que_fallan[]`, `vendidos`, `riesgo` (derivado: 0 reglas bajo, 1 medio, 2+ alto), `vence` (72 h en A4; 2 días hábiles en A5), `responsable: null`, `modo_operador`; filtros `q`, `loteria`, `riesgo`, `orden` (`riesgo_y_vencimiento` \| `recibido`). | P | Quitar el N+1 y los filtros en memoria. |
| A4 `POST /admin/rifas/{codigo}/decision` acepta además `motivo_codigo`, `motivo_detalle` y `motivos[]` (listas `devolver_rifa` y `rechazo_rifa`); el `motivo` de texto sigue valiendo (queda con código «otro»). La respuesta suma `motivo_codigos`. | P | Mandar los códigos en lugar de los textos unidos. |
| A4 reapertura: `POST /admin/rifas/{codigo}/reapertura` (201), `…/reapertura/aprobacion`, `…/reapertura/rechazo` (también por `/admin/aprobaciones` con `rifa.reabrir`). Quien rechazó no pide, no aprueba ni decide la revisión reabierta. Al aprobarse, la rifa vuelve a revisión y se anula la devolución pendiente del pago previo. | P | Conectar el botón de reapertura. |
| A5: `POST /admin/rifas/{codigo}/radicacion` acepta un cuerpo opcional `{radicado, fecha, comprobante_ref, esperar_respuesta}`; nuevas `POST …/respuesta-operador` `{tipo: autorizada\|con_observaciones\|negada, …}`, `POST …/desistimiento` `{motivo_codigo, motivo_detalle}`, `GET /admin/tramites?paso=&modo=&loteria=&q=` (paginado) y, en ensayo, `POST /ensayo/operador/{codigo}/respuesta` `{tipo, demora_dias, registrar}`. | P | Conectar A5 completo; en ensayo, radicar con `esperar_respuesta: true` para probar «Registrar respuesta». |

### Panel · A6 y liquidación

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| Capturas: aceptan además `numero_sorteo_loteria` y `fecha_sorteo_loteria` (si llega, debe ser el día del sorteo: `422 FECHA_SORTEO_NO_COINCIDE`). En el detalle: cada captura con esos datos y `nueva_captura`; `anteriores[]` (capturas reemplazadas); `correccion`; `boleto_ganador.comprador {codigo, alias}`, `comprado_en`, `valor`; `separacion` suma `puedes_pedir_nueva_captura`, `puedes_pedir_correccion`, `razon_correccion`. Lista y detalle suman `vendidos`, `emitidos`, `correccion_pendiente`. | P | Mostrar los datos nuevos. |
| `POST /admin/sorteos/{id}/pedidos-captura` `{fuente, nota}`; confirmar con una captura marcada responde `409 NUEVA_CAPTURA_PENDIENTE`. | P | Conectar «Pedir nueva captura». |
| Corrección con doble aprobación: `POST /admin/sorteos/{id}/correccion` `{motivo_codigo, motivo_detalle, fuentes[2]}` (201), `…/correccion/aprobacion` `{nota, reviso_evidencias}`, `…/correccion/rechazo`. Solo sorteos confirmados de rifas sin liquidación; quien confirmó el resultado original no aprueba. | P | Conectar la corrección. |
| `GET /admin/sorteos/calendario?mes=AAAA-MM` → `[{fecha, sorteos, por_confirmar, por_capturar, rifas_en_venta}]`. | P | Usarlo en el calendario de A6. |
| Liquidación (`POST` y `GET /admin/rifas/{codigo}/liquidacion`, `GET /rifador/rifas/{codigo}/liquidacion`): suma `linea_desembolso[]`, `doble_aprobacion {requerida, umbral, texto}`, `cuenta_destino {banco, tipo, tipo_visible, ultimos4, numero, titular}`; `POST` pide `finanzas.pedir` y responde `409 CORRECCION_PENDIENTE` si hay una corrección pendiente. | P, RW, RM | Mostrar la línea del desembolso y la cuenta. |

### Rifador (R2–R19)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `RifaDetalle` suma `enlace` (`https://ensayo.clover.example/r/RF-…`), `puede_descartar` y `premio.categoria_codigo`; `GET /rifador/rifas` oculta las canceladas salvo `?incluir_canceladas=true`. | RW, RM | Usar `enlace` en R14. |
| `DELETE /rifador/rifas/{codigo}` descarta un borrador (o una devuelta sin pagar): 204; si no se puede, `409 RIFA_NO_DESCARTABLE` o `PAGO_PREVIO_PENDIENTE`. | RW, RM | Conectar «Descartar». |
| `PUT …/premio`: `categoria` acepta el código o el nombre de la lista única (guarda el nombre). Fotos y video, evidencias, póliza propia, certificado de Cámara y certificación bancaria aceptan referencias `ARC-…` de `POST /archivos` y las validan (dueño y propósito); el texto libre se sigue aceptando en ensayo. | RW, RM | Subir los archivos con `POST /archivos` y mandar la referencia. |
| R14: `GET /rifador/rifas/{codigo}/ventas` → `{hoy, total, compradores_distintos, por_dia[7], reservados_ahora, proxima_reserva_vence}`; `GET …/ventas/recientes` (paginado; alias, nombre público, números, total, medio, hora). | RW, RM | Conectar R14. |
| R15: `GET /rifador/rifas/{codigo}/sorteo` suma `ganador_entrega` (nombre completo, ciudad, `verificacion_identidad: "pendiente"`, horas), `ventas_cerradas_en`, `resultado_publicado_en` y en el reporte previo `enviado_operador_en` y `linea_tiempo`. `ganador` no cambia. | RW, RM | Leer los datos de coordinación de `ganador_entrega`. |
| R18: `GET /rifador/historial` (paginado) y `GET /rifador/documentos`. R19: `GET` y `PATCH /rifador/perfil-publico` `{descripcion, foto_ref, ciudad}` (rechaza teléfonos y enlaces; `seguidores: null`). | RW, RM | Conectar R18 y R19. |
| R6: `GET /rifador/inicio` suma `mensajes_sin_leer: null` y `preguntas_sin_responder: null` (null = el módulo aún no existe). R4: la fecha límite de la revisión manual sale de los parámetros y salta festivos. | RW, RM | Mostrar «—» cuando sea null. |

### Comprador, listas y disponibilidad en vivo

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `GET /rifas`: filtros nuevos `categorias` (varios, por coma), `grupo`, `cantidad_min`, `cantidad_max`, `orden=mas_vendidas` y `orden=recomendadas` (intereses del usuario con sesión, luego sorteo más cercano). La tarjeta suma `valor_premio`, `cierre_ventas_en`, `reservados`, `estado`, `rifador_id`, `rifador.id` (código `US-…`), `categoria_codigo`, `grupo`, `grupo_nombre`. | CW, CM | Quitar el N+1 de la tarjeta y los filtros en el cliente. |
| `GET /rifas/{codigo}` suma `rifador_id`, `rifador.id`, `ancho_numero`, `usa_serie`, `cifras_ganadoras`, `preguntas: 0`, `categoria_codigo`, `grupo`. | CW, CM | Usar `ancho_numero`/`usa_serie` en vez de calcularlos. |
| C4: `GET /rifas/{codigo}/numeros` acepta `desde`, `hasta`, `tamano_bloque` (bloques de varios niveles); nuevas `GET /rifas/{codigo}/numeros/azar?cantidad=&excluir=` (no reserva), `GET /rifas/{codigo}/conteos` (con `ETag`; `304` con `If-None-Match`) y `GET /rifas/{codigo}/numeros/eventos` (**Server-Sent Events**: evento `conteos` al conectar y cada vez que cambian; `: ping` cada 15 s; `event: fin` a los 5 minutos). CORS expone `ETag` y acepta `If-None-Match`. | CW, CM | Reemplazar el sondeo cada 15 s por SSE (o por `/conteos` con ETag). |
| Reservas (`POST /rifas/{codigo}/reservas`, `GET /reservas/{id}`): `creada_en`. `ResumenRifa`: `rifador_id`. | CW, CM | Quitar el cálculo de `creadaEn`. |
| Boletos: el talón (C7, C10) suma `codigo_corto` (sin `ENSAYO-`), `comprado_en`, `valor`, `titular`; `GET /boletos` suma en cada boleto `codigo_verificacion`, `codigo_corto`, `comprado_en`, `precio_pagado`, `titular`, `estado`; `GET /boletos/{id}` suma `comprado_en`, `valor`, `rifador_id`. Líneas de tiempo de C10 y C15: `fecha` ISO por paso. | CW, CM | Quitar el N+1 de C9 y validar con `codigo_corto`. |
| `GET /verificador/{codigo}` suma `codigo_corto`, `rifa_codigo`, `cantidad_boletos`, `vendidos`, `cierre_ventas_en`, `fecha_sorteo`, `loteria`, `regla`, `cifras`, `ancho_numero`, `usa_serie`, `resultado_sorteo {…}`, `comprado_en`, `rifador_id`. (`resultado` sigue siendo «valido» o «anulado».) | CW, CM | Dejar de sacar datos de los textos. |
| **Cuenta (C16):** `GET /usuarios/yo/cuenta`; `PATCH /usuarios/yo` `{alias, nombres, apellidos, ciudad, intereses}` (nombres y apellidos no cambian con boletos emitidos: `409 DATOS_NOMINATIVOS`); `POST /usuarios/yo/contacto` y `…/contacto/confirmacion` (cambiar correo o celular con código); `GET`/`PUT /usuarios/yo/notificaciones` (`resultados` siempre activa); `POST`/`DELETE /usuarios/yo/dispositivos` (token push); `DELETE /usuarios/yo` (`409 CUENTA_CON_BOLETOS` o `CUENTA_CON_RIFAS`; si se puede, desactiva y borra contacto, alias, ciudad, intereses, preferencias y dispositivos; nombre y documento se conservan por obligación legal). `GET /usuarios/yo` no cambia. | CW, CM | `actualizarCuenta` y `eliminarCuenta` ya pueden ir a la API. |

### Archivos

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `POST /archivos` (multipart: `proposito` y `archivo`, en ese orden) → `201 {referencia (ARC-…), proposito, nombre, tipo_contenido, tamano, sha256, creado_en, url_contenido}`; `GET /archivos/{referencia}`, `GET /archivos/{referencia}/contenido` (descarga como adjunto, `nosniff`) y `DELETE /archivos/{referencia}`. El tipo se valida por los bytes, no por la extensión. Límites: fotos JPG/PNG/WEBP 10 MB; video MP4/MOV 100 MB; documentos PDF/JPG/PNG 10 MB; identidad JPG/PNG 10 MB (sensible). Errores: `413 ARCHIVO_DEMASIADO_GRANDE`, `415 TIPO_NO_PERMITIDO`, `422 PROPOSITO_INVALIDO` / `ARCHIVO_VACIO`, `409 ARCHIVO_EN_USO`. Solo ven un archivo su dueño y el panel con permiso; los demás reciben 404. | RW, RM, CM, CW, P | Subir los archivos y mandar la `referencia` donde hoy mandan un nombre. |

### Lo único no aditivo

- **Categorías** (contenido): las apps de compradores deben usar los `grupos` de `/categorias/catalogo`; los nombres viejos siguen sirviendo como `categoria` exacta.
- **Permisos** (comportamiento): rutas del panel que antes aceptaba cualquier administrador ahora siguen la matriz de A11. El rol `administrador` de la primera ronda conserva todos los permisos.
- **Sesiones del panel** (comportamiento): cierre a los 15 minutos sin actividad y máximo 12 horas.
- **Fechas** (formato): `-05:00` en lugar de `Z` o `+00:00`; mismo instante.
- **A3 · aprobar con el proveedor sin aprobación automática** (regla ahora en el servidor): pide una nota de al menos 20 caracteres (en `nota` o en el `motivo` viejo). El panel ya la pedía en su interfaz; debe mandarla.
