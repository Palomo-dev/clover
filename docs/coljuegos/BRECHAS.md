# Coljuegos · brechas de Clover frente a los requerimientos técnicos de rifas

Fecha: 01/12/2026. Compara cada requisito de `REQUISITOS.md` (mismos números) con lo que hay hoy en el código.
Fuentes del lado de Clover: `backend/app/` (núcleo y módulos), `docs/arquitectura.md`, `docs/ENTREGA-backend.md`,
`docs/backend-modulos.md`, `docs/PILOTO.md`, `docs/api/`, `diseno/encargo/LEEME.md` y `pantallas.md`. No es asesoría
legal. No se cambió código ni se corrieron pruebas: la evidencia sale de leer el código y los nombres de las pruebas que
ya existen (la última corrida documentada es de `docs/ENTREGA-backend.md` §12.2).

## Cómo leerlo

Dos veredictos por requisito, uno por vía:

- **Alianza**: Clover es la plataforma del gestor y un canal de venta por internet conectado al SGR de un operador ya
  autorizado. Lo que la norma le pide solo a la infraestructura del operador (réplica, certificación, VPN, tableros de la
  autoridad, GNA, blockchain…) queda en **No aplica**: lo cumple el operador. Lo del canal de internet (CI) y lo del gestor
  (G) sí aplica a Clover.
- **Propio**: Clover es el operador tecnológico. Aplica todo, salvo la venta física con terminales (TDV), que Clover no hace.

Veredictos: **Cumple** (comprobado en el código o en una prueba), **Parcial** (existe una parte; se dice qué falta),
**No cumple** (no existe, o existe y contradice la norma) y **No aplica**. Cuando algo no se pudo comprobar, se dice.

## Conteo

**289 requisitos.**

| Veredicto | Alianza | Propio |
| --- | ---: | ---: |
| Cumple | 4 | 10 |
| Parcial | 80 | 139 |
| No cumple | 30 | 122 |
| No aplica | 175 | 18 |
| **Total** | **289** | **289** |

En la vía de alianza, de los **114 requisitos que sí le tocan a Clover**, cumple 4, cumple en parte 80 y no cumple 30. En la
vía propia, de **271 que le tocan**, cumple 10, en parte 139 y no cumple 122. (Contado con un script sobre la matriz.)

## Lo que más pesa, en corto

1. **En alianza la brecha grande no es de infraestructura sino de integración.** La norma quiere que cada apuesta llegue al
   SGR del operador en línea y tiempo real, que el SGR genere el boleto (con su hash y su sello), que el estado de cada boleta
   sea consultable por la autoridad desde el primer día y que la venta se suspenda si el SGR no responde (RQ-007, 046, 064,
   099, 119, 192). La capa de operador de Clover solo tiene seis trámites puntuales (`operador/adaptadores.py:30–38`) y
   reporta la boletería al cierre, sin compradores (`sorteos/servicio.py:276–300`). Los modos aliado y propio responden 503.
2. **Hay reglas del proyecto que contradicen la norma y son baratas de cambiar:** cierre de ventas 3 horas antes del sorteo
   (la norma: un día hábil antes, nada el día del sorteo); plazo para reclamar el premio de 30 días (la norma: un año);
   reserva configurable (la norma: 10 minutos fijos); documentos en PDF, JPG o PNG (la norma: solo PDF); boleto con código
   aleatorio (la norma: hash SHA-256); publicación manual por el rifador (la norma: la venta se habilita sola en la fecha).
3. **El registro del comprador se queda corto:** faltan género, fecha y lugar de nacimiento, fecha y lugar de expedición del
   documento, vencimiento de la cédula de extranjería, municipio DANE, nombres separados y celular y correo juntos; no hay
   verificación de identidad ni de edad (solo una casilla), ni una sola sesión por usuario, ni ubicación de la compra.
4. **En la vía propia Clover está lejos:** no hay réplica TIER III en Colombia, ni SQL Server, ni VPN para la autoridad, ni
   generador de números aleatorios con Chainlink VRF, ni sellado en blockchain, ni streaming, ni generador de reportes ni
   tableros para la autoridad, ni copias diarias, ni DRP, ni certificación.

## Decisiones del proyecto que el documento toca

| Decisión | Qué dice la norma | Veredicto |
| --- | --- | --- |
| **Catálogo de tamaños hasta 100.000 boletos usando la serie de la lotería** (`catalogo/parametros_base.py:231–271`; el de 100.000 está «por validar» y solo corre fuera de producción) | No pone tope de tamaño. Con lotería, el gestor registra «Número ganador» y el enlace al resultado (§3.3.3.1 p.35); no habla de la serie. La rifa es de boletas «con numeración en serie continua» (glosario 7 p.5). Con GNA, el SGR genera el número ganador y no hay tope práctico (§3.3.3.1, §8). | **No lo prohíbe ni lo respalda.** Con lotería, 10.000 es el máximo que da el número de 4 cifras del premio mayor; pasar de ahí con la serie es una interpretación que el documento no contempla. Seguir «por validar» y preguntarlo (DUDAS D-06). |
| **Reserva con tiempo configurable** (`reserva_minutos` = 10, fuente «supuesto», `parametros_base.py:139`) | «bloquear temporalmente (10 minutos)» (§3.3.2 p.30) y «R: Reservada (10 min)» (§6.1 p.44). | **El valor cumple; que sea configurable no.** Fijarlo en 10 con fuente «ley» y que producción no acepte otro valor (PLAN A-03). |
| **Ingreso con código por correo o celular, sin contraseña** (`acceso/servicio.py:58–225`) | No lo prohíbe, pero la tabla del jugador trae `password` «Contraseña encriptada del usuario» (§15.2.4 p.76) y §12.2 (p.66) describe acceso por «nombre del usuario y la contraseña». Exige una sola sesión (RQ-107) y bloqueo tras intentos fallidos con aviso al administrador (RQ-215). | **Riesgo de contradicción.** El código sirve como factor, pero el modelo de la norma espera contraseña. Preguntar (DUDAS D-11) y preparar la contraseña como opción. |
| **Capa social con videos y chat** (módulos `social_contenido`, `social_mensajes`, en construcción) | No los menciona. Sí exige que la autoridad apruebe el «texto del proyecto de publicidad» de cada rifa, conforme a su manual de imagen (§3.3.1.2 doc. 5 p.27), y menciona redes sociales solo para el streaming de sorteos con GNA (§2.2(e)). | **No contradice, pero los videos son publicidad de la rifa:** deben caber en el proyecto de publicidad aprobado. Preguntar al abogado y al operador (DUDAS D-17). |
| **Asistente de inteligencia artificial** (módulo `asistente`, en construcción; proveedor externo apagado por configuración) | No lo menciona. La compra guiada debe cumplir lo mismo que cualquier compra: confirmación antes del pago (RQ-116), sesión única, ubicación, registro completo. Datos personales: consentimiento previo y transferencia (RQ-194). | **No contradice** si la compra en el chat pasa por el mismo camino y los mismos controles; enviar datos a un modelo externo es tratamiento de datos que debe autorizarse (DUDAS D-18). |
| **PostgreSQL** (`docs/arquitectura.md:3`; `docker-compose.yml`) | «Base de datos en motor SQL Server última versión estable y actualizable» (§1(b) p.15), sin alternativa escrita. | **Alianza: no aplica** (la base del SGR es la del operador). **Propio: no cumple.** Preguntar a Coljuegos si acepta otro motor (§19 permite proponer mejoras) antes de migrar (DUDAS D-03). |

Otras reglas del proyecto que el documento contradice: **cierre de ventas 3 horas antes** (`cierre_ventas_horas_antes`,
`parametros_base.py:155`) frente a «hasta 1 día hábil anterior» (RQ-054, RQ-120); **plazo de reclamo de 30 días**
(`plazo_reclamo_premio_dias`, `catalogo/listas_base.py:127`) frente a un año (RQ-137); **edad mínima con fuente
«supuesto: el decreto no regula edad mínima»** (`parametros_base.py:173`) cuando este documento la exige en 18 años
(RQ-121); **Clover cobra los derechos de explotación con su pasarela** (R12, `POST /rifador/rifas/{codigo}/pago-previo`)
frente a «se excluyen las integraciones entre plataformas para pagos» (RQ-095); **ganador no vendido: nuevo intento
automático con el siguiente sorteo** (`regla_ganador_no_vendido`) frente a «próximo a reprogramar» y solicitud del gestor a
la autoridad (RQ-134, RQ-141); y **se dice «boleto»** (`diseno/encargo/LEEME.md:62`) cuando la norma usa «boleta» para los
estados y la venta (DUDAS D-01).

## Matriz

Rutas de código relativas a `backend/app/` salvo que se diga otra cosa.

### 0. Consideraciones y glosario

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-001 | Certificación por laboratorio avalado | No aplica | No cumple | Nada certificado; todo en modo ensayo. En alianza, ver RQ-282 y RQ-283: el operador probablemente deba certificar a Clover como canal. |
| RQ-002 | Conformidad con la normativa vigente | Parcial | Parcial | Parámetros con fuente «ley» o «supuesto» (`catalogo/parametros_base.py`); varios supuestos esperan al abogado (`docs/ENTREGA-backend.md` §7). |
| RQ-003 | Autoridad competente según jurisdicción | No cumple | No cumple | La rifa no registra su territorio (municipios o departamentos) ni qué autoridad la autoriza; todo asume una sola vía, «operador». |
| RQ-004 | Integración del SGR con el sistema del sorteo por GNA | No aplica | No cumple | No hay GNA; el ganador sale de la lotería (`catalogo/servicio.py:174–192`). |
| RQ-005 | Nombre de la lotería integrado | Cumple | Cumple | `rifas.loteria_codigo` y catálogo `loterias`; se envía al radicar (`rifas/tramites.py:75–89`). |
| RQ-006 | Solicitud 30 días antes del sorteo | Parcial | Parcial | Fecha a más de 30 días de hoy validada solo mientras la rifa es borrador (`rifas/servicio.py:784`, `validar_fecha=rifa.estado == E.BORRADOR`); la revisión del panel y la radicación pueden comerse días y no se revalida al radicar. |
| RQ-007 | Operación en línea y tiempo real | No cumple | Parcial | Alianza: no hay transmisión en línea al SGR del operador (`operador/adaptadores.py:107–109`, aliado → 503). Propio: la base es en línea, pero no hay réplica ni enlaces. |
| RQ-008 | Código único SHA-256 del boleto | No cumple | No cumple | `boletos.codigo_verificacion` es aleatorio, `CLV-<número>-<4 caracteres>` (`boletos/servicio.py:1251–1257`); sin hash del contenido. |

### 1. Aspectos técnicos generales

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-009 | Autenticación para continuidad, integridad y acceso de la autoridad | No aplica | Parcial | Sesiones con huella SHA-256, códigos con HMAC (`core/seguridad.py`), bitácora; la autoridad solo tiene el rol de fiscalización en el panel. |
| RQ-010 | Certificación del SCJ a cargo del operador | No aplica | No cumple | Sin certificación. |
| RQ-011 | Componentes SCJ, red, DCR, TDV, GNA, SGR | No aplica | Parcial | Hay SGR y canal web y móvil; no hay GNA, red dedicada ni réplica. |
| RQ-012 | Ubicación, identificación y autenticación del dispositivo; almacenamiento seguro | Parcial | Parcial | Identifica al jugador; no su ubicación ni su dispositivo; sin cifrado de columnas (solo la marca `SENSIBLE`, `core/modelos_comunes.py:28`). |
| RQ-013 | Acceso de la autoridad por VPN | No aplica | No cumple | No hay VPN. |
| RQ-014 | En el TIER III solo la réplica | No aplica | No cumple | No hay réplica. |
| RQ-015 | Réplica íntegra en línea | No aplica | No cumple | Una sola base; el piloto usa `numReplicas: 1` (`infra/railway/railway.json`). |
| RQ-016 | SGR y respaldo en nubes públicas | No aplica | Parcial | El piloto está preparado para Railway (nube pública), sin desplegar; no hay respaldo en otra nube. |
| RQ-017 | Réplica TIER III en Colombia | No aplica | No cumple | No existe; `docs/PILOTO.md` §11 ya advierte que AWS no tiene región en Colombia. |
| RQ-018 | Nada en centros de la autoridad; costos del operador | No aplica | Parcial | Nada desplegado; el plan del piloto no usa centros de la autoridad. |
| RQ-019 | SCJ provisto y soportado por el operador | No aplica | Parcial | Clover lo construye; no hay operación ni soporte en producción. |
| RQ-020 | Frontend web | No aplica | Cumple | Webs de compradores, rifadores y panel en `apps/`. |
| RQ-021 | Módulo de administración de usuarios | No aplica | Parcial | Roles y matriz `permisos_rol` (`acceso/permisos_base.py`); el panel no crea ni administra cuentas (`docs/ENTREGA-backend.md` §1). |
| RQ-022 | Módulo de autorización y operación | No aplica | Parcial | Rifa por pasos, revisión, radicación, venta, sorteo (`rifas/`, `sorteos/`); faltan los submódulos de la norma (RQ-081 a RQ-098). |
| RQ-023 | Módulo de reportes combinables | No aplica | Parcial | Liquidación, reporte previo, ventas por rifa, bitácora en CSV; fiscalización (A12) en construcción; sin reportes de libre combinación. |
| RQ-024 | Todo el software licenciado | No aplica | Parcial | Componentes de código abierto; sin antivirus ni cortafuegos licenciados. |
| RQ-025 | Motor SQL Server | No aplica | No cumple | PostgreSQL 18 (`docker-compose.yml`, `docs/arquitectura.md:3`). |
| RQ-026 | Maestro-esclavo para la réplica | No aplica | No cumple | Una sola base. |
| RQ-027 | Diccionario de datos, E-R, documentación | No aplica | Parcial | Modelos SQLAlchemy y lista de tablas en `docs/arquitectura.md` §3; sin diccionario ni diagrama E-R. |
| RQ-028 | Herramienta de integridad y logs de cambio de cada dato | No aplica | Parcial | Bitácora solo-agrega con huellas encadenadas y disparadores contra UPDATE, DELETE y TRUNCATE (`alembic/versions/0001_esquema_inicial.py:503–520`; prueba `test_bitacora_solo_agrega_y_encadena`). Registra acciones de la app, no cada cambio de dato en la base. |
| RQ-029 | Manuales y diagramas | No aplica | Parcial | Documentación técnica (`docs/`, `backend/README.md`); sin manuales de usuario, instalación y fallas. |
| RQ-030 | Sincronización ante fallas de comunicación | No aplica | No cumple | No hay réplica que sincronizar. |
| RQ-031 | AES-256 GCM/CTR, 99,982 %, sin punto único de fallo | No aplica | No cumple | Sin enlaces dedicados; una sola instancia. |
| RQ-032 | Elementos de replicación | No aplica | No cumple | — |
| RQ-033 | Afinamiento, estrés, hardening y pruebas | No aplica | Parcial | Pruebas de concurrencia y rendimiento (`tests/test_concurrencia.py`; mediciones en `docs/ENTREGA-backend.md` §12.3); sin hardening ni pruebas de estrés formales. |
| RQ-034 | IPv6 | No aplica | No cumple | No verificado en ningún componente. |
| RQ-035 | Software de la réplica para tableros y reportes | No aplica | No cumple | — |
| RQ-036 | Administración y cumplimiento del operador | No aplica | Parcial | — |
| RQ-037 | Información administrativa y estadística para las autoridades | Parcial | Parcial | Clover tiene ventas, pagos y sorteos; al operador solo le llegan los seis trámites (`operador/adaptadores.py:30–38`). |
| RQ-038 | Solo Coljuegos cambia la réplica | No aplica | No cumple | No hay réplica. |

### 2. Funcionalidad del SCJ y del SGR

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-039 | Infraestructura estable y redundante | No aplica | Parcial | Una instancia y una base. |
| RQ-040 | Políticas de backups, retención, despliegue y cambio | No aplica | Parcial | Migraciones con candado (`piloto/arranque.py`); copias solo en `docs/PILOTO.md` §8; sin política de retención. |
| RQ-041 | Disponibilidad 99,982 % | No aplica | No cumple | — |
| RQ-042 | Controlar el funcionamiento de los componentes | No aplica | Parcial | `GET /salud`; sin monitoreo. |
| RQ-043 | Inspección de la réplica por la autoridad | No aplica | No cumple | — |
| RQ-044 | Acceso de la autoridad a componentes; usuario administrador | No aplica | Parcial | Rol `fiscalizacion` de solo lectura en el panel (`acceso/modelos.py:16–41`); sin acceso a herramientas. |
| RQ-045 | Interconectar TDV y jugadores por internet | Parcial | Parcial | Recibe jugadores por internet; en alianza no está conectado a ningún SGR. |
| RQ-046 | Registrar todas las transacciones y operaciones | No cumple | Parcial | Alianza: no se transmite cada venta al SGR. Propio: registra ventas, pagos, sorteos y bitácora; no hay información de control por dispositivo. |
| RQ-047 | Reportes administrativos de operación y premios | Parcial | Parcial | Liquidación (`GET /admin/rifas/{codigo}/liquidacion`), reporte previo; sin reportes de operación consolidados. |
| RQ-048 | Trazabilidad del trámite con estados, tiempos y actores | Parcial | Parcial | `historial_estados_rifa` (desde, hacia, actor, motivo, ocurrido_en) y `tramites_operador`; faltan los pasos de la norma (documentos aprobados por la autoridad, pago, acto). |
| RQ-049 | Módulo de búsqueda | No aplica | Parcial | Listados con filtros (`GET /admin/rifas`, `GET /rifas`); sin búsqueda general. |
| RQ-050 | Mensajes informativos y recordatorios | Parcial | Parcial | Notificador (simulado en el núcleo; correo real solo en el módulo piloto) y tareas pendientes del rifador (R6). |
| RQ-051 | Parametrizar perfiles, usuarios, sorteos y apuestas | No aplica | Cumple | Tabla `parametros` con fuente, `tamanos_rifa`, `loterias`, `permisos_rol`; cambios con doble aprobación `configuracion.cambiar_parametro` (`tests/test_aprobaciones_r2.py`). |
| RQ-052 | Registrar transacciones financieras | Parcial | Parcial | `pagos` y libro de doble partida `movimientos_contables` (`pagos/modelos.py:57, 101`); sin IVA. |
| RQ-053 | Registrar los premios en línea | Parcial | Parcial | Un premio por rifa; entrega en `de_entregas`. |
| RQ-054 | Venta hasta un día hábil antes; nada el día del sorteo | No cumple | No cumple | `cierre_ventas_horas_antes` = 3 (`catalogo/parametros_base.py:155`): hoy se vende el día del sorteo. |
| RQ-055 | Sorteos por GNA con contrato inteligente | No aplica | No cumple | Solo lotería. |
| RQ-056 | Información diaria y mensual para control contable | No aplica | No cumple | Sin cortes diarios ni mensuales. |
| RQ-057 | Verificar en línea control y apuestas | No aplica | Parcial | Ventas por rifa en vivo (`rifadores/ventas.py`); sin información de control. |
| RQ-058 | Log de transacciones, reporte mensual, acceso de la autoridad | No aplica | Parcial | Bitácora; sin reporte mensual. |
| RQ-059 | Antivirus licenciado | No aplica | No cumple | — |
| RQ-060 | Soporte y recuperación | No aplica | Parcial | Restauración documentada, no ensayada (`docs/PILOTO.md` §8). |
| RQ-061 | Reporte automático al cierre por municipio | No cumple | No cumple | No se guarda el municipio de la venta. |
| RQ-062 | Pago de premios por municipio con latitud y longitud | No cumple | No cumple | Sin ubicación. |
| RQ-063 | Control de versiones | Parcial | Parcial | Repositorio git con un solo commit (`5308afa`); mucho trabajo sin versionar. |
| RQ-064 | Suspender ventas si falla el SCJ | No cumple | Parcial | Alianza: la venta no depende de que el SGR del operador responda. Propio: sin base no hay venta, por construcción; no hay bloqueo explícito ni aviso. |
| RQ-065 | Reportar fallas a la autoridad por correo | No aplica | No cumple | — |
| RQ-066 | Control de altos flujos | Parcial | Parcial | Reserva atómica (`UPDATE … WHERE estado = 'disponible'`), 20 hilos por el mismo número (`tests/test_concurrencia.py`), límite por IP en memoria (`core/limites.py`), SSE; una sola instancia, sin cola, prioridades ni sala de espera. |
| RQ-067 | Transmisión en tiempo real de sorteos con GNA | No aplica | No cumple | Sin streaming. Solo aplica a sorteos con GNA. |
| RQ-068 | Streaming web multiplataforma escalable | No aplica | No cumple | Igual. |
| RQ-069 | Canal dedicado desde el sorteo | No aplica | No cumple | Igual. |
| RQ-070 | Fibra y 40 Mbps dedicados | No aplica | No cumple | Igual. |
| RQ-071 | Canal alterno de pruebas | No aplica | No cumple | Igual. |
| RQ-072 | Dos redes sociales simultáneas | No aplica | No cumple | Igual. |
| RQ-073 | Portada de la transmisión | No aplica | No cumple | Igual. |
| RQ-074 | Estadísticas de audiencia | No aplica | No cumple | Igual. |
| RQ-075 | Audio y video sincronizados | No aplica | No cumple | Igual. |

### 3. Gestión de las rifas

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-076 | Roles operador, autoridad, gestor, apostador, CNJSA | Parcial | Parcial | Comprador, rifador y panel con roles; la autoridad como `fiscalizacion`; no hay rol CNJSA. |
| RQ-077 | Registro de gestores completo antes de crear usuario | Parcial | Parcial | Registro PN/PJ (`rifadores/esquemas.py:17–35`) y envío al operador (`registrar_rifador`, `rifadores/servicio.py:491–507`). La cuenta existe antes de completar el registro (ingreso con código). |
| RQ-078 | Campos persona natural | Parcial | Parcial | Nombre, documento, correo o celular; domicilio solo como ciudad. |
| RQ-079 | Campos persona jurídica | Parcial | Parcial | Razón social, NIT con dígito de la DIAN, representante, certificado de cámara como referencia; no se valida que tenga 30 días o menos; sin teléfono y correo de la persona jurídica aparte; domicilio solo como ciudad. |
| RQ-080 | Ley 1581 para gestores | Parcial | Parcial | Declaraciones y autorización biométrica registradas; textos pendientes de abogado. |
| RQ-081 | Validación paso a paso de autorización y operación | No aplica | Parcial | Pasos R7–R12 con faltantes calculados (`rifas/servicio.py:504`). |
| RQ-082 | Submódulos habilitados uno a uno | No aplica | Parcial | El orden de Clover es distinto: cobra antes de revisar; no hay submódulos de documentos, liquidación, pago y notificación ante la autoridad. |
| RQ-083 | Datos de creación de la rifa | Parcial | Parcial | Premio, cantidad, precio, total emitido calculado; faltan fechas de inicio y fin de venta como dato del gestor y plan de premios detallado (un solo premio: `rifas/modelos.py:123–126`). |
| RQ-084 | Plan de premios con y sin IVA | No cumple | No cumple | No hay IVA en el modelo. |
| RQ-085 | Plan de premios ≥ 40 % de la emisión antes de IVA | Parcial | Parcial | `premio_minimo_pb` = 3000 (un solo mínimo para todas las rifas, decisión del 26/12/2026; si la norma exige 40 %, se cambia en el panel) y `reglas.regla_40` (`rifas/servicio.py:530`); sin separar IVA. |
| RQ-086 | Plan verificado → cargue de documentos | No aplica | Parcial | Las evidencias se cargan en cualquier orden. |
| RQ-087 | Anterioridad de la solicitud garantizada | Parcial | Parcial | Igual que RQ-006. |
| RQ-088 | Documentos solo para gestores registrados con creación cumplida | No aplica | Parcial | Solo el rifador dueño sube evidencias a su rifa. |
| RQ-089 | Seis documentos | Parcial | Parcial | Factura, serial, propiedad y póliza (`evidencias_rifa`, `rifas/modelos.py:176`); faltan avalúo (Clover no admite inmuebles), texto de la boleta, texto de la publicidad y autorización de la lotería. |
| RQ-090 | Texto mínimo de la boleta (a–l) | Parcial | Parcial | QR, número, valor, fecha y lotería, autorización, nombre de la rifa; faltan lugar del sorteo, caducidad del premio, marca y modelo como campos, domicilio, identificación y firma del responsable, y «pagadero al portador». |
| RQ-091 | Bloquear los 30 días siguientes a la solicitud | Parcial | Parcial | El calendario solo ofrece fechas a más de 30 días de hoy (`catalogo/servicio.py:235`): cuenta desde el día en que se elige, no desde la solicitud. |
| RQ-092 | La autoridad aprueba documentos uno a uno | No aplica | No cumple | La revisión es del panel de Clover; la autoridad no decide en la plataforma. |
| RQ-093 | Aprobados los documentos → liquidación | No aplica | Parcial | Clover liquida y cobra antes de la revisión (R12). |
| RQ-094 | Cálculo de DE 14 %, GA 1 %, timbre 1 % sobre 6.000 UVT, sin IVA | Parcial | Parcial | `derechos_explotacion_pb` = 1400; no hay gastos de administración, impuesto de timbre ni UVT. |
| RQ-095 | Pago por métodos de la autoridad, sin integraciones de plataformas | No cumple | No cumple | Clover cobra derechos y comisión con su propia pasarela (`POST /rifador/rifas/{codigo}/pago-previo`). |
| RQ-096 | Aviso de que el acto está en generación | Parcial | Parcial | Estado «radicada» visible en R13; notificador simulado. |
| RQ-097 | Venta habilitada sola en la fecha, tras el cargue del acto | Parcial | Parcial | El rifador debe tocar «Publicar» (supuesto 2 de `docs/ENTREGA-backend.md` §6); no hay fecha de inicio de venta ni carga del acto ejecutoriado. |
| RQ-098 | Solicitudes de reprogramación y devolución | Parcial | Parcial | Devoluciones en `dinero_entrega` (`de_devoluciones`); no hay solicitud de reprogramación. |
| RQ-099 | Estado de toda la boletería en línea para gestor, autoridad y CNJSA | Parcial | Parcial | El rifador ve el mapa de números (R14); la autoridad no; el SGR del operador no lo recibe. |
| RQ-100 | Estados Autorizada, Disponible, No vendida, Vendida, Reservada, Ganadora | Parcial | Parcial | Número: `disponible`, `reservado`, `vendido` (`boletos/modelos.py:22`). Boleto: `vigente`, `ganador`, `no_ganador`, `anulado` (`:46`). Faltan Autorizada y No vendida; nombres distintos. |
| RQ-101 | Reserva de 10 minutos que vuelve a disponible | Parcial | Parcial | 10 minutos (`reserva_minutos`, `parametros_base.py:139`; aplicado en `boletos/servicio.py:929`); vence y libera (`test_reserva_vencida_libera_y_otro_puede_tomarla`). Pero es configurable y, al cierre, el número no pasa a «no vendida». |
| RQ-102 | Registro para comprar por internet | Cumple | Cumple | Sin cuenta no se paga: la reserva anónima se asocia a la cuenta antes del pago (`POST /reservas/{id}/asociacion`; `test_reserva_anonima_asociacion_y_pago`). |
| RQ-103 | Sitio con ubicación georreferenciada, apuestas y tiquetes | Parcial | Parcial | Recibe apuestas y emite boletos; sin ubicación. |
| RQ-104 | Registro único por formulario | Parcial | Parcial | Documento único por tipo y número (`uq_usuarios_documento`); el registro está repartido entre ingreso con código y `PUT /usuarios/yo/datos`. |
| RQ-105 | Quince campos del registro | Parcial | Parcial | Tiene tipo y número de documento (cc, ce, ppt, pasaporte), nombres y apellidos sin separar, correo o celular (basta uno) (`acceso/esquemas.py:80–90`). Faltan género, fecha y lugar de nacimiento, fecha y lugar de expedición, vencimiento de la CE, municipio DANE y tener los dos contactos. |
| RQ-106 | Actualización de datos cada 12 meses | No cumple | No cumple | — |
| RQ-107 | Una sola sesión por usuario y dispositivo | No cumple | No cumple | Cada ingreso crea una sesión sin cerrar las otras (`acceso/servicio.py:203–220`); sesiones de 30 días (`core/config.py:52`). |
| RQ-108 | Elegir números o azar por GNA | Parcial | Parcial | Elegir o al azar con `random.SystemRandom` (`boletos/servicio.py:617`); no es un GNA certificado. |
| RQ-109 | Verificar ubicación de la compra (lat/long) | No cumple | No cumple | No hay geolocalización en backend ni apps. |
| RQ-110 | Verificar identidad del jugador al registrarse | No cumple | No cumple | Solo se verifica al rifador y al ganador (`de_verificaciones_ganador`, proveedor simulado). |
| RQ-111 | Ley 527 de 1999 | Parcial | Parcial | Aceptación de términos con fecha (`terminos_aceptados_en`); la suficiencia la decide un abogado. |
| RQ-112 | Ley 1581 para apostadores | Parcial | Parcial | `datos_autorizados_en`; consentimiento con versión en el piloto (`pil_consentimientos`); texto «PENDIENTE DE ABOGADO» (`modulos/piloto/textos.py`). |
| RQ-113 | Cifrado ≥ 2048 bits con CA reconocida | Parcial | Parcial | Dependería del hosting (Railway y Vercel); nada desplegado ni verificado; el código no fuerza HTTPS. |
| RQ-114 | Notificar incidentes de datos | No cumple | No cumple | Sin procedimiento. |
| RQ-115 | Municipio DANE de la apuesta y restricción territorial | No cumple | No cumple | Lo único parecido es un filtro por departamento en el feed social, en construcción, que no restringe la compra (`social_contenido/descubrir.py:45–72`). |
| RQ-116 | Confirmación antes del pago | Parcial | Parcial | Diseñada en C6 y C31; el backend no exige un paso de confirmación propio; no verifiqué las apps. |
| RQ-117 | Transferencias, tarjetas, otros de la Superfinanciera, efectivo | Parcial | Parcial | `medios_pago` = pse, tarjeta, nequi, daviplata (`parametros_base.py:206`), con pasarela simulada; sin efectivo; en producción responde `PASARELA_NO_CONFIGURADA`. |
| RQ-118 | Intermediario con PCI DSS vigente | Parcial | Parcial | Clover no toca datos de tarjeta (formulario de la pasarela); pasarela real no elegida. |
| RQ-119 | Transmitir al SGR apuesta, consultas, azar, control y ubicación | No cumple | Parcial | Alianza: no existe esa transmisión. Propio: guarda la apuesta y el número al azar; sin control ni ubicación. |
| RQ-120 | Cierre un día hábil antes; reporte por correo al CNJSA | No cumple | No cumple | Cierre 3 horas antes. El reporte previo existe (`reportes_ventas`: emitidos, vendidos, no vendidos, anulados, recaudo) pero va al operador al cierre, no por correo al CNJSA el día hábil anterior. |
| RQ-121 | No registrar menores de 18 | Parcial | Parcial | Casilla obligatoria (`acceso/servicio.py:275`; `test_mayoria_de_edad_obligatoria`); sin fecha de nacimiento ni verificación; el parámetro dice que el decreto no regula la edad. |
| RQ-122 | Solo cuentas habilitadas apuestan | Parcial | Parcial | `usuarios.activo` (`acceso/modelos.py:102`); sanciones y bloqueos en módulos en construcción; no verifiqué que la compra rechace cuentas inactivas. |
| RQ-123 | Pruebas de conexión canal ↔ SGR | No cumple | No aplica | Alianza: no hay conexión con ningún operador real. Propio: canal y SGR serían el mismo sistema. |
| RQ-124 | Sin acceso de no registrados | Parcial | Parcial | Pagar exige cuenta, pero se puede reservar sin sesión con `token_reserva`. |
| RQ-125 | Suspender las apuestas por internet en cualquier momento | No cumple | No cumple | No hay un interruptor general de ventas; solo cancelar una rifa. |
| RQ-126 | Fin automático en la fecha; fin anticipado por el gestor | Parcial | Parcial | Cierre automático por trabajo en segundo plano (`app/trabajos.py`), pero 3 horas antes del sorteo y no en una fecha de fin registrada; el cierre manual es del panel, no del gestor. |
| RQ-127 | Reliquidación automática al cierre | Parcial | Parcial | `liquidaciones` con derechos causados y devolución (`sorteos/modelos.py:116–128`); se calcula al confirmar el sorteo; sin GA ni timbre. |
| RQ-128 | Documentos de la devolución por solicitudes | No aplica | No cumple | — |
| RQ-129 | Página pública del sorteo con GNA | No aplica | No cumple | No hay GNA. |
| RQ-130 | Número ganador automático en la fecha y hora | No aplica | No cumple | Igual. |
| RQ-131 | Página activa hasta el cierre | No aplica | No cumple | Igual. |
| RQ-132 | Resultado de lotería registrado por el gestor | Parcial | Parcial | Lo captura el panel de Clover en dos fuentes y lo confirma una tercera persona (`capturas_resultado`, `test_separacion_de_funciones`); no lo registra el gestor. |
| RQ-133 | Campos número ganador y enlace a la lotería | Parcial | Parcial | Número del premio mayor, serie, número y fecha del sorteo y evidencia como archivo; no hay campo de enlace. |
| RQ-134 | «Próximo a reprogramar» y solicitud del gestor | Parcial | Parcial | Estado `ganador_no_vendido` y nuevo intento automático con el siguiente sorteo de la misma lotería (`regla_ganador_no_vendido`); la norma pide que el gestor solicite la reprogramación a la autoridad. |
| RQ-135 | Usuario ve resultado, histórico y botones de streaming | Parcial | Parcial | `GET /rifas/{codigo}/resultado` (C11) y mis boletos; sin enlace a la lotería ni botones. |
| RQ-136 | Validar si el ganador está entre las vendidas | Cumple | Cumple | `sorteos.resultado` = `ganador_vendido` o `ganador_no_vendido`; `test_ganador_vendido_y_los_demas_no_ganadores`, `test_ganador_no_vendido_y_segundo_intento`. |
| RQ-137 | Plazo de reclamo de un año; «pendiente por reclamar» | No cumple | No cumple | `plazo_reclamo_premio_dias` = 30, fuente «supuesto» (`catalogo/listas_base.py:127`; usado en `dinero_entrega/entregas.py:152`). |
| RQ-138 | Correo a jugador y gestor; código único de verificación | Parcial | Parcial | La entrega se crea al confirmar el sorteo; correos reales solo en el módulo piloto; no hay código único de verificación para reclamar. |
| RQ-139 | El gestor carga los documentos de identidad del ganador | Parcial | Parcial | La identidad del ganador la verifica un proveedor simulado (`de_verificaciones_ganador`); no la carga el gestor. |
| RQ-140 | «Prescrito» y traslado a la salud | Parcial | Parcial | Evento `entrega.vencida` al vencer el reclamo; sin estado «prescrito» ni traslado. |
| RQ-141 | Sin ganador, nueva fecha ante la autoridad; nunca reabrir la venta | Parcial | Parcial | La máquina de la rifa no deja volver a `en_venta` desde `ventas_cerradas` (`rifas/modelos.py:36–60`); la nueva fecha no se pide a la autoridad. |
| RQ-142 | Verificación de boleta física al portador | No aplica | No aplica | Clover solo vende boletos nominativos por internet. |
| RQ-143 | Validar identidad del ganador y código activo un año | Parcial | Parcial | `de_verificaciones_ganador` con `documento_coincide` (proveedor simulado); sin código. |
| RQ-144 | Declaración jurada ante la autoridad en 5 días hábiles | Parcial | Parcial | `dinero_entrega` recibe la declaración (`entregas.py:56, 646`); no se presenta a la autoridad. |
| RQ-145 | Conteo automático de 5 días hábiles | No cumple | No cumple | No encontrado. |
| RQ-146 | Documentos solo en PDF | No cumple | No cumple | Los documentos aceptan PDF, JPG y PNG (`archivos/tipos.py:41`). |

### 4. Desarrollo del SGR

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-147 | Automatizar procesos manuales | No aplica | Parcial | — |
| RQ-148 | Arquitectura modular, escalable, accesible | No aplica | Parcial | Monolito modular con fronteras (`docs/arquitectura.md` §1); una instancia. |
| RQ-149 | Preproducción con datos reales y auditorías | No aplica | No cumple | — |
| RQ-150 | Capacitar a las autoridades | No aplica | No cumple | — |
| RQ-151 | Pruebas unitarias, integración, carga y seguridad; monitoreo | No aplica | Parcial | 566 pruebas pytest en 58 archivos según el conteo del código; concurrencia; sin pruebas de seguridad formales ni monitoreo. |
| RQ-152 | Ingeniería de detalle con las autoridades | No aplica | No cumple | — |

### 5. Autoridades, terminales y dispositivos

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-153 | Hardware y software de las autoridades a cargo del operador | No aplica | No cumple | — |
| RQ-154 | Datos que transmite la TDV | No aplica | No aplica | Sin venta física. |
| RQ-155 | Pruebas de conexión TDV | No aplica | No aplica | Igual. |
| RQ-156 | Administración de TDV sin no registrados | No aplica | No aplica | Igual. |
| RQ-157 | Suspender una TDV | No aplica | No aplica | Igual. |
| RQ-158 | TDV fijas | No aplica | No aplica | Igual. |
| RQ-159 | TDV móviles | No aplica | No aplica | Igual. |
| RQ-160 | ID lógica de la TDV | No aplica | No aplica | Igual. |
| RQ-161 | Conservar la información de cada boleta durante la concesión y dos años | No aplica | Parcial | Los boletos no se borran y borrar la cuenta los conserva (`acceso/cuenta.py:300–360`); sin política de retención. |
| RQ-162 | IP, tipo de dispositivo, versión y sistema operativo | No cumple | No cumple | La IP solo se usa para el límite de consultas (`core/limites.py:32`). |
| RQ-163 | Transacciones ligadas al jugador autenticado y a su dispositivo | Parcial | Parcial | Toda compra queda ligada al usuario; no al dispositivo. |

### 6. Venta de boletas

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-164 | Venta física o por internet | No aplica | No aplica | Descriptivo. |
| RQ-165 | Varios medios de pago electrónicos | Parcial | Parcial | Igual que RQ-117. |
| RQ-166 | Tiquete electrónico por correo con los campos mínimos | Parcial | Parcial | Boleto con código, QR, número, rifa, lotería, fecha y autorización (`boletos/servicio.py:1379`); correo del boleto solo en el módulo piloto. Faltan hash, tipo de sorteo, caducidad, domicilio, identificación y firma del gestor, «al portador», municipio DANE, código del medio de pago (EF…OT) y estado con los códigos A–G. |

### 7. Blockchain

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-167 | Blockchain para blindar los boletos | No aplica | No cumple | No hay sellado; lo más parecido es la cadena de huellas de la bitácora. |
| RQ-168 | Envío por HTTPS a un web service | No aplica | No cumple | — |
| RQ-169 | Web service en la nube con SHA-256 hacia blockchain | No aplica | No cumple | — |
| RQ-170 | La confirmación no frena el flujo | No aplica | No cumple | — |
| RQ-171 | QR con información del boleto y de blockchain | No cumple | No cumple | El QR apunta al verificador propio de Clover (`boletos/servicio.py:1379`); en alianza debe mostrar el sello que dé el SGR del operador. |
| RQ-172 | Módulo de gestión de boletos blindados | No aplica | No cumple | — |
| RQ-173 | Verificación pública por código, QR o PDF | Parcial | Parcial | `GET /verificador/{codigo}` (C15), con código o QR, sin datos sensibles; sin carga de PDF ni datos de blockchain. |
| RQ-174 | Identificador único hash por boleto | No aplica | Parcial | Código único aleatorio, no hash. |

### 8. Generador de números aleatorios

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-175 | Azar para apuestas automáticas y elección libre | No aplica | Parcial | Igual que RQ-108. |
| RQ-176 | Pruebas estadísticas | No aplica | No cumple | — |
| RQ-177 | GNA integrado y disponible | No aplica | No cumple | — |
| RQ-178 | GNA con contrato inteligente y Chainlink VRF | No aplica | No cumple | — |
| RQ-179 | Auditoría del contrato | No aplica | No cumple | — |
| RQ-180 | Documentación y costos de la auditoría | No aplica | No cumple | — |
| RQ-181 | Conseguir y avalar los GNA | No aplica | No cumple | — |
| RQ-182 | Oráculos | No aplica | No cumple | — |
| RQ-183 | Blockchain pública de más de 80.000 TPS | No aplica | No cumple | — |
| RQ-184 | Interfaz pública de verificación del resultado | No aplica | No cumple | — |

### 9. Comunicaciones

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-185 | Cualquier sistema que garantice integridad | No aplica | No aplica | Descriptivo. |
| RQ-186 | Red segura | No aplica | No cumple | — |
| RQ-187 | Diagrama de red aprobado por Coljuegos | No aplica | No cumple | — |
| RQ-188 | Red con rutas alternas | No aplica | No cumple | — |
| RQ-189 | Transacciones simultáneas sin degradar | No aplica | Parcial | Tiempos medidos de 18 a 50 ms de mediana (`docs/ENTREGA-backend.md` §12.3); una instancia. |
| RQ-190 | Logs de telecomunicaciones en un módulo de diagnóstico | No aplica | No cumple | — |
| RQ-191 | Protocolo con detección y corrección de errores y cifrado | No cumple | Parcial | Alianza: no existe la integración con un SGR. Propio: avisos de la pasarela con firma HMAC e idempotencia por `evento_id` (`test_idempotencia_pago.py`); TLS según el despliegue. |
| RQ-192 | Sin conexión, ninguna apuesta | No cumple | Cumple | Alianza: la venta no se valida contra el SGR del operador. Propio: la reserva es un `UPDATE` en la base en la misma transacción y el pago se confirma solo por el aviso firmado (`docs/arquitectura.md` §5); no hay venta fuera de línea. |

### 10. Datos personales

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-193 | El operador es responsable del tratamiento | Parcial | Parcial | En alianza Clover también trata los datos que recoge: quién es responsable y quién encargado lo decide el abogado. |
| RQ-194 | Consentimiento previo, expreso e informado | Parcial | Parcial | Fecha `datos_autorizados_en`; consentimiento con versión en el piloto; texto pendiente de abogado. |
| RQ-195 | Política publicada; reaceptación ante cambios | Parcial | Parcial | Versión del consentimiento solo en el módulo piloto; el núcleo no pide reaceptar. |
| RQ-196 | Seguridad de registros y bases | Parcial | Parcial | Sin cifrado de columnas; documentos mostrados con 4 dígitos; cuenta bancaria solo con 4 dígitos. |
| RQ-197 | Leyes 1266, 1480, 1581 y guía de la SIC | Parcial | Parcial | Para el abogado. |
| RQ-198 | Evaluación de impacto y privacidad por diseño | No cumple | No cumple | Sin evaluación documentada. |

### 11. Reloj y base de datos

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-199 | Reloj en hora local, sincronizado con el INM | Parcial | Parcial | `core/reloj.py` con America/Bogota; sin sincronización con el INM; el reloj de ensayo se adelanta fuera de producción. |
| RQ-200 | Base en línea con transacciones ACID | No aplica | Cumple | PostgreSQL; reserva y pago en una transacción (`test_concurrencia.py`, `test_idempotencia_pago.py`). |
| RQ-201 | Mantenimiento, copias, logs, privilegios por tabla | No aplica | Parcial | Copias solo en documentos; sin privilegios por tabla para terceros. |
| RQ-202 | Auditoría continua que evite modificar la base | No aplica | Parcial | La bitácora no se puede alterar; el resto de tablas sí, con acceso a la base. |
| RQ-203 | Acceso de consulta de la autoridad al SGR y la réplica | No aplica | No cumple | Solo el rol de fiscalización en el panel. |
| RQ-204 | Datos del operador: NIT, contrato y fechas | No aplica | No cumple | — |
| RQ-205 | Punto de venta | No aplica | No aplica | Sin venta física. |
| RQ-206 | Terminal de venta | No aplica | No aplica | Igual. |
| RQ-207 | Identificación del jugador con ubicación | Parcial | Parcial | Igual que RQ-105, y sin latitud, longitud ni municipio. |
| RQ-208 | Información de control (eventos) | Parcial | Parcial | La bitácora guarda fecha, actor, acción y datos; sin eventos de dispositivo ni código de evento por jugador. |
| RQ-209 | Transacciones por municipio, tablas de pago, % de retorno, contador de sorteos | No aplica | Parcial | Ventas por rifa y sorteos; sin municipio ni porcentaje de retorno. |
| RQ-210 | Auditoría con tramas a la réplica e intentos de modificación | No aplica | No cumple | — |
| RQ-211 | Administración del SGR sin no registrados | No aplica | Cumple | Cada ruta `/admin/*` exige su permiso (`acceso/dependencias.requiere_permiso`; `tests/test_permisos_r2.py`). |

### 12. Seguridad

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-212 | Privacidad en tránsito, módulo de auditoría, CIA | No aplica | Parcial | Bitácora y su verificación (`GET /admin/bitacora/integridad`); sin cifrado propio en tránsito. |
| RQ-213 | Conservar control, resultados y apuestas por el contrato y dos años | No aplica | No cumple | Sin política de retención. |
| RQ-214 | Auditoría en el motor de base que individualice movimientos | No aplica | No cumple | La auditoría es de la aplicación. |
| RQ-215 | Información inalterable; bloqueo y aviso tras intentos fallidos | Parcial | Parcial | 3 códigos fallidos → bloqueo de 10 minutos (`test_codigo_incorrecto_descuenta_intentos_y_bloquea`); 5 contraseñas del panel → 30 minutos (`test_contrasena_mal_cinco_veces_bloquea_la_cuenta`). No se avisa al administrador. |
| RQ-216 | Integridad ante fallas, registros protegidos | No aplica | Parcial | — |
| RQ-217 | Claves personales, sin claves genéricas | Parcial | Parcial | Cuentas personales con roles; tokens y códigos guardados solo como huella. |
| RQ-218 | RAID o duplicado de discos | No aplica | No cumple | Dependería del proveedor de base; no verificado. |
| RQ-219 | Copia diaria y restauración de 5 años | No aplica | No cumple | Solo en `docs/PILOTO.md` §8 (retención de 7 a 30 días). |
| RQ-220 | Informar el manejo de medios de almacenamiento | No aplica | No cumple | — |
| RQ-221 | Recarga desde la última copia viable | No aplica | Parcial | `pg_restore` documentado, sin ensayar. |
| RQ-222 | Registro de accesos y protección contra intrusiones | Parcial | Parcial | Sesiones e ingresos del panel registrados (`intentos_ingreso_panel`); sin detección de intrusiones. |
| RQ-223 | Configuración solo para autorizados | No aplica | Cumple | Cambiar un parámetro exige permiso y doble aprobación (`configuracion.cambiar_parametro`; `test_aprobaciones_r2.py`). |
| RQ-224 | Nadie puede reprogramar el servidor para modificar resultados | No aplica | No cumple | Quien tenga acceso a la base puede cambiar resultados y transacciones; la bitácora solo protege su propia tabla. |
| RQ-225 | Protección contra copias del software | No aplica | No cumple | — |
| RQ-226 | Acceso jerárquico con usuario y contraseña | No aplica | Parcial | Panel con contraseña Argon2id, segundo factor y matriz de permisos (`acceso/panel.py`); las apps sin contraseña. |
| RQ-227 | Segundo factor con elemento físico (recomendado) | No aplica | Parcial | Segundo factor por código en el panel (`test_contrasena_y_codigo_abren_sesion_del_panel`); sin elemento físico ni firma digital. |
| RQ-228 | Protocolo de acceso físico y lógico | No aplica | No cumple | — |
| RQ-229 | Conservar registros de acceso por el contrato y dos años | No aplica | Parcial | Se guardan; sin plazo de conservación. |
| RQ-230 | Solo personas designadas acceden | No aplica | Parcial | Permisos por rol; sin detección de accesos no autorizados. |
| RQ-231 | Pruebas de vulnerabilidad anuales | No aplica | No cumple | — |
| RQ-232 | Seguridad en roles, accesos y desarrollo | No aplica | Parcial | Roles finos (`acceso/permisos_base.py`); reglas de desarrollo en `docs/backend-modulos.md`. |
| RQ-233 | Firewall de aplicación en todas las comunicaciones | No aplica | No cumple | — |
| RQ-234 | Registro del firewall que corta si se llena | No aplica | No cumple | — |
| RQ-235 | Acceso remoto con firewall, VPN y SSL | No aplica | No cumple | — |
| RQ-236 | Registro y grabación de sesiones remotas | No aplica | No cumple | — |
| RQ-237 | Registro del valor previo y posterior de cada dato alterado | No aplica | Parcial | La bitácora guarda cambios de estado (desde, hacia) y datos de algunas acciones; no el antes y después de cada dato. |
| RQ-238 | Componentes en nube pública con conexiones seguras | No aplica | Parcial | Plan del piloto en nube pública; sin desplegar. |
| RQ-239 | VPN para la autoridad hacia SGR y respaldo | No aplica | No cumple | — |
| RQ-240 | Copias redundantes | No aplica | No cumple | — |
| RQ-241 | Recuperación en 12 horas | No aplica | No cumple | — |

### 13. Trazabilidad y continuidad

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-242 | Reconstruir sorteos y transacciones | Parcial | Parcial | Ventas, pagos, anulaciones, sorteos y entregas quedan registrados; en alianza no llegan al SGR. |
| RQ-243 | Registro de interrupciones del servicio | No aplica | Parcial | La bitácora no registra interrupciones. |
| RQ-244 | DRP de 12 horas aprobado por Coljuegos | No aplica | No cumple | — |
| RQ-245 | Dos zonas de nube | No aplica | No cumple | `numReplicas: 1`. |
| RQ-246 | Plan de contingencia | No aplica | No cumple | — |
| RQ-247 | Simulacro anual | No aplica | No cumple | — |

### 14. Aspectos administrativos

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-248 | Procesos de administración de servicios | No aplica | No cumple | — |

### 15. Información del SGR y la réplica

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-249 | Coljuegos puede cambiar campos | No aplica | No aplica | Descriptivo. |
| RQ-250 | Tablas mínimas del modelo de referencia | No aplica | No cumple | Las tablas de Clover no siguen el modelo de la sección 15. |
| RQ-251 | Tabla del operador | No aplica | No cumple | — |
| RQ-252 | Tabla de punto de venta | No aplica | No aplica | Sin venta física. |
| RQ-253 | Tabla de terminal | No aplica | No aplica | Igual. |
| RQ-254 | Tabla del jugador | Parcial | Parcial | Faltan los campos de RQ-105, departamento, ciudad y dirección de residencia, `password` y `deleted_at` (el borrado desactiva la cuenta). |
| RQ-255 | Eventos por usuario | Parcial | Parcial | La bitácora es por entidad; no hay tabla de eventos por usuario con código. |
| RQ-256 | Venta | Parcial | Parcial | `boletos` liga usuario, rifa y pago; sin valores con y sin IVA. |
| RQ-257 | Medios de pago con códigos EF…OT | Parcial | Parcial | Lista simple sin códigos ni estado. |
| RQ-258 | Sorteos (rifa) | Parcial | Parcial | Faltan ruta, fecha y hora del acto, tipo de sorteo, lugar, apertura registrada, valores con y sin IVA, hash de blockchain y `deleted_at`. |
| RQ-259 | Boletos con hash y estado | Parcial | Parcial | Número, estado y código; sin hash, sin sello, sin metadatos. |
| RQ-260 | Boletos por rifa | Cumple | Cumple | `boletos.rifa_id` y `numeros_rifa` por rifa (`boletos/modelos.py:67, 109`). |
| RQ-261 | Boletos en blockchain | No aplica | No cumple | — |
| RQ-262 | Ganadores por rifa | Parcial | Parcial | `sorteos.boleto_ganador_id` y `de_entregas` con estado y fechas; sin id de premio ni hash. |
| RQ-263 | Transacciones | Parcial | Parcial | `pagos` con referencia, monto, medio, estado y fechas; sin IVA ni municipio. |
| RQ-264 | Derechos de explotación por entidad territorial | No aplica | Parcial | Derechos pagados y causados por rifa (`liquidaciones`); sin entidad territorial. |
| RQ-265 | Entidades territoriales | No aplica | No cumple | — |
| RQ-266 | Premios | Parcial | Parcial | Un premio en la tabla `rifas`; sin tabla de premios, orden ni fecha de caducidad. |
| RQ-267 | Reporte de resultados por sorteo | No aplica | Parcial | Los datos existen; sin reporte diario y mensual. |
| RQ-268 | Ingresos por terminal | No aplica | No aplica | Sin venta física. |
| RQ-269 | Premios por tiquete | No aplica | Parcial | Sin hash; los estados de entrega no son Pagado, Por pagar y Prescrito. |

### 16. Consulta para las autoridades

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-270 | Generador de reportes sobre la réplica | No aplica | No cumple | La fiscalización (A12, `soporte_control/fiscalizacion.py`) está en construcción y no trabaja sobre una réplica. |
| RQ-271 | Selección libre de datos; exportar CSV o PDF | No aplica | Parcial | Exportes en CSV y PDF de fiscalización (en construcción) y CSV de la bitácora; sin selección libre de campos. |
| RQ-272 | Procedimiento y manual del usuario de consulta | No aplica | No cumple | — |
| RQ-273 | Operar sobre SGR o réplica | No aplica | No cumple | — |
| RQ-274 | Reportes financieros con recaudo referenciado | No aplica | Parcial | Libro de doble partida y referencias de pago; sin recaudo referenciado ante la autoridad. |
| RQ-275 | Tableros de control | No aplica | No cumple | — |
| RQ-276 | Usuario del tablero, exportar a Excel | No aplica | No cumple | No hay exportación a Excel. |
| RQ-277 | Filtros del tablero | No aplica | No cumple | — |
| RQ-278 | Botón de ventas netas | No aplica | No cumple | — |
| RQ-279 | Botón de apuestas, ganadores y premios | No aplica | No cumple | — |
| RQ-280 | Botón de DE y GA | No aplica | No cumple | — |

### 17. Certificación

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-281 | Laboratorio avalado y acreditación | No aplica | No cumple | — |
| RQ-282 | Ensayos con TDV, DCR de internet y en campo | No cumple | No cumple | Si Clover es canal de un operador, el laboratorio prueba el SCJ «con los DCR para internet»: es probable que Clover entre en esos ensayos (confirmar con el operador, DUDAS D-15). |
| RQ-283 | Todo cambio del SCJ certificado se valida | No cumple | No cumple | Conectar Clover al SCJ de un operador es un cambio de ese SCJ; confirmar si exige validación del certificador. |
| RQ-284 | Validez de 12 meses y recertificación | No aplica | No cumple | — |

### 18. Mesa de ayuda

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-285 | Recepción por canales, número de ticket, clasificación | No aplica | Parcial | Casos y reclamos en `soporte_control` (en construcción). |
| RQ-286 | Asignación, prioridad, escalamiento y SLA | No aplica | No cumple | Sin evidencia. |
| RQ-287 | Validación y cierre con informe | No aplica | No cumple | Sin evidencia. |
| RQ-288 | Encuestas de satisfacción | No aplica | No cumple | — |

### 19. Modificaciones

| ID | Requisito | Alianza | Propio | Evidencia y qué falta |
| --- | --- | --- | --- | --- |
| RQ-289 | Mejoras propuestas a las autoridades | No aplica | No aplica | Descriptivo; abre la puerta a proponer alternativas (SQL Server, blockchain). |

## Lo que no se pudo determinar

- No corrí las pruebas: las que se citan existen en el código; su resultado verde es el de la última corrida documentada.
- No revisé las apps una por una (confirmación antes del pago, textos de autorización, cómo muestran el boleto).
- Los módulos en construcción (`social_*`, `asistente`, `soporte_control`, `piloto`) pueden cambiar mientras otras
  sesiones trabajan.
- Qué parte de estos requisitos le exigirá el operador a Clover como canal depende del contrato con ese operador.
