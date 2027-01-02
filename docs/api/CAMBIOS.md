# Cambios del contrato de la API · para las apps

Cada cambio dice la fecha, qué cambia, a qué apps afecta y qué deben hacer. Los cambios son **aditivos**
salvo donde se dice lo contrario; lo viejo sigue funcionando.

Apps: **CM** compradores móvil · **CW** compradores web · **RM** rifadores móvil · **RW** rifadores web ·
**P** panel.

## 02/01/2027 · Pagar con llave Bre-B y con Bancolombia (CM, CW, P)

Migración `0082`. Aditivo y apagado: mientras no se prenda en el panel, nada cambia en las apps.

**Para quien compra (CM, CW)**

| Qué | Cómo queda |
| --- | --- |
| `medios_pago` de la reserva | Puede traer `bre_b` y `bancolombia`, cada uno en su puesto. Solo salen cuando de verdad se puede pagar así en ese momento. |
| `POST /reservas/{id}/pagos` con `{"medio": "bre_b"}`, sin `cobro` | `url_pasarela` va vacía y `transferencia` trae todo para la pantalla. Pedirlo otra vez mientras espera devuelve la misma. 409: `BREB_NO_DISPONIBLE`, `BREB_OCUPADA`, `BREB_MUCHAS_ESPERANDO`, `BREB_SIN_TIEMPO`. |
| `transferencia` (ahí, en `GET /pagos/{ref}/transferencia` y en `GET /reservas/{id}/resultado`) | `estado`: `esperando`, `buscando` (ya tocó «Ya transferí»), `valor_distinto`, `vencida`, `dejada`, `por_devolver`, `devuelta` o `pagada`. `titulo` y `textos` ya vienen escritos. `valor` es exacto. `qr`: lo que dice el QR del banco, para pintarlo tal cual; `null`, se muestra solo la llave. Los botones, por `puede_avisar`, `puede_pedir_devolucion` y `puede_dar_llave`. |
| `POST /pagos/{ref}/transferencia/aviso` | «Ya transferí»: guarda los números un rato más. Tocarlo otra vez no suma tiempo. |
| `POST /pagos/{ref}/transferencia/devolucion` con `{"llave": "…"}` | Pide que le devuelvan, o dice a qué llave. 422 `LLAVE_REQUERIDA` o `LLAVE_INVALIDA`. La llave siempre vuelve tapada. |
| Cambiar de medio con una transferencia abierta | Si no ha avisado, se deja y sigue con el otro. Si ya avisó: 409 `BREB_YA_TRANSFERISTE`; si llegó y se revisa: 409 `BREB_EN_REVISION`. |
| `bancolombia` | Igual que PSE: `GET …/pagos/formulario?medio=bancolombia`, `POST …/pagos` con `cobro` (solo `pasarela` y `acepta`), se abre `url_pasarela` (un solo uso) y después se espera el resultado. Si se pierde, está en `url_banco`. |

**Panel (P)**: todo en `/admin/finanzas/breb`. Ver pide `finanzas.ver`; lo demás, los permisos de Finanzas que ya hay.

| Qué | Cómo queda |
| --- | --- |
| `GET /resumen` | Los números de arriba y los de cada pestaña. |
| `POST /transferencias/buscar` | `{pestana, texto, desde, hasta}`. Es POST para que los nombres no queden en direcciones. `pestana`: `recibidas`, `por_identificar`, `valor_distinto`, `sospechosas`. |
| `GET /transferencias/{id}` | El detalle, con `revisiones` (las seis, cada una con `pasa`) y `candidatos` (los pagos con que se puede unir). Si en un pago viene `pidio_devolucion_en`, esa persona pidió su plata: solo se puede devolver (unirla responde 409 `PIDIO_DEVOLUCION`). |
| `POST /transferencias/{id}/unir`, `…/devolver` | Responden 201 con el pedido. Lo aprueba otra persona en las rutas de siempre: `POST /admin/aprobaciones/{id}/aprobacion` y `/rechazo`. |
| `POST /transferencias/{id}/descartar`, `…/caso`, `…/encontrada` | Descartar una sospechosa, abrir un caso, y aclarar la que el extracto no tenía (suelta los boletos). |
| `GET /por-aprobar`, `GET /por-transferir` | Lo que espera otra firma, y lo aprobado que hay que transferir desde el banco. |
| `GET /extracto`, `GET /extracto/{dia}`, `POST /extracto` | Las noches comparadas, una noche, y subir el archivo (`archivo`, `desde`, `hasta`). En la lista, `valor` es lo que falta por explicar si hay diferencias; si no, lo que se confirmó. |
| `GET` y `POST /correos`, `GET /correos/{id}`, `POST …/aprobacion`, `POST …/desconectar` | Los correos del banco. En `bancos`, `disponible: false` es uno que Clover todavía no sabe leer: se muestra sin poderse elegir. |
| `GET` y `PUT /ajustes` | El reparto por medio, los tiempos y los dos interruptores. En `PUT` va solo lo que cambia; un medio en `null` vuelve a la configuración. |
| `POST /llave/qr`, `POST /llave` | Lee la imagen del QR del banco y pide el cambio de llave, que aprueba otra persona. |
| `GET /admin/finanzas/devoluciones` | Si el pago fue con llave, su orden queda `por_transferir`. |
| Confirmar un resultado | 409 `BOLETO_GANADOR_FRENADO`: el pago de ese boleto no aparece en el extracto. Se aclara en Finanzas. |

Los motivos salen del catálogo de motivos: `breb_unir`, `breb_devolver`, `breb_llave`, `breb_correo`, `breb_desconectar`,
`breb_descartar`, `breb_encontrada` y `breb_rechazo`.

## 01/01/2027 · La grabación del en vivo, completa (CM, CW, RM, RW, P si quieren)

Sin migración. Aditivo: las apps instaladas siguen abriendo `video`.

| Qué | Cómo queda |
| --- | --- |
| `anterior` en `GET /rifas/{codigo}/en-vivo` y `/publico`, `grabacion` en el resumen del rifador y en `GET /admin/en-vivos/{id}` | `partes`: nuevo, `[{video, duracion_segundos}]` en orden. Si el en vivo se cortó a la mitad, son todas; si no, una sola, igual a `video`; sin video, `[]`. Para verlo completo se reproducen una detrás de otra. |
| `video` ahí mismo | Sigue siendo un solo enlace: la parte más larga que quedó. Puede ser de Mux o propia, y puede cambiar unas horas después si aparece una claramente más completa. |
| `estado` | Los mismos valores. Desde el día siguiente a `hasta` siempre es `borrada` y `video` es `null`, aunque los archivos todavía se estén borrando. |

## 01/01/2027 · El en vivo con mucha gente mirando (CM, CW; RW y P si quieren)

Migraciones `0080` y `0081`. Aditivo: las apps instaladas siguen igual.

| Qué | Cómo queda |
| --- | --- |
| `GET /rifas/{codigo}/en-vivo/pulso` | Trae `presencia.uno_de` (N) y `cada_ms`. Avisa que está mirando 1 de cada N: quien tenga su `sesion`, leída como un número de 0 a 1, por debajo de 1/N. `conectados` es avisos por N; con menos de 3.000 personas N es 1 y la cuenta es exacta. `cada_ms`: cada cuánto volver a pedirlo (2.000, 3.000 o 5.000). |
| `video_respaldo` en el pulso, en `ahora` de la página (`GET /rifas/{codigo}/en-vivo` y `/publico`) y en `GET /admin/en-vivos` y su detalle | Nuevo, al lado de `video`: otro enlace `.m3u8` con lo mismo, por otro camino, o `null`. Si `video` se congela, se abre ese. Las dos direcciones se quedan quietas todo el en vivo, aunque a una no le llegue señal: no se cambian entre sí ni se quitan. `llega_video` es `true` si a cualquiera de los dos le llega. |
| `video_camino`, `video_respaldo_camino`, `video_llega` y `video_respaldo_llega` en el pulso y en `ahora` de la página | Nuevos. Por dónde va cada enlace (`propio`, `mux`, o `null` si no hay) y si le está llegando señal. Con `…_llega` se escoge cuál abrir al entrar o cuando se congela; a quien está viendo bien no se le cambia. |
| `GET /admin/en-vivos` y su detalle | `video` es el camino al que le está llegando señal: si al de siempre no le llega y al otro sí, `video` y `video_respaldo` se cambian de puesto. Solo en el panel. |
| `comentarios` del pulso | Siguen siendo máximo 50. Con mucha gente siempre van el fijado, lo que dijeron el rifador y Clover en el último minuto, y la pregunta que respondieron. |
| `GET /rifas/{codigo}/en-vivo/publico` | Nuevo, sin sesión e igual para todos (`public, max-age=5`): la página del en vivo sin `mio` y con `ficha`, que es lo mismo que `GET /rifas/{codigo}` sin sesión. |
| `GET /rifas/{codigo}/en-vivo/mio` | Nuevo, con sesión: lo mismo que `mio` en la página, más `oculta` (por su autoexclusión no se le muestra la ficha). Con poca gente cuenta como abrir la ficha, para Descubrir; con mucha (`uno_de` mayor que 1), no. **Con sesión y mientras no se sepa si la persona se autoexcluyó** (por aquí o por «Tu control»), o si no se pudo saber, no se muestra la ficha ni se deja comprar. |
| `POST /rifas/{codigo}/en-vivo/comentarios` | 429 `MUCHOS_COMENTARIOS` si en ese en vivo entran más de 30 por segundo. Hay que devolverle el texto a la persona. El rifador no tiene ese tope. Cada persona, 20 por minuto: 429 `DEMASIADAS_CONSULTAS`. |
| `GET …/pulso`, `GET …/publico`, `PUT …/me-gusta`, `GET …/mio`, `POST …/presencia` | 429 `MUCHA_GENTE` si no hay lugar: se vuelve a intentar solo, más tarde. |
| `GET /rifador/rifas/{codigo}/en-vivo/comentarios`, `GET /admin/en-vivos/{id}/comentarios` | Nuevos: todos los comentarios guardados, de a 100 hacia atrás con `antes`. |

## 01/01/2027 · De «en persona» a verificarse en la app (CM, CW, P)

Sin migración. Aditivo.

| Qué | Cómo queda |
| --- | --- |
| `POST /premios/{boleto}/verificacion` | Quien había escogido mostrar la cédula en persona puede mandar sus fotos mientras no haya acta. La entrega no cambia de paso ni de fecha. Si no sirven, sigue en persona o lo intenta otra vez. Con `biometria_autorizada: false` otra vez, se queda en persona. |
| `GET /premios/{boleto}` | `verificacion.verificada`: si alguien ya comprobó quién es. Con `modalidad: "en_persona"`, `pasos.identidad` dice `hecho` (ya puede acordar la entrega) pero `verificada` es `false` hasta que hay acta: no mostrar «Identidad verificada». `verificacion.en_la_app`: `disponible`, `en_revision` o `rechazada`; `null` si no le toca. |
| `POST /admin/entregas/{rifa}/verificacion/decision` | También decide esas fotos, con la entrega ya andando. `acciones.decidir_verificacion` ya lo dice. |
| Avisos | Con «en persona» ya no llega «Verificamos tu identidad»: se le recuerda llevar la cédula, y al rifador, que la va a ver ese día. |

## 01/01/2027 · Nada dibujado como si fuera real (CM, CW, RM, RW, P)

Migración `0079`: tabla `avisos_sorteo_aleatorio`. Aditivo, salvo `boletos_validos` y las cifras de una transmisión sin
video de verdad.

| Qué | Cómo queda |
| --- | --- |
| `PUT /rifador/avisos/sorteo-aleatorio` | Nuevo, 204, solo quien rifa. «Avisarme cuando esté»: se puede repetir. Cuando el sorteo con número al azar se enciende, llega una vez el aviso `sorteo_aleatorio_listo` (pantalla `mis_rifas`). 409 `SORTEO_ALEATORIO_DISPONIBLE` si ya está. |
| `GET /rifador/documentos` y `POST /rifador/documentos/certificado` | `archivo_ref`: el archivo que subió esa persona (certificado, certificación bancaria, póliza). Se baja con `GET /archivos/{ref}/contenido`. `null`: no hay archivo para abrir; la cédula siempre va en `null`. |
| `GET /rifador/perfil-publico` | `seguidores`: cuántos lo siguen hoy. Antes, siempre `null`. |
| `GET /rifador/rifas/{codigo}/dia-sorteo` | `redes`: solo las que están conectadas a la transmisión. |
| `GET /fiscalizacion/resumen` | `sorteos_realizados`: rifas con resultado confirmado. Antes el panel contaba también las que seguían a la venta. |
| `GET /admin/rifas/{codigo}` | `rifador.certificado_ref` y `tramites[].documento_ref`: la referencia del archivo guardado, o `null`. |
| `GET /admin/transparencia/lotes/{codigo}` | `comprobacion`: `{boletos, validos, comprobado_en}`, comprobados uno por uno al pedirlo. Reemplaza a `boletos_validos`, que era una frase fija. |
| Transmisiones (`/admin/transparencia/transmisiones/{codigo}`, `/autoridad/transmisiones`, `GET /rifas/{codigo}/sorteo-en-vivo`) | Sin video de verdad no hay señal ni audiencia: `audiencia` y la calidad llegan en `null` y `conectados` en 0. Antes salían cifras calculadas. |

## 01/01/2027 · Si el SMS con el código es rechazado, se dice (todas)

Sin migración. Afecta `POST /acceso/codigos` y todo lo que manda un código por SMS.

| Qué | Cómo queda |
| --- | --- |
| `SMS_RECHAZADO` (422) | Nuevo. El proveedor no entrega a ese celular. El código no queda pedido y se puede intentar enseguida con otro número o con el correo. El mensaje ya lo dice: mostrarlo tal cual. |
| Lo que tarda | Con Infobip, pedir un código por SMS tarda de 1 a 2 segundos más: se confirma que no lo haya rechazado. |

## 01/01/2027 · Pagar con tarjeta, Nequi y PSE sin salir de Clover (CM, CW)

Sin migración. Aditivo: sin `cobro`, todo sigue como antes.

| Qué | Cómo queda |
| --- | --- |
| `GET /reservas/{id}/pagos/formulario?medio=` | Nuevo. Con qué pasarela se cobra y lo que necesita la pantalla: enlaces de términos y datos, llave pública y dirección para cambiar la tarjeta por un código, y los bancos de PSE. `null`: con ese medio se paga en la página de la pasarela, como hasta ahora. |
| `POST /reservas/{id}/pagos` | `cobro`: la pasarela que dijo el formulario, `acepta: true` y, según el medio, `token` y `cuotas`, `celular`, o `banco` y `persona`. El número de la tarjeta va del dispositivo a la pasarela: Clover solo recibe el código y rechaza un `token` que parezca una tarjeta. |
| Errores de ese envío | `DATOS_DEL_PAGO` (422): falta algo y no se creó el pago. `PASARELA_CAMBIO` (409): se pide otra vez el formulario. |
| `GET /reservas/{id}/resultado` | `url_banco`: la página del banco para PSE; aparece unos segundos después y se abre una vez. Mientras se espera, el servidor le pregunta a la pasarela sin aguardar su aviso. |
| Daviplata | Con `cobro` (solo `pasarela` y `acepta`; la cédula es la del registro) la pasarela le manda un código por mensaje de texto al celular de ese Daviplata. Mientras falta, `GET /reservas/{id}/resultado` trae `pide_codigo: true`. Con otro documento, `formulario` dice `dentro: false` y se paga en la página de la pasarela. |
| `POST /reservas/{id}/pagos/codigo` | Nuevo. `{"codigo": "123456"}`; responde lo mismo que `resultado`. `CODIGO_DEL_PAGO` (422, `detalles.quedan`): no es. `CODIGO_AGOTADO` (409): hay que pedir otro. `PAGO_SIN_CODIGO` (409): se vuelve a pedir `resultado`. `PASARELA_NO_RESPONDE` (503): se intenta otra vez. |
| `POST /reservas/{id}/pagos/codigo/otro` | Nuevo, 204. `SIN_MAS_CODIGOS` (409): se cierra y se elige otra vez cómo pagar. |
| Dejar un pago de Daviplata | Si la persona cierra sin escribir el código, basta con pagar de nuevo con cualquier medio: el que esperaba el código queda terminado. |
| `GET /parametros` | `medios_que_se_cobran`: de los medios puestos en `medios_pago`, los que hoy cobra alguna pasarela. Son los que se le ofrecen a quien compra. |

## 01/01/2027 · Notificaciones en las dos webs (CW, RW)

Migración `0078`: `dispositivos_push.token` admite 1.600 caracteres. Se enciende con `CLOVER_WEB_PUSH_LLAVE`.

| Qué | Cómo queda |
| --- | --- |
| `GET /avisos/navegador` | Nuevo, sin sesión. `llave`: la que pide el navegador para suscribirse. `null`: el servidor no manda notificaciones a las webs. |
| `POST /usuarios/yo/dispositivos` | Con `plataforma: "web"`, el token es el JSON `{"u": endpoint, "p": p256dh, "a": auth, "app": "compradores" \| "rifadores"}` en base64url. Cada web recibe solo lo suyo, más lo de la cuenta. |

## 01/01/2027 · El rifador vuelve al resumen después de pagar por adelantado (RW)

Sin migración.

| Qué | Cómo queda |
| --- | --- |
| `GET /pagos/{referencia}/vuelta` | Con el pago por adelantado de una rifa, la pasarela devuelve a `/crear/resumen?rifa=RF-…&pago=PG-…` (antes, a `/rifas`). Ahí se pregunta `GET /pagos/{referencia}` y se dice si se aprobó, si el banco lo está confirmando o si no pasó. |
| `POST /rifador/rifas/{codigo}/pago-previo` | No cambia, pero la app ya no da el pago por aprobado: abre `url_pasarela` y espera lo que diga la pasarela. |

## 01/01/2027 · Cuántos siguen al rifador, en la ficha de la rifa (CM, CW)

Sin migración. Aditivo.

| Qué | Cómo queda |
| --- | --- |
| `GET /rifas/{codigo}` | `rifador.seguidores`: cuántas personas con cuenta activa lo siguen. Antes la ficha decía siempre 0. |

## 01/01/2027 · Lo que recaudó la pasarela, en el desembolso (P)

Sin migración. Aditivo.

| Qué | Cómo queda |
| --- | --- |
| `GET /admin/finanzas/desembolsos/{codigo}` | `liquidacion.recaudado_pasarela`: lo que la pasarela reportó de esa rifa, sin los contracargos. `null` si todavía no llega ningún corte. El panel ya no lo copia de lo vendido. |

## 31/12/2026 · Aprobar un video que la revisión frenó (P)

Sin migración. Aditivo.

| Qué | Cómo queda |
| --- | --- |
| `POST /admin/videos/{codigo}/aprobacion` | Con un `motivo_codigo` de `aprobar_con_falla` basta: `motivo_detalle` es opcional, salvo con `otro`, que pide al menos 20 caracteres. El motivo queda guardado. |
| Lo que parece un arma o un desnudo | Solo frena (rojo) si se ve claro. Una duda queda en amarillo y dice el segundo: «No es claro si sale un desnudo en 0:04. Míralo.». |

## 31/12/2026 · El rifador en vivo (CW, RW, P; CM y RM después)

Migración 0077. Aditivo.

| Qué | Cómo queda |
| --- | --- |
| `GET /en-vivos` | Quién está en vivo ahora y lo que viene. |
| `GET /rifas/{codigo}/en-vivo` | La página que se comparte: antes, durante y después, con el mismo enlace. |
| `GET /rifas/{codigo}/en-vivo/pulso` | Lo que cambia mientras está en vivo. Se pide cada 2 segundos **sin sesión**; es igual para todos. |
| `POST …/presencia`, `…/comentarios`, `…/reportes`; `PUT …/me-gusta`, `…/recordatorio` | Mirar no pide cuenta; lo demás sí. Un comentario con teléfono, cuenta o enlace responde 422 `COMENTARIO_CON_CONTACTO`. |
| `/rifador/rifas/{codigo}/en-vivo` | `sala` (permiso para entrar con la cámara), `salir`, `latido` cada 8 segundos, `terminar`, `programado`, `fijado`, `grabacion`. |
| `/admin/en-vivos` | Mirar, escribir como Clover, cortar con motivo (`cortar_en_vivo`), dejar pasar y levantar. Permisos `en_vivo.ver` y `en_vivo.cortar`. |
| Avisos `en_vivo` y `en_vivo_recordado` | Llevan a `/rifas/{codigo}/en-vivo`. |

## 31/12/2026 · Descubrir aprende mientras se baja (CM, CW)

Sin migración ni cambios en lo que llega.

| Qué | Cómo queda |
| --- | --- |
| `GET /descubrir` con `cursor` | Si en ese rato aprendimos algo de la persona, lo que falta se vuelve a ordenar. Nunca repite lo que ya le salió. |
| Videos casi iguales en puntos | Cuál va antes cambia con cada persona y cada vez que abre, para que no a todos les salgan los mismos. |

## 31/12/2026 · Portada y transmisión en el panel (P)

Sin migración. Aditivo.

| Qué | Cómo queda |
| --- | --- |
| `GET /admin/rifas/{codigo}/portada` | La primera foto del premio, para el equipo, aunque la rifa no se haya publicado. Acepta `ancho`. |
| `transmision.puede_empezar` | `false` si el sorteo se suspendió, no se armó o ya se hizo. |
| 409 `SORTEO_SIN_HORA` en `POST …/inicio` | Un sorteo sin hora no sale al aire: primero otra fecha. |
| `audiencia.pico` | Llega en la vista de la transmisión y nunca es menor que los que miran ahora. |

## 31/12/2026 · Regalos, videollamada y fecha del sorteo (CM, CW, RM, RW, P)

Sin migración. Aditivo.

| Qué | Cómo queda |
| --- | --- |
| Elegir un regalo con el número al azar propio | Funciona: el sorteo del regalo usa la ronda del faro público que sale después de cerrar la lista. Antes respondía 500. |
| `como_repetir.explicado` en la prueba de un regalo | Los pasos para repetir la cuenta, en orden y listos para mostrar. |
| `te_salio.alias` | El nombre con el que lo ven los demás: su alias o «Comprador 0059». Nunca una parte de su nombre. |
| Un regalo después del sorteo de la rifa | Se sigue viendo, y se pueden dejar los datos y confirmar. |
| Chequeo `fecha` de la prueba de un regalo | No cumple si el comprobante trae una hora que todavía no ha llegado. |
| Pruebas de un regalo en el panel | Llegan de la más nueva a la más vieja: la que se revisa es la primera. |
| 409 `VIDEOLLAMADA_PENDIENTE` | Al aprobar una identidad antes de la hora de su videollamada. |
| Archivo de un chat que ya no existe | 404 con un mensaje claro. |

## 31/12/2026 · Compradores de una rifa, pago rechazado y nombres (CM, CW, RM, RW)

Sin migración. Aditivo.

| Qué | Cómo queda |
| --- | --- |
| `GET /rifador/rifas/{codigo}/compradores` | Una fila por persona con sus boletos vigentes: alias (o «Comprador»), foto si la muestra, cuántos boletos y la última compra. Acepta `orden` (`recientes`, `boletos`), `alias`, `pagina` y `por_pagina`. `clave` distingue a dos personas sin alias. |
| `sorteo.lugar_elegido` de una rifa | `true` si quien rifa ya dijo dónde se vende. Mientras sea `false`, ese paso del borrador sigue pendiente. |
| Pago rechazado | La reserva sigue viva hasta que se acabe su tiempo y se puede pagar otra vez con la misma. Se sueltan los números si la pasarela cobró otro valor, si cerraron las ventas o si la cuenta no puede comprar. |
| Nombre al registrarse o al cambiarlo | No acepta números; el error llega en el campo. |

## 31/12/2026 · Pagos con Wompi (CM, CW)

Aditivo. Apagado mientras no estén las llaves; se prende con `CLOVER_PASARELA=wompi`.

| Qué | Cómo queda |
| --- | --- |
| `GET /entorno` → `pago_externo` | `true` si se paga en la página de la pasarela. Entonces la app no pide datos del medio de pago: abre `url_pasarela`. |
| `url_pasarela` al pagar | Si empieza por `http`, se abre en el navegador y la pantalla de Clover sigue preguntando por el pago. Si empieza por `/ensayo/`, todo sigue como antes. |
| `GET /pagos/{referencia}/vuelta` | Adonde vuelve la persona al terminar en la pasarela. La lleva a su compra en la web (`/compra/{reserva}/pago?referencia=…`), o a sus rifas si es un rifador. Las apps no lo llaman. |
| 409 `PAGO_DE_OTRA_PASARELA` | Al pedir un resultado de ensayo para un pago que va por una pasarela de verdad. |

Falta en RM y RW: el pago por adelantado de una rifa con «Cinco garantías» sigue con la pasarela simulada. Hoy no se usa,
porque ese nivel necesita operador.

## 31/12/2026 · Todas las loterías con dos páginas (P)

Migración 0075. Aditivo. Las seis loterías se leen solas en dos páginas y hay una tercera de reserva. Si las dos
coinciden, el resultado queda confirmado; si no, lo revisa una persona. El nombre de cada página llega en `tipo`:
mostrarlo tal como llega.

## 31/12/2026 · Descubrir aprende más y el revisor mira más (CM, CW, P)

Migración 0076. Aditivo.

| Qué | Cómo queda |
| --- | --- |
| Lo que aprende Descubrir | También cuentan abrir una rifa y apartar números, y los videos que se parecen a los que la persona ve completos. Las apps no mandan nada nuevo. |
| Revisión de un video → `copiado` | «No es de otro rifador»: avisa si el video ya lo subió otra persona. |
| Contacto en un video o en una foto | También cuentan los códigos QR que llevan fuera de Clover. |

## 31/12/2026 · Un boleto devuelto ya no cuenta como vendido (CM, CW, RM, RW, P)

Sin migración. `conteos.vendidos` y su porcentaje ya no suman los boletos anulados, como los demás totales. El número
no se vuelve a vender: tampoco aparece entre los disponibles.

## 31/12/2026 · Mucha gente a la vez (CM, CW, RM, RW)

Aditivo. 503 `MUCHA_GENTE` si el servidor no alcanza a atender a tiempo. No se cobró ni se reservó nada: mostrar el
mensaje y dejar reintentar.

## 31/12/2026 · Decisiones del panel con más cuidado (P)

Sin migración. Aditivo, salvo las dos primeras filas: ahora se niega lo que antes pasaba.

| Qué | Cómo queda |
| --- | --- |
| Aprobar una identidad | 422 `VERIFICACION_SIN_FOTOS` si falta alguna foto (cédula por los dos lados o selfie) y no hay una videollamada agendada. `detalles.faltan` dice cuáles. |
| `confirma_revision` al aprobar una identidad | Siempre es obligatoria: sin ella, 422 `CONFIRMACION_REQUERIDA` con `detalles.campo` = `confirma_revision`. Antes solo se pedía a veces. |
| Primera firma de una devolución o de un desembolso | Si dos personas firman a la vez, la segunda recibe 409 `YA_FIRMADA` (antes, 500). |
| Leer un corte de la pasarela | 422 `CORTE_EN_EL_FUTURO` si la fecha todavía no llega. Dos lecturas a la vez del mismo corte ya no dan 500. |
| `fecha.dias_de_juego` en el detalle de un sorteo y al cambiar su fecha | Días en que juega la lotería, ya corridos por los festivos. Si se elige otro, se advierte; no se impide. |
| `GET /admin/pendientes` → `A5` y `A6` | Cuentan lo mismo que las pestañas «Pendientes» de Autorizaciones y Sorteos. |
| 409 `TRANSICION_NO_PERMITIDA` al decidir una rifa, una identidad o un contracargo | El mensaje dice «Otra persona ya decidió este caso. Actualiza la página para verlo.», con el nombre si se sabe. El código y los detalles no cambian. |

## 30/12/2026 · Loterías del Tolima y del Huila (CM, CW, RM, RW, P)

Migración 0074. Aditivo: dos códigos más de lotería, `tolima` (lunes, 22:30) y `huila` (martes, 23:00). Las apps traen
la lista escrita: deben sumarlos a sus filtros y a sus nombres («Lotería **del** Tolima», «Lotería **del** Huila»).

## 30/12/2026 · Número al azar propio (CW, CM, P)

Aditivo. Se prende con `CLOVER_TRN_GENERADOR=propio`; los sorteos de antes se siguen comprobando con el que usaron.

| Qué | Cómo queda |
| --- | --- |
| `GET /rifas/{codigo}/prueba-sorteo` → `datos` | `contrato` y `auditoria` llegan vacíos: no hay cadena de bloques. `prueba` trae `tipo: FARO_PUBLICO`, `semilla`, `ronda`, `firma` y `aleatoriedad`. `explorador` abre la ronda en el faro. |
| `comprobarlo` | Cuatro pasos para repetir la cuenta sin Clover. Mostrarlos tal como llegan. |
| Paso 2 de `GET /rifas/{codigo}/sorteo-en-vivo` | Desde que el sorteo queda armado dice qué ronda del faro le toca. |
| `GET /rifador/rifas/{codigo}/tipo-sorteo` | `costo` 0 y `costo_texto` «Sin costo». |

## 30/12/2026 · Las fotos de perfil cambian en todas partes (CM, CW, RM, RW, P)

Aditivo.

| Qué | Cómo queda |
| --- | --- |
| `foto_url` de personas y grupos | Termina en `?v=…`, que cambia cuando cambia la foto. Usarla tal como llega: guardar la imagen por esa dirección completa y pedirla de nuevo cuando cambie. No armarla a mano. |
| `foto_url` en más respuestas | Bandeja, autor de cada mensaje, miembros e invitables de un grupo, ventas, compradores, regalos, preguntas y buscador. Vacía si la persona no tiene foto o no la muestra: se pintan sus iniciales. |
| `GET /admin/personas/{codigo}/foto` | La foto de perfil de una persona, para el panel (también si no la muestra al público). |
| `id_cliente` de un mensaje | Solo llega en los mensajes propios. Sirve para reconocer la burbuja que ya está en pantalla. |

## 30/12/2026 · La foto del premio en las pantallas del rifador (RM, RW)

Aditivo.

| Qué | Cómo queda |
| --- | --- |
| `GET /archivos/{referencia}/contenido?ancho=320` | Una foto propia más liviana (320, 800 o 1600, en WebP), en cualquier estado de la rifa. Sin `ancho`, la original, como siempre. |
| `GET /rifador/historial` → `portada` | La foto del premio de cada rifa terminada; vacío si no tiene. |

## 30/12/2026 · Los números que ya aparté (CM, CW)

Aditivo.

| Qué | Cómo queda |
| --- | --- |
| `reserva_id` en cada número | Mi reserva sin pagar que lo tiene apartado; vacío si no es mío o ya lo pagué. Sirve para decir «Falta pagarlo» y volver al pago. |

## 30/12/2026 · Buscador de rifadores y rifas (CM, CW)

Migración 0073 (extensión `pg_trgm` y columnas de texto que llena la base). Aditivo.

| Qué | Cómo queda |
| --- | --- |
| `GET /buscar?q=` | Rifadores y rifas en una respuesta liviana, para pedirla mientras se escribe. Busca por premio, rifador, alias, ciudad, lotería, categoría o código, sin tildes y en cualquier orden. |
| `corregido` | Si no había nada y se arregló una letra: «labadora» → «lavadora». Con `exacto=true` no se arregla. |
| `rifas.items[].grupo` | El grupo de la categoría, para dibujarla cuando la rifa no tiene foto. |
| `palabras` | Lo que se resalta en cada resultado, sin tildes y en minúsculas. |
| `rifadores` y `rifas` | Páginas. Los totales de las dos van siempre; con `solo=rifas` o `solo=rifadores` solo llega esa lista. Un rifador verificado sale aunque hoy no tenga rifas. |
| `parecidas` | Solo si no hay rifas con lo buscado. `son` dice si se parecen o si son simplemente otras. |
| `oculto` | En pausa o con autoexclusión no llega nada. |
| `GET /rifas?q=` | Busca igual que `/buscar`, con todos sus filtros. |

## 30/12/2026 · El resultado de la lotería se lee solo y la fecha se puede cambiar (CM, CW, RM, RW, P)

Migración 0072. Aditivo: las rutas de captura, confirmación y corrección de A6 siguen igual.

| Qué | Cómo queda |
| --- | --- |
| `GET /loterias/{codigo}/fechas` | Las fechas ya salen corridas si es festivo; `en_vez_de` y `festivo` dicen por qué. Elegir el festivo contesta 422 `FECHA_SORTEO_FESTIVO` con el día correcto. |
| `GET /rifas/{codigo}` → `sorteo.cambio_fecha` y `rifa.cambio_fecha` en los boletos | `{antes, motivo, enlace}` si el sorteo pasó a otro día; vacío si no. La fecha de siempre ya trae la nueva. |
| `GET /admin/sorteos/{id}` | Trae `duda`, `confirmado_como`, `lectura` (fuentes, opciones y hasta cuándo decidir) y `fecha` (propuesta, cambios y avisos). `capturas[].capturado_por` va vacío cuando la leyó Clover (`origen`). |
| `GET /admin/sorteos` | Cada fila trae `decidir_antes`, `numero_premio_mayor` y `confirmo`. |
| `POST /admin/sorteos/{id}/decision` | Una persona que no aprobó la rifa resuelve la duda. Si el número lo escribe ella y no coincide con una lectura, lo confirma otra. |
| `POST /admin/sorteos/{id}/lectura` y `/lectura/descarte` | Volver a leer ahora; «No es este sorteo». |
| `GET /admin/sorteos/lecturas/{id}` | La copia guardada de la página, como texto. |
| `GET /admin/sorteos/proximos` y `/proximos/{codigo}` | Las rifas que no han jugado, con la propuesta de cambio si caen en festivo. |
| `POST /admin/rifas/{codigo}/fecha-sorteo` | Cambia la fecha y avisa a compradores, rifador, canal de la rifa y, si hay, a la autoridad. Con autorización va por `/fecha-sorteo/pedido`, con acto y la firma de otra persona en `/admin/aprobaciones`. |
| `POST /admin/rifas/{codigo}/fecha-sorteo/sin-cambio` | «La fecha está bien». |
| `GET /admin/configuracion` | Cada lotería trae `proximo_sorteo`, `fuentes` y `regla_festivo`; y `festivos_loterias`, los festivos que mueven sorteos. `lee_oficial`, `lee_segunda` y `regla_festivo` se cambian con doble aprobación. |

Variable nueva: `CLOVER_LECTOR_RESULTADOS` (`propio` o `apagado`).

## 30/12/2026 · Registro abierto y selfie guiada (CM, CW, RM, RW)

Migración 0071 (solo datos). Las rutas no cambian.

| Qué | Cómo queda |
| --- | --- |
| Quién se registra | Cualquiera, con celular o con correo, cuando el servidor va con `CLOVER_PILOTO_CERRADO=false`. |
| `POST /acceso/codigos` con `celular` | Después de 5 mensajes seguidos al mismo número contesta 429 `MUCHOS_CODIGOS_SEGUIDOS`; a los 30 minutos se puede pedir otro. No hay tope general de SMS. |
| La prueba de vida | Las apps explican cómo es, cuentan 3, 2, 1 antes de cada foto y al final muestran la de frente para usarla o repetirla. |

## 30/12/2026 · Los pagos se reparten entre varias pasarelas (CM, CW, RM, RW)

Migración 0070. Nada cambia de nombre: las apps siguen abriendo la `url_pasarela` que reciben, sea de quien sea.

| Qué | Cómo queda |
| --- | --- |
| `medios_pago` de la reserva y del pago previo | Solo trae los medios que alguna pasarela encendida sabe cobrar. |
| `POST /reservas/{id}/pagos` | Puede contestar 409 `MEDIO_SIN_PASARELA` si ese medio dejó de estar disponible: se muestra el mensaje y se elige otro. |
| Si una pasarela no abre el cobro | El siguiente intento de esa persona va a otra. |

## 30/12/2026 · Se invita y se entra con correo o con celular (CM, CW, RM, RW, P)

Sin migración. **Cambia un nombre** en las rutas de invitados, que solo usa el panel.

| Qué | Cómo queda |
| --- | --- |
| `GET/POST /admin/piloto/invitados`, `POST /admin/piloto/invitados/retiro` | `correo` pasa a llamarse `contacto` y recibe un correo o un celular de 10 cifras. El celular vuelve como `+573001234567`. |
| `GET /entorno` → `ingreso_celular` | `true` siempre que haya quien mande SMS, también mientras se entra solo con invitación. |
| `POST /acceso/codigos` con `celular` | Al invitado le llega el SMS. A quien no está invitado se le responde igual y no se le envía nada. |
| El código de ingreso | Ya no exige la autorización de datos guardada antes: la persona la da al crear la cuenta. Los avisos sí la exigen. |

Quien entró con su correo y confirma su celular en «Mi cuenta» puede entrar con los dos, con la misma invitación.

## 29/12/2026 · El informe de derechos girados se puede bajar (P)

Aditivo, sin migración. `GET /admin/finanzas/derechos.{formato}` acepta `segmento=girados`, igual que la lista en
pantalla. Antes la descarga de esa pestaña fallaba.

## 29/12/2026 · Todas las cuentas registradas (P)

Aditivo, sin migración. El panel ya lo usa en Perfiles, «Todos».

| Ruta | Qué cambia |
| --- | --- |
| `GET /admin/cuentas` | Nueva (`perfiles.ver`). Todas las cuentas de la gente, la más nueva primero, aunque no hayan terminado su registro. Filtra con `tipo` (`todos`, `rifadores`, `compradores`, `sin_terminar`) y busca con `q`. Correo y celular enmascarados. No trae al equipo ni las cuentas eliminadas. |
| `GET /admin/rifas` | Cada fila trae `creada_en`: el panel la usa en la pestaña «Sin enviar». |

## 29/12/2026 · Las fotos y los videos no dicen dónde se tomaron (todas las apps)

Sin migración. Ninguna app tuvo que cambiar.

- Las fotos que ve la gente salen sin los datos de la cámara también cuando no se pide `ancho`: antes iba la original, ahora la de 1600. La original sigue en `GET /archivos/{referencia}/contenido`, para su dueño y el panel.
- Al subir un video se le borran las coordenadas. Pesa y se ve igual.
- Una misma dirección puede pedir máximo 60 códigos por mensaje de texto al día, sumando todos los números (`MUCHOS_CODIGOS_HOY`).

## 29/12/2026 · Leer el serial de su foto y proponer la ciudad (RM, RW)

Aditivo, sin migración. Las dos apps ya lo usan. Son ayudas: nada depende de que salgan.

| Ruta | Qué cambia |
| --- | --- |
| `POST /rifador/rifas/{codigo}/serial/lectura` | Nueva. Lee el IMEI, el chasis o el número de serie de la foto ya subida y, si va `factura_ref`, dice si es el de la factura. No guarda nada. Una foto que no se lee no es un error: `serial` llega null. |
| `GET /rifador/perfil-publico/ciudad-sugerida` | Nueva. La ciudad donde se expidió la cédula que ya envió, para proponerla. No la guarda. |

## 29/12/2026 · Retomar la verificación de identidad (RM, RW)

Aditivo. Migración 0068. Las dos apps ya lo usan.

| Ruta | Qué cambia |
| --- | --- |
| `GET /identidad/avance` | Nueva. Las referencias de las fotos que ya sirvieron y faltan por enviar: `frente`, `respaldo` y `selfie` (null en lo que hay que tomar). La selfie, solo durante la hora en que se puede usar. Lo de antes del último envío no cuenta. |

## 29/12/2026 · Menos peticiones y menos peso (CM, CW, RM, RW, P)

Aditivo, sin migración. Las apps ya lo usan.

| Ruta | Qué cambia |
| --- | --- |
| `GET /rifador/rifas` | `con_detalle=true` trae en cada fila `detalle`, lo mismo que `GET /rifador/rifas/{codigo}`. Una petición en vez de una por rifa. |
| `GET /rifador/ventas` | Nueva. Las ventas y las tres últimas compras de cada rifa que está en venta. |
| Las fotos públicas y las de los mensajes | `ancho` (320, 800 o 1600) pide la foto reducida en WebP. Sin él llega la original. |
| `GET /archivos/{referencia}/contenido` y los videos | Admiten `Range`. Con `enlace=true`, si el almacén puede, responden 307 a una dirección firmada que vence en 15 minutos. |
| Premios de un combo en las listas | `portada_url` es nuevo en cada premio. |
| `GET /rifas/{codigo}/numeros/eventos` | 503 `MUCHAS_PERSONAS_MIRANDO` cuando este servidor ya tiene el máximo conectado: la app pregunta cada 15 segundos. |
| Asistente | 503 `ASISTENTE_OCUPADO` cuando ya atiende el máximo a la vez: se puede repetir en unos segundos. |
| `POST /acceso/codigos` | 429 `MUCHOS_CODIGOS_HOY` al pasar el máximo del día para ese correo o celular. |
| Cualquier 429 `DEMASIADOS_INTENTOS` | `detalles.segundos` dice cuánto falta. |
| Todas las que responden JSON o CSV | Salen comprimidas (gzip) si quien pide lo acepta. No cambian los eventos en vivo, los videos ni `/acceso`. |
| `GET /rifas` sin sesión | La misma lista sirve hasta 3 segundos (`CLOVER_CATALOGO_SEGUNDOS`). Al apartar un número siempre se confirma en la base. |
| Cualquier texto de más de 10.000 caracteres | 422 `TEXTO_MUY_LARGO`, aunque el campo no diga su propio máximo. |
| `POST /videos/vistas` | Nueva. Hasta 20 videos vistos en una petición, en el orden en que los vio. Responde `registradas` y `propuesta`. La de un solo video sigue igual. |
| `POST /acceso/sesiones` y `DELETE /acceso/sesiones/actual` | Con la cabecera `X-Clover-App: compradores` o `rifadores` la sesión va en una cookie que la página no puede leer y `token` llega vacío. Las dos webs la usan; las apps del celular y el panel siguen con `Authorization`. La cookie sin esa cabecera no vale. |

## 29/12/2026 · El video del premio se ve en la rifa y en la revisión (CM, CW, P)

Aditivo, sin migración. Al enviar la rifa, el trabajo `convertir_videos` hace una copia que sirve en cualquier celular y
sin el lugar donde se grabó. El original no cambia: `video` sigue siendo lo que subió el rifador.

| Ruta | Qué cambia |
| --- | --- |
| `GET /rifas/{codigo}` | `video_premio` es nuevo: `url`, `portada_url` y `duracion_segundos`. Es null si no hay video o si todavía se prepara. |
| `GET /rifas/{codigo}/video` y `/video/portada` | Nuevas, sin sesión, solo de una rifa publicada. El video admite `Range`. |
| `GET /admin/rifas/{codigo}` | `premio.video_revision` es nuevo: `estado` (`preparando`, `listo` o `no_se_pudo`), `archivo`, `portada` y `duracion_segundos`. |

## 29/12/2026 · Lo que quedaba suelto: Mux, regalos en el canal y reporte previo (CM, CW, RM, RW, P)

Aditivo, sin migración. Las apps no tienen que cambiar nada.

| Ruta | Qué cambia |
| --- | --- |
| `POST …/transmisiones/{codigo}/senales` y `/claves` | 409 `VIDEO_RECHAZADO` cuando Mux dice que no (plan, llaves u otra cosa): el mensaje dice qué revisar y repetir no sirve. 503 `VIDEO_NO_DISPONIBLE` queda para cuando no responde. |
| `POST /rifador/regalos/{codigo}/ganadores/{id}/prueba` | `mostrar_en_canal` ya hace algo: al recibirse el regalo, Clover publica en el canal un `dato_clover` «Regalo entregado» con el alias y qué fue. El comprobante no se publica: trae cuentas y nombres. |
| `POST /admin/rifas/{codigo}/cierre-ventas` y `/reporte-previo` | Si el operador no responde, el reporte previo se vuelve a mandar solo hasta que lo reciba, con la misma referencia. El botón del panel sigue sirviendo para mandarlo ya. |

## 29/12/2026 · El sorteo en vivo con video de verdad (CM, CW, P)

Aditivo. Migración 0067. Solo cambia algo si el servidor tiene `CLOVER_TRN_TRANSMISION=mux`.

| Ruta | Qué hace |
| --- | --- |
| `GET /rifas/{codigo}/sorteo-en-vivo` | `transmision.video` es nuevo: la dirección HLS de la señal al aire. Cambia si se pasa a la otra señal y es null si no hay video. `transmision.grabacion` aparece cuando el archivo ya quedó guardado con su huella, no apenas termina. |
| `POST /rifas/{codigo}/sorteo-en-vivo/presencia` | El reproductor avisa cada 30 segundos que sigue abierto: `sesion` al azar, `destino` y `dispositivo`. Responde 204 siempre. Si falla no se le dice a nadie. |
| `GET /admin/transparencia/transmisiones/{codigo}` | `conexion` es nuevo (null sin video de verdad): `creadas`, `sin_probar`, `minutos_maximo` y `redes_sin_conectar`. Cada señal trae `recibe` y cada destino puede estar `sin_conectar`. `grabacion.estado`: `procesando`, `lista` o `sin_grabacion`. |
| `POST /admin/transparencia/transmisiones/{codigo}/senales` | Crea las dos señales. Lo que ya existe no se repite. 409 `SENALES_YA_CREADAS`. |
| `POST /admin/transparencia/transmisiones/{codigo}/claves` | Servidor y clave de cada señal, para el programa que transmite. Queda en la bitácora. |
| `PUT …/prueba` y `POST …/inicio` | 409 `SENAL_SIN_PROBAR` y `SIN_VIDEO` si todavía no llega video. |
| `POST /transmisiones/avisos/mux` | Solo para Mux: exige su firma. |

## 29/12/2026 · La ciudad aproximada, sin preguntar (CW)

Aditivo, sin migración.

| Ruta | Qué hace |
| --- | --- |
| `GET /municipios/cercano` | Municipio aproximado de la conexión. Lo anota CloudFront; no se guarda. Sin ese dato (por ejemplo en el computador) `municipio` es null y `metodo` es `sin_datos`. Sirve para ordenar las rifas; para comprar sigue contando la ubicación que se confirma al pagar. |

La web de compradores ya no pregunta idioma, país ni ciudad al entrar: usa el idioma del navegador y esta ciudad.

## 29/12/2026 · Probar otros pesos de Descubrir con el 5 % de las personas (P)

Aditivo. Migración 0066. Las apps de compradores no cambian: el orden y `regla` llegan ya con los pesos de cada persona.

| Ruta | Qué hace |
| --- | --- |
| `GET /admin/descubrir` | Agrega `para_probar` (`parte_pb`, `dias`) y `prueba`: la que está en curso o, si no hay, la última; null si nunca hubo. Trae `estado`, `pesos`, `pesos_de_hoy`, `personas` de cada lado y `medidas` con `hoy_pb`, `prueba_pb` y `lectura` (`mejor`, `peor`, `igual`, `faltan_datos`). |
| `POST /admin/descubrir/prueba` | Mismo cuerpo que `/pesos`. Deja un pedido `descubrir.probar_pesos`; al aprobarlo otra persona, empieza. 409 `PRUEBA_EN_CURSO` si ya hay una. |
| `POST /admin/descubrir/prueba/fin` | La termina ya, sin segunda persona: vuelven los pesos aprobados. Responde las cifras. 409 `SIN_PRUEBA_EN_CURSO`. |

## 29/12/2026 · La prueba de entrega de un regalo se lee de verdad (RM, RW, P)

Aditivo, sin migración. Aplica a `POST /rifador/regalos/{codigo}/ganadores/{id}/lectura` y `/prueba`. La lee nuestro servidor.

| Qué cambia | Qué hacer |
| --- | --- |
| `chequeos` puede traer dos códigos más: `destino` (en dinero, si llegó a la cuenta de quien ganó; en un producto, si la guía va a su ciudad) y `hecha` (solo si el envío está programado, pendiente o rechazado). | Ya se muestran: cada chequeo trae su texto. |
| `lectura.dia` (AAAA-MM-DD) y `lectura.referencia` son nuevos. `lectura.fecha` es null si el comprobante no dice la hora. | — |
| Un video, una foto sin guía o algo que no se alcanza a leer: `lectura` es null, no coincide y lo mira una persona. | — |
| La misma referencia de pago en otro regalo cuenta como repetida, aunque la imagen sea otra. | — |

## 29/12/2026 · Un cupo de archivos por persona (CM, CW, RM, RW, P)

Todo es aditivo, sin migración. Parámetro `archivos_cupo_mb` (5000), que se cambia en Configuración.

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `POST /archivos` responde 409 `CUPO_DE_ARCHIVOS_LLENO` si con ese archivo la persona pasa su cupo. Lo borrado no cuenta. Al equipo del panel no le aplica. | CM, CW, RM, RW | Mostrar el mensaje. |
| `DELETE /archivos/{referencia}` responde 409 `ARCHIVO_EN_USO` también con un certificado del rifador o un video enviado. | RM, RW | — |

## 29/12/2026 · Los videos se convierten antes de publicarse (RM, RW, P)

Todo es aditivo, sin migración. Variable `CLOVER_SOCIAL_VIDEO` (`propio` por defecto).

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `POST /rifador/videos` mide el archivo: la duración y el tamaño que valen son los del video, no los que manda la app. Si no se puede leer responde 422 `VIDEO_INVALIDO`. | RM, RW | Mostrar el mensaje. |
| Cada video queda en MP4 vertical de hasta 720 × 1280, derecho, con color normal y sin el lugar donde se grabó. Tarda más o menos un minuto. Si no traía portada, sale una del segundo elegido. | — | — |
| El detalle del panel suma `preparacion`: `pendiente`, `lista`, `fallida` o `ninguna`. Mientras no esté lista, `puede_aprobar` es falso y `aviso` dice por qué. | P | Pintar el aviso como llega. |
| Aprobar antes de tiempo responde 409 `VIDEO_EN_PREPARACION`; si no se pudo convertir, 409 `VIDEO_NO_PREPARADO`. | P | Mostrar el mensaje. |
| El asistente ya no inventa lo que dice un video: pide que se lo escriban. | RM, RW | — |

## 29/12/2026 · La factura del premio se lee de verdad (RM, RW, P)

Todo es aditivo. Migración `0065`. El servidor abre el PDF o la foto en Python, sin mandarlo a nadie.

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `POST /rifador/rifas/{codigo}/factura/lectura` con `{archivo_ref, premio_id?, serial?}` devuelve `{lectura}`: número, fecha, vendedor, total, serial, motor, enlace a la DIAN y qué coincide. `null` si no se pudo leer. No guarda nada. | RM, RW | Llamarla al subir la factura y decir qué coincide. |
| Si el archivo no es una factura responde 422 `CERTIFICADO_NO_SIRVE`; si es de otra persona, 422 `FACTURA_A_NOMBRE_DE_OTRO`. También al guardarla en la rifa o en un premio del combo. | RM, RW | Mostrar el mensaje en la tarjeta de la factura y pedir otra. |
| Cada factura guardada trae `lectura`. Se vuelve a comparar si cambian el premio, su valor, el serial o el titular. | RM, RW, P | Pintar lo que coincide; en el panel, lo que dice la factura. |
| Las reglas del chequeo suman `por_confirmar`: no se alcanzó a leer y lo mira una persona. | P | «Por confirmar» en vez de «Cumple». |
| El asistente ya no inventa los datos de una factura: usa la misma lectura y, si no pudo, lo dice. | RM, RW | — |

## 29/12/2026 · Semáforo a la vista, identidad repetida y salto al premio (CM, CW, P)

Todo es aditivo. Migración `0064`. Variable `CLOVER_ANALISIS` (`propio` por defecto).

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| El semáforo de videos, fotos y papeles usa lo que de verdad reconoce el servidor. Lo que nadie mide (voz, menores, violencia, promesas, si un papel es auténtico) queda siempre para una persona. | P | — |
| `revision_automatica` viene en cada fila de `GET /admin/videos` y de la lista de verificaciones. Los casos que llegaron antes también reciben su color. | P | Pintar la luz en la lista; `null` es «Sin revisar». |
| El detalle de una verificación suma `repetidas`: con qué cuentas coincide, en qué (`documento`, `cara`, `cuenta_bancaria`) y las fotos para comparar. Del documento solo salen los últimos cuatro. | P | «Coincide con otra cuenta» y el comparador. |
| Aprobar recibe `personas_distintas`. Si la cara se parece a la de otra cuenta y no viene, con su nota, responde 422 `IDENTIDAD_REPETIDA`. La pareja queda anotada y no se vuelve a avisar. | P | Una casilla al aprobar. |
| Aprobar una cédula ya verificada en otra cuenta responde 409 `CEDULA_YA_VERIFICADA`. Una cuenta bloqueada no cuenta. | P | Mostrar el mensaje. |
| Motivos nuevos de rechazo: `persona_con_otra_cuenta` y `suplantacion`. No dejan otro intento; el segundo abre una alerta con las dos cuentas. | P, RM, RW | Pintar el texto como llega. |
| Cada video de `GET /descubrir` suma `premios_en_video [{premio_id, desde, hasta}]`, solo de los premios que se sabe cuándo salen. | CM, CW | Tocar un premio lleva el video a `desde`. |
| `POST /videos/{codigo}/vistas` recibe `premio_id`: el premio al que saltó. La vista cuenta solo para ese. | CM, CW | Mandarlo si saltó. |

## 28/12/2026 · Descubrir: orden, intereses y qué sale en cada video (CM, CW, P)

Todo es aditivo. Migraciones `0060` a `0063`.

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `POST /videos/{codigo}/vistas` recibe `salida` (`deslizo`, `otra`): pasar un video en menos de 3 segundos baja un poco ese tema. Puede responder `propuesta {categoria, nombre, texto}`. | CM, CW | Llamarlo una vez al salir de cada video, con el segundo más lejano que se vio. |
| `POST /videos/{codigo}/compartidos`. | CM, CW | Llamarlo cuando de verdad se compartió. |
| `GET /descubrir` ya no esconde lo visto: va después de lo nuevo. Suma `intereses` (hasta 10 códigos) para quien no tiene cuenta. | CM, CW | Pedir otra página cuando falten pocos videos, con los mismos `intereses`, y no reordenar. |
| `puntaje_partes` suma `siguiendo`: los pesos son 35, 15, 15, 15, 10 y 10. | P | Seis pesos en «Orden de Descubrir». |
| `POST /cuenta/gustos/propuestas/{categoria}` con `{respuesta: si, no, ignorada}`. | CM, CW | Los botones de la propuesta; `ignorada` al cerrarla. |
| `GET /cuenta/gustos`: cada categoría suma `detalles [{tipo, codigo, nombre}]` y la respuesta suma `contenidos`. `DELETE /cuenta/gustos/detalles/{tipo}/{codigo}` quita uno. | CM, CW | Mostrarlos en «Lo que te gusta», cada uno con cómo quitarlo. |
| `GET` y `PUT /admin/videos/{codigo}/premios`: producto, marca y tipo de video, de dónde salieron, lo sugerido y las opciones. Lo que diga una persona no se vuelve a tocar. `premios` puede ir vacío si solo cambia `formato`; vacío del todo: 422 `NADA_QUE_GUARDAR`. | P | Revisarlos junto a los segundos. |

El reconocedor corre en el servidor (`social_contenido/vision/`): ningún video sale a otro servicio.

## 28/12/2026 · Moneda y textos de otros países (RM, RW, P)

Migración `0059`. Colombia sigue igual y ningún otro país se abrió.

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| Los textos del servidor, los avisos y los PDF de una rifa van en la moneda de esa rifa. Los totales de varias rifas, los regalos y los topes de Clover siguen en pesos colombianos. | Todas | Pintar el texto como llega. |
| `GET /rifador/perfil` y `GET /rifador/inicio` suman `moneda`: la del país de la cuenta. | RM, RW | Ya está: el repositorio la fija y `formatearPesos` la usa («MXN 1.500»). |
| `GET /admin/rifas/{codigo}` y las rifas de finanzas y entregas suman `moneda`. | P | Escribir con `pesos(valor, moneda)`. |
| `GET /admin/configuracion`: cada país suma `que_falta [{clave, texto, listo}]`. Abrir uno sin sus textos responde 409 `PAIS_SIN_TEXTOS`. | P | Mostrarlo en Países. |
| `GET` y `POST /admin/configuracion/paises/{codigo}/textos` y `POST …/textos/{texto_id}/revision`: cargar un texto legal y anotar quién lo revisó. Quien lo cargó no lo revisa (409 `MISMA_PERSONA`). | P | Pestaña Países. |
| La política de datos dice que la cara de quien rifa se compara con la de otros perfiles y se borra a los 90 días (versión del 28/12/2026). | — | Falta que la revise un abogado. |

## 28/12/2026 · Quién autoriza cada rifa, cara repetida y revisión encendida (RM, RW, P)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `GET /rifador/rifas/{codigo}`, `GET /admin/rifas/{codigo}` y cada fila de `GET /admin/tramites` suman `autoriza {clave, nombre, texto}`: a quién le corresponde autorizar la rifa según dónde se vende (Decreto 1068 de 2015, art. 2.7.3.3). `clave`: `alcaldia`, `loteria_bogota`, `sociedad_departamental` o `coljuegos`. `null` en «Verificada por Clover». Queda escrita al enviarla y sigue al lugar de venta hasta que se publica. | RM, RW, P | Mostrar `texto` dentro de una frase y `nombre` solo. Ya no hay que calcularla. |
| La autoridad va en lo que se radica (`solicitud.autoridad`) y en el PDF de la solicitud. | P | — |
| El semáforo de una verificación puede traer la razón `rostro_unico` en rojo: la cara se parece a la de otro perfil. No rechaza: la mira una persona. | P | Ya se pinta con las demás razones. |
| La revisión automática nace encendida. Una rifa en verde queda «lista para aprobar» y la aprueba una persona. | P | — |

## 28/12/2026 · Listo para conectar pasarela, banco y mensajes (RM, RW, P)

Todo es aditivo. Migraciones `dinero_entrega_0011`, `0055` y `dinero_entrega_0012`.

- `POST /pasarela/notificaciones` recibe todos los avisos de la pasarela: pagos, devoluciones y contracargos. `/dinero/avisos/pasarela` sigue igual.
- Abrir un pago puede responder 503 `PASARELA_NO_RESPONDE` (volver a intentar) o 409 `PAGO_NO_ABIERTO`. En producción sin pasarela real sigue el 503
  `PASARELA_NO_CONFIGURADA`.
- Banco (P): si el banco dice que pagó otro valor, el desembolso no se da por hecho. Sale en `GET /admin/finanzas/pagos-por-revisar` con motivo
  `banco_otro_valor` y cuenta en `pagos_por_revisar` del resumen. El aviso del banco debe traer `valor` si dice «pagada» (400 `AVISO_INVALIDO`).
- Cuenta bancaria (RM, RW, P): el número completo se guarda cifrado y nunca sale por la API. Las cuentas de antes no lo tienen: aparecen devueltas con motivo
  `sin_numero` y hay que registrarlas otra vez. Errores nuevos: 409 `CUENTA_SIN_NUMERO` y 503 `BOVEDA_NO_ABRE`.
- Contracargos (P): el detalle agrega `respuesta_llega_al_banco` (hay pasarela real que la entregue) y, en `respuesta`, `envio` (`guardada`, `por_enviar`,
  `enviada`, `rechazada`) y `enviada_en`. `revision` puede ser `respuesta_sin_enviar`. Mostrar el `mensaje` del servidor: no siempre se envió al banco.

## 28/12/2026 · Preparar el servidor para uso real (P)

Todo es aditivo. Migraciones `0052` a `0054` y `dinero_entrega_0010`.

- `GET /admin/finanzas/conciliacion/{codigo}` agrega `costo_pasarela` `{valor, estimado}`. Con `estimado: false` es el costo que reportó la pasarela;
  con `true`, algún cobro no lo trajo y esa parte se calculó con `pasarela_pb`. Si el costo real llega después de conciliar, `acciones.conciliar`
  vuelve a ser `true`: al conciliar otra vez se asienta solo la diferencia. A quien rifa se le descuenta el porcentaje que aceptó.
- Si el operador no contesta al confirmar o corregir un resultado, la respuesta es la de siempre y el `mensaje` lo dice. El servidor le insiste solo.
- 503 `SERVICIO_OCUPADO`: el límite de consultas no se pudo revisar. Volver a intentar en unos segundos.
- Solo ensayo: `/ensayo/banco/…`, `/ensayo/pasarela/devoluciones/…`, `/ensayo/pasarela/contracargos…` y `/ensayo/pasarela/corte` piden `finanzas.pedir`
  (403 `SIN_PERMISO`). `/ensayo/pasarela/{referencia}/resultado` sigue igual: lo usa quien compra.

## 28/12/2026 · Dinero: devoluciones, contracargos, pagos y conciliación (CM, CW, RM, RW, P)

Todo es aditivo. Migraciones `0051` y `dinero_entrega_0005` a `dinero_entrega_0009`.

- Reservar (CM, CW): 422 `LIMITE_NUMEROS`, 409 `DEMASIADOS_APARTADOS` (ya tiene muchos números apartados sin pagar) y 429 `DEMASIADAS_CONSULTAS`. Los
  topes son parámetros: `apartados_max_persona`, `apartados_max_sin_sesion`, `apartados_max_direccion_pb`, `compras_por_minuto_cuenta` y
  `compras_por_minuto_direccion`.
- Contracargos (P): traen `alcance`, `boletos` y `revision` (`ya_devuelto`, `parcial_sin_numero`, `devolucion_incompleta` o `null`). `boleto` va en `null` si el
  banco reclama toda la compra o no dijo cuál: usar `boletos`. `POST /admin/finanzas/contracargos/{codigo}/revision` `{nota}` deja constancia; no mueve
  dinero. Lista con `?estado=por_revisar`.
- `GET /admin/finanzas/pagos-por-revisar` (P): pagos que la pasarela no confirmó en el plazo o que llegaron en otra moneda.
- `GET /admin/finanzas/deudas-rifadores?pendientes=true` (P): lo que se devolvió después de pagarle al rifador, o lo que su pago no alcanzó a cubrir. Se
  descuenta solo de su próximo pago. El detalle del desembolso trae `liquidacion.saldos_de_otras_rifas`; en `GET /rifador/rifas/{codigo}/desembolso` sale en
  `descuentos`.
- `GET /admin/finanzas/resumen` (P) agrega `pagos_por_revisar`, `ordenes_sin_salir` y `deudas_rifadores` `{cantidad, saldo}`.
- El detalle del desembolso (P) agrega `orden`: si la orden ya salió al banco, sus intentos y su referencia. La orden se guarda antes de enviarse.
- Conciliación (P): tipo de partida nuevo `valor_distinto` (la pasarela cobró otro valor por el mismo pago).

## 28/12/2026 · Los certificados se leen de verdad (RM, RW, P)

- `POST /rifador/cuenta-bancaria/certificacion` `{certificacion_ref}` lee la certificación bancaria apenas se sube y devuelve lo que dice (`banco`, `tipo`, `numero`,
  `expedida`; lo que no se leyó con seguridad va en `null`) para llenar el formulario. Al guardar la cuenta se compara con lo escrito: 422
  `TITULAR_NO_COINCIDE`, `BANCO_NO_COINCIDE`, `TIPO_NO_COINCIDE` y similares.
- El certificado de Cámara de Comercio se compara con la razón social, el NIT y el representante. Solo PDF, hasta 10 MB; sirve escaneado.
- Panel: las cuentas, los perfiles y las renovaciones traen `lectura`, dato por dato: coincide, no coincide o no se leyó. Migración `0050`.
- Leer el papel no prueba que sea auténtico: no se consulta al banco ni a la Cámara.

## 28/12/2026 · El alias es un nombre (CM, CW)

- `alias` acepta espacios, mayúsculas y tildes («Valeria Peñalosa»). Migración `0049`.

## 28/12/2026 · Preguntas frecuentes (CM, CW, RM, RW)

- `GET /ayuda/preguntas?app=compradores|rifadores` (sin sesión) → `{secciones: [{titulo, preguntas: [{clave, pregunta, respuesta}]}]}`. Los plazos y
  porcentajes salen de los parámetros: si cambia una regla, cambia la respuesta. Solo en español.

## 28/12/2026 · Renovar el certificado de Cámara de Comercio (RM, RW, P)

- `POST /rifador/documentos/certificado` `{archivo_ref}` (de `POST /archivos`, propósito `certificado_camara`). El vigente sigue valiendo hasta que se apruebe
  el nuevo. Cada documento de `GET /rifador/documentos` trae `renovacion` (`en_revision` o `devuelta`, con el motivo) o `null`.
- Panel: `GET /admin/certificados?estado=` y `POST /admin/certificados/{id}/decision` `{decision: aprobar|devolver, motivo_codigo, motivo_detalle}`. Motivos: lista
  `devolver_certificado`. Los avisos abren la pantalla nueva `mis_documentos`. Migración `0048`.

## 28/12/2026 · Qué premios de un combo salen en un video (RM, RW, P)

- `POST /rifador/videos` acepta `premios: [id]` (opcional). `GET /admin/videos/{codigo}/premios` dice por cada premio `dice_el_rifador`. Un premio de otra rifa: 404
  `PREMIO_NO_ENCONTRADO`. Migración `0047`.

## 28/12/2026 · Respuesta sugerida a una pregunta pública (RM, RW)

- `POST /asistente/preguntas/{codigo}/sugerencia` → `{sugerencia}` o `null`. Es para editarla y enviarla: nunca se publica sola.

## 28/12/2026 · Quién compró un número (RM, RW)

- `GET /rifador/rifas/{codigo}/numeros/{numero}` → `{numero, texto, estado, alias, comprado_en}`. Nunca trae nombre, documento ni contacto.

## 28/12/2026 · El número ganador se escribe como en el boleto (todas)

- En las rutas del sorteo con número al azar y en `loteria` de `GET /rifas/{codigo}/sorteo-en-vivo`, `numero_ganador` y `tus_boletos` llevan el ancho del
  boleto: `0427`, no `427`. Antes no coincidían y a quien ganaba le salía que perdió. Lo sellado (huellas, lista de vendidos, acta) no cambia.
- `ultimas_cifras` sigue con las cifras justas de la regla (`427`): no sirve para comparar con un boleto.

## 28/12/2026 · Cuántas compras y desde dónde (RM, RW)

- `GET /rifador/rifas/{codigo}/ventas` trae `compras` y `por_departamento: [{nombre, boletos}]`. Un departamento solo se nombra desde 3 compradores;
  el resto va en «Otros o sin dato». Con muy pocos compradores la lista llega vacía y la sección no se muestra.

## 28/12/2026 · Con el pago en curso, los números siguen apartados (CM, CW)

Sin campos nuevos.

- `POST /reservas/{id}/pagos` alarga `expira_en`: desde ahí quedan al menos 20 minutos para que responda la pasarela (PSE puede tardar). Si
  responde después, el pago queda por devolver, como antes.
- `GET /reservas/{id}/resultado`: si el tiempo se acabó sin respuesta de la pasarela, el texto ya no dice «No se hizo ningún cobro» sino «Si
  llega a hacerse el cobro, te devolvemos todo», y trae el enlace para abrir un reclamo.
- Un pago rechazado libera los números, también en el Asistente: hay que ofrecer volver a reservar, no volver a pagar.
- `rechazaEnPrueba` y `DATO_QUE_RECHAZA` (`@clover/datos-compradores`): datos con los que la pasarela simulada rechaza, los mismos de Wompi.

## 28/12/2026 · Quien revisa una identidad ve las fotos de verdad (P)

Aditivo. Migración `0046`.

- `GET /admin/verificaciones/{id}` trae `imagenes: [{codigo, estado, referencia, tomada}]`, con `codigo` = `cedula_frente`, `cedula_reverso` o
  `selfie`. `estado`: `disponible` (se abre en `/archivos/{referencia}/contenido` y queda en la bitácora), `borrada` (pasó el plazo), `sin_foto`
  (videollamada, o no la mandó) o `reservada` (existe, pero el rol no revisa identidades o la verificación es la propia: llega sin referencia).
- `GET /admin/entregas/{codigo}` trae lo mismo en `ganador_datos.imagenes`; vacía si no hay verificación o se hace en persona.
- `revision_automatica.puntajes: [{clave, valor_pb, minimo_pb}]` · lo que se midió, también lo que cumplió.
- `POST /admin/entregas/{codigo}/verificacion/decision` responde 403 si quien decide es quien ganó.
- `DELETE /archivos/{ref}` responde 409 `ARCHIVO_EN_USO` si la foto ya va en una verificación enviada.
- **Borrado:** las fotos del alta de rifadores se borran del almacén a los 90 días de enviadas si ya se decidieron, y las que nadie envió,
  también. Las de quien gana, `identidad_ganador_retencion_meses` después de cerrar la entrega.

## 28/12/2026 · La cédula se lee de verdad y el rostro se compara (CM, CW, RM, RW)

Aditivo. Migraciones `0045` y `identidad_0001`. Variables `CLOVER_LECTOR_DOCUMENTO` y `CLOVER_IDENTIDAD` (`propio` por defecto).

- `POST /identidad/documento/lado {archivo, lado: frente|respaldo}` · revisa un lado apenas se toma. Si no sirve: 422 `DOCUMENTO_NO_SIRVE` con
  `detalles: {motivo, titulo, lado}` y la foto se borra. El mensaje empieza por el título y sigue con qué hacer. Motivos: `no_es_cedula`,
  `otro_documento`, `lado_equivocado`, `borrosa`, `oscura`, `reflejo`, `incompleta`, `fotocopia`, `sin_foto`, `lados_distintos`, `vencida`,
  `falta_respaldo`. Sirve con `documento_registro` y con `identidad`.
- `POST /cuenta/jugador/lecturas` lee de verdad: pide **los dos lados** y responde el mismo 422. Ya no inventa datos; lo que no se alcanza a
  leer llega con `fuente: no_leido`.
- `POST /identidad/rostro {biometria_autorizada: true}` · empieza la prueba de vida y devuelve los pasos en un orden al azar: `frente`,
  `izquierda`, `derecha`, `cerca`. Hay 5 minutos para hacerla.
- `POST /identidad/rostro/{id}/pasos {paso, archivo}` · una foto por paso (`proposito=identidad`, **sin espejo**). Si no se ve lo que se pidió:
  422 `ROSTRO_NO_SIRVE` con `{motivo, titulo, paso, reinicia}`; con `reinicia: true` toca empezar otra. Al terminar llega `selfie_ref`: esa es la
  selfie que se manda en `POST /premios/{boleto_id}/verificacion` y en `POST /rifador/verificacion`. Sirve por 60 minutos.
- `POST /premios/{boleto_id}/verificacion` tras un rechazo: se mandan solo las fotos por repetir y las demás se toman del envío anterior.
  `verificacion.rechazo.fotos_a_repetir` dice cuáles (`cedula_frente`, `cedula_reverso`, `selfie`).

## 26/12/2026 · Los avisos de rifas nuevas vienen encendidos (CM, CW)

Sin rutas nuevas ni migración. En `GET /usuarios/yo/notificaciones`, `novedades_rifas`, `seguidos` y `correo` valen `true` mientras la persona
no los haya tocado. Lo que alguien ya apagó sigue apagado, y la pausa y la autoexclusión los callan igual que antes. El correo de rifas nuevas
dice al pie dónde apagarlo.

## 26/12/2026 · Guardar una rifa aunque no tenga video (CM, CW)

Aditivo. Migración `0044`: `soc_rifas_guardadas`, que empieza con lo que ya se había guardado desde los videos.

- `PUT|DELETE /rifas/{codigo}/guardada` · guarda o quita una rifa. Repetirlo no es un error.
- `GET /cuenta/rifas-guardadas` · `{"items": ["RF-00142", …]}`, para pintar el botón en el catálogo y en la ficha.
- En Descubrir, `guardado` ahora es de la rifa: guardada desde el catálogo, también sale guardada en su video.
- **Sin cuenta:** estas rutas siguen pidiendo sesión. Las apps dejan en el equipo lo que la persona sigue, guarda y le gusta, y lo
  mandan al ingresar (`conInvitado`, en `packages/datos-compradores/src/logica/invitado.ts`).

## 26/12/2026 · Qué valores acepta cada regla de Tu control (P)

Aditivo. `GET /admin/configuracion`: cada `parametros[]` suma `rango: {cuantos, desde, hasta} | null`. Solo lo traen las reglas `juego_*` con números;
en las demás es `null`. `POST /admin/juego/pedidos/{id}/codigo` responde 422 `SIN_DESTINO_PARA_CODIGO` con un texto para el equipo.

## 26/12/2026 · Un solo premio mínimo (RM, RW, CM, CW, P)

Migración `0043`. **No es aditivo:** el parámetro `verificada_premio_minimo_pb` ya no existe.

- `premio_minimo_pb` rige para **todas** las rifas y vale 3000 (30 %). Su `fuente` pasa de `ley` a `supuesto`: se cambia desde el panel, con dos
  personas y sin pedir una norma.
- Las rifas ya enviadas conservan el mínimo con el que se enviaron.
- El texto legal de rifadores ya no habla de dos mínimos.

## 26/12/2026 · Límites de gasto, pausa y autoexclusión (CM, CW, P)

Migraciones `0042` y `juego_responsable_0001`. Aditivo. En una base que ya existe: `python -m scripts.migrar`.

- `GET /cuenta/control` · todo «Tu control»: estado (`libre`, `pausa`, `autoexclusion`), gasto, límites, opciones y línea de ayuda. Toda cuenta
  empieza **sin límites**. Cada acción responde lo mismo, ya actualizado.
- `PUT|DELETE /cuenta/control/limites/{dia|semana|mes}` y `POST|DELETE …/cambio(/confirmacion)`. Bajar rige de una vez; subir o quitar espera
  7 días y se confirma. `POST /cuenta/control/pausa`, `…/autoexclusion/codigo`, `…/autoexclusion`, `…/regreso(/codigo|/confirmacion)`.
- `GET /cuenta/control/actividad?mes=2026-12` · en qué ha gastado. `GET /cuenta/control/constancia.pdf`.
- **Moneda por país:** `moneda` es la del país de la cuenta. Límites, gasto y valores rápidos van en ella, con montos propios de cada país: no son
  pesos convertidos. La línea de ayuda también cambia. Muestren siempre `moneda` y `linea_ayuda`; no escriban «$» ni «106» a mano.
- Al comprar: 409 `LIMITE_DE_GASTO` (`detalles.titulo`, `alcanzan`, `queda`, `renueva_texto`), 409 `FALTA_LIMITE_EN_MONEDA` (cambió de país y su
  límite está en otra moneda), 403 `CUENTA_EN_PAUSA`, `CUENTA_AUTOEXCLUIDA` y `VERIFICACION_PEDIDA`.
- `GET /rifas` trae `oculto` (`motivo`, `hasta`, `titulo`, `texto`) cuando la persona está en pausa o autoexcluida: la lista llega vacía. Una rifa en
  la que tiene boletos se puede leer; las demás responden 403 `RIFAS_OCULTAS`.
- Asistente: en un mensaje de juego problemático las opciones traen los destinos `control_pausa` y `control`, además de `pausa`.
- Panel: `/admin/juego/*` (permisos `juego.ver` y `juego.gestionar`: Cumplimiento y Superadministrador). El informe es de un país
  (`?pais=MX`) y solo lleva totales.
- `GET /paises` incluye Estados Unidos, sin abrir.

## 26/12/2026 · Plazo de entrega, IMEI, bancos y compra mínima en venta (RM, RW)

Sin migración. Aditivo, salvo lo marcado con ⚠.

- `PUT /rifador/rifas/{codigo}/compra-minima` · `{cantidad}`. Con la rifa en venta el mínimo solo baja; `1` lo quita. Responde la rifa.
  422 `COMPRA_MINIMA_SOLO_BAJA`; 409 `COMPRA_MINIMA_SIN_VENTA`. Queda en la auditoría.
- `GET /rifador/cuenta-bancaria/bancos` · lista de nombres por orden alfabético. Sale del parámetro `cuenta_bancos`, que hoy tiene
  nombres de muestra: **hay que poner los reales antes de abrir**. En una base que ya existe entra con `python -m scripts.migrar`.
- ⚠ `POST …/evidencias` y `POST …/premios/{id}/evidencias`: si `datos` trae `imei`, tiene que ser válido (422 `IMEI_INVALIDO`). En un
  celular las apps mandan `imei`, no `serial`.
- El compromiso del respaldo (versión `2026-12b`) y el reglamento dicen que el plazo de entrega corre **desde que Clover verifica a quien
  ganó**, que es como ya contaba `vence`. Los compromisos firmados antes conservan su texto.
- Los términos (español, inglés y portugués) dicen lo mismo y suben a la versión `2026-12-26`. Siguen siendo borrador.
- El acta en PDF trae el documento del rifador cuando es quien entrega, aunque su nombre esté escrito sin tildes o en minúsculas.

### Prueba final (CW, CM, RW, RM)

Sin rutas ni campos nuevos.

- `GET /entorno` → `ingreso_celular`: las cuatro apps ya lo respetan. Con el correo real vale `false` y solo se ofrece el correo; antes la
  opción de celular seguía a la vista y no llegaba ningún código. Mientras no haya respuesta también se ofrece solo el correo.
- Los paquetes de datos juntan en una sola petición las lecturas iguales que coinciden en el tiempo. No guardan nada: al llegar la respuesta se
  olvida, y un cambio (POST, PUT, PATCH, DELETE) corta el reparto.
- Asistente del rifador: «Escribe un texto para compartir mi rifa» responde con las cifras del día. Las apps lo ofrecen en rifas ya enviadas,
  donde antes preguntaban qué falta para enviarla.

### Lo que salió al recorrer la app de rifadores (CW, CM, RW, RM, P)

Sin rutas ni campos nuevos.

- `rifas_realizadas` y `premios_entregados` se cuentan con las rifas de verdad en `GET /rifas/{codigo}`, `GET /rifador/perfil` y la revisión
  del panel, igual que ya hacía el perfil público. Antes salían de una columna que nunca subía. La revisión automática usa la misma cuenta
  para saber si una empresa rifa por primera vez.
- Asistente: el guion y el texto de un video sin fecha de sorteo ya no la inventan; la descripción no repite el punto de «S.A.S.»; un texto
  entre comillas se revisa siempre contra todas las reglas, y «quedan pocos», «últimos boletos» y «se acaban» cuentan como presión.
- Respuestas automáticas: un enlace solo ya no se aparta por «pago por fuera de Clover»; hace falta que hable de pagar o que sea un enlace de
  pago. Los datos de contacto ocultos se apartan por «datos personales». Las dos cosas las sigue viendo el rifador.

## 25/12/2026 · Cierre del servidor: giro de derechos, extracto y lo que salió al recorrer las webs

Migración `0039`. Aditivo, salvo lo marcado con ⚠.

### Giro de los derechos al operador (P)

`POST /admin/finanzas/derechos/{codigo}/giro` · `finanzas.pedir` · `{valor, fecha, referencia, soporte_ref, nota}`. No mueve dinero:
registra el giro que ya se hizo en el banco. `soporte_ref` es un archivo con propósito `soporte_giro`. Responde 201 con la aprobación
(`accion: "derechos.registrar_giro"`); la aprueba otra persona con `finanzas.aprobar` en `/admin/aprobaciones/{id}/aprobacion`. Ahí
queda el asiento.

- Va una vez por rifa, después de liquidarla y por todo el saldo (`por_girar`).
- 409: `RIFA_SIN_DERECHOS` (es «Verificada por Clover»), `RIFA_SIN_LIQUIDAR`, `SIN_SALDO_POR_GIRAR`, `GIRO_YA_REGISTRADO`,
  `REFERENCIA_REPETIDA`, `APROBACION_PENDIENTE`, `MISMA_PERSONA`. 422: `VALOR_NO_COINCIDE` (`detalles.por_girar`), `FECHA_INVALIDA`,
  `REFERENCIA_REQUERIDA`, `MONTO_INVALIDO`, `SOPORTE_REQUERIDO`.
- `GET /admin/finanzas/derechos` suma el segmento y el estado `girados`. Cada fila trae `girado_en`, `giro: {valor, girado_en,
  referencia, soporte_ref, soporte} | null` y `giro_pedido: {codigo, en} | null`.
- La ficha de `/fiscalizacion/rifas/{codigo}` suma `girado_operador_en` y el comprobante `giro_operador`, que la autoridad puede abrir.

### Cortes y sorteos (P)

- `GET /admin/finanzas/cortes` · `finanzas.ver` · `desde`, `hasta`, paginado: `{fecha, corte_en, origen, leido_en, leido_por, cobros,
  devoluciones, contracargos, neto, …}`, del más nuevo al más viejo.
- `POST /admin/sorteos/{id}/pedidos-confirmacion` · `sorteos.capturar` o `sorteos.confirmar` · `{responsable, nota}`. Le llega un correo
  a esa persona y queda en la bitácora. No confirma nada ni impide que otra persona confirme. 409: `SORTEO_SIN_COMPARAR`,
  `NO_PUEDE_CONFIRMAR`, `CONFIRMACION_YA_PEDIDA`. El detalle del sorteo suma `pueden_confirmar: [Persona]` y `pedido_confirmacion`.

### Una «Verificada por Clover» no es una autorizada (P)

- La cola, los totales y los reportes de derechos solo traen autorizadas. El desembolso suma `liquidacion.aplica_derechos`: con `false`,
  no mostrar las líneas de derechos.
- La señal de riesgo mira el nivel de cada rifa. «Máximo 2 rifas al mes» cuenta las que se enviaron antes que esa, no todas las del mes.
- ⚠ En `chequeos[]` de un video, una Verificada trae la clave `sello` («El sello coincide»). `autorizacion` sale solo en las autorizadas.

### Extracto de quien rifa (RM, RW)

- Nueva `GET /rifador/extracto?desde&hasta`: `{desde, hasta, resumen: [{clave, texto, valor, valor_texto}], por_rifa: [{codigo, nombre,
  vendido, transferido, guardadas, te_queda, estado, …}], movimientos}`. Son las cifras del PDF y del Excel. Sin movimientos llega en
  ceros, no en 404.
- `resumen` trae siempre, en este orden: `vendido` «Vendido», `transferido` «Te transferimos», `guardadas` «Ventas guardadas» (lo vendido
  que sigue en Clover) y `te_queda` «Te queda después de comisión y pasarela» (el neto). «Guardado en Clover» ya no existe.

### Quien rifa ve el alias (RM, RW)

- ⚠ `GET /rifador/rifas/{codigo}/sorteo` y `…/entrega`: `nombre_publico` es el alias hasta que se verifica la identidad de quien ganó
  («Comprador» si no tiene). `nombre_completo` llega en `null` hasta entonces.
- ⚠ `GET /rifador/rifas/{codigo}/ventas/recientes`: `nombre_publico` es el mismo `alias`. Usar `alias`.

### Correcciones

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `GET /rifador/rifas/{codigo}/ventas` suma `estado` y `estado_visible`, los de ese momento. | RM, RW | Usarlos al refrescar: tras confirmar el sorteo llega `sorteada` · «Sorteada». |
| ⚠ `estado_visible` de `ganador_no_vendido` es «Ganador no vendido», no «Ventas cerradas». | RM, RW, P | Quitar el texto fijo «Ventas cerradas» de ese estado. |
| `GET /rifador/inicio`: `mensajes_sin_leer` trae la cifra de `GET /mensajes/contador`. Es `null` solo si la cuenta no tiene bandeja. | RM, RW | Mostrarla. |
| El registro de respuestas automáticas suma `conversacion_codigo` (`CV-…`). | RM, RW | Enlazar la conversación. |
| Las rondas de regalos suman `programado_en`. Si Clover le puso el nombre («Regalo del 28/12»), cambia con la fecha. | RM, RW | Nada. |
| Las conversaciones suman `creada_en`. `ultimo_mensaje_en` es `null` en un canal sin mensajes. | Todas | Ordenar y fechar con `creada_en` si falta la otra. |
| La cola de soporte suma `respuesta_antes_de`, el plazo que ve quien escribió. `vence_en` es la meta del equipo. | P | Mostrar cada una con su nombre. |
| A quien solo rifa no se le piden los `terminos` de compradores: `politica-datos` y `terminos-rifadores`. | RM, RW | Nada. |
| `GET /mensajes/eventos` va con `no-transform`: un intermediario no lo comprime ni lo retiene. | Todas | Nada. |
| `/premios/{id}/respaldo…` recibe `premio`, como las demás rutas del premio. `premio_id` sigue sirviendo. | CM, CW | Usar `premio`. |
| La página pública del respaldo suma `sorteo`, la fecha. | CW | Mostrarla. |
| `GET /admin/transparencia/autoridad/boletos` suma `rifa_nombre`. | P | Mostrarlo. |
| `GET /admin/sanciones/{codigo}` suma `vence_en` en la doble aprobación. | P | Mostrarlo. |
| `GET /admin/videos/{codigo}` de un video retirado: `decision.tipo` es `retirado`, y suma `publicacion: {por, en}` y `retiro: {origen, texto, motivo, por, en}`. | P | Leer la fecha del retiro de `retiro.en`. |
| Proponer un cambio igual al vigente en una lotería o una categoría responde 422 `SIN_CAMBIOS` (antes, 500). | P | Nada. |
| `GET /rifador/cuenta-bancaria`: si el banco devolvió un pago a esa cuenta, `estado` es `devuelta` · «Por corregir», con `motivo_devolucion` y `devuelta_en`. Vuelve a `confirmada` al enviarlo de nuevo. | RM, RW | Quitar el cálculo propio. |
| `GET /rifas/{codigo}/sorteo-en-vivo`: `rifa.fecha_sorteo` y `loteria.fecha` traen la fecha vigente; `loteria.intento` y `loteria.anterior` (`intento`, `fecha`, `numero_ganador`, `resultado`) dicen qué salió si el número no se vendió. | CW, CM, RW, RM | Opcional: mostrar el intento anterior. |
| `PUT /rifas/{codigo}/recordatorio` también sirve si el sorteo al azar no se hizo (no se armó, se detuvo o se suspendió) y falta la nueva fecha. | CW, CM | Ofrecer el aviso en ese caso. |
| Un archivo que ya no está en el almacén responde 404, no 500 (`/videos/{codigo}/contenido`, `/archivos/…`). | Todas | Nada. |
| `GET /compradores/{alias}`: `iniciales` sale de las palabras del alias («andres.m» → AM) y `sorteo_texto` dice «Esperando el resultado» cuando la fecha ya pasó. | CW, CM | Nada. |
| `GET /premios/{boleto}/declaracion.pdf` sale antes del acta, con la fecha, el lugar y el serial en blanco. `acta.pdf` sigue pidiendo el acta. | CW, CM | Ofrecer el formato desde que se ve el premio. |
| `GET /premios/{boleto}/respaldo`: `caso.pasos[].en` (cuándo pasó) y `caso.equivalente_aceptado` (el premio que se aceptó; `propuesta` sigue siendo solo la que espera respuesta). | CW, CM | Mostrar la fecha de cada paso y el premio aceptado. |
| `GET /respaldos/{codigo}` suma `cerrado_en`. | CW, CM | Mostrarla cuando está cerrado. |
| `GET /rifas/{codigo}`: `sorteo.fecha_sorteo`, `fecha_texto` y `faltan` traen la fecha nueva si el sorteo se cambió. | CW, CM, RW, RM | Nada. |
| `PUT /rifas/{codigo}/recordatorio` también sirve cuando salió un número sin vender: sin nueva fecha, `fecha_sorteo` es null y `texto` dice que avisamos el día antes. | CW, CM | Ofrecer «Avisarme la nueva fecha». |
| `POST /admin/rifas/{codigo}/decision` y `POST /admin/fotos/{codigo}/decision`: al aprobar algo frenado, el evento de la bitácora trae `datos.explicacion`. | P | Mostrarla en el historial. |
| `GET /admin/videos?chequeo=` acepta también `solo_adultos` y `sin_efectivo`. | P | Se pueden volver a ofrecer como filtro. |
| Textos del sorteo sin artículo: «El boleto N.º 0016 ganó: Televisor…» y «Sorteo: Televisor…». | P, CW, CM | Nada. |
| `PUT /admin/respaldos/casos/{caso}/cotizacion` suma `valor_comercial`, obligatorio si `mismo_premio` es `false`: igual o mayor que el valor declarado, o `422 EQUIVALENTE_VALE_MENOS`. Quien ganó ve ese valor en `caso.propuesta.valor`. | P, CW, CM | El panel ya lo pide. En las apps, el texto puede decir «igual o mejor». |
| `POST /archivos` con `proposito=declaracion_jurada` recibe foto JPG o PNG y la guarda en PDF (`tipo_contenido` y `nombre` ya vienen como PDF). Foto dañada: `422 FOTO_ILEGIBLE`; demasiado grande: `422 FOTO_MUY_GRANDE`. | CM, RM, CW, RW | Dejar tomar la foto. No hace falta convertirla antes. |
| `GET /rifas/{codigo}/regalos` sin boleto → `200` con la lista vacía (antes `404`). | CW, CM | Nada. |
| `GET /conversaciones/{id}` de un grupo suma `foto_url` y `miembros`. | CW, CM | Usarlos y quitar la segunda petición. |
| `POST /rifador/rifas/{codigo}/entrega/aceptacion`: si no se manda `lugar`, usa la dirección que dio quien ganó. `faltan_para_aceptar` ya no pide `lugar` en ese caso. Siguen siendo obligatorios `quien_entrega` y `telefono`. | RW, RM | Mostrar esa dirección ya escrita. |
| `GET /rifador/rifas/{codigo}/sorteo` suma `siguiente_intento: {id, intento, loteria, fecha_sorteo}` o `null`. | RM, RW | Mostrar la fecha en «Ganador no vendido». |
| `PROPUESTA_INVALIDA` con un solo error: el mensaje dice cuál («La fecha debe ser antes del…»). | RM, RW | Mostrar el mensaje. |
| «Te queda 1 intento.» en singular, y «Bogotá, D. C.» sin punto doble. | Todas | Nada. |

La primera petición de cada módulo ya no tarda: el servidor arma las rutas al arrancar.

## 25/12/2026 · Avisos de regalos y lo que faltaba en compradores

8 operaciones nuevas. Migración `0037` (va antes de la `0038`). Aditivo, salvo lo marcado con ⚠.

### Regalos

| Ruta | Cuerpo | Respuesta |
| --- | --- | --- |
| `PUT /regalos/{codigo}/aviso` | | «Avísame cuando elijan». El regalo, con `avisame.pedido: true`. Se puede repetir. 409 `REGALO_AVISO_TARDE` (ya se eligió o se canceló) o `REGALO_NO_PARTICIPAS` |
| `DELETE /regalos/{codigo}/aviso` | | Lo quita. El regalo, con `avisame.pedido: false`. Se puede repetir |
| `POST /regalos/{codigo}/informacion` | `{texto?, archivo_ref?}`: texto (500), foto con propósito `reclamo_regalo`, o los dos | El regalo. Hasta 3 veces por reclamo. 409 `REGALO_SIN_RECLAMO` (no está en revisión) o `INFORMACION_LIMITE` (`detalles.maximo`); 422 `INFORMACION_REQUERIDA` o `DETALLE_LARGO` |

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `GET /regalos/{codigo}` y las listas de regalos suman `avisame: {pedido, disponible}`. | CM, CW | Mostrar el interruptor solo con `disponible`. |
| `te_salio` suma `ganador_id`, `plazos: {dejar_datos, entrega, confirmar, arreglo}` (fechas o `null`), `lo_ve_clover: {desde, responde_antes_de}` o `null`, `informacion_quedan` y `acciones.agregar_informacion`. | CM, CW | Pintar los plazos que lleguen. No calcularlos. |
| `te_salio.prueba.archivo`: `{url, tipo_contenido, es_imagen}` o `null`. La ruta pide sesión y solo la abren quien ganó, quien rifa y el equipo de Clover. | CM, CW | Con `es_imagen`, mostrarla; si no, un enlace para abrirla. |
| `reclamo.informacion[]`: `{id, texto, archivo_ref, cuando}`. La foto se abre en `GET /regalos/{codigo}/ganadores/{ganador_id}/archivo?que=reclamo&informacion={id}`. | CM, CW, RM, RW, P | Mostrarla debajo del reclamo. |
| `POST /regalos/{codigo}/no-llego` sobre un regalo que ya está en revisión agrega información en vez de responder 409. Repetir el mismo envío no cuenta dos veces. | CM, CW | Nada. Es mejor usar `/informacion`. |
| **Foto del regalo:** `GET /archivos/{foto_ref}/contenido` abre para quien tiene boleto de esa rifa. La ficha `GET /archivos/{foto_ref}` sigue en 404. | CM, CW | Pedirla con la sesión. |
| **Quién no participa:** se suma la dirección. Queda por fuera quien tiene en su registro la misma dirección y el mismo municipio que quien rifa. Si falta o no se puede comparar, participa. `por_fuera` trae `misma_direccion`. | P | Sumar ese motivo a los otros tres. |

**Avisos nuevos** en `GET /avisos` y en el celular. Una vez por hecho; de 21:00 a 07:00 esperan. Quien rifa solo ve alias.

| `tipo` | Para | Cuándo | Correo | `enlace.pantalla` |
| --- | --- | --- | --- | --- |
| `regalo_ganado` | CM, CW | Te salió un regalo: deja tus datos, con la fecha límite | Sí | `regalo_datos` (`/perfil/regalos/{regalo}/datos`) |
| `regalo_plazo` | CM, CW | Falta dejar los datos, falta confirmar | Sí | `regalo_datos` o `regalo` |
| `regalo` | CM, CW | Ya te lo enviaron, se venció tu plazo, lo ve una persona de Clover, se resolvió, ya eligieron o se canceló (estos dos, solo a quien pidió «Avísame») | No | `regalo` (`/perfil/regalos/{regalo}`) |
| `regalo_plazo_rifador` | RM, RW | A quién entregarle y hasta cuándo, plazo cerca, atraso, no llegó, prueba rechazada | Sí | `mi_regalo` (`/rifas/{rifa}/regalos/{regalo}`) |
| `regalo_rifador` | RM, RW | Ya se eligió, llegó más información, se cerró, mensaje de Clover | No | `mi_regalo` |

Las apps del celular deben sumar las pantallas `regalo`, `regalo_datos` y `mi_regalo`, y el tipo `pais_abierto` (`cuenta`).

### «Avísame cuando abran» en otro país

| Ruta | Respuesta |
| --- | --- |
| `GET /usuarios/yo/avisos-de-paises` | `{paises: ["BR"]}` |
| `PUT /usuarios/yo/avisos-de-paises/{codigo}` | `{paises}`. Se puede repetir. 409 `PAIS_YA_ACTIVO`, 404 `PAIS_NO_ENCONTRADO` |
| `DELETE /usuarios/yo/avisos-de-paises/{codigo}` | `{paises}`. Se puede repetir |

Cuando el país se activa, llega un aviso `pais_abierto` a quien lo pidió. `GET /admin/configuracion/paises` suma `interesados` (**P**).

### Descubrir, grupos y rifas

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `PUT /videos/{codigo}/no-me-interesa?motivo=precio` o `motivo=combo` (optativo). Responde `{codigo, descartado, motivo, mensaje}`. `precio` baja las rifas con boletos de ese precio o más; `combo`, los combos. Siguen saliendo, más abajo, y no baja la categoría. 422 `MOTIVO_NO_APLICA` si la rifa tiene un solo premio. Con «Aprender» apagado, el video se oculta y `motivo` llega en `null`. | CM, CW | Mostrar `mensaje`. |
| `DELETE /videos/{codigo}/no-me-interesa`: lo deshace. `descartado: false`. Se puede repetir. | CM, CW | Botón «Deshacer». |
| `GET /cuenta/gustos` suma `mostramos_menos: [{motivo, texto}]`. Se borra con lo aprendido. | CM, CW | Mostrarlo en «Tus gustos». |
| ⚠ `GET /grupos/enlace/{codigo}` ya no exige sesión. **Sin sesión trae solo** `{nombre, tema, descripcion, miembros}`, con `miembros` como cantidad. Con sesión, lo de siempre más `tema`. Vencido, anulado e inventado responden igual: 404 `ENLACE_NO_VALIDO`. 20 intentos por minuto; luego 429 `DEMASIADAS_CONSULTAS`. | CM, CW | Mostrar la vista previa y pedir iniciar sesión para entrar. |
| `GET /rifas?sin_compra_minima=true`: solo las que se compran desde 1 boleto. | CM, CW | Conectar el filtro. |
| `GET /rifas?orden=cercania&municipio=05001` (o `departamento=05`): primero las de su municipio, luego las de su departamento, luego las de todo el país. Con `todas=true`, al final las de otros lugares. Sin lugar en la consulta usa el del registro; si no hay, es igual a `sorteo_cercano`. El lugar no se guarda. | CM, CW | Mandar el lugar que la persona eligió. |

### Asistente de compra

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Compra mínima.** «Quiero 1 boleto de los audífonos» responde en `texto` desde cuántos se compra y el total, y trae el bloque `resumen_compra` con números libres concretos en `numeros_texto`. Nada queda reservado hasta confirmar la acción, como siempre. | CM, CW | Es la `confirmacion` de la app: `rifa_codigo` → `rifaId`, `numeros_texto` → `numeros`. |
| **Lugar de venta.** «¿Por qué no puedo comprar…?» responde en `texto` dónde se vende, y trae el bloque nuevo `lugar_de_venta`: `{codigo, nombre, lugar, tu_lugar, puede_comprar_aqui, acciones}`. `lugar` y `tu_lugar` son los de la ficha. `puede_comprar_aqui` es `false`, o `null` si no se sabe dónde está. | CM, CW | Es `porLugar` de la app: `codigo` → `rifaId`, `tu_lugar.municipio_nombre` → `ciudad`. La acción `rifas_aqui` abre las rifas de su ciudad. |

### Errores de datos

⚠ En 422 `DATOS_INVALIDOS`, `detalles.campos[].problema` llega para mostrar: «Contraseña»: escribe mínimo 8 caracteres. En inglés o
portugués si la app lo pide con `Accept-Language`. `campo` y `tipo` no cambian. **Todas:** quitar cualquier traducción propia de
esos textos y decidir por `tipo`, no por `problema`.

## 25/12/2026 · Lo que le faltaba al panel

Migración `0038`. Aditivo, salvo lo marcado con ⚠. Permisos nuevos: `ventas.suspender` (operaciones, finanzas, cumplimiento,
superadministrador), `ventas.reanudar` (cumplimiento, superadministrador) y `perfiles.ver_documento` (operaciones, cumplimiento,
superadministrador). La fiscalización lee lo que ya leía y no escribe.

`Persona` es siempre `{id, codigo, nombre, clave}`. Las rutas que escriben responden 403 `SIN_PERMISO` o `SOLO_LECTURA`, y 422
`MOTIVO_REQUERIDO` o `MOTIVO_INVALIDO` si falta el motivo. Las listas de motivos salen de `GET /admin/motivos?lista=…`.

### Suspender y reanudar todas las ventas

| Ruta | Permiso | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| `GET /admin/ventas/suspension` | `configuracion.ver` | | `EstadoVentas` |
| `POST /admin/ventas/suspension` | `ventas.suspender` | `{motivo_codigo, motivo_detalle}`, lista `suspender_ventas` | 200 `EstadoVentas`. Es inmediato: basta una persona. 409 `VENTAS_YA_SUSPENDIDAS` |
| `DELETE /admin/ventas/suspension` | `ventas.suspender` | `{motivo_codigo, motivo_detalle}`, lista `reanudar_ventas` | 202 `EstadoVentas` con `reanudacion`. **Las ventas siguen suspendidas** hasta que apruebe otra persona con `ventas.reanudar`. 409 `VENTAS_ACTIVAS` o `APROBACION_PENDIENTE` |

`EstadoVentas`: `{suspendidas, desde, por: Persona, motivo: {codigo, texto, detalle}, reanudacion: Aprobacion | null, puedes_suspender,
puedes_reanudar, aviso, texto_publico}`. La segunda aprobación va por `POST /admin/aprobaciones/{id}/aprobacion` o `…/rechazo`, como las
demás (`accion: "ventas.reanudar"`). `aviso` trae texto si nadie más puede aprobar. El parámetro es `ventas_suspendidas`;
`POST /admin/configuracion/cambios` no lo cambia (409 `USA_SUSPENDER_VENTAS`).

Con las ventas suspendidas, reservar y pagar responden **409 `VENTAS_SUSPENDIDAS`** con un texto para mostrar. Un pago que ya empezó
termina, y las rifas vendidas siguen hacia su sorteo. `GET /entorno` suma `ventas_suspendidas` y `aviso_ventas`, para avisar antes
(**CM, CW, RM, RW**).

### Finanzas

| Ruta | Permiso | Qué trae |
| --- | --- | --- |
| `GET /admin/finanzas/derechos` | `finanzas.ver` | `segmento`: `todos`, `por_liquidar`, `por_girar`, `devueltos`. Responde `{resumen, items, total, pagina, por_pagina, paginas}` |
| `GET /admin/finanzas/comisiones` | `finanzas.ver` | `segmento`: `todas`, `por_liquidar`, `liquidadas`. Igual |
| `GET /admin/finanzas/derechos.{pdf,xlsx,csv}` | `finanzas.ver` | El reporte, con los mismos filtros. Queda en la bitácora |
| `GET /admin/finanzas/comisiones.{pdf,xlsx,csv}` | `finanzas.ver` | Igual |
| `GET /admin/finanzas/compradores.{pdf,xlsx,csv}` | `finanzas.ver` | Quien compró, con código y alias: compras, boletos, valor y última compra. `desde`, `hasta`. La fiscalización no lo baja (403) |

- Filtros comunes: `q` (código o nombre de la rifa, o nombre de quien rifa), `loteria`, `rifador` (`US-…` o el id), `desde` y `hasta`
  (fecha del sorteo).
- Fila de derechos: `{rifa, estado, estado_texto, total_emitido, tarifa, pagado, causado, por_devolver, por_girar, recibido_en, girado_en,
  pago_referencia, comprobante, documento}`. `causado` y `por_devolver` llegan en `null` hasta que la rifa se liquida. `girado_en` llega
  cuando se registra el giro al operador. Las «Verificada por Clover» no pagan derechos y no salen.
  `resumen`: `{conteos: {todos, por_liquidar, por_girar, devueltos}, totales: {rifas, total_emitido, pagado, por_girar}}`.
- Fila de comisiones: `{rifa, verificada, estado, estado_texto, vendido, tarifa, cobrada_al_publicar, comision, por_devolver,
  descontada, pasarela, neto, estado_desembolso, liquidada_en}`. Sin liquidar, `comision`, `pasarela` y `neto` llegan en `null`.
  `resumen`: `{conteos: {todas, por_liquidar, liquidadas}, totales: {rifas, vendido, comision, pasarela, neto}}`; los totales suman solo
  las liquidadas.
- `GET /admin/finanzas/conciliacion` y `/admin/finanzas/contracargos` suman `q`, `loteria` y `rifador`.
- `pestanas.derechos` y `pestanas.comisiones` del resumen dejan de llegar en `null`: cuentan lo que está por girar y por liquidar. No
  suman a `pendientes`.

### Pasar un caso a otra persona

| Ruta | Permiso | Objeto |
| --- | --- | --- |
| `POST /admin/verificaciones/{id}/asignacion` | `perfiles.decidir` | Una verificación en revisión |
| `POST /admin/rifas/{codigo}/asignacion` | `rifas.decidir` | Una rifa en revisión |
| `POST /admin/tramites/{codigo}/asignacion` | `autorizaciones.tramitar` | Una rifa aprobada o radicada |
| `GET /admin/asignaciones/personas?tipo=perfil\|rifa\|autorizacion` | El de cada tipo | A quién se le puede pasar: `{personas: [Persona + roles]}` |

Cuerpo: `{responsable, motivo_codigo, motivo_detalle}`. `responsable` es el usuario del panel o el código `US-…`; sin él, queda a tu
nombre. Lista de motivos `pasar_caso`. Responde `{tipo, objeto, responsable, por, motivo, cuando, mensaje}`. Errores: 404
`PERSONA_NO_ENCONTRADA`; 422 `RESPONSABLE_SIN_PERMISO`; 409 `YA_ES_RESPONSABLE`, `CASO_YA_RESUELTO` o `RESPONSABLE_CON_INTERES` (es su propio
perfil o su propia rifa). Las colas y los detalles suman `responsable: Persona | null`. Nadie queda bloqueado: quien tenga el permiso
puede decidir aunque el caso sea de otra persona.

### Escribirle a quien rifa desde una entrega

`POST /admin/entregas/{codigo}/mensajes?premio=…` · `entregas.cerrar` · `{texto}` (hasta 2.000 caracteres, con las mismas reglas de los
mensajes del equipo en Reclamos). Responde 201 con el detalle de la entrega y `mensaje`. Le llega como aviso y queda en `historial`
(`accion: "entrega.mensaje_enviado"`, `datos.texto`). Errores: 422 `MENSAJE_VACIO` o `TEXTO_MUY_LARGO`; 409 `MENSAJE_REPETIDO` si es
el mismo texto en menos de 10 minutos; 409 `ENTREGA_CERRADA`. El detalle suma `mensajes: [{texto, quien, cuando}]`, y `acciones` suma
`escribir_al_rifador`. En `GET /rifador/rifas/{codigo}/entrega` quien rifa los ve en `mensajes_de_clover: [{texto, cuando}]`, sin el
nombre de quien escribió (**RM, RW**).

### Perfiles

- `GET /admin/verificaciones/{id}` · `perfiles.ver`: la fila de la cola más `nacimiento` (`null` si no lo ha dado), `intento` (cuál es
  este) e `intentos`, `compras: {cantidad, boletos, valor}`, `reportes: {abiertos, total}`, `responsable` y `puedes_ver_documento`.
- `POST /admin/verificaciones/{id}/documento` · `perfiles.ver_documento` · `{motivo_codigo, motivo_detalle}`, lista `ver_documento`.
  Responde `{tipo, numero, terminado_en, visto_en}` con `Cache-Control: no-store`. Es la única ruta que da el número completo. Cada
  consulta queda en la bitácora con quién y por qué, sin el número. No guardarlo ni ponerlo en la dirección de la página.

### Bitácora

`GET /admin/bitacora/eventos` y `POST /admin/bitacora/exportaciones` suman tres filtros. Cada uno admite varios valores (`?tipo=entrega&tipo=sorteo`;
en la exportación, una lista). Cada registro llega con los tres campos.

- `tipo`: `aprobacion`, `rechazo_rifa`, `desembolso`, `devolucion`, `bloqueo_sancion`, `configuracion`, `sorteo`, `entrega`, `caso_alerta`,
  `ingreso`, `exportacion`, `consulta`, `compra`, `otro`.
- `evento` (lo que le pasó a quien compra): `ingreso`, `cierre`, `bloqueo`, `cambio_datos`, `reserva`, `compra`, `anulacion`, `premio`.
- `origen`: `persona`, `rifador`, `comprador`, `asistente`, `regla`, `sistema`.

Un valor que no existe responde 422. El archivo exportado no cambia de columnas.

### Países y correo de la autoridad

- `GET /admin/configuracion` suma `paises: [{codigo, nombre, moneda, idioma_legal, activo, autoridad, correo_autoridad, avisos_guardados,
  se_puede_abrir, por_que_no, pendiente}]`. `correo_autoridad` y `avisos_guardados` solo llegan en Colombia.
- **Correo:** `POST /admin/configuracion/cambios` con `{seccion: "parametro", objeto: "correo_autoridad", cambio: {valor: "…"}}`. 422
  `VALOR_INVALIDO` si no es un correo. Cuando la otra persona lo aprueba, los avisos guardados salen.
- **País:** la misma ruta con `{seccion: "pais", objeto: "CO", cambio: {autoridad?, idioma_legal?, activo?}}`. 409 `PAIS_SIN_REGLAS` al abrir
  un país distinto de Colombia; 409 `UNICO_PAIS_ABIERTO` al cerrar el único abierto (para parar las ventas está la suspensión);
  422 `CAMBIO_INVALIDO`.

### Cuando nadie más puede aprobar

La regla de dos personas no cambia. `GET /admin/configuracion` y `GET /admin/pendientes` suman `segunda_aprobacion: {personas, falta, texto}`.
Con `falta: true` solo hay una persona que pueda aprobar cambios de configuración: mostrar `texto`. La respuesta de
`POST /admin/configuracion/cambios` suma `aviso` cuando nadie distinto de quien propone puede aprobarlo.

### Correcciones

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `GET /admin/pendientes` suma `A7` (finanzas), con la misma cifra de `pendientes` del resumen. ⚠ `A5` ya no cuenta las «Verificada por Clover». | P | Quitar del menú la llamada a `/admin/finanzas/resumen` y a `/admin/tramites`. |
| `GET /admin/finanzas/resumen` y `/conciliacion` responden rápido. Las cifras son las mismas. | P | Nada. |
| `GET /admin/transparencia/autoridad/boletos` suma `pagina`, `por_pagina` (hasta 100), `q` (código, número o huella), `rifa` y `estado`. Responde `total` (con los filtros), `total_sellados`, `pagina`, `paginas`. `limite` sigue sirviendo. | P | Paginar y buscar en el servidor. |
| ⚠ `POST /admin/entregas/{codigo}/incumplimiento` abre el caso en Reclamos. Repetirlo devuelve el mismo. El detalle trae `incumplimiento.caso` (`CS-…`). | P | Enlazar el caso. |
| Una advertencia propuesta al decidir una alerta sale en `/admin/sanciones?pestana=pendientes` con `aprobacion.accion: "sancion.advertir"`. La aprueba otra persona, por las rutas de segunda aprobación y rechazo que ya existen. La persona no la ve hasta entonces. `decision_datos.advertencia` trae su código (`SN-…`). | P | Quitar el «queda propuesta» sin enlace y abrir ese código. |
| `POST /admin/casos/{codigo}/decision` suma `advertencia_para` (`US-…`): a qué cuenta de la alerta va la advertencia. En un chat va por omisión a quien escribió. 422 `CUENTA_REQUERIDA` si no se sabe a quién o la cuenta no es de la alerta (`detalles.opciones`). | P | Pedir la cuenta si llega ese error. |
| En las alertas de chat, `cuentas[0]` es quien escribió y `cuentas[1]` quien recibió. `evidencia.emisor_codigo` trae el código de quien escribió. | P | Nada. |
| `cambios[]` de `GET /admin/revision-automatica/areas/{area}` suma `por` y `aprobado_por`. | P | Mostrarlos. |
| La rifa de entregas, desembolsos, conciliación y contracargos suma `rifador_codigo`. El filtro `rifador` acepta `US-…` o el id. | P | Usar el código. |
| `comprobantes[]` de `/fiscalizacion/rifas/{codigo}` suma `archivo`: la ruta que se puede abrir, o `null`. `disponible` es `true` solo si hay qué abrir. La autoridad también abre la resolución. | P | Abrir `archivo`. No armar la ruta con `referencia`. |

En los datos de ejemplo, la factura, la propiedad, la póliza y la resolución ya son documentos que se abren, y hay una segunda
persona de superadministración para aprobar. Las bases ya sembradas no cambian: `python -m scripts.sembrar --equipo` agrega a la persona;
para los documentos hay que volver a sembrar. Las fotos de las rifas de ejemplo siguen sin archivo.

## 25/12/2026 · Entrega y boletos en compradores

Sin rutas nuevas. Aditivo, salvo lo marcado con ⚠.

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `por_que_no.codigo` de `GET /premios/{id}/respaldo` suma `ENTREGA_CERRADA`: el premio ya se entregó. `SIN_RESPALDO` queda solo para la rifa que no lo tiene. `POST` responde lo mismo con 409. | CM, CW | Mostrar `texto`. |
| `GET /premios/{id}` suma `vence_reclamo` (hasta cuándo se reclama) y `vence_entrega` (hasta cuándo entrega quien rifa). En un combo, cada premio trae los dos. `vence` sigue igual. ⚠ `vence_entrega` ya existía y ahora llega en `null` hasta que se verifica la identidad: antes traía el otro plazo. | CM, CW | Usar los dos nombres nuevos. Dejar de leer `vence`. |
| `GET /rifador/rifas/{codigo}/entrega` suma `vence_reclamo` y `vence_entrega`. | RM, RW | Nada. |
| `GET /boletos` responde igual y más rápido. | CM, CW | Nada. |
| `sello_compacto` de una rifa ya sorteada es el que tenía al venderse. | CM, CW | Nada. |

### Quien gana puede proponer la fecha primero

| Ruta | Qué cambia |
| --- | --- |
| `GET /premios/{id}` | Suma `puede_proponer`: `true` cuando le toca a quien ganó, aunque quien rifa no haya propuesto |
| `POST /premios/{id}/entrega/contrapropuesta` | Sirve también para la primera propuesta: ya no responde `SIN_PROPUESTA`. El cuerpo suma `direccion` (optativa). 409 `PROPUESTA_ENVIADA` (ya propuso y falta la respuesta), `COORDINACION_NO_DISPONIBLE` o `CLOVER_YA_COMPRO` |
| `GET /rifador/rifas/{codigo}/entrega` | Suma `faltan_para_aceptar`: los datos que hay que mandar al aceptar. Vacío si quien rifa ya los había dado |
| `POST /rifador/rifas/{codigo}/entrega/aceptacion` | Cuerpo optativo `{lugar, quien_entrega, telefono}`. Se piden solo si quien rifa nunca propuso: 422 `PROPUESTA_INVALIDA` si faltan |

Quien rifa acepta o propone otra fecha, como antes. Le llega un aviso: «Quien ganó propuso una fecha» (**CM, CW, RM, RW**).

## 25/12/2026 · Correcciones al conectar compradores

5 operaciones nuevas. Migración `0035`. Aditivo, salvo lo marcado con ⚠.

⚠ **La palabra «ensayo» y el prefijo `ENSAYO-` ya no salen en nada que vea una persona:** talón, título del pago, avisos,
`registro_texto`, verificador y PDF. El código del boleto llega sin prefijo, y el verificador acepta los dos. Se sabe que es una
prueba por los campos de siempre (`ensayo` y `GET /entorno`); la banda «Entorno de ensayo» de `/entorno` no cambia. Un documento
con autorización simulada dice «de muestra, sin validez».

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| ⚠ **Código del boleto sin `ENSAYO-`** en todas las respuestas. | CM, CW, RM, RW, P | No agregarlo ni quitarlo. `apps/compradores-web/src/locales/f1/boleto.tsx` todavía lo agrega. |
| ⚠ **Fotos de la rifa:** `fotos`, `portada`, `portada_url` y `foto_url` solo anuncian fotos que se pueden abrir. Sin foto llegan en `null` o vacías. | CM, CW | Pintar el dibujo de la categoría cuando no haya foto. |
| **Todas las fotos, sin sesión:** `GET /rifas/{codigo}/fotos/{n}` y `GET /rifas/{codigo}/premios/{orden}/fotos/{n}`, desde 1. La ficha suma `fotos_url`; cada premio suma `fotos_url` y `portada_url`; la tarjeta, `portada_url`. | CM, CW | Usar las rutas que llegan. No armarlas. |
| **Recordar un sorteo:** `GET`, `PUT` y `DELETE /rifas/{codigo}/recordatorio`. Responde `activo`, `avisa_en` y `texto`. Avisa el día antes; si se activa después de esa hora, la mañana del sorteo. No pide tener boleto. 409 `SORTEO_YA_PASO` o `SORTEO_MUY_CERCA`. | CM, CW | Conectar `recordarSorteo`. El aviso es `sorteo_cercano` y abre la página del sorteo. |
| `bloque_sugerido` en `GET /rifas/{codigo}/numeros`: el primer bloque con disponibles, o `null`. | CM, CW | Abrir en ese bloque. |
| **Página de resultados de la lotería:** `resultados_url` en `/rifas/{codigo}/resultado`, en `loteria` de `/rifas/{codigo}/sorteo-en-vivo` y en `/loterias`. `null` si no se conoce o el número es aleatorio. | CM, CW, RM, RW | Mostrar el enlace solo si llega. |
| **Registro de jugador:** `direccion` y `expuesta_politicamente` en `GET` y `PUT /cuenta/jugador`. Optativos: no salen en `faltan`. | CM, CW | Mandarlos. `expuesta_politicamente` en `null` es «no lo ha dicho». |
| ⚠ **Verificador:** el paso «En venta» llega con `estado: "hecho"` y suma `en_curso`. | CM, CW | Con `en_curso`, decir que sigue en venta. |
| `nota_video` habla de cadena de bloques solo si el número queda en una. Los textos del registro simulado dicen «simulado». | CM, CW | Nada. |
| ⚠ La huella de los boletos nuevos es `trn-2` (código sin prefijo). Las `trn-1` se siguen comprobando igual. | Todas | Nada: la versión llega con la huella. |

En los datos de ejemplo, `GET /premios` ya trae los premios de Laura y los comprobantes llevan el nombre de quien rifa. Ninguna
rifa de ejemplo tiene foto, porque en el repositorio no hay fotos de premios.

### Panel

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| `resultados_url` en cada lotería de `GET /admin/configuracion`. Se cambia como lo demás, con doble aprobación: `seccion: "loteria"`, `cambio: {"resultados_url": "https://…"}`. 422 `ENLACE_INVALIDO` si no es una dirección `https`. Están vacías: nadie las ha escrito. | P | Un campo más en el formulario de la lotería. |
| **Cierre de ventas:** ya no espera a que termine el sellado de boletos. El sellado guarda por tandas. | P | Nada. |

## 25/12/2026 · Correcciones al conectar las apps

6 operaciones nuevas. Migración `0034`. Aditivo, salvo lo marcado con ⚠.

⚠ **Un celular solo sirve para ingresar si se confirmó con un código.** El que se escribe en el registro de jugador queda como
contacto por confirmar: antes, quien escribía el número de otra persona quedaba con una cuenta a la que se entraba desde ese
número. Quien entra con un celular que otra persona había escrito sin confirmar llega a su propia cuenta.

⚠ **Las fotos que ve mucha gente se revisan antes de publicarse:** la de un grupo, la de una novedad y las que se mandan a un
grupo público. El texto sale de una vez. En un chat o un grupo privado, las fotos se envían de una vez y se pueden reportar.

### Compradores y rifadores

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| ⚠ `celular` en `/usuarios/yo` y `/usuarios/yo/cuenta` es solo el confirmado. `/usuarios/yo/cuenta` suma `celular_por_confirmar`. | CM, CW, RM, RW | Con `celular_por_confirmar`, ofrecer «Confirmar mi celular» con el cambio de contacto de siempre. |
| ⚠ **Estado de cada foto:** cada `adjuntos[]` de un mensaje suma `estado` (`en_revision`, `publicada`, `rechazada`) y `estado_texto`. Lo que no está publicado solo le llega a quien lo subió. El mensaje suma `fotos_en_revision`: cuántas esperan. | CM, CW, RM, RW | Pintar `estado_texto` sobre la foto propia. A los demás, si `fotos_en_revision` es mayor que 0, decir «Foto en revisión». |
| ⚠ **Foto de un grupo:** `foto_url` sigue siendo la publicada. `foto_en_revision` (`url`, `estado`, `estado_texto`) es la nueva; solo la ve quien la subió. | CM, CW, RM, RW | Mostrar la nueva con su estado. Al crear un grupo, `foto_url` llega en `null` hasta que se apruebe. |
| **Título del video, optativo:** `titulo_video` (80 caracteres) al enviarlo y en la revisión previa; vuelve en Mis videos, Descubrir y el panel. `limites.titulo_maximo` en las reglas. | RM, RW, CM, CW, P | Campo «Título (opcional)». `titulo` sigue siendo el encabezado de la respuesta. |
| **Cumplimiento del rifador:** `entregas_a_tiempo` y `reclamos_resueltos` en `/rifador/perfil-publico` y en el perfil que ve quien compra: `{cuantos, total, texto}` o `null` si no hay nada que contar. | RM, RW, CM, CW | Cambiar «sin dato» por `texto`. Con `null`, no mostrar la cifra. |
| **Acta de entrega en PDF:** `GET /rifador/rifas/{codigo}/acta-entrega.pdf` (`premio` si es un combo). Sin el nombre ni el documento de quien ganó. | RM, RW | Botón «Descargar acta». |
| **Cuenta bancaria:** suma `estado` (`por_confirmar`, `confirmada`, `devuelta`), `estado_visible`, `devuelta_en` y `motivo_devolucion`. Con una devuelta no se puede enviar una rifa: falta `CUENTA_BANCARIA_DEVUELTA`. | RM, RW | Con `devuelta`, mostrar el motivo y llevar a registrar la cuenta otra vez. |
| ⚠ **Simulación:** `escenarios` llega siempre lleno. Cada uno trae `cumple` y, si no, `aviso_no_cumple`. El mínimo es el del nivel (30 % o 40 %). `cuentas_ocultas` queda en desuso (siempre `false`). | RM, RW | Mostrar las cuentas aunque no cumpla, con el aviso. |
| `verificacion_identidad` del sorteo del rifador ya dice el estado real (`pendiente`, `verificada` o `rechazada`). | RM, RW | Nada. |
| Quien se registró como rifador ya no recibe `MAYOR_DE_EDAD_REQUERIDO` al crear un grupo. Los textos de `modo-premio` ya no dicen «Combo: combo» ni «1 premios». | RM, RW | Quitar los arreglos que tuvieran. |
| **Aviso nuevo:** cuando la respuesta automática le pasa una pregunta a quien rifa (tipo `pregunta`, abre el chat). `foto_revisada` cuando no se publica una foto. | CM, CW, RM, RW | Nada: el enlace llega armado. |

La captura al abrir un caso de soporte ya existía: `adjuntos` en `POST /cuenta/reclamos` y `POST /rifador/soporte`, hasta 3, con
propósito `adjunto_reclamo`. La ciudad de quien compra no se agregó: no es pública en ninguna parte.

### Panel

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Confirmar cuentas bancarias:** `GET /admin/cuentas-bancarias` (`estado`), `GET /admin/cuentas-bancarias/{cuenta_id}` y `POST /admin/cuentas-bancarias/{cuenta_id}/decision` (`confirmar` o `devolver` con motivo de `devolver_cuenta_bancaria`). Sin confirmar no sale ningún pago. Permiso nuevo `cuentas.confirmar`: finanzas y superadministración. | P | Cola nueva en finanzas. `titular_coincide` avisa si el titular no es el del perfil. Quien rifa lee el motivo y el detalle. |
| **Fotos por revisar:** `GET /admin/fotos` (`estado`) y `POST /admin/fotos/{codigo}/decision` (`aprobar` o `rechazar` con motivo de `rechazar_foto`). Permiso nuevo `fotos.decidir`: operaciones, moderación y superadministración. | P | Cola nueva en moderación. La foto se abre con `foto_url`. El detalle del motivo solo lo lee el equipo. |
| **Área `fotos`** en la revisión automática. Nace en observación, como las demás. | P | Pintar las áreas que lleguen. |
| Agregar `cuentas.confirmar` y `fotos.decidir`. | P | En `src/reglas/permisos.ts`. |
| El paquete para la autoridad ya marca el acta de entrega como disponible. | P | Nada. |

## 25/12/2026 · Mensajes, grupos, preguntas y respuestas automáticas

4 operaciones nuevas. Migración `0032`. Aditivo, salvo lo marcado con ⚠.

⚠ **El enlace de un grupo vence.** Sirve 7 días si no se eligen otros. Los enlaces activos de antes quedaron con 7 días desde la
migración. Apagarlo borra el código: al activarlo otra vez llega uno nuevo, nunca el de antes.

### Mensajes y canal

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Quién te escribe:** `GET /conversaciones/{ident}/comprador`. Alias, foto si la muestra, `en_clover_desde` (año), `te_sigue_desde_texto`, compras en tus rifas con sus números y `nota`. Solo el rifador de ese chat; con un bloqueo entre los dos, 404 `PERFIL_NO_DISPONIBLE`. | RW, RM | Conectar «Ver perfil». `codigo` sirve para bloquear y reportar. Con 404, decir que no se puede ver. |
| **Novedad con foto desde el chat del canal:** `adjuntos` en `POST /conversaciones/{ident}/mensajes` ya se publica; antes se perdía. Una sola: con más, 422 `DEMASIADOS_ADJUNTOS`. | RW, RM | Dejar elegir una foto. |
| La novedad recién publicada trae `lo_vieron` (0). | RW, RM | Pintar el contador sin volver a cargar. |
| ⚠ **Borrar una novedad** con el premio entregado, la rifa liquidada o cancelada responde 409 `NOVEDAD_NO_SE_BORRA`. | RW, RM | Quitar «Borrar» cuando la rifa ya terminó. |

### Grupos

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| ⚠ **Enlace con vencimiento:** `POST /grupos/{ident}/enlace` acepta `dias` (1, 7 o 30). Responde `enlace` (como antes), `codigo`, `url`, `activo`, `vence_en` y `vencido`. El detalle del grupo trae lo mismo en `enlace`. Vencido, `codigo` y `url` llegan en `null`. | RW, RM, CM, CW | Elegir la duración, mostrar «Vence el…» y, si `vencido`, ofrecer uno nuevo. |
| **Revocar:** `DELETE /grupos/{ident}/enlace` (204, se puede repetir). Quien ya pidió entrar sigue en la lista. | RW, RM, CM, CW | Botón «Revocar enlace», solo para quien administra. |
| `GET /grupos/enlace/{codigo}` suma `vence_en`. Vencido o revocado responde 404. | CM, CW, RW, RM | Decir que el enlace ya no sirve. |
| **Grupos cerrados:** `GET /grupos` suma `cerrados`. Se leen; no se escribe. | RW, RM, CM, CW | Sección aparte, sin caja de texto. |
| **Seguidores para invitar:** `rifas_que_te_compro` en `GET /grupos/{ident}/invitables`. Es `null` si no eres rifador. | RW, RM | «Compró en 3 de tus rifas». |

### Preguntas públicas

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Deshacer:** `DELETE /rifador/preguntas/{codigo}/ocultamiento`. Lo que ocultó Clover responde 409 `OCULTA_POR_CLOVER`. | RW, RM | Botón «Deshacer» si `puedes_mostrarla`. |
| `GET /rifador/preguntas?estado=ocultas`, y `ocultas` en `conteos`. | RW, RM | Pestaña «Ocultas». |

### Respuestas automáticas y asistente

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Nunca dice cuándo tendrá autorización la rifa.** Entra en `nunca_contesta` y se la pasa a la persona. | RW, RM | Pintar `nunca_contesta` como llega. |
| **Registro de todas las rifas:** `GET /rifador/respuestas-automaticas/registro` (`rifa`, `estado`, por páginas) con `ultimos_7_dias`. El de cada rifa también filtra por `estado`. | RW, RM | Usarlo en la pantalla del registro. |
| Cada fila suma `rifa`, `mensaje_id`, `respuesta_mensaje_id`, `se_puede_reportar` y `reporte` (`codigo`, `texto`). `conversacion_id` abre el chat; es `null` si la pregunta fue simulada. | RW, RM | «Ver la conversación», «Responder yo» y «Reportada». |
| `estado_texto` puede ser «No se envió» o «No se envió: estaban apagadas». Antes decía «Contestaste tú» aunque nadie hubiera contestado. | RW, RM | Mostrarlo como llega. |
| ⚠ `alias` del registro es siempre el alias. Antes, sin alias en la cuenta, llevaba el nombre («Laura R.»). | RW, RM | Nada. |
| **Reportar desde el chat:** `POST /asistente/respuestas-automaticas/reporte` acepta `mensaje_id` en vez de `registro_id`, y responde `reporte`. Motivos nuevos: `no_respondio` y `tono`. | RW, RM, CM, CW | Leer los motivos de la lista `asistente_reporte_automatica`. |
| **Conversaciones guardadas:** `titulo` en la lista y en el detalle; `creada_en` en la lista. | CM, CW, RM, RW | Título de cada fila. |

## 25/12/2026 · Cuenta del rifador, idiomas y países

13 operaciones nuevas. Migraciones `0030`, `0031` y `0033`. Aditivo, salvo lo marcado con ⚠.

⚠ **Guardar la cuenta bancaria pide un código.** `PUT /rifador/cuenta-bancaria` sin `codigo` responde 422 `CODIGO_REQUERIDO`,
también la primera vez. Antes hay que llamar `POST /rifador/cuenta-bancaria/codigo` **con los mismos datos**: si cambian entre
un paso y el otro, `CODIGO_DE_OTROS_DATOS`.

### Rifadores (R2 a R5)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| ⚠ **Código de la cuenta bancaria:** `POST /rifador/cuenta-bancaria/codigo` revisa los datos y manda el código al celular o correo ya confirmado (`canal` es optativo). Responde `destino` tapado, `otros_canales`, `cifras`, `vence_en` y `reenviar_en_segundos`. | RW, RM | Pantalla del código entre el formulario y guardar. Ofrecer `otros_canales`. Pintar los errores por campo como hoy. |
| Errores del código: `CONTACTO_RECIEN_CAMBIADO` (el correo o celular cambió hace menos de 7 días), `SIN_DESTINO_PARA_CODIGO`, `CANAL_NO_DISPONIBLE`, `DEMASIADOS_ENVIOS`, y los del ingreso para código errado o vencido. | RW, RM | Mostrar el mensaje como llega. |
| **Espera después de un cambio:** `verificada_en`, `pagos_automaticos_desde` y `espera_texto` en la cuenta. Por 7 días los pagos no salen solos: los aprueba una persona. | RW, RM | Mostrar `espera_texto` si llega. |
| **Revisar antes de registrarse:** `POST /rifador/registro/validacion`, sin sesión (`tipo_persona`, `nit`, `cedula`, `canal`, `destino`). Responde `puede_seguir`, `campos` y `aviso`. Máximo 10 por minuto. | RW, RM | Llamarla antes de pedir el código y dejar el formulario escrito. No dice si alguien ya tiene cuenta: `REGISTRO_NO_DISPONIBLE` es neutro a propósito. |
| **Videollamada:** `POST /rifador/verificacion/videollamada`, sin fotos. `GET /rifador/verificacion` suma `videollamada` (`estado`: `pedida`, `agendada` o `resuelta`; `agendada_para`, `enlace`) o `null`. | RW, RM | Botón «Prefiero una videollamada» y, con hora, el enlace. |
| **«Lo hago después»:** `POST /rifador/cuenta-bancaria/recordatorio` manda el enlace por correo y lo recuerda cada 3 días, hasta 3 veces. | RW, RM | Conectar el botón de R5. |
| `CEDULA_YA_REGISTRADA` y `CUENTA_YA_REGISTRADA` (409): el documento o la cuenta ya son de otro rifador. | RW, RM | Mostrar el mensaje. |

### Panel (A3)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Videollamadas:** `GET /admin/videollamadas?estado=` (`abiertas`, `pedida`, `agendada`, `resuelta`, `todas`). `agendar_antes_de` y `vencida` dicen cuáles van tarde. | P | Permiso `perfiles.ver`. Pestaña en Perfiles. |
| **Agendar y resolver:** `PUT /admin/videollamadas/{id}/agenda` (`cuando`, `enlace` con https) y `POST …/resultado` (`aprobada`, `rechazada` con motivo, `no_asistio`). | P | `perfiles.decidir`. «No asistió» la deja otra vez por agendar. |
| **Países con su autoridad:** `GET /admin/configuracion/paises`. En `GET /paises`, que es público, la autoridad no sale. | P | Permiso `configuracion.ver`. No llevar ese dato a las apps. |

### Idiomas y países (todas las apps)

Idioma y país son dos cosas: se puede usar la app en inglés y comprar en Colombia. Idiomas: `es`, `en` y `pt`. Solo Colombia está
activa.

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **En qué idioma responde:** el guardado en la persona, luego `Accept-Language`, luego español. Cambian los mensajes de error, las categorías y grupos, los días de las loterías y los festivos. | Todas | Mandar `Accept-Language` siempre. **Decidir por `codigo`, nunca por el texto ni por el nombre de la categoría.** Lo que no está traducido llega en español. |
| **Guardarlo:** `idioma` y `pais` en `GET /usuarios/yo`, `GET /usuarios/yo/cuenta` y `PATCH /usuarios/yo`. `idioma: null` deja el del teléfono. Errores `IDIOMA_NO_DISPONIBLE` y `PAIS_NO_DISPONIBLE`. | CM, CW, RM, RW | Selector de idioma en la cuenta, aparte del país. |
| **Listas:** `GET /idiomas` y `GET /paises` (moneda, hora, indicativo, `activo`). `GET /entorno` suma `pais`, `moneda`, `zona_horaria` e `idiomas`. | Todas | Ofrecer solo países con `activo: true`. |
| **Moneda:** `moneda` («COP») en la tarjeta y la ficha de la rifa, la rifa del rifador, la reserva y el pago. En inglés y portugués, los errores escriben «$ 10.000 COP». | Todas | En otro idioma, mostrar la moneda junto al monto. |
| **Textos legales:** `GET /textos-legales/{clave}` (`terminos`, `terminos-rifadores`, `politica-datos`) con `version`, `corto` y `puntos`. En una traducción, `vale: false` y un `aviso`: en Colombia vale el español. | CM, CW, RM, RW | Leerlos de aquí, no escribirlos en la app. Mostrar `aviso`, y `revision_texto` mientras diga «Por revisar por abogado». |
| **Qué aceptó cada persona:** `GET /usuarios/yo/textos-legales` (`aceptados` con fecha y versión, y `pendientes`). Al completar los datos o registrarse para rifar queda anotado solo. | CM, CW, RM, RW | Si hay `pendientes`, mostrarlos y aceptar con `POST` (`clave`, `version`, `idioma` en que se leyó). 409 `TEXTO_CON_OTRA_VERSION`: volver a cargar el texto. |

Quien aceptó antes de hoy sale con los textos en `pendientes`: no sabemos qué versión leyó y no se inventa. Avisos, correos, PDF y el
reglamento de la rifa siguen en español.

## 25/12/2026 · Respaldo de entrega, pagos que salen solos y regalos

64 operaciones nuevas. Módulos `respaldo` y `regalos`; migraciones `respaldo_0001`, `dinero_entrega_0004` y `regalos_0001`.
Aditivo, salvo lo marcado con ⚠.

⚠ **Para publicar hace falta el respaldo firmado o una póliza.** `POST /rifador/rifas/{codigo}/publicacion` responde 409 si
falta (`RESPALDO_SIN_FIRMAR` o `RESPALDO_SUPERA_TOPE`). Las rifas que ya estaban publicadas siguen igual, sin respaldo.

⚠ **Quien debe una entrega, un regalo o plata del respaldo no crea ni publica rifas** (409 con el motivo). Sale también en
los requisitos del rifador.

El respaldo ocupa el puesto «Entrega respaldada» de las cinco garantías: nunca es una sexta. **No escribir «seguro» ni
«póliza» al hablar de él.** Los textos llegan escritos.

### Respaldo · compradores (C2, C12 y verificador)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Verificar un código:** `GET /respaldos/{codigo}`, sin sesión. 404 `RESPALDO_NO_EXISTE` si no es de Clover o todavía no está activo. | CW, CM | Pantalla del código `RC-…`. Mostrar el mensaje del 404 tal como llega. |
| **En la ficha:** la fila `poliza_vigente` puede llegar como «Entrega respaldada», con `dato` «Respaldo RC-…» y su `comprobante`. Una rifa «verificada» puede traerla cumplida. | CW, CM | No fijar el título: usar el que llega. |
| **Pedir que Clover responda:** `GET` y `POST /premios/{boleto_id}/respaldo` (`motivo`: `no_entregado`, `otra_cosa`, `danado`; `direccion`). El `GET` dice si ya se puede y cómo va el caso. | CW, CM | Botón cuando se pueda; después, el seguimiento. En un combo va el premio, como en las demás rutas del premio. |
| **Equivalente y recibido:** `POST …/respaldo/respuesta` (`acepta`) y `POST …/respaldo/recibido`. | CW, CM | Mostrar la propuesta y «Ya lo recibí». |
| **Declaración:** `PUT /premios/{boleto_id}/declaracion` funciona también si el premio lo compró Clover, aunque el rifador nunca haya agendado. | CW, CM | Pedirla en ese caso. |

### Respaldo · rifadores (R11, R13, R16)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Tercera opción en R11:** `modo: "respaldo"` en `PUT /rifador/rifas/{codigo}/poliza` y en `POST /simulaciones`. Va incluido en la comisión: `prima` 0. Errores: `RESPALDO_NO_DISPONIBLE`, `RESPALDO_SUPERA_TOPE`. | RW, RM | Ofrecerla hasta el tope (hoy $ 50.000.000, sumando los premios del combo). |
| **Firmar el compromiso:** `GET /rifador/rifas/{codigo}/respaldo`, `POST …/respaldo/codigo` y `POST …/respaldo/firma` (`codigo` de 4 dígitos y `acepta`). El código sirve 10 minutos. | RW, RM | Antes de publicar. Mostrar el compromiso completo. |
| **Si pasa del tope:** `PUT …/respaldo/poliza` (la de una aseguradora) o `POST …/respaldo/tope` (hablar con Clover). | RW, RM | Las dos salidas cuando se supera el tope. |

### Respaldo · panel

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Lista y detalle:** `GET /admin/respaldos` (`segmento`: `por_atender`, `activos`, `cerrados`) y `/admin/respaldos/{codigo}`. | P | Permiso `respaldos.ver`. |
| **Caso:** `GET /admin/respaldos/casos/{caso}` y, en orden, `POST …/llamadas`, `PUT …/cotizacion`, `POST …/compra` (se llama dos veces, dos personas distintas; `MISMA_PERSONA`), `PUT …/cita` y `POST …/entrega`. Además `…/compra/rechazo`, `…/rifador-entrego` y `…/cobros`. | P | `respaldos.gestionar`, y para la compra `respaldos.aprobar`. Seguir el estado que llega. |
| **Fondo:** `GET /admin/respaldos/fondo` y `POST …/fondo/aportes`. | P | Aportes y cobros: `respaldos.pagar`. El aporte lo aprueba otra persona. |
| **Tope, póliza y anulación:** `POST /admin/respaldos/{codigo}/tope`, `…/tope/rechazo`, `…/poliza` y `…/anulacion` (cancela la rifa y devuelve la plata). | P | Tope mayor y anulación crean un pedido que aprueba otra persona. |
| **Desembolsos:** el desglose trae aparte `premio_que_compro_clover`; ya no se mezcla con los contracargos. | P | Agregar la línea si es mayor que cero. |

### Pagos que salen solos (A7, R17)

Hasta $ 20.000.000 y con todo en orden, el pago al rifador queda con fecha y sale a las 18:00 del día hábil. Con cualquier duda
lo aprueba una persona, como hoy. Por encima, dos.

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Segmento `solos`** en `GET /admin/finanzas/desembolsos`, con `por_salir_solos` en la respuesta y `solo` en cada fila. ⚠ Los que tienen fecha de salida ya no están en `por_aprobar`. | P | Pestaña nueva. |
| **Por qué salió o no:** `por_que_salio_solo` en el detalle, con cada comprobación. | P | Pintar la lista como llega. |
| **Frenar uno:** `POST /admin/finanzas/desembolsos/{codigo}/freno` (`motivo`). Hasta las 17:30: después, `FRENO_FUERA_DE_HORA`. Pasa a una persona y no vuelve a salir solo. | P | `finanzas.pedir`. Mostrarlo si la acción `frenar` llega disponible. |
| **Interruptor:** `GET /admin/finanzas/pagos-solos` y `POST …/pagos-solos/apagado` (`motivo`). Apagar es inmediato; encender es cambiar un parámetro, con dos personas. | P | Apagar pide `finanzas.pedir` y `finanzas.aprobar`. |
| **En la liquidación del rifador:** `sale_solo`, `pagos_solos_texto` y `programado_para` con la hora de salida. | RW, RM | «Sale hoy a las 6:00 p. m.». |

### Regalos · compradores

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Ver regalos:** `GET /regalos` (los míos), `GET /rifas/{codigo}/regalos` y `GET /regalos/{codigo}`. Solo los ve quien compró en esa rifa; a los demás, 404. | CW, CM | No anunciarlos en la ficha pública: un regalo no se usa para vender. |
| **Si gané:** `PUT /regalos/{codigo}/datos` (7 días; en dinero con `medio: "cuenta"` se pide también `documento` del titular), `POST …/confirmacion`, `POST …/no-llego` y `GET …/ganadores/{id}/archivo?que=prueba` o `reclamo`. | CW, CM | Decir que los datos solo los ve ese rifador. |
| **Comprobar:** `GET /regalos/{codigo}/prueba`, `…/lista.json` y `…/documento.pdf`, sin sesión. Antes de elegir, 409 `REGALO_SIN_ELEGIR`. | CW, CM | Verificador: los pasos llegan escritos, con alias. |

### Regalos · rifadores

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Crear:** `GET` y `POST /rifador/rifas/{codigo}/regalos`. Hasta 20 personas por ronda y 5 rondas por rifa. `tipo: "dinero"` sirve desde el 26/12/2026: lo pasa el rifador, directo a quien gana. Si el panel lo apaga, responde `REGALO_DINERO_APAGADO`. | RW, RM | Mostrar «Dinero» según `tipos[].disponible`, con su `nota`. Mandar una `clave_cliente` por intento. |
| **Antes de elegir:** `PUT /rifador/regalos/{codigo}/fecha`, `POST …/eleccion` (ahora mismo) y `POST …/cancelacion`. | RW, RM | Botones del regalo programado. |
| **Entregar:** en `…/ganadores/{id}/`: `GET datos`, `POST lectura` (qué lee el sistema en la prueba), `POST prueba` y `POST respuesta`. Tres días desde que la persona deja sus datos. | RW, RM | El rifador ve alias; los datos de entrega solo con `GET datos`, que queda anotado. |
| **Perfil público:** `regalos: {cumplidos, total, texto}` o `null`. | CW, CM, RW, RM | «5 de 5 a tiempo». |

### Regalos · panel

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Lista, detalle y métricas:** `GET /admin/regalos` (`por_resolver`, `en_curso`, `cumplidos`, `todos`), `/{codigo}` y `/metricas`. | P | Permiso `regalos.ver`. |
| **Comprobar y detener:** `GET /admin/regalos/{codigo}/comprobacion` y `POST …/detencion`. | P | Detener pide `regalos.gestionar`. |
| **Por persona:** en `…/ganadores/{id}/`: `resolucion`, `prueba/aceptacion`, `prueba/pedido`, `ultimo-plazo`, `mensaje`, `freno/levantamiento` y `sancion`. | P | La sanción la aprueba otra persona, con `sanciones.decidir`. |

### Descargas

`GET /respaldos/{codigo}/documento.pdf` (público), `GET /regalos/{codigo}/documento.pdf` (público) y
`GET /admin/respaldos/reporte.{pdf,xlsx,csv}` (`respaldos.ver`). Salen en las listas de documentos que ya existen; los regalos, solo en
las del rifador y del panel.

## 25/12/2026 · Avisos

6 operaciones nuevas. Migración `0028`. Aditivo, salvo lo marcado con ⚠.

Cada hecho (compra, sorteo, resultado, premio, entrega, devolución, revisión, dinero, mensaje, pregunta, reclamo,
seguridad) deja **un** aviso en la app. Según el tipo y las preferencias, sale además por correo y al celular. De 21:00 a
07:00 al celular solo llega lo urgente; lo demás espera a la mañana.

⚠ **Preferencias:** `GET /usuarios/yo/notificaciones` trae más campos y `fijas` ahora es `["resultados", "premios"]`. No
comparar el objeto completo ni asumir una sola fija.

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Centro de avisos:** `GET /avisos?app=compradores` o `rifadores`, paginado, lo más nuevo primero; `solo_no_leidos=true` filtra. Cada aviso trae `icono`, `titulo`, `detalle`, `leido`, `creado_en` y `enlace`. | CM, CW, RM, RW | Mandar siempre su `app`. Mostrar los textos como llegan. |
| **`enlace`:** `{pantalla, ruta, datos}` o `null`. | CM, CW, RM, RW | Las webs navegan a `ruta`; las del celular deciden con `pantalla` y `datos`. Si es `null` o no conocen la `pantalla`, el aviso no abre nada. |
| **Entre personas y grupos:** tipos `amistad`, `solicitud_mensaje` y `grupo` (invitación, alguien pide entrar, te aceptaron). Solo llevan el alias; en la app y al celular, nunca por correo; los apaga `mensajes`. Rechazar o bloquear no avisa. Varios seguidos son un aviso: «3 personas quieren escribirte». | CM, CW, RM, RW | Pantallas nuevas en `enlace`: `persona` (`alias`), `rifador`, `mi_perfil`, `solicitudes`, `invitaciones`, `grupo_solicitudes`, `conversacion` y `mensajes`. En las webs, `solicitudes` e `invitaciones` llevan hoy a `/mensajes`. Los avisos de grupos de quien rifa salen en las dos apps. |
| **No leídos:** `GET /avisos/no-leidos` → `{no_leidos}`, para el punto de la campana. | CM, CW, RM, RW | Pedirlo al abrir la app y al volver a ella. |
| **Marcar leídos:** `POST /avisos/{aviso_id}/lectura` y `POST /avisos/lectura` (todos). Responden `{no_leidos}`. | CM, CW, RM, RW | Al tocar un aviso y en «Marcar todos». Leer un chat ya marca los suyos. |
| **Preferencias nuevas** en `GET` y `PUT /usuarios/yo/notificaciones`: `seguidos` (rifas de quien sigo), `correo` (recibirlas también por correo) y `premios` (fija). | CM, CW | Conectar los interruptores. Los de pagos y premios no se apagan. |
| Para quien rifa: `preguntas`, `revisiones`, `sorteo_entrega` y `resumen_ventas` (apagada al comienzo; llega a las 20:00). | RM, RW | Conectar los interruptores. |
| **Notificación al celular:** trae el mismo `enlace` del aviso en sus datos. Todavía no hay proveedor: por ahora es simulada. | CM, RM | Registrar el dispositivo como hoy y abrir `enlace` al tocarla. |
| **Correo que rebota:** pedir un código a una dirección que devuelve los correos responde 422 `CORREO_REBOTA`. | CM, CW, RM, RW, P | Mostrar el mensaje y ofrecer otro correo o el celular. |
| **Volver a escribirle a un correo:** `POST /admin/avisos/correos-bloqueados/liberacion` con `correo` (204; 404 `CORREO_SIN_BLOQUEO`). | P | Permiso `avisos.rebotes`. |

`POST /avisos/correo/ses` es solo para Amazon: ninguna app lo llama.

## 25/12/2026 · Revisión automática y Descubrir según el gusto

20 operaciones nuevas. Migración `0029`. Aditivo, salvo lo marcado con ⚠.

⚠ **Nadie queda rechazado por una máquina.** `POST /rifador/verificacion` ya no responde `rechazada`: si el proveedor de
identidad no la da por buena, queda `en_revision_manual` y decide una persona. Las cuatro áreas de la revisión
automática nacen en observación, así que por ahora toda identidad la ve alguien del equipo.

⚠ **`puntaje_partes` de `GET /descubrir`** trae otras claves: `gusto`, `cierra_pronto`, `interesa`, `nueva` y `variedad`
(antes `interes`, `seguido`, `sorteo` y `novedad`). Seguir a un rifador ya no suma puntos: para eso está la pestaña
«Siguiendo».

### Descubrir (C17, C18)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **«Lo que te gusta»:** `GET`, `PATCH` y `DELETE /cuenta/gustos`, y `PUT /cuenta/gustos/categorias/{categoria}` con `ajuste` (`mas`, `normal`, `menos`, `nunca`) o `elegida`. Trae `usamos` y `no_usamos` ya escritos. | CW, CM | Conectar la pantalla. `DELETE` borra lo aprendido; lo elegido se queda. |
| **Por qué lo veo:** `por_que` en cada video («Porque te gustan las motos») y `GET /videos/{codigo}/por-que`. | CW, CM | Mostrar los textos como llegan. |
| **«No me interesa»** acepta `?premio=` para descartar solo un premio de un combo. | CW, CM | Ofrecerlo en los combos. |
| Los videos suman `cierre_ventas_en`. | CW, CM | «Cierra en…». |

### Panel

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Resumen y áreas:** `GET /admin/revision-automatica` y `/areas/{area}` (`identidad`, `papeles`, `videos`, `rifas`). `estado`: `encendida`, `observacion`, `apagada` o `sin_respuesta`. En rifas, las verdes cuentan en `listas_para_aprobar` y no en `sistema`. | P | Permiso `revision.ver`. Falta que una persona apruebe las listas. |
| **Interruptor:** `POST …/areas/{area}/apagado` es inmediato; `…/encendido` crea un pedido que aprueba otra persona (202). `…/reintento` es «Intentar ahora» y `GET …/simulacion?clave=&valor=` dice qué habría cambiado en 7 días. | P | Motivos `revision_apagar` y `revision_encender`, explicación de 20 caracteres. Los mínimos se cambian en Configuración. |
| **Casos y muestra:** `GET …/casos`, `…/casos/{codigo}`, `…/muestra` y `POST …/muestra/{codigo}/respuesta`. | P | «No, se equivocó» pide `condicion` y `explicacion`. |
| **En las colas:** `revision_automatica` (`color`, `texto`, `razones`) en cada verificación, en el detalle de la rifa (con `premios` por id) y en el del video. `null` si no se revisó. | P | Mostrar el color y las razones. |
| ⚠ **Aprobar algo frenado** pide explicación de 20 caracteres (`REVISION_FRENADA`): `nota` en identidad, `motivo_detalle` en rifas y videos, y `explicacion`, nueva, al aprobar un premio. También al aprobar una rifa con papeles frenados. Solo pasa con el área encendida. | P | Pedirla cuando `accion` sea `frenada`. |
| **Descubrir:** `GET /admin/descubrir`, `POST /admin/descubrir/pesos` (los cinco suman 100; aprueba otra persona) y `POST /admin/descubrir/ejemplo`. | P | Permisos `descubrir.ver` y `descubrir.proponer`. |
| **Premios en el video:** `GET` y `PUT /admin/videos/{codigo}/premios`. Con menos de 85 % llegan `por_confirmar`. | P | «Falta confirmar 1 de 3». |

## 25/12/2026 · Personas, solicitudes de mensaje, grupos públicos y comunidad

17 operaciones nuevas. Migración `0027`. Todo es aditivo salvo lo marcado con ⚠.

⚠ **Entrar a un grupo por enlace o como seguidor ahora es pedirlo.** `POST /grupos/{ident}/union` responde 200 con
`mi_estado: "solicitado"` y la persona no lee nada hasta que un administrador la acepte. Con invitación entra directo,
como antes. Quien salió solo vuelve si lo invitan (403).

⚠ **`GET /grupos/{ident}`** responde también a quien no está adentro (grupo público, o uno al que pidió entrar), con
`mi_rol: null` y `puede_escribir: false`. Decidir por `mi_estado`, no porque la respuesta sea 200.

⚠ **El alias automático** ya no sale del nombre: es `comprador.` y las últimas cifras del código. Los perfiles que ya
existían conservan el suyo. El alias es uno solo: cambiarlo en `PATCH /usuarios/yo` o en `PATCH /cuenta/perfil-social` lo
cambia en los dos, en el chat y en los grupos (en la cuenta, solo si es un alias válido y está libre).

### Personas (C19, C21, C22, C23)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Amigos:** `GET /cuenta/amigos` (compradores que se siguen los dos). `PUT /seguimientos/{codigo}` suma `es_amigo`. `cifras` del perfil propio suma `amigos` y `rifadores`. | CW, CM | Conectar la pestaña y las cifras. |
| **Listas:** `GET /usuarios/{codigo}/seguidores` y `/seguidos` traen `total` y, por persona, `id`, `tipo` (`comprador` o `rifador`), `ciudad`, `lo_sigo`, `me_sigue` y `es_amigo`. Filtros `tipo` y, en seguidores, `sin_seguir=true` («Seguir también»). | CW, CM, RW, RM | Dejar de contar la página. |
| **Privacidad:** `mostrar_ciudad`, `mostrar_grupos` y `mostrar_rifas`, apagados al empezar, con sus textos de ayuda. | CW, CM | Tres interruptores más. |
| **Perfil de un comprador:** `id`, `en_clover_desde`, `seguidores`, `ciudad`, `grupos`, `rifas` («Va por estas rifas», con `tu_tambien`), `en_comun.texto`, `me_sigue`, `es_amigo` y `como_escribirle` (`directo`, `solicitud` o `no`). Lo que la persona no muestra llega en `null`. Ciudad, grupos y rifas llegan solo a otro comprador con sesión. Los premios suman `foto_url` y `ganada_texto`. | CW, CM | Con `solicitud`, mostrar «Escribir» y avisar que llega como solicitud. |
| **Bloqueados:** `bloqueado_en` y `desde_texto`. | CW, CM | Mostrar la fecha. |
| **Comunidad:** `GET /comunidad` (personas con su `razon`, grupos y `compartir`) y `GET /comunidad/busqueda?q=` (principio del alias o parte del nombre de un grupo, 3 letras o más). Solo compradores mayores de edad. | CW, CM | Pantalla «Tu gente en Clover». |

### Mensajes (C24, C25)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Solicitudes:** a quien eligió «Personas que sigo» ya se le puede escribir: `POST /conversaciones` crea una solicitud en vez de dar 403 (con «Nadie» sigue el 403). Cabe un mensaje, sin fotos (`SOLICITUD_PENDIENTE`, `SOLICITUD_SIN_FOTOS`). | CW, CM | Leer `solicitud` en la conversación y mostrar su `aviso`. |
| **Quien la recibe:** `GET /mensajes/solicitudes`, `POST /mensajes/solicitudes/{ident}/aceptacion`, `/rechazo` y `/bloqueo`. `GET /mensajes/contador` suma `solicitudes`. No aparece en la bandeja, en los no leídos ni en el tiempo real hasta aceptarla. | CW, CM | Pantalla «Solicitudes». Al rechazar no se avisa a la otra persona. |
| Personas del chat y filas de la bandeja suman `foto_url`. | CW, CM, RW, RM | Usarla si llega. |

### Grupos (C26, C27, R25)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Públicos:** `publico` y `categoria` (grupo del catálogo, obligatoria si es público) al crear y editar. `GET /grupos/publicos?q=&categoria=`. | CW, CM, RW, RM | Agregarlo al formulario. |
| **Pedir entrar:** `union`, `DELETE /grupos/{ident}/solicitud`, y `solicitudes_enviadas` en `GET /grupos`. Quien administra: `GET /grupos/{ident}/solicitudes`, `POST …/solicitudes/{persona}/aceptacion` y `/rechazo`, y `solicitudes_pendientes` en el grupo. | CW, CM, RW, RM | Botón «Pedir entrar» con `puedes_pedir`; lista para quien administra. |
| **Invitar:** `GET /grupos/{ident}/invitables?q=` (a quienes sigo; un rifador, sus seguidores) y `GET /grupos/para-invitar?usuario=` (mis grupos, desde un perfil). | CW, CM, RW, RM | Usar `recibe_invitaciones`, `ya_invitado` y `en_el_grupo` o `ya_esta`. |
| **Foto:** `GET /grupos/{ident}/foto` (con sesión). **En mi perfil:** `en_perfil` en `PATCH /conversaciones/{ident}/ajustes`. | CW, CM, RW, RM | Usar `foto_url` como llega. |
| **Cerrar:** `POST /grupos/{ident}/cierre`, solo quien lo creó. No se puede deshacer. | CW, CM, RW, RM | Pedir confirmación. |

### Rifador (C19)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Entregas:** `entregada_en`, `entregada_texto`, `ciudad`, `foto_url`, `categoria` y `entregas` (una por premio en un combo). `ciudad` es `null` si la dirección del acta no dice un municipio reconocible; nunca llega la dirección. | CW, CM | Mostrar lo que llegue. |
| **Rifas activas y pasadas:** `foto_url`. La foto es `GET /rifas/{codigo}/portada`, sin sesión. El perfil suma `grupos` (los que abrió para sus seguidores). | CW, CM | Usar la foto y el botón «Pedir entrar». |

Ya existían y no cambian: abrir un chat, enviar fotos y rifas, silenciar y archivar.

## 24/12/2026 · Módulo «transparencia» integrado: sorteo con número aleatorio, boletos sellados y transmisión

46 operaciones nuevas, todas aditivas. Con lotería nada cambia de forma. Todo es **simulado** en ensayo (sello, número y
transmisión). Migraciones `0024` a `0026` y la rama del módulo: la base de desarrollo necesita
`python -m scripts.migrar`. Cada ruta por mesa: `backend/app/modulos/transparencia/ENTREGA.md`.

⚠ **Regla para todas las apps:** una rifa trae `tipo_sorteo`: `loteria` o `gna` (número aleatorio). Con `gna`:

- Los objetos `loteria` y sus códigos llegan en `null`; los textos con el nombre dicen «Número aleatorio».
- No hay premio mayor, serie, fuentes ni acta de la lotería. En su lugar, `transaccion` y la prueba del sorteo.
- La fecha y la hora las elige el rifador. Si se reprograma, boletos y sorteo ya traen la fecha nueva.

### Compradores (C2, C7, C8, C11 y mesas TC1–TC5)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Sello del boleto:** `GET /boletos/{id}/sello`, `/boletos/{id}/comprobante.pdf`, `/boletos/{id}/sello/prueba.ots`. La huella existe desde que se aprueba el pago; el sello llega después, por lotes. | CW, CM | Mostrar el estado que llega, sin prometer hora. |
| **Verificador público:** `GET /verificador/{codigo}/sello`, `POST /verificador/pdf`, `POST /verificador/reportes`, `GET /verificador/{codigo}/datos.json`, `/prueba.ots`. | CW, CM | Agregarlo a la pantalla de verificar. |
| **Sorteo:** `GET /rifas/{codigo}/sorteo-en-vivo` (los dos tipos), `/rifas/{codigo}/prueba-sorteo` (solo `gna`), `/rifas/{codigo}/lista-vendidos` y `.json`. | CW, CM | Enlazarlos en la ficha y en el resultado. |

### Rifadores (R9, R13, R15 y mesas TR1–TR3)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Tipo de sorteo:** `GET` y `PUT /rifador/rifas/{codigo}/tipo-sorteo`. Los dos tipos sirven en todos los tamaños, también con 100.000 boletos (con lotería, la primera cifra sale de la serie). La opción `gna` trae `hora_desde`, `hora_hasta` y `hora_por_omision`. | RW, RM | Preguntarlo antes de la lotería. Si `gna` no está disponible, mostrar la razón que llega. |
| **`PUT /rifador/rifas/{codigo}/sorteo`** acepta `hora` (`HH:MM`, de Colombia; por omisión 20:00), solo con `gna` y entre las 08:00 y las 22:00: fuera de ahí, `HORA_FUERA_DE_FRANJA` (422, con `desde` y `hasta`). También rige al pedir una nueva fecha. Mandar lotería con `gna` es `SORTEO_SIN_LOTERIA`; mandar hora con lotería, `HORA_DE_LA_LOTERIA` (422). | RW, RM | Con `gna`, pedir fecha y hora; no pedir lotería. |
| **Día del sorteo y sellos:** `GET /rifador/rifas/{codigo}/dia-sorteo`, `POST …/reprogramaciones`, `GET …/sellos` y `…/sellos.csv`. | RW, RM | Pantallas nuevas. |

### Panel (A6, A8, A12 y mesas TA1–TA4)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Reprogramar** (`POST /admin/transparencia/sorteos/{codigo}/reprogramaciones`): `acto` ya es optativo. Rifa autorizada: acto y una segunda persona que confirma, como antes. «Verificada por Clover»: `motivo` de 10 caracteres o más, sin acto (`ACTO_NO_APLICA`), y la fecha queda puesta de una vez. La vista del sorteo lo dice en `reglas_reprogramacion`. | P | Pintar el formulario según `reglas_reprogramacion`. |
| **Avisos a la autoridad:** `GET /admin/transparencia/avisos-autoridad` (`solo_pendientes`) y `avisos_autoridad` en la vista del sorteo. Sin correo configurado quedan pendientes y salen solos al ponerlo. Las verificadas no avisan: ahí llega `null`, igual que `publicacion.autoridad`. | P | Mostrar cuántos esperan y el `mensaje`. |
| **Grabación y cortes:** `grabacion` trae `guardada_hasta` y `guardada_hasta_texto`; la transmisión y su reporte traen `cortes: {principal, alterna, total}`. El reporte `transmisiones` de Fiscalización suma las columnas `cortes_principal` y `cortes_alterna`. | P, CW, CM | Mostrar la fecha y los cortes por señal. |
| **Parámetros nuevos (A11):** `gna_hora_desde`, `gna_hora_hasta`, `gna_hora_omision` y `grabacion_meses_guardada` (24, por confirmar con el abogado). `correo_autoridad` llega vacío y se puede dejar vacío. | P | Nada. |
| **Conducir el sorteo:** `/admin/transparencia/sorteos…`, `/transmisiones…`, `/lotes…`, `/autoridad/…`. Arma una persona y confirma otra; el número lo pide el servidor. Si el boleto que salió no se vendió, la decisión también es de dos personas. | P | Pantallas nuevas. |
| ⚠ **A6 no captura resultados con `gna`:** `puedes_capturar` es `false` y la captura responde `SORTEO_SIN_CAPTURA` (409). El resultado queda confirmado con la prueba. | P | Llevar a la pantalla del sorteo con número aleatorio. |
| ⚠ **Premio no vendido con `gna`:** «sortear de nuevo» no se decide en A8, sino en el sorteo: `SE_REPROGRAMA_EN_TRANSPARENCIA` (409). | P | Igual. |
| **Reportes de Fiscalización:** `POST /fiscalizacion/exportaciones` acepta `sorteos-y-pruebas`, `boletos-sellados` y `transmisiones`, en PDF, Excel y CSV. `desde` y `hasta` son la fecha del sorteo, de la huella y de la transmisión. Boletos sellados admite 100.000 filas (`EXPORTACION_MUY_GRANDE`). | P | Agregarlos a la lista de reportes. |
| **Comprobantes de la ficha de Fiscalización:** con `gna` viene `prueba_sorteo` en lugar de `acta_resultado`. Pedir el acta responde `ACTA_SOLO_CON_LOTERIA` (409). | P | Pintar los que lleguen. |
| **Factura y póliza del premio:** quien fiscaliza ya puede abrir `GET /archivos/{ref}/contenido` de esas dos, y solo de las rifas que ve; queda «Consultó» en la bitácora. Lo demás, y los datos en `GET /archivos/{ref}`, siguen en 404. | P | Botón «Ver» en la ficha. |
| **`X-Huella`** (SHA-256 del archivo) en `POST /admin/bitacora/exportaciones`, igual que en Fiscalización. El navegador ya puede leer `X-Huella`, `X-Filas`, `X-Exportacion` y `Content-Disposition`. | P | Mostrarla al terminar la descarga. |

## 24/12/2026 · Descargas: qué hay para bajar en cada pantalla

Módulo nuevo `documentos`. Todo es aditivo. **Cada lista** responde `{documentos: [{clave, titulo, detalle, formatos, disponible,
ruta}]}`: `ruta` va en el primer formato (los otros, la misma ruta con otra extensión, sin tocar lo que sigue a `?`) y, si
`disponible` es `false`, `detalle` dice por qué. La descarga llega con `Content-Disposition: attachment` y su nombre. Se piden con el
mismo token de siempre: no sirven como enlace suelto, salvo las públicas. Lo ajeno responde 404.

### Compradores (C2, C6, C8, C11, C14, C16)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Del pago:** `GET /pagos/{referencia}/documentos` y `/pagos/{referencia}/` + `comprobante.pdf`, `boletos.pdf` (todos los de la compra), `devolucion.pdf`. | CW, CM | Pintar la lista en el detalle del pago. `boletos.pdf` con 100 boletos tarda varios segundos: mostrar que está cargando. |
| **Del premio:** `GET /premios/{boleto_id}/documentos` y `/premios/{boleto_id}/` + `acta.pdf`, `declaracion.pdf`. En un combo hay una fila por premio y `ruta` ya trae `?premio=<id>`. | CW, CM | Usar `ruta` tal como llega. |
| **Públicos de la rifa:** `GET /rifas/{codigo}/documentos`, `/rifas/{codigo}/reglamento.pdf` y `/rifas/{codigo}/acta-resultado.pdf` (`?intento=`; con el resultado confirmado). El acta solo dice «Es de Laura R.» si la pide quien ganó con su sesión. | CW, CM | Enlazarlos en la ficha y en los resultados. |
| **De la cuenta:** `GET /cuenta/reclamos/{numero}/respuesta.pdf` y `/cuenta/autorizaciones.pdf`. | CW, CM | Botón «Descargar». |
| **Textos legales:** `GET /legales/{terminos, terminos-rifadores, politica-datos}.pdf`, sin sesión. | CW, CM, RW, RM | Enlazarlos donde hoy hay texto fijo. |
| **Solo con `transparencia` activo:** `/rifas/{codigo}/prueba-sorteo.pdf` y `.zip` (trae la lista de boletos en JSON) y `/boletos/{id}/prueba-sello.pdf`. | CW, CM | Mostrarlos si salen en la lista. |

### Rifadores (R11, R12, R14, R15, R17, R18)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **De mi rifa:** `GET /rifador/rifas/{codigo}/documentos` y `/rifador/rifas/{codigo}/` + `reglamento.pdf`, `afiche.pdf`, `numeros-disponibles.pdf`, `comprobante-publicacion.pdf`, `reporte-ventas.{pdf,xlsx,csv}`, `reporte-previo.{pdf,xlsx}`, `liquidacion.pdf`, `transferencia.pdf`. Los reportes llevan alias, nunca nombres ni documentos. | RW, RM | Pintar la lista en la rifa. |
| **Extracto:** `GET /rifador/extracto.{pdf,xlsx}?desde=&hasta=` (por omisión, lo corrido del mes; máximo un año). Con fecha pasada, las cuentas son a ese día. | RW, RM | Elegir fechas en «Pagos». |
| **Soporte:** `GET /rifador/soporte/{numero}/respuesta.pdf`. | RW, RM | Botón «Descargar». |
| **Topes:** el reporte previo en PDF llega a 5.000 boletos vendidos (después, `PDF_MUY_LARGO` 422 y va en Excel); los números disponibles, los primeros 3.000 (el título lo dice); Excel y CSV de ventas, las 20.000 compras más recientes. | RW, RM | Ofrecer Excel. |

### Panel (A3, A5, A6, A7, A11)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **De la rifa:** `GET /admin/rifas/{codigo}/documentos` (solo trae lo que el rol puede bajar) y `/admin/rifas/{codigo}/` + `solicitud-autorizacion.pdf` (`autorizaciones.ver`), `derechos.pdf` (`finanzas.ver`), `reporte-previo-autoridad.{pdf,xlsx}` (`sorteos.ver`), `acta-entrega.pdf` y `declaracion.pdf` (`entregas.ver`; en un combo, `?premio=<id>`, que ya viene en `ruta`). Con `fiscalizacion.ver` se bajan todas. Quien compró sale con su nombre y su documento terminado en…. `declaracion.pdf` es el texto para firmar, no la copia firmada. Quien solo fiscaliza ve las rifas radicadas. Una rifa «Verificada por Clover» no tiene solicitud ni derechos: `RIFA_SIN_TRAMITE`. | P | Pintar la lista en la ficha de la rifa. |
| **De Finanzas** (`finanzas.ver` o `fiscalizacion.ver`): `GET /admin/finanzas/corte.{pdf,xlsx,csv}`, el último corte rifa por rifa (`CORTE_SIN_LEER` 404 si no hay), y `GET /admin/finanzas/conciliacion/{codigo}/partidas.{pdf,xlsx,csv}`. Los CSV traen las columnas que ya usa el panel: `codigo,nombre,boletos,valor,pagos,pasarela,contracargos,diferencia,partidas_abiertas` y `codigo,usuario,detalle,valor,estado,nota`. | P | Conectar «Descargar corte de la pasarela» y «Exportar partidas». |
| **De una decisión:** `GET /admin/aprobaciones/{codigo}/acta.pdf`, cuando la segunda persona ya aprobó. | P | Botón «Descargar acta». |
| **Bitácora:** cada descarga del panel queda como `documento.descargado` (qué documento y en qué formato). | P | Nada. |

## 24/12/2026 · Documentos con la marca: boleto, reportes y actas

Los archivos salen de `backend/app/documentos/` (guía: `docs/documentos.md`). Las rutas no cambian.

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Boleto en PDF** (`GET /boletos/{id}/comprobante.pdf`, módulo `transparencia`): diseño nuevo. La huella del archivo se anota al descargarlo la primera vez, o cada noche. Si la rifa cambia, el archivo viejo **sigue saliendo como válido** en el verificador. | CW, CM | Nada. |
| ⚠ **Fiscalización y bitácora también en Excel:** `formato` acepta `pdf`, `xlsx` y `csv` en `POST /fiscalizacion/exportaciones` y `POST /admin/bitacora/exportaciones`. | P | Agregar «Excel» a los formatos. |
| ⚠ **El CSV va limpio:** ya no trae la primera línea «# Clover · …». La primera fila son las claves. Quién exportó y la huella quedan en el PDF, en la hoja «Acerca de» del Excel y en `GET /fiscalizacion/exportaciones`. | P | No saltarse la primera línea. |
| ⚠ **`PDF_MUY_LARGO`** (422): un PDF admite 2.000 registros; `detalles.total` y `detalles.maximo`. | P | Mostrar el mensaje y ofrecer Excel. |
| **Nombres:** `clover-<qué es>-<código>[-<fecha>].<ext>`, por ejemplo `clover-reporte-ventas-2026-10-01-2026-12-24.xlsx`. | P, RW, RM, CW, CM | Usar el nombre de `Content-Disposition`. |

## 24/12/2026 · Combos: varios premios en una rifa, para una sola persona

La **forma** es aditiva y las rifas de un solo premio responden igual: `es_combo: false`, `premios: []` en las listas y
ningún parámetro nuevo obligatorio. En un combo, el nombre (`nombre`, `nombre_premio` o `titulo`) y `valor_premio` siguen llegando: son el
nombre del combo y la **suma** de los premios. Tres migraciones nuevas (`0022`, `dinero_entrega_0003`, `0023`): la base
de desarrollo necesita `python -m scripts.migrar`. Ejemplo sembrado: `RF-00188` (3 premios, «Verificada por Clover»).

Un premio en una lista: `{id, orden, nombre, detalle, categoria, categoria_codigo, valor, valor_texto}`; `orden` 1 es la
portada. `tipo` es `vivienda`, `vehiculo` o `articulo`.

### Compradores (C1–C16, C17, C24, C30)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Tarjetas y listas:** `es_combo` y `premios` en `GET /rifas`, Descubrir, perfiles, tarjetas del chat, la reserva, el pago, los boletos, el verificador y el resultado. | CW, CM | Si `es_combo`, mostrar los premios; si no, lo de siempre. |
| **Filtro** `combos=true\|false` en `GET /rifas`. `categorias` encuentra un combo por cualquiera de sus premios. | CW, CM | Agregar el filtro «Combos». |
| **Ficha** (`GET /rifas/{codigo}`): cada premio trae además `tipo`, `descripcion`, `datos` (área, habitaciones, barrio, ciudad, color, qué incluye), `fotos`, `portada`, `revisado`, `papeles_revisados`, `entrega_dias` y `entrega_texto`. En la rifa: `suma_texto` («3 premios por $ 10.200.000»), `quien_gana_texto` y `gastos` `{quien_paga, texto, impuesto}` (`null` si la rifa no lo dice). | CW, CM | Pintar la ficha del combo y «Gastos e impuestos». |
| **Premio ganado** (`GET /premios`, `GET /premios/{boleto_id}`): `combo` `{nombre, valor, total, entregados, faltan, texto, ayuda, premios}` (`null` si es un solo premio). La identidad y el código son **uno para todos**; la cita, la declaración y «Lo recibí» van **por premio**. `vivienda` trae `pasos`, `cita` y `gastos` si ese premio es vivienda. | CW, CM | Mostrar «Ya vas en 1 de 3» y el detalle de cada premio. |
| ⚠ **Al escribir en un combo, `?premio=<id>` es obligatorio** en `POST /premios/{boleto_id}/entrega/aceptacion`, `…/entrega/contrapropuesta`, `PUT …/declaracion` y `POST …/recibido`. Sin él, `PREMIO_REQUERIDO` (422). Al leer es optativo: llega el premio que sigue. | CW, CM | Mandarlo siempre que `combo` no sea `null`. |

### Rifadores (R7, R10, R12, R14–R17)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Uno o varios:** `PUT /rifador/rifas/{codigo}/modo-premio` `{es_combo}`. De 2 a 5 premios (parámetros). Errores `COMBO_CON_VARIOS_PREMIOS` (al volver a uno con varios) y `COMBO_LLENO`. | RW, RM | Conectar «Un solo premio» y «Un combo». |
| **`plan_premios`** en `GET /rifador/rifas/{codigo}`: `es_combo, nombre, nombre_automatico, minimo, maximo, cuantos, suma, suma_texto, listos_texto, premios, gastos, arreglos, entrega_texto`. Cada premio trae `datos`, `fotos`, `papeles`, `papeles_texto`, `listo`, `estado` (`por_revisar`, `aprobado`, `devuelto`), `motivos`, `observacion`, `puede_editar`, `chequeo` y `plazo_dias`. En una rifa de un premio trae ese. | RW, RM | Leer de aquí la lista, los avisos y qué corregir. |
| **Premios:** `POST …/premios`, `PUT …/premios/{id}` (con `?parcial=true` guarda lo que llegue) y `POST …/premios/{id}/evidencias` responden **el premio**. `DELETE …/premios/{id}`, `PUT …/premios/orden` y `PUT …/gastos` responden **la rifa**. | RW, RM | Actualizar la pantalla según el caso. |
| **En un combo, lo de cada premio va en el premio:** `PUT …/premio` solo guarda `nombre` (vacío: automático), `descripcion` y `video`; con categoría, valor o fotos responde `RIFA_ES_COMBO`. Los papeles van con `/premios/{id}/evidencias`; sin premio, `PREMIO_REQUERIDO`. | RW, RM | No mandar esos campos en un combo. |
| **Papeles por tipo:** artículo, `factura` y `serial`; vehículo, `factura` y `serial` con el `vin` de 17 caracteres; vivienda, `tradicion` (máximo 30 días), `avaluo` (máximo 12 meses, su valor manda) y `paz_y_salvo` (administración y predial). Errores `PAPEL_NO_APLICA`, `VIN_INVALIDO`, `FALTA_FECHA_PAPEL`, `FALTA_VALOR_AVALUO`, `TRADICION_A_NOMBRE_DE_OTRO`, `INMUEBLE_CON_LIMITACIONES`, `PAZ_Y_SALVO_INVALIDO`, `PREMIO_EN_DINERO`, `PREMIO_USADO`, `VALOR_PREMIO_INVALIDO`. | RW, RM | Pedir los papeles que diga `premios[].papeles`. |
| **Gastos:** `PUT …/gastos` `{quien_paga: "rifador"\|"ganador"}`, obligatorio en un combo. Si paga el rifador, el impuesto baja lo que le queda. En `POST /simulaciones`, `quien_paga_gastos` devuelve `impuesto_premio`. | RW, RM | Mostrar `gastos.filas` y `gastos.texto`. |
| **El mínimo se mide sobre la suma:** 30 % de lo emitido en «Verificada por Clover», 40 % con autorización. Si no alcanza, `arreglos` dice qué cambiar (`bajar_precio`, `agregar_premio`, `menos_boletos`). | RW, RM | Ofrecer los arreglos. |
| **Faltantes nuevos** (en `faltantes`, con `premio_id`): `COMBO_MINIMO`, `COMBO_LLENO`, `FALTA_QUIEN_PAGA_GASTOS`, `COMBO_SUPERA_RESPALDO` (tope de $ 50.000.000 sin póliza), `FALTA_TRADICION`, `FALTA_AVALUO`, `FALTA_PAZ_Y_SALVO`, `AVALUO_NO_COINCIDE`, `FALTA_DATO_VIVIENDA`, `FALTA_DECLARAR_SIN_DEUDAS`, `SERIAL_REPETIDO`. | RW, RM | Llevar al premio de `premio_id`. |
| **Corregir solo lo devuelto:** en una rifa devuelta, un premio aprobado no se edita (`PREMIO_YA_APROBADO`). | RW, RM | Usar `puede_editar`. |
| **Entrega por premio** (R16): `GET /rifador/rifas/{codigo}/entrega?premio=` trae `combo` y `vivienda`. `?premio=` es obligatorio al proponer, aceptar, registrar el acta y subir la declaración. Un acta con el serial de otro premio responde `ACTA_DE_OTRO_PREMIO`. | RW, RM | Entrar a la entrega desde cada premio. |
| **Vivienda:** `PUT /rifador/rifas/{codigo}/entrega/vivienda/{paso}`, con `paso` `tradicion`, `cita`, `escritura`, `registro` o `certificado` `{fecha, archivo_ref, notaria, hora, numero, a_nombre_de_quien_gano}`. En un combo, el acta de las llaves pide el certificado nuevo. Errores `TRAMITE_NO_APLICA`, `TRAMITE_NO_DISPONIBLE`, `TRAMITE_FUERA_DE_ORDEN`, `TRAMITE_INVALIDO`, `ESCRITURA_YA_FIRMADA`. | RW, RM | Conectar los pasos de la escritura. |
| **Pago (R17):** trae `combo`. La plata de un combo sale completa cuando Clover valida la última acta, nunca por partes. | RW, RM | Mostrar `combo.texto` y `combo.ayuda`. |

### Panel (A4, A6–A9, A11, A12)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Revisión por premio (A4):** `plan_premios` en la ficha. `POST /admin/rifas/{codigo}/premios/{id}/aprobacion` y `POST …/premios/devolucion` `{premios, motivos, motivo_detalle}`. Al devolver uno, los aprobados no se revisan otra vez. Errores `PREMIO_NO_CUMPLE`, `OTRO_PREMIO_NO_CUMPLE`, `RIFA_NO_EN_REVISION`, `PREMIO_YA_APROBADO`. | P | Botones por premio. |
| **Comprobaciones por premio:** en un combo la `clave` lleva el orden (`premio_valor:2`), con `premio_id`, `premio` y `hecha`. | P | Agrupar por premio; no pedir las que ya están `hecha`. |
| **Aceptar un papel que no cumple:** `POST …/premios/{id}/aceptacion` y otra persona en `…/aceptacion/aprobacion` o `…/aceptacion/rechazo`. Motivos `aceptar_papel_premio` y `rechazo_papel_premio`. Errores `REGLA_YA_CUMPLE`, `REGLA_NO_SE_ACEPTA`, `PAPEL_CAMBIO`. Motivos nuevos en `devolver_rifa`: `avaluo_vencido`, `tradicion_vencida`, `falta_paz_y_salvo`, `premio_con_limitaciones`. | P | Ofrecerlo si `chequeo[].aceptable`. |
| **Entregas (A8):** la lista sigue con una fila por rifa, ahora con `combo` y sus premios. `GET /admin/entregas/{codigo}?premio=` trae `combo`, `vivienda` y las comprobaciones del acta. `?premio=` es obligatorio al validar, pedir corrección o abrir incumplimiento. El reporte de premios suma `premio` y `premio_orden`. | P | Navegar por premio. |
| **Más plazo para una vivienda:** `POST /admin/entregas/{codigo}/prorroga`, una sola vez y con la escritura radicada (motivos `prorroga_vivienda`). Errores `PRORROGA_NO_APLICA`, `ESCRITURA_SIN_RADICAR`, `PRORROGA_YA_DADA`, `PRORROGA_TARDE`, `POLIZA_NO_CUBRE`. | P | Usar `vivienda.prorroga.se_puede` y `razon`. |
| ⚠ **Desembolso (A7):** espera **todas** las entregas. En un combo queda pedido solo al validarse la última acta, y quien la validó no puede aprobar el pago. | P | Mostrar `actas.premios`; no esperar que alguien lo pida. |
| **Resultado (A6):** con un premio ya entregado no se corrige: `CORRECCION_NO_PERMITIDA` (409) con `detalles.premios_entregados`. | P | Mostrar el mensaje. |
| ⚠ **Alerta de compra masiva (A9):** ya no salta con 30 boletos. Cuenta **varias compras** de la misma persona que suman más de 100 en 10 minutos. `sop_regla_compra_masiva` es `{ventana_minutos, boletos, compras}`; la evidencia suma `compras`. | P | Editar los tres números; las reglas `sop_regla_…` exigen todos sus datos, desde 1. |
| **Parámetros (A11):** `combo_minimo_premios` (2), `combo_maximo_premios` (5), `combo_tope_sin_poliza` (50.000.000), `vigencia_tradicion_dias` (30), `vigencia_avaluo_meses` (12), `impuesto_premio_pb` (2.000, por validar) y `prorroga_vivienda_dias` (15). | P | Nada. |
| **Fiscalización (A12):** `es_combo`, `premios` y `entrega.premios`. | P | Mostrar cada premio. |

## 24/12/2026 · Reglas y lugar (compra de hasta 100, compra mínima, cierre de ventas, plazos del premio y dónde se vende)

La **forma** es aditiva: solo se suman campos, filtros y errores. **Cambian de comportamiento** los puntos con ⚠. Tres
migraciones nuevas (`0019`, `0020`, `0021`): la base de desarrollo necesita `python -m scripts.migrar`.

### Compradores (C3–C6, C17, C30, C31)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| ⚠ **Hasta 100 boletos por compra** (antes 10): `max_numeros_por_compra` de `GET /rifas/{codigo}/numeros` llega en 100; `POST /rifas/{codigo}/reservas` y `GET …/numeros/azar` aceptan hasta 100. Pasado el límite, `LIMITE_NUMEROS` (422) con `detalles.maximo`. Los textos que enumeran boletos se abrevian a partir de 10 («0001, 0002… y 90 más»); las listas `numeros` y `boletos` siguen completas. | CW, CM | Leer el máximo de la API, nunca escribirlo en la app; probar la selección, el resumen y los boletos con 100. |
| **Compra mínima optativa por rifa:** `compra_minima` (1 = sin mínimo) y `pago_minimo` (pesos) en `GET /rifas` (cada tarjeta), `GET /rifas/{codigo}`, `GET /rifas/{codigo}/numeros` y las tarjetas de Descubrir y perfiles. `compra_minima_vigente` (ficha y números) es la que se exige **ahora**: baja a 1 cuando quedan menos boletos disponibles que el mínimo. | CW, CM | Mostrar «Compra mínima» si `compra_minima > 1`; habilitar «Reservar» con `compra_minima_vigente`. |
| **`COMPRA_MINIMA`** (422) al reservar menos de lo exigido; `detalles`: `minimo`, `elegidos`, `disponibles`, `pago_minimo`. Si alguien se lleva números y ya no se llega al mínimo, `NUMEROS_NO_DISPONIBLES` lo dice en el mensaje. | CW, CM | Mostrar el mensaje y dejar elegir más. |
| **Dónde se vende:** `lugar` `{tipo: "pais"\|"departamento"\|"municipio", pais: "CO", codigos, lugares: [{codigo, nombre, departamento}], texto}` y `puede_comprar_aqui` (`true`, `false`, o `null` si no se sabe dónde está la persona) en las tarjetas y la ficha. `tu_lugar` `{municipio, municipio_nombre, departamento, departamento_nombre, origen}`, con `origen` `dispositivo`, `reserva`, `consulta`, `registro` o `desconocido`. Códigos DANE: 2 dígitos el departamento, 5 el municipio. | CW, CM | Mostrar `lugar.texto`; si `puede_comprar_aqui` es `false`, decirlo antes de elegir números. |
| ⚠ **`GET /rifas` muestra por defecto solo lo que la persona puede comprar.** Filtros nuevos: `municipio`, `departamento` (el lugar donde está; si no se mandan, cuenta el municipio de su registro) y `todas=true` (incluye las demás, marcadas con `puede_comprar_aqui`). La página trae `tu_lugar` y `fuera_de_tu_lugar` (cuántas quedaron por fuera). Sin saber el lugar salen solo las de todo el país. | CW, CM | Mandar el municipio de `GET /municipios/ubicacion` si la persona dio permiso; ofrecer «Ver todas» cuando `fuera_de_tu_lugar > 0`. |
| ⚠ **La compra se frena fuera del lugar**, al reservar y otra vez al pagar: `FUERA_DEL_LUGAR_DE_VENTA` (403; `detalles.lugar`, `detalles.tu_lugar`) y `LUGAR_DESCONOCIDO` (422, sin ubicación ni municipio de registro). Manda la `ubicacion` del dispositivo que ya se envía en `POST /rifas/{codigo}/reservas` y `POST /reservas/{id}/pagos`; si no vino, la de la reserva; si no, el municipio del registro. Las rifas de todo el país no piden lugar, pero no se venden desde fuera de Colombia. | CW, CM | Mostrar el mensaje; ante `LUGAR_DESCONOCIDO`, pedir la ubicación o completar el registro. |
| ⚠ **Descubrir (C17) y los videos:** `GET /descubrir`, `GET /cuenta/guardados` y los videos del perfil aceptan `municipio` y `todas`, además de `departamento`. **Un video abierto por su código ahora se ve desde cualquier lugar** (antes daba 404 fuera del departamento); su `rifa.puede_comprar_aqui` dice si se puede comprar. | CW, CM | Quitar el manejo del 404 por territorio; marcar la tarjeta. |
| ⚠ **Cierre de ventas:** el día hábil anterior al sorteo a las 23:00, hora de Colombia (antes, 3 horas antes del sorteo). `sorteo.cierre_ventas_en` y `cierre_texto` ya lo traen. Las rifas publicadas conservan la hora que tenían. | todas | Usar siempre el campo; no calcular el cierre en la app. |
| ⚠ **Plazos del premio:** un año desde el sorteo para reclamarlo (antes 30 días) y 30 días para entregarlo desde que se reclama, **90 si es vivienda**. `plazo`, `reglas` y los textos ya cambian. | todas | Quitar «30 días para reclamar» de textos fijos. |
| **C30/C31 asistente:** `tarjeta_rifa` suma `compra_minima` y `lugar`; el `resumen_compra` trae la fila «Solo se vende en»; la compra guiada puede responder `COMPRA_MINIMA`, `FUERA_DEL_LUGAR_DE_VENTA` y `LUGAR_DESCONOCIDO`. | CW, CM | Nada nuevo si ya se muestra el mensaje del error. |

### Rifadores (R8, R9, R12)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Compra mínima:** `compra_minima` en `PUT /rifador/rifas/{codigo}/numeros` y en `POST /simulaciones`. Vuelve en `numeros.compra_minima` y `numeros.compra_minima_detalle` (en el simulador, `compra_minima`): `{cantidad, maximo, pago_minimo, texto, cumple, mensaje, tope_pesos, tope_boletos}`. Tope: que no obligue a pagar más de $ 100.000 ni a llevar más de 100 boletos. Error y faltante `COMPRA_MINIMA_INVALIDA` (422). Se edita en borrador o devuelta. | RW, RM | Poner el control con `maximo`; si `maximo` es 1, explicar que con ese precio no se puede. |
| **Dónde se vende:** `lugar` `{tipo, codigos, pais?}` en `PUT /rifador/rifas/{codigo}/sorteo`; vuelve en `sorteo.lugar`. Por defecto, todo el país. Error `LUGAR_INVALIDO` (422; `detalles.campo`, y `detalles.no_existen` con los códigos malos). Desde que se publica no cambia. | RW, RM | Elegir con `GET /municipios` y `GET /municipios/departamentos`. |
| ⚠ **Fechas de sorteo:** `cierre_ventas_en` de `GET /loterias/{codigo}/fechas` sigue la regla nueva. Un borrador se recalcula al enviarlo. | RW, RM | Mostrar el campo. |
| **Categoría «Vivienda»** en la lista de premios (en estado `por_validar`): da 90 días de entrega. | RW, RM, P | Leer la lista de la API. |

### Panel (A4, A8, A11, A19)

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| ⚠ **Territorio de la rifa:** `GET\|PUT /admin/rifas/{codigo}/territorio` usa el mismo `lugar` de la rifa. Suma `alcance: "municipal"` con `municipios`, y devuelve `lugar` y `editable`. **Publicada la rifa, no cambia:** `LUGAR_CONGELADO` (409). | P | Desactivar la edición si `editable` es `false`. |
| **A8:** el resumen de entregas suma `plazo_vivienda_dias`. | P | Mostrarlo. |
| ⚠ **Parámetros (A11):** nuevos `cierre_ventas_regla` (`dia_habil_anterior`), `cierre_ventas_hora` (`23:00`), `plazo_entrega_vivienda_dias` (90), `plazo_reclamo_premio_meses` (12), `compra_minima_tope_pesos` (100.000) y `compra_minima_tope_boletos` (100). Cambian `max_numeros_por_compra` (100) y `plazo_reclamo_premio_dias` (365). **Se quita `cierre_ventas_horas_antes`.** | P | No depender de la clave quitada. |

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
| **Escanear el documento:** subir una o dos fotos con `POST /archivos` (`proposito=documento_registro`), luego `POST /cuenta/jugador/lecturas {archivos: [ARC-…]}` → `{id, campos: [{campo, valor, confianza 0–100, fuente: codigo_barras · zona_lectura_mecanica · texto_impreso · no_leido}], se_borra_en}`. **No guarda nada como dato**: la persona revisa y confirma con `PUT /cuenta/jugador` (con `lectura_id`). Menor de 18 años → `422 MENOR_DE_EDAD` y no se guarda nada. Las fotos y lo leído se borran al confirmar o a los `documento_imagen_retencion_minutos` (30). Desde el 28/12/2026 el lector es el propio (lee la cédula de verdad, exige los dos lados y dice qué falló): ver arriba. | CW, CM | Flujo: foto → campos prellenados con su confianza → confirmar. Mostrar `fuente` si ayuda («leído del código de barras»). |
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

### Moneda de cada rifa

| Qué cambia | Apps | Qué hacer |
| --- | --- | --- |
| **Cada rifa es de un país y va en su moneda** (`moneda`, ISO): precio, pago y premio. `GET /rifas?pais=MX` trae las de otro país; se ven, pero no se compran desde aquí (`puede_comprar_aqui: false`; al reservar, 403 `FUERA_DEL_LUGAR_DE_VENTA`). Sin `pais`, solo Colombia. | CW, CM | Escribir el monto con `pesos(valor, moneda)`: «$ 80.000» en Colombia, «MXN 1.500» afuera. No se convierte. |
| Los montos van en unidades enteras, sin centavos, en todas las monedas. | Todas | — |

Desde el 28/12/2026 el rifador, el panel, los avisos y los PDF también van en esa moneda. Antes de abrir otro país faltan sus reglas
(`internacional.CON_REGLAS`), sus textos revisados por un abogado de allá y su pasarela.
