# Cambios del contrato de la API · para las apps

Cada cambio dice la fecha, qué cambia, a qué apps afecta y qué deben hacer. Los cambios son **aditivos**
salvo donde se dice lo contrario; lo viejo sigue funcionando.

Apps: **CM** compradores móvil · **CW** compradores web · **RM** rifadores móvil · **RW** rifadores web ·
**P** panel.

## 01/12/2026 · Módulo «asistente» integrado (C30, C31, R23, R27, R28, A16 y la señal de riesgo de A4 y A13)

Todo es **aditivo en la forma**: 31 operaciones nuevas en 28 rutas, ninguna ruta existente cambia de forma. El
asistente es una **inteligencia artificial simulada y determinista** (proveedor `simulado`): no llama a ningún modelo
externo; el proveedor real (`claude`) está apagado y su paquete no está instalado. Las respuestas del asistente no
tienen `response_model`; la forma está en `backend/app/modulos/asistente/ENTREGA.md` (§3 y «Bloques») e `INTEGRAR.md`.

### Compradores (C30, C31)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **C30 asistente:** `GET /asistente/presentacion?app=compradores`, `POST\|GET /asistente/conversaciones`, `GET /asistente/conversaciones/{id}`, `POST /asistente/conversaciones/{id}/mensajes` (JSON; con `Accept: text/event-stream`, SSE con `inicio`, `texto`, `bloque`, `fin`), `POST /asistente/mensajes/{id}/reporte` (lista `asistente_reporte`), `POST …/valoracion` («No me sirvió»), `POST /asistente/pausa` («Sí, por hoy no», hasta la medianoche). Cada mensaje trae `autor.tipo = "inteligencia_artificial"` y `bloques` por `tipo` (`tarjeta_rifa`, `garantias`, `boletos`, `numero_no_disponible`, `resumen_compra`, `completar_cuenta`, `completar_registro`, `temporizador`, `pasarela`, `opciones`…). Mensaje con datos de tarjeta → `422 DATOS_DE_TARJETA` (no se guarda). | CW, CM | Reemplazar el guion de `preguntarAsistente` por estas rutas; mostrar el 422 como «Aviso de bloqueo en chat». |
| **C31 compra guiada:** al tocar «Sí, reservar» del bloque `resumen_compra`, `POST /asistente/acciones/{accion_id}/confirmacion` `{"confirmo": true, "ubicacion": {…}}` (el MISMO objeto `ubicacion` de `POST /rifas/{codigo}/reservas`); `GET /asistente/acciones/{id}`, `POST …/cancelacion`. La reserva es la del núcleo y se paga con `POST /reservas/{id}/pagos` (bloque `pasarela`, con `ubicacion` otra vez). Errores: `ACCION_YA_RESUELTA`, `ACCION_VENCIDA` (409), `CONFIRMACION_REQUERIDA` (422) y los mismos de la compra normal. | CW, CM | Conectar C31; mandar `ubicacion` igual que en C4–C6. |
| ⚠ **La compra guiada exige lo mismo que la compra normal:** registro del jugador (si falta o está por actualizar no hay resumen: bloque `completar_registro`, destino `registro_jugador`), edad, cierre de ventas, ubicación, sesión única (`401 SESION_REEMPLAZADA`), bloqueo de A9 (`403 CUENTA_BLOQUEADA_POR_REVISION`) y **suspensión de A15**: la persona suspendida conversa, pero no recibe resumen y al confirmar una propuesta vieja recibe `403 CUENTA_SUSPENDIDA` (la propuesta queda pendiente). | CW, CM | Mostrar el texto del asistente o el error; no reintentar. |

### Rifadores (R23, R27, R28)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **R27 asistente del rifador:** las rutas de C30 con `app=rifadores` y `contexto` (`rifa_codigo`, `paso`, `video`), más `POST /asistente/acciones/{id}/deshacer` (descripción) y `DELETE /asistente/conversaciones/{id}`. Factura y subtítulos son **simulados**; el video para subtítulos puede venir con propósito `video_premio` o `video_contenido` (R20, 200 MB). Los chips dicen el porcentaje del parámetro («Explícame la regla del 40 %»). | RW, RM | Conectar R27. |
| **R23 respuestas sugeridas:** `POST /asistente/sugerencias-respuesta` (`rifa_codigo`, `conversacion_id` del chat real o `mensajes`): tres textos para copiar, nunca se envían solos. | RW, RM | Conectar el botón «Sugerir respuesta» de R23. |
| ⚠ **R28 respuestas automáticas en el chat real:** `GET /rifador/respuestas-automaticas`, `GET\|PUT /rifador/rifas/{codigo}/respuestas-automaticas`, `GET …/registro`, `POST /asistente/respuestas-automaticas/reporte` (lista `asistente_reporte_automatica`). Con la rifa en venta y las automáticas activas, una pregunta de un comprador en C25 recibe una respuesta de tipo `automatico`, en nombre del rifador y con la etiqueta «Respuesta automática · Inteligencia artificial» (al instante o a los 10 minutos si el rifador no contesta). | RW, RM, CW, CM | Conectar R28; en C25/R23 pintar la etiqueta de los mensajes `automatico` (ya llega). |

### Panel (A16, A4, A13)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **A16 calidad del asistente:** `GET /admin/asistente/casos` (pestañas, filtros, resumen), `GET …/{codigo}`, `POST …/toma\|correccion\|escalamiento\|cierre`, `GET /admin/asistente/consumo`, `PUT /admin/asistente/consumo/{usuario_id}/limite`. Permisos existentes `asistente.ver` y `asistente.corregir`. Lista nueva `asistente_falla`. | P | Conectar A16. |
| ⚠ **A4 `sugerencia` ya llega:** `GET /admin/rifas/{codigo}` trae `sugerencia` `{accion, motivo, confianza, senales, modelo, cuando, pie}` (antes el campo estaba anunciado pero el esquema lo dejaba fuera; ahora está en el contrato). `accion` es un código: `revisar_primero`, `revisar_con_cuidado` o `sin_alertas`. Nunca decide. | P | Mostrarla como «Sugerencia del asistente»; traducir el código de `accion` a texto. |
| **A4/A13 señal de riesgo:** `GET /admin/asistente/riesgo/rifas?codigos=` (lote, ordenado por puntaje), `GET /admin/asistente/riesgo/rifas/{codigo}`, `POST /admin/asistente/riesgo/contenido` (revisión previa de un video). | P | Opcional: ordenar la cola de A4 por la señal. |
| **A14/A15:** `sugerencia` sigue en `null` (no hay interfaz acordada con el asistente para reportes). | P | Nada. |
| **Parámetros nuevos** («supuesto»): `asistente_limite_comprador_mes` (5.000), `asistente_limite_rifador_mes` (20.000), `asistente_mensajes_dia` (300), `asistente_tarifa_mil_tokens` (45), `asistente_retencion_dias` (90), `automaticas_espera_minutos` (10), `asistente_largo_mensaje` (1.000). | P | Se cambian desde A11 con doble aprobación. |
| **Ensayo:** `POST /ensayo/asistente/mensaje-comprador` simula la pregunta de un comprador para R28 (404 fuera de ensayo). | todas | Solo pruebas. |

## 01/12/2026 · Módulo «social_mensajes» integrado (C24–C29, R22–R25, A14, A15)

Todo es **aditivo en la forma**: 54 operaciones nuevas (una es el WebSocket), ninguna ruta existente cambia de forma.
**Tres cambios de comportamiento del núcleo** (marcados ⚠): las sanciones de A15 rigen en todo Clover, y «Bloquear
también» de C29 ya bloquea en el servidor. Las respuestas no tienen `response_model`; la forma está en
`backend/app/modulos/social_mensajes/ENTREGA.md` e `INTEGRAR.md` y en sus pruebas. Listas por cursor: `antes` y
`despues`, con `cursor_antes`, `cursor_despues` y `hay_mas`.

### Compradores y rifadores (C24–C29, R22–R25)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **C24/R22 bandeja:** `GET /mensajes/bandeja` (filtros, búsqueda, no leídos, archivados), `GET /mensajes/contador` (para la barra de pestañas), `PATCH /conversaciones/{ident}/ajustes` (silenciar, archivar, marcar como no leída). `GET /rifador/inicio` → `mensajes_sin_leer` sigue en `null`: el contador va por `/mensajes/contador`. | CW, CM, RW, RM | Conectar C24/R22. |
| **C25/R23 chat uno a uno:** `POST /conversaciones` (201 nueva, 200 si ya existía), `GET /conversaciones/{ident}` (tarjeta de la rifa, `puede_escribir` y `razon`: `bloqueaste`, `no_disponible`, `suspendido`, `grupo_en_revision`, `ya_no_eres_miembro`, `canal_solo_lectura`, `canal_cerrado`), `GET\|POST /conversaciones/{ident}/mensajes` (`id_cliente` para no duplicar), `POST …/lectura`, `POST /mensajes/revision` (qué ocultaría el filtro antes de enviar), `GET /mensajes/adjuntos/{referencia}`. Fotos con `POST /archivos` y el **propósito nuevo** `adjunto_mensaje` (JPG, PNG o WEBP, hasta 10 MB). | CW, CM, RW, RM | Conectar C25/R23. |
| **Filtro de contacto y pago (en el servidor, en todo chat):** cada mensaje trae `texto` ya filtrado, `fragmentos [{tipo, inicio, fin, etiqueta}]`, `avisos [{tipo, texto}]` y, solo para su autor, `aviso_remitente`. El original nunca sale. | CW, CM, RW, RM | Pintar los fragmentos y avisos; no reconstruir el original. |
| **Tiempo real:** `WS /mensajes/tiempo-real` (el token va en el **primer mensaje** `{"tipo":"autenticar","token":…,"despues":n}`, nunca en la URL; cierres 4401 sin sesión, 4403 expulsado, 4429 demasiadas conexiones —máximo 3 por persona entre WebSocket y SSE— y 4000 «reconecta»), `GET /mensajes/eventos` (SSE, `Last-Event-ID`) y `GET /mensajes/novedades` (respaldo por consulta). | CW, CM, RW, RM | Usar el WebSocket; reconectar con el cursor. |
| **C26/C27/R25 grupos:** `GET\|POST /grupos`, `GET /grupos/invitaciones`, `GET /grupos/enlace/{codigo}`, `GET\|PATCH /grupos/{ident}`, `GET …/miembros`, `GET\|POST …/rifas`, `POST …/invitaciones`, `POST …/union`, `POST …/invitacion/rechazo`, `POST …/enlace`, `DELETE\|PATCH …/miembros/{miembro}`, `POST …/salida`. Propósito nuevo `foto_grupo`. Invitar respeta «Quién puede escribirte» de C23. | CW, CM, RW, RM | Conectar C26, C27, R25. |
| **C28/R24 canal de la rifa:** `GET /rifas/{codigo}/canal` (solo lectura para quien compró), `POST\|DELETE /rifador/rifas/{codigo}/canal/novedades…` (una novedad con contacto o pago se rechaza: `NOVEDAD_CON_CONTACTO`, `NOVEDAD_CON_ENLACE`). | CW, CM, RW, RM | Conectar C28/R24. |
| **C29 reportar:** `GET /reportes/motivos?tipo=`, `GET /reportes/estado` («Ya reportado»), `POST /reportes` (mensaje, conversación, grupo, canal, perfil, **video y pregunta**; hasta 3 capturas con el propósito nuevo `evidencia_reporte`; lista nueva `reporte_usuario`). | CW, CM, RW, RM | Conectar C29. |
| ⚠ **C29 «Bloquear también» bloquea en el servidor:** con `bloquear: true`, la respuesta trae `bloqueo_aplicado: true` y el bloqueo queda hecho (el mismo de `PUT /bloqueos/{codigo}`: corta los seguimientos y aparece en `GET /cuenta/bloqueos`). `bloquear_con` solo sale si no se pudo (p. ej., el reportado es del equipo de Clover). | CW, CM, RW, RM | No llamar `PUT /bloqueos/{codigo}` después de reportar; solo si llega `bloquear_con`. |
| **C16 mis sanciones:** `GET /cuenta/sanciones` (efecto, `puede_apelar`), `POST /cuenta/sanciones/{codigo}/apelacion` (una vez y dentro del plazo: `YA_APELASTE`, `PLAZO_APELACION_VENCIDO`). | CW, CM, RW, RM | Conectar en Cuenta y soporte. |
| ⚠ **Suspensión (A15) en todo Clover:** la persona suspendida (7, 30 o 90 días, o la preventiva mientras falta la segunda aprobación de una expulsión) **sigue entrando** (ve sus boletos y sorteos, reclama premios), pero recibe `403 CUENTA_SUSPENDIDA` («Tu cuenta está suspendida hasta el 08/12/2026 a las 14:30…»; la preventiva, sin fecha) al reservar (`POST /rifas/{codigo}/reservas` con sesión), asociar una reserva, pagar (`POST /reservas/{id}/pagos`), crear, pagar y enviar, reenviar o publicar una rifa (R7, R12, R10, R13), subir un video (R20), preguntar (C20) o responder (R26), y en el chat. `detalles`: `{motivo: "cuenta_suspendida", sancion, hasta, preventiva}`. | CW, CM, RW, RM | Mostrar el mensaje; no reintentar. |
| ⚠ **Expulsión (A15) cierra la cuenta:** `403 CUENTA_EXPULSADA` al pedir código, al ingresar y en **cualquier ruta con sesión** (`detalles.motivo = "cuenta_expulsada"`); el WebSocket cierra con 4403. **Única excepción:** con la sesión que ya tenía abierta, `GET /cuenta/sanciones` y `POST /cuenta/sanciones/{codigo}/apelacion` siguen sirviendo. En rutas con sesión opcional cuenta como visitante. Si la expulsión se levanta, la misma sesión vuelve a servir. Distinto de `CUENTA_BLOQUEADA_POR_REVISION` (A9). | CW, CM, RW, RM | Ante el 403, llevar a «Mis sanciones» (si la sesión sigue en el teléfono) en vez de cerrar la sesión a ciegas. |
| **Errores nuevos:** `NO_PUEDES_ESCRIBIR`, `RIFADOR_NO_INICIA`, `MAYOR_DE_EDAD_REQUERIDO`, `CANAL_SOLO_LECTURA`, `CANAL_CERRADO`, `GRUPO_EN_REVISION`, `YA_NO_ERES_MIEMBRO`, `NOMBRE_CON_CONTACTO`, `LIMITE_GRUPOS`, `DEMASIADOS_MENSAJES`, `DEMASIADOS_REPORTES`, `DEMASIADAS_INVITACIONES`, `DEMASIADAS_NOVEDADES`, `DEMASIADAS_CONEXIONES` (los de límite, 429), `REPORTE_PROPIO`, `TIPO_NO_REPORTABLE`, `YA_APELASTE`, `PLAZO_APELACION_VENCIDO`, `CUENTA_SUSPENDIDA`, `CUENTA_EXPULSADA`. | todas | Ver `ERRORES.md`. |

### Panel (A14, A15)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **A14 reportes:** `GET /admin/reportes` (cola agrupada con resumen; trae casos de `mensaje`, `conversacion`, `grupo`, `canal`, `perfil`, `video` y `pregunta`), `GET /admin/reportes/{codigo}` (enmascarado; deja bitácora), `GET …/conversacion` (bitácora), `POST\|DELETE …/toma`, `POST …/sancion` (expulsión → doble aprobación `sancion.expulsar` y suspensión preventiva), `POST …/descarte`, `POST …/reclamo`. Permisos `reportes.ver`, `reportes.sancionar`. `sugerencia` llega en `null`. Nadie decide un reporte sobre sí mismo (`DECISION_PROPIA`, 409). | P | Conectar A14. |
| **A15 sanciones:** `GET /admin/sanciones?pestana=pendientes\|advertidos\|suspendidos\|expulsados\|levantadas`, `GET /admin/sanciones/{codigo}` (`SN-…` o `AP-…`), `POST …/levantamiento` (expulsión: doble aprobación `sancion.levantar_expulsion`), `POST …/segunda-aprobacion`, `POST …/rechazo`, `POST /admin/apelaciones/{codigo}/confirmacion\|levantamiento\|cambio`. Permisos `sanciones.ver`, `sanciones.decidir`, `sanciones.expulsar`. `SEPARACION_DE_FUNCIONES` y `MISMA_PERSONA` como en el resto. ⚠ Lo que se decide aquí rige ahora en compras, rifas e ingreso (ver arriba). | P | Conectar A15. El texto «Qué significa cada sanción» ya es cierto en el servidor. |
| **A9 alertas de chat:** cada mensaje con un teléfono o un dato o enlace de pago ocultos abre (una vez por mensaje) la alerta «contacto_fuera» de A9, sin extracto (el evento no lleva texto). | P | Nada nuevo: ya se muestran en la pestaña «Chats». |
| **Listas y parámetros nuevos:** lista `reporte_usuario` (12 motivos, `GET /admin/motivos`); parámetros «supuesto» `mensajes_por_minuto` (20), `mensajes_por_dia` (1000), `mensaje_largo_maximo` (2000), `novedad_largo_maximo` (500), `mensaje_adjuntos_maximo` (4), `grupos_creados_maximo` (5), `grupo_miembros_maximo` (5000), `invitaciones_por_dia` (100), `reportes_por_dia` (20), `reporte_evidencias_maximo` (3), `reporte_contexto_mensajes` (10), `reporte_horas_riesgo_alto\|medio\|bajo` (24/48/72), `reportantes_para_riesgo_alto` (3), `suspension_dias_opciones` ([7, 30, 90]), `apelacion_dias_para_apelar` (15), `apelacion_horas_respuesta` (72), `advertencia_dias_historial` (180), `expulsion_preventiva_horas` (72), `novedades_por_dia` (10). | P | Se cambian desde A11 con doble aprobación. |

## 01/12/2026 · Módulo «social_contenido» integrado (C17–C23, C20, R20, R21, R26, A13)

Todo es **aditivo en la forma**: 52 operaciones nuevas, ninguna ruta existente cambia de forma. **Dos campos que ya
existían dejan de ser fijos** (marcados ⚠). Las respuestas de las rutas nuevas no tienen `response_model` (el OpenAPI
documenta entradas y errores); la forma está en `backend/app/modulos/social_contenido/ENTREGA.md` e `INTEGRAR.md` y
en sus pruebas. Paginación de todo lo que crece **por cursor**: `?cursor=&limite=` (1–50) →
`{items, hay_mas, siguiente_cursor, …}`; el cursor es opaco y firmado (`422 CURSOR_INVALIDO` si se altera).

### Compradores (C17–C23, C20)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **C17 Descubrir:** `GET /descubrir?pestana=para_ti\|siguiendo&departamento=` (sesión opcional; cada video trae `puntaje`, `puntaje_partes`, `por_que` y la `autorizacion` de su rifa), `GET /videos/{codigo}`, `GET /videos/{codigo}/contenido` (admite `Range` → 206), `GET /videos/{codigo}/portada`, `POST /videos/{codigo}/vistas` (idempotente), `PUT\|DELETE /videos/{codigo}/guardado`, `POST /videos/{codigo}/compartidos` (texto y enlace), `PUT /videos/{codigo}/no-me-interesa`, `GET /cuenta/guardados`. `departamento` es el código DANE de quien mira (de la ubicación o la ciudad): una rifa departamental no se muestra si no se sabe dónde está. | CW, CM | Conectar C17. Mandar `departamento` siempre que se conozca. |
| **C18 intereses:** `GET /descubrir/intereses` (opciones y elegidas). Se guardan como antes con `PATCH /usuarios/yo`. | CW, CM | Nada nuevo para guardar. |
| **C19 perfil del rifador:** `GET /rifadores/{codigo}/perfil` (lo de R19 más seguidores, «lo sigo», bloqueo, suspensión), `GET /rifadores/{codigo}/rifas?tipo=activas\|pasadas` (con número ganador), `GET /rifadores/{codigo}/videos`, `GET /rifadores/{codigo}/entregas` (sin fecha, lugar ni acta todavía: `null`), `PUT\|DELETE /seguimientos/{codigo}`. | CW, CM | Conectar C19. |
| **C20 preguntas:** `GET /rifas/{codigo}/preguntas?filtro=` y `POST /rifas/{codigo}/preguntas` (solo con la rifa en venta; sin teléfonos, correos ni enlaces; límite por hora `soc_preguntas_por_hora`). Errores `PREGUNTA_INVALIDA`, `PREGUNTAS_CERRADAS`, `DEMASIADAS_PREGUNTAS`, `NO_PUEDES_PREGUNTAR`. | CW, CM | Conectar C20. |
| ⚠ **Ficha C2:** `GET /rifas/{codigo}` → `preguntas` ahora es el número real de preguntas visibles de la rifa (antes siempre `0`). | CW, CM | Mostrar el número; ya no es fijo. |
| **C21–C23 perfil social, privacidad y bloqueos:** `GET\|PATCH /cuenta/perfil-social` (alias social 3–20 `[a-z0-9._]`, único → `ALIAS_INVALIDO` 422, `ALIAS_OCUPADO` 409; foto con `foto_ref` `ARC-…` de propósito `foto_perfil`), `GET /cuenta/perfil-social/vista-publica`, `GET /usuarios/{codigo}/seguidores` (solo el dueño) y `/seguidos` (si el dueño lo muestra; si no, `LISTA_PRIVADA`), `GET /perfiles/{codigo}/foto`, `GET /compradores/{alias}`, `GET\|PUT /cuenta/privacidad`, `GET /cuenta/bloqueos`, `PUT\|DELETE /bloqueos/{codigo}`. El perfil del comprador nace **privado** (solo el alias) y «Quién puede escribirte» = «Personas que sigo» (rifadores: «Todos»). Quien fue bloqueado recibe `404 PERFIL_NO_DISPONIBLE` («Este perfil ya no está disponible»), igual que si no existiera. No se bloquea al equipo de Clover (`NO_SE_PUEDE_BLOQUEAR`). | CW, CM | Conectar C21–C23. Ojo: el alias social no es el `alias` de `PATCH /usuarios/yo` (2–40 caracteres con espacios); `ALIAS_INVALIDO` sale con dos reglas distintas según la ruta (ver el mensaje). |

### Rifadores (R20, R21, R26)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **R20 subir video:** `GET /rifador/videos/reglas` (reglas, límites y rifas en venta), `POST /rifador/videos/revision-previa` (chequeos automáticos sin guardar), `POST /rifador/videos` → 201, nace «en revisión». El archivo se sube antes con `POST /archivos` y uno de los **propósitos nuevos** `video_contenido` (MP4 o MOV, hasta 200 MB) o `portada_video` (JPG, PNG o WEBP, hasta 10 MB). Solo para rifas en venta y con número de autorización. Duración 15–60 s (parámetros). | RW, RM | Conectar R20. |
| **R21 mis videos:** `GET /rifador/videos` (por cursor, con motivo de rechazo y cifras: vistas, guardados, compartidos y boletos atribuidos, que es una estimación), `GET /rifador/videos/{codigo}`, `POST /rifador/videos/{codigo}/retiro` (en revisión = «Cancelaste el envío»). Al cerrar ventas, los videos de la rifa se retiran solos. | RW, RM | Conectar R21. |
| **R26 preguntas:** `GET /rifador/preguntas?estado=pendientes\|respondidas`, `PUT /rifador/preguntas/{codigo}/respuesta` (responder o editar), `POST /rifador/preguntas/{codigo}/ocultamiento` (lista `ocultar_pregunta`). | RW, RM | Conectar R26. |
| ⚠ **R6/R22 inicio:** `GET /rifador/inicio` → `preguntas_sin_responder` ahora es un número (antes siempre `null`). `mensajes_sin_leer` sigue en `null` hasta integrar social_mensajes. | RW, RM | Mostrar el contador; `null` sigue significando «la capa aún no existe». |

### Panel (A13 y moderación de preguntas)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **A13 moderación de videos:** `GET /admin/videos` (cola por cursor: riesgo alto primero, luego vencimiento a 24 h; la autoridad lee con `videos.ver`), `GET /admin/videos/{codigo}`, `POST\|DELETE /admin/videos/{codigo}/toma`, `POST …/aprobacion` (si un chequeo no cumple, motivo de `aprobar_con_falla`), `POST …/aprobacion/deshacer` (10 s; `DESHACER_VENCIDO`), `POST …/rechazo` (motivos de `rechazo_video` y nota para el rifador de 20 caracteres o más), `POST …/retiro` (lista nueva `retiro_video`). Decidir exige `videos.decidir`. Transcripción y texto en pantalla llegan en `null` (revisión previa simulada). | P | Conectar A13. |
| **Territorio de la rifa:** `GET\|PUT /admin/rifas/{codigo}/territorio` (`nacional` o `departamental` con códigos DANE; permiso `autorizaciones.tramitar`). Sin registro, la rifa es nacional (supuesto). | P | Registrarlo en A5 cuando la autorización sea local. |
| **Preguntas por moderación:** `POST\|DELETE /admin/preguntas/{codigo}/ocultamiento` (permiso `reportes.sancionar`, lista `ocultar_pregunta`). | P | Conectar en A14. |
| **Motivos nuevos** (`GET /admin/motivos`): `retiro_video` (4, detalle de 20) y `ocultar_pregunta` (5, detalle de 10). | P | Leerlas de aquí. |
| **Parámetros nuevos** (`GET /parametros`, todos «supuesto»): pesos del feed `soc_feed_peso_intereses` (40), `_seguido` (30), `_sorteo` (20), `_novedad` (10); plazos `soc_feed_sorteo_dias_pleno` (7), `soc_feed_sorteo_dias_cero` (60), `soc_feed_novedad_horas_pleno` (24), `soc_feed_novedad_dias_cero` (14); `soc_video_duracion_minima` (15), `soc_video_duracion_maxima` (60), `soc_video_revision_horas` (24), `soc_video_deshacer_segundos` (10), `soc_video_toma_minutos` (30), `soc_atribucion_horas` (24), `soc_preguntas_por_hora` (10), `soc_escasez_umbral_pb` (1000). | P | Se cambian desde A11 con doble aprobación. |

## 01/12/2026 · Módulo «soporte_control» integrado (C16, R18, A9, A11, A12)

Todo es **aditivo en la forma**: 37 rutas nuevas, ninguna existente cambia de forma. **Dos cambios de comportamiento**
(marcados ⚠): el bloqueo de cuenta de A9 ahora tiene efecto en todo Clover y la bitácora ya se exporta en PDF. Las
respuestas de las rutas nuevas no tienen `response_model` (el OpenAPI documenta entradas y errores); la forma está en
`backend/app/modulos/soporte_control/ENTREGA.md` e `INTEGRAR.md`.

### Compradores y rifadores (C16, R18)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **C16 reclamos:** `GET /cuenta/reclamos/tipos` (6 tipos, plazo en días hábiles y límites), `POST /cuenta/reclamos` (tipo, qué pasó de 20 a 1.000 caracteres, rifa, referencia, hasta 3 adjuntos `ARC-…` con el propósito nuevo `adjunto_reclamo`: PDF, JPG o PNG hasta 10 MB) → número «REC-2026-0047» y «respuesta antes del»; `GET /cuenta/reclamos` (paginado), `GET /cuenta/reclamos/{numero}` (hilo sin notas internas), `POST …/{numero}/mensajes`, `POST …/{numero}/cierre`. Plazo: 15 días hábiles sin festivos (parámetro `sop_plazo_respuesta_reclamo_dias_habiles`). | CW, CM | Conectar C16 a estas rutas. Subir adjuntos antes con `POST /archivos` (`proposito=adjunto_reclamo`). |
| **R18 soporte:** las mismas rutas bajo `/rifador/soporte` (tipos propios; «Liquidación o desembolso» va a Finanzas; casos «SP-0003»). Exige el rol rifador. | RW, RM | Conectar R18. |
| ⚠ **Cuenta bloqueada en A9:** una cuenta con bloqueo vigente recibe `403 CUENTA_BLOQUEADA_POR_REVISION` («Tu cuenta está bloqueada mientras revisamos un caso…», `detalles.motivo = "cuenta_bloqueada"`) al pedir código (`POST /acceso/codigos`), al ingresar (`POST /acceso/sesiones`), en **cualquier ruta con sesión** (la sesión abierta deja de servir mientras dure el bloqueo) y al pagar una reserva. En rutas con sesión opcional (ver números, reservar sin cuenta) cuenta como visitante. Al levantarse el bloqueo, la misma sesión vuelve a servir. Es distinto de `423 CUENTA_BLOQUEADA` (bloqueo temporal del panel por contraseñas fallidas). **Hoy una cuenta bloqueada tampoco puede abrir un reclamo desde la app** (no entra). | CW, CM, RW, RM | Ante ese 403, mostrar el mensaje y no reintentar; no borrar la sesión a ciegas (puede volver a servir). |

### Panel (A9, A10, A11, A12)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **A9 casos:** `GET /admin/casos/resumen`, `GET /admin/casos?pestana=soporte\|alertas\|chats&segmento=&mios=&rifa=&responsable=&q=`, `GET /admin/casos/{codigo}` (caso: «lo que encontramos», hilo, historial; alerta: explicación, evidencia, cuentas), `POST /admin/casos` (lista `abrir_caso`), `POST …/{codigo}/asignacion`, `…/mensajes` (respuesta o nota interna), `…/escalamiento` (lista nueva `sop_escalar_caso`), `…/resolucion` (con acción o sin acción, lista `cerrar_sin_accion`). Permisos `reclamos.ver` / `reclamos.resolver`; la autoridad no ve A9 (`403 SIN_PERMISO`). | P | Conectar A9 en lugar de los datos de ejemplo. |
| **A9 fraude y bloqueos:** `POST /admin/fraude/evaluaciones` (seis reglas que **solo abren alertas**), `POST /admin/casos/{codigo}/decision` (alerta: descartar, bloquear cuentas o escalar; chat: mantener o levantar), `GET /admin/bloqueos`, `POST /admin/usuarios/{codigo}/bloqueo` (lista `bloquear_cuenta`, permiso `reclamos.bloquear`; cuentas del equipo → `409 CUENTA_DEL_EQUIPO`) y `POST /admin/usuarios/{codigo}/bloqueo/levantamiento` (lista `levantar_bloqueo_cuenta`; es el «Deshacer»). ⚠ Desde hoy el bloqueo sí impide entrar y comprar (ver arriba). | P | Conectar. El texto «nada se bloquea sin decisión humana» sigue siendo cierto: solo una persona bloquea. |
| ⚠ **A10 bitácora en PDF:** `POST /admin/bitacora/exportaciones` con `formato: "pdf"` → `application/pdf` con marca de agua y huella (antes `422 FORMATO_NO_DISPONIBLE`); deja «bitacora.exportada» y la exportación `EX-…`. Otro formato sigue en 422. | P | Habilitar el botón PDF de A10. |
| **A11 escritura:** `GET /admin/configuracion` (loterías y tamaños con rifas abiertas, parámetros, categorías, matriz, equipo, pendientes y programados), `POST /admin/configuracion/cambios` (sección `parametro`, `loteria`, `tamano`, `categoria`, `permiso` o `rol_persona`; `vigente_desde`; motivo) → aprobación `DA-…` pendiente con acciones nuevas `configuracion.parametro`, `.loteria`, `.tamano`, `.categoria`, `.permiso`, `.rol_persona`; `GET /admin/configuracion/historial`. Nada rige hasta que **otra** persona con `configuracion.aprobar` aprueba por `/admin/aprobaciones/{id}/aprobacion` (`409 MISMA_PERSONA`, `CAMBIO_ENTRE_TANTO`). La acción vieja `configuracion.cambiar_parametro` sigue igual. Lista nueva `sop_rechazo_configuracion`. | P | Conectar A11. |
| **A12 fiscalización:** `GET /fiscalizacion/resumen`, `/fiscalizacion/rifas`, `/ventas`, `/resultados`, `/derechos` (filtros `desde, hasta, loteria, estado, rifador, q` y `totales_pagina`), `GET /fiscalizacion/rifas/{codigo}` (ficha), `GET …/{codigo}/acta.pdf`, `POST /fiscalizacion/exportaciones` (PDF o CSV con marca de agua y huella; también la bitácora en PDF), `GET /fiscalizacion/exportaciones`. Solo rifas radicadas y datos mínimos (ningún dato de compradores). Toda escritura del fiscalizador → `403 SOLO_LECTURA`. | P | Quitar los datos de ejemplo de las pestañas de A12. |
| **Motivos:** «Otro motivo» (`otro`, detalle obligatorio de 10) en `bloquear_cuenta`, `cerrar_sin_accion`, `configuracion`, `descartar_alerta`, `levantar_bloqueo_chat` y `levantar_bloqueo_cuenta` (BRECHAS del panel §0.3; antes `MOTIVO_DESCONOCIDO`). `configuracion` pasa de 6 a 7 opciones. | P | Leer las listas de `GET /admin/motivos`. |
| Parámetros nuevos (`GET /parametros`, todos «supuesto»): `sop_plazo_respuesta_reclamo_dias_habiles` (15), `sop_plazo_interno_caso_dias_habiles` (2), `sop_plazo_alerta_dias_habiles` (2), `sop_regla_reservas_vencidas`, `sop_regla_pagos_rechazados`, `sop_regla_compra_masiva`, `sop_exportacion_meses_maximo` (12). | P | Leerlos de aquí; se cambian desde A11 con doble aprobación. |

## 01/12/2026 · Registro del jugador (Coljuegos 2025 §3.3.2.1), ubicación de la compra y sesión única

Base legal: Coljuegos, *Requerimientos técnicos* de rifas, abril de 2025, §3.3.2.1 (pp. 30–34). Todo es aditivo en la
forma; **dos reglas nuevas cambian el comportamiento** (marcadas ⚠).

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Municipios DIVIPOLA del DANE** (1.122, fuente oficial datos.gov.co, actualizada el 24/01/2025): `GET /municipios?q=&departamento=` (paginado, busca sin tildes), `GET /municipios/departamentos`, `GET /municipios/{codigo}`. | CW, CM | Selectores de municipio y departamento con estos datos. |
| `GET /municipios/ubicacion?latitud=&longitud=` → `{municipio, metodo, en_colombia, distancia_km, aproximado}`, resuelto dentro del backend. Hoy `metodo = "cabecera_mas_cercana"` (aproximado: cerca de un límite puede dar el vecino y `en_colombia` sale `null`); cuando se carguen los límites del MGN del DANE, `limite_oficial`. | CW, CM | Proponer el municipio desde la ubicación y que la persona lo confirme (mandarlo en `confirmados`). |
| **Registro del jugador:** `GET /cuenta/jugador` → `{registrado, datos, origenes, faltan, confirmado_en, vence_actualizacion, requiere_actualizacion, dias_para_actualizar, correo_cuenta, puede_comprar}`. Campos: tipo y número de documento, primer y segundo nombre, primer y segundo apellido, género (`femenino`, `masculino`, `otro`), fecha y lugar de nacimiento (municipio DANE o país), fecha y lugar de expedición, vencimiento (CE y PPT), correo (el de la cuenta por omisión), celular y municipio de ubicación (DANE). `origenes[campo].origen`: `documento` (leído y confirmado), `confirmado` (propuesto por Clover y aceptado) o `manual`. El número de documento solo sale con los últimos 4 dígitos. | CW, CM | Pantalla de registro antes de la primera compra (C5). |
| **Escanear el documento:** subir una o dos fotos con `POST /archivos` (`proposito=documento_registro`), luego `POST /cuenta/jugador/lecturas {archivos: [ARC-…]}` → `{id, campos: [{campo, valor, confianza 0–100, fuente: codigo_barras · zona_lectura_mecanica · texto_impreso · no_leido}], se_borra_en}`. **No guarda nada como dato**: la persona revisa y confirma con `PUT /cuenta/jugador` (con `lectura_id`). Menor de 18 años → `422 MENOR_DE_EDAD` y no se guarda nada. Las fotos y lo leído se borran al confirmar o a los `documento_imagen_retencion_minutos` (30). En ensayo el lector es simulado (datos ficticios); el real está declarado y responde `503 LECTOR_NO_CONFIGURADO` («escribe tus datos a mano»). | CW, CM | Flujo: foto → campos prellenados con su confianza → confirmar. Mostrar `fuente` si ayuda («leído del código de barras»). |
| `PUT /cuenta/jugador` guarda y confirma (lo que no venga se conserva); `POST /cuenta/jugador/confirmacion` = «mis datos siguen iguales» (renueva los 12 meses). Errores: `MENOR_DE_EDAD`, `DATO_INVALIDO` (`detalles.campo`), `DATO_REQUERIDO`, `DOCUMENTO_VENCIDO`, `DOCUMENTO_EN_USO`, `DOCUMENTO_DISTINTO`. Al guardar, nombres y documento de la cuenta quedan iguales a los del registro. | CW, CM | — |
| ⚠ **Antes de la primera compra:** `POST /reservas/{id}/pagos` responde `422 DATOS_JUGADOR_INCOMPLETOS` (`detalles.faltan`, `pantalla: "registro_jugador"`) sin registro, y `409 DATOS_JUGADOR_POR_ACTUALIZAR` si pasaron `jugador_actualizacion_meses` (12) desde la última confirmación. Reservar sí se puede. **En la API del 8000 de ensayo (iPhone del usuario) esta regla está apagada por ahora** (`CLOVER_REGISTRO_JUGADOR_EXIGIDO=false`: la compra sigue y el pago queda marcado `sin_registro_jugador`) hasta que las apps de compradores tengan la pantalla; en producción no se puede apagar. | CW, CM | Llevar a la pantalla de registro con esos errores. Avisar a la integradora cuando esté, para encender la regla en el 8000. |
| **Ubicación de la compra:** `POST /rifas/{codigo}/reservas` y `POST /reservas/{id}/pagos` aceptan `ubicacion: {latitud, longitud, precision_m?, capturada_en?}`. Se guarda con la hora del servidor y el municipio DANE. **Obligatoria en producción** (`422 UBICACION_REQUERIDA`); en ensayo, sin ella la compra sigue con la marca «sin ubicación». Hoy no se bloquea por territorio (D-13 en `docs/coljuegos/DUDAS.md`). | CW, CM | Pedir el permiso de ubicación al comprar y mandarla en los dos pasos. |
| ⚠ **Sesión única:** un ingreso nuevo de las apps cierra las demás sesiones de app de esa persona (web y móvil, compradores y rifadores; el panel no). La sesión cerrada responde `401 SESION_REEMPLAZADA` «Abriste Clover en otro dispositivo…». Parámetro `sesion_unica` (ley). | Todas menos P | Ante ese 401, mostrar el mensaje y volver a ingresar. |
| Parámetros nuevos (`GET /parametros`), fuente «ley» con referencia a §3.3.2.1: `registro_jugador_antes_de_comprar`, `jugador_actualizacion_meses` (12), `sesion_unica`, `ubicacion_compra_requerida`; `edad_minima` pasa de «supuesto» a «ley» (p. 33). Supuestos: `documento_imagen_retencion_minutos` (30), `ubicacion_distancia_maxima_km` (120). | Todas | Leerlos de aquí. |

## 01/12/2026 · Piloto cerrado: API en internet (infra/PEDIDOS.md §A) y módulo `piloto` integrado

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **API en internet** = correo real, almacén S3 o `CLOVER_EN_INTERNET=true`. Ahí: `/ensayo/buzon` → 404; el resto de `/ensayo/*` pide sesión con el permiso nuevo `ensayo.herramientas` (401/403); `/docs` y `/openapi.json` apagados; al panel solo con contraseña y código (`POST /acceso/sesiones` con `app: "panel"` → `403 INGRESO_CON_CONTRASENA`). En este equipo nada de eso cambia. | Todas | En el piloto, leer el código del correo real, no del buzón. |
| **Pasarela simulada en el piloto (D1-a):** aprueba sola cada pago a los `pasarela_simulada_aprobacion_segundos` (5); `GET /pagos/{referencia}` ya lo devuelve aprobado; el comprador no puede decidir el resultado (`403`). En local y en el 8000 de ensayo, la pasarela manual sigue igual (los tres finales). | CW, CM, RW, RM | En el piloto, mostrar «Pago de ensayo aprobado automáticamente» y consultar el estado (pedidos W1, M1). |
| `GET /entorno` trae `ingreso_celular` (false con correo real: no hay SMS). Pedir código por celular en ese caso → `422 INGRESO_SOLO_CORREO` sin crear código. | CW, CM, RW, RM | Esconder la opción de celular si es `false`. |
| Cabeceras de seguridad en toda respuesta (nosniff, sin marcos, sin referer, CSP, HSTS fuera de local) y `Cache-Control: no-store` en `/acceso`, `/cuenta`, `/usuarios`, `/admin`. Cuerpos de más de 1 MB → `413 CUERPO_DEMASIADO_GRANDE` (salvo `POST /archivos`). | Todas | Nada. |
| Rutas del módulo `piloto`: `GET /piloto/consentimiento`, `POST /piloto/consentimientos`, `GET /cuenta/consentimientos`, `POST /cuenta/consentimientos/retiro`; panel `GET/POST /admin/piloto/invitados`, `POST /admin/piloto/invitados/retiro`, `GET /admin/piloto/envios`, `POST /admin/piloto/consentimientos/consulta`. Detalle en `infra/ENTREGA.md`. | CW, CM, RW, RM, P | Autorización de datos antes del código (W1-b, W2-b, M1, M2). |

## 01/12/2026 · Módulo «dinero y entrega» integrado (C12–C14, R16, R17, A7, A8)

Todo es **aditivo**: 51 rutas nuevas (54 operaciones). Las salidas todavía no tienen `response_model`: el OpenAPI
documenta entradas y errores, no la forma de la respuesta; la forma está abajo y en
`backend/app/modulos/dinero_entrega/ENTREGA.md`. Errores nuevos en `ERRORES.md`.

### Compradores · ganador (C12, C13, C14)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `GET /premios` (mis premios por reclamar o entregados) y `GET /premios/{boleto_id}`: premio con `pasos` (identidad, entrega, declaración: `pendiente`, `en_revision`, `hecho`, `rechazado`), `plazo`, `fechas`, `entrega`, `declaracion`, motivo del rechazo y `variante` (`inicial`, `revision`, `rechazado`, `propuesta`, `coordinar`, `declaracion`, `completo`, `vencido`). Sigue el tipo `Reclamo` de `packages/datos-compradores`. | CW, CM | Conectar C12–C14 a estas rutas en lugar de los datos de ejemplo. |
| `POST /premios/{boleto_id}/verificacion` (C13): fotos de identidad subidas antes con `POST /archivos` (`proposito=identidad`) y enviadas como referencias `ARC-…`; o «en persona» sin biometría. | CW, CM | Subir primero, mandar referencias. |
| `POST /premios/{boleto_id}/entrega/aceptacion` (con dirección opcional), `/entrega/contrapropuesta` (fecha, franja, comentario ≤ 200), `PUT /premios/{boleto_id}/declaracion` (`ARC-…`, propósito `declaracion_jurada`), `POST /premios/{boleto_id}/recibido` («Lo recibí», irreversible). | CW, CM | Las franjas válidas vienen del parámetro `entrega_franjas`. |

### Rifador (R16, R17)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `GET /rifador/rifas/{codigo}/entrega` y `POST …/entrega/propuesta`, `…/entrega/aceptacion`, `…/entrega/acta`, `PUT …/entrega/declaracion-ganador`. Estados visibles «Por coordinar», «Pendiente de validación», «Validada», con `paso` y `subestado` (`pendiente`, `propuesta_enviada`, `contrapropuesta`, `confirmada`, `con_observaciones`, `esperando_validacion`, `validada`). Si al acta le falta algo, el error lista cada dato. | RW, RM | Conectar R16. Las fotos del acta usan los propósitos nuevos `acta_entrega` y `foto_entrega`. |
| `GET /rifador/rifas/{codigo}/desembolso` (R17): línea Entrega registrada → En revisión → Aprobado → Transferido, descuentos (contracargos), «Pago devuelto» y comprobante `LQ-…`. | RW, RM | Usar esta ruta para el estado del desembolso. **Ojo:** `GET /rifador/rifas/{codigo}/liquidacion` sigue diciendo `estado_desembolso = espera_entrega` aunque ya se haya transferido, y R15 sigue mostrando la verificación del ganador como «pendiente»: la verdad está en `/desembolso` y `/entrega`. |

### Panel (A6, A7, A8)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **A8:** `GET /admin/entregas` (pestañas, vencidas primero, filtros) y `GET /admin/entregas/{codigo}`; `POST …/cierre`, `…/correccion`, `…/incumplimiento`, `…/pausa`, `…/reanudacion`, `…/verificacion/decision` (revisión manual del ganador, permiso `perfiles.decidir`). Cerrar pasa la rifa a «Premio entregado» y libera el desembolso. | P | Conectar A8. |
| **A7:** `GET /admin/finanzas/resumen`; desembolsos (`/admin/finanzas/desembolsos…`: detalle, solicitud, aprobación, retención); conciliación (`/admin/finanzas/cortes`, `/admin/finanzas/conciliacion…`, partidas y cierre); devoluciones (`/admin/finanzas/devoluciones…`: aprobación, retención, reintento); contracargos (`/admin/finanzas/contracargos…`: respuesta, aceptación); `GET /admin/finanzas/libro?rifa=` (saldos y si cuadra). Forma de `apps/panel/src/datos/tipos/dinero.ts` en `snake_case`. Estados extra: desembolso `en_transferencia` y `devuelto_banco`; devolución `en_pago`, `fallida`, `anulada`; contracargo `ganado` y `perdido`. Las acciones traen `true` o `{razon, …}`. | P | Conectar A7. Desembolsos sobre el umbral piden la segunda aprobación en `/admin/aprobaciones` (acción `desembolso.aprobar_mayor`); las devoluciones siempre (acción de devolución). |
| **A6 · ganador no vendido:** `GET /admin/rifas/{codigo}/ganador-no-vendido` y `POST …/resolucion`. Con la regla «devolver a los compradores», la rifa pasa a **«Cancelada»** y se abre la devolución. «Sortear de nuevo» decidido desde el panel responde `503 MODULO_NO_DISPONIBLE` por ahora (con la regla automática vigente sí funciona). | P | Mostrar la decisión; tratar el 503 como «todavía no disponible». |
| **Motivos:** las listas de dinero traen **«Otro motivo»** (`otro`, detalle obligatorio) y en `aprobar_desembolso` el motivo «Entrega cerrada y conciliación sin diferencias» ya no exige detalle (BRECHAS del panel §44). | P | Leer las listas de `GET /admin/motivos`. |
| **Avisos externos:** `POST /dinero/avisos/banco` y `/dinero/avisos/pasarela`, firmados (cabecera `X-Firma`) e idempotentes. Simuladores de ensayo: `/ensayo/banco/…`, `/ensayo/pasarela/devoluciones/…`, `/ensayo/pasarela/contracargos…`, `/ensayo/pasarela/corte` (no existen en producción). | — | Solo para pruebas. |

### Núcleo (para todas)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| Una rifa **en venta, con ventas cerradas o con ganador no vendido** ahora puede quedar **«Cancelada»** (devolución a compradores). | Todas | Mostrar «Cancelada» también en esos casos (antes solo salía desde borrador). |
| Un boleto puede quedar **«anulado»** por contracargo aceptado, devolución pagada o boleto sin pago; un pago puede quedar **«devuelto»**. Un boleto anulado no participa ni gana. | CW, CM, P | Mostrar esos estados si aparecen. |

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
