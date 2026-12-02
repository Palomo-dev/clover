# social_mensajes · plan del módulo

Módulo de extensión de la prioridad 3 (M8 Mensajería + M9 Moderación de reportes y sanciones, sin videos).
Pantallas: **C24–C29** (compradores), **R22–R25** (rifadores), **A14–A15** (panel).
Código solo en `backend/app/modulos/social_mensajes/` y `backend/tests/social_mensajes/`.

Fuentes leídas: `docs/arquitectura.md`, `docs/ENTREGA-backend.md` §11–§12, `docs/api/`, `diseno/encargo/*`,
`diseno/comp/f3.md` (C23–C29), `diseno/rifa/f7.md` (R22–R25 y convenciones del flujo 7), `diseno/panel/g3.md`
(A14–A15), `apps/*/BRECHAS-api.md`, `packages/datos-compradores/src/tipos.ts` (tipos `Conversacion`, `Mensaje`,
`Grupo`, `Reporte` que ya usan las apps), documento base §3.5 (capa social) y el núcleo
(`app/core/modulos.py`, `eventos.py`, `proveedores.py`, aprobaciones, archivos, motivos, permisos, bitácora).
Este plan se ajusta a `docs/backend-modulos.md` cuando exista (tablas, prefijos, migraciones, puertos).

### Ajustes al construir (tras `docs/backend-modulos.md`)

- Prefijo `msj_`, rama de migraciones propia (`social_mensajes_0001`), puerto 8014 y bases propias: como lo pide la guía.
- Adjuntos con propósitos propios registrados por `archivos.tipos.registrar_proposito` (`adjunto_mensaje`,
  `foto_grupo`, `evidencia_reporte`).
- Las sanciones del usuario van en `/cuenta/sanciones` (no `/sanciones/mias`).
- El canal escucha los eventos del núcleo `rifa.estado_cambiado` y `sorteo.confirmado`.
- Las listas de motivos de A14 y A15 ya existían en el núcleo (`sancion`, `descarte`, `confirmar_sancion`,
  `levantar_sancion`, `rechazar_expulsion`). Se reutilizan y solo se agrega `reporte_usuario` (C29).
- `social_contenido` bloquea por `PUT /bloqueos/{codigo}` y su proveedor no tiene `bloquear`. La casilla de C29
  devuelve la ruta que debe llamar la app (pedido en `INTEGRAR.md`).
- Lo construido y lo que faltó está en `ENTREGA.md`.

---

## 1. Decisiones de fondo

1. **Todo el texto pasa por el filtro en el servidor**, en todas las conversaciones (uno a uno con rifador,
   entre compradores y grupos), porque el diseño lo pinta en las tres (C25 variante comprador, C26, A14 y A15 con
   ejemplos entre compradores). La regla decidida («en el chat con rifadores») queda cubierta y ampliada. Nada
   del original llega a ningún usuario, ni a quien lo escribió después de enviar.
2. **Canal y nombres de grupo no se publican con fragmentos ocultos:** se rechazan (422) para que se corrijan
   (R24 variante 5, C27 «Nombre con teléfono o enlace»), porque llegan a muchas personas.
3. **El panel nunca ve el original en claro:** el original se guarda para moderación y sale **enmascarado**
   (`3•• ••• ••12`, `nequi.me/••••••`, `la•••@•••.com`, regla de g3 §0). Solo se ve dentro de un reporte o una
   sanción, y cada consulta deja evento en la bitácora.
4. **El tiempo real es solo de bajada.** Enviar, leer y moderar van por HTTP (idempotente con `id_cliente`). El
   WebSocket y el SSE solo entregan eventos al usuario autenticado, calculando en la base, en cada entrega, a
   qué conversaciones pertenece en ese momento: nadie puede «suscribirse» a una conversación ajena.
5. **Los permisos y efectos de sanción se deciden en el servidor** en cada operación que escribe.
6. **Bloqueos y privacidad son de `social_contenido`:** se consultan por `proveedores.obtener("relaciones")`
   (con su sustituto mientras no esté). Yo poseo las **sanciones** y la **mensajería** (interfaces
   `sanciones` y `mensajeria`), y los objetivos de reporte `mensaje`, `conversacion`, `grupo` y `canal`.
7. **Límites por usuario contados en la base** (no en memoria): exactos con varias réplicas y comprobables en
   las pruebas. Los valores son parámetros con fuente «supuesto».

---

## 2. Modelo de datos

Prefijo de tablas `msj_` (o el que fije `docs/backend-modulos.md`). UUID como llave, códigos legibles con
secuencia propia. Fechas con zona. Estados con `check_enum`.

### 2.1 Conversaciones y mensajes

**`msj_conversaciones`**
| Columna | Tipo | Nota |
| --- | --- | --- |
| id | uuid | |
| codigo | `CV-000001` | secuencia propia |
| tipo | `directa` · `rifador` · `grupo` · `canal` | `directa` = entre compradores; `rifador` = comprador ↔ rifador |
| clave_par | texto único parcial | `menor_uuid:mayor_uuid` en `directa` y `rifador`: una sola conversación por par |
| rifa_id | uuid → rifas | `rifador`: la rifa de la que hablan (se actualiza al abrirla desde otra rifa); `canal`: su rifa (única) |
| nombre, descripcion, foto_ref | | solo grupo (3–40 y hasta 200 caracteres, sin contacto ni enlaces) |
| creado_por | uuid → usuarios | |
| entrada | `invitacion` · `seguidores` | grupo: quién puede entrar además de los invitados |
| enlace_codigo, enlace_activo | | grupo: `clover.co/g/7KQ2M` (código de 5 a 8 caracteres) |
| estado | `activa` · `en_revision` · `cerrada` | grupo en revisión: nadie escribe (C26); canal cerrado al liquidar (R24) |
| ultimo_mensaje_en, ultima_secuencia | | para ordenar la bandeja sin N+1 |
| creada_en | | |

**`msj_participantes`** (PK conversacion_id + usuario_id)
| Columna | Nota |
| --- | --- |
| rol | `miembro` · `administrador` · `creador` · `rifador` (canal: quien publica) · `lector` (canal) |
| estado | `activo` · `invitado` · `salio` · `quitado` · `rechazo` |
| invitado_por, unido_en, salio_en | |
| leido_hasta (secuencia) | «Visto», no leídos y «Lo vieron N compradores» |
| silenciada, archivada | por persona |

El canal no guarda una fila por comprador: **quién lo lee se deduce de los boletos** (titular con boleto no
anulado de la rifa) y la fila de participante se crea la primera vez que la persona lo abre o marca leído.
Así un comprador nuevo ya está en el canal sin escribir nada al comprar.

**`msj_mensajes`**
| Columna | Nota |
| --- | --- |
| id uuid, secuencia bigint | `secuencia` global creciente (identidad): cursor de paginación y de reconexión |
| conversacion_id, autor_id (null = Clover/sistema) | índice (conversacion_id, secuencia) |
| tipo | `texto` · `sistema` · `rifa` (rifa compartida) · `automatico` · `novedad` (canal) · `dato_clover` (canal) |
| texto | ya filtrado: lo único que ven los usuarios |
| fragmentos | jsonb `[{tipo, inicio, fin, etiqueta}]` posiciones del marcador en `texto` |
| original | texto original, solo si hubo filtro (dato sensible: sale enmascarado y solo al panel en un reporte) |
| adjuntos | jsonb `[ARC-…]` (fotos) |
| rifa_id | rifa compartida (tipo `rifa`) |
| titulo | novedad del canal |
| etiqueta, en_nombre_de | respuesta automática: «Respuesta automática · Inteligencia artificial» y el rifador |
| estado | `visible` · `oculto` (moderación o expulsión) · `borrado` (por el autor) |
| id_cliente | único por autor: reintentos sin duplicar |
| creado_en | índice (autor_id, creado_en) para límites |

**`msj_intentos`** (señales para fraude y para el «Acumulado» de A14/A15)
usuario_id, conversacion_id, mensaje_id, tipo (`telefono` · `enlace_pago` · `correo` · `dato_pago` ·
`contacto` · `canal_rechazado` · `nombre_rechazado` · `bloqueado_por_sancion` · `bloqueado_por_relacion`),
creado_en. Nunca guarda el texto.

### 2.2 Reportes, casos, sanciones y apelaciones

**`msj_reportes`**: id, codigo `RP-00001`, caso_id, reportante_id, objeto_tipo (`mensaje` · `conversacion` ·
`grupo` · `canal` · `perfil` · `video` · `pregunta`…), objeto_id, motivo_codigo, detalle (≤ 500), evidencias
(jsonb, hasta 3 `ARC-…`), contexto (jsonb: copia congelada al reportar; para un mensaje, ese mensaje y los
10 anteriores con su original, como dice C29), creado_en. Único (reportante, objeto) **abierto**: un segundo
reporte del mismo objeto agrega información al primero («Ya reportado», C29).

**`msj_casos`** (la cola de A14 agrupa por objetivo): id, codigo (el del primer reporte), objeto_tipo,
objeto_id, reportado_id (dueño del objetivo), estado (`por_revisar` · `sancionado` · `descartado`), riesgo
(`alto` · `medio` · `bajo`), vence_en (24/48/72 h por riesgo), responsable_id, tomado_en, resuelto_por,
resuelto_en, decision (jsonb: motivo, detalle, nota interna), sancion_id, reclamo_pasado_en.
Riesgo: alto si el motivo es pago por fuera, estafa, menores, amenazas o suplantación, o si lo reportan 3
personas distintas; medio: engañoso, acoso, sexual o violento; bajo: spam y otro.

**`msj_sanciones`**: id, codigo `SN-00001`, usuario_id, tipo (`advertencia` · `suspension` · `expulsion`),
estado (`vigente` · `por_aprobar` · `levantada` · `rechazada` · `reemplazada`), desde, hasta (suspensión: 7,
30 o 90 días), motivo_codigo, detalle_usuario (lo ve tal cual), nota_interna, decidida_por, caso_id,
aprobacion_id (`DA-…` de la expulsión o de su levantamiento), reemplaza_a, levantada_por/en/motivo,
creada_en. Una advertencia queda «en su historial 180 días».

**`msj_apelaciones`**: id, codigo `AP-00001`, sancion_id (única: **una** apelación por sanción), usuario_id,
texto (20–1.000), estado (`por_resolver` · `confirmada` · `levantada` · `cambiada`), vence_en (72 h),
responsable_id, resuelta_por/en, motivo_codigo, respuesta (la ve el usuario), creada_en. Se puede apelar
hasta 15 días después de la sanción.

---

## 3. Estados

- **Participante:** invitado → (activo | rechazo); activo → (salio | quitado); salio/quitado → invitado.
- **Grupo:** activa ↔ en_revision → cerrada. **Canal:** activa → cerrada (rifa liquidada).
- **Mensaje:** visible → (oculto | borrado); oculto → visible (al levantar una expulsión).
- **Caso:** por_revisar → (sancionado | descartado). Los reportes nuevos sobre un objetivo con caso cerrado
  abren un caso nuevo.
- **Sanción:** advertencia y suspensión nacen `vigente`; expulsión nace `por_aprobar` → (`vigente` |
  `rechazada`); vigente → (levantada | reemplazada). El levantamiento de una expulsión pide doble aprobación.
  Una suspensión vencida sigue `vigente` en la tabla pero **no rige** (`hasta` pasado): el efecto se calcula
  con la hora, sin trabajos en segundo plano.
- **Apelación:** por_resolver → (confirmada | levantada | cambiada).

**Efecto de cada sanción** (servidor; g3 A15 «Qué significa cada sanción»):
| | Escribir, iniciar chats, crear o entrar a grupos, invitar, publicar en el canal | Leer | Reportar y apelar | Mensajes propios |
| --- | --- | --- | --- | --- |
| Advertencia | sí | sí | sí | visibles |
| Suspensión (o expulsión por aprobar = suspensión preventiva) | **no** (403 `CUENTA_SUSPENDIDA`, con fecha de fin) | sí | sí | visibles |
| Expulsión aprobada | **no** (403 `CUENTA_EXPULSADA` en todo el módulo) | no | solo ver su sanción y apelar | **ocultos** para todos; sus grupos pasan a revisión con un caso en A14 |

Comprar, crear rifas y entrar a la app son del núcleo: lo pido en `INTEGRAR.md` (consultar
`proveedores.obtener("sanciones").vigente`).

---

## 4. Endpoints por pantalla

Todas con sesión (`usuario_actual`), errores del formato común y prefijos sugeridos por la integradora. Las
listas de mensajes usan **cursor**; las colas del panel usan la paginación común.

### Comprador y rifador (mismas rutas; el rol decide qué filas y acciones hay)
| Pantalla | Método y ruta | Qué hace |
| --- | --- | --- |
| C24, R22 | `GET /mensajes/bandeja?filtro=todos\|rifadores\|compradores\|grupos\|canales&q=&archivadas=` | Filas: tipo, nombre, verificado, rifa, miembros, vista previa (ya filtrada; «Respuesta automática: …»), hora, no leídos, silenciada, rol en el grupo. Incluye los canales de las rifas donde compró (o que publica). |
| C24, R22, R6 | `GET /mensajes/contador` | No leídos totales (barra de pestañas y `mensajes_sin_leer` de R6). |
| C25, R23, C19, C22, C28 | `POST /conversaciones` `{usuario_id? \| rifador_codigo? \| rifa_codigo?}` | Abre o crea el uno a uno (idempotente); con rifa deja la rifa a la vista. 403 si la privacidad o un bloqueo no lo permiten. |
| C25, C26, C28, R23, R24 | `GET /conversaciones/{id}` | Encabezado, tarjeta de la rifa (precio, boletos, vendidos, sorteo, lotería, «Tu boleto»), `puede_escribir` y `razon` (`bloqueaste` · `no_disponible` · `suspendido` · `grupo_en_revision` · `ya_no_eres_miembro` · `canal_solo_lectura` · `canal_cerrado`), aviso de seguridad. |
| C25, C26, C28, R23, R24 | `GET /conversaciones/{id}/mensajes?antes=&despues=&limite=` | Cursor por `secuencia`: `{items, cursor_antes, cursor_despues, hay_mas}`. Cada mensaje: autor (`yo`/alias/Clover), texto filtrado, `fragmentos`, `avisos`, adjuntos, rifa compartida, etiqueta automática, `visto`. |
| C25, C26, R23 | `POST /conversaciones/{id}/mensajes` `{texto, adjuntos[], rifa_codigo?, id_cliente}` | Envía. Filtro, límites, sanción, bloqueo y membresía en el servidor. Devuelve el mensaje con `aviso_remitente` («No enviamos el teléfono…»). Reintento con el mismo `id_cliente` → el mismo mensaje. |
| C25, R23 | `POST /mensajes/revision` `{texto}` | Qué ocultaría el filtro antes de enviar («Parece un número de teléfono. Lo ocultaremos al enviar.»). No guarda nada. |
| C25, C26, R22 | `POST /conversaciones/{id}/lectura` `{hasta}` | Marca leído hasta una secuencia (alimenta «Visto»/«Leído» y no leídos). |
| C24, R22 | `PATCH /conversaciones/{id}/ajustes` `{silenciada?, archivada?, no_leida?}` | Silenciar, archivar, marcar como no leída. Los canales no se archivan. |
| todas | `GET /mensajes/novedades?despues=<secuencia>` | **Respaldo por consulta** cuando el tiempo real se cae: mensajes nuevos de mis conversaciones y conteos. |
| todas | `WS /mensajes/tiempo-real` · `GET /mensajes/eventos` (SSE) | Ver §5. |
| C25, C26 | `GET /mensajes/adjuntos/{referencia}` | Descarga de una foto de un mensaje para quien pertenece a esa conversación. |

### Grupos (C26, C27, R25)
| Método y ruta | Qué hace |
| --- | --- |
| `GET /grupos` | Mis grupos con rol («Creado por ti», «Administras»), miembros, vista previa, no leídos, y `creados`/`maximo` (R25: 5, supuesto). |
| `POST /grupos` `{nombre, descripcion?, foto_ref?, invitar[], enlace_activo, entrada}` | Crea (C27, R25). Compradores invitan solo compradores; invitar respeta «Quién puede escribirte» y bloqueos (`no_recibe_invitaciones` por persona). Mensaje de sistema «Creaste el grupo…». |
| `GET /grupos/{id}` · `PATCH /grupos/{id}` | Detalle (reglas, enlace si administra) · editar (administradores). |
| `GET /grupos/{id}/miembros?q=` | Pestaña «Miembros». |
| `GET /grupos/{id}/rifas` | Pestaña «Rifas compartidas» con quién la compartió y su avance. |
| `POST /grupos/{id}/invitaciones` `{usuario_ids}` | Invitar desde seguidos; cada uno entra solo si acepta. |
| `GET /grupos/invitaciones` | Mis invitaciones pendientes. |
| `POST /grupos/{id}/union` `{enlace?}` · `POST /grupos/{id}/invitacion/rechazo` | Aceptar invitación, entrar por enlace o como seguidor del rifador · rechazar. |
| `GET /grupos/enlace/{codigo}` | Vista previa del enlace (nombre, miembros) para decidir si entra. |
| `POST /grupos/{id}/enlace` | Generar otro enlace (el anterior deja de servir). |
| `DELETE /grupos/{id}/miembros/{usuario_id}` · `PATCH …/miembros/{usuario_id}` `{rol}` | Quitar (administrador) · nombrar o quitar administrador (creador). |
| `POST /grupos/{id}/salida` | Salir («Puedes volver si alguien te invita»). |

### Canal de la rifa (C28, R24)
| Método y ruta | Qué hace |
| --- | --- |
| `GET /rifas/{codigo}/canal` | Abre el canal (compradores con boleto y el rifador). Devuelve la conversación, la tarjeta, `compradores` y `solo_lectura`. |
| `POST /rifador/rifas/{codigo}/canal/novedades` `{texto, titulo?, foto_ref?}` | Solo el rifador de esa rifa. 422 `NOVEDAD_CON_CONTACTO` / `NOVEDAD_CON_ENLACE` si trae teléfono, correo o enlace de pago; 409 `CANAL_CERRADO` si la rifa se liquidó. |
| `DELETE /rifador/rifas/{codigo}/canal/novedades/{id}` | Borrar una novedad (deja de verse). |
| (eventos del núcleo) | Clover publica «Ventas cerradas» y «Resultado del sorteo» como `dato_clover` si el núcleo emite esos eventos. |
Cada novedad trae `lo_vieron` (compradores con `leido_hasta` ≥ su secuencia) para el rifador.

### Reportar (C29) y sanciones del usuario
| Método y ruta | Qué hace |
| --- | --- |
| `GET /reportes/motivos?tipo=` | Motivos de C29 por tipo (los de mensaje, video y grupo suman los propios). |
| `GET /reportes/estado?objeto_tipo=&objeto_id=` | «Ya reportaste este mensaje el 30/11/2026». |
| `POST /reportes` `{objeto_tipo, objeto_id, motivo_codigo, detalle?, evidencias[], bloquear?, salir_del_grupo?}` | Crea el reporte (y lo agrupa en el caso del objetivo). Copia el contexto. Solo puede reportar lo que puede ver. Devuelve `RP-…`. |
| `GET /sanciones/mias` | Sanción vigente y su efecto, historial, si puede apelar y hasta cuándo. |
| `POST /sanciones/{codigo}/apelacion` `{texto}` | Apelar una vez, dentro de 15 días. |

### Panel A14 · Reportes (`reportes.ver` / `reportes.sancionar`)
| Método y ruta | Qué hace |
| --- | --- |
| `GET /admin/reportes?estado=por_revisar\|sancionado\|descartado\|todos&tipo=&riesgo=&pagina=` | Cola agrupada por objetivo, riesgo alto primero y lo que vence antes. Resumen con conteos por estado, tipo y riesgo. |
| `GET /admin/reportes/{codigo}` | Detalle: reportado (ficha), contexto con el mensaje resaltado (enmascarado), quién reportó, acumulado, historial de sanciones, sugerencia (si el asistente la da), historial. **Deja evento en la bitácora.** |
| `GET /admin/reportes/{codigo}/conversacion?antes=` | «Ver la conversación completa» de ese objetivo, enmascarada. **Bitácora.** |
| `POST /admin/reportes/{codigo}/toma` · `DELETE …/toma` | Tomar o soltar el caso. |
| `POST /admin/reportes/{codigo}/sancion` `{tipo, dias?, motivo_codigo, detalle_usuario, nota_interna?, ocultar_mensajes, avisar_reportantes, cerrar_grupo?}` | Sanciona y cierra el caso (y los reportes agrupados). Expulsión: pide la doble aprobación (`sancion.expulsar`) y deja suspensión preventiva. Cerrar grupo: motivo obligatorio. |
| `POST /admin/reportes/{codigo}/descarte` `{motivo_codigo, motivo_detalle}` | Descarta con motivo. |
| `POST /admin/reportes/{codigo}/reclamo` | «Pasar a Reclamos y fraude»: emite `reporte.pasado_a_reclamos`; el caso sigue en la cola. |

### Panel A15 · Sanciones (`sanciones.ver` / `sanciones.decidir` / `sanciones.expulsar`)
| Método y ruta | Qué hace |
| --- | --- |
| `GET /admin/sanciones?pestana=pendientes\|advertidos\|suspendidos\|expulsados\|levantadas&tipo=&motivo=&q=` | Pendientes = apelaciones por resolver + expulsiones y levantamientos esperando la segunda aprobación. |
| `GET /admin/sanciones/{codigo}` | `SN-…` o `AP-…`: usuario, sanción, lo que se sancionó (enmascarado), apelación, antecedentes, «desde la sanción» (reportes nuevos, intentos bloqueados), bloque de doble aprobación con `puedes_aprobar`. **Bitácora.** |
| `POST /admin/apelaciones/{codigo}/confirmacion` · `/levantamiento` · `/cambio` | Resolver la apelación con motivo y respuesta. Quien puso la sanción no la resuelve (409 `SEPARACION_DE_FUNCIONES`). |
| `POST /admin/sanciones/{codigo}/levantamiento` | Advertencia o suspensión: inmediato. Expulsión: pide doble aprobación (`sancion.levantar_expulsion`). |
| `POST /admin/sanciones/{codigo}/segunda-aprobacion` · `/rechazo` | Usa `aprobaciones.aprobar/rechazar`: «quien pide no aprueba» y quien puso la sanción tampoco. |

---

## 5. Tiempo real

- **WebSocket `/mensajes/tiempo-real`.** El cliente conecta y envía primero `{"tipo":"autenticar","token":"…"}`
  (el token nunca va en la URL, que queda en registros). Sin autenticarse en 10 s, o con token inválido, se
  cierra con código 4401. Usuario expulsado: 4403.
- **SSE `GET /mensajes/eventos`** con `Authorization` (mismo formato que `/numeros/eventos`), para la web.
- **Qué llega:** `mensaje` (el mensaje ya filtrado, igual que en la lista), `lectura` (otra persona leyó hasta
  X), `conversacion` (cambió el estado, los miembros o me quitaron), `oculto` (moderación) y `ping`. Cada
  evento lleva `secuencia`; al reconectar el cliente manda `despues` y recibe lo que faltó.
- **Cómo:** cada conexión revisa la base cada 1 s (y al instante si en este proceso se confirmó un mensaje,
  con un «timbre» en memoria). La consulta toma solo mensajes de conversaciones donde **en ese momento** la
  persona es participante activa o compradora del canal: si la quitan de un grupo, deja de recibir sin
  depender del cliente. Funciona igual con varias réplicas (la base es la fuente). La conexión dura 5 min y el
  cliente reconecta (como el SSE de números).
- **Respaldo:** `GET /mensajes/novedades?despues=` con la misma consulta.

---

## 6. Reglas del filtro (contacto y pago)

Se aplica al enviar, en el servidor, sobre una **sombra normalizada** del texto con mapa de posiciones al
original:
1. Normalizar: NFKC (dígitos de ancho completo, matemáticos y en círculo), quitar selectores de emoji y
   teclas «3️⃣», `O/o` → 0 e `I/l/|` → 1 **solo** dentro de un grupo que ya tiene dígitos (`3OO`), números en
   letras de 0 a 999 («tres uno cinco», «cuarenta y cinco», «trescientos quince»), y palabras separadoras
   («guion», «punto», «espacio», «arroba», «punto com», «(at)», «[.]»).
2. **Zonas protegidas** que cortan cualquier secuencia: fechas (`15/01/2027`, `2027-01-15`), horas (`23:00`),
   precios (`$ 80.000`, `80.000 pesos`, `1,2 millones`, `$ 3.000.000.000`), códigos de Clover (`RF-00142`,
   `CLV-0427-ABCD`, `RP-…`, `Res. 0000 de 2026`), números de boleto (`N.º 0427`, «el 0427»), porcentajes.
3. **Teléfono:** secuencia de dígitos separada solo por espacios y signos (`.`, `-`, `(`, `)`, `/`, `_`,
   `•`, `*`, `|`) o palabras numéricas, con 10 dígitos que empiezan por `3[0-5]` (celular) o `60[1-8]` (fijo),
   con o sin `57`/`+57`/`0057`; 7 dígitos solo si hay una palabra de contacto cerca («llámame», «tel»,
   «whatsapp», «fijo»). Enlaces `wa.me`, `api.whatsapp.com`, `t.me` también cuentan como contacto.
4. **Correo:** `usuario@dominio.tld`, también disfrazado («laura arroba gmail punto com»).
5. **Enlace de pago:** dominios de pago (Nequi, Daviplata, PSE, Mercado Pago, Wompi, PayU, Bold, ePayco,
   PayPal, Bancolombia y botones de pago, Addi, Sistecrédito…), escritos con o sin `https://`, con espacios o
   «punto»; y cualquier enlace cuya ruta diga `pago`, `pay`, `checkout`, `cobro`, `link-de-pago`. Los enlaces
   de Clover no se tocan. Otros enlaces no se ocultan (no son de pago).
6. **Dato de pago:** tarjeta (13–19 dígitos que pasan Luhn), cuenta bancaria (6 o más dígitos junto a
   «cuenta», «ahorros», «corriente», «consígname», «transfiere», nombre de un banco) y llaves Bre-B
   (`@llave` junto a «llave», «bre-b», «transfiya»).
7. **Resultado:** el fragmento se cambia por `[teléfono oculto]`, `[enlace de pago oculto]`, `[correo oculto]` o
   `[dato de pago oculto]`; `fragmentos` dice dónde quedó cada marcador y `avisos` trae una línea por tipo
   (texto fijo de `rifa/COMUN.md`; cada app puede usar el suyo con el `codigo`). Se registra en
   `msj_intentos` y se emite `mensaje.filtrado`.
8. **Falsos positivos que NO se ocultan** (con pruebas): precios, fechas, horas, cantidades, años, números de
   boleto y series, códigos de rifa, boleto, reporte y resolución, porcentajes, listas de números de boleto,
   enlaces de Clover y enlaces que no son de pago.

---

## 7. Permisos y reglas de acceso

- Leer una conversación: participante activo (o comprador con boleto / rifador dueño en el canal). Lo demás:
  **404** (no revela que existe), también por WebSocket, SSE, novedades y adjuntos.
- Escribir: participante activo, conversación `activa`, sin sanción que lo impida, sin bloqueo entre las dos
  personas en el uno a uno (`relaciones.puede_escribir` / `esta_bloqueado`), y en grupo no expulsado. Canal:
  solo el rifador de la rifa (403 `CANAL_SOLO_LECTURA` para los compradores).
- Iniciar un uno a uno: no consigo mismo, no con alguien del panel, solo personas mayores de edad declaradas
  (documento base §3.5), privacidad de quien recibe. Entre compradores y con rifadores; rifador → comprador
  solo si el comprador ya le escribió o compró en sus rifas (no se usa el chat para vender en frío).
- Grupos: compradores invitan solo compradores (C27); el rifador crea grupos de seguidores (R25); máximo 5
  grupos creados por persona y 5.000 miembros (supuestos).
- **Panel:** solo ve mensajes dentro de un reporte o de una sanción (contexto congelado o la conversación del
  objetivo), siempre enmascarados, con evento `moderacion.mensajes_consultados` en la bitácora. Permisos de la
  matriz: `reportes.ver`, `reportes.sancionar`, `sanciones.ver`, `sanciones.decidir`, `sanciones.expulsar`.
  El fiscalizador lee (con `fiscalizacion.ver`) y recibe `SOLO_LECTURA` al decidir.
- **Separación de funciones:** quien puso una sanción no resuelve su apelación ni da la segunda aprobación;
  quien pide la expulsión no la aprueba (`MISMA_PERSONA` del núcleo).
- **Límites (parámetros «supuesto»):** 20 mensajes por minuto y 1.000 por día por persona (429
  `DEMASIADOS_MENSAJES`), mensaje de hasta 2.000 caracteres, novedad de hasta 500, hasta 4 fotos por mensaje
  (JPG, PNG o WEBP de hasta 10 MB, por la subida de archivos que ya existe), 20 reportes por día, 3 evidencias
  por reporte, 100 invitaciones por día.

---

## 8. Eventos que emito (`app.core.eventos.publicar`, en la transacción de quien escribe)

| Evento | Datos | Para quién |
| --- | --- | --- |
| `mensaje.recibido` | `mensaje_id, conversacion_id, tipo_conversacion, autor_id, destinatarios[], rifa_codigo, es_automatico` | asistente (respuestas sugeridas y automáticas), notificaciones |
| `mensaje.filtrado` | `mensaje_id?, conversacion_id, autor_id, tipos[], rifa_codigo, rifador_id?` (sin texto) | fraude (`soporte_control`) |
| `canal.novedad_publicada` | `mensaje_id, rifa_codigo, rifador_id` | notificaciones |
| `reporte.creado` · `reporte.resuelto` | `caso_codigo, objeto_tipo, objeto_id, reportado_id, motivo, decision` | asistente (sugerencia en A14), notificaciones |
| `reporte.pasado_a_reclamos` | `caso_codigo, objeto_tipo, objeto_id, reportado_id, motivo` | reclamos y fraude |
| `sancion.aplicada` · `sancion.levantada` | `codigo, usuario_id, tipo, hasta, motivo` | núcleo (sesiones), contenido (ocultar videos y perfiles), notificaciones |
| `grupo.cerrado` · `grupo.en_revision` | `conversacion_id, motivo` | notificaciones |

Interfaces que **registro** en `al_iniciar`: `sanciones` (vigente) y `mensajeria` (`contexto`,
`enviar_automatico`: entra con `tipo=automatico`, la etiqueta «Respuesta automática · Inteligencia
artificial» y `en_nombre_de`; pasa por el mismo filtro). Objetivos de reporte: `mensaje`, `conversacion`,
`grupo`, `canal`.

## 9. Lo que necesito de otros módulos

| De | Qué | Mientras tanto |
| --- | --- | --- |
| `social_contenido` (relaciones) | `esta_bloqueado`, `puede_escribir`, `sigue_a`; y **`bloquear(de, a)`** (falta en la interfaz) para «Bloquear» desde el chat y la casilla de C29 | sustituto del núcleo (nadie bloqueado); la casilla responde `bloqueo_aplicado: false` |
| `social_contenido` | objetivos de reporte `perfil`, `video`, `pregunta` | describo `perfil` leyendo `usuarios` (solo lectura); `video` y `pregunta` → 422 `TIPO_NO_REPORTABLE` |
| `asistente` | sugerencia para A14/A15 (no hay interfaz) | `sugerencia: null` |
| `soporte_control` | escuchar `reporte.pasado_a_reclamos` y `mensaje.filtrado` | solo el evento |
| núcleo (integradora) | consultar `sanciones.vigente` al comprar, crear rifas e ingresar; un propósito de archivo para fotos de chat y evidencias de reportes; eventos `ventas.cerradas`, `sorteo.confirmado`, `rifa.liquidada` | lo pido en `INTEGRAR.md` |

## 10. Semilla de ensayo

Historia de los datos de ejemplo: Laura (`laura.r`) ↔ Motos del Valle S.A.S. sobre la Moto (RF de 1.000), con un
teléfono y un enlace de pago ocultos; Laura ↔ `andres.m`; grupo «Moteros de Medellín»; canal de la Moto con
novedades; un caso por revisar con tres reportes; una suspensión con apelación y una expulsión esperando la
segunda aprobación. Idempotente y aditiva.

## 11. Pruebas (mínimo)

Filtro (tabla amplia de casos difíciles y de falsos positivos), acceso negado a conversaciones ajenas por HTTP,
SSE, WebSocket, novedades y adjuntos, canal de solo lectura, bloqueos y privacidad con un proveedor falso,
límites (429), idempotencia de `id_cliente`, cursor, leído y no leídos, grupos (invitar, enlace, quitar, salir,
roles, límite), reportes (agrupación, «ya reportado», contexto congelado), panel solo dentro del reporte y con
bitácora, cada sanción con su efecto real, expulsión que no rige sin segunda aprobación (y rechazo que
devuelve la cuenta), separación de funciones, apelación única dentro de plazo, interfaces `mensajeria` y
`sanciones`, y eventos emitidos.
