# social_mensajes · entrega

Módulo de mensajería, grupos, canal de la rifa, reportes y sanciones del backend de Clover.
Pantallas: C24–C29, R22–R25, A14 y A15. Plan: `PLAN.md`. Pedidos a la integradora: `INTEGRAR.md`.

## 1. Pruebas

| Qué | Resultado |
| --- | --- |
| Pruebas del módulo (`scripts.modulo social_mensajes pruebas`) | **278 pasan, 0 fallan** (12 min, `clover_test_social_mensajes`) |
| Suite completa con el módulo activo (`pruebas --todo`: núcleo + `dinero_entrega` integrado + este módulo) | **581 pasan, 0 fallan, 0 omitidas** (27 min; conteo del informe JUnit) |
| ruff (`check` y `format --check`) sobre el módulo y sus pruebas | sin hallazgos |
| Migración: `downgrade` y `upgrade` de la rama en la base de pruebas | baja a cero tablas y secuencias `msj_` y vuelve a subir |
| Recorrido en vivo contra el 8014 (`clover_social_mensajes`, semilla del núcleo + la mía) | todo bien (abajo) |

Las del módulo por archivo:

| Archivo | Pruebas |
| --- | --- |
| `test_filtro.py` | 228 casos del filtro: los que se ocultan, los falsos positivos, posiciones, máscara del panel, idempotencia y tiempo |
| `test_mensajes.py` | abrir y reglas, filtro y original solo en el servidor, cursor, leído y «Visto», bandeja y filtros, acceso ajeno por HTTP (404 en las 7 rutas y en adjuntos y novedades), adjuntos, `id_cliente`, límites (422 y 429), bloqueo y privacidad con proveedor falso, interfaz `mensajeria` |
| `test_tiempo_real.py` | WebSocket sin sesión (4401), entrega solo lo propio, no le llega nada al ajeno, reconexión con cursor, quien sale del grupo deja de recibir, SSE solo lo propio |
| `test_grupos_canal.py` | crear, invitar, aceptar o rechazar, enlace, privacidad e invitar rifadores, nombre con contacto, límite de grupos, quitar, salir, roles, ex miembro, rifas compartidas, canal de solo lectura (también por la ruta de mensajes), novedad con contacto rechazada, «Lo vieron», publicaciones de Clover y cierre al liquidar |
| `test_reportes.py` | contexto congelado con original, «Ya reportado», no se reporta lo que no se ve ni lo propio, agrupación y riesgo por personas distintas, panel enmascarado con bitácora, permisos (finanzas 403, fiscalizador lee y recibe `SOLO_LECTURA`), descartar, tomar y pasar a reclamos |
| `test_sanciones.py` | efecto de advertencia, suspensión (y su vencimiento) y expulsión; **expulsión que no rige sin segunda aprobación** (preventiva, `MISMA_PERSONA`, permiso); rechazo que devuelve la cuenta; grupos del expulsado a revisión; apelación única y en plazo; separación de funciones; levantar suspensión; levantar expulsión con doble aprobación; pestañas de A15 |

## 2. Qué quedó

- **Conversaciones uno a uno.** Entre compradores (`directa`) y entre comprador y rifador (`rifador`), con una
  sola conversación por par y la rifa de la que hablan a la vista.
  - Reglas para abrir: mayor de edad, privacidad y bloqueos del proveedor `relaciones`, nada con cuentas del
    panel, nada entre dos rifadores.
  - Un rifador solo inicia con quien compró en sus rifas.
- **Mensajes.**
  - Texto, fotos (propósito `adjunto_mensaje`) y rifas compartidas.
  - Cursor por `secuencia`, leído con «Visto», silenciar, archivar y marcar como no leída.
  - Idempotencia con `id_cliente`.
  - Orden garantizado: la secuencia se asigna con un candado hasta el commit, así que el cursor nunca se salta
    un mensaje.
- **Filtro de contacto y pago en el servidor**, en todas las conversaciones.
  - Detecta: teléfonos (también en letras, separados, con letras por cifras, emojis o dígitos de ancho
    completo), correos, enlaces de pago y de contacto, tarjetas (Luhn), cuentas y llaves Bre-B.
  - Fechas, horas, precios, boletos y códigos de Clover nunca se toman por teléfonos.
  - El fragmento se reemplaza por un marcador con su posición y su aviso, y el remitente tiene su propio aviso.
  - El original queda solo en el servidor. Cada intento se registra y se emite `mensaje.filtrado`.
- **Tiempo real.**
  - WebSocket (token en el primer mensaje) y SSE, solo de bajada.
  - En cada revisión se calcula en la base a qué conversaciones pertenece la persona.
  - Respaldo por consulta (`/mensajes/novedades`).
- **Grupos.**
  - Crear con nombre, descripción y foto; invitar desde seguidos respetando la privacidad; enlace activable y
    regenerable; entrada de seguidores en grupos de rifadores.
  - Roles creador, administrador y miembro; quitar, salir, mensajes de sistema y rifas compartidas.
  - Límites de grupos e invitaciones; grupo en revisión o cerrado.
- **Canal de la rifa.** Se crea al salir la rifa a la venta.
  - Solo lectura para quien compró. Solo publica el rifador, y una novedad con contacto o pago se rechaza.
  - «Lo vieron N» y borrar una novedad.
  - Clover publica «Ventas cerradas» y el resultado del sorteo, y el canal se cierra al liquidar.
- **Reportar (C29).**
  - Mensaje, conversación, grupo, canal y perfil, más los tipos que registren otros módulos.
  - Motivo, detalle, hasta 3 capturas, «Ya reportado», salir del grupo, línea de emergencias.
  - Agrupación por objetivo con riesgo y plazo.
- **A14.**
  - Cola con resumen.
  - Detalle con: el reportado, el hilo enmascarado con el mensaje resaltado, quién reportó, acumulado,
    historial de sanciones e historial.
  - Tomar o soltar, sancionar (con ocultar mensajes, cerrar el grupo y avisar a quienes reportaron),
    descartar con motivo y pasar a reclamos.
- **A15.** Pestañas con resumen.
  - Detalle de sanción o apelación con lo sancionado (enmascarado), antecedentes, «desde la sanción» y el
    bloque de doble aprobación con `puedes_aprobar` y su razón.
  - Confirmar, levantar o cambiar una apelación.
  - Levantar una advertencia o suspensión; segunda aprobación o rechazo de una expulsión y de su
    levantamiento.
- **Efecto real de cada sanción, en el servidor:**

  | Sanción | Qué pasa |
  | --- | --- |
  | Advertencia | Nada cambia |
  | Suspensión, o expulsión por aprobar (preventiva) | No escribe, no publica, no crea ni entra a grupos, no invita, no abre chats. Sí lee y reporta. El intento queda contado |
  | Expulsión aprobada | 403 en todo el módulo, también en el tiempo real (4403). Sus mensajes se ocultan para todos y sus grupos pasan a revisión con un caso en A14 |

  Además, el proveedor `sanciones` se lo dice al resto del backend.
- **Bitácora.**
  - Cada decisión deja evento.
  - Cada vez que el panel ve mensajes también: el detalle del reporte, la conversación completa y el detalle
    de una sanción.
  - El panel nunca ve un dato personal completo.

## 3. Endpoints y eventos por pantalla

| Pantalla | Endpoints | Eventos |
| --- | --- | --- |
| C24, R22 | `GET /mensajes/bandeja`, `GET /mensajes/contador`, `PATCH /conversaciones/{id}/ajustes` | — |
| C25, R23 | `POST /conversaciones`, `GET /conversaciones/{id}`, `GET/POST /conversaciones/{id}/mensajes`, `POST /conversaciones/{id}/lectura`, `POST /mensajes/revision`, `GET /mensajes/adjuntos/{ref}` | `mensaje.recibido`, `mensaje.filtrado` |
| Tiempo real | `WS /mensajes/tiempo-real`, `GET /mensajes/eventos`, `GET /mensajes/novedades` | — |
| C26, C27, R25 | `/grupos…` (15 rutas, ver INTEGRAR.md) | `grupo.cerrado`, `grupo.en_revision` |
| C28, R24 | `GET /rifas/{codigo}/canal`, `POST/DELETE /rifador/rifas/{codigo}/canal/novedades…` | `canal.novedad_publicada`; escucha `rifa.estado_cambiado`, `sorteo.confirmado` |
| C29 | `GET /reportes/motivos`, `GET /reportes/estado`, `POST /reportes` | `reporte.creado` |
| C16 (sanciones) | `GET /cuenta/sanciones`, `POST /cuenta/sanciones/{codigo}/apelacion` | — |
| A14 | `/admin/reportes…` (8 rutas) | `reporte.resuelto`, `reporte.pasado_a_reclamos`, `sancion.aplicada` |
| A15 | `/admin/sanciones…` y `/admin/apelaciones…` (8 rutas) | `sancion.aplicada`, `sancion.levantada` |

## 4. Recorrido en vivo (puerto 8014)

Script fuera del repositorio. Con sesiones reales:
- compradores y rifador con código del buzón simulado;
- el panel con contraseña y segundo factor.

Cada paso dio el resultado esperado:

| Pantalla | Qué se comprobó |
| --- | --- |
| C24 | La bandeja de Laura muestra sus seis conversaciones. |
| C25 | El historial sale con el teléfono y el enlace de pago ocultos. |
| Antes de enviar | Aparece el aviso del filtro. |
| Tiempo real | El rifador recibe por WebSocket un teléfono escrito en letras, ya oculto. A diana.s no le llega nada, y la conversación le responde 404 por HTTP. |
| Respaldo por consulta | Trae el mismo mensaje. |
| C28 | El canal es de solo lectura (`CANAL_SOLO_LECTURA`). La novedad con teléfono se rechaza; la buena se publica. |
| A14 | El detalle muestra «3•• ••• ••12» y nunca el número completo. |
| A15 | La expulsión de juanca88 queda por aprobar y Andrea recibe `MISMA_PERSONA`. Santiago la confirma y juanca88 recibe `CUENTA_EXPULSADA`. |
| Apelación de pao.v | Andrea recibe `SEPARACION_DE_FUNCIONES`; Santiago la confirma. |
| Bitácora | Íntegra. |

## 4 bis. Revisión de seguridad

Una revisión independiente, solo de lectura, encontró 15 puntos; se corrigieron 12.

**Corregidos y con prueba:**

| Problema | Corrección |
| --- | --- |
| Cada flujo SSE retenía una conexión del pool por 30 min: unos 30 flujos tumbaban la API | La ruta SSE valida el token con una sesión propia que se cierra enseguida |
| Sin tope de conexiones en vivo | Máximo 3 por persona: 429 `DEMASIADAS_CONEXIONES` y cierre 4429 |
| El SSE no revalidaba la sesión | Ahora la revalida cada 60 s |
| Alguien del equipo podía decidir sobre su propia sanción o su propio reporte | Lo impiden `SEPARACION_DE_FUNCIONES` y `DECISION_PROPIA` (409). Quien dio la segunda aprobación tampoco resuelve la apelación |
| Carrera en `sancionar`: dos personas podían sancionar el mismo caso | El caso se cierra antes de pedir la doble aprobación |
| La suspensión preventiva no tenía plazo | Tope en el parámetro `expulsion_preventiva_horas` (72 h) |
| Las novedades del canal no tenían límite | Parámetro `novedades_por_dia` (10) |
| El límite por minuto se podía saltar con envíos simultáneos | Se cuenta con el candado ya tomado |

**Corregidos sin prueba propia:**

| Problema | Corrección |
| --- | --- |
| No leídos con costo creciente | Se cuentan en SQL desde lo leído |
| Búsqueda de la bandeja sin freno | Límite por IP |
| Invitaciones sin tope | Hasta 100 por petición |
| Texto de `/mensajes/revision` sin tope | Hasta 4.000 caracteres |
| El expulsado aún veía el contador, sus invitaciones y la vista del enlace | Ahora recibe 403 |
| Un administrador suspendido aún podía quitar miembros, cambiar roles o regenerar el enlace | Ahora recibe 403 |
| Enlace de invitación de 5 caracteres | Ahora tiene 8 |
| `POST /conversaciones` sin límite | Límite por IP |

**No corregidos:**

- Quien vuelve a un grupo ve lo que se dijo mientras no estaba. Un ex miembro ve la última secuencia y el
  nombre actual del grupo.
- `POST /conversaciones` responde distinto según la razón (404, 403 `NO_PUEDES_ESCRIBIR` o
  `RIFADOR_NO_INICIA`, 422), lo que revela si un código `US-…` existe y si es rifador. El diseño pide esos
  mensajes distintos; queda con límite por IP.
- No medí el filtro con entradas diseñadas para ser lentas. Lo acota el largo máximo.

## 5. Supuestos

- **Filtro en todas las conversaciones**, no solo con rifadores: el diseño lo muestra entre compradores (C25
  variante, A14, A15) y en grupos.
- Además de teléfonos y enlaces de pago, oculto **correos, enlaces de contacto (WhatsApp, Telegram, redes) y
  datos de pago** (tarjeta, cuenta, llave Bre-B).
- **Canal:** una novedad con contacto o pago se rechaza, en vez de ocultarse (decisión de `rifa/f7.md`).
- **Privacidad en un chat ya abierto:** el bloqueo rige siempre. «Quién puede escribirte» solo impide
  **empezar** una conversación o invitar.
- **Rifadores:**
  - Un rifador no escribe en frío: solo a quien compró en sus rifas.
  - No se invita a rifadores a grupos de compradores (C27).
  - Entre dos rifadores no hay chat.
- **Entrada a grupos:** por enlace se entra directo al aceptarlo, sin aprobación del administrador. En un grupo
  de rifador con entrada «seguidores», un seguidor entra sin invitación.
- **Al salir el creador**, el grupo pasa al administrador o miembro más antiguo.
- **Cambiar una sanción** por apelación solo la vuelve más leve (advertencia o suspensión más corta).
- **Levantar una sanción:** quien la puso no la levanta ni resuelve su apelación. El levantamiento de una
  expulsión tampoco lo aprueba quien dio su segunda aprobación.
- **Expulsión rechazada:** el caso de A14 queda «sancionado» con la sanción en «rechazada». Para sancionar
  distinto hay que partir de un reporte nuevo.
- **Riesgo de un caso:** el del motivo más grave, o alto con 3 personas distintas. Plazos de 24, 48 y 72 h.
  Todo es parámetro «supuesto».
- **El panel ve:** la copia congelada al reportar (el mensaje y los 10 anteriores, con su original
  enmascarado) y la conversación completa del objetivo. Las dos consultas quedan en la bitácora.
- **Avisos** a quien reportó y al sancionado: por el notificador del núcleo (buzón simulado en ensayo). En
  producción falla sin romper la decisión.

## 6. Lo que no alcancé o no funciona (sin adornos)

- **Las sanciones no rigen fuera de este módulo.** Una persona suspendida o expulsada todavía puede comprar,
  crear rifas y entrar a la app. Depende del núcleo (`INTEGRAR.md`, pedido 1).
- **La casilla «Bloquear también» de C29 no bloquea en el servidor:** la interfaz `relaciones` no tiene
  `bloquear`. La respuesta le dice a la app qué ruta llamar.
- **«Sugerencia del asistente» en A14 y A15:** sale `null`; no hay interfaz.
- **«Visto» no llega por tiempo real:** solo se ve al pedir la lista o el encabezado. Tampoco hay evento de
  «escribiendo».
- **«Levantar el bloqueo de un mensaje»** (pedido de `soporte_control`) no está hecho.
- **Contenido del autor:** el autor no borra sus mensajes de chat; solo las novedades del canal. Tampoco
  existe el aviso de A14 «borró este mensaje».
- **Tiempo real:**
  - Cada conexión revisa la base cada 2 s (al instante si el mensaje se confirmó en el mismo proceso). Con
    muchas conexiones conviene `LISTEN/NOTIFY` o un bus compartido.
  - La conexión dura 30 min y el cliente reconecta con su cursor.
  - El cursor de `novedades` avanza hasta la última secuencia global, lo que revela de forma indirecta cuántos
    mensajes hay en la plataforma (no su contenido).
- **Bandeja y A15 en memoria:** la bandeja filtra y busca en memoria tras una consulta por persona. Con miles
  de conversaciones por persona habrá que paginarla en SQL. La cola de A15 también se arma en memoria, y
  sincroniza el estado de las expulsiones pedidas, lo que escribe al consultar.
- **Canal creado al consultar:** si una rifa salió a la venta antes de que el módulo escuchara
  `rifa.estado_cambiado`, su canal se crea la primera vez que alguien abre la bandeja o el canal (una
  escritura en una lectura).
- **Detección de 7 cifras:** un teléfono fijo de 7 cifras solo se detecta con una palabra de contacto cerca.
  Un teléfono dentro de un enlace cualquiera (`x.co/3001234567`) o partido en varias líneas no se detecta.
  «ten en cuenta» seguido de 6 o más cifras se oculta como dato de pago (falso positivo posible).
- **Avance de ventas en el canal:** Clover no lo publica todavía. No hay evento de ventas, y solo están
  «Ventas cerradas» y el resultado del sorteo.
- **Sin probar:**
  - la carga de muchas conexiones de tiempo real a la vez;
  - el comportamiento con varias réplicas, salvo por diseño (la base es la fuente).
