# Pedidos de `dinero_entrega` a la integradora

Módulo: **Dinero y entrega** · Alcance: A7 (desembolsos, conciliación, devoluciones, contracargos), C12–C14, R16 y A8.
Puerto de prueba: **8011** · Bases: `clover_dinero_entrega` (API) y `clover_test_dinero_entrega` (pruebas) · Prefijo de tablas: `de_`

Provee: `entregas` (pausar, reanudar, estado de la entrega de una rifa).
Consume: eventos `sorteo.confirmado`, `sorteo.corregido`, `rifa.estado_cambiado`, `pago.estado_cambiado`;
`pagos.asentar` (libro de doble partida, siempre a través de `libro.asentar_una_vez`); `aprobaciones.registrar_accion`;
`archivos.tipos.registrar_proposito`; `rifas.ciclo.cambiar_estado`; `operador.tramitar` (`registrar_entrega`).

Plan, decisiones y máquinas de estados: `PLAN.md`. Qué quedó y qué no: `ENTREGA.md`.

## Estado

- [x] Listo para integrar (pruebas propias en verde con `python -m scripts.modulo dinero_entrega pruebas --todo`;
  conteo y salida en `ENTREGA.md` §4). Los pedidos al núcleo de abajo **no bloquean** la integración: el módulo
  funciona sin ellos y cada uno dice qué mejora.

## Rutas nuevas (contrato, solo aditivo)

55 rutas nuevas; ninguna redefine una existente. Todas responden con el formato de error común.

| Pantalla | Método | Ruta | Qué hace |
| --- | --- | --- | --- |
| C12 | GET | `/premios` | Mis premios por reclamar o entregados |
| C12–C14 | GET | `/premios/{boleto_id}` | Premio con sus tres pasos, plazo, fechas, motivo del rechazo, entrega y declaración |
| C13 | POST | `/premios/{boleto_id}/verificacion` | Verificación de identidad del ganador (o «en persona» sin biometría) |
| C14 | POST | `/premios/{boleto_id}/entrega/aceptacion` | Aceptar la propuesta del rifador (con dirección opcional) |
| C14 | POST | `/premios/{boleto_id}/entrega/contrapropuesta` | Otra fecha y franja, comentario ≤ 200 |
| C14 | PUT | `/premios/{boleto_id}/declaracion` | Declaración jurada firmada (`ARC-…`) |
| C14 | POST | `/premios/{boleto_id}/recibido` | «Lo recibí» (irreversible) |
| R16 | GET | `/rifador/rifas/{codigo}/entrega` | Entrega vista por el rifador |
| R16 | POST | `/rifador/rifas/{codigo}/entrega/propuesta` | Proponer fecha, hora, lugar, quién entrega y teléfono |
| R16 | POST | `/rifador/rifas/{codigo}/entrega/aceptacion` | Aceptar la contrapropuesta del ganador |
| R16 | POST | `/rifador/rifas/{codigo}/entrega/acta` | Acta: fotos, firmas, declaración del rifador |
| R16 | PUT | `/rifador/rifas/{codigo}/entrega/declaracion-ganador` | Declaración del ganador firmada en papel |
| R17 | GET | `/rifador/rifas/{codigo}/desembolso` | Línea del desembolso, «Pago devuelto», comprobante `LQ-…` |
| A8 | GET | `/admin/entregas` · `/admin/entregas/{codigo}` | Cola (pestañas, vencidas, filtros) y detalle |
| A8 | POST | `/admin/entregas/{codigo}/cierre` · `/correccion` · `/incumplimiento` · `/pausa` · `/reanudacion` | Acciones del panel |
| C13 (panel) | POST | `/admin/entregas/{codigo}/verificacion/decision` | Revisión manual del ganador |
| A6 | GET · POST | `/admin/rifas/{codigo}/ganador-no-vendido` · `/resolucion` | Regla «ganador no vendido» |
| A7 | GET | `/admin/finanzas/resumen` | Encabezado de A7 |
| A7 | GET · POST · DELETE | `/admin/finanzas/desembolsos…` (`/{codigo}`, `/solicitud`, `/aprobacion`, `/retencion`) | Desembolsos |
| A7 | POST · GET | `/admin/finanzas/cortes`, `/admin/finanzas/conciliacion…` (`/{codigo}`, `/partidas/{partida}/{accion}`, `/cierre`) | Conciliación |
| A7 | GET · POST · DELETE | `/admin/finanzas/devoluciones…` (`/{codigo}`, `/aprobacion`, `/retencion`, `/reintento`) | Devoluciones |
| A7 | GET · POST | `/admin/finanzas/contracargos…` (`/{codigo}`, `/respuesta`, `/aceptacion`) | Contracargos |
| A7 · A12 | GET | `/admin/finanzas/libro?rifa=` | Saldos del libro y si cuadra |
| — | POST | `/dinero/avisos/banco` · `/dinero/avisos/pasarela` | Avisos firmados (HMAC, cabecera `X-Firma`), idempotentes |
| Ensayo | POST | `/ensayo/banco/{codigo}/resultado` · `/ensayo/pasarela/devoluciones/{codigo}/resultado` · `/ensayo/pasarela/contracargos` · `/ensayo/pasarela/contracargos/{codigo}/resultado` · `/ensayo/pasarela/corte` | Simuladores (404 en producción) |

`MODULO.plan_contrato` trae la lista completa (pantalla, método, ruta, resumen) para `docs/api/ESTADO.md`.
Las respuestas son JSON en `snake_case` (sin `response_model` todavía: ver «Cambios de contrato»).

## Tablas y migraciones

Rama `dinero_entrega`, una revisión: `dinero_entrega_0001` (cuelga de `0007`). **Solo agrega**; `downgrade` probado
(baja y sube en `clover_dinero_entrega`). Tablas: `de_entregas`, `de_verificaciones_ganador`, `de_actas`,
`de_desembolsos`, `de_devoluciones`, `de_devoluciones_destinatarios`, `de_cortes_pasarela`, `de_lineas_corte`,
`de_conciliaciones`, `de_partidas`, `de_contracargos`, `de_avisos_externos`, `de_asientos`,
`de_resoluciones_no_vendido`. Secuencias: `de_entrega_codigo_seq` (EN-…), `de_acta_numero_seq` (AE-…),
`de_movimiento_seq` (MV-…, empieza en 4800). Llaves foráneas solo hacia el núcleo (`usuarios`, `rifas`, `sorteos`,
`boletos`, `pagos`, `liquidaciones`, `aprobaciones`). No hay tablas de catálogo propias.

## Permisos nuevos por rol

Ninguno. Conciliar y responder contracargos usan `finanzas.aprobar` (finanzas, superadministrador, administrador). El
resto: `finanzas.ver/pedir/aprobar/devolver`, `entregas.ver/cerrar`, `perfiles.decidir`, `sorteos.ver/confirmar`.

**Aviso para el marco:** al principio declaré `finanzas.conciliar` y `finanzas.contracargos` por `Modulo.permisos`, y
la prueba del núcleo `tests/test_permisos_r2.py::test_matriz_de_permisos_coincide_con_permisos_base` falló con
`pruebas --todo`: compara la matriz de la base con `PERMISOS_POR_ROL` exacto y no suma los permisos de los módulos.
Cualquier módulo que use `Modulo.permisos` la va a romper. Lo resolví sin permisos nuevos (y borré esas filas de mis
dos bases), pero conviene que esa prueba sume `modulos.activos()[*].permisos`.

## Listas de motivos nuevas

`rechazo_ganador` (C13): `respaldo_borroso`, `frente_borroso`, `cedula_no_coincide`, `selfie_no_coincide`,
`foto_de_pantalla`, `prueba_de_vida`, `otro` (detalle opcional). Usa las listas de dinero que ya existen
(`aprobar_desembolso`, `retener_desembolso`, `liberar_desembolso`, `devolucion`, `anular_boleto`, `partida_explicada`,
`aceptar_contracargo`, `pedir_correccion`, `caso_incumplimiento`, `abrir_caso`, `retener_devolucion`).

## Parámetros nuevos (con fuente «ley» o «supuesto»)

Todos «supuesto»: `desembolso_plazo_dias_habiles` (3), `devolucion_plazo_dias_habiles` (5),
`contracargo_plazo_respuesta_dias` (7), `entrega_revision_dias_habiles` (5), `identidad_ganador_retencion_meses` (6),
`entrega_franjas` (09–12, 12–15, 15–18), `entrega_tarjeta_propiedad_grupos` (motos, carros, vehiculos).
Lee del núcleo: `plazo_entrega_dias`, `plazo_reclamo_premio_dias`, `umbral_doble_aprobacion`, `pasarela_pb`,
`regla_ganador_no_vendido` (de los parámetros congelados de la rifa, igual que `sorteos`).

## Eventos que publica y que escucha

Publica (datos: códigos e ids en texto, nada sensible):

| Evento | Datos |
| --- | --- |
| `entrega.creada` | `rifa_codigo, entrega, ganador_id` |
| `entrega.ganador_verificado` | `rifa_codigo, entrega` |
| `entrega.agendada` | `rifa_codigo, entrega` |
| `entrega.acta_registrada` | `rifa_codigo, entrega` |
| `entrega.cerrada` | `rifa_codigo, entrega` |
| `entrega.vencida` | `rifa_codigo, entrega, plazo` (`reclamo` o `entrega`) |
| `entrega.incumplimiento` | `rifa_codigo, entrega, motivo_codigo, rifador_id` (para que `soporte_control` abra el caso de A9) |
| `dinero.desembolso_transferido` | `rifa_codigo, desembolso, valor` |
| `dinero.devolucion_pagada` | `devolucion, valor` |
| `dinero.contracargo_recibido` | `contracargo, rifa_codigo, valor` |
| `dinero.caso_pedido` | `rifa_codigo, partida, tipo, motivo_codigo, detalle` (A7 «Abrir caso» → A9) |

Escucha: `sorteo.confirmado` (crea la entrega o aplica la regla de no vendido), `sorteo.corregido` (la entrega sigue
al ganador nuevo o se anula), `rifa.estado_cambiado` (rifa cancelada → devolución a compradores),
`pago.estado_cambiado` (pago «por devolver» → devolución; de vuelta a «aprobado» → la anula). Si un evento no
llega, los trabajos del módulo cubren el hueco.

## Proveedores que registra y que usa

Registra `entregas` (`ImplementacionEntregas`). No usa interfaces de otros módulos. Adaptadores propios y simulados:
identidad del ganador, banco y pasarela (devoluciones y corte); en producción responden 503 con mensaje claro.

## Propósitos de archivo nuevos

`acta_entrega` (PDF/JPG/PNG, 10 MB), `declaracion_jurada` (PDF/JPG/PNG, 10 MB, sensible), `foto_entrega`
(JPG/PNG/WEBP/PDF, 10 MB). Las fotos de identidad del ganador usan `identidad` (núcleo). Fuera de producción también
se aceptan `evidencia` y referencias de texto, como el resto del backend.

## Trabajos en segundo plano

`dinero_entrega.crear_entregas`, `dinero_entrega.vencer_entregas`, `dinero_entrega.purgar_identidad_ganador`,
`dinero_entrega.sincronizar_desembolsos`. Idempotentes; cada uno hace su commit.

## Pedidos al núcleo

Nada de esto lo hice yo. Ninguno bloquea; los marcados ★ cierran un hueco visible.

1. ★ **pagos · `marcar_devuelto(db, pago, actor)`** (POR_DEVOLVER → DEVUELTO, sin asiento: el asiento lo hace este
   módulo). Sin esto, el pago de una devolución ya pagada se queda «por devolver» en `pagos` (el dinero y el libro sí
   quedan bien). El módulo lo llama con `getattr`, así que basta con agregarlo. Prueba:
   `test_devoluciones.py::test_pago_aprobado_sin_boleto_se_devuelve` (hoy acepta los dos estados).
2. ★ **boletos · `anular_boleto(db, boleto_id, motivo, actor)`** (VIGENTE|GANADOR|NO_GANADOR → ANULADO). Lo usan:
   contracargo aceptado o perdido, devolución pagada de un boleto, partida «boleto sin pago». Sin esto, el contracargo
   queda con `anulacion_boleto = "pendiente_integracion"` y «Anular boleto» de la conciliación responde
   `503 MODULO_NO_DISPONIBLE`. Se llama con `getattr`.
3. ★ **rifas · transiciones a `cancelada`** desde `en_venta`, `ventas_cerradas` y `ganador_no_vendido` (rifa
   cancelada o suspendida con devolución a compradores). Hoy la máquina no las tiene: la devolución sí se abre, pero la
   rifa se queda en su estado. El módulo pasa la rifa a cancelada si `MAQUINA_RIFA.puede(...)`.
4. **sorteos · `programar_nuevo_intento(db, rifa, actor) -> Sorteo`** para que el panel elija «sortear de nuevo»
   cuando la regla no es automática. Sin esto esa opción responde `503 MODULO_NO_DISPONIBLE` (la de devolver sí
   funciona). Se llama con `getattr`.
5. **sorteos · estado del desembolso en R17.** `GET /rifador/rifas/{codigo}/liquidacion` sigue mostrando
   `estado_desembolso` = `espera_entrega` aunque el desembolso ya se haya transferido (la columna es de `sorteos`).
   Propongo que `_liquidacion_dict` lea `proveedores`/evento de este módulo, o simplemente que las apps usen
   `GET /rifador/rifas/{codigo}/desembolso` (nuevo). Su `linea_desembolso` sí avanza porque lee el historial de la rifa.
   Igual en R15: `ganador_entrega.verificacion_identidad` sigue fijo en «pendiente»; puede leer
   `proveedores.obtener("entregas").estado(db, codigo)` (`identidad_*` → pendiente/rechazada, el resto → verificada).
6. **catalogo · motivos:** las listas de dinero piden 10 caracteres de detalle aunque el diseño de A7 dice que en
   «aprobar_desembolso» el texto es opcional salvo con «Otro motivo», y no traen `otro` (lo pide también
   `apps/panel/BRECHAS-api.md` §44). Sugiero `detalle_opcional` en `aprobar_desembolso` y agregar `otro`.
7. **config · `CLOVER_BANCO_SECRETO`.** Hoy el banco simulado firma con `pasarela_secreto`. El módulo ya lee
   `settings.banco_secreto` si existe.
8. **eventos:** agregar a la tabla de `docs/backend-modulos.md` §7 los que publica este módulo (arriba).
9. **Liquidación antes de la entrega:** `sorteos` deja liquidar una rifa sorteada antes de cerrar la entrega; este
   módulo lo respeta (el desembolso queda «retenido» hasta el cierre). Si se prefiere liquidar solo después del
   cierre, es un cambio en `sorteos._ESTADOS_LIQUIDABLES`.

## Cambios de contrato para CAMBIOS.md

Solo aditivos (rutas nuevas). Para las apps:
- **Compradores (C12–C14):** `/premios…`. La forma sigue `Reclamo` de `packages/datos-compradores` (`pasos`
  identidad/entrega/declaración con `pendiente|en_revision|hecho|rechazado`, `plazo`, `fechas`, `entrega`,
  `declaracion`) más `variante` (inicial, revision, rechazado, propuesta, coordinar, declaracion, completo, vencido).
  Las fotos de identidad se suben con `POST /archivos` (`proposito=identidad`) y se mandan como referencias.
- **Rifadores (R16, R17):** `/rifador/rifas/{codigo}/entrega…` y `/desembolso`. Estados visibles «Por coordinar»,
  «Pendiente de validación», «Validada», con `paso` y `subestado` (pendiente, propuesta_enviada, contrapropuesta,
  confirmada, con_observaciones, esperando_validacion, validada).
- **Panel (A7, A8):** la forma sigue `apps/panel/src/datos/tipos/dinero.ts` en `snake_case`. Diferencias: el
  desembolso suma los estados `en_transferencia` y `devuelto_banco`; la devolución, `en_pago`, `fallida`, `anulada`;
  el contracargo, `ganado` y `perdido`. Las acciones traen `true` o `{razon, …}` como `Bloqueo`.
- Sin `response_model` todavía (salida `dict`): el OpenAPI documenta entradas y errores, no la forma de salida.

## Cómo probarlo a mano

```powershell
.venv\Scripts\python -m scripts.modulo dinero_entrega pruebas
```

```powershell
.venv\Scripts\python -m scripts.modulo dinero_entrega api
```

Con la API del 8011 arriba: `python -m scripts.recorrido_ensayo --api http://127.0.0.1:8011` deja una rifa sorteada y
liquidada; el recorrido del módulo (entrega → cierre → desembolso → banco) está en `ENTREGA.md` §5 con su salida real.
