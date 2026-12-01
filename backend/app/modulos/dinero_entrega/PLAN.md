# Módulo `dinero_entrega` · plan

Pantallas: **C12, C13, C14** (ganador), **R16** (entrega del rifador), **R17** (desembolso), **A7** (finanzas:
desembolsos, conciliación, devoluciones, contracargos) y **A8** (entregas). Parte del sorteo y la liquidación que
ya existen (`sorteos`), no los reescribe: los lee y los extiende por contratos y eventos.

Fuentes leídas: `docs/arquitectura.md`, `docs/ENTREGA-backend.md` §11–§12, `docs/api/`, `diseno/comp/f2.md`
(C12–C14), `diseno/rifa/f6.md` (R15–R17), `diseno/panel/g2.md` (A7, A8, matriz de A11), los tipos que el panel ya
espera (`apps/panel/src/datos/tipos/dinero.ts`), los de compradores (`packages/datos-compradores/src/tipos.ts`:
`Reclamo`, `Entrega`) y rifadores (`packages/datos-rifadores/src/tipos.ts`), y `apps/*/BRECHAS-api.md`.

---

## 1. Decisiones de entrada (choques entre documentos)

| Choque | Decisión (supuesto, va a `ENTREGA.md`) |
| --- | --- |
| Fórmula del desembolso: rifadores (derechos y comisión se ajustan a lo vendido) frente al panel (comisión sobre lo vendido, derechos no se ajustan) | Manda la liquidación que ya existe (modelo del rifador). El desembolso = `liquidaciones.desembolso` − contracargos aceptados de la rifa. La «diferencia de derechos» y la de comisión viajan **dentro** del desembolso y se muestran como líneas aparte. |
| Desde cuándo cuentan los 30 días | Desde la **confirmación** del sorteo con ganador (A8). Plazo del ganador para verificarse: `plazo_reclamo_premio_dias`; plazo de la entrega: `plazo_entrega_dias`. Los dos ya son parámetros. |
| Quién sube la declaración jurada del ganador | La sube el ganador desde C14; el rifador también puede subirla en R16 si se firmó en papel el día de la entrega. Queda quién la subió. La del rifador va dentro del acta (R16). |
| Cierre automático si el ganador no confirma «Lo recibí» | No hay cierre automático: cierra A8. La confirmación del ganador se muestra en el seguimiento pero no es requisito para cerrar. |
| Estados finales del contracargo (el diseño no los define) | `ganado` y `perdido` además de `aceptado`. |

## 2. Modelo de datos (tablas propias, prefijo `de_`)

Dinero en pesos enteros (`BigInteger`), fechas con zona, estados con `CHECK` y máquina en código.

- **`de_entregas`** · una entrega activa por rifa (índice único parcial `rifa_id` donde `estado <> 'anulada'`).
  `codigo` (`EN-000001`), `rifa_id`, `sorteo_id`, `boleto_id`, `ganador_id`, `rifador_id`, `estado`,
  `plazo_reclamo` (verificación), `vence_en` (entrega), `vencida_en`, `pausada_en` / `pausa_motivo` / `pausada_por`,
  propuesta vigente (`propuesta_por` rifador|ganador, `propuesta_fecha`, `propuesta_franja`, `propuesta_lugar`,
  `quien_entrega`, `telefono_entrega`, `comentario`), `direccion_ganador` (sensible), `agendada_en`,
  `confirmada_en`, declaración del ganador (`declaracion_ref`, `declaracion_subida_en`, `declaracion_subida_por`,
  `declaracion_estado` pendiente|recibida|devuelta, `declaracion_nota`), `recibido_confirmado_en`,
  corrección (`correccion_motivo_codigo`, `correccion_detalle`, `correccion_por`, `correccion_en`),
  cierre (`cerrada_en`, `cerrada_por`, `revision` JSON con las casillas), `incumplimiento` JSON, `creada_en`.
- **`de_verificaciones_ganador`** · cada intento. `entrega_id`, `intento`, `resultado`
  (aprobada|en_revision|rechazada|en_persona), `proveedor`, `referencia_proveedor` (sensible),
  `cedula_frente_ref` / `cedula_reverso_ref` / `selfie_ref` (sensibles, referencias `ARC-…`, nunca imágenes),
  `biometria_autorizada`, `documento_coincide`, `documento_ultimos4`, `mayor_de_edad`, `motivo_codigo`,
  `foto_a_repetir`, `enviada_en`, `resuelta_en`, `resuelta_por`, `nota`. Retención: las referencias se borran
  (se ponen en null) 6 meses después de cerrada la entrega (trabajo `purgar_identidad_ganador`; supuesto de C13).
- **`de_actas`** · acta de entrega del rifador (una vigente por entrega; si se corrige, se registra otra).
  `numero` (`AE-000001`), `entrega_id`, `entregado_en`, `lugar`, `serial`, fotos (`foto_premio_ref`,
  `foto_con_ganador_ref`, `tarjeta_propiedad_ref`), permisos de fotos (`autoriza_fotos`, `autoriza_publicar`),
  firmas (`firma_entrega_ref`, `firma_entrega_en`, `firma_recibe_ref`, `firma_recibe_en`),
  `declaracion_rifador_aceptada`, `declaracion_rifador_texto`, `cedula_vista_en_persona`, `registrada_por`,
  `registrada_en`, `vigente`.
- **`de_desembolsos`** · uno por rifa con liquidación. `codigo` (`MV-…`), `rifa_id`, `liquidacion_id`, `estado`,
  `valor`, `ajustes` (JSON: contracargos descontados), retención manual (`retenido_en`, `retencion_motivo_codigo`,
  `retencion_detalle`, `retenido_por`), `pedido_por` / `pedido_en`, `vence` (3 días hábiles desde la solicitud),
  `aprobacion1_por` / `aprobacion1_en` / motivo, `aprobacion_id` (la `DA-…` de la segunda), `aprobado_por` /
  `aprobado_en`, `referencia_banco`, `cuenta_destino` (JSON sin número completo), `transferido_en`,
  `comprobante` (`LQ-…`), `devuelto_motivo`.
- **`de_devoluciones`** + **`de_devoluciones_destinatarios`** · `codigo` (`MV-…`), `tipo`
  (`compradores_rifa`, `pago_duplicado`, `pago_sin_boleto`, `pago_previo_rifador`, `contracargo`…), `rifa_id`,
  `pago_id`, `partida_id`, `caso`, `estado`, `valor`, `motivo_codigo`, `motivo_detalle`, `pedida_por` (null =
  sistema), aprobación 1, `aprobacion_id`, retención, `referencia_pasarela`, `pagada_en`. Destinatarios: usuario,
  boleto, pago, valor, estado propio (pendiente|devuelta|fallida).
- **`de_cortes_pasarela`** + **`de_lineas_corte`** · corte del día de la pasarela simulada: líneas `cobro`,
  `contracargo`, `devolucion` con `referencia_pago`, `referencia_pasarela`, `monto`, `ocurrido_en`.
- **`de_conciliaciones`** (una por rifa) + **`de_partidas`** · estado `con_diferencia|conciliado`, totales Clover
  y pasarela; partidas `pago_sin_boleto|boleto_sin_pago|cobro_duplicado|contracargo` con estado
  `abierta|explicada|resuelta`, valor con signo, nota, acción tomada.
- **`de_contracargos`** · `codigo`, `evento_id` (único), `pago_id`, `boleto_id`, `rifa_id`, `valor`,
  `motivo_banco`, `estado`, `vence`, respuesta (evidencias, quién, cuándo), aceptación (motivo, quién, cuándo),
  resultado del banco.
- **`de_avisos_externos`** · cada aviso firmado del banco o de la pasarela, una sola vez (`origen`+`evento_id`
  únicos) con su efecto. Base de la idempotencia de los avisos.
- **`de_asientos`** · índice de idempotencia del libro: `clave` única («desembolso:MV-…:pagado») →
  `transaccion_id` del libro de `pagos`. **Repetir una operación no repite el asiento.**
- **`de_resoluciones_no_vendido`** · decisión sobre una rifa en `ganador_no_vendido` cuando la regla no es
  automática: `opcion`, quién, cuándo, efecto.

**Libro:** se usa el libro de doble partida que ya existe (`pagos.asentar`, tabla `movimientos_contables`). Cuentas
nuevas: `banco_clover` (dinero ya liquidado por la pasarela), `contracargos_en_disputa`, `cobros_por_identificar`,
`perdidas_contracargos`. Toda llamada pasa por `libro.asentar_una_vez(clave, …)`.

| Hecho | Débito | Crédito |
| --- | --- | --- |
| Conciliación de la rifa (pasarela liquida lo cobrado) | `banco_clover` neto + `pasarela_costos` comisión de la pasarela | `pasarela_por_cobrar` bruto |
| Cobro duplicado detectado | `pasarela_por_cobrar` | `cobros_por_identificar` |
| Devolución aprobada (compradores de una rifa sin liquidar) | `custodia_compradores` | `devoluciones_por_pagar` |
| Devolución aprobada (cobro duplicado) | `cobros_por_identificar` | `devoluciones_por_pagar` |
| Devolución pagada (cualquiera) | `devoluciones_por_pagar` | `banco_clover` |
| Contracargo recibido | `contracargos_en_disputa` | `pasarela_por_cobrar` |
| Contracargo ganado | `pasarela_por_cobrar` | `contracargos_en_disputa` |
| Contracargo aceptado o perdido, rifa sin desembolsar | `rifador_por_pagar` (o `custodia_compradores` si no hay liquidación) | `contracargos_en_disputa` |
| Contracargo aceptado o perdido, rifa ya pagada | `perdidas_contracargos` | `contracargos_en_disputa` |
| Desembolso transferido | `rifador_por_pagar` | `banco_clover` |

## 3. Máquinas de estados (explícitas, `MaquinaEstados` + `CHECK`)

**Entrega** (`la entrega`)
```
identidad_pendiente → identidad_en_revision | por_coordinar | identidad_rechazada | anulada
identidad_en_revision → por_coordinar | identidad_rechazada | anulada
identidad_rechazada → identidad_en_revision | por_coordinar | identidad_rechazada | anulada
por_coordinar → propuesta_rifador | anulada
propuesta_rifador → propuesta_rifador | propuesta_ganador | agendada | anulada
propuesta_ganador → propuesta_rifador | agendada | anulada
agendada → propuesta_rifador | acta_por_revisar | anulada
acta_por_revisar → cerrada | correccion_pedida | anulada
correccion_pedida → acta_por_revisar | anulada
cerrada, anulada: finales
```
- **Vencida** y **pausada** son marcas con fecha, no estados: no se pierde en qué paso iba. Vencida la pone el
  trabajo `vencer_entregas` (bitácora); mientras está pausada nadie la mueve salvo el panel al reanudar.
- `en_persona`: si el ganador no autoriza biometría, la verificación queda «en persona» y la entrega pasa a
  `por_coordinar`; el acta exige `cedula_vista_en_persona = true` y A8 lo muestra.
- `anulada`: si una corrección del resultado (A6) cambia el ganador, la entrega vieja se anula y se crea otra.
- Lo que ve cada pantalla sale de un mapeo: panel (`por_agendar`, `agendada`, `falta_declaracion`,
  `acta_por_revisar`, `correccion_pedida`, `vencida`, `cerrada`), compradores (`pasos` identidad / entrega /
  declaración con `pendiente|en_revision|hecho|rechazado`) y rifadores (Coordinar · Entregar · Registrar · Validación).

**Verificación del ganador:** `en_revision → aprobada | rechazada`; `aprobada`, `rechazada`, `en_persona` finales
por intento (un nuevo intento es otra fila).

**Desembolso** (`el desembolso`)
```
retenido_entrega → por_pedir
por_pedir → por_aprobar
por_aprobar → en_transferencia (≤ umbral, una aprobación) | aprobacion_1 (> umbral)
aprobacion_1 → en_transferencia | por_aprobar (la segunda se rechaza)
en_transferencia → transferido | devuelto_banco
devuelto_banco → por_aprobar
transferido: final
```
La retención manual es una marca (con «Deshacer»): mientras está retenido no se pide ni se aprueba.

**Devolución:** `por_aprobar → aprobacion_1 → en_pago → devuelta | fallida`; `aprobacion_1 → por_aprobar`
(segunda rechazada); `fallida → en_pago`; retención como marca.

**Contracargo:** `por_responder → respondido | aceptado`; `respondido → ganado | perdido`.

**Partida:** `abierta → explicada | resuelta`; `explicada → resuelta`. **Conciliación:** `con_diferencia ⇄ conciliado`.

## 4. Doble aprobación (servicio que ya existe)

- **Desembolso ≤ umbral:** pide P (`finanzas.pedir`), aprueba A ≠ P (`finanzas.aprobar`) → orden al banco.
- **Desembolso > umbral** (`umbral_doble_aprobacion`, leído al aprobar): A ≠ P da la aprobación 1; en ese momento
  el módulo llama `aprobaciones.pedir(actor=A, accion="desembolso.aprobar_mayor")`. La aprobación 2 la da B por
  `aprobaciones.aprobar` (el servicio exige B ≠ A) y la separación del módulo exige B ≠ P. `al_aprobar` manda la
  orden al banco en la misma transacción.
- **Devoluciones:** siempre dos (igual que el desembolso mayor, acción `devolucion.aprobar`, permiso
  `finanzas.devolver`). Las que crea el sistema (rifa cancelada, ganador no vendido) no tienen quien pide.
- Los endpoints propios (`…/aprobacion`) deciden si es la 1 o la 2; la 2 también se puede dar desde
  `/admin/aprobaciones`.

## 5. Endpoints por pantalla

Comprador (sesión del titular del boleto ganador):
| Pantalla | Endpoint |
| --- | --- |
| C12 | `GET /premios` · `GET /premios/{boleto_id}` (pasos, plazo, fechas, motivo del rechazo, entrega, documentos) |
| C13 | `POST /premios/{boleto_id}/verificacion` (referencias `ARC-…` de identidad, autorización biométrica) |
| C14 | `POST /premios/{boleto_id}/entrega/aceptacion` (dirección) · `POST …/entrega/contrapropuesta` (fecha, franja, comentario) · `PUT /premios/{boleto_id}/declaracion` · `POST /premios/{boleto_id}/recibido` |

Rifador (dueño de la rifa):
| Pantalla | Endpoint |
| --- | --- |
| R16 | `GET /rifador/rifas/{codigo}/entrega` · `POST …/entrega/propuesta` · `POST …/entrega/aceptacion` · `POST …/entrega/acta` · `PUT …/entrega/declaracion-ganador` |
| R17 | `GET /rifador/rifas/{codigo}/desembolso` (línea Entrega registrada → En revisión → Aprobado → Transferido, «Pago devuelto», comprobante `LQ-…`) |

Panel:
| Pantalla | Endpoint | Permiso |
| --- | --- | --- |
| A8 | `GET /admin/entregas` · `GET /admin/entregas/{codigo_rifa}` | `entregas.ver` (lectura) |
| A8 | `POST /admin/entregas/{codigo}/cierre` · `…/correccion` · `…/incumplimiento` | `entregas.cerrar` |
| A8 | `POST /admin/entregas/{codigo}/pausa` · `…/reanudacion` | `entregas.cerrar` |
| A8 (C13) | `POST /admin/entregas/{codigo}/verificacion/decision` (revisión manual del ganador) | `perfiles.decidir` |
| A7 | `GET /admin/finanzas/resumen` | `finanzas.ver` |
| A7 Desembolsos | `GET /admin/finanzas/desembolsos` · `GET …/{codigo_rifa}` · `POST …/{codigo}/solicitud` · `POST …/{codigo}/aprobacion` · `POST …/{codigo}/retencion` · `DELETE …/{codigo}/retencion` | `finanzas.ver` / `.pedir` / `.aprobar` / `.pedir` |
| A7 Conciliación | `POST /admin/finanzas/cortes` · `GET /admin/finanzas/conciliacion` · `GET …/{codigo}` · `POST …/{codigo}/partidas/{id}/explicacion` · `…/devolucion` · `POST …/{codigo}/cierre` | `finanzas.ver` / `finanzas.conciliar` (nuevo) |
| A7 Devoluciones | `GET /admin/finanzas/devoluciones` · `GET …/{codigo}` · `POST /admin/finanzas/devoluciones` · `POST …/{codigo}/aprobacion` · `POST …/{codigo}/retencion` | `finanzas.ver` / `finanzas.devolver` |
| A7 Contracargos | `GET /admin/finanzas/contracargos` · `GET …/{codigo}` · `POST …/{codigo}/respuesta` · `POST …/{codigo}/aceptacion` | `finanzas.ver` / `finanzas.contracargos` (nuevo) |
| A7 Libro | `GET /admin/finanzas/libro?rifa=` (saldos por cuenta y si cuadra) | `finanzas.ver` |
| A6 (regla) | `POST /admin/rifas/{codigo}/ganador-no-vendido/resolucion` | `sorteos.confirmar` |

Avisos externos (servidor a servidor, firmados con HMAC, idempotentes por `evento_id`):
`POST /dinero/avisos/banco` (transferencia hecha o devuelta) y `POST /dinero/avisos/pasarela` (devolución hecha
o fallida, contracargo recibido, contracargo resuelto). Ensayo: `POST /ensayo/banco/{referencia}/resultado`,
`POST /ensayo/pasarela/devoluciones/{codigo}/resultado`, `POST /ensayo/pasarela/contracargos`,
`POST /ensayo/pasarela/corte`.

## 6. Permisos por rol

Ya existen en la matriz: `finanzas.ver`, `finanzas.pedir` (operaciones, finanzas, superadministrador),
`finanzas.aprobar` (finanzas, superadministrador), `finanzas.devolver` (finanzas, cumplimiento,
superadministrador), `entregas.ver`, `entregas.cerrar` (operaciones, superadministrador), `perfiles.decidir`.
Nuevos (se suman por `Modulo.permisos`): `finanzas.conciliar` y `finanzas.contracargos` para finanzas,
superadministrador y administrador. Fiscalización: solo lectura (`SOLO_LECTURA` en toda escritura).
Separación: quien pide no aprueba (desembolsos y devoluciones); quien dio la aprobación 1 no da la 2.

## 7. Proveedores simulados (adaptadores)

- **Identidad del ganador** (`proveedores.IdentidadGanador`): simulado con escenarios (aprobada, en revisión,
  rechazada con motivo, documento que no coincide); en producción `503 PROVEEDOR_IDENTIDAD_NO_CONFIGURADO`.
- **Banco** (`proveedores.Banco`): `transferir(referencia, valor, cuenta)` → orden aceptada; el resultado llega
  por aviso firmado. En producción `503 BANCO_NO_CONFIGURADO`.
- **Pasarela (devoluciones y cortes):** `devolver(pago, valor)` y `corte(fecha)`; el simulado arma el corte con
  los pagos aprobados de la base y deja inyectar diferencias en ensayo.

## 8. Eventos

Emite (vía `core/eventos.publicar`, prefijo `entrega.` y `dinero.`): `entrega.creada`, `entrega.ganador_verificado`,
`entrega.agendada`, `entrega.acta_registrada`, `entrega.cerrada`, `entrega.vencida`, `entrega.incumplimiento`,
`dinero.desembolso_transferido`, `dinero.devolucion_pagada`, `dinero.contracargo_recibido`. Datos: códigos e ids
en texto, nunca datos sensibles.

Escucha (si el núcleo los publica; si no, un trabajo en segundo plano cubre el hueco): `sorteo.confirmado`
(crea la entrega), `rifa.cancelada` (abre la devolución a compradores).

Provee la interfaz `entregas` de `core/proveedores` (pausar, reanudar, estado) para A6 y A9.

## 9. Lo que necesito de otros (va a `INTEGRAR.md`)

1. **sorteos:** publicar `sorteo.confirmado` (y `sorteo.corregido`); que la liquidación lea el estado del
   desembolso de este módulo (o exponga una función para marcarlo); un contrato para crear un nuevo intento de
   sorteo (opción «sortear de nuevo» decidida por el panel).
2. **rifas:** transición `ganador_no_vendido → cancelada` y `en_venta | ventas_cerradas → cancelada` (rifa
   cancelada con devolución a compradores), y publicar `rifa.cancelada`.
3. **pagos:** `marcar_devuelto(db, pago, actor)` (POR_DEVOLVER → DEVUELTO) para cerrar las devoluciones de pagos.
4. **boletos:** `anular_boleto(db, boleto_id, motivo, actor)` (contracargo aceptado, fraude, devolución).
5. **archivos:** propósitos `acta_entrega`, `declaracion_jurada`, `foto_entrega` (mientras tanto se aceptan
   `evidencia` e `identidad`).
6. **catalogo:** motivos `otro` en las listas de dinero; lista nueva `rechazo_ganador`; parámetros nuevos de este
   módulo (se registran por `Modulo.parametros`).

## 10. Pruebas (base propia) y prueba en vivo (puerto 8011, base propia)

- El libro cuadra en cada caso (asserts de débitos = créditos por transacción y global).
- Un desembolso sobre el umbral no sale sin la segunda aprobación de otra persona (y tampoco de quien pidió).
- Repetir un aviso del banco o de la pasarela no duplica dinero; repetir una operación no repite el asiento.
- Recorrido completo: ganador → verificación → coordinación → acta → cierre (A8) → liquidación → desembolso
  → transferido → rifa liquidada.
- Además: rechazo y reintento de la verificación, revisión manual, en persona, plazo vencido, pausa, corrección
  del acta, permisos por rol y solo lectura, devoluciones (rifa cancelada, cobro duplicado, pago previo no
  autorizado), contracargos (ganado, perdido, aceptado), conciliación con partidas, ganador no vendido.
