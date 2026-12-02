# Módulo `transparencia` · plan

Fases 0 y 1 de `docs/coljuegos/PLAN-transparencia.md`, aprobadas por el usuario el 01/12/2026: boletos sellados, sorteo con
número aleatorio (GNA) y transmisión en vivo, en modo ensayo; y el sello real con OpenTimestamps, apagado por defecto.
Las fases 2, 3 y 4 (ancla rápida, Chainlink real, transmisión real, laboratorio) **no se construyen**.

Reglas: `docs/backend-modulos.md`. Diseño que la API debe alimentar: `diseno/sorteo/` (42 mesas TC, TR y TA).
Norma: §2.2, §3.3.3.1, §3.3.4, §6, §7, §8 y §15.2.8 a §15.2.12 de `docs/coljuegos/requerimientos-tecnicos-rifas-2025-04.txt`.

## 0. Plaza

| Prefijo de tablas | Puerto | Base API | Base pruebas |
| --- | --- | --- | --- |
| `trn_` | 8017 | `clover_transparencia` | `clover_test_transparencia` |

`scripts.modulo` y `PLAZAS` (núcleo) no conocen este módulo todavía: se pide en `INTEGRAR.md`. Mientras tanto,
`python -m app.modulos.transparencia.local <orden>` hace lo mismo que `scripts.modulo` con esta plaza (solo pone
variables de entorno y llama a los mismos scripts; no toca bases de nadie más).

## 1. Decisiones

1. **Todo se sella con el mismo mecanismo.** Una «huella» (`trn_huellas`) es un SHA-256 de un contenido canónico
   (JSON con claves ordenadas, UTF-8, sin espacios). Hay cuatro tipos: `boleto`, `lista_vendidos`, `acta` y
   `grabacion`. Cada pocos minutos (`sello_lote_minutos` = 5) las huellas nuevas forman un **lote** con árbol de
   Merkle; al sellador sale **solo la raíz del lote** (32 bytes). Nada personal sale del sistema, ni cifrado.
2. **Árbol de Merkle** con separación de dominios (como RFC 6962): hoja = SHA-256(0x00 ‖ huella), nodo =
   SHA-256(0x01 ‖ izq ‖ der); el nodo impar sube sin duplicarse. La prueba de un boleto es la lista de hermanos con su
   lado. Con OpenTimestamps real, la prueba se expresa además como operaciones `.ots` (prepend/append/sha256), así el
   `.ots` de un boleto se verifica con el cliente oficial (`ots verify`) sin Clover.
3. **Huella del boleto (A-09).** La calcula el núcleo; mientras no la publique, el módulo usa el **sustituto**
   `huella_sustituta` (versión `trn-1`) con los datos que el núcleo ya tiene: rifa, número, titular **en clave**
   (SHA-256 del id interno, nunca el nombre ni el documento), fecha y hora de venta, valor, tipo de sorteo, lotería,
   fecha del sorteo, autorización, referencia del pago y código. Si el boleto ya trae `hash_boleto` (A-09 hecho), se usa
   ese y su `contenido_hash`. Interfaz y pedido en `INTEGRAR.md`.
4. **Enganches sin tocar el núcleo:**
   - emisión: se escucha `pago.estado_cambiado` (hacia `aprobado`) y un trabajo de barrido toma cualquier boleto sin
     huella; se pide al núcleo un evento `boleto.emitido`;
   - cierre de ventas: se escucha `rifa.estado_cambiado` (hacia `ventas_cerradas`) y se sella la **lista de vendidos**
     de **toda** rifa, también las de lotería; un barrido repasa;
   - sorteo: el resultado del GNA se publica como evento `transparencia.sorteo_resuelto`; marcar el boleto ganador, la
     rifa sorteada y publicar `sorteo.confirmado` es del núcleo (pedido en `INTEGRAR.md`).
5. **Tipo de sorteo (A-11).** Lo agrega el núcleo a la rifa; mientras tanto vive en `trn_config_sorteo` (sustituto:
   si no hay fila, `loteria`). Si la columna `rifas.tipo_sorteo` aparece, manda la del núcleo.
6. **Adaptadores elegidos por configuración** (variables de entorno técnicas, como las del núcleo):
   | Pieza | Variable | Valores | Por defecto |
   | --- | --- | --- | --- |
   | Sello | `CLOVER_TRN_SELLADOR` | `simulado`, `opentimestamps` | `simulado` |
   | Número aleatorio | `CLOVER_TRN_GENERADOR` | `simulado`, `chainlink_vrf` (declarado, sin implementar) | `simulado` |
   | Transmisión | `CLOVER_TRN_TRANSMISION` | `simulada`, `mux` (declarado, sin implementar) | `simulada` |
   Los simulados son deterministas y marcan todo con «ENSAYO». Las pruebas cambian el adaptador por un doble con
   `adaptadores.usar(...)`; nunca tocan la red.
7. **OpenTimestamps real** (fase 1) con la biblioteca oficial `opentimestamps` (python-opentimestamps 0.5.x): como el
   cliente oficial, se agrega un nonce de 16 bytes a la raíz, se hace SHA-256 y esa punta se envía a los calendarios
   públicos (parámetro `ots_calendarios`, mínimo `ots_minimo_calendarios` respuestas). Se guarda el `.ots` pendiente; el
   trabajo `completar_sellos` pide `get_timestamp` cada `ots_revision_minutos` (30) y cuando aparece una atestación
   `BitcoinBlockHeaderAttestation` guarda la altura del bloque y pasa a «sellado». La biblioteca no está en
   `requirements.txt`: se importa solo si el adaptador está encendido y se pide en `INTEGRAR.md`.
8. **Sorteo con GNA.** El número lo pide el sistema, nunca una persona: no hay ruta que reciba un número.
   - Revisión de 7 puntos (TA1a) antes de armar; si algo falla, no se arma.
   - **Doble control:** persona 1 arma, persona 2 confirma; distintas, con el permiso, y ninguna de las dos aprobó esa
     rifa (historial de estados). Se puede armar desde `gna_armado_desde_horas` antes y hasta `gna_armado_limite_minutos`
     (5) antes; si a esa hora no está armado → `no_armado`, aviso a la autoridad y hay que reprogramar.
   - La solicitud sale **sola** con el trabajo `ejecutar_sorteos` cuando el reloj llega a la hora autorizada.
   - El resultado llega con su prueba; se verifica; ganador = número módulo 10^cifras (las cifras del tamaño:
     100→2 … 100.000→5). Se valida contra la **lista de vendidos sellada**.
   - **Universo** (`gna_universo`): `emitidos` por defecto (norma §3.3.3.1 p. 36 y §3.3.4 p. 36: si cae en uno no
     vendido, se reprograma); `vendidos` es la variante de TC3a (ganador = vendidos ordenados[número mod cantidad]),
     duda abierta en PLAN-transparencia §6 pregunta 5.
   - Sin respuesta en `gna_espera_respuesta_minutos` (10): estado `sin_respuesta`, aviso a la autoridad, aviso público
     y bitácora; decisión con doble control: seguir esperando, **reenviar la misma solicitud** o suspender. Nunca se pide
     un número nuevo para descartar uno que ya llegó.
   - Número sin vender: `sin_vender` («próximo a reprogramar»); el rifador pide la reprogramación (TR2e) y el panel
     registra la autorización de la autoridad con doble control; eso crea el intento siguiente. Después de un ganador
     vendido no hay más intentos.
   - Acta con la lista sellada, la solicitud, la respuesta, el ganador y la grabación; dos firmas distintas; su huella
     se sella como un boleto.
   - Bitácora (`auditoria.servicio.registrar`) en cada acto.
9. **Transmisión.** Estados `programada → en_vivo → finalizada` (y `cancelada`); señal activa `principal`/`alterna`. Si
   la principal cae `transmision_segundos_conmutacion` (5) segundos, el trabajo `vigilar_transmisiones` pasa sola a la
   alterna y lo registra (evento, bitácora, aviso «Reconectando»). Destinos: página pública, app, y las redes del
   parámetro `transmision_redes` (YouTube y Facebook: transmite Clover, decisión del usuario). Audiencia del reproductor
   propio por dispositivo y ubicación (§2.2 g) más el total de cada red. Prueba en el canal alterno (§2.2 d) con su
   lista. Al finalizar, grabación con huella que se sella.
10. **Autoridad.** El rol de fiscalización ve todo con `lectura=True` y recibe `403 SOLO_LECTURA` al escribir (probado).
    Tiene la tabla de §15.2.11, la comprobación en el momento de un boleto y de un sorteo, y el reporte de transmisión.
11. **Ensayo.** Un endpoint solo de ensayo (`/admin/transparencia/ensayo/simular`) provoca fallas en los simulados (lote
    sin respuesta, GNA sin respuesta, caída de señal) para ver TA1e, TA2b, TA3b, TC1d, TC4d y TR3b en vivo.

## 2. Tablas (`trn_`)

| Tabla | Qué guarda | §15.2 |
| --- | --- | --- |
| `trn_config_sorteo` | tipo de sorteo por rifa (sustituto de A-11), universo | 15.2.8 `tipo_de_sorteo` |
| `trn_huellas` | huella, versión, contenido canónico, tipo y referencia, lote, índice y prueba de Merkle, `hash_pdf` | 15.2.9 `código_hash`, `hash_boleto`, `id_blockchain_boleto` |
| `trn_lotes` | código L-0001, ventana, raíz, cantidad, estado, intentos, próximo intento, error | 15.2.11 `registro_anchor` |
| `trn_anclas` | por lote: cadena, `id_anchor`, `estado_anchor`, `altura_block`, URL, fecha, `.ots` y su hash, calendarios | 15.2.11 |
| `trn_intentos_lote` | cada intento de envío: hora, resultado, error | — |
| `trn_listas_vendidos` | lista de vendidos sellada al cierre: números, huella, totales | — |
| `trn_sorteos` | sorteo GNA por intento: armado (con las 7 comprobaciones de cada persona), solicitud, respuesta, número, prueba, ganador, estado | 15.2.8 `hash_transaccion_blockchain_sorteo`, 15.2.12 `id_transaccion_blockchain` |
| `trn_decisiones` | propuestas con doble control (detener, seguir esperando, reenviar, suspender) | — |
| `trn_reprogramaciones` | solicitud del rifador y autorización registrada por el panel | — |
| `trn_actas` | acta del sorteo, huella y dos firmas | — |
| `trn_transmisiones` | estado, señales, destinos, portada, prueba alterna, grabación | — |
| `trn_eventos_transmision` | registro de señales y fallas | — |
| `trn_audiencia` | muestras de audiencia (propia por dispositivo y ubicación; total por red) | — |
| `trn_reportes_archivo` | PDF que no coincide, reportado desde el verificador | — |

Sin tipos exclusivos de PostgreSQL: `JSON`, `LargeBinary`, `Uuid` estándar.

## 3. API por mesa

Públicas (sin cuenta): verificador por código, QR y PDF; página pública del sorteo; prueba del sorteo; lista de
vendidos. Comprador: el sello de su boleto, su `.ots` y su PDF. Rifador (`/rifador/...`): tipo de sorteo, día del
sorteo, reprogramación, sello de sus boletos y CSV. Panel (`/admin/transparencia/...`): conducir el sorteo,
transmisión, cola de sellado; autoridad de solo lectura. El detalle por mesa queda en `ENTREGA.md`.

## 4. Permisos nuevos

| Permiso | Roles | Para |
| --- | --- | --- |
| `transparencia.ver` | operaciones, cumplimiento, superadministrador, administrador (+ fiscalización con `lectura=True`) | consultas del panel |
| `transparencia.sorteo` | operaciones, cumplimiento, superadministrador, administrador | armar, confirmar, decidir, firmar el acta, registrar la reprogramación |
| `transparencia.transmision` | operaciones, superadministrador, administrador | señales, prueba alterna, controles |
| `transparencia.sellos` | operaciones, superadministrador, administrador | reintentar un lote, marcar para revisión |

## 5. Parámetros (con fuente)

Ley: `gna_universo` (§3.3.3.1 y §3.3.4 p. 36), `transmision_redes_minimo` (§2.2 e), `sello_algoritmo` (§7.1.4).
Supuesto: ventana del lote, espera entre reintentos (10, 20, 30, 60), máximo de intentos (6), horas para aviso por
demora (24), calendarios y mínimo de OpenTimestamps, minutos de revisión del `.ots`, ventana de armado, espera de la
respuesta (10 min), espera extendida (hasta 30 min), segundos de conmutación (5), redes (YouTube y Facebook), correo de
la autoridad, URL de los exploradores, URL pública de la página del sorteo.

## 6. Pruebas (mínimo)

- Merkle: la prueba de un boleto verifica; deja de verificar si cambia un dato del boleto o un hermano.
- Sello: lote → enviado → sellado; falla → reintentos con espera creciente → demorado → aviso a las 24 h; reintento
  manual; el lote no se arma dos veces; solo sale la raíz (el doble ve 32 bytes).
- OpenTimestamps con un doble del calendario: `.ots` pendiente, upgrade con atestación de Bitcoin → sellado con altura.
- Verificador: por código, por QR (huella que coincide y que no), por PDF (igual y alterado, con diferencias).
- Lista de vendidos sellada al cierre, también con lotería.
- Sorteo: nadie arma solo; persona 2 = persona 1 → 409; quien aprobó la rifa no puede; sale a su hora sin
  intervención; no sale antes; no se puede pedir dos veces ni repetir el número; no hay ruta que reciba un número;
  ganador por cifras; universo vendidos; sin vender → reprogramación; sin respuesta → falla y decisiones con doble
  control; reenvío de la misma solicitud; acta con dos firmas.
- Transmisión: en vivo, caída de la principal → alterna a los 5 s sola; finalizar con grabación sellada.
- Autoridad: lee todo; al escribir, `403 SOLO_LECTURA`.
