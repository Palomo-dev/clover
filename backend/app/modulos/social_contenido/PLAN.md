# Módulo `social_contenido` · plan

Fecha: 01/12/2026. Pantallas: C17, C18, C19, C20, C21, C22, C23 (compradores); R19 (extensión), R20, R21, R26
(rifadores); A13 (panel). Código en `backend/app/modulos/social_contenido/`, pruebas en `backend/tests/social_contenido/`.

Este plan se escribió leyendo `docs/arquitectura.md`, `docs/ENTREGA-backend.md` (§11 y §12.7), `docs/api/`, el
encargo de diseño, `diseno/comp/f1.md` (C17, C18), `diseno/comp/f3.md` (C19–C23), `diseno/rifa/f7.md` (R19–R21,
R26), `diseno/panel/g3.md` (A13), los `apps/*/BRECHAS-api.md` y el marco que ya dejó la integradora en
`app/core/modulos.py`, `app/core/eventos.py` y `app/core/proveedores.py`. Se ajustó a `docs/backend-modulos.md` cuando salió (ver
«Ajustes tras la guía» al final).

## 0. Reglas de la capa social y dónde se cumplen (en el servidor)

| Regla | Cómo se cumple |
| --- | --- |
| Cada video está ligado a una rifa **autorizada y en venta**, con su número de autorización visible | Al subir: la rifa debe ser del rifador, estar `en_venta` y tener `numero_autorizacion`. Toda salida de un video lleva `autorizacion` (el número de la rifa, nunca uno escrito por el rifador). |
| Se revisa **antes** de publicarse | Un video nace `en_revision`. Solo el panel (`videos.decidir`) lo pasa a `publicado`. El feed, el perfil y el detalle público solo leen `publicado`. |
| Se retira **solo** cuando cierran las ventas | Tres capas: (1) suscripción al evento de cierre de ventas; (2) trabajo periódico `retirar_videos_sin_venta`; (3) toda lectura pública exige además `rifa.estado = en_venta`. Aunque fallen (1) y (2), un video de una rifa cerrada no se ve. |
| Solo se muestra en el **territorio** autorizado | Tabla propia de territorio por rifa (ver §1.9). Lectura pública filtra por el departamento de quien mira; si la rifa está restringida y no se sabe dónde está quien mira, no se muestra. |
| Perfil del comprador **privado por defecto** | Al crear el perfil social, todos los interruptores de «Qué se ve» quedan apagados (solo el alias) y «Quién puede escribirte» = `seguidos`. |
| Recomendaciones por gusto, sin prometer suerte | La regla del feed (§4) usa intereses, seguidos, cercanía del sorteo y novedad. Ningún texto de salida habla de suerte; los textos de usuarios con «gana seguro», «últimos boletos» y similares se marcan en la revisión previa y suben el riesgo en A13. |
| Bloqueos | Un bloqueo en cualquier dirección: no se ve el perfil (404 «Este perfil ya no está disponible»), no se puede seguir (y se borran los seguimientos en las dos direcciones al bloquear), los videos del otro no salen en el feed, no puede preguntar en sus rifas, y `relaciones.puede_escribir` devuelve False. Quien bloqueó sí ve la cabecera mínima con «Desbloquear». No se le avisa a nadie. |
| Textos de usuarios limpios | Descripción de video, preguntas, respuestas y alias: espacios normalizados, sin caracteres de control, con largo máximo; se rechazan teléfonos, correos y enlaces (misma detección que el perfil público del rifador, en un validador propio del módulo). |

## 1. Modelo de datos (tablas propias, prefijo `soc_`)

Todas con `creado_en` en UTC; el negocio razona en America/Bogota (`reloj.ahora()`).

1. **`soc_perfiles`** — una fila por usuario que usa la capa social (se crea al primer uso).
   `usuario_id` (PK, FK usuarios) · `alias` (3–20, `[a-z0-9._]`, único sin distinguir mayúsculas) ·
   `foto_ref` (archivo `foto_perfil`) · `mostrar_foto`, `mostrar_intereses`, `mostrar_siguiendo`,
   `mostrar_premios` (bool, **false** por defecto) · `quien_escribe` (`todos|seguidos|nadie`; por defecto
   `seguidos` para compradores y `todos` para rifadores, que necesitan recibir preguntas por chat) ·
   `actualizado_en`.
   El alias inicial se deriva de `usuarios.alias` o del nombre («laura.r»), y si está ocupado se agrega un número.
   `usuarios.alias` (de acceso) no se toca: este es el alias de la capa social. Ver INTEGRAR.
2. **`soc_seguimientos`** — `seguidor_id`, `seguido_id` (PK compuesta), `creado_en`. CHECK seguidor ≠ seguido.
   Índice por `seguido_id`.
3. **`soc_bloqueos`** — `bloqueador_id`, `bloqueado_id` (PK compuesta), `creado_en`. CHECK distintos. Índice
   por `bloqueado_id`.
4. **`soc_videos`** — `id`, `codigo` (`VD-00001`, secuencia propia), `rifa_id`, `rifador_id`, `estado`,
   `texto` (≤150), `archivo_ref` (video subido por `POST /archivos`, propósito `video_premio`),
   `portada_ref` (imagen opcional, propósito `foto_premio`) o `portada_segundo`, `duracion_segundos`, `ancho`,
   `alto`, `fuente` (lo que devuelve el adaptador de video), `chequeos` (JSONB: lista de la revisión previa),
   `riesgo` (`alto|medio|bajo`), `recibido_en`, `vence_en` (recibido + 24 h), `responsable_id`, `tomado_en`,
   `decidido_por`, `decidido_en`, `motivos_rechazo` (lista de códigos), `nota_rifador`, `nota_interna`,
   `motivo_aprobacion` (cuando se aprueba con un chequeo que no cumple), `publicado_en`, `retirado_en`,
   `retiro_origen` (`rifador|sistema|moderacion`), `retiro_motivo`. Índices: (`estado`, `publicado_en`),
   (`rifador_id`, `recibido_en`), (`rifa_id`, `estado`).
5. **`soc_vistas`** — `usuario_id`, `video_id` (PK compuesta: idempotente), `vista_en`, `segundos`.
6. **`soc_guardados`** — `usuario_id`, `video_id` (PK), `guardado_en`.
7. **`soc_compartidos`** — `id`, `video_id`, `usuario_id` (nullable), `compartido_en` (cuenta, no idempotente).
8. **`soc_descartes`** — «No me interesa»: `usuario_id`, `video_id` (PK), `creado_en`.
9. **`soc_territorios_rifa`** — `rifa_id` (PK), `alcance` (`nacional|departamental`), `departamentos`
   (códigos DANE de 2 cifras), `fuente`, `actualizado_por`, `actualizado_en`. **Sin fila = nacional** (supuesto:
   las rifas de Clover se autorizan por la capa de operador ante Coljuegos, que da alcance nacional; si una
   autorización es local, el panel o el operador la registran aquí).
10. **`soc_preguntas`** — `id`, `codigo` (`PR-00001`), `rifa_id`, `autor_id`, `texto` (10–280), `creada_en`,
    `respuesta` (≤500), `respondida_por`, `respondida_en`, `respuesta_editada_en`, `respuesta_automatica` (bool),
    `oculta` (bool), `oculta_origen` (`rifador|moderacion`), `oculta_motivo`, `oculta_por`, `oculta_en`.
    Índices: (`rifa_id`, `creada_en`), (`rifa_id`, `respondida_en`).

Máquina de estados del video (código + CHECK):

```
en_revision → publicado | rechazado | retirado      (retirado aquí = el rifador canceló el envío)
publicado   → retirado | en_revision                 (en_revision solo por «Deshacer» del panel en 10 s)
rechazado   → (final; se sube una versión corregida como video nuevo)
retirado    → (final)
```

## 2. Endpoints por pantalla

Paginación por cursor en todo lo que crece: `?cursor=&limite=` (1–50, 20 por defecto) →
`{"items": [...], "siguiente_cursor": "…" | null, "hay_mas": bool}`. El cursor es opaco y firmado (HMAC con
el secreto de la app): no se puede fabricar.

**C17 Descubrir**
- `GET /descubrir?pestana=para_ti|siguiendo&departamento=05&cursor=&limite=` — videos con: código, fuente del
  video y portada, texto, rifa (código, premio, valor, precio, cantidad, % vendido, disponibles, fecha y lotería,
  `autorizacion`, sello de garantías compacto), rifador (código, nombre, insignia, si lo sigo), si lo guardé,
  conteos y `por_que` (la explicación de la regla, §4). Sesión opcional (sin sesión: sin intereses, sin seguidos,
  sin excluir vistos). Vacíos con su texto («Viste todos los videos por ahora», «Aún no sigues a ningún rifador»).
- `GET /videos/{codigo}` — detalle público (mismas reglas de visibilidad).
- `GET /videos/{codigo}/contenido` y `GET /videos/{codigo}/portada` — el archivo, servido por el adaptador.
- `POST /videos/{codigo}/vistas` `{segundos}` — idempotente (una vista por persona y video).
- `PUT /videos/{codigo}/guardado` · `DELETE /videos/{codigo}/guardado` — idempotentes.
- `POST /videos/{codigo}/compartidos` — cuenta y devuelve el texto y el enlace de la ficha para la hoja del sistema.
- `PUT /videos/{codigo}/no-me-interesa` — sale del feed de esa persona.
- `GET /cuenta/guardados?cursor=` — videos guardados (solo los que siguen visibles).

**C18 Intereses** — los intereses ya viven en `usuarios.intereses` (módulo acceso) y se guardan con
`PATCH /usuarios/yo`. No se duplican. Este módulo agrega:
- `GET /descubrir/intereses` — las 10 opciones de la pantalla (grupos de la lista única de categorías, con
  «viajes» solo si está habilitada) y cuáles tiene elegidas la persona. Solo lectura.

**C19 Perfil del rifador** (extiende R19, no lo duplica: la lectura y edición del perfil siguen en rifadores)
- `GET /rifadores/{codigo}/perfil` — cabecera de R19 (`perfil_publico`), insignia puesta por el sistema,
  seguidores reales, si lo sigo, si lo bloqueé, `suspendido` (proveedor de sanciones), texto de la insignia.
- `GET /rifadores/{codigo}/videos?cursor=` — publicados de rifas en venta (visibles para quien mira).
- `GET /rifadores/{codigo}/rifas?tipo=activas|pasadas&cursor=` — activas: en venta; pasadas: sorteadas en
  adelante, con el número ganador (nunca el nombre de quien ganó).
- `GET /rifadores/{codigo}/entregas?cursor=` — premios entregados con evidencia. Mientras `dinero_entrega` no
  exponga sus actas, sale de las rifas `premio_entregado|liquidada` con el número ganador y `acta: null`.

**C20 Preguntas de la rifa**
- `GET /rifas/{codigo}/preguntas?filtro=recientes|respondidas|sin_responder&cursor=` — públicas; las ocultas
  salen como fila «Ocultamos esta pregunta porque incumplía las reglas.» sin texto ni alias; conteos y si
  se puede preguntar (`abiertas`: la rifa está en venta).
- `POST /rifas/{codigo}/preguntas` `{texto}` — sesión; rifa en venta (si no, 409 `PREGUNTAS_CERRADAS`); sin
  contacto (422 `PREGUNTA_CON_CONTACTO`); límite de 10 por hora por persona (429 `DEMASIADAS_PREGUNTAS`).

**C21 Mi perfil**
- `GET /cuenta/perfil-social` — alias, foto, ciudad (solo para mí), intereses, cifras (seguidos y seguidores),
  primeros 4 seguidos, premios ganados (de sus boletos ganadores) con si son visibles, y la privacidad.
- `PATCH /cuenta/perfil-social` `{alias, foto_ref}` — alias 3–20 `[a-z0-9._]`, único (409 `ALIAS_OCUPADO`).
- `GET /cuenta/perfil-social/vista-publica` — «Ver cómo te ven»: lo mismo que vería otro comprador (C22).

**C22 Perfil de otro comprador**
- `GET /compradores/{alias}` — solo lo que esa persona decidió mostrar; `puede_escribirle` y el texto de por
  qué no; `lo_sigo`; `bloqueado_por_mi`. 404 si me bloqueó o no existe (mismo mensaje).

**Seguir (C17, C19, C22)**
- `PUT /seguimientos/{codigo_usuario}` · `DELETE /seguimientos/{codigo_usuario}` — rifadores y compradores;
  idempotentes. 404 si hay bloqueo en cualquier dirección.
- `GET /usuarios/{codigo}/seguidores?cursor=` · `GET /usuarios/{codigo}/seguidos?cursor=` — según privacidad
  (seguidos: dueño, o cualquiera si `mostrar_siguiendo`; seguidores: solo el dueño ve la lista, los demás la cifra).

**C23 Privacidad**
- `GET /cuenta/privacidad` · `PUT /cuenta/privacidad` `{mostrar_foto, mostrar_intereses, mostrar_siguiendo,
  mostrar_premios, quien_escribe}`.
- `GET /cuenta/bloqueos?cursor=` · `PUT /bloqueos/{codigo_usuario}` · `DELETE /bloqueos/{codigo_usuario}` — el
  desbloqueo es inmediato (no espera «Guardar»).

**R20 Subir video**
- `GET /rifador/videos/reglas` — reglas de contenido (textos de la tarjeta y la hoja «Todas las reglas»),
  límites (15–60 s, 9:16, tamaño del archivo) y sus rifas en venta para el selector.
- `POST /rifador/videos/revision-previa` `{rifa_codigo, texto, duracion_segundos, ancho, alto}` — chequeos
  automáticos sin guardar nada (no es la decisión: «la decisión final la toma una persona»).
- `POST /rifador/videos` `{rifa_codigo, archivo_ref, texto, portada_ref | portada_segundo, duracion_segundos,
  ancho, alto}` — valida, pasa por el adaptador de video, calcula chequeos y riesgo y deja `en_revision`.

**R21 Mis videos**
- `GET /rifador/videos?estado=&rifa=&cursor=` — tarjetas con estado, motivo, fechas y métricas (vistas,
  guardados, boletos vendidos atribuidos); conteos por estado y resumen del mes.
- `GET /rifador/videos/{codigo}` — detalle con historial.
- `POST /rifador/videos/{codigo}/retiro` — publicado → retirado («Lo retiraste el …»); en revisión → retirado
  («Cancelaste el envío»).

**R26 Preguntas de sus rifas**
- `GET /rifador/preguntas?estado=pendientes|respondidas&rifa=&cursor=` — con conteos de las dos pestañas.
- `PUT /rifador/preguntas/{codigo}/respuesta` `{texto}` — publica o edita (≤500, sin contacto).
- `POST /rifador/preguntas/{codigo}/ocultamiento` `{motivo}` — queda en la bitácora.

**A13 Moderación de videos** (permisos `videos.ver` para leer, `videos.decidir` para decidir)
- `GET /admin/videos?pestana=por_revisar|aprobados|rechazados|todos&riesgo=&chequeo=&rifador=&q=&cursor=` —
  orden: riesgo alto primero y, dentro de cada riesgo, lo que vence antes. Resumen del encabezado.
- `GET /admin/videos/{codigo}` — detalle: rifa con autorización, rifador con historial de rechazos en 90 días,
  chequeos, responsable e historial.
- `POST /admin/videos/{codigo}/toma` · `DELETE /admin/videos/{codigo}/toma` — responsable («Otra persona lo
  revisa»: 409 si lo tiene otra persona hace menos de 30 min).
- `POST /admin/videos/{codigo}/aprobacion` `{motivo_codigo?, motivo_detalle?}` — exige rifa en venta; con un
  chequeo que no cumple, motivo obligatorio (lista del núcleo `aprobar_con_falla`).
- `POST /admin/videos/{codigo}/aprobacion/deshacer` — dentro de 10 s, por quien aprobó.
- `POST /admin/videos/{codigo}/rechazo` `{motivos: [...], nota_rifador (≥20), nota_interna?}` (lista
  `rechazo_video`, los 10 motivos de A13).
- `POST /admin/videos/{codigo}/retiro` `{motivo_codigo, motivo_detalle}` — retiro por moderación.
- `PUT /admin/rifas/{codigo}/territorio` `{alcance, departamentos}` — `autorizaciones.tramitar`.
- `POST` · `DELETE /admin/preguntas/{codigo}/ocultamiento` — permiso `reportes.sancionar` (ya existe).

## 3. Permisos

- Compradores: sesión (`usuario_actual`). Sin sesión: `GET /descubrir`, `GET /videos/{codigo}`, contenido,
  perfiles de rifador y preguntas públicas.
- Rifadores: rol `rifador` y la rifa o el video deben ser suyos (si no, 404 como si no existiera).
- Panel: `videos.ver` (lectura, incluye fiscalización en solo lectura), `videos.decidir`, `autorizaciones.tramitar`,
  y `reportes.sancionar` para moderar preguntas (sin permisos nuevos; ver «Ajustes tras la guía»).
- Cada decisión del panel y cada cambio de estado deja evento en la bitácora (`auditoria.registrar`).

## 4. La regla del feed («Para ti»), en palabras

Candidatos: videos **publicados**, de rifas **en venta**, autorizados en el departamento de quien mira, cuyo
rifador no tenga bloqueo con quien mira, que esa persona **no haya visto** ni marcado «No me interesa».

Puntaje (0 a 100, se calcula con un instante fijo `t0` guardado en el cursor para que el orden no cambie entre
páginas):

- **Intereses: 40 puntos** si la categoría del premio está en los intereses de la persona (por grupo o categoría).
- **Sigue al rifador: 30 puntos.**
- **Cercanía del sorteo: hasta 20 puntos.** 20 si el sorteo es en 7 días o menos; baja en línea recta hasta 0
  a los 60 días.
- **Novedad: hasta 10 puntos.** 10 si se publicó hace 24 horas o menos; baja en línea recta hasta 0 a los 14 días.

Orden: puntaje de mayor a menor; empate → publicado más reciente; empate → código. Cada video trae `por_que`
con las razones que sumaron («Te interesa Motos», «Sigues a Motos del Valle S.A.S.», «El sorteo es pronto»,
«Es nuevo»). Ningún criterio usa ventas, escasez ni probabilidad de ganar.

«Siguiendo»: los mismos filtros, solo rifadores que sigo, del más reciente al más antiguo.

## 5. Adaptador de video

`ServicioVideo` (protocolo): `preparar(db, rifador_id, archivo_ref, declarado) -> VideoPreparado` (valida el
archivo, devuelve duración, tamaño y la «fuente» servible) y `abrir(fuente) -> flujo`.
- `VideoSimulado` (ensayo): usa la subida que ya existe (`POST /archivos`, propósito `video_premio`), valida la
  referencia con `archivos.validar_referencia` y sirve el mismo archivo. No convierte: confía en la duración y
  las medidas declaradas por la app y las valida (vertical 9:16, 15–60 s).
- `VideoServicioReal` (declarado, sin implementar): falla con 503 `VIDEO_NO_DISPONIBLE` y dice qué falta
  (proveedor de almacenamiento y conversión, credenciales, URL firmadas).
- Se elige por la variable `CLOVER_SOCIAL_VIDEO` (`simulado` por defecto; en producción no puede ser simulado).

## 6. Eventos

Emito (vía `eventos.publicar`, dentro de la transacción): `video.enviado`, `video.publicado`, `video.rechazado`,
`video.retirado`, `pregunta.creada`, `pregunta.respondida`, `pregunta.ocultada`, `seguimiento.creado`,
`usuario.bloqueado`, `usuario.desbloqueado`. Datos: códigos e ids en texto.

Escucho: el cierre de ventas de una rifa (nombre según el catálogo de `docs/backend-modulos.md` §6) → retiro de
sus videos publicados y en revisión con `retiro_origen = sistema`.

## 7. Interfaces que ofrezco

- Proveedor `relaciones` (`app/core/proveedores.py`), registrado en `Modulo.al_iniciar`:
  `esta_bloqueado`, `puede_escribir` (bloqueos + «Quién puede escribirte»), `sigue_a`, `usuario_suspendido`
  (delega en el proveedor `sanciones`). Estable desde la primera versión.
- Objetivos de reporte (`registrar_objetivo_reporte`): `video`, `pregunta` y `perfil` (describir y ocultar),
  para moderación (A14) en `social_mensajes`.
- Funciones de contrato en `servicio_publico.py` (no hacen commit): `contar_preguntas(db, rifa_id)`,
  `preguntas_pendientes(db, rifador_id)`, `responder_automatico(db, pregunta_codigo, texto)` (para el asistente,
  R28: marca «Respuesta automática»), `seguidores(db, usuario_id)`.

## 8. Lo que necesito de otros módulos

- **Integradora:** registrar el módulo, el nombre del evento de cierre de ventas, la ficha C2 con
  `contar_preguntas`, los contadores de R6, y que `archivos` permita videos de 200 MB (R20) o un propósito
  `video_descubrir`. Que `archivos` ofrezca abrir el contenido de un archivo público sin pasar por «solo el
  dueño» (hoy leo `archivos.ruta_interna` en modo lectura para servir el video, ver INTEGRAR).
- **sanciones (social_mensajes):** `vigente(usuario)` para «rifador suspendido» y `usuario_suspendido`.
- **dinero_entrega:** una lectura pública de entregas cerradas por rifador (fecha, ciudad, acta) para la
  pestaña «Entregas» de C19.
- **asistente:** si quiere, mejorar los chequeos de video y escribir respuestas automáticas con mi contrato.
- **operador/rifas:** registrar el territorio cuando la autorización no sea nacional.

## 9. Pruebas (en `tests/social_contenido/`, base propia)

Reglas de la capa social una por una (video sin rifa en venta no se sube ni se ve; sin aprobar no sale; retiro
al cerrar ventas por evento, por trabajo y por lectura; territorio), privacidad por defecto, bloqueos en las dos
direcciones, orden del feed con datos conocidos (puntajes exactos), cursor sin repetir ni saltar, vistas
idempotentes, preguntas (contacto, cierre, ocultas), A13 (orden por riesgo, rechazo con motivo, aprobar con
hallazgo, deshacer, toma), permisos (403/404) y la interfaz `relaciones`.

## Ajustes tras la guía (`docs/backend-modulos.md`, 01/12/2026)

- Prefijo de tablas `soc_` (no `social_`). Rama de migraciones `social_contenido_0001`, colgada de `0007`.
- Rutas del comprador bajo `/cuenta/…` (guardados, perfil social, privacidad, bloqueos) en lugar de `/yo/…`.
- El cierre de ventas llega por el evento del núcleo `rifa.estado_cambiado` (`desde = en_venta`).
- Archivos: propósitos propios `video_contenido` (MP4/MOV hasta 200 MB) y `portada_video` (JPG/PNG/WEBP hasta
  10 MB), registrados con `archivos.tipos.registrar_proposito` en `al_iniciar`. Ya no hace falta pedir que se suba
  el límite de `video_premio`.
- Pesos del feed, plazos y límites como parámetros con fuente «supuesto» (`Modulo.parametros`).
- Sin permisos nuevos (una prueba del núcleo compara exacto la matriz); preguntas se moderan con `reportes.sancionar`.
- `rechazo_video` y `aprobar_con_falla` ya existen en el núcleo: se usan, no se redefinen. Nuevas: `retiro_video`,
  `ocultar_pregunta`.
- Trabajo `retirar_videos_sin_venta` por `Modulo.trabajos`; proveedor `relaciones` y objetivos de reporte en `al_iniciar`.
