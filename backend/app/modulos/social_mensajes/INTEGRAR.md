# Pedidos de `social_mensajes` a la integradora

Módulo: **Social: mensajes** · Alcance: C24–C28, R22–R25, C29, A14 y A15.
Puerto de prueba: **8014** · Bases: `clover_social_mensajes` (API) y `clover_test_social_mensajes` (pruebas) · Prefijo de tablas: `msj_`

Provee: `sanciones` (A15), `mensajeria` (contexto y respuesta automática para el asistente) y objetivos de reporte
`mensaje`, `conversacion`, `grupo` y `canal`.
Consume: `relaciones.puede_escribir`, `relaciones.esta_bloqueado` y `relaciones.sigue_a` (sustituto: todos pueden
escribir, nadie sigue a nadie). Si está, usa `relaciones.bloquear` (ver pedidos).

## Estado

- [x] Listo para integrar. `pruebas --todo` (núcleo + `dinero_entrega` + este módulo): **581 pasan, 0 fallan**.
  Solo el módulo: 278.

## Rutas nuevas (contrato, solo aditivo)

Ninguna redefine una ruta existente. Respuestas con el formato de error común.

| Pantalla | Método | Ruta | Qué hace |
| --- | --- | --- | --- |
| C24, R22 | GET | `/mensajes/bandeja` | Bandeja: filtros, búsqueda, no leídos, archivados |
| C24, R22, R6 | GET | `/mensajes/contador` | No leídos para la barra de pestañas |
| C25, R23 | POST | `/mensajes/revision` | Qué ocultaría el filtro antes de enviar (límite por IP) |
| todas | GET | `/mensajes/novedades` | Respaldo por consulta del tiempo real |
| todas | GET | `/mensajes/eventos` | Tiempo real por SSE |
| todas | WS | `/mensajes/tiempo-real` | Tiempo real por WebSocket (token en el primer mensaje) |
| C25, C26 | GET | `/mensajes/adjuntos/{referencia}` | Foto de un mensaje, solo para quien está en la conversación |
| C25, R23 | POST | `/conversaciones` | Abrir un chat uno a uno (201 nuevo, 200 si ya existía) |
| C25–C28, R23–R24 | GET | `/conversaciones/{ident}` | Encabezado, tarjeta de la rifa, `puede_escribir` y `razon` |
| C25–C28, R23–R24 | GET | `/conversaciones/{ident}/mensajes` | Mensajes con cursor `antes` / `despues` |
| C25, C26, R23 | POST | `/conversaciones/{ident}/mensajes` | Enviar (filtro, límites, sanción, bloqueo, membresía) |
| C25, C26 | POST | `/conversaciones/{ident}/lectura` | Leído hasta una secuencia |
| C24, R22 | PATCH | `/conversaciones/{ident}/ajustes` | Silenciar, archivar, marcar como no leída |
| R25 | GET | `/grupos` | Mis grupos, rol, `creados` y `maximo` |
| C27, R25 | POST | `/grupos` | Crear un grupo |
| C26 | GET | `/grupos/invitaciones` | Mis invitaciones pendientes |
| C26 | GET | `/grupos/enlace/{codigo}` | Vista previa del enlace (límite por IP) |
| C26 | GET, PATCH | `/grupos/{ident}` | Detalle · editar (administradores) |
| C26 | GET | `/grupos/{ident}/miembros` | Miembros |
| C26 | GET, POST | `/grupos/{ident}/rifas` | Rifas compartidas · compartir una |
| C26 | POST | `/grupos/{ident}/invitaciones` | Invitar |
| C26 | POST | `/grupos/{ident}/union` | Entrar (invitación, enlace o seguidor; límite por IP) |
| C26 | POST | `/grupos/{ident}/invitacion/rechazo` | Rechazar la invitación |
| C27 | POST | `/grupos/{ident}/enlace` | Otro enlace de invitación |
| C26 | DELETE, PATCH | `/grupos/{ident}/miembros/{miembro}` | Quitar · nombrar administrador |
| C26 | POST | `/grupos/{ident}/salida` | Salir |
| C28, R24 | GET | `/rifas/{codigo}/canal` | Canal de la rifa (compradores con boleto y su rifador) |
| R24 | POST | `/rifador/rifas/{codigo}/canal/novedades` | Publicar una novedad |
| R24 | DELETE | `/rifador/rifas/{codigo}/canal/novedades/{mensaje_id}` | Borrar una novedad |
| C29 | GET | `/reportes/motivos` | Motivos por tipo |
| C29 | GET | `/reportes/estado` | «Ya reportado» |
| C29 | POST | `/reportes` | Reportar |
| C16 | GET | `/cuenta/sanciones` | Mis sanciones y si puedo apelar |
| C16 | POST | `/cuenta/sanciones/{codigo}/apelacion` | Apelar |
| A14 | GET | `/admin/reportes` | Cola agrupada con resumen |
| A14 | GET | `/admin/reportes/{codigo}` | Detalle enmascarado (bitácora) |
| A14 | GET | `/admin/reportes/{codigo}/conversacion` | Conversación completa del objetivo (bitácora) |
| A14 | POST, DELETE | `/admin/reportes/{codigo}/toma` | Tomar · soltar |
| A14 | POST | `/admin/reportes/{codigo}/sancion` | Sancionar |
| A14 | POST | `/admin/reportes/{codigo}/descarte` | Descartar |
| A14 | POST | `/admin/reportes/{codigo}/reclamo` | Pasar a Reclamos y fraude |
| A15 | GET | `/admin/sanciones` | Cola por pestaña con resumen |
| A15 | GET | `/admin/sanciones/{codigo}` | Detalle de `SN-…` o `AP-…` (bitácora) |
| A15 | POST | `/admin/sanciones/{codigo}/levantamiento` | Levantar (expulsión: doble aprobación) |
| A15 | POST | `/admin/sanciones/{codigo}/segunda-aprobacion` | Confirmar expulsión o su levantamiento |
| A15 | POST | `/admin/sanciones/{codigo}/rechazo` | Rechazar la expulsión pedida |
| A15 | POST | `/admin/apelaciones/{codigo}/confirmacion` | Confirmar la sanción apelada |
| A15 | POST | `/admin/apelaciones/{codigo}/levantamiento` | Levantar la sanción apelada |
| A15 | POST | `/admin/apelaciones/{codigo}/cambio` | Cambiar por una sanción menor |

`plan_contrato` del registro trae las mismas 54 entradas para `docs/api/ESTADO.md` (la del WebSocket va con el
método `WS`: si el exportador no lo admite, déjala fuera de la tabla de OpenAPI).

## Tablas y migraciones

Rama `social_mensajes`, una revisión: `social_mensajes_0001` (cuelga de `0007`). **Aditiva**; el `downgrade` se
probó (baja a cero tablas y secuencias `msj_` y vuelve a subir).

Tablas: `msj_conversaciones`, `msj_participantes`, `msj_mensajes`, `msj_intentos`, `msj_casos`, `msj_reportes`,
`msj_sanciones`, `msj_apelaciones`. Secuencias: `msj_conversacion_codigo_seq` (CV-), `msj_reporte_codigo_seq`
(RP-), `msj_sancion_codigo_seq` (SN-), `msj_apelacion_codigo_seq` (AP-).
Llaves a tablas del núcleo: `usuarios`, `rifas`, `aprobaciones`. Ninguna tabla del núcleo cambia.
Columnas sensibles marcadas: `msj_mensajes.original` y `msj_reportes.contexto` (solo salen enmascaradas al panel).
Ninguna tabla de catálogo propia.

## Permisos nuevos por rol

Nada: uso los de la matriz de A11 (`reportes.ver`, `reportes.sancionar`, `sanciones.ver`, `sanciones.decidir`,
`sanciones.expulsar`).

## Listas de motivos nuevas

- `reporte_usuario` (C29, R23; detalle opcional): `pago_por_fuera`, `estafa`, `enganoso`, `acoso`,
  `sexual_violento`, `menores`, `suplantacion`, `datos_contacto`, `spam`, `video_no_coincide` (solo video),
  `compras_por_fuera` (solo grupo), `otro`.
- Reutilizo sin cambios las del núcleo: `sancion`, `descarte`, `confirmar_sancion`, `levantar_sancion`,
  `rechazar_expulsion`.

## Parámetros nuevos (con fuente «ley» o «supuesto»)

Todos «supuesto»: `mensajes_por_minuto` (20), `mensajes_por_dia` (1000), `mensaje_largo_maximo` (2000),
`novedad_largo_maximo` (500), `mensaje_adjuntos_maximo` (4), `grupos_creados_maximo` (5), `grupo_miembros_maximo`
(5000), `invitaciones_por_dia` (100), `reportes_por_dia` (20), `reporte_evidencias_maximo` (3),
`reporte_contexto_mensajes` (10), `reporte_horas_riesgo_alto|medio|bajo` (24 / 48 / 72),
`reportantes_para_riesgo_alto` (3), `suspension_dias_opciones` ([7, 30, 90]), `apelacion_dias_para_apelar` (15),
`apelacion_horas_respuesta` (72), `advertencia_dias_historial` (180), `expulsion_preventiva_horas` (72),
`novedades_por_dia` (10).

## Eventos que publica y que escucha

Publica (para la tabla de `docs/backend-modulos.md` §7):

| Evento | Datos |
| --- | --- |
| `mensaje.recibido` | `mensaje_id, secuencia, conversacion_id, conversacion_codigo, tipo_conversacion, tipo_mensaje, autor_id, destinatarios[], rifa_codigo, rifador_id, es_automatico, hubo_filtro` |
| `mensaje.filtrado` | `mensaje_id, conversacion_id, tipo_conversacion, autor_id, receptor_id, tipos[], rifa_codigo, rifa_id, rifador_id` (sin texto) |
| `canal.novedad_publicada` | `mensaje_id, conversacion_id, rifa_codigo, rifador_id` |
| `reporte.creado` | `reporte_codigo, caso_codigo, objeto_tipo, objeto_id, reportado_id, motivo, riesgo` |
| `reporte.resuelto` | `caso_codigo, objeto_tipo, objeto_id, decision, sancion?` |
| `reporte.pasado_a_reclamos` | `caso_codigo, objeto_tipo, objeto_id, reportado_id, motivo, actor_id` |
| `sancion.aplicada` | `codigo, usuario, tipo, dias?, motivo, hasta` |
| `sancion.levantada` | `codigo, usuario, tipo, motivo` |
| `grupo.cerrado` · `grupo.en_revision` | `conversacion_id, motivo` |

Escucha: `rifa.estado_cambiado` (crea el canal al pasar a venta; publica «Ventas cerradas»; cierra el canal al
liquidar o cancelar) y `sorteo.confirmado` (publica el resultado en el canal).

## Proveedores que registra y que usa

- Registra `sanciones` (`vigente` → `{tipo, hasta, motivo, codigo, preventiva}`; la expulsión pendiente de su
  segunda aprobación sale como `suspension` con `preventiva: true`) y `mensajeria` (`contexto`,
  `enviar_automatico`; la automática solo entra en un chat con rifador, en su nombre, pasa por el filtro y emite
  `mensaje.recibido` con `es_automatico: true`).
- Registra objetivos de reporte `mensaje`, `conversacion`, `grupo`, `canal` (`describir`, `ocultar`).
- Usa `relaciones` (bloqueos, privacidad, seguidores) y, si están registrados, los objetivos `perfil`, `video`,
  `pregunta` de `social_contenido`. Sin ellos, `perfil` se describe leyendo `usuarios`; `video` y `pregunta`
  responden 422 `TIPO_NO_REPORTABLE`.
- Registra las acciones de doble aprobación `sancion.expulsar` y `sancion.levantar_expulsion`.

## Propósitos de archivo nuevos

`adjunto_mensaje`, `foto_grupo`, `evidencia_reporte`: JPG, PNG o WEBP de hasta 10 MB (registrados con
`archivos.tipos.registrar_proposito` en `al_iniciar`).

## Pedidos al núcleo

1. **Que las sanciones rijan fuera del chat** (A15 «No puede comprar… ni crear rifas»). `acceso` (ingreso y
   `sesion_por_token`: la expulsión cierra la cuenta), `boletos` (reservar) y `rifas` (crear y enviar) deben
   consultar `proveedores.obtener("sanciones").vigente(db, usuario_id)`. **Hoy una persona suspendida o expulsada
   sigue pudiendo comprar y entrar a la app; en este módulo ya no escribe ni lee.** Para probarlo: suspender desde
   A14 y luego intentar `POST /rifas/{codigo}/reservas` con su sesión.
   Excepción a decidir: el expulsado debe poder ver su sanción y apelar (`GET /cuenta/sanciones`,
   `POST /cuenta/sanciones/{codigo}/apelacion`). Si `acceso` le cierra la sesión, hace falta otra vía para
   apelar (por ejemplo, un enlace firmado en el correo de la expulsión).
2. **`relaciones.bloquear(db, de, a)`** en la interfaz (dueño `social_contenido`). Con eso, la casilla «Bloquear
   también» de C29 bloquea en el servidor. Hoy, sin el método, responde `bloqueo_aplicado: false` y
   `bloquear_con: "PUT /bloqueos/{codigo}"`, y la app llama esa ruta.
3. **Interfaz para la «Sugerencia del asistente» en A14 y A15** (dueño `asistente`), con sustituto `None`, por
   ejemplo `riesgo_reportes.sugerencia(db, caso_codigo)`. Hoy `sugerencia` es `null`.
4. **`soporte_control`** pidió en su plan que este módulo llame a `reportar_contacto_externo`. Por la regla de no
   importar a otro módulo, publico `mensaje.filtrado`: que lo escuche y llame su función. El «levantar el bloqueo
   de un mensaje» que pidió no está hecho (ver ENTREGA.md).
5. **Hallazgo del núcleo, sin relación con este módulo:** `python -m scripts.sembrar --reiniciar` falla al bajar
   la migración 0004. Hace `ALTER TABLE usuario_roles ALTER COLUMN rol TYPE VARCHAR(16)` con filas
   `superadministrador` (18 caracteres) → `StringDataRightTruncation`, y la base queda a medio bajar. Lo vi en
   `clover_social_mensajes`, que borré y recreé con `scripts.modulo social_mensajes api`.
6. **Exportar el contrato:** incluir los routers del módulo (los toma `Modulo.routers`) y agregar los eventos de
   arriba a la tabla de `docs/backend-modulos.md` §7.

## Cambios de contrato para CAMBIOS.md

Todo es nuevo. Para las apps:
- **Mensajes:** cada mensaje trae `texto` ya filtrado, `fragmentos [{tipo, inicio, fin, etiqueta}]`, `avisos [{tipo, texto}]`
  y, solo para su autor, `aviso_remitente`. El original nunca sale.
- **Cursor:** listas con `antes` y `despues`, más `cursor_antes`, `cursor_despues` y `hay_mas`. El tiempo real
  continúa desde `despues`.
- **WebSocket:** el token va en el primer mensaje, nunca en la URL. Cierres: 4401 sin sesión, 4403 expulsado,
  4429 demasiadas conexiones (máximo 3 por persona entre WebSocket y SSE) y 4000 «reconecta».
- **Errores nuevos:**

  | Tema | Códigos |
  | --- | --- |
  | Escribir | `CUENTA_SUSPENDIDA`, `CUENTA_EXPULSADA`, `NO_PUEDES_ESCRIBIR`, `RIFADOR_NO_INICIA`, `MAYOR_DE_EDAD_REQUERIDO` |
  | Canal | `CANAL_SOLO_LECTURA`, `CANAL_CERRADO`, `NOVEDAD_CON_CONTACTO`, `NOVEDAD_CON_ENLACE` |
  | Grupos | `GRUPO_EN_REVISION`, `YA_NO_ERES_MIEMBRO`, `NOMBRE_CON_CONTACTO`, `LIMITE_GRUPOS` |
  | Límites | `DEMASIADOS_MENSAJES`, `DEMASIADOS_REPORTES`, `DEMASIADAS_INVITACIONES`, `DEMASIADAS_NOVEDADES`, `DEMASIADAS_CONEXIONES` (todos 429) |
  | Panel | `DECISION_PROPIA` (409) |
  | Reportes | `REPORTE_PROPIO`, `TIPO_NO_REPORTABLE` |
  | Apelaciones | `YA_APELASTE`, `PLAZO_APELACION_VENCIDO` |

  También usa `SEPARACION_DE_FUNCIONES` y `MISMA_PERSONA`, que ya existían.

## Cómo probarlo a mano

```powershell
.venv\Scripts\python -m scripts.modulo social_mensajes pruebas          # las del módulo
.venv\Scripts\python -m scripts.modulo social_mensajes api              # migra, siembra y sirve en el 8014
```

La semilla de ensayo crea:
- el chat de Laura con Motos del Valle (un teléfono y un enlace de pago ocultos);
- Laura con andres.m;
- el grupo «Moteros de Medellín»;
- el canal de RF-00142;
- un reporte por revisar contra juanca88;
- la suspensión de pao.v con su apelación.

Entra como `laura@ejemplo.com` (código por `/ensayo/buzon`) y, en el panel, como `agomez` o `smejia`.
