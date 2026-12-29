# Módulo `social_contenido` · entrega

Fecha: 01/12/2026. Pantallas: C17, C18, C19, C20, C21, C22, C23 (compradores); R19 (extensión), R20, R21, R26
(rifadores); A13 (panel). Código en `backend/app/modulos/social_contenido/`, pruebas en
`backend/tests/social_contenido/`. Pedidos a la integradora: `INTEGRAR.md`. Plan: `PLAN.md`.

## 1. Qué quedó

- **Videos (R20, R21, A13).**
  - El rifador sube un video ligado a una de sus rifas en venta, con texto y portada.
  - Una revisión previa automática, simulada y determinista, marca lo que hay que revisar: promesas, escasez falsa,
    autorización, fecha y precio, formato vertical. No decide.
  - El video nace «en revisión». El panel lo aprueba o lo rechaza con motivos de la lista y una nota para el
    rifador. La cola va ordenada por riesgo y luego por vencimiento (24 horas desde que llega).
  - También hay toma y soltar, deshacer la aprobación en 10 segundos y retiro por moderación.
  - Estados: en revisión, publicado, rechazado y retirado, con máquina de estados y `CHECK`.
  - Retiro automático al cerrar ventas. Cifras de vistas, guardados, compartidos y boletos vendidos atribuidos.
  - Almacenamiento y conversión detrás de un adaptador. `VideoSimulado` usa la subida de archivos que ya existe.
    `VideoServicioReal` está declarado y responde 503 diciendo qué falta.
- **Descubrir (C17, C18).**
  - Feed paginado por cursor firmado, con la regla del §3, sin repetir lo visto ni lo marcado «No me interesa», y
    respetando el territorio autorizado y los bloqueos.
  - Pestaña «Siguiendo». Seguir, guardar, compartir y vistas idempotentes.
  - El contenido del video se sirve con `Range` (206).
  - Los intereses siguen en `PATCH /usuarios/yo` (no se duplicaron); aquí solo están las opciones.
- **Perfiles (C19, C21, C22, C23).**
  - C19 extiende R19 leyendo `rifadores.perfil_publico.ver` (no se duplicó). Suma seguidores reales, si lo sigo,
    bloqueo, suspensión (proveedor `sanciones`), videos, rifas activas y pasadas con número ganador, y entregas.
  - Perfil del comprador con alias social único, foto y privacidad, **privado por defecto** (solo el alias).
  - Seguidores y seguidos según privacidad. Bloqueos en las dos direcciones.
- **Preguntas (C20, R26).**
  - Preguntas públicas con filtros, respuesta y edición del rifador, ocultamiento por el rifador o por moderación
    (permiso `reportes.sancionar`, el de moderación que ya existe) y límite por hora.
  - Respuesta automática por contrato, para el asistente.
- **Interfaz `relaciones`** registrada en `proveedores` desde el principio, para `social_mensajes`. También los
  objetivos de reporte `video`, `pregunta` y `perfil`.

## 2. Reglas de la capa social y dónde se cumplen (servidor)

| Regla | Dónde | Prueba |
| --- | --- | --- |
| Video ligado a una rifa autorizada y en venta, con su número visible | `videos.subir` exige `en_venta` y número de autorización; toda salida trae `autorizacion` de la rifa | `test_no_se_sube_video_de_rifa_que_no_esta_en_venta`, `test_aprobado_se_ve…` |
| Revisión antes de publicar | Nace `en_revision`; solo `videos.decidir` publica, y solo con la rifa en venta | `test_un_video_sin_aprobar_no_se_ve…`, `test_no_se_aprueba_si_la_rifa_ya_no_esta_en_venta` |
| Se retira solo al cerrar ventas | Evento `rifa.estado_cambiado` + trabajo `retirar_videos_sin_venta` + filtro en toda lectura pública | `test_aprobado_se_ve_y_al_cerrar_ventas_se_retira_solo_por_el_evento`, `test_aunque_falle_el_evento…` |
| Solo en el territorio autorizado | El lugar de venta de la rifa (`rifas/lugares.py`; desde el 24/12/2026 reemplaza a `soc_territorios_rifa`); restringida y sin saber dónde está quien mira = no sale en las listas | `test_territorio_autorizado` |
| Perfil del comprador privado por defecto | `soc_perfiles` nace con todo apagado y «Personas que sigo» | `test_perfil_del_comprador_es_privado_por_defecto` |
| Bloqueado no ve ni sigue a quien lo bloqueó | 404 «Este perfil ya no está disponible» en perfil, foto, videos y seguir; seguimientos cortados; feed sin sus videos; no puede preguntar | `test_bloqueo_en_las_dos_direcciones`, `test_videos_de_quien_me_bloqueo…`, `test_preguntas_cerradas_con_las_ventas_y_bloqueos` |
| Recomendaciones por gusto, sin suerte ni presión | La regla del §3 no usa ventas ni probabilidad; «gana seguro» y «últimos boletos» (si no es verdad) se marcan y suben el riesgo | `test_orden_del_feed_con_datos_conocidos`, `test_revision_previa_marca…`, `test_ultimos_boletos_es_valido_si_es_verdad` |
| Textos limpios, sin teléfonos ni enlaces de pago | `comun.limpiar_texto` (mismo criterio que R19, más `wa.me`, Nequi y Daviplata) en descripciones, preguntas y respuestas; el alias va con lista cerrada de caracteres | `test_validaciones_del_archivo_y_del_texto`, `test_texto_de_la_pregunta_se_valida_y_se_limpia` |
| Paginación por cursor en todo lo que crece | Cursor opaco firmado con HMAC en feed, guardados, mis videos, cola de A13, preguntas, rifas, videos y entregas del rifador, seguidores, seguidos y bloqueados | `test_el_cursor_recorre_todo_sin_repetir_ni_saltar`, `test_lista_publica_por_cursor` |

## 3. La regla del feed «Para ti»

Candidatos: videos publicados, de rifas en venta, autorizadas en el departamento de quien mira, sin bloqueo con el
rifador, que la persona no haya visto ni descartado. Puntaje de 0 a 100, con pesos y plazos como parámetros
«supuesto»:

- **Intereses: 40** si la categoría del premio está en sus intereses (por grupo o categoría).
- **Sigue al rifador: 30.**
- **Cercanía del sorteo: hasta 20.** Completo a 7 días o menos; baja en línea recta hasta 0 a los 60 días.
- **Novedad: hasta 10.** Completo si se publicó hace 24 horas o menos; baja en línea recta hasta 0 a los 14 días.

Orden: puntaje, luego publicado más reciente, luego código. El instante de cálculo viaja en el cursor, así el orden no
cambia entre páginas. Cada video trae `puntaje`, `puntaje_partes` y `por_que` («Te interesa Motos», «Sigues a…»,
«El sorteo es el…», «Es nuevo»). «Siguiendo»: los mismos filtros, del más reciente al más antiguo.

Probado con datos conocidos (`test_orden_del_feed_con_datos_conocidos`): 70, 40, 30 y 15,38 puntos en ese orden.
Sin sesión, el mismo escenario da 30, 15,38, 0 y 0.

## 4. Endpoints por pantalla

La tabla completa está en `INTEGRAR.md` («Rutas nuevas»). En corto:

- **C17:** `GET /descubrir`, `GET /videos/{codigo}` (más `/contenido` y `/portada`), `POST …/vistas`,
  `PUT|DELETE …/guardado`, `POST …/compartidos`, `PUT …/no-me-interesa`, `GET /cuenta/guardados`.
- **C18:** `GET /descubrir/intereses`. Se guarda con `PATCH /usuarios/yo`.
- **C19:** `GET /rifadores/{codigo}/perfil|rifas|videos|entregas`, `PUT|DELETE /seguimientos/{codigo}`.
- **C20:** `GET|POST /rifas/{codigo}/preguntas`.
- **C21:** `GET|PATCH /cuenta/perfil-social`, `GET /cuenta/perfil-social/vista-publica`,
  `GET /usuarios/{codigo}/seguidores|seguidos`, `GET /perfiles/{codigo}/foto`.
- **C22:** `GET /compradores/{alias}`.
- **C23:** `GET|PUT /cuenta/privacidad`, `GET /cuenta/bloqueos`, `PUT|DELETE /bloqueos/{codigo}`.
- **R20:** `GET /rifador/videos/reglas`, `POST /rifador/videos/revision-previa`, `POST /rifador/videos`.
- **R21:** `GET /rifador/videos`, `GET /rifador/videos/{codigo}`, `POST /rifador/videos/{codigo}/retiro`.
- **R26:** `GET /rifador/preguntas`, `PUT …/{codigo}/respuesta`, `POST …/{codigo}/ocultamiento`.
- **A13:** `GET /admin/videos`, `GET /admin/videos/{codigo}`, `POST|DELETE …/toma`, `POST …/aprobacion`,
  `POST …/aprobacion/deshacer`, `POST …/rechazo`, `POST …/retiro`, `GET|PUT /admin/rifas/{codigo}/territorio`,
  `POST|DELETE /admin/preguntas/{codigo}/ocultamiento`.

## 5. Pruebas

- **Propias:** `python -m scripts.modulo social_contenido pruebas` → **55 en verde** (contra
  `clover_test_social_contenido`): 16 de videos, 10 de moderación, 11 de Descubrir, 9 de perfiles, privacidad,
  bloqueos y la interfaz `relaciones`, 8 de preguntas y 1 de registro.
- **Suite completa:** `pruebas --todo` → **358 en verde, 0 fallos** (núcleo, `dinero_entrega` ya integrado y este
  módulo), corrida final del 01/12/2026. La primera corrida dio 10 fallos: 7 eran de `dinero_entrega`, que se estaba
  integrando mientras corría, y 3 del núcleo. De esos 3, uno pasaba solo y no era mío. Los otros 2 sí eran míos:
  redefinía la lista `rechazo_video`, que ya es del núcleo, y sumaba el permiso `preguntas.moderar` a roles cuya matriz
  compara exacto una prueba. Lo corregí usando las listas y el permiso que ya existen.
- **Ruff:** sin observaciones, y el formato aplicado en la carpeta del módulo y en la de pruebas.

## 6. En vivo (puerto 8013, base `clover_social_contenido`)

`python -m scripts.modulo social_contenido api` migra, siembra el núcleo y mi semilla (5 videos en 4 rifas en venta,
uno en revisión con riesgo alto y 3 preguntas) y sirve en el 8013. El recorrido (script en mi carpeta temporal, no en el
repositorio) terminó «todo bien», también después de reiniciar la API con el código final:

- **Sesiones:** laura, andres.m, el rifador de la moto y smejia (moderación, con contraseña y segundo factor).
- **C17:**
  - El feed por cursor muestra a Laura sus videos con `puntaje` y `por_que`.
  - La vista repetida no cuenta dos veces (`registrada=false`, `vistas=1`) y el video visto sale del feed.
  - Guardar y compartir funcionan, y el contenido con `Range` responde 206 `bytes 0-15/1056`.
- **R20:**
  - Las reglas y el selector de rifas cargan, el archivo se sube como `video_contenido` y la revisión previa marca
    «1 cosa por revisar» (escasez falsa).
  - El texto con teléfono da 422, el envío queda como `VD-00006` y el video sin aprobar da 404 al público.
- **A13:**
  - La cola muestra «2 por revisar · 2 riesgo alto…».
  - Aprobar con hallazgo sin motivo da 422, y el rechazo con motivo responde «Video rechazado. Motos del Valle
    S.A.S. ya ve el motivo. Queda en la bitácora.».
  - R21 refleja los conteos.
- **C19, C21, C22, C23:**
  - El perfil del rifador sale con seguidores reales.
  - Laura es privada por defecto: «laura.r eligió mostrar solo su alias.» y andres.m no puede escribirle.
  - Laura bloquea a andres.m, él recibe 404 al ver su perfil, y ella lo desbloquea.
- **C20 y R26:** la pregunta con teléfono da 422; la pregunta válida aparece en las pendientes del rifador y él la
  responde.

## 7. Supuestos

- **Territorio:**
  - Una rifa sin registro de territorio es **nacional**, porque Clover autoriza por la capa de operador ante
    Coljuegos.
  - El departamento de quien mira llega como `?departamento=` (código DANE); la app lo saca de la ubicación o de la
    ciudad.
  - Si la rifa es departamental y no se sabe dónde está quien mira, **no se muestra**.
- **Revisión previa simulada:** solo analiza texto, medidas y estado de la rifa. «Sin efectivo» y «Solo adultos»
  salen «No aplica»: los mira la persona que revisa. La transcripción y el texto en pantalla de A13 llegan en `null`.
- **Medidas del video:** duración y medidas son las que declara la app; el adaptador simulado no inspecciona el MP4.
  El tipo real sí se valida por firma (módulo de archivos).
- **Alias social:**
  - `soc_perfiles.alias` es distinto de `usuarios.alias`: 3–20 caracteres, `[a-z0-9._]`, único.
  - Se deriva del de la cuenta al primer uso («laura.r»; si está ocupado, «laura.r.2»).
  - La ciudad sigue en `usuarios.ciudad` y solo la ve la persona.
- **Quién puede escribirte, por defecto:** «Personas que sigo» para compradores y «Todos» para rifadores, que
  necesitan recibir mensajes de compradores.
- **Listas de seguidores:** la de seguidores la ve solo el dueño (los demás ven la cifra). La de seguidos se ve si el
  dueño activó «A quién sigues».
- **Atribución de ventas (R21):** un boleto cuenta para el **último** video de esa rifa que la misma persona vio en
  las 24 horas anteriores a la compra. Es una estimación, como dice la pantalla.
- **«Últimos boletos»:** es verdad si quedan menos del 10 % (parámetro `soc_escasez_umbral_pb`).
- **Bloqueos:** no se bloquea a personas del equipo del panel.
- **Borrar o retirar:** cancelar el envío de un video en revisión lo deja «retirado», con «Cancelaste el envío».
  No hay estado aparte, para respetar los cuatro estados del diseño.

## 8. Qué no alcancé o no funciona (sin adornos)

- **Contrato con objetos genéricos:** las respuestas están documentadas como objetos sin esquema de salida
  (`response_model`). Los cuerpos de petición sí tienen esquema. Las apps ven los campos en las pruebas y aquí, no en
  `openapi.json`.
- **Sin servicio de video real:** no hay conversión ni miniaturas. La portada por «cuadro del video» guarda el
  segundo elegido, pero no genera la imagen.
- **Entregas de C19 sin acta, fecha ni lugar:** dependen de `dinero_entrega` (pedido 5).
- **Archivos leídos por dentro:** para servir el video y las fotos al público leo `archivos.ruta_interna` en modo
  lectura (pedido 1).
- **Ficha C2:** el conteo de preguntas de `GET /rifas/{codigo}` sigue en 0 hasta que la integradora use mi contrato
  (pedido 2).
- **Rifadores suspendidos:** sus videos siguen saliendo en el feed. Solo el perfil muestra el aviso de suspensión:
  filtrarlos por SQL necesita que `sanciones` exponga una lista y no solo `vigente(usuario)`.
- **Sin permisos propios:** moderar preguntas usa `reportes.sancionar`, porque una prueba del núcleo compara exacto
  la matriz de permisos (pedido 7 de `INTEGRAR.md`).
- **A13 con riesgo propio:** la cola no usa `sugerencia` del asistente (`riesgo_rifas` es para rifas). El riesgo es
  el de la revisión previa del módulo.
- **Sin pruebas de carga:** no medí el feed con miles de videos. El puntaje se calcula en SQL sobre los candidatos,
  con índices por estado y fecha de publicación.
