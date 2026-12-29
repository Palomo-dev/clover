# Módulo `transparencia` · entrega

Fases 0 y 1 de `docs/coljuegos/PLAN-transparencia.md` (aprobadas el 01/12/2026). Plan: `PLAN.md`. Pedidos a la
integradora: `INTEGRAR.md` (el pedido 1, la plaza, bloquea `pruebas --todo`).

## Qué quedó

**Pieza 1 · Boletos sellados.**
- Huella SHA-256 de cada boleto (sustituto `trn-1` de A-09, con el titular en clave; usa la del núcleo cuando exista).
- Lotes de 5 minutos con árbol de Merkle (separación de dominios 0x00/0x01). Al sellador sale **solo la raíz** (32 bytes).
- Por boleto: su prueba de pertenencia y el estado del sello: pendiente, sellando, sellado o demorado.
- Fallas: reintentos solos con espera creciente (10, 20, 30, 60, 60 minutos), seis intentos y luego revisión de una
  persona, reintento manual, y aviso a la autoridad y al rifador a las 24 h.
- **Lista de vendidos sellada al cierre de ventas** en toda rifa, también las de lotería: escucha `rifa.estado_cambiado`
  y un barrido repasa.
- Tabla de §15.2.11 completa (consulta y CSV) y PDF del boleto determinista (`hash_pdf`).

**Pieza 2 · Sorteo con número aleatorio** (acompaña a la lotería).
- Tipo de sorteo por rifa (sustituto de A-11). Los dos tipos sirven en todos los tamaños; con 100.000
  boletos y lotería, la primera cifra sale de la serie.
- Hora del sorteo entre las 08:00 y las 22:00, por omisión 20:00 (parámetros `gna_hora_*`).
- Revisión de 7 puntos antes de armar.
- **Doble control** verificado en el servidor: persona 1 arma, persona 2 distinta confirma, y ninguna aprobó la rifa.
- La solicitud **sale sola** a la hora autorizada, con el trabajo `transparencia_sorteos`.
- El número llega con su prueba, que se verifica. Ganador = número módulo 10^cifras, contrastado con la lista
  **sellada**. Universo `emitidos` (norma) o `vendidos` (variante), con un parámetro de fuente «ley».
- Fallas:
  - número sin vender → «próximo a reprogramar» y la reprogramación, que crea el intento siguiente. En una rifa
    autorizada pide el acto y dos personas; en una «Verificada por Clover», el motivo y una persona responsable;
  - sin respuesta en 10 minutos → aviso a la autoridad y decisiones con doble control: seguir esperando, **reenviar la
    MISMA solicitud** o suspender;
  - no armado a tiempo;
  - detener antes de la solicitud;
  - número que llega tarde después de suspender: queda público y no se usa.
- Acta con dos firmas distintas; su huella se sella.
- Bitácora en cada acto.
- **Nadie puede elegir ni repetir un número.** Ninguna ruta lo recibe (probado sobre el OpenAPI). El servicio rechaza
  una segunda solicitud y una segunda respuesta.
- El generador real (Chainlink VRF) está declarado y responde 501. Qué falta: `docs/numero-aleatorio-en-produccion.md`.
- Avisos a la autoridad solo en rifas autorizadas (`autoridad.py`): sin `correo_autoridad`, o si el envío falla, quedan
  pendientes en `GET /admin/transparencia/avisos-autoridad` y salen solos después.

**Pieza 3 · Transmisión** (transmite Clover en YouTube y Facebook, como decidió el usuario).
- Sale al aire sola 5 minutos antes.
- Si la principal cae 5 s, pasa **sola** a la alterna; los compradores ven «Reconectando» mientras tanto.
- Si caen las dos, se avisa a la autoridad.
- Prueba en el canal alterno con su lista.
- Avisos en pantalla solo de una lista fija: no se puede escribir un número.
- Audiencia propia por dispositivo y ubicación más el total de cada red.
- Al finalizar, la grabación queda con su huella sellada.
- El proveedor real (Mux) está conectado desde el 29/12/2026 (`senales.py`, `adaptadores/transmision_mux.py`):
  - Dos señales por sorteo, la principal y la alterna, que se crean con un botón. Mux no recibe una señal de respaldo
    dentro de la misma: por eso son dos, y el reproductor cambia de una a otra.
  - Mux avisa, con su firma, cuándo llega o se corta el video. Si un aviso se pierde, el trabajo de cada 30 s pregunta.
  - No se sale al aire, ni se da por buena la prueba, si no ha llegado video.
  - Al terminar se baja el archivo de Mux, se calcula su huella y esa es la que se sella. Si no quedó archivo, se dice.
  - La audiencia la contamos nosotros (`presencia.py`): Mux la cobra aparte. No se guarda quién mira.
  - Las claves para transmitir no se guardan: se le piden a Mux cada vez y queda en la bitácora quién las vio.

**Fase 1 · OpenTimestamps real.**
- `CLOVER_TRN_SELLADOR=opentimestamps`, apagado por defecto. Usa la biblioteca oficial `opentimestamps` 0.5.0.
- Envía la punta (raíz + nonce, como el cliente oficial) a los 4 calendarios públicos y exige 2 respuestas.
- Guarda el `.ots`. Cada 30 min hace el *upgrade* y, con la atestación de Bitcoin, pasa a «sellado» con la altura del
  bloque.
- Arma el `.ots` **de cada boleto**: su huella, el camino de Merkle como operaciones OTS y el sello del lote. Así
  `ots verify boleto.json.ots` funciona sin Clover.
- Las pruebas usan calendarios dobles y nunca la red.

## Resultado de la prueba real con OpenTimestamps

Se hizo **una vez**, el 01/12/2026 a las 20:32 (hora de Colombia), con
`python -m app.modulos.transparencia.prueba_real.enviar_prueba enviar`. Los archivos están en `prueba_real/`.

- **Qué se envió:** la huella de prueba es el SHA-256 del texto fijo «Clover transparencia - prueba de envio a
  OpenTimestamps - sin datos de personas - 2026-12-01», que da `0309201e…3f158ece`. No lleva ningún dato de personas.
  Como hace el cliente oficial, salió solo la punta, SHA-256(huella ‖ nonce de 16 bytes) = `bc1fb425…a4d4c1fe` (32 bytes).
- **Qué respondió:** respondieron los 4 calendarios: alice y bob (opentimestamps.org), finney (eternitywall) y catallaxy.
- **Qué quedó:** un `.ots` de 1.015 bytes con 4 atestaciones pendientes; su digest es la huella de prueba.
- **Hallazgo:** catallaxy devolvió su atestación con otro host (`btc.calendar.catallaxy.com`) que el configurado
  (`ots.btc.catallaxy.com`). La lista blanca del *upgrade* compara por dominio, no por host. Hay una prueba para eso.
- **Bloque de Bitcoin:** sin confirmar todavía. La única revisión (solo lectura) fue a las 21:09, 37 minutos después del envío: los
  4 calendarios siguen en «pendiente», como se esperaba (OpenTimestamps tarda horas en anclar en Bitcoin). Para ver la
  altura del bloque, una persona puede correr `python -m app.modulos.transparencia.prueba_real.enviar_prueba revisar`
  más tarde, o `ots upgrade prueba.ots` con el cliente oficial. **No está comprobado de punta a punta contra Bitcoin
  real:** el paso de «sellando» a «sellado» está probado con calendarios dobles.

## Endpoints por mesa

Público, sin cuenta:

| Mesa | Método y ruta |
| --- | --- |
| TC2a, TC2b (código) | `GET /verificador/{codigo}/sello` |
| TC2a, TC2b (QR) | `GET /verificador/{codigo}/sello?huella=…`. El QR trae el código y la huella; su contenido sale en `GET /boletos/{id}/sello` → `qr` |
| TC2c, TC2d (PDF) | `POST /verificador/pdf`, con `application/pdf` o multipart `archivo`. Se lee en memoria y no se guarda |
| TC2c (reportar) | `POST /verificador/reportes` |
| TC2d (comprobar sin Clover) | `GET /verificador/{codigo}/datos.json` (su SHA-256 = la huella) y `GET /verificador/{codigo}/prueba.ots` |
| TC3a, TC4a–TC4f, TC5a | `GET /rifas/{codigo}/sorteo-en-vivo` (con sesión trae «tus boletos»; con lotería, TC4f) |
| TC3b, TC3c | `GET /rifas/{codigo}/prueba-sorteo?intento=` |
| TC3c (lista) | `GET /rifas/{codigo}/lista-vendidos` y `/lista-vendidos.json` |

Comprador:

| Mesa | Método y ruta |
| --- | --- |
| TC1a–TC1d | `GET /boletos/{boleto_id}/sello` (estado, huella, bloque, intentos, línea de tiempo, QR) |
| TC1c | `GET /boletos/{boleto_id}/comprobante.pdf` y `GET /boletos/{boleto_id}/sello/prueba.ots` |

Rifador:

| Mesa | Método y ruta |
| --- | --- |
| TR1a–TR1c | `GET` y `PUT /rifador/rifas/{codigo}/tipo-sorteo` (TR1c: parámetro `gna_disponible`) |
| TR2a, TR2c, TR2d, TR2e | `GET /rifador/rifas/{codigo}/dia-sorteo` (variante A) |
| TR2e | `POST /rifador/rifas/{codigo}/reprogramaciones` |
| TR3a, TR3b | `GET /rifador/rifas/{codigo}/sellos` y `/sellos.csv` |

Panel (`/admin/transparencia`):

| Mesa | Método y ruta |
| --- | --- |
| TA1a–TA1e | `GET /sorteos/{codigo}` (revisión, pasos, doble control, solicitud, resultado, publicación, falla, acta, acciones; `pedir_numero` siempre `false`) |
| TA1a | `POST /sorteos/{codigo}/armado` |
| TA1b | `POST /sorteos/{codigo}/confirmacion` |
| TA1b, TA1e (decisiones) | `POST /sorteos/{codigo}/decisiones` y `…/{id}/aprobacion` o `…/{id}/rechazo` |
| TA1d | `POST /sorteos/{codigo}/acta/firmas` |
| Reprogramación | `POST /sorteos/{codigo}/reprogramaciones` y `…/{id}/aprobacion` |
| TA2a–TA2c | `GET /transmisiones/{codigo}` |
| TA2c | `PUT /transmisiones/{codigo}/prueba` |
| TA2a, TA2b (controles) | `POST /transmisiones/{codigo}/inicio`, `…/senal`, `…/aviso` y `…/fin` |
| TA3a, TA3b | `GET /lotes`, `GET /lotes/{codigo}`, `POST /lotes/{codigo}/reintento` y `POST /lotes/{codigo}/revision` |
| TA4a | `GET /sorteos` y `GET /autoridad/sorteos/{codigo}/comprobacion` (prueba verificada de nuevo y ganador recalculado con la lista sellada) |
| TA4b | `GET /autoridad/boletos`, `GET /autoridad/boletos/{codigo}` (§15.2.11 y comprobación en el momento) y `GET /autoridad/boletos-blockchain.csv` |
| TA4c | `GET /autoridad/transmisiones` y `GET /autoridad/transmisiones/{codigo}` |
| Ensayo | `POST /ensayo/simular`: provoca fallas de los simulados (lote sin respuesta, número sin respuesta, caída de señal) |

TR2b (el rifador transmite en sus redes) no tiene API: el usuario decidió que transmite Clover.

## Pruebas

`python -m app.modulos.transparencia.local pruebas` contra `clover_test_transparencia`, el 01/12/2026:

- **66 pasaron, 0 fallaron**, con la biblioteca `opentimestamps` en el `PYTHONPATH` (116 s).
- Sin la biblioteca: 60 pasaron y se saltó `test_opentimestamps.py` (6 pruebas).
- `ruff check` y `ruff format` limpios.

| Lo que pedía la tarea | Prueba |
| --- | --- |
| La prueba de Merkle de un boleto verifica, y deja de verificar si se altera un dato | `test_merkle_y_huella.py::test_prueba_del_boleto_verifica_y_deja_de_verificar_si_se_altera_un_dato` y 4 más |
| Nadie sortea dos veces | `test_sorteo.py::test_nadie_puede_sortear_dos_veces_ni_cambiar_el_numero` |
| Nadie elige el número: ninguna ruta lo recibe | `test_sorteo.py::test_ninguna_ruta_recibe_un_numero_de_sorteo` |
| Nadie arma sin las dos personas | `test_nadie_arma_solo_y_la_segunda_persona_debe_ser_otra` y `test_quien_aprobo_la_rifa_no_puede_armarla` |
| El sorteo sale a su hora sin intervención | `test_la_solicitud_sale_sola_a_la_hora_autorizada`: nada un segundo antes, la solicitud a la hora y nunca otra |
| La caída de la señal pasa a la alterna | `test_transmision.py::test_caida_de_la_principal_pasa_sola_a_la_alterna` y `test_la_conmutacion_tambien_ocurre_al_consultar_la_pagina` |
| La autoridad solo lee | `test_autoridad.py`: lee 9 rutas; 13 escrituras dan `403 SOLO_LECTURA` |
| Fallas del sorteo | Sin vender y reprogramación, sin respuesta con reenvío de la MISMA solicitud, suspensión con número tardío, no armado, detener |
| Fallas del sello | Reintentos 10, 20, 30, 60 y 60 minutos, revisión, aviso a las 24 h, lista de vendidos con lotería, OpenTimestamps con dobles |

**Recorrido en vivo** contra la API del puerto 8017, con la base `clover_transparencia`, el reloj de ensayo y los
trabajos cada 30 s:
- **Sello del boleto 0427 de Laura (MT-03):** quedó sellado en el lote L-0002 junto con 1.836 huellas más. El
  verificador lo encontró válido por código y por PDF, y el `hash_pdf` coincidió.
- **RF-00231, intento 1:**
  - Andrea armó. Andrea no pudo confirmar (409 `MISMA_PERSONA`); Valentina sí. La autoridad recibió 403.
  - La transmisión salió sola a las 19:55 y la solicitud a las 20:00:25 (el trabajo corre cada 30 s).
  - El número llegó a las 20:01:54 y terminó en 48875, un boleto sin vender: «próximo a reprogramar».
  - El acta quedó con las dos firmas y la autoridad comprobó «coincide».
- **Intento 2:**
  - El rifador pidió la reprogramación, Andrea la registró y Valentina la confirmó.
  - Se provocó la caída de la principal: la página mostró «Reconectando» y la señal pasó sola a la alterna.
  - Se provocó la falta de respuesta: a los 10 minutos se abrió la falla, Andrea propuso reenviar (ella misma no pudo
    aprobarlo) y Valentina aprobó.
  - Llegó el número y el reporte de la autoridad muestra la falla de la señal.

## Qué no alcancé o queda débil

- **No corrí `pruebas --todo`.** Sin la plaza en `PLAZAS` (pedido 1 de `INTEGRAR.md`),
  `test_modulos_marco.py::test_las_tablas_de_cada_modulo_llevan_su_prefijo` falla con `KeyError: 'transparencia'`. Por
  eso el módulo **no está listo para integrar** todavía.
- **El resultado del sorteo con número aleatorio no llega al núcleo.** Hoy no marca el boleto ganador, no cambia el
  estado de la rifa ni publica `sorteo.confirmado`, así que dinero y piloto no se enteran. Solo publico
  `transparencia.sorteo_resuelto` (pedido 7). Tampoco se puede crear una rifa con número aleatorio desde R9: el núcleo
  amarra la fecha a la lotería (pedido 5). La rifa de ensayo RF-00231 la crea mi semilla.
- **Conmutación a la alterna en 5 s.** Pasa en el trabajo en segundo plano (cada 30 s por defecto) y en cada consulta de
  la página pública o del panel.
  - En el primer recorrido en vivo, que solo tenía el trabajo, tardó 28 s.
  - Con la evaluación al consultar, la prueba confirma 5 s, siempre que alguien esté mirando, que es lo normal en vivo.
  - En la transmisión real la conmutación de 5 s la debe hacer el codificador o el proveedor. El servidor solo la
    registra.
- **Fecha del bloque de Bitcoin:** no se consulta, porque necesita un nodo o un explorador, que no estaban autorizados.
  Se guardan la altura y la hora en que Clover vio la confirmación. `fecha_firma_blockchain` es esa hora, no la del
  bloque.
- **Huella sustituta** (`trn-1`): no es la definitiva de A-09. `municipio` va en `null` porque A-08 no existe todavía.
- **PDF del boleto:** es mínimo, sin diseño y sin imagen del QR (no hay biblioteca de QR). Trae el contenido del QR en
  texto; las apps dibujan el QR.
- **Respuestas sin esquema tipado:** las rutas devuelven diccionarios, así que el contrato generado verá
  `object`. Los cuerpos de entrada sí están tipados.
- **El `.ots` por boleto** solo existe para lotes sellados con OpenTimestamps; con el simulado la ruta responde 404 y
  lo dice. Las 6 pruebas del sellador real se saltan si la biblioteca no está instalada.
- **Audiencia y señales simuladas:** las cifras son inventadas pero deterministas (dependen del tiempo al aire y de la
  rifa).
- **Rifas con lotería (TC4f):** solo muestra el sorteo del núcleo y la lista sellada. La comparación con dos fuentes
  sigue en A6 del núcleo.
- **Variante B (TR2b) y fases 2, 3 y 4:** no se construyeron, como pedía la tarea.

## Cómo correrlo

```powershell
.venv\Scripts\python -m app.modulos.transparencia.local pruebas
.venv\Scripts\python -m app.modulos.transparencia.local api        # http://127.0.0.1:8017
```

Para incluir las pruebas del sellador real, con la biblioteca instalada aparte, agrega su carpeta a `PYTHONPATH`.
