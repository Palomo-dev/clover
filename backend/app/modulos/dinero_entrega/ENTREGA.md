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

_(se completa con la corrida final)_

## 5. Prueba en vivo (puerto 8011, base `clover_dinero_entrega`)

_(se completa con la salida real)_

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
