# Coljuegos · plan de cambios

Sale de `BRECHAS.md` y `DUDAS.md`. Tres bloques: **(a)** cambios baratos que conviene hacer ya, porque sirven en las dos vías
y salen más caros después; **(b)** lo que solo hace falta si Clover es operador propio; **(c)** lo que depende de terceros o
de un abogado. Los RQ-### son de `REQUISITOS.md`; las D-## de `DUDAS.md`. No es asesoría legal.

**Regla de reparto** (de `docs/backend-modulos.md` §9): el núcleo (`acceso`, `boletos`, `catalogo`, `operador`, `pagos`,
`rifas`, `sorteos`, `archivos`, `auditoria`, `aprobaciones`, `rifadores`), las migraciones, `docs/api/` y la API del 8000 son
de la **integradora** (sesión clover-backend). Cada módulo es de su sesión y pide al núcleo por su `INTEGRAR.md`. Las apps
son de sus sesiones. Todo cambio al contrato es aditivo y va a `docs/api/CAMBIOS.md`.

Sesiones: **integradora** = clover-backend · **dinero** = clover-dinero (`dinero_entrega`) · **soporte** = clover-soporte
(`soporte_control`) · **contenido** = clover-contenido · **mensajes** = clover-mensajes · **asistente** = clover-asistente ·
**piloto** = clover-piloto · **comp-web** = clover-comp-web · **comp-móvil** = clover-compradores · **rif-web** =
clover-rifa-web · **rif-móvil** = clover-rifadores · **panel** = clover-panel.

## Orden recomendado

1. Llevar ya las preguntas de prioridad alta de `DUDAS.md` al operador candidato y al abogado (bloque c). Varias deciden
   detalles del bloque (a).
2. Hacer el bloque (a): primero lo que no depende de ninguna respuesta (A-01 a A-14) y, en paralelo, la ampliación de la
   capa de operador (A-23) y lo demás de A-24 a A-27; luego lo que espera una respuesta corta (A-15 a A-22). A-23 es lo más
   importante para la vía de alianza.
3. No empezar el bloque (b) hasta saber la vía y tener la respuesta de Coljuegos a D-03, D-05, D-07 y D-08.

## (a) Cambios baratos, ya, en las dos vías

### Tanda 1 · no dependen de ninguna respuesta

**A-01 · Cierre de ventas un día hábil antes del sorteo** (RQ-054, RQ-120; D-09 solo afina la hora)
- **Dueño:** integradora.
- **Cambio:** reemplazar `cierre_ventas_horas_antes` (3, «supuesto») por dos parámetros con fuente «ley» que citen §2 p.20–21
  y §3.3.2.1 p.33:
  - `cierre_ventas_regla` = `dia_habil_anterior`;
  - `cierre_ventas_hora` = la hora del sorteo, mientras D-09 no diga otra.
- **Cálculo:** `rifas.cierre_ventas_en` = día hábil anterior al día del sorteo, con `catalogo.servicio.sumar_dias_habiles` y
  los festivos ya sembrados, a esa hora.
- **Validaciones:** ninguna reserva ni pago el día del sorteo; las anulaciones también quedan bloqueadas después del cierre.
  El trabajo de cierre automático (`app/trabajos.py`) no cambia; solo cambia la fecha que lee.
- **Pruebas:** sorteo un sábado, un lunes después de festivo, y un pago que llega después del cierre.
- **Apps:** no cambian código; leen `cierre_ventas_en`. Revisar textos que digan «3 horas» (rif-web, rif-móvil,
  comp-web, comp-móvil, panel).

**A-02 · Plazo para reclamar el premio: un año** (RQ-137, RQ-143; D-30 confirma)
- **Dueño:** integradora, que cambia el parámetro en `catalogo/listas_base.py:127`.
- **Cambio:** `plazo_reclamo_premio_dias` = 365 con fuente «ley» (§3.3.4 p.37). Mejor aún, un parámetro nuevo
  `plazo_reclamo_premio_meses` = 12, para que el plazo caiga en la misma fecha del año siguiente.
- **Dinero** debe aplicarlo en `dinero_entrega/entregas.py:152` y usar los estados de A-17.
- **No tocar** `plazo_entrega_dias` (30): es otra cosa, el plazo del rifador para entregar.

**A-03 · Reserva de 10 minutos, fija** (RQ-101)
- **Dueño:** integradora.
- **Cambio:** `reserva_minutos` pasa a fuente «ley» con referencia a §3.3.2 p.30 y §6.1 p.44.
- **Validaciones:**
  - `core/config.py` rechaza arrancar en producción si vale otra cosa que 10;
  - `configuracion.cambiar_parametro` rechaza otro valor en producción.

**A-04 · Edad mínima con fuente legal y fecha de nacimiento** (RQ-121)
- **Dueño:** integradora.
- **Parámetro:** `edad_minima` pasa a fuente «ley» con referencia a §3.3.2.1 p.33. Hoy dice «el decreto no regula edad
  mínima».
- **Validación:** se calcula la edad con la fecha de nacimiento de A-05 y se rechaza a quien tenga menos de 18 años, aunque
  marque la casilla. La casilla sigue como declaración.
- **Prueba:** una persona que cumple 18 años mañana es rechazada hoy.

**A-05 · Registro del comprador con los campos de la norma** (RQ-105, RQ-207, RQ-254)
- **Dueño:** integradora. Es una migración aditiva en `usuarios` y en `DatosComprador` (`acceso/esquemas.py:80–90`).
- **Columnas nuevas en `usuarios`:**
  - nombres: `primer_nombre`, `segundo_nombre` (opcional), `primer_apellido`, `segundo_apellido` (opcional). `nombres` y
    `apellidos` quedan como derivados para no romper las apps;
  - `genero` («el registrado en el documento»; lista cerrada);
  - `fecha_nacimiento`;
  - `lugar_nacimiento`: código DIVIPOLA o «exterior» con país, mientras D-12 no diga otra cosa;
  - `fecha_expedicion_documento`, validada como anterior a la fecha de creación de la cuenta;
  - `lugar_expedicion_documento` (DIVIPOLA);
  - `fecha_vencimiento_documento`, para CE, PPT y PEP;
  - `cod_departamento` y `cod_municipio` de residencia (DIVIPOLA);
  - `direccion_residencia`, marcada sensible;
  - `datos_actualizados_en`.
- **Catálogo:** tabla `municipios_divipola` (código, nombre, departamento), sembrada como catálogo. El archivo oficial lo
  publica el DANE: la sesión lo pide al usuario o a la directora; no se inventa.
- **Tipos de documento:** agregar PEP a cc, ce, ppt y pasaporte. NIT queda fuera hasta que se resuelva D-12.
- **Contactos:** correo y celular obligatorios los dos. Uno se verifica con el código de ingreso y el otro se pide.
- **Apps:** C5 y C16 (comp-web, comp-móvil), con selectores de departamento y municipio.
- **Panel:** ver los campos con la regla de 4 dígitos para el documento.

**A-06 · Una sola sesión por usuario** (RQ-107)
- **Dueño:** integradora, en `acceso/servicio.py:203–220`.
- **Cambio:** al abrir una sesión de tipo `app`, revocar las demás sesiones activas de ese usuario (`revocada_en`). La
  sesión cerrada responde 401 con el código nuevo `SESION_REEMPLAZADA` y el mensaje «Abriste Clover en otro dispositivo».
  Se registra en la bitácora.
- **Panel:** mismo cambio para las sesiones del panel.
- **Prueba:** dos ingresos seguidos; el primer token deja de servir.
- **Apps:** las cuatro apps muestran el aviso y llevan a ingresar.
- **Si D-11 dice que solo cuenta la «sesión transaccional»:** se afloja después. Es más fácil que endurecerlo con usuarios
  acostumbrados.

**A-07 · Aviso al administrador cuando se bloquea un ingreso** (RQ-215)
- **Dueño:** integradora.
- **Cambio:** al bloquear por códigos fallidos (`otp_max_intentos`) o por contraseñas del panel, publicar el evento nuevo
  `acceso.bloqueado` con `usuario_id`, `canal` y `motivo`, y dejarlo en la bitácora.
- **Soporte:** se suscribe y crea una alerta en `sop_alertas`.

**A-08 · Ubicación, IP y dispositivo en cada compra** (RQ-109, RQ-115, RQ-162, RQ-163, RQ-119e, RQ-263)
- **Dueño:** integradora. Solo se captura y se guarda; bloquear vendrá después de D-13.
- **Columnas nuevas** (en `reservas` y en `pagos`, o en una tabla `contexto_compra` ligada a los dos):
  - `ip`, tomada con `CLOVER_PROXIES_CONFIABLES`;
  - `latitud` y `longitud` (pueden quedar vacías), con su `precision_m`;
  - `cod_municipio` (DIVIPOLA) y `pais`;
  - `fuente_ubicacion` (`gps` o `ip`);
  - `user_agent`, `sistema_operativo`, `version_app` y `tipo_dispositivo`.
- **Rutas:** `POST /rifas/{codigo}/reservas` y `POST /reservas/{id}/pagos` aceptan un objeto `ubicacion` opcional.
- **Pendiente:** resolver la IP a municipio necesita una base de geolocalización. Es un proveedor externo y lo decide el
  usuario (c). Mientras tanto queda vacío.
- **Apps:**
  - comp-móvil pide el permiso de ubicación al comprar, con `expo-location`;
  - comp-web usa `navigator.geolocation`;
  - ninguna bloquea si se niega, hasta D-13.
- **Asistente:** la compra guiada (C31) manda el mismo objeto.

**A-09 · Hash SHA-256 de cada boleto** (RQ-008, RQ-174, RQ-166, RQ-259)
- **Dueño:** integradora, en `boletos/servicio.py`, donde hoy se arma `codigo_verificacion`.
- **Al emitir:** calcular `hash_boleto` = SHA-256 de un JSON canónico (claves ordenadas, UTF-8) con:
  - rifa;
  - número;
  - titular (id interno y documento en huella, no en claro);
  - fecha y hora de venta;
  - valor;
  - lotería, tipo, fecha, hora y lugar del sorteo;
  - número del acto;
  - referencia del pago;
  - municipio de la compra.
- **Columnas:**
  - `hash_boleto`, único;
  - `version_hash` y `contenido_hash`, que guardan el JSON exacto para poder recalcular el hash;
  - columnas vacías para el sello: `sello_tipo`, `sello_ref`, `sello_bloque`, `sello_url`, `sellado_en`. Las llenará el
    SGR del operador (alianza) o el sellado propio (B-05).
- **Verificador** (`GET /verificador/{codigo}`): muestra el hash y si coincide al recalcularlo.
- **Lo que no cambia:** `codigo_verificacion` sigue como código corto para escribir a mano.
- **Apps:** C7, C10 y C15 muestran el hash (comp-web, comp-móvil).

**A-10 · Estados de la boleta con el vocabulario de la norma** (RQ-100)
- **Dueño:** integradora, en `boletos`, `rifas` y `sorteos`.
- **Estados de `numeros_rifa`:**
  - `autorizado`: los números se crean al autorizar la rifa, no al publicar, y pasan a `disponible` al empezar la venta;
  - `no_vendido`: al cerrar las ventas, los números disponibles y los reservados pasan a este estado en bloque, en la misma
    transacción del cierre;
  - `ganador`.
- **API:** exponer `estado_coljuegos` con los códigos A, D, R, V, N y G en las vistas de números, boleto y verificador.
- **Lo que no cambia:** los estados de `boletos` (`vigente`, `ganador`, `no_ganador`, `anulado`); A-10 los traduce.
- **Pruebas:**
  - una rifa recién autorizada tiene todo en A;
  - en venta, D;
  - una reserva, R;
  - un pago, V;
  - al cierre, N;
  - el ganador, G.
- **Apps:** las palabras de las pantallas no cambian («disponible», «vendido»). Si cambian, depende de D-01.

**A-11 · Datos de la rifa que pide el modelo** (RQ-083, RQ-097, RQ-003, RQ-258)
- **Dueño:** integradora, con una migración aditiva en `rifas`.
- **Columnas nuevas:**
  - `tipo_sorteo` (`loteria` o `gna`; hoy siempre `loteria`);
  - `lugar_sorteo`;
  - `fecha_inicio_venta` y `fecha_fin_venta`, registradas por el gestor; `fecha_fin_venta` ≤ cierre de A-01;
  - acto administrativo: `acto_numero`, `acto_fecha`, `acto_hora`, `acto_archivo_ref` (PDF) y `acto_ejecutoria_ref`.
    `numero_autorizacion` queda como texto para mostrar;
  - alcance territorial: `alcance` (`municipal`, `distrital`, `departamental` o `nacional`) y `territorio` (lista de códigos
    DIVIPOLA);
  - `autoridad_competente`, calculada con la tabla de la p.12.
- **Apps:**
  - R8 y R9 piden las fechas de venta y el lugar (rif-web, rif-móvil);
  - el resumen R12 los muestra;
  - el panel A4 y A5 los ve.

**A-12 · Medios de pago con los códigos de la norma** (RQ-166, RQ-257)
- **Dueño:** integradora.
- **Cambio:** convertir `medios_pago` en un catálogo con `codigo`, `nombre`, `codigo_coljuegos` y `estado`.
- **Equivalencias propuestas** (las confirma el operador):
  - PSE → BC;
  - tarjeta de crédito → CR;
  - tarjeta débito, Nequi y Daviplata → IN.
- **Pagos:** se guarda el código en cada pago.

**A-13 · Documentos solo en PDF** (RQ-146)
- **Dueño:** integradora, en `archivos/tipos.py:41`.
- **Propósitos que pasan a solo PDF:** evidencia, póliza, certificado de cámara, certificación bancaria y evidencia del
  resultado.
- **Lo que no cambia:** fotos e identidad siguen como imagen.
- **Dinero:** su propósito `declaracion_jurada` también pasa a solo PDF.
- **Apps:** los selectores de archivo de R10, R11, R16 y C14 aceptan PDF.

**A-14 · Interruptor general de ventas** (RQ-125, RQ-064)
- **Dueño:** integradora.
- **Parámetros:** `ventas_suspendidas` (global) y `rifas.ventas_suspendidas_en` (por rifa), con motivo.
- **Validación:** reservar y pagar los revisan y responden `423 VENTAS_SUSPENDIDAS`.
- **Doble aprobación:** suspender es inmediato; reanudar pasa por la doble aprobación (`registrar_accion`).
- **Panel:** el botón va en A2 o A11.

### Tanda 2 · esperan una respuesta corta

**A-15 · La venta empieza sola en la fecha** (RQ-097; espera saber si el operador carga el acto o lo hace el panel)
- **Dueño:** integradora, en `rifas` y en `app/trabajos.py`.
- **Cambio:** una rifa `autorizada`, con el acto cargado (A-11), pasa sola a `en_venta` en la última de dos fechas:
  `fecha_inicio_venta` o la fecha de cargue del acto.
- **Lo que no cambia:** «Publicar» de R13 queda como «Ver mi rifa en venta». Así se retira el supuesto 2 de la entrega.
- **Apps:** cambian textos en rif-web y rif-móvil (R13).

**A-16 · Los 30 días se cuentan desde la solicitud** (RQ-006, RQ-087, RQ-091)
- **Dueño:** integradora.
- **Cambio:** volver a validar la fecha del sorteo al enviar a revisión y al radicar. La regla: «sorteo ≥ fecha de la
  radicación + 30 días». Hoy solo se valida en borrador (`rifas/servicio.py:784`).
- **Si no cumple:** la radicación se bloquea con un error claro y el rifador debe elegir otra fecha.
- **Calendario de R9:** ofrece desde «hoy + 30 + el tiempo de revisión esperado», como parámetro.

**A-17 · Estados del premio: pendiente por reclamar, prescrito y entregado** (RQ-137, RQ-140, RQ-269)
- **Dueño:** dinero.
- **Estados:** mapear las entregas a `pendiente_por_reclamar`, `prescrito` y `entregado`, para el reporte «Pagado / Por
  pagar / Prescrito».
- **Prescripción:** al vencer el año de A-02, la entrega pasa a `prescrito` y publica el evento `entrega.prescrita`.

**A-18 · Código de verificación del ganador** (RQ-138, RQ-143)
- **Dueño:** dinero.
- **Al confirmar el sorteo:** generar un código único para reclamar, guardado como huella y vigente un año. Se le envía al
  ganador por correo y se avisa al rifador.
- **En la entrega:** el rifador debe digitar el código.
- **Apps:**
  - comp-web y comp-móvil lo muestran en C12;
  - rif-web y rif-móvil lo piden en R16.

**A-19 · Plazo de 5 días hábiles para la declaración jurada** (RQ-144, RQ-145)
- **Dueño:** dinero.
- **Cambio:** al cerrar el acta de entrega, contar 5 días hábiles con festivos para subir la declaración en PDF, con aviso
  al rifador y alerta en el panel al vencer.
- **Si se vence:** la rifa queda marcada. La norma impide al gestor tramitar rifas futuras, así que el núcleo debe leer esa
  marca al crear una rifa: pedirlo a la integradora.

**A-20 · Ganador no vendido: «próximo a reprogramar»** (RQ-134, RQ-141; D-22)
- **Dueño:** integradora, en `sorteos` y `operador`.
- **Cambio:**
  - el resultado `ganador_no_vendido` se muestra como «Próximo a reprogramar»;
  - el nuevo intento ya no sale solo: requiere el trámite nuevo `solicitar_reprogramacion` ante el operador, con la nueva
    fecha y su respuesta.
- **Mientras D-22 no responda:** la regla actual queda como opción del parámetro.
- **Panel:** cambia A6.

**A-21 · Liquidación con gastos de administración e impuesto de timbre** (RQ-094, RQ-127; D-20)
- **Dueño:** integradora, en `catalogo`, `rifas/reglas`, el simulador y `sorteos` (liquidación).
- **Parámetros nuevos:**
  - `gastos_administracion_pb` = 100, sobre los derechos;
  - `timbre_pb` = 100, sobre los derechos si superan `timbre_umbral_uvt` = 6000;
  - `uvt_valor` por año, que lo da el contador: no se inventa.
- **Dónde se ve:** el simulador (R8), el resumen (R12) y la reliquidación al cierre.
- **Apps:**
  - el simulador de R8 suma las líneas (rif-web, rif-móvil);
  - el panel las ve en A7.

**A-22 · Reporte de boletería al cierre, descargable** (RQ-120, RQ-054)
- **Dueño:** integradora, en `sorteos`.
- **Al cierre (A-01):** generar el reporte de vendidas, no vendidas y anuladas, con la lista de números de cada grupo. Ya
  existe `reportes_ventas`; se agregan las listas y el PDF.
- **A quién llega:**
  - se envía al operador por el trámite `reportar_boleteria`;
  - queda descargable para el rifador, que según §3.3.2.1 p.33 lo debe enviar por correo al CNJSA;
  - el destino final lo confirma D-09.
- **Apps:** rif-web y rif-móvil, en R15.

### Lo más importante para la alianza (barato ahora, carísimo después)

**A-23 · Ampliar la capa de operador para venta en línea** (RQ-007, RQ-046, RQ-064, RQ-099, RQ-119, RQ-192)
- **Dueño:** integradora, en `operador/adaptadores.py`. No es integrar a ningún operador real: es dejar la interfaz y el
  simulado listos.
- **Trámites nuevos en la interfaz `Operador`, junto a los seis actuales:**
  - `registrar_jugador(datos)` → id en el SGR;
  - `reservar(rifa, numeros, jugador)`;
  - `registrar_venta(reserva, pago, ubicacion)` → `{boleto_sgr_id, hash, sello, qr}`;
  - `anular_venta(boleto, motivo)`;
  - `estado_boleteria(rifa)`;
  - `solicitar_reprogramacion(...)`;
  - `cargar_documento(...)`.
- **Simulado:** responde al instante y devuelve un hash.
- **Aliado:** sigue en 503.
- **Venta:** pasa por la capa de operador antes de emitir el boleto. Si el operador no responde, el pago queda «por
  devolver» y no se emite nada, igual que con el pago tardío. Así se cumple «sin conexión no hay venta».
- **Lo que no cambia:** el boleto de Clover guarda lo que devuelve el SGR (A-09: hash y sello) y el verificador lo muestra.
- **Por qué ya:** hoy todo el flujo de compra supone que Clover emite el boleto. Cambiarlo con rifas reales y apps publicadas
  es mucho más caro.

**A-24 · Consentimiento versionado en el núcleo** (RQ-194, RQ-195)
- **Dueño:** integradora, tomando el modelo de `pil_consentimientos` del módulo piloto.
- **Cambio:** tabla de consentimientos con versión, canal, aceptado y retirado. Si cambia la versión de la política, la app
  pide aceptarla de nuevo antes de comprar (`409 POLITICA_NO_ACEPTADA`).
- **Piloto:** pasa a usar la del núcleo.
- **Apps:** comp-web, comp-móvil, rif-web y rif-móvil muestran la pantalla de reaceptación.
- **El texto:** sigue en manos del abogado.

**A-25 · Eventos por usuario con código** (RQ-208, RQ-255)
- **Dueño:** integradora, en `auditoria`.
- **Cambio:** vista o tabla `eventos_usuario` (`id`, `usuario_id`, `cod_evento`, `descripcion`, `creado_en`), alimentada por
  la bitácora con un catálogo de códigos estables: ingreso, cierre, bloqueo, cambio de datos, reserva, compra, anulación y
  premio.

**A-26 · Plan de premios** (RQ-083, RQ-084, RQ-266)
- **Dueño:** integradora.
- **Cambio:** tabla `premios_rifa` (`rifa_id`, `orden`, `nombre`, `descripcion`, `marca`, `modelo`, `valor_con_iva`,
  `valor_sin_iva`, `adjuntos`, `fecha_caducidad`).
- **Migración:** cada rifa actual pasa a tener un premio, el de orden 1. La regla del 40 % se calcula sobre la suma de los
  premios.
- **Apps:** pueden seguir con un solo premio en R7 por ahora.
- **IVA:** las columnas quedan en 0 hasta que se resuelva D-19.

**A-27 · Fuentes legales al día**
- **Dueño:** integradora, en `catalogo/parametros_base.py`.
- **Parámetros:** donde este documento respalda un valor, la `referencia` lo cita con sección y página:
  - 14 %;
  - 40 % antes de IVA;
  - 30 días desde la solicitud;
  - póliza de 4 meses;
  - 18 años;
  - 10 minutos;
  - un año para reclamar;
  - cierre el día hábil anterior.
- **`max_rifas_mes`:** no está en este documento; sigue con su referencia actual.

## (b) Solo si Clover es operador propio: cuesta de verdad

Tamaños aproximados, para un equipo pequeño. Son órdenes de magnitud para decidir, no cotizaciones. Casi todo depende de
Coljuegos (D-03, D-04, D-05, D-07, D-08) y de proveedores.

| # | Qué | Requisitos | Tamaño | Decisiones que implica |
| --- | --- | --- | --- | --- |
| B-01 | **Certificación del SCJ con laboratorio avalado**, renovada cada 12 meses; cada cambio del sistema certificado se valida antes de producción | RQ-001, RQ-010, RQ-281–284 | Meses de preparación y ensayos, con costo de laboratorio cada año | Qué laboratorio; congelar versiones (el ritmo actual de cambios no cabe en un sistema certificado); presupuesto anual |
| B-02 | **Réplica TIER III en Colombia** con toda la base en línea y tiempo real; **VPN** para autoridades y CNJSA; IPv6; firewall de aplicación con registros; acceso de inspección en sitio | RQ-013–017, RQ-030–035, RQ-043, RQ-233–236, RQ-239 | Grande: infraestructura y operación permanentes | Proveedor colombiano (colocation o servicio); tecnología de replicación; quién opera la VPN; costo mensual fijo |
| B-03 | **Motor SQL Server** (o una excepción aprobada) | RQ-025 | Grande si hay que migrar: Clover usa JSONB, índices parciales, disparadores, candados de migración y conexión con zona horaria de PostgreSQL | Pedir antes la excepción por §19 (D-03); alternativa intermedia: producción en PostgreSQL y réplica en SQL Server, si Coljuegos la acepta |
| B-04 | **Integridad y auditoría en el motor**: herramienta de monitoreo de actividad de base (como pgAudit o un DAM comercial), registro del antes y el después de cada dato, acceso de la autoridad a la herramienta, y que nadie del operador pueda alterar resultados | RQ-028, RQ-202, RQ-210, RQ-214, RQ-224, RQ-237 | Mediano a grande | Herramienta; separación de funciones del equipo técnico (nadie con acceso total sin registro) |
| B-05 | **Sellado de boletos en blockchain** con servicio web en la nube, QR con el sello, verificación por código, QR o PDF, módulo de gestión y tabla §15.2.11 | RQ-167–173, RQ-261 | Mediano (OpenTimestamps es gratis y abierto; lo caro es operarlo y mostrar el sello tarde, D-08) | Red y servicio; cómo mostrar el sello pendiente |
| B-06 | **GNA con contrato inteligente y Chainlink VRF**, auditoría del contrato por una firma especializada, oráculos, interfaz pública de verificación; página pública del sorteo | RQ-004, RQ-055, RQ-129–131, RQ-175–184 | Grande: desarrollo en blockchain, auditoría externa y costo por cada número pedido | Si de verdad es obligatorio con lotería (D-05); qué red (D-07); permite rifas de cualquier tamaño (D-06) |
| B-07 | **Streaming de sorteos con GNA**: proveedor escalable, dos redes simultáneas, estadísticas, canal alterno, enlace dedicado | RQ-067–075 | Mediano y recurrente | Solo si hay sorteos con GNA (D-23) |
| B-08 | **Flujo de autorización de la norma**: usuarios de la autoridad que aprueban documentos uno a uno, liquidación con GA y timbre, pago a la autoridad sin integraciones, cargue del acto ejecutoriado, solicitudes de reprogramación y devolución, roles de autoridad y CNJSA, mensajes | RQ-081–098, RQ-128 | Grande en producto, pero sobre lo que ya existe | Clover deja de ser quien revisa y pasa a ser la plataforma donde revisa la autoridad; qué pasa con el panel A4 y A5 |
| B-09 | **Generador de reportes y tableros de control** sobre la réplica, con los filtros y los tres botones de §16.2.1, exportación a CSV, PDF y Excel, reportes diarios y mensuales de §15.2.17–19, manuales y procedimiento de usuarios | RQ-023, RQ-056, RQ-061, RQ-267–280 | Mediano a grande | Herramienta propia o de inteligencia de negocios; parte puede salir de A12 (soporte) |
| B-10 | **Alta disponibilidad y continuidad**: 99,982 %, dos zonas, DRP de 12 horas aprobado y ensayado cada año, copias diarias con restauración de 5 años, RAID, monitoreo, aviso de fallas a la autoridad por correo, control de picos (cola o sala de espera, varias instancias) | RQ-039–042, RQ-065, RQ-066, RQ-218–221, RQ-240–247 | Grande y recurrente | Proveedor de nube con zona en Colombia o cerca; RPO y RTO; costo |
| B-11 | **Programa de seguridad guiado por ISO 27001**: pruebas de vulnerabilidad anuales, protocolo de acceso, grabación de sesiones remotas, antivirus licenciado, protección contra copias, conservación de registros por el contrato y dos años | RQ-059, RQ-212–236 | Mediano y recurrente | Responsable de seguridad; auditor externo |
| B-12 | **Gestión y documentación**: procesos de servicio, mesa de ayuda con SLA y encuestas, capacitación de autoridades, ingeniería de detalle, manuales, diccionario de datos y E-R, diagrama de red aprobado, licencias | RQ-024, RQ-027, RQ-029, RQ-147–153, RQ-187, RQ-248, RQ-285–288 | Mediano y recurrente | Equipo de operación; parte la cubre `soporte_control` |
| B-13 | **Modelo de datos de la sección 15** completo (vistas o tablas `scj_*` alimentadas desde las de Clover): operador, entidades territoriales, derechos por entidad, transacciones con IVA y municipio, blockchain | RQ-250–269 | Mediano (si el bloque a ya llenó los datos, son vistas) | Esperar el modelo de referencia que falta (D-29) |
| B-14 | **Venta física con terminales** | RQ-154–160, RQ-205–206, RQ-252–253, RQ-268 | — | Recomendación: no hacerlo. Clover vende solo por internet |

**Lectura de conjunto:** la vía propia no es un proyecto de software sino montar un operador tecnológico: infraestructura en
Colombia, certificación anual, blockchain, auditorías y un equipo de operación y seguridad permanente. El código de Clover
sirve de base para el SGR (B-08 y B-13 reutilizan casi todo), pero B-01, B-02, B-06 y B-10 son contratos, proveedores y
costos fijos que no dependen de escribir más código.

## (c) Depende de terceros o de un abogado

| # | Con quién | Qué | Bloquea |
| --- | --- | --- | --- |
| C-01 | **Abogado** ⚖ | Vigencia del documento (D-02); boleta y su IVA (D-19, D-01); quién recauda los derechos (D-16); videos como publicidad (D-17); asistente y transferencia de datos (D-18); jurisdicción de la venta por internet (D-24); retención frente a supresión (D-26); si la plataforma del gestor puede vender (D-28); caducidad del premio (D-30); textos de autorización y política de datos (hoy «PENDIENTE DE ABOGADO»); Ley 527 (RQ-111); roles de responsable y encargado en alianza (RQ-193) | A-04, A-15, A-21, A-24, A-26; la vía de alianza entera depende de D-28 |
| C-02 | **Operador candidato** | Su interfaz de integración (qué expone su SGR para registrar jugadores, reservar, vender, anular y consultar); quién genera el boleto y el sello (D-08); si debe certificar a Clover (D-15); hora de cierre y reportes (D-09); sesión única e ingreso sin contraseña (D-11); campos del registro (D-12); ubicación (D-13); verificación de identidad (D-14); medios de pago y efectivo (D-25); estados (D-21); reprogramación (D-22); reservar sin cuenta (D-27); reserva y pagos lentos (D-10) | A-23 en real; A-08 (bloqueo); A-20; el contrato de alianza |
| C-03 | **Coljuegos** | SQL Server (D-03); nube (D-04); GNA con lotería (D-05); más de 10.000 boletas (D-06); redes de Chainlink (D-07); sellado (D-08); streaming (D-23); versión corregida y modelo de datos de referencia (D-29) | Todo el bloque (b) |
| C-04 | **Contador** | IVA de la boleta (D-19); UVT del año y timbre (D-20) | A-21, A-26 |
| C-05 | **Proveedores** (decide el usuario; nada externo sin su autorización) | Pasarela real con PCI DSS (RQ-118); verificación de identidad del comprador (RQ-110); base de geolocalización por IP (A-08); archivo DIVIPOLA del DANE (A-05); correo y SMS reales; para la vía propia, además: centro de datos TIER III en Colombia, laboratorio, firma auditora de contratos inteligentes, servicio de streaming | A-05 y A-08 completos; la operación real |

## Qué no tocar todavía

- **No renombrar «boleto» a «boleta»** en las apps hasta D-01.
- **No migrar a SQL Server** hasta D-03.
- **No construir GNA, blockchain ni streaming** hasta saber la vía y D-05, D-07 y D-08.
- **No bloquear compras por ubicación** hasta D-13: solo capturar (A-08).
- **No exigir verificación de identidad de cada comprador** hasta D-14: es caro por persona.
