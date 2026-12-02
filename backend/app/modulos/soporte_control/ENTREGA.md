# `soporte_control` · entrega (01/12/2026)

Módulo de la prioridad 3: **reclamos y soporte** (C16, R18, A9), **fraude** (A9), **configuración con escritura** (A11)
y **fiscalización** (A12). Código en `backend/app/modulos/soporte_control/`, pruebas en
`backend/tests/soporte_control/`. Diseño y decisiones: `PLAN.md`. Pedidos a la integradora: `INTEGRAR.md`.
Sin commits; nada fuera de mis dos carpetas, del puerto 8012 y de mis dos bases.

## 1. Qué quedó

**Reclamos y soporte (C16, R18, A9)**
- El comprador abre un reclamo con:
  - tipo (los 6 de C16);
  - rifa relacionada;
  - qué pasó (20 a 1.000 caracteres);
  - referencia;
  - hasta 3 adjuntos `ARC-…` (propósito nuevo `adjunto_reclamo`).

  Recibe su número «REC-2026-0047» y la fecha «respuesta antes del». El rifador hace lo mismo en R18 (caso
  «SP-0003», con tipos propios: «Liquidación o desembolso» va a Finanzas).
- Hilo de mensajes. Las notas internas del equipo no las ve el usuario. El usuario agrega información o cierra su
  reclamo.
- Máquina de estados con `CHECK` en la base: abierto → en trámite → esperando al usuario o escalado → resuelto,
  cerrado sin acción o retirado.
- **Plazos en días hábiles**: lunes a viernes, sin los festivos del catálogo, con `sumar_dias_habiles`.
  - 15 días para responder al usuario.
  - 2 días de plazo interno en la cola de A9.

  Los dos son parámetros «supuesto».
- A9 completo para casos:
  - cola por pestaña ordenada por «Vence», con «Asignados a mí» y filtros;
  - detalle con «lo que encontramos» (pagos, reservas y boletos del usuario en la rifa), hilo e historial;
  - tomar o reasignar a alguien con permiso;
  - responder;
  - escalar con motivo;
  - resolver con respuesta o cerrar sin acción con motivo;
  - abrir un caso desde el panel.
- Cada paso deja historial corto y evento en la bitácora. Los avisos al usuario van por el notificador (buzón
  simulado en ensayo).

**Fraude (A9)**
- Seis reglas sencillas que **solo abren alertas**. Cada una trae nivel, confianza, explicación en español y
  evidencia sin datos completos (solo los últimos 4):
  - reservas vencidas;
  - pagos rechazados seguidos (también al momento, con el evento `pago.estado_cambiado`);
  - mismo documento en varias cuentas;
  - misma cuenta bancaria (coincidencia parcial);
  - compra masiva;
  - contacto fuera de la plataforma (evento `mensaje.contacto_bloqueado` que publicará social_mensajes).
- Las reglas corren en el trabajo `evaluar_fraude` y a pedido.
- No se repiten:
  - una sola alerta abierta por huella;
  - una descartada no vuelve con la misma evidencia en 7 días, salvo que la evidencia crezca.
- **Decide una persona**:
  - **Descartar** (con motivo).
  - **Bloquear** las cuentas de la alerta: pide `reclamos.bloquear` y motivo de `bloquear_cuenta`, y queda en la
    bitácora con quién y por qué. Puede pausar una entrega por el proveedor `entregas`.
  - **Escalar** con motivo.
  - En chats: **mantener** el bloqueo, o **levantarlo** con motivo. Además puede escribirle al usuario y proponer
    una advertencia a Sanciones.
- Bloqueo directo y su levantamiento («Deshacer») con motivo. Un bloqueo vigente por cuenta. Las cuentas del equipo
  no se bloquean desde aquí.

**Configuración con escritura (A11)**
- `POST /admin/configuracion/cambios` cubre seis tipos de cambio:
  - parámetros, con `vigente_desde`;
  - loterías: habilitar, día, hora o agregar una;
  - tamaños de rifa («por validar» ↔ «habilitado»);
  - categorías: habilitar, quitar o agregar;
  - permisos de un rol;
  - rol de una persona del equipo.
- Todo pide motivo y queda **pendiente** en el servicio de doble aprobación que ya existía. Rige **solo** cuando
  otra persona con `configuracion.aprobar` lo aprueba. Si trae fecha futura, queda «programado» y el trabajo
  `aplicar_cambios_programados` lo aplica ese día.
- Reglas del servidor:
  - quien pide no aprueba (`MISMA_PERSONA`);
  - nadie pide ni aprueba un cambio sobre su propio rol;
  - los parámetros con fuente «ley» solo cambian con el motivo «Cambio de norma o instrucción de la autoridad»;
  - al superadministrador no se le quitan los permisos de aprobar o editar configuración;
  - si el valor cambió entre el pedido y la aprobación, la aprobación falla con `CAMBIO_ENTRE_TANTO`.
- Historial: quién pidió, quién aprobó, antes, después y con qué aprobación. `GET /admin/configuracion` arma toda
  la pantalla: rifas abiertas por lotería y por tamaño, cambios pendientes y programados, categorías prohibidas,
  matriz y equipo.

**Fiscalización (A12)**
- Resumen y cuatro pestañas (rifas, ventas, resultados y derechos) con filtros y totales de la página. Solo
  aparecen las rifas ya radicadas, como pide el diseño.
- Ficha completa con comprobantes (disponible o «todavía no existe») y acta del resultado en PDF.
- Exportación de rifas, ventas, resultados, derechos, bitácora y ficha en **PDF o CSV**. Cada archivo lleva marca
  de agua (usuario, fecha y hora) y la huella SHA-256 de sus datos, con un máximo de 12 meses. Deja la fila en
  `sop_exportaciones` (huella del archivo) y el evento «fiscalizacion.exportacion».
- **La bitácora en PDF** ya existe; para que A10 la use falta conectar la ruta del núcleo (pedido 4 de INTEGRAR).
- Datos mínimos:
  - ningún dato de compradores;
  - del rifador, el nombre y el NIT solo si es persona jurídica;
  - el boleto ganador solo por su número.
- Cada consulta de la autoridad queda en la bitácora. Ella no ve A9 ni A11 (`SIN_PERMISO`).
- El PDF lo genera el propio módulo, sin dependencias nuevas.

## 2. Endpoints por pantalla

| Pantalla | Endpoints |
| --- | --- |
| C16 | `GET /cuenta/reclamos/tipos` · `POST /cuenta/reclamos` · `GET /cuenta/reclamos` · `GET /cuenta/reclamos/{numero}` · `POST …/{numero}/mensajes` · `POST …/{numero}/cierre` |
| R18 | `GET /rifador/soporte/tipos` · `POST /rifador/soporte` · `GET /rifador/soporte` · `GET /rifador/soporte/{numero}` · `POST …/{numero}/mensajes` · `POST …/{numero}/cierre` |
| A9 | `GET /admin/casos/resumen` · `GET /admin/casos` · `GET /admin/casos/{codigo}` · `POST /admin/casos` · `POST /admin/casos/{codigo}/asignacion` · `…/mensajes` · `…/escalamiento` · `…/resolucion` · `…/decision` · `POST /admin/fraude/evaluaciones` · `GET /admin/bloqueos` · `POST /admin/usuarios/{codigo}/bloqueo` · `…/bloqueo/levantamiento` |
| A11 | `GET /admin/configuracion` · `POST /admin/configuracion/cambios` · `GET /admin/configuracion/historial` · (aprobar, rechazar, retirar: `/admin/aprobaciones/{id}/…`, ya existían) |
| A12 | `GET /fiscalizacion/resumen` · `GET /fiscalizacion/rifas` · `/ventas` · `/resultados` · `/derechos` · `GET /fiscalizacion/rifas/{codigo}` · `GET …/{codigo}/acta.pdf` · `POST /fiscalizacion/exportaciones` · `GET /fiscalizacion/exportaciones` |

## 3. Permisos por rol

| | Operaciones | Finanzas | Moderación | Cumplimiento | Superadmin | Fiscalización |
| --- | --- | --- | --- | --- | --- | --- |
| Ver A9 | Sí | Sí | Sí | Sí | Sí | — |
| Resolver casos y alertas | Sí | — | — | Sí | Sí | — |
| Bloquear o levantar | Sí | — | — | Sí | Sí | — |
| Ver A11 | Sí | Sí | Sí | Sí | Sí | — |
| Pedir porcentajes, loterías, tamaños | — | Sí | — | Sí | Sí | — |
| Pedir categorías, permisos, roles | — | — | — | — | Sí | — |
| Aprobar configuración | — | — | — | — | Sí | — |
| A12 (ver) | — | — | — | Sí | Sí | Sí |
| Exportar A12 / la bitácora | — / Sí | — / Sí | — | Sí | Sí | Sí |
| Cualquier escritura | | | | | | **403 SOLO_LECTURA** |

## 4. Pruebas

- `python -m scripts.modulo soporte_control pruebas`: **38 pasan, 0 fallan**, en `clover_test_soporte_control`.
  - reclamos: 11;
  - fraude: 7;
  - configuración: 9;
  - fiscalización: 7;
  - solo lectura: 3;
  - registro: 1.
- `pruebas --todo` (núcleo, `dinero_entrega` ya integrado y este módulo): **341 pasan, 0 fallan** (30 min 15 s).
  ruff y formato al día.
- Las cuatro que pidió el encargo:
  - **Un cambio de configuración no rige sin la segunda aprobación de otra persona**
    (`test_un_cambio_no_rige_sin_la_segunda_aprobacion_de_otra_persona`, más `vigente_desde`, Finanzas, ley y
    roles). La misma persona recibe `MISMA_PERSONA` y el valor no cambia hasta que aprueba otra.
  - **El fiscalizador recibe `SOLO_LECTURA` en cada escritura**: recorre las 16 rutas de escritura sacándolas del
    router (si alguien agrega una, entra sola) y comprueba que nada cambió en las tablas. También al aprobar,
    rechazar o retirar cambios.
  - **Una alerta nunca bloquea sin decisión humana**: las seis reglas abren alertas y quedan 0 bloqueos y ninguna
    cuenta bloqueada. Bloquear exige persona, permiso, motivo y cuentas de la alerta, y queda en la bitácora con
    su actor.
  - **Los plazos saltan fines de semana y festivos**: un reclamo del viernes 04/12/2026 vence el miércoles 09/12
    (el martes 8 es festivo) y se responde antes del martes 29/12 (sin el 25/12). Uno del sábado empieza a contar
    el lunes.
- **En vivo (puerto 8012, base `clover_soporte_control`)** con `tests/soporte_control/recorrido_vivo.py` y las
  cuentas de ensayo, todo bien:
  - Laura abre REC-2026-0003 con respuesta antes del 23/12/2026 (15 días hábiles desde el 01/12, sin el 08/12);
  - Andrea lo toma y lo resuelve, y Laura lo ve «Resuelto»;
  - las reglas corren y no bloquean;
  - Camila propone pasarela 2,9 % → 3,0 %: sigue 290 hasta que Daniel aprueba (Camila recibe `MISMA_PERSONA`);
  - fiscal.01 ve 8 rifas, exporta el PDF (7.221 bytes con huella) y la bitácora en PDF (21 filas);
  - fiscal.01 recibe `SOLO_LECTURA` al escribir y `SIN_PERMISO` en A9.

## 5. Supuestos

1. **Todo cambio de A11 pasa por la doble aprobación**, también categorías, permisos y roles. El encargo lo pide
   así; el diseño de A11 §7 solo lo pedía para porcentajes, loterías y límites. Es más estricto y se ajusta en
   `configuracion.ACCIONES`.
2. **Bloquear una cuenta es decisión de una persona sin doble aprobación**: el diseño de A9 §7 pide solo motivo.
   La doble aprobación queda para expulsar (A15, social_mensajes).
3. Plazos de 15 días hábiles al usuario y 2 internos; umbrales de las reglas (5/10 reservas, 3/5 pagos,
   30 boletos en 10 min). Son parámetros «supuesto» editables desde A11.
4. «Quitar» una categoría la deja «por_validar» porque la tabla no tiene otro estado (pedido 3).
5. A12 filtra las fechas por la autorización de la rifa (o su envío). En **Ventas**:
   - «pasarela» es la suma de los pagos de boletos aprobados;
   - «diferencia» es esa suma menos lo emitido en boletos;
   - la conciliación real es de dinero_entrega.
6. «Girado al operador», «acta de entrega» y «estado de la entrega» salen vacíos o con «Sin registro» hasta que
   dinero_entrega los publique (sustituto de `entregas`).
7. Resolver un caso «con acción» **registra** la decisión (`accion`: `emitir_boleto`, `devolucion_pedida`…) y la
   respuesta al usuario. **No** emite boletos ni devuelve dinero: eso lo hacen boletos y dinero_entrega con sus
   propias reglas (la devolución, con su doble aprobación en A7).
8. En la exportación de la bitácora desde A12, la rifa se filtra con `q` («RF-…»); los demás filtros de A10 van por
   la ruta del núcleo.

## 6. Lo que no alcancé o no funciona todavía (sin adornos)

- **Un bloqueo no impide nada todavía.** Queda registrado, en la bitácora y en el proveedor `bloqueos_cuenta`, pero
  boletos, pagos y rifas no lo consultan hasta que la integradora lo conecte (pedido 1). Hoy una cuenta bloqueada
  puede seguir comprando.
- **Escribo tablas del núcleo** (parámetros, loterías, tamaños, categorías, permisos, roles) desde un adaptador
  aislado (`escritura_nucleo.py`). Solo corre al aprobarse una doble aprobación y todo queda en la bitácora, pero
  rompe la frontera «cada módulo escribe sus tablas» hasta que exista el contrato (pedido 2).
- **La regla de cuenta bancaria compartida es aproximada**: compara banco, tipo y últimos 4 dígitos, porque el
  número completo no se guarda (pedido 5). Puede dar falsos positivos; por eso es nivel medio y lo dice.
- **El filtro de mensajes no existe aún**: la regla de contacto fuera de la plataforma está probada con el evento
  simulado, pero en vivo no hay quien lo publique hasta que social_mensajes lo haga. Levantar el bloqueo de un
  mensaje solo publica `alerta.decidida`: desenmascarar el mensaje es de social_mensajes.
- **Respuestas sin esquema tipado en el OpenAPI**: devuelvo JSON documentado en cada resumen, pero `response_model`
  es `object`. Los cuerpos sí están tipados.
- **Sugerencias del asistente**: A9 muestra «Sugerencia del asistente» con confianza. No hay interfaz para pedirla
  (el asistente es otro módulo); cuando exista, entrará como alerta con `origen = asistente`, que ya está en el
  modelo.
- **El diseño menciona alertas de contracargos repetidos y de rifador con entrega vencida.** No las hice: dependen
  de contracargos y entregas, que son de dinero_entrega.
- **El PDF es sencillo**: texto, tablas y marca de agua en Helvetica, sin logotipo ni visor de páginas de
  comprobantes subidos.
- **Comprobantes en A12**: sale la lista con su disponibilidad; abrir un comprobante subido (póliza, factura) no pasa
  por aquí: hoy solo genero el acta del resultado.
- **La semilla de ensayo** crea 3 casos y un bloqueo en chat simulado. Las reglas no encontraron nada en los datos
  sembrados del núcleo: no hay alertas de fraude de ejemplo en vivo, aunque en pruebas salen las seis.

## 7. Cómo correrlo

Desde `backend\`:

```powershell
.venv\Scripts\python -m scripts.modulo soporte_control pruebas
```

```powershell
.venv\Scripts\python -m scripts.modulo soporte_control api
```

```powershell
$env:PYTHONIOENCODING="utf-8"; $env:CORREO_FISCAL="fiscal.01@autoridad.example"; .venv\Scripts\python -m tests.soporte_control.recorrido_vivo --api http://127.0.0.1:8012
```

## 8. Suite completa con el módulo activo

`python -m scripts.modulo soporte_control pruebas --todo` en `clover_test_soporte_control`: **341 pasan, 0 fallan**.

La primera corrida tuvo fallas y las arreglé:

- Yo agregaba `otro` a listas de motivos del núcleo y el marco lo prohíbe (`test_modulos_marco`). Esas filas
  también alteraban listas que usan otras pruebas. Lo quité y queda como pedido 8 de INTEGRAR. Borré esas filas de
  mis dos bases.
- Una prueba mía pedía pausar la entrega de una rifa inventada. Con `dinero_entrega` integrado, el proveedor real
  responde 404. Ahora usa una rifa real; los dos proveedores (sustituto y real) responden «no pausada».

El `downgrade` de la rama se probó en `clover_test_soporte_control`: borra las siete tablas `sop_` y al subir
vuelven.

El recorrido en vivo se repitió después con el código final y todo dio bien:

- Laura abrió REC-2026-0004.
- Camila pidió volver la pasarela a 2,9 % y el cambio no rigió hasta que Daniel lo aprobó.
- La bitácora en PDF salió con 37 filas.

## 9. A-07 de Coljuegos · aviso cuando se bloquea un ingreso (RQ-215)

Pedido de `docs/coljuegos/PLAN.md`, bloque (a). Mi mitad está hecha; la del núcleo (publicar el evento) falta.

- **Qué hace:** me suscribo a `acceso.bloqueado`; datos `usuario_id`, `canal`, `motivo` y, si viene, `hasta`. Cada
  bloqueo abre una alerta en A9, pestaña «Alertas de fraude», con:
  - regla `acceso_bloqueado` y origen «Regla automática»;
  - una explicación en español;
  - nivel medio, que sube a alto si es una cuenta del equipo del panel o si es el tercer bloqueo del día.
- **Cuántas alertas:** una por cuenta y por día; cada bloqueo nuevo del mismo día suma al conteo. Si el equipo la
  descarta y la cuenta se vuelve a bloquear, avisa de nuevo.
- **Sin datos de más:** la evidencia es solo el código de la cuenta, si es del equipo, el canal, el motivo, la hora
  hasta la que dura el bloqueo y cuántos van hoy. Nunca el correo, el celular ni el documento.
- **No bloquea nada más:** el bloqueo temporal lo pone el sistema de acceso del núcleo. La alerta solo avisa y
  queda en la bitácora como «alerta.abierta» de una regla automática.
- **Sin cuenta, sin alerta:** si el evento llega sin `usuario_id` (un registro nuevo) o con una cuenta que no
  existe, no abro nada, para no guardar el destino. Si el suscriptor fallara, el savepoint del bus de eventos
  protege al núcleo.
- **Sustituto:** mientras el núcleo no publique el evento, las pruebas lo publican ellas mismas
  (`tests/soporte_control/test_acceso_bloqueado.py`, 5 casos). Al integrarse, no hay que tocar nada aquí.
- **Pruebas del módulo:** 43 pasan, 0 fallan (las 38 anteriores y estas 5).
- **Suite completa (`--todo`) después de este cambio: 447 pasan, 0 fallan** (12 min 46 s, en
  `clover_test_soporte_control`). Incluye el núcleo, `dinero_entrega` y este módulo, con los cambios que la
  integradora ya hizo al integrarlo (`contrato.py` engancha `bloqueos_cuenta`).
- **Un tropiezo antes de esa corrida:** la primera vez las 431 pruebas dieron error al arrancar, por
  `dinero_entrega_0002`. Esa migración pedía borrar `ck_de_entregas_ck_de_entregas_estado_valido`, con el prefijo
  doble. Avisé a la sesión de dinero, la corrigió con `DROP CONSTRAINT IF EXISTS` del nombre exacto, y la corrida
  de arriba ya va con su arreglo.

## 10. Propuestas de la sección 16 de Coljuegos (generador de reportes y tablero de control) · sin construir

Revisé `docs/coljuegos/PLAN.md` (B-09, B-12), `BRECHAS.md` y `REQUISITOS.md` (RQ-023, RQ-056, RQ-061, RQ-267 a
RQ-288). Lo que es barato y cae dentro de este módulo, por A12, va primero. **Nada de esto está construido.**

| # | Propuesta | Requisitos | Costo | Depende de |
| --- | --- | --- | --- | --- |
| P1 | **Reporte «Resultados totales por sorteo», diario y mensual**: número del sorteo, boletos válidos y anulados, ganadores y premio bruto. Nueva pestaña de A12 y su exportación. Los datos ya existen (`sorteos`, `boletos`, `rifas`). | RQ-267 | Bajo (medio día) | Nada |
| P2 | **Cortes diarios y mensuales de ventas** en A12 (ventas, boletos y recaudo por día y por mes), con exportación. | RQ-056 | Bajo | Nada. El corte por municipio (RQ-061) espera A-08 |
| P3 | **Exportar a Excel (.xlsx)** además de CSV y PDF, escrito con `zipfile` de la biblioteca estándar, sin dependencias nuevas, como el PDF. | RQ-276 | Bajo | Nada |
| P4 | **Tablero de control como API** con los tres botones de §16.2.1: «Ventas netas», «Apuestas, ganadores y premios» y «DE y GA». Para cada uno, series por año, trimestre, mes o día y la tabla con el total del período y los promedios trimestral, mensual y de días con sorteo, en valores completos y en millones. Filtros: periodicidad, sorteo o lotería, rifa y año-mes. Las gráficas las dibuja el panel. | RQ-275, RQ-277 a RQ-280 | Medio-bajo (1 a 2 días la API) | GA = 1 % de los derechos (parámetro nuevo, de dinero o la integradora). Los filtros geográficos esperan A-08 y los de punto de venta no aplican (sin venta física) |
| P5 | **Usuario de solo tablero**: un permiso nuevo del módulo (`fiscalizacion.tablero`) para el rol de la autoridad que solo ve el tablero, separado del usuario de consulta de A12. | RQ-272, RQ-276 | Bajo | El procedimiento y el manual son documentos, no código |
| P6 | **Generador de reportes con selección de campos**: `POST /fiscalizacion/consultas` sobre un diccionario cerrado de datos de §15.2 (rifas, ventas, sorteos, premios, derechos), con filtros y exportación CSV, PDF o Excel, registrada en la bitácora. Sin SQL libre: solo columnas de la lista blanca, con los mismos datos mínimos de A12. | RQ-023, RQ-270, RQ-271 | Medio (2 a 3 días) | La réplica en tiempo real (RQ-270, RQ-273) es infraestructura (B-09/B-10): no la resuelve el módulo |
| P7 | **Reporte «Premios por boleto»**: sorteo, huella del boleto, fecha de venta, combinación ganadora, valor y estado del premio (Pagado, Por pagar, Prescrito) con su fecha de pago. | RQ-269 | Bajo, cuando existan sus piezas | Huella del boleto (integradora) y estados de A-17 (dinero, por el proveedor `entregas`) |

**Mesa de ayuda (sección 18, B-12):** `BRECHAS.md` marca RQ-286 como «No cumple», pero este módulo ya cubre buena
parte:

- asignación por responsable;
- escalamiento a un área con motivo;
- plazo interno en días hábiles («Vence»);
- número de caso automático.

Lo barato que falta, también como propuesta:

| # | Propuesta | Requisitos | Costo |
| --- | --- | --- | --- |
| P8 | Clasificación del caso: crítica, error funcional o consulta general. La prioridad sale de ahí y ordena la cola. | RQ-285, RQ-286 | Bajo |
| P9 | Informe de cierre obligatorio (problema, acciones y recomendaciones) y paso «validar la solución» antes de cerrar. | RQ-287 | Bajo |
| P10 | Encuesta de satisfacción de 1 a 5 al cerrar (C16, R18) y métricas en `GET /admin/casos/metricas`: tiempo medio de resolución, reabiertos, volumen por tipo y vencidos. | RQ-288 | Bajo |

Fuera de este módulo: la réplica TIER III y el acceso por VPN (B-09, B-10), el recaudo referenciado ante la
autoridad (RQ-274, dinero), los ingresos por terminal de venta (RQ-268, no aplica sin venta física) y la ubicación
por municipio (A-08, integradora).
