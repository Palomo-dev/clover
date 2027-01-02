# Pedidos de `social_contenido` a la integradora

Módulo: **Social: contenido** · Alcance: C17, C18, R20, R21, A13, C19, C21–C23, C20 y R26.
Puerto de prueba: **8013** · Bases: `clover_social_contenido` (API) y `clover_test_social_contenido` (pruebas) · Prefijo de tablas: `soc_`

Provee: `relaciones` (bloqueos, privacidad, seguidores) y objetivos de reporte `video`, `pregunta` y `perfil`.
Consume: `sanciones.vigente` (sustituto: nadie sancionado).

Plan: `PLAN.md`. Entrega: `ENTREGA.md`.

## Estado

- [x] Listo para integrar (pruebas propias en verde con `python -m scripts.modulo social_contenido pruebas --todo`).
  Última corrida: 358 en verde, 0 fallos (con `dinero_entrega` integrado). Detalle en `ENTREGA.md` §5.

## Rutas nuevas (contrato, solo aditivo)

Ninguna ruta existente se redefine. Paginación por cursor: `?cursor=&limite=` (1–50) →
`{items, hay_mas, siguiente_cursor, …}`; el cursor es opaco y firmado (`422 CURSOR_INVALIDO` si se altera).

| Pantalla | Método | Ruta | Qué hace |
| --- | --- | --- | --- |
| C17 | GET | `/descubrir?pestana=para_ti\|siguiendo&departamento=` | Feed por cursor (sesión opcional) |
| C17 | GET | `/videos/{codigo}` | Video público |
| C17 | GET | `/videos/{codigo}/contenido` | Archivo del video, con `Range` (206) |
| C17 | GET | `/videos/{codigo}/portada` | Portada |
| C17 | POST | `/videos/{codigo}/vistas` | Vista idempotente |
| C17 | PUT / DELETE | `/videos/{codigo}/guardado` | Guardar / quitar |
| C17 | POST | `/videos/{codigo}/compartidos` | Cuenta y devuelve texto y enlace |
| C17 | PUT | `/videos/{codigo}/no-me-interesa` | Sale del feed de esa persona |
| C17 | GET | `/cuenta/guardados` | Mis guardados |
| C18 | GET | `/descubrir/intereses` | Opciones y elegidas (guardar sigue en `PATCH /usuarios/yo`) |
| C19 | GET | `/rifadores/{codigo}/perfil` | Perfil del rifador (R19 + seguidores, insignia, suspensión) |
| C19 | GET | `/rifadores/{codigo}/rifas?tipo=activas\|pasadas` | Rifas, con número ganador en las pasadas |
| C19 | GET | `/rifadores/{codigo}/videos` | Videos visibles |
| C19 | GET | `/rifadores/{codigo}/entregas` | Premios entregados (sin acta: ver «Pedidos») |
| C19, C22 | PUT / DELETE | `/seguimientos/{codigo}` | Seguir / dejar de seguir |
| C20 | GET / POST | `/rifas/{codigo}/preguntas` | Preguntas públicas / preguntar |
| C21 | GET / PATCH | `/cuenta/perfil-social` | Mi perfil; editar alias y foto |
| C21 | GET | `/cuenta/perfil-social/vista-publica` | «Ver cómo te ven» |
| C21 | GET | `/usuarios/{codigo}/seguidores` | Solo el dueño ve la lista |
| C21 | GET | `/usuarios/{codigo}/seguidos` | Si el dueño lo muestra |
| C21 | GET | `/perfiles/{codigo}/foto` | Foto (si es visible) |
| C22 | GET | `/compradores/{alias}` | Perfil de otro comprador |
| C23 | GET / PUT | `/cuenta/privacidad` | Privacidad |
| C23 | GET | `/cuenta/bloqueos` | Bloqueados |
| C23 | PUT / DELETE | `/bloqueos/{codigo}` | Bloquear / desbloquear |
| R20 | GET | `/rifador/videos/reglas` | Reglas, límites y rifas en venta |
| R20 | POST | `/rifador/videos/revision-previa` | Chequeos automáticos sin guardar |
| R20 | POST | `/rifador/videos` | Enviar a revisión |
| R21 | GET | `/rifador/videos` · `/rifador/videos/{codigo}` | Mis videos y detalle |
| R21 | POST | `/rifador/videos/{codigo}/retiro` | Retirar o cancelar el envío |
| R26 | GET | `/rifador/preguntas?estado=pendientes\|respondidas` | Preguntas de mis rifas |
| R26 | PUT | `/rifador/preguntas/{codigo}/respuesta` | Responder o editar |
| R26 | POST | `/rifador/preguntas/{codigo}/ocultamiento` | Ocultar |
| A13 | GET | `/admin/videos` · `/admin/videos/{codigo}` | Cola (riesgo alto primero) y detalle |
| A13 | POST / DELETE | `/admin/videos/{codigo}/toma` | Tomar / soltar |
| A13 | POST | `/admin/videos/{codigo}/aprobacion` | Aprobar y publicar |
| A13 | POST | `/admin/videos/{codigo}/aprobacion/deshacer` | Deshacer (10 s) |
| A13 | POST | `/admin/videos/{codigo}/rechazo` | Rechazar con motivos y nota |
| A13 | POST | `/admin/videos/{codigo}/retiro` | Retiro por moderación |
| A13 | GET / PUT | `/admin/rifas/{codigo}/territorio` | Territorio autorizado |
| A14 | POST / DELETE | `/admin/preguntas/{codigo}/ocultamiento` | Ocultar / mostrar una pregunta |

## Tablas y migraciones

Rama `social_contenido`, una revisión: `social_contenido_0001` (cuelga de `0007`). Aditiva; el `downgrade` borra solo
las tablas y secuencias del módulo (probado: ver `ENTREGA.md`).

Tablas: `soc_perfiles`, `soc_seguimientos`, `soc_bloqueos`, `soc_videos`, `soc_vistas`, `soc_guardados`,
`soc_compartidos`, `soc_descartes`, `soc_preguntas`. Secuencias: `soc_video_codigo_seq`
(`VD-00001`) y `soc_pregunta_codigo_seq` (`PR-00001`). Llaves foráneas solo hacia `usuarios` y `rifas`.
Ninguna tabla de catálogo propia.

## Permisos nuevos por rol

Ninguno. Se usan los que ya existen: `videos.ver` (lectura; la fiscalización lee), `videos.decidir`,
`autorizaciones.tramitar` (territorio) y `reportes.sancionar` (ocultar o mostrar una pregunta por moderación).
Al principio declaré `preguntas.moderar`, pero `tests/test_permisos_r2.py` compara exacto los permisos de operaciones con
la matriz del núcleo: si un módulo suma permisos a un rol, esa prueba falla. Si se quieren permisos propios por módulo,
esa prueba debería comparar contra la matriz más los permisos de los módulos activos (pedido 7).

## Listas de motivos nuevas

A13 usa las listas que ya trae el núcleo: `rechazo_video` (los 10 de A13; el servidor exige además que la nota
para el rifador tenga 20 caracteres) y `aprobar_con_falla`. Nuevas:


- `retiro_video` (4; mínimo 20).
- `ocultar_pregunta` (5; mínimo 10).

## Parámetros nuevos (con fuente «ley» o «supuesto»)

Todos «supuesto» (ajustables en A11): `soc_feed_peso_gusto` 35, `soc_feed_peso_cierra_pronto` 15,
`soc_feed_peso_interesa` 15, `soc_feed_peso_siguiendo` 10, `soc_feed_peso_nueva` 15, `soc_feed_peso_variedad` 10, `soc_feed_cierre_dias_pleno` 3,
`soc_feed_cierre_dias_cero` 30, `soc_feed_nueva_horas` 48, `soc_feed_interes_dias` 7, `soc_feed_temas_y_estrenos` no, `soc_reconocer_minimo_pb` 8500,
`soc_revisor_usa_fotos_aprobadas` no, `soc_revisor_usa_correcciones` no, `soc_revisor_foto_nitida` no,
`soc_video_duracion_minima` 15,
`soc_video_duracion_maxima` 60, `soc_video_revision_horas` 24, `soc_video_deshacer_segundos` 10,
`soc_video_toma_minutos` 30, `soc_atribucion_horas` 24, `soc_preguntas_por_hora` 10, `soc_escasez_umbral_pb` 1000.

## Reconocer productos (`vision/` y `contenido.py`)

Dos trabajos de fondo: `leer_productos` (lo que el rifador escribió) y `reconocer_contenido` (mira cada video publicado una
vez, en el carril «videos»). Corren en este servidor, sin otro servicio. Qué usa, cuánto acierta y qué no distingue:
`vision/modelos_ia/LEEME.md`. Si cambian las frases o los productos de `vision/catalogo.py`:
`python -m scripts.armar_frases_vision` y después `python -m scripts.entrenar_capa_vision`, y se sube `modelo.VERSION`.
En producción no mira videos hasta que se conecte el servicio de video; lo que escribió el rifador sí cuenta.

## Eventos que publica y que escucha

Escucha: `rifa.estado_cambiado` → si `desde = en_venta` y `hacia ≠ en_venta`, retira los videos publicados y en
revisión de esa rifa (origen «sistema»).

Publica (para agregar a la tabla de §7):

| Evento | Datos |
| --- | --- |
| `video.enviado` | `video_codigo, video_id, rifa_id, rifa_codigo, rifador_id, estado, riesgo` |
| `video.publicado` | `video_codigo, video_id, rifa_id, rifa_codigo, rifador_id, estado` |
| `video.rechazado` | ídem + `motivos` |
| `video.retirado` | ídem + `origen` (`rifador`, `sistema`, `moderacion`, `deshacer`) |
| `pregunta.creada` | `pregunta_codigo, rifa_codigo, rifa_id, rifador_id, autor_id` |
| `pregunta.respondida` | `pregunta_codigo, rifa_codigo, autor_id, automatica, editada` |
| `pregunta.ocultada` | `pregunta_codigo, rifa_codigo, origen` |
| `seguimiento.creado` | `seguidor_id, seguido_id` |
| `usuario.bloqueado` · `usuario.desbloqueado` | `bloqueador_id, bloqueado_id` |

## Proveedores que registra y que usa

- Registra `relaciones` (`relaciones.RelacionesClover`): `esta_bloqueado`, `puede_escribir` (bloqueos +
  «Quién puede escribirte»: compradores `seguidos` por defecto, rifadores `todos`), `sigue_a`,
  `usuario_suspendido` (sanción vigente de tipo `suspension` o `expulsion`). Estable; probado en
  `tests/social_contenido/test_perfiles.py::test_interfaz_relaciones_para_social_mensajes`.
- Registra objetivos de reporte `video` (`VD-…`; ocultar = retirar por moderación), `pregunta` (`PR-…`; ocultar) y
  `perfil` (código `US-…`; ocultar = quitar la foto y dejar el perfil privado). `ocultar` no hace commit.
- Usa `sanciones` (sustituto: nadie sancionado).

Contrato en código para otros módulos (sin commit): `preguntas.contar_preguntas(db, rifa_id)`,
`preguntas.pendientes_rifador(db, rifador_id)`, `preguntas.responder_automatico(db, pregunta_codigo, texto)`
(para el asistente, R28: queda marcada «Respuesta automática»). Como nadie importa otro módulo de extensión, si el
asistente lo necesita conviene volverlo una interfaz en `proveedores` (pedido 4).

## Propósitos de archivo nuevos

- `video_contenido`: MP4 o MOV, hasta 200 MB (R20).
- `portada_video`: JPG, PNG o WEBP, hasta 10 MB.

## Pedidos al núcleo

1. **Servir archivos públicos sin leer `archivos.ruta_interna`.** Hoy `adaptador_video.VideoSimulado.abrir` lee la
   fila de `archivos` y abre el almacén directamente, porque `archivos.servicio.abrir_contenido` solo deja ver al
   dueño y al panel. Pido un contrato `archivos.servicio.abrir_publico(db, referencia) -> (Archivo, flujo)` (sin
   permisos: quien llama ya decidió que es público). Prueba: `test_descubrir.py::test_contenido_del_video_con_rango`.
2. **Ficha C2 con el conteo real de preguntas:** `GET /rifas/{codigo}` devuelve `preguntas: 0`; usar
   `preguntas.contar_preguntas`. Igual para los contadores de R6/R22 con `pendientes_rifador`. Si no se quiere que
   el núcleo importe un módulo de extensión, una interfaz `preguntas` en `proveedores` con sustituto 0.
3. **Territorio autorizado desde la autorización.** Hoy una rifa sin lugar elegido (`rifas.tipo_lugar = pais`) es nacional
   (supuesto). Si el operador o A5 registran una autorización local, deberían publicar un evento con el alcance
   (`rifa.autorizada` con `departamentos`) o llamar `PUT /admin/rifas/{codigo}/territorio`.
4. **Interfaz `preguntas` para el asistente** (R28): `responder_automatico(db, pregunta_codigo, texto)` y
   `pendientes(db, rifa_codigo)`, con sustituto que responde 503.
5. **Entregas públicas para C19** (dueño `dinero_entrega`): una lectura `entregas.publicas(db, rifador_id, cursor)`
   con fecha, ciudad y acta (`ARC-…`) de cada entrega cerrada. Hoy la pestaña «Entregas» sale de las rifas
   `premio_entregado|liquidada` con `entregada_en`, `lugar` y `acta_url` en `null`.
6. **Alias.** `usuarios.alias` (acceso) admite 2–40 caracteres con espacios y no es único; el alias público de la
   capa social (`soc_perfiles.alias`) sigue C21: 3–20, `[a-z0-9._]`, único. Se deriva del de la cuenta al primer uso.
   Conviene decidir si se unifican (o si `PATCH /usuarios/yo` deja de editar el alias).
7. **Prueba `test_permisos_r2.py::test_usuario_publico_trae_permisos_y_solo_lectura`**: compara exacto contra
   `PERMISOS_POR_ROL`; con `Modulo.permisos` de cualquier módulo activo falla. Por eso este módulo no declara
   permisos propios.
8. **Trabajo `retirar_videos_sin_venta`**: registrarlo con los demás trabajos al integrar (ya va en `Modulo.trabajos`).

## Cambios de contrato para CAMBIOS.md

Solo aditivos: rutas nuevas de la tabla de arriba, propósitos de archivo `video_contenido` y `portada_video`,
dos listas de motivos (`retiro_video`, `ocultar_pregunta`) y 16 parámetros. `PATCH /usuarios/yo` sigue siendo la forma
de guardar intereses (C18) y ciudad (C21).

## Cómo probarlo a mano

```powershell
.venv\Scripts\python -m scripts.modulo social_contenido api
```

La semilla deja un video publicado por rifa en venta (hasta 6), uno en revisión con riesgo alto en la primera,
tres preguntas (una respondida) y a laura.r siguiendo al rifador de la primera rifa. Luego:
`GET http://127.0.0.1:8013/descubrir`, `GET /admin/videos` con una sesión del panel, y el recorrido de `ENTREGA.md` §6.
