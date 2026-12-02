# Módulo `dinero_entrega` · entrega

Fecha: 01/12/2026. Código en `backend/app/modulos/dinero_entrega/` y pruebas en `backend/tests/dinero_entrega/`.
Plan y máquinas de estados: `PLAN.md`. Pedidos a la integradora: `INTEGRAR.md`. Nada se subió ni se hizo commit.

## 1. Qué quedó

**Ganador y entrega del premio (C12–C14, R16, A8)**
- La entrega nace sola cuando se confirma un sorteo con ganador (evento `sorteo.confirmado`; un trabajo en segundo
  plano cubre el hueco si el evento no llega). El ganador recibe el aviso con sus tres pasos y el aviso antifraude.
- Plazos desde la confirmación del sorteo: `plazo_reclamo_premio_dias` para verificarse y `plazo_entrega_dias` para
  cerrar la entrega. El trabajo `vencer_entregas` marca las vencidas (bitácora y evento) sin perder en qué paso iban.
- **Verificación del ganador (C13)** con proveedor simulado detrás de un adaptador: aprobada, en revisión (la decide
  una persona del panel con `perfiles.decidir`) o rechazada con motivo y la foto que hay que repetir; al segundo
  rechazo, «una persona de Clover te escribe». Compara contra el titular del boleto nominativo y la mayoría de edad.
  Sin autorización biométrica: **verificación en persona** (el acta exige confirmar que se vio la cédula original).
  Solo se guardan referencias opacas, marcadas sensibles, y se borran 6 meses después de cerrar la entrega.
- **Coordinación:** propuesta del rifador (fecha, hora, lugar, quién entrega, teléfono, con los errores de R16),
  contrapropuesta del ganador (desde mañana hasta el fin del plazo, franjas fijas, comentario ≤ 200), aceptación de
  cualquiera de los dos, reprogramación.
- **Acta (R16)** el día de la entrega: fotos, tarjeta de propiedad cuando el premio es un vehículo (parámetro),
  firmas con su hora, permisos de fotos y declaración jurada del rifador con su texto. Si falta algo, la respuesta
  lista cada error («Te faltan 5 datos…»). La declaración del ganador la sube él (C14) o el rifador (firmada en papel).
  «Lo recibí» del ganador (irreversible, solo el día acordado y con la declaración subida).
- **Panel A8:** cola con pestañas, vencidas primero, filtros; detalle con ganador, resultado, premio, documentos, lista
  de revisión, seguimiento e historial; cerrar (casilla obligatoria, avisa lo que quedó sin marcar), pedir corrección
  (la fecha límite no cambia), caso de incumplimiento (evento para A9), pausa y reanudación. Cerrar pasa la rifa a
  «Premio entregado», registra la entrega ante el operador simulado, libera el desembolso y le manda la constancia al
  ganador.
- **Interfaz `entregas`** registrada (pausar, reanudar, estado) para A6 y A9. Si una corrección del resultado cambia
  el ganador, la entrega vieja se anula y se crea la del nuevo.
- **Regla «el número ganador no se vendió»:** con `sortear_de_nuevo` (la vigente) la resuelve `sorteos` como antes;
  con `devolver_a_compradores` el módulo abre la devolución a todos los compradores; con cualquier otro valor el panel
  decide (devolver funciona hoy; «sortear de nuevo» manual espera un contrato de `sorteos`). Se lee de los parámetros
  congelados de la rifa, igual que `sorteos`.

**Dinero (A7, R17)**
- **Libro:** todo movimiento va al libro de doble partida que ya existe, por `libro.asentar_una_vez(clave, …)`: una
  clave de negocio produce un solo asiento aunque la operación o el aviso se repitan. Pesos enteros. Cuentas nuevas:
  `banco_clover`, `contracargos_en_disputa`, `cobros_por_identificar`, `perdidas_contracargos`.
- **Desembolso:** nace de la liquidación de `sorteos` (no la recalcula) y queda retenido hasta cerrar la entrega.
  Hasta el umbral: pide una persona y aprueba otra. Sobre el umbral: aprobación 1 de una persona distinta de quien
  pidió (con motivo) y aprobación 2 por la doble aprobación que ya existe (`desembolso.aprobar_mayor`), que exige otra
  persona más; la separación del módulo impide que quien pidió dé la segunda. Bloquean la aprobación: retención
  manual, partidas abiertas en la conciliación y contracargos abiertos. Retener y liberar con motivo. Orden al banco
  simulado; el resultado llega por aviso firmado e idempotente: transferido (rifa «Liquidada», comprobante `LQ-…`,
  aviso al rifador) o devuelto por el banco (se pide de nuevo). Vista R17 con la línea Entrega registrada → En
  revisión → Aprobado → Transferido, la nota de doble aprobación, «Pago devuelto» y el comprobante.
- **Conciliación:** corte diario de la pasarela simulada (06:00), comparación por rifa y partidas idempotentes:
  pago sin boleto, boleto sin pago, cobro duplicado y contracargo. Acciones: explicar, pedir devolución, anular boleto
  (espera `boletos.anular_boleto`) y abrir caso (evento para A9). «Conciliar» solo sin partidas abiertas; asienta la
  liquidación de la pasarela al banco con su comisión.
- **Devoluciones:** siempre dos aprobaciones de personas distintas a quien pidió. Tipos: compradores de una rifa
  (cancelada o ganador no vendido; sin comisión), boletos puntuales, cobro duplicado, pago aprobado sin boleto (se abre
  solo cuando `pagos` lo deja «por devolver») y pago previo de una rifa no autorizada (igual, por el evento de pagos).
  Orden a la pasarela simulada por destinatario, aviso firmado, reintento si falla, retención. La diferencia de
  derechos y de comisión se devuelve dentro del desembolso (modelo de la liquidación vigente), con su línea aparte.
- **Contracargos:** llegan por aviso firmado (idempotente por referencia), se responden con evidencia o se aceptan
  con motivo; el banco los resuelve (ganado o perdido). Si se pierden o aceptan, los asume el rifador mientras no se le
  haya pagado (se descuentan del desembolso) y Clover si ya se le pagó.
- **Proveedores simulados** detrás de adaptadores (identidad, banco, pasarela); en producción responden 503 claro.

## 2. Cómo correrlo

Desde `backend\`:

```powershell
.venv\Scripts\python -m scripts.modulo dinero_entrega pruebas
```

```powershell
.venv\Scripts\python -m scripts.modulo dinero_entrega api
```

## 3. Endpoints por pantalla

| Pantalla | Endpoints |
| --- | --- |
| C12 | `GET /premios`, `GET /premios/{boleto_id}` |
| C13 | `POST /premios/{boleto_id}/verificacion` (+ `POST /archivos` con `proposito=identidad`); panel: `POST /admin/entregas/{codigo}/verificacion/decision` |
| C14 | `POST /premios/{boleto_id}/entrega/aceptacion`, `POST …/entrega/contrapropuesta`, `PUT /premios/{boleto_id}/declaracion`, `POST /premios/{boleto_id}/recibido` |
| R16 | `GET /rifador/rifas/{codigo}/entrega`, `POST …/entrega/propuesta`, `POST …/entrega/aceptacion`, `POST …/entrega/acta`, `PUT …/entrega/declaracion-ganador` |
| R17 | `GET /rifador/rifas/{codigo}/desembolso` (y la liquidación que ya existía) |
| A7 | `GET /admin/finanzas/resumen`; desembolsos: `GET /admin/finanzas/desembolsos`, `GET …/{codigo}`, `POST …/{codigo}/solicitud`, `POST …/{codigo}/aprobacion`, `POST` y `DELETE …/{codigo}/retencion`; conciliación: `POST /admin/finanzas/cortes`, `GET /admin/finanzas/conciliacion`, `GET …/{codigo}`, `POST …/{codigo}/partidas/{partida}/{explicacion\|devolucion\|anulacion\|caso}`, `POST …/{codigo}/cierre`; devoluciones: `GET` y `POST /admin/finanzas/devoluciones`, `GET …/{codigo}`, `POST …/{codigo}/aprobacion`, `POST` y `DELETE …/{codigo}/retencion`, `POST …/{codigo}/reintento`; contracargos: `GET /admin/finanzas/contracargos`, `GET …/{codigo}`, `POST …/{codigo}/respuesta`, `POST …/{codigo}/aceptacion`; libro: `GET /admin/finanzas/libro`; segunda aprobación también por `/admin/aprobaciones` |
| A8 | `GET /admin/entregas`, `GET /admin/entregas/{codigo}`, `POST …/cierre`, `POST …/correccion`, `POST …/incumplimiento`, `POST …/pausa`, `POST …/reanudacion` |
| A6 (regla) | `GET /admin/rifas/{codigo}/ganador-no-vendido`, `POST …/resolucion` |
| Avisos | `POST /dinero/avisos/banco`, `POST /dinero/avisos/pasarela` (firma HMAC en `X-Firma`) |
| Ensayo | `POST /ensayo/banco/{codigo}/resultado`, `POST /ensayo/pasarela/devoluciones/{codigo}/resultado`, `POST /ensayo/pasarela/contracargos`, `POST /ensayo/pasarela/contracargos/{codigo}/resultado`, `POST /ensayo/pasarela/corte` |

## 4. Pruebas

**Suite completa con el módulo activo** (`python -m scripts.modulo dinero_entrega pruebas --todo`, base
`clover_test_dinero_entrega`, 01/12/2026): **302 recogidas, 301 pasan, 1 se salta, 0 fallan.** La que se salta es
`tests/test_modulos_marco.py:67` («`entregas` ya tiene dueño activo»): el marco la salta a propósito cuando el dueño de
la interfaz está activo. En la primera corrida falló `test_permisos_r2.py::test_matriz_de_permisos_coincide_con_permisos_base`
por dos permisos nuevos que declaré; los quité (ver `INTEGRAR.md`) y la segunda corrida quedó en verde.

**Pruebas del módulo** (`python -m scripts.modulo dinero_entrega pruebas`): **34 pasan, 0 fallan** (la de purga de
identidad se agregó después de la corrida completa y pasó en la del módulo). ruff: `All checks passed!`, formato al día.

| Archivo | Casos | Qué cubre |
| --- | --- | --- |
| `test_recorrido.py` | 1 | **Recorrido completo** ganador → verificación → propuesta, contrapropuesta y aceptación → declaración → acta → «Lo recibí» → cierre en A8 (el fiscalizador no puede) → liquidación → desembolso de $ 71.672.000 con **dos aprobaciones**: quien pidió no aprueba (`MISMA_PERSONA`), la misma persona no da la 1 y la 2, quien pidió no da la 2 (`SEPARACION_DE_FUNCIONES`), **sin la segunda no sale dinero** → banco avisa **tres veces y hay un solo asiento** → rifa liquidada, R17 con comprobante, **libro que cuadra en cada paso**, bitácora íntegra |
| `test_entregas.py` | 13 | aviso al ganador con sus tres pasos; rechazada y reintento (foto a repetir, segundo rechazo); revisión manual en el panel (finanzas no decide); en persona sin biometría; errores de la propuesta y de la contrapropuesta; acta incompleta con la lista de lo que falta; falta la declaración, corrección del acta y segunda acta; plazo vencido (trabajo idempotente) e incumplimiento; pausa por la interfaz `entregas`; solo el titular ve su premio y permisos por rol; una sola entrega activa; corrección del resultado → la entrega pasa al ganador nuevo; purga de identidad a los 6 meses |
| `test_desembolsos.py` | 9 | no se pide antes de cerrar la entrega; hasta el umbral basta una aprobación de otra persona; sobre el umbral, rechazo y aprobación de la segunda desde `/admin/aprobaciones`; quien pide no da la segunda aunque tenga permiso (y no sale dinero); retener y liberar; el banco devuelve y se paga de nuevo; **el mismo aviso del banco desde dos hilos a la vez: un solo asiento**; firma inválida; cola por segmentos y solo lectura del fiscalizador |
| `test_devoluciones.py` | 5 | regla `devolver_a_compradores` (11 compradores, dos aprobaciones, aviso repetido, 11 asientos, libro); regla «decide el panel» (sortear de nuevo → 503 hasta integrar; devolver; quien decide no aprueba); con la regla vigente `sorteos` programa otro intento; pago aprobado sin boleto; devolución de un boleto con tres personas, falla de la pasarela y reintento |
| `test_contracargos_conciliacion.py` | 5 | contracargo repetido una sola vez, bloquea el desembolso, respuesta con evidencia, ganado; aceptado después de liquidar → se descuenta del desembolso y la cuenta del rifador termina en cero; perdido después de pagar → pérdida de Clover; conciliación con cobro duplicado y pago sin boleto (partidas idempotentes, conciliar, liquidación al banco con 2,9 %, devolución del duplicado); partida abierta frena el desembolso |
| `test_dinero_entrega_registro.py` | 1 | el módulo se registra (de la integradora) |

Más lentas: `test_correccion_del_resultado_cambia_la_entrega_de_ganador` 13,5 s, `test_solo_el_titular_ve_su_premio`
10,9 s (Docker en Windows).

## 5. Prueba en vivo (puerto 8011, base `clover_dinero_entrega`)

Con la API del módulo arriba (`scripts.modulo dinero_entrega api`, migra, siembra núcleo + módulo y sirve en el 8011),
primero corrí el recorrido de ensayo de la integradora contra el 8011 (`scripts.recorrido_ensayo --api …:8011`, sin
errores: deja la rifa sorteada y liquidada con Laura ganadora del 0427) y después el del módulo,
`tests/dinero_entrega/recorrido_vivo.py`, solo por HTTP. Salida real de la última corrida (las rutas largas recortadas
por el propio guion):

```text
[Ingreso]
    A1 · agomez: contraseña + código a a•••@clover.example → roles ['operaciones'], 31 permisos
    A1 · crios: contraseña + código a c•••@clover.example → roles ['finanzas'], 11 permisos
    A1 · dcardenas: contraseña + código a d•••@clover.example → roles ['superadministrador'], 38 permisos
    reloj de ensayo → 2026-12-01 14:58 (desplazamiento 0 s)
    GET    /admin/entregas/RF-00210  →  200
    reloj de ensayo → 2027-01-02 09:40 (desplazamiento 2745676 s)
    A1 · agomez: contraseña + código a a•••@clover.example → roles ['operaciones'], 31 permisos
    A1 · crios: contraseña + código a c•••@clover.example → roles ['finanzas'], 11 permisos
    A1 · dcardenas: contraseña + código a d•••@clover.example → roles ['superadministrador'], 38 permisos
    ingreso con código de un solo uso (buzón simulado): compradora155108@ejemplo.com → roles ['comprador']
    ingreso con código de un solo uso (buzón simulado): rifador155108@ejemplo.com → roles ['rifador']

[C12 · La ganadora ve su premio]
    GET    /premios  →  200
      · premio: Moto Yamaha MT-03 2027 · boleto N.º 0427 · rifa RF-00210
      · pasos: {'identidad': 'pendiente', 'entrega': 'pendiente', 'declaracion': 'pendiente'}
      · plazo: 2027-01-31T23:59:00-05:00 (quedan 29 días)
      · aviso: Reclamar tu premio no tiene costo. Nadie de Clover ni el rifador te va a pedir dinero para entregártelo.

[R16 · El rifador intenta coordinar antes de la verificación]
    POST   /rifador/rifas/RF-00210/entrega/propuesta  →  409
      · respuesta: COORDINACION_NO_DISPONIBLE: Podrás coordinar la entrega cuando Clover verifique al ganador.

[C13 · Verificación: primero rechazada, luego aprobada (proveedor simulado)]
    POST   /premios/0b6fe908-cf33-466f-bbf0-5674a6122543/verificacion  →  200
      · salida: rechazado · La foto del respaldo de la cédula salió borrosa. · repetir: cedula_reverso
    POST   /premios/0b6fe908-cf33-466f-bbf0-5674a6122543/verificacion  →  200
      · salida: identidad hecho · variante coordinar

[R16 → C14 · Propuesta, contrapropuesta y aceptación]
    POST   /rifador/rifas/RF-00210/entrega/propuesta  →  200
      · rifador: propuesta_enviada · ganador Laura Restrepo · C.C. terminada en 5108
    POST   /premios/0b6fe908-cf33-466f-bbf0-5674a6122543/entrega/contrapropuesta  →  200
      · ganadora: Enviamos tu propuesta. Te avisamos cuando Motos del Pacífico 155108 S.A.S. responda.
    POST   /rifador/rifas/RF-00210/entrega/aceptacion  →  200
      · rifador acepta: confirmada · 2027-01-04 12:00-15:00

[C14 · Declaración jurada de la ganadora]
    PUT    /premios/0b6fe908-cf33-466f-bbf0-5674a6122543/declaracion  →  200
      · pasos: {'identidad': 'hecho', 'entrega': 'hecho', 'declaracion': 'en_revision'}

[R16 · El día de la entrega: acta incompleta y luego completa]
    reloj de ensayo → 2027-01-05 03:40 (desplazamiento 2983274 s)
    A1 · agomez: contraseña + código a a•••@clover.example → roles ['operaciones'], 31 permisos
    A1 · crios: contraseña + código a c•••@clover.example → roles ['finanzas'], 11 permisos
    A1 · dcardenas: contraseña + código a d•••@clover.example → roles ['superadministrador'], 38 permisos
    POST   /rifador/rifas/RF-00210/entrega/acta  →  422
      · incompleta: Te faltan 4 datos para registrar la entrega. ['Agrega la tarjeta de propiedad o el trámite de matrícula.', 'Falta la firma de quien entrega.', 'Falta la firma de quien recibe.', 'Marca la casilla de la declaración jurada.']
    POST   /rifador/rifas/RF-00210/entrega/acta  →  200
      · acta: AE-000003 · estado Pendiente de validación
    POST   /premios/0b6fe908-cf33-466f-bbf0-5674a6122543/recibido  →  200
      · ganadora confirma: variante completo

[A8 · Panel: cola y cierre]
    GET    /admin/entregas  →  200
      · cola: [('RF-00210', 'Acta por revisar'), ('RF-00151', 'Esperando resultado'), ('RF-00183', 'Esperando resultado'), ('RF-00204', 'Esperando resultado'), ('RF-00205', 'Esperando resultado')]
    POST   /admin/entregas/RF-00210/cierre  →  403
      · finanzas intenta cerrar: SIN_PERMISO: Tu rol no tiene permiso para hacer esto. Pídeselo a quien administra el equipo.
    POST   /admin/entregas/RF-00210/cierre  →  200
      · cierre: Premio entregado · sin marcar: ['El serial del premio coincide con la factura']
      · mensaje: Entrega cerrada. La rifa pasa a «Premio entregado» y Finanzas ya puede pedir el desembolso.

[A7 · Desembolso]
    GET    /admin/finanzas/desembolsos/RF-00210  →  200
      · desembolso: MV-004802 · $ 17.780.240 · estado por_pedir · aprobaciones requeridas 1
      · antes de aprobar: [('sorteo_confirmado', True), ('ganador_verificado', True), ('acta_firmada', True), ('conciliacion', False), ('sin_reclamos', True), ('cuenta_verificada', True)]
    POST   /admin/finanzas/desembolsos/RF-00210/solicitud  →  200
    POST   /admin/finanzas/desembolsos/RF-00210/aprobacion  →  409
      · quien pidió intenta aprobar: MISMA_PERSONA: Pediste este desembolso el 05/01/2027 03:40. Lo aprueba otra persona con permiso.
    POST   /admin/finanzas/desembolsos/RF-00210/aprobacion  →  200
      · aprobado: en_transferencia · orden al banco TR-004802-1

[Banco simulado: el aviso llega dos veces]
    POST   /ensayo/banco/MV-004802/resultado  →  200
      · aviso: {'evento_id': 'EV-VIVO-RF-00210', 'duplicado': False, 'efecto': 'desembolso_transferido'}
    POST   /ensayo/banco/MV-004802/resultado  →  200
      · aviso: {'evento_id': 'EV-VIVO-RF-00210', 'duplicado': True, 'efecto': 'desembolso_transferido'}

[R17 · El rifador ve su desembolso]
    GET    /rifador/rifas/RF-00210/desembolso  →  200
      · estado: Transferido
      · línea: [('Entrega registrada', 'hecho'), ('En revisión', 'hecho'), ('Aprobado', 'hecho'), ('Transferido', 'hecho')]
      · comprobante: {'referencia': 'LQ-004802-2027', 'fecha': '2027-01-05T03:40:04.570814-05:00', 'valor': 17780240, 'titular': 'Motos del Pacífico 155108 S.A.S.', 'nit': '915510805-1', 'tipo_cuenta': 'corriente', 'terminacion': '4321'}

[Libro y bitácora]
    GET    /admin/finanzas/libro?rifa=RF-00210  →  200
      · cuadra: True · 4 transacciones · débitos 54047440 = créditos 54047440
      · saldos de la rifa: {'banco_clover': -17780240, 'comision_cobrada_anticipada': -19200, 'custodia_compradores': 0, 'derechos_por_pagar_operador': -33600, 'pasarela_costos': -6960, 'pasarela_por_cobrar': 18480000, 'poliza_por_pagar_aseguradora': -640000, 'rifador_por_pagar': 0}
    GET    /admin/finanzas/libro  →  200
      · libro completo cuadra: True
    GET    /admin/bitacora/integridad  →  200
      · bitácora íntegra: {'integra': True, 'eventos': 279, 'roto_en': None, 'ultima_huella': 'c26d0fffd2d34006ef275c7c2db8ee8df692e0e25fc9b1093da1ad8f4de1a744'}
    reloj de ensayo → 2026-12-01 14:58 (desplazamiento 0 s)

Recorrido del módulo sin errores.
```

Notas de la corrida:
- El desembolso de esta rifa es de $ 17.780.240 (3 boletos vendidos): no pasa el umbral, así que basta una
  aprobación. La doble aprobación sobre el umbral está probada en las pruebas (recorrido y desembolsos).
- En una corrida anterior el guion mandaba siempre el mismo `evento_id` al banco; en la segunda rifa el aviso se
  trató como repetido y ese desembolso (MV-004801 de RF-00209) quedó «en transferencia» en mi base de ensayo. Es el
  comportamiento idempotente esperado; el guion ya usa un `evento_id` por rifa.
- Al terminar, el reloj de ensayo vuelve a la hora real y la API del 8011 queda apagada.

## 6. Supuestos que tomé

1. **Fórmula del desembolso:** manda la liquidación que ya existe (modelo del rifador: derechos y comisión se ajustan
   a lo vendido y se devuelven dentro del desembolso). El panel diseñó otra (comisión sobre lo vendido, derechos sin
   ajustar): hay que unificar; el módulo no la recalcula.
2. **Plazos desde la confirmación del sorteo** (como A8), no desde la fecha del sorteo (compradores y rifadores).
3. **Dos declaraciones:** la del rifador va en el acta; la del ganador la sube él o el rifador (firmada en papel).
4. **Sin cierre automático:** si el ganador no confirma «Lo recibí», cierra el panel con el acta y la declaración.
5. **Sobre el umbral son tres personas** (quien pide, aprobación 1, aprobación 2), como el pie de A7 («Ni él ni …
   pueden dar la segunda aprobación»). Hasta el umbral, dos (quien pide y quien aprueba).
6. **Devoluciones: tres personas también**, salvo las que abre el sistema (dos).
7. **Bloquean el pago** las partidas abiertas y los contracargos abiertos; la conciliación hecha no es obligatoria
   (sale en «Antes de aprobar» y el motivo «Aprobado con observación» cubre ese caso).
8. **Contracargo perdido o aceptado:** lo asume el rifador si aún no se le pagó; si ya se le pagó, Clover.
9. **Estados finales del contracargo** `ganado` y `perdido` (el diseño no los define). Plazo de respuesta 7 días.
10. **Banco simulado** firma con el secreto de la pasarela mientras no haya `CLOVER_BANCO_SECRETO`.
11. **Celular del ganador:** no se le muestra al rifador (duda abierta del diseño); coordinan por la app.
12. **Tarjeta de propiedad** obligatoria en el acta solo para vehículos (parámetro de grupos de premio).
13. **Retención de identidad:** 6 meses después de cerrar la entrega (propuesta de C13, la valida legal).
14. **El corte de la pasarela simulada** se arma con los pagos aprobados; en ensayo se le agregan cobros duplicados.

## 7. Lo que no alcancé o no funciona del todo (sin adornos)

- **Depende de la integradora (el módulo funciona sin esto, pero queda un hueco):**
  - El pago de una devolución ya pagada se queda «por devolver» en `pagos` (falta `pagos.marcar_devuelto`). El dinero
    y el libro sí quedan bien.
  - Los boletos no se anulan (falta `boletos.anular_boleto`): el contracargo aceptado queda con
    `anulacion_boleto = "pendiente_integracion"` y «Anular boleto» de la conciliación responde 503.
  - Una rifa en venta o con ganador no vendido no puede pasar a «cancelada» (la máquina del núcleo no lo permite): la
    devolución a compradores sí se abre, pero la rifa no cambia de estado.
  - «Sortear de nuevo» elegido por el panel responde 503 hasta que `sorteos` exponga un contrato para programar el
    intento. Con la regla automática vigente sí funciona (lo hace `sorteos`).
  - R15 y la liquidación de R17 (rutas de `sorteos`) siguen mostrando la verificación «pendiente» y
    `estado_desembolso = espera_entrega`; la verdad está en las rutas nuevas (`/entrega`, `/desembolso`).
- **Sin `response_model`:** las salidas son `dict` documentadas aquí y en `INTEGRAR.md`; el OpenAPI no trae su forma.
- **Sin PDF:** «Descargar el acta (PDF)», el comprobante `LQ-…` en PDF y «Exportar partidas» no están; el acta y el
  comprobante salen como datos.
- **A7 incompleto frente al diseño:** no hice las pestañas «Derechos» (saldo y verificación del pago de derechos) ni
  «Comisiones» (informe por mes), ni «Descargar corte de la pasarela», ni la sugerencia del asistente.
- **A8:** «Escribir al rifador» (mensajería) y «Proponer sanción» son de otros módulos; el caso de incumplimiento solo
  publica el evento `entrega.incumplimiento` (nadie lo escucha hasta que `soporte_control` se integre).
- **C14:** el interruptor «Mostrar este premio en mi perfil» no está (perfiles son de `social_contenido`); el permiso
  de publicar fotos sí queda en el acta.
- **C13 web:** el QR de un solo uso para continuar en el celular no está.
- **Conciliación simulada:** el corte sale de los pagos de la propia base; no hay lector de un archivo real de la
  pasarela ni manejo del «Error del corte» (ERR-502). Conciliar una rifa es una sola vez: ventas posteriores no se
  vuelven a liquidar al banco.
- **Saldo del banco:** `banco_clover` puede quedar negativo si se paga un desembolso antes de conciliar (la pasarela
  aún no ha liquidado): el libro cuadra, pero no hay control de fondos disponibles.
- **Probado solo en parte:** la devolución del pago previo de una rifa no autorizada se abre por el evento de `pagos`,
  pero no tiene prueba propia (las fábricas no crean ese pago); la purga de identidad sí tiene.
- **Notificaciones:** van al buzón simulado; en producción el notificador falla y el módulo lo ignora (no rompe la
  operación, pero el aviso no sale).

## 8. Norma de Coljuegos · bloque (a) (01/12/2026)

Pedido tras la integración: A-17, A-18, A-19, la parte de A-02 y la revisión de A-13 (`docs/coljuegos/PLAN.md`;
norma: «Requerimientos técnicos… rifas», abril de 2025, §3.3.4 y §3.3.4.1, pp. 37–38). Código nuevo en `premio.py`;
cambios en `entregas.py`, `registro.py`, `rutas.py`, `desembolsos.py` y la migración `dinero_entrega_0002`.

**Qué quedó**
- **A-02 · un año para reclamar.** El plazo se cuenta desde la **fecha de realización del sorteo** (la norma lo dice
  así; antes contaba desde la confirmación). Se lee de `plazo_reclamo_premio_meses` (si la integradora lo crea; cae el
  mismo día del mes siguiente, con 29 de febrero bien resuelto) o de `plazo_reclamo_premio_dias`. No hay ningún número
  del plazo en el código. Si el parámetro cambia, las entregas aún sin reclamar toman el plazo nuevo en el siguiente
  paso del trabajo `vencer_entregas`. `plazo_entrega_dias` (30) no cambió de valor: ahora corre desde que el ganador
  reclama (verificación aprobada, manual o en persona).
- **A-17 · estados del premio.** `estado_premio` en C12, R16, A8 y el reporte: `pendiente_por_reclamar` («Por pagar»),
  `entregado` («Pagado», con la fecha de entrega del acta como fecha de pago) y `prescrito` («Prescrito»). Estado nuevo
  de la entrega `prescrita`: el trabajo lo pone cuando vence el plazo sin reclamo, publica `entrega.prescrita` y avisa
  al ganador y al rifador. Reporte «Premios por tiquete» (RQ-269): `GET /admin/entregas/reporte-premios`.
- **A-18 · código único de verificación.** Se genera al crearse la entrega (al confirmar el sorteo), se guarda solo su
  huella HMAC, vence con el plazo de reclamo y va al correo del ganador; al rifador se le avisa que hubo ganador. El
  rifador lo digita al registrar el acta (no se pide de nuevo en una corrección). Intentos fallidos limitados
  (parámetro); bloqueado o perdido, el ganador genera otro en C12 (`POST /premios/{boleto_id}/codigo`), que se muestra
  una sola vez y anula el anterior.
- **A-19 · declaración jurada en 5 días hábiles.** Al registrar la entrega empieza el plazo (parámetro «ley», con
  festivos, hasta las 23:59 del último día), con aviso al rifador. Vencido sin declaración: marca en la entrega, evento
  `entrega.declaracion_vencida`, aviso al rifador, alerta en A8 (`declaracion.vencida`, `resumen.declaraciones_vencidas`)
  y la interfaz `entregas.declaraciones_vencidas(db, rifador_id)` para que el núcleo bloquee rifas nuevas.
- **A-13 · solo PDF.** `declaracion_jurada` y `acta_entrega` (tarjeta de propiedad) aceptan solo PDF; `foto_entrega`
  solo imágenes (fotos y firmas). La declaración ya no acepta el propósito `evidencia`.

**Supuestos nuevos**
15. Reclamar = enviar la verificación de identidad. Si está **en revisión** cuando vence el plazo, no prescribe (la
    demora es de Clover); si está rechazada y el ganador no volvió a intentarlo, sí.
16. El plazo del rifador para entregar (30 días) corre desde que el ganador reclama. Con un año para reclamar, contarlo
    desde el sorteo dejaría vencidas entregas que el ganador reclamó a tiempo.
17. «Entregado» desde que el rifador registra el acta (fecha de pago = fecha de entrega del acta), aunque el panel
    todavía no la haya cerrado.
18. El código se muestra una sola vez (correo y pantalla de C12 al generarlo): no se guarda en claro.
19. Una declaración presentada tarde deja de bloquear al rifador; la marca de vencida queda en la entrega. Si el
    abogado dice que la falta bloquea igual, el método de la interfaz puede dejar de mirar si ya se presentó.
20. El plazo de la declaración corre desde la primera acta; una corrección del acta no lo mueve.

**Lo que no quedó**
- El bloqueo de rifas nuevas por declaración vencida depende de la integradora (pedido 11 de `INTEGRAR.md`).
- Qué pasa con el dinero de un premio prescrito (traslado «a la salud»): el desembolso queda retenido con causa
  `prescrito`; el flujo legal falta (D-30).
- La declaración se carga en Clover; presentarla «ante la autoridad a través del operador» es un trámite del operador
  que no existe todavía (A-23).
- `codigo_hash_venta` del reporte sale vacío mientras el boleto no tenga su huella (es de otra tarea del núcleo).

**Pruebas (Coljuegos)** — `tests/dinero_entrega/test_coljuegos.py`, 14 casos; módulo completo **48 pasan, 0 fallan**
(`python -m scripts.modulo dinero_entrega pruebas`, base `clover_test_dinero_entrega`):

| Punto | Casos |
| --- | --- |
| A-02 | plazo desde la fecha del sorteo con el parámetro en días; con `plazo_reclamo_premio_meses` = 12 (incluye 29 de febrero) y el plazo del rifador desde el reclamo; cambio del parámetro aplicado a las entregas abiertas |
| A-17 | prescribe al vencer el plazo sin reclamo (no antes; una sola vez; C12, R16, A8, filtros y avisos); en revisión no prescribe; reporte «Premios por tiquete» (Por pagar → Pagado, filtro por fecha, permisos); desembolso de un premio prescrito retenido con causa `prescrito` |
| A-18 | código en el correo, guardado como huella de 64 caracteres y nunca en la API; aviso al rifador; sirve en minúsculas y sin guion; código nuevo anula el anterior; 5 intentos y bloqueo; código vencido |
| A-19 | 5 días hábiles con festivos (5/01/2027 → 13/01/2027, el 11 es festivo); vencida: marca, aviso, alerta en A8, `declaraciones_vencidas`; presentada tarde deja de bloquear; subida antes del acta no vence |
| A-13 | `declaracion_jurada` y `acta_entrega` rechazan JPG (415); `foto_entrega` rechaza PDF; una foto como tarjeta de propiedad o como declaración → `ARCHIVO_INVALIDO`; con PDF se registra |

**Suite completa con el módulo activo** (`pruebas --todo`, con el equipo muy cargado por otras sesiones): **402
recogidas, 401 pasan, 1 falla**: `tests/test_comprador_r2.py::test_sse_latido_y_fin_para_reconectar` (núcleo,
canal en vivo), que espera un latido a los 0,1 s dentro de 0,6 s y no lo recibió con la máquina saturada. Repetida sola
con el módulo activo **pasa**, igual que en una segunda corrida junto con la matriz de permisos y todas las de archivos
(33 de 33). No toca nada de este módulo.

Ajusté 4 pruebas existentes: el acta ahora lleva el código; el acta vacía lista 6 faltantes (antes 5); la prueba de
«plazo vencido» ahora reclama primero (sin reclamo, el premio prescribe).

**Prueba en vivo (puerto 8011, base `clover_dinero_entrega`, código final):** el recorrido de la integradora se detuvo
en «Cierre de ventas» con `409 RIFA_NO_EN_VENTA`: mientras el guion volvía a ingresar al equipo, el trabajo de cierre
automático ya había cerrado la rifa (no es de este módulo; aviso en `INTEGRAR.md`). Completé el sorteo y la liquidación
de RF-00212 a mano por HTTP y corrí `tests/dinero_entrega/recorrido_vivo.py` sin errores. Lo nuevo de la salida:

```text
      · estado del premio (A-17): Pendiente por reclamar · reporte «Por pagar»
      · código (A-18): vence 2027-01-31T23:59:00-05:00 · el código en claro solo va al correo
    POST   /rifador/rifas/RF-00212/entrega/acta  →  422
      · incompleta: Te faltan 5 datos para registrar la entrega. [… 'Escribe el código de verificación que te da el ganador.']
    POST   /rifador/rifas/RF-00212/entrega/acta  →  422
      · código equivocado (A-18): CODIGO_INVALIDO: El código no coincide. Pídeselo de nuevo al ganador: lo tiene en su correo y en su app. Te quedan 4 intentos.
    POST   /premios/f459aebb-…/codigo  →  200
    POST   /rifador/rifas/RF-00212/entrega/acta  →  200
      · acta: AE-000005 · estado Pendiente de validación · código validado 2027-01-05T03:40:18-05:00
      · declaración jurada (A-19): vence 2027-01-13T23:59:00-05:00 · Recibida
      · estado del premio: Entregado
    GET    /admin/entregas/reporte-premios  →  200
      · fila: {'rifa_codigo': 'RF-00212', 'combinacion_ganadora': '0427', 'valor_premio': 32000000, 'estado_premio': 'Pagado', …}
      · cuadra: True · 4 transacciones · débitos 54047440 = créditos 54047440
      · libro completo cuadra: True · bitácora íntegra
```

El plazo que muestra (31/01/2027) es de 30 días porque el parámetro del núcleo todavía no cambió a un año.
