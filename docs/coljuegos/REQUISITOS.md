# Coljuegos · Requerimientos técnicos de rifas (abril de 2025) · matriz de requisitos

Fuente: «Requerimientos técnicos del sistema para la operación del juego de suerte y azar rifas», Coljuegos,
Oficina de Tecnología de la Información, abril de 2025, 93 páginas
(`requerimientos-tecnicos-rifas-2025-04.pdf`; texto por página en `requerimientos-tecnicos-rifas-2025-04.txt`).
Leído completo. Las ilustraciones se revisaron en el PDF: la 1 (p. 14, arquitectura) coincide con el texto; la 2
y la 3 (p. 46–47) son decorativas; las de las p. 49–50 y 53 muestran ejemplos de pantallas de verificación y los
pasos del contrato inteligente; las de las p. 87–90 son maquetas del tablero de control. **El «modelo de datos que
forma parte integral del presente anexo» (p. 16) y el «diseño de referencia del modelo de datos» (p. 73) no vienen
en el PDF**: solo están las tablas de la sección 15.

Esta matriz es la base de `BRECHAS.md` (mismos números). No es asesoría legal.

## Cómo leerla

- **Sección · pág.:** dónde lo dice la norma. Si se repite, se citan todas las páginas.
- **Requisito:** una frase fiel. Entre comillas, la redacción textual cuando importa. Las listas de campos y de
  estados van completas.
- **Obliga a:**
  - **OT** = operador tecnológico (casi todo el documento le habla a él: es quien dispone el SCJ y el SGR).
  - **G** = gestor (en Clover, el rifador).
  - **CI** = canal de venta por internet: lo debe cumplir el sitio o la app donde compra el jugador. La norma lo pone
    dentro del SGR del operador; si Clover es el canal (vía alianza), lo cumple Clover o lo cumple el SGR del
    operador al que se conecta.
  - **TDV** = solo si hay venta física con terminales. Clover no vende con terminales.
- **Tipo:** funcional, datos, seguridad, infraestructura, reportes, administrativo o certificación.
- **Carácter:** **E** = lo exige («debe», «deberá», «se requiere», «obligatorio»). **E·ej** = exige la función y da
  el producto o la prueba como ejemplo («a modo de ejemplo», «podemos mencionar», «e.g.»). **Rec** = recomienda o
  permite («se puede», «se recomienda», «podrá»). **D** = describe o condiciona, sin obligación propia.

Siglas de la norma: SCJ (sistema central del juego), SGR (software de gestión de rifas), GNA (generador de números
aleatorios), DCR (dispositivo de conexión remota: el celular o computador del jugador), TDV (terminal de venta),
CNJSA (Consejo Nacional de Juegos de Suerte y Azar), DE (derechos de explotación), GA (gastos de administración).

## Definiciones del glosario que importan para Clover (no numeradas)

- **Gestor** (p. 6, cita el Dec. 1486 de 2024): persona natural o jurídica que organiza, comercializa y promociona
  rifas autorizadas «a través del operador» y que puede ofrecerlas «de manera física o electrónica a través de una
  plataforma web o de redes sociales».
- **Operador** (p. 10, Dec. 1486): persona jurídica autorizada; coordina a los gestores, liquida y garantiza el
  recaudo de gastos de administración y derechos de explotación, y «aportará toda la infraestructura operativa,
  tecnológica y/o electrónica».
- **Rifa** (p. 5–6, art. 27 Ley 643 de 2001): premios **en especie**, fecha predeterminada, boletas «con numeración
  en serie continua», precio fijo, operador autorizado.
- **Canal de comercialización por internet** (p. 6): sitio que, por DCR, permite al SGR recibir las apuestas del
  jugador, generar boletos electrónicos y consultar sorteos.
- **Escrutinio** (p. 5): confrontar las apuestas con los resultados oficiales de las loterías autorizadas **o** del GNA.
- **Nube pública** (p. 10): la norma le atribuye «disponibilidad del 99.999%». **TIER III** (p. 9): 99,982 %, no más
  de 1,57 horas de falla al año.
- **Plataformas de streaming** (p. 11): da como ejemplos YouTube Live, Twitch, Kick, Instagram y Facebook Live.

## 0. Consideraciones, objetivo y glosario (p. 5–13)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-001 | Glosario 1 p.5; Consideraciones p.12; §17 p.91 | Los requisitos técnicos «deberán ser certificados por un laboratorio de pruebas avalado por Coljuegos», incluidos los anexos de la solución. | OT | Certificación | E |
| RQ-002 | Consideraciones p.12 | El operador debe garantizar que sus sistemas y procedimientos se mantienen conformes a la normativa vigente (los requisitos pueden cambiar con nuevas regulaciones). | OT | Administrativo | E |
| RQ-003 | Consideraciones p.12 | Quién autoriza según la jurisdicción (art. 2.7.3.3 Dec. 1068/2015): un municipio → la alcaldía; solo el Distrito Capital → Lotería de Bogotá; dos o más municipios del mismo departamento, o un municipio y el Distrito Capital → Sociedad de Capital Público Departamental; dos o más municipios de departamentos distintos, o dos o más municipios del mismo departamento y el Distrito Capital → Coljuegos. | G / OT | Administrativo | D |
| RQ-004 | Consideraciones p.12–13 | El operador debe integrar su SGR con la plataforma o sistema que hace el sorteo mediante GNA, para que la autoridad siga, controle y verifique el sorteo y la comercialización. Redacción: «Es importante que el Operador autorizado realice una integración…». | OT | Funcional | E (redacción blanda) |
| RQ-005 | Consideraciones p.13 | «se debe integrar el nombre de la lotería tradicional o billetes contra el cual se realizará el sorteo». No aplica a rifas con boletas físicas y comercialización manual. | OT | Datos | E |
| RQ-006 | Consideraciones p.13 | La solicitud de autorización se presenta 30 días antes de la fecha del sorteo (Dec. 1486/2024). | G | Administrativo | E |
| RQ-007 | Glosario 16 p.7 | Operación en tiempo real: «Requisito obligatorio para la operación de los juegos de suerte y azar en Colombia». | OT | Infraestructura | E |
| RQ-008 | Glosario 13 p.6 | «Código único de seguridad: Código hash que respalda la información contenida en el boleto mediante la implementación del algoritmo … SHA-256». | OT | Seguridad | E (lo exigen §6.1 y §7) |

## 1. Aspectos técnicos generales (p. 13–18)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-009 | §1 p.13 | Mecanismos de autenticación suficientes para garantizar continuidad del juego, confidencialidad e integridad de las comunicaciones, validación, autenticidad y cómputo de las apuestas, control del funcionamiento y acceso a los componentes «exclusivamente del personal autorizado de las Autoridades Competentes». | OT | Seguridad | E |
| RQ-010 | §1 p.13 | Plataforma certificada por un laboratorio avalado por Coljuegos, «correspondiendo al operador tecnológico la certificación del Sistema Central de Juego». | OT | Certificación | E |
| RQ-011 | §1 p.13–14 | La infraestructura del operador se compone de SCJ, red de comunicaciones, DCR, TDV, GNA y SGR. | OT | Infraestructura | D |
| RQ-012 | §1 p.14 | El SCJ garantiza «la ubicación, la identificación y autenticación digital» de las TDV o de los DCR por los que se conectan los jugadores por internet; confidencialidad e integridad de las comunicaciones; almacenamiento seguro de la información del juego y del apostador. | OT / CI | Seguridad | E |
| RQ-013 | §1 p.14–15 | Autoridades y CNJSA acceden por VPN al Data Center TIER III (réplica), y también a la base del SGR y a su respaldo, «cuando … lo disponga». | OT | Infraestructura | E |
| RQ-014 | §1 p.14 | En el Data Center TIER III no debe haber un SGR adicional: solo la base de datos réplica. | OT | Infraestructura | E |
| RQ-015 | §1 p.14, p.18; §2 p.19; §15.1 p.72–73 | La réplica es «una copia íntegra, completa y en su totalidad de la base de datos que exista del SGR y no únicamente de las transacciones», con toda la información y los logs, replicada «en línea y en tiempo real». Toda transacción sobre cualquier tabla se replica en línea. | OT | Infraestructura / Datos | E |
| RQ-016 | §1 p.15 | «El SGR y su respaldo (contingencia) deberán estar en nubes públicas», en la misma nube o en otra. (§12 p.63 y §12.6 p.69 dicen «podrán»: ver DUDAS.) | OT | Infraestructura | E |
| RQ-017 | §1 p.15; §12 p.63 | La réplica debe estar en un data center «TIER III o superior en territorio colombiano». | OT | Infraestructura | E |
| RQ-018 | §1 p.15 | SGR, respaldo y réplica nunca en un centro de cómputo de la autoridad; su administración, actualización, costos y riesgos son del operador. | OT | Administrativo | E |
| RQ-019 | §1 p.15 | El SCJ es provisto, instalado, puesto en operación, licenciado, administrado y soportado por el operador. | OT | Administrativo | E |
| RQ-020 | §1(a) p.15 | El SGR tiene como mínimo frontend en ambiente web. | OT | Funcional | E |
| RQ-021 | §1(a) p.15 | El SGR tiene un módulo de administración de usuarios. | OT | Funcional | E |
| RQ-022 | §1(a) p.15 | El SGR tiene un módulo de autorización y operación. | OT | Funcional | E |
| RQ-023 | §1(a) p.15 | El SGR tiene un módulo de reportes «financieros, de ventas, de novedades, de premios, estadísticas, escrutinio, entre otros» que permita reportes con múltiples combinaciones de datos. | OT | Reportes | E |
| RQ-024 | §1(a)(b)(c) p.15–16 | Todo el software (sistemas operativos, bases, capa media, aplicaciones, antivirus, cortafuegos) licenciado y con opción de actualización a la última versión durante la acreditación; entregar los soportes. | OT | Administrativo | E |
| RQ-025 | §1(b) p.15 | «Base de datos en motor SQL Server última versión estable y actualizable», con capacidad para el histórico durante la acreditación y dos años más. | OT | Infraestructura | E |
| RQ-026 | §1(b) p.15–16; §15.1 p.72–73 | Tener en cuenta un esquema maestro-esclavo «en caso que así se requiera» para la réplica. | OT | Infraestructura | Rec |
| RQ-027 | §1(b) p.16; §15.1 p.73 | Entregar diccionario de datos de todas las tablas, diagrama entidad-relación y modelo relacional, documentación de los objetos de la base y «el modelo de datos que forma parte integral del presente anexo»; al inicio y cada vez que cambien, para validación y aprobación. | OT | Datos | E |
| RQ-028 | §1(b) p.16; §2 p.19; §11.2.2 p.63; §12.5 p.68–69 | Garantizar la integridad de la información con herramientas de controles automáticos («a modo de ejemplo y sin limitar a: IBM Guardium, Data Activity Monitor») y logs de auditoría en la base que den «la trazabilidad de los cambios de un dato generado durante el tiempo». Las autoridades deben tener acceso a esas herramientas. | OT | Seguridad | E·ej |
| RQ-029 | §1(d) p.16–17 | Entregar manuales de sistema, instalación y usuario, diagramas físicos y lógicos, configuraciones, parametrizaciones y manuales de fallas; se verifican en producción y se actualizan al menos una vez al año o con cada cambio del SCJ. | OT | Administrativo | E |
| RQ-030 | §1(e) p.17 | Servicios de sincronización para que, ante fallas de comunicación, toda la información llegue a las bases que consultan las autoridades. | OT | Infraestructura | E |
| RQ-031 | §1(f) p.17 | Medios de comunicación con «cifrado AES-256 (en modo GCM o CTR), o superior», sincronización en línea y tiempo real, «disponibilidad garantizada del 99.982%», arquitectura redundante sin puntos únicos de fallo, dimensionados a la demanda. | OT | Seguridad / Infraestructura | E |
| RQ-032 | §1(g) p.17 | Todos los elementos para la replicación; si el TIER III es colocation: cableado estructurado, eléctrico, fibra, protecciones, PDU, canalizaciones, obras y ajustes de red eléctrica. | OT | Infraestructura | E |
| RQ-033 | §1(h) p.17 | Configuración, afinamiento, pruebas de estrés, hardening, pruebas de calidad, integridad, sincronización y transmisión. | OT | Infraestructura | E |
| RQ-034 | §1(i) p.17–18 | Toda la solución compatible con IPv6, nativo y doble pila IPv4/IPv6; certificaciones de fabricantes si se piden. | OT | Infraestructura | E |
| RQ-035 | §1(j) p.18 | Software de capa media, firewall, autenticación, direccionamiento, autenticación de dominio y conversores para operar la réplica y visualizar su base, tableros, reportes y dashboard. | OT | Infraestructura | E |
| RQ-036 | §1 p.18 | La administración y el cumplimiento de la plataforma son del operador, que dispone directa o indirectamente (bajo su responsabilidad) de red, software, equipos y terminales. | OT | Administrativo | E |
| RQ-037 | §1 p.18 | El SGR genera la información administrativa y estadística que pidan las autoridades, a partir de apuestas, resultados y pagos de premios. | OT | Reportes | E |
| RQ-038 | §1 p.18 | Solo Coljuegos aprueba o pide cambios, ajustes o intervenciones sobre la réplica. | OT | Administrativo | E |

## 2. Funcionalidad del SCJ y del SGR (p. 18–23)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-039 | §2 p.18 | Infraestructura estable y redundante que garantice disponibilidad, integridad y confiabilidad de la base, la información de control, los resultados, las apuestas (TDV e internet) y la información de los gestores. | OT | Infraestructura | E |
| RQ-040 | §2 p.19 | Rutinas y políticas: copias de respaldo, retención de información, despliegue, gestión del cambio y las demás de alta disponibilidad. | OT | Administrativo | E |
| RQ-041 | §2 p.19; §13.1 p.71 | «disponibilidad mínima del 99.982%» de los componentes del SCJ, con planes de contingencia y redundancia. | OT | Infraestructura | E |
| RQ-042 | §2 p.19 | El SCJ permite controlar el correcto funcionamiento de sus componentes. | OT | Funcional | E |
| RQ-043 | §2 p.19–20 | Acceso de las autoridades a la réplica para inspección, sin importar dónde esté; revisión en sitio si es colocation; personal técnico del operador disponible en los horarios de la entidad. | OT | Administrativo | E |
| RQ-044 | §2 p.20 | Acceso de las autoridades a los componentes del SCJ; si la nube está fuera de Colombia, se les entregan los accesos; «un usuario administrador» a todas las herramientas y productos. | OT | Seguridad | E |
| RQ-045 | §2 p.20 | Interconectar múltiples TDV y jugadores por internet (DCR). | OT | Funcional | E |
| RQ-046 | §2 p.20 | Registrar todas las transacciones y operaciones de juego de TDV o internet: sorteos, apuestas por sorteo, pago de premios, datos de control y eventos de funcionamiento. | OT | Datos | E |
| RQ-047 | §2 p.20 | Generar reportes administrativos de la operación, incluidos operación y premios. | OT | Reportes | E |
| RQ-048 | §2 p.20 | Conservar la trazabilidad del trámite de gestión de cada rifa «con estados, tiempos y actores». | OT | Funcional | E |
| RQ-049 | §2 p.20 | Módulo de búsqueda dentro del SGR. | OT | Funcional | E |
| RQ-050 | §2 p.20 | Módulo de mensajes informativos o recordatorios (avisos, alertas, comunicaciones) sobre la autorización y la operación de las rifas. | OT | Funcional | E |
| RQ-051 | §2 p.20 | Parametrizar las reglas de negocio básicas: perfiles, usuarios, sorteos y apuestas. | OT | Funcional | E |
| RQ-052 | §2 p.20 | Registrar las transacciones financieras de la operación para calcular ventas, sorteos y entrega de premios en un rango de tiempo. | OT | Datos | E |
| RQ-053 | §2 p.20 | Registrar todos los premios en línea. | OT | Datos | E |
| RQ-054 | §2 p.20–21 | Recibir compras «hasta 1 día hábil anterior a la hora definida por el operador para el comienzo del sorteo»; después, bloquear ventas y anulaciones en todos los canales; el operador envía el reporte de boletería vendida y no vendida a más tardar el día hábil anterior; «El día del sorteo no se podrán comercializar más boletas». | OT / CI | Funcional | E |
| RQ-055 | §2 p.21 | «Realizar sorteos por medio de un GNA con Smart Contract», registrar y publicar en línea las combinaciones ganadoras en los monitores o plataformas del streaming (cuando se use), con el aviso de que no se reciben más apuestas. | OT | Funcional | E (ver DUDAS: ¿y la lotería?) |
| RQ-056 | §2 p.21 | Información diaria y mensual para el control contable de TDV e internet. | OT | Reportes | E |
| RQ-057 | §2 p.21 | Verificar en línea y tiempo real el detalle de la información de control y de las apuestas de cada TDV e internet. | OT | Funcional | E |
| RQ-058 | §2 p.21 | Log de las transacciones y eventos en las bases; enviar mensualmente un reporte con los resultados; acceso directo de las autoridades. | OT | Reportes | E |
| RQ-059 | §2 p.21; §12.1 p.65 | Protección licenciada contra tráfico malicioso y virus en todo hardware susceptible (servidores, TDV y dispositivos del SCJ). | OT | Seguridad | E |
| RQ-060 | §2 p.21 | Gestión interna de soporte y recuperación que asegure la disponibilidad. | OT | Administrativo | E |
| RQ-061 | §2 p.21 | Información de sorteos y apuestas con corte al cierre de operación para el reporte automático por punto de venta, TDV, internet y ubicación geográfica (municipio). | OT | Reportes | E |
| RQ-062 | §2 p.21 | Registrar el pago de premios por TDV y ubicación geográfica (municipio: latitud y longitud). | OT | Datos | E |
| RQ-063 | §2 p.21 | Control de versiones de programas, archivos, tablas, repositorios y configuraciones. | OT | Administrativo | E |
| RQ-064 | §2 p.22 | Las ventas quedan suspendidas cuando el SCJ falla (software, hardware o conectividad). | OT / CI | Funcional | E |
| RQ-065 | §2 p.22 | Detectar cualquier falla, generar un mensaje de error y «reportar inmediatamente a las autoridades competentes mediante correo electrónico». | OT | Funcional | E |
| RQ-066 | §2.1 p.22 | Sistema de control de altos flujos de transacciones en la compra: control de sobrecarga, manejo de prioridades en la venta, tiempo de espera, notificación a usuarios, escalabilidad ante cargas extremas, persistencia y recuperación de datos, control de transacciones en espera y monitoreo en tiempo real. | OT / CI | Infraestructura | E |
| RQ-067 | §2.2 p.22 | La transmisión de los sorteos con GNA se hace en tiempo real, en la fecha y hora del acto de autorización, con libre acceso a los interesados. (No dice quién transmite; §3.3.3.1 dice que el gestor: ver DUDAS.) | OT / G | Funcional | E |
| RQ-068 | §2.2(a) p.22–23 | Streaming web compatible con iOS, Android, Windows, Linux, macOS y otros, distribuido por un proveedor de streaming que garantice la escalabilidad de la señal sin saturación ni retrasos. | OT / G | Infraestructura | E |
| RQ-069 | §2.2(b) p.23 | Señal por canal de internet dedicado desde el lugar del sorteo, o desde el software de generación del sorteo con GNA, hasta el centro de distribución del streaming. | OT / G | Infraestructura | E |
| RQ-070 | §2.2(c) p.23 | Alternativas de conexión con otros servicios de internet: fibra óptica y «como mínimo 40 Mbps dedicados». | OT / G | Infraestructura | E |
| RQ-071 | §2.2(d) p.23 | Un canal de streaming alterno para pruebas. | OT / G | Infraestructura | E |
| RQ-072 | §2.2(e) p.23 | Transmisión por redes sociales con «un mínimo de (2) dos simultáneamente» (Facebook, X, YouTube, Twitch, Vimeo, Instagram, Kick, entre otros). | OT / G | Funcional | E |
| RQ-073 | §2.2(f) p.23 | Portada de la transmisión con imagen de fondo, título y descripción del sorteo. | OT / G | Funcional | E |
| RQ-074 | §2.2(g) p.23 | Estadísticas de usuarios conectados en vivo por tipo de dispositivo, usuarios únicos, usuarios conectados y ubicación geográfica. | OT / G | Reportes | E |
| RQ-075 | §2.2(h) p.23 | Transmisión sincronizada de audio y video. | OT / G | Infraestructura | E |

## 3. Gestión de las rifas (p. 23–38)

### 3.1–3.2 Roles y registro de gestores

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-076 | §3.1 p.23–24 | Roles del proceso: operador tecnológico, autoridad competente, gestor, apostador y CNJSA. | OT | Funcional | E |
| RQ-077 | §3.2 p.24 | Registro de gestores en la plataforma del operador con todos los campos y documentos; si falta algo, el gestor no puede crear su usuario; al terminar, la plataforma le informa que quedó registrado. | OT | Funcional | E |
| RQ-078 | §3.2 p.24 | Persona natural: nombre completo; tipo de documento de identidad; número de documento; teléfono de contacto; correo de contacto; domicilio del gestor. | OT / G | Datos | E |
| RQ-079 | §3.2 p.24 | Persona jurídica: razón social; NIT; certificado de existencia y representación legal de la Cámara de Comercio «con fecha de expedición no superior a 30 días»; nombre completo del representante legal; tipo de documento; número de documento; fotocopia del documento de identidad; teléfono de contacto de la persona jurídica; correo de contacto de la persona jurídica; domicilio del gestor. Sujeto a cambios de la autoridad. | OT / G | Datos | E |
| RQ-080 | §3.2 p.25 | Captura, almacenamiento y tratamiento de los datos del gestor conforme a la Ley 1581 de 2012. | OT | Seguridad | E |

### 3.3.1 Módulo de autorización

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-081 | §3.3 p.25 | Software de gestión de rifas que valide paso a paso, por módulos, la autorización y la operación de cada rifa. | OT | Funcional | E |
| RQ-082 | §3.3.1 p.25 | El módulo de autorización va desde la solicitud hasta la autorización final; sus submódulos se habilitan uno a uno, después de cumplir el anterior. | OT | Funcional | E |
| RQ-083 | §3.3.1.1 p.25 | Al crear la rifa el gestor registra: 1 razón social y domicilio del responsable; 2 fotocopia de la cédula (persona natural) o certificado de existencia y representación legal y fotocopia de la cédula del representante (persona jurídica); 3 nombre de la rifa; 4 fecha de inicio de la venta; 5 fecha de finalización de la venta; 6 valor de venta al público de cada boleta; 7 número total de boletas que se emitirán; 8 valor del total de la emisión; 9 plan de premios con la relación detallada de los bienes, «especificando su naturaleza, cantidad y valor comercial incluido el IVA». | G / OT | Datos | E |
| RQ-084 | §3.3.1.1 p.25 | El plan de premios se registra desagregado, con valores con IVA y sin IVA, y se valida el cálculo de cada premio. | OT | Datos | E |
| RQ-085 | §3.3.1.1 p.26 | Validación automática: plan de premios «Equivalente mínimo al 40% del valor total de la emisión antes de IVA o de acuerdo con la normativa vigente». (La línea «Tasa de retorno del plan de premios de acuerdo con la siguiente regla:» queda sin regla: ver DUDAS.) | OT | Funcional | E |
| RQ-086 | §3.3.1.1 p.26 | Verificado el plan de premios, se habilita el cargue de documentos. | OT | Funcional | E |
| RQ-087 | §3.3.1.1 p.26 | La anterioridad legal de la solicitud debe garantizarse desde la plataforma al crear la rifa. | OT | Funcional | E |
| RQ-088 | §3.3.1.2 p.26 | El submódulo de documentos solo se habilita a gestores registrados que cumplieron el de creación. | OT | Funcional | E |
| RQ-089 | §3.3.1.2 p.26–27 | Documentos que carga el gestor: 1 comprobante de plena propiedad, sin reserva de dominio, de los bienes; 2 avalúo comercial de inmuebles y facturas o documentos de adquisición de muebles y premios; 3 garantía de cumplimiento de aseguradora a favor de la entidad que autoriza, por el valor total del plan de premios y vigente no menos de 4 meses desde el sorteo (sustituible por garantía bancaria); 4 texto del tiquete o boleta electrónica; 5 texto del proyecto de publicidad, que debe cumplir el manual de imagen corporativa de la autoridad; 6 autorización de la lotería tradicional o de billetes cuyos resultados se usan, cuando haya lugar. | G | Administrativo | E |
| RQ-090 | §3.3.1.2 p.26–27 | Texto mínimo de la boleta electrónica: a códigos de barras y/o códigos QR; b número de la boleta; c valor de venta al público; d lugar, fecha y hora del sorteo; e término de caducidad del premio; f espacio para el número y la fecha del acto administrativo de autorización; g descripción de los bienes con marca y, si es posible, modelo; h valor de los bienes en moneda legal colombiana; i nombre, domicilio, identificación y firma del responsable; j nombre de la rifa; k si el premio es o no pagadero al portador; l nombre de la lotería tradicional o de billetes, según el caso. | G / OT | Datos | E |
| RQ-091 | §3.3.1.2(d) p.27 | Para la fecha del sorteo, «la plataforma debe bloquear de manera automática los 30 días siguientes a la fecha del proceso de solicitud de autorización de la rifa». | OT | Funcional | E |
| RQ-092 | §3.3.1.2 p.27 | Las autoridades entran al SGR con usuario y clave que da el operador, validan los documentos y los aprueban o rechazan uno a uno o en conjunto; para pedir una subsanación hay un campo de texto con las razones. | OT | Funcional | E |
| RQ-093 | §3.3.1.2 p.27 | Aprobados todos los documentos, se habilita la liquidación, con cálculo automático de DE, GA y demás pagos según lo registrado por el gestor. | OT | Funcional | E |
| RQ-094 | §3.3.1.3 p.28 | Cálculo automático: DE «14% sobre el valor total de la emisión»; GA «1% sobre el valor total de los derechos de explotación»; impuesto de timbre «1% sobre el valor total de los derechos de explotación cuando estos superen los 6.000 UVT»; total a pagar por el gestor = suma de todo; demás conceptos que pida la autoridad. «Todas las cifras … se liquidan sobre valores sin incluir el IVA.» Cada uno «o de acuerdo con la normativa vigente». | OT | Funcional | E |
| RQ-095 | §3.3.1.4 p.28 | Submódulo de pago: el gestor elige el método de pago que disponga la autoridad, «de los cuales se excluyen las integraciones entre plataformas para pagos», y carga el soporte. | OT / G | Funcional | E |
| RQ-096 | §3.3.1.5 p.28–29 | Validado el pago por la autoridad, aviso al gestor por correo y por los demás medios que autorice de que el acto de autorización está en generación; visible en el estado del trámite. | OT | Funcional | E |
| RQ-097 | §3.3.1.5 p.29 | La autoridad carga el acto ejecutoriado y su constancia en la plataforma; el sistema habilita la venta automáticamente en la última de dos fechas (inicio de venta registrado o ejecutoria) y hasta la fecha de finalización registrada; nunca antes del cargue. | OT | Funcional | E |
| RQ-098 | §3.3.1.6 p.29 | Submódulo de solicitudes del gestor: reprogramación de sorteos (aplazamiento o sin ganador en el primer sorteo), devolución de rentas pagadas (después del cierre), y registro de toda solicitud de gestión y comercialización. | OT | Funcional | E |

### 3.3.2 Módulo de comercialización y registro del apostador

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-099 | §3.3.2 p.29–30 | Gestor, autoridad y CNJSA consultan en línea y tiempo real el estado de la totalidad de la boletería autorizada desde el primer día de comercialización. | OT | Funcional | E |
| RQ-100 | §3.3.2 p.30; §6.1 p.44 | Estados de la boleta: **AUTORIZADAS** (todas las emitidas, antes del inicio de la venta); **DISPONIBLE** (desde el inicio, puede comprarse); **NO VENDIDA** (automático al final del plazo sobre las disponibles; «no participan del sorteo»); **VENDIDA** (automático al comprarla); **RESERVADA** (en proceso de compra); **GANADORA** (automático cuando coincide con el resultado). Códigos en §6.1: A Autorizada, D Disponible, R Reservada (10 min), V Vendida, N No vendida, G Ganadora. | OT / CI | Datos | E |
| RQ-101 | §3.3.2 p.30 | Reserva: la plataforma «deberá bloquear temporalmente (10 minutos) los números seleccionados» hasta la compra o el vencimiento; sin pago a los 10 minutos vuelve sola a DISPONIBLE; si cierra la venta, pasa a NO VENDIDA. | CI | Funcional | E |
| RQ-102 | §3.3.2 p.30 | Para comprar por internet el apostador debe registrarse como usuario de la plataforma de venta. | CI | Funcional | E |
| RQ-103 | §3.3.2.1 p.30 | Sitio web de venta que permita «como mínimo identificar la ubicación georreferenciada del jugador para controlar … los límites de la territorialidad de la rifa», recibir la información de las apuestas y generar tiquetes electrónicos. | CI | Funcional | E |
| RQ-104 | §3.3.2.1 p.31 | Registro e identificación del jugador en el SGR con formulario virtual; el jugador lo hace «por una única vez». | CI | Funcional | E |
| RQ-105 | §3.3.2.1 p.31 | Campos mínimos del registro: tipo de identificación; número de identificación; primer nombre; segundo nombre (opcional); primer apellido; segundo apellido (opcional); género; fecha de nacimiento; lugar de nacimiento; fecha de expedición del documento; lugar de expedición del documento; fecha de vencimiento de la cédula de extranjería (si aplica); correo electrónico; teléfono móvil; ubicación del municipio (código DANE). | CI | Datos | E |
| RQ-106 | §3.3.2.1 p.31 | Procedimiento para actualizar la información del jugador «mínimo cada 12 meses». | OT / CI | Funcional | E |
| RQ-107 | §3.3.2.1 p.31 | «Solo debe permitir una sesión transaccional por usuario y en un solo DCR, no permitirá sesiones simultáneas del mismo usuario.» | CI | Seguridad | E |
| RQ-108 | §3.3.2.1 p.31 | Al comprar, el apostador elige el número o números, o pide que el sistema le asigne uno al azar «a través de un GNA». | CI | Funcional | E |
| RQ-109 | §3.3.2.1 p.31 | Mecanismo para verificar la ubicación de la compra (latitud y longitud). | CI | Funcional | E |
| RQ-110 | §3.3.2.1 p.32 | Mecanismo para verificar la autenticidad de la identidad del jugador al registrarse. | CI | Seguridad | E |
| RQ-111 | §3.3.2.1 p.32 | Cumplir la Ley 527 de 1999 (mensajes de datos, comercio electrónico y firmas digitales). | CI | Administrativo | E |
| RQ-112 | §3.3.2.1 p.32 | Datos de los apostadores conforme a la Ley 1581 de 2012. | OT / CI | Seguridad | E |
| RQ-113 | §3.3.2.1 p.32 | Transmisión «cifrada con una clave no inferior a 2048 bits»; certificado emitido por una autoridad certificadora reconocida por los navegadores comunes. | CI | Seguridad | E |
| RQ-114 | §3.3.2.1 p.32 | Notificar a las autoridades y a los usuarios afectados todo incidente de seguridad o vulneración de datos personales, en los plazos de ley. | OT / CI | Seguridad | E |
| RQ-115 | §3.3.2.1 p.32 | Identificar el lugar de la apuesta con el código de municipio DANE; en rifas nacionales, restringir la venta fuera de Colombia; en rifas de entidades territoriales, restringirla fuera del territorio del acto de autorización. | CI | Funcional | E |
| RQ-116 | §3.3.2.1 p.32 | Mecanismo de confirmación de la apuesta antes del pago. | CI | Funcional | E |
| RQ-117 | §3.3.2.1 p.32 | Disponer medios de pago «como lo son»: a transferencias desde cuentas bancarias; b tarjetas débito o crédito de entidades vigiladas por la Superintendencia Financiera; c otros medios autorizados por la Superintendencia Financiera; d pagos en efectivo. | CI | Funcional | E (¿todos? ver DUDAS) |
| RQ-118 | §3.3.2.1 p.33 | El intermediario de pagos cumple PCI DSS «en su versión más reciente». | CI | Seguridad | E |
| RQ-119 | §3.3.2.1 p.33 | El canal genera y transmite al SGR: a toda la información de la apuesta; b consulta de sorteos y pago de premios; c el número aleatorio de la apuesta automática; d la información de control; e la ubicación geográfica de la transacción. | CI | Datos | E |
| RQ-120 | §3.3.2.1 p.33 | Compras hasta 1 día hábil antes del sorteo «y hasta la hora definida por el gestor»; luego, bloquear ventas y anulaciones en todos los canales; «el gestor deberá enviar por medio de correo electrónico al CNJSA el reporte de la boletería vendida, no vendida y anuladas a más tardar el día hábil anterior al sorteo»; el día del sorteo no se venden boletas; esa información también debe quedar en la plataforma. | G / CI | Funcional / Reportes | E |
| RQ-121 | §3.3.2.1 p.33 | Procedimientos para que los menores no abran cuentas: verificar la edad; «El sistema no debe permitir el registro de personas que no cumplan la mayoría de edad, esto es, 18 años.» | CI | Seguridad | E |
| RQ-122 | §3.3.2.1 p.33 | Solo apuestan las cuentas «habilitadas»; el operador puede definir otros estados (habilitada/activa/suspendida u otros) y restringir la plataforma parcial o totalmente; puede limitar el canal y restringir a quien lo use mal. | CI | Funcional | E |
| RQ-123 | §3.3.2.1 p.34 | Quien provea la conectividad (operador o tercero) permite pruebas de conexión entre el canal de internet y el SGR, con herramientas, entornos y personal. | OT / CI | Infraestructura | E |
| RQ-124 | §3.3.2.1 p.34 | «El SGR no debe permitir el acceso a usuarios no registrados.» | OT / CI | Seguridad | E |
| RQ-125 | §3.3.2.1 p.34 | Capacidad de suspender en cualquier momento las apuestas por internet si se detecta uso no autorizado. | OT / CI | Funcional | E |
| RQ-126 | §3.3.2.2 p.34 | El SGR termina sola la comercialización en la fecha registrada por el gestor; el gestor puede terminarla antes, a mano, si todas las boletas se vendieron o quedaron invalidadas. | OT | Funcional | E |
| RQ-127 | §3.3.2.2 p.34 | Al cerrar, reliquidación automática de DE, GA e impuesto de timbre según las boletas efectivamente vendidas, y cálculo automático del monto a devolver al gestor. | OT | Funcional | E |
| RQ-128 | §3.3.2.2 p.34 | Para la devolución, cargue de los documentos que exija cada autoridad por el submódulo de solicitudes. | OT | Funcional | E |

### 3.3.3 Sorteos

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-129 | §3.3.3.1 p.35 | Sorteo con GNA: autorizada la rifa, el SGR genera un enlace único a una página web pública, dentro del dominio principal del operador, con un botón a registro o ingreso para comprar; el gestor lo usa en sus transmisiones; muestra la visual del sorteo, métricas e información de interés. | OT | Funcional | E |
| RQ-130 | §3.3.3.1 p.35 | El sorteo con GNA se hace en línea y tiempo real en esa página y «el SGR deberá generar de manera automática el número ganador en la fecha y hora autorizada». «El Gestor trasmitirá el sorteo vía streaming en las plataformas de su elección.» | OT / G | Funcional | E |
| RQ-131 | §3.3.3.1 p.35 | La página de sorteo funciona hasta el cierre de la rifa; los resultados quedan en el SGR. | OT | Funcional | E |
| RQ-132 | §3.3.3.1 p.35 | Sorteo contra lotería: el gestor registra en el SGR, a mano e inmediatamente después del sorteo, el resultado ganador. | G | Funcional | E |
| RQ-133 | §3.3.3.1 p.35–36 | Submódulo «Sorteos» para operador, gestor y usuario. Con lotería, el gestor diligencia «Campo 1: Número ganador» y «Campo 2: Link o enlace que redirige a los resultados de la lotería»; con GNA la plataforma los genera y registra sola. | OT / G | Funcional | E |
| RQ-134 | §3.3.3.1 p.36 | Si el número ganador es de una boleta no vendida, la plataforma marca el sorteo como «próximo a reprogramar» y el gestor inicia la solicitud de reprogramación. | OT / G | Funcional | E |
| RQ-135 | §3.3.3.1 p.36 | El usuario ve el número ganador y el enlace a la lotería, su histórico de resultados en su dashboard, y botones a las plataformas de streaming que elija el gestor. | CI | Funcional | E |

### 3.3.4 Verificación del ganador y entrega

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-136 | §3.3.4 p.36 | El SGR valida automáticamente si el número ganador está entre las boletas VENDIDAS (con GNA, solo; con lotería, después de que el gestor ingresa el resultado). | OT | Funcional | E |
| RQ-137 | §3.3.4 p.37 | Con ganador, el SGR inicia solo el plazo de reclamo («1 año contado a partir de la fecha de realización del sorteo») y marca el plan de premios «pendiente por reclamar». | OT | Funcional | E |
| RQ-138 | §3.3.4 p.37 | Venta por internet (boleta nominal): correo al jugador y al gestor avisando del ganador y envío al ganador de un código único de verificación para reclamar. Venta por terminal o anónima (al portador): correo solo al gestor. | OT / CI | Funcional | E |
| RQ-139 | §3.3.4 p.37 | Si el ganador reclama, el gestor carga en la plataforma los documentos de identidad que aporte. | OT / G | Funcional | E |
| RQ-140 | §3.3.4 p.37 | Vencido el plazo sin reclamo, el SGR marca el plan de premios «prescrito» y el gestor transfiere los recursos a la salud. | OT / G | Funcional | E |
| RQ-141 | §3.3.4 p.37 | Sin ganador, el gestor pide a la autoridad una nueva fecha, hasta que el premio quede en poder del público, con los soportes del art. 2.7.3.8 incisos 2 y 3; «En ningún caso después de cerrada la rifa, se podrá habilitar nuevamente la comercialización». | OT / G | Funcional | E |
| RQ-142 | §3.3.4 p.37–38 | Boleta física al portador: antes de entregar, el gestor verifica la fecha del sorteo, el resultado y el «código hash del boleto». | G | Funcional | E (solo físico) |
| RQ-143 | §3.3.4 p.38 | Venta por internet: el SGR valida automáticamente la identidad del ganador con sus datos de registro y le envía un código único de verificación, activo hasta un año desde el sorteo, que el ganador entrega al gestor al reclamar. | OT / CI | Funcional | E |
| RQ-144 | §3.3.4.1 p.38 | El gestor presenta a la autoridad, a través del operador, dentro de los 5 días hábiles siguientes a la entrega, la declaración jurada ante notario de los ganadores (concesionarios de apuestas permanentes o de lotería: acta firmada y certificación del revisor fiscal). Sin ella no puede tramitar nuevas rifas. | G | Administrativo | E |
| RQ-145 | §3.3.4.1 p.38 | Al registrar la entrega, el SGR inicia solo el plazo de 5 días hábiles para que el gestor cargue los soportes. | OT | Funcional | E |
| RQ-146 | §3.3.4.1 p.38 | «El SGR deberá permitir que los documentos relacionados sean cargados exclusivamente en formato PDF.» | OT | Funcional | E |

## 4. Desarrollo del SGR (p. 39–40)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-147 | §4 p.39 | Identificar y automatizar los procesos manuales automatizables; cumplir los estándares regulatorios y de seguridad. | OT | Administrativo | E |
| RQ-148 | §4 p.39 | Arquitectura flexible y escalable; módulos independientes bien integrados; autenticación robusta y encriptación avanzada; interfaz intuitiva y accesible para todos los actores. | OT | Infraestructura | E |
| RQ-149 | §4 p.39 | Fase de preproducción con datos reales: simulación de transacciones masivas, interoperabilidad con plataformas externas y auditorías de seguridad. | OT | Certificación | E |
| RQ-150 | §4 p.39 | Capacitar a las autoridades competentes. | OT | Administrativo | E |
| RQ-151 | §4 p.39 | Pruebas unitarias, de integración, de carga y de seguridad antes de producción; monitoreo en tiempo real en producción. | OT | Administrativo | E |
| RQ-152 | §4 p.39–40 | Actualización periódica; ingeniería de detalle con las autoridades en pruebas, preproducción y producción. | OT | Administrativo | E |

## 5. Hardware y software para las autoridades; terminales y dispositivos (p. 40–42)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-153 | §5 p.40 | El hardware y software de control y auditoría de las autoridades y del CNJSA lo dispone el operador, que paga soporte y mantenimiento durante la concesión y dos años más. | OT | Administrativo | E |
| RQ-154 | §5.1 p.40 | Las TDV transmiten al SGR la apuesta, la información de control y la ubicación (código DANE de departamento y municipio, latitud y longitud). | OT · TDV | Datos | E |
| RQ-155 | §5.1 p.40 | Pruebas de conexión entre las TDV y el SGR. | OT · TDV | Infraestructura | E |
| RQ-156 | §5.1 p.41 | El software de administración de las TDV no permite usuarios no registrados en el SGR. | OT · TDV | Seguridad | E |
| RQ-157 | §5.1 p.41 | Suspender las ventas de una TDV por uso no autorizado sin afectar las demás. | OT · TDV | Funcional | E |
| RQ-158 | §5.1 p.41 | TDV fijas: sitio seguro con acceso controlado; ID única en el SCJ; acceso con contraseña u otro mecanismo; cables no accesibles al público; puertos etiquetados en área segura; interfaz de comunicaciones en sitio seguro. | OT · TDV | Seguridad | E |
| RQ-159 | §5.1 p.41–42 | TDV móviles: asociadas a un punto de venta con código DANE en cada transacción y latitud y longitud de cada venta; acceso restringido y registrado en logs enviados al SCJ; ID única en el SGR; transmisión cifrada con validación; modelo de seguridad presentado al laboratorio. | OT · TDV | Seguridad | E |
| RQ-160 | §5.2 p.42 | Identificación lógica única de cada TDV que diga si es fija o móvil, su punto de venta y el municipio DANE. | OT · TDV | Datos | E |
| RQ-161 | §5.2.1 p.42 | Las TDV imprimen la boleta con la información del num. 4 del art. 2.7.3.6. «La información de cada uno de los tiquetes o boletas deberá conservarse en el SGR por el mismo tiempo de la concesión del contrato y (2) dos años más.» | OT | Datos | E |
| RQ-162 | §5.2.2 p.42 | Identificar la dirección IP del dispositivo del jugador y, «en la medida que técnicamente sea posible», el tipo de dispositivo, su versión y su sistema operativo. | CI | Datos | E |
| RQ-163 | §5.2.2 p.42 | El dispositivo solo sirve para la interacción del jugador con la presentación web; toda transacción se registra en la base del SGR asociada al jugador autenticado; los registros permiten saber qué transacciones se hicieron desde cada dispositivo. | CI | Datos | E |

## 6. Venta de boletas (p. 43–45)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-164 | §6 p.43 | Las boletas se venden de manera física por terminal electrónica o por internet. | OT | Funcional | D |
| RQ-165 | §6.1 p.43 | Mecanismos para que el apostador elija entre distintos medios de pago electrónicos. | CI | Funcional | E |
| RQ-166 | §6.1 p.43–45 | Tiquete electrónico como comprobante, enviado al correo registrado, con como mínimo: fecha de venta (dd/mm/aaaa); hora de venta (hh:mm:ss); código hash de seguridad de la venta; identificación única de la terminal (si aplica); número consecutivo de la boleta; valor de venta al público; lugar, fecha y hora del sorteo; tipo de sorteo (GNA o premio mayor de una lotería tradicional); nombre de la lotería (si aplica); caducidad del premio; número y fecha del acto administrativo; valor de los bienes en pesos; responsable (gestor): nombre, domicilio, identificación y firma; nombre de la rifa; si el premio es al portador; apuesta individual (cifra elegida); valor de la apuesta individual; ubicación de la venta (código DANE del municipio; por internet, «el municipio donde se encuentra localizada la IP del DCR»); medio de pago (EF efectivo en puntos físicos; BC cuentas bancarias; CR tarjeta de crédito; IN instrumento de entidad vigilada por la Superfinanciera; GI transferencia de giro; PR tarjeta prepago recargable; OT otro); estado de la boleta (A, D, R 10 min, V, N, G). | CI | Datos | E |

## 7. Blockchain para la emisión de boletos (p. 45–50)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-167 | §7 p.45 | «Para la emisión de los boletos en los diferentes canales se requiere de usar la tecnología Blockchain para el blindaje de la integridad de los mismos.» OpenTimestamps (anclado en Bitcoin) se da como ejemplo: «podemos mencionar a OpenTimestamps». | OT | Seguridad | E·ej |
| RQ-168 | §7.1.2–7.1.3 p.47 | El sistema envía el boleto a un web service por HTTPS. | OT | Seguridad | E |
| RQ-169 | §7.1.4 p.48 | El blindaje «se debe hacer mediante un Web Service en la Nube» que genera el hash SHA-256 del boleto y lo envía a la blockchain. | OT | Seguridad | E |
| RQ-170 | §7.1.5 p.48 | La confirmación en blockchain no debe demorar el flujo; mientras tanto el boleto sigue funcional y verificable. | OT | Funcional | E |
| RQ-171 | §7.1.6 p.48 | El boleto blindado vuelve al SGR con un código QR que muestra toda la información de §6.1 y la de blockchain: código hash, número del bloque, enlace o URL del dato en blockchain, fecha y hora y confirmación de la transacción. | OT / CI | Datos | E |
| RQ-172 | §7.1.7 p.48–49 | Módulo de gestión en línea para operadores o usuarios autorizados: consultar, verificar y gestionar los boletos blindados. | OT | Funcional | E |
| RQ-173 | §7.2 p.49–50 | Verificación en línea por cualquier persona, de tres formas: digitando el código único alfanumérico del boleto, escaneando el QR, o cargando o arrastrando el boleto en PDF. Cada verificación muestra la información de §6.1 y la de blockchain, y valida la información del comprador y del vendedor. | OT / CI | Funcional | E |
| RQ-174 | §8.2 p.55 | «Cada boleto tendrá un identificador único (Código Hash) que se puede rastrear a lo largo de su ciclo de vida.» | OT | Datos | E |

## 8. Generador de números aleatorios (p. 50–56)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-175 | §8 p.51 | El GNA genera al azar la combinación en las apuestas automáticas y permite que el apostador elija la suya entre los números posibles. | OT | Funcional | E |
| RQ-176 | §8 p.51 | Números estadísticamente independientes, impredecibles y validados con pruebas estadísticas reconocidas («e.g., Chi-cuadrado, Kolmogorov-Smirnov, Entropía»). | OT | Certificación | E·ej |
| RQ-177 | §8 p.51 | GNA integrado sin interrupciones con el software central y disponible de forma continua para emitir tiquetes y sortear en tiempo real. | OT | Infraestructura | E |
| RQ-178 | §8.1 p.51; §8.2 p.54 | «El Generador de Números Aleatorios - GNA, será implementado mediante contrato inteligente usando Chainlink VRF (Verifiable Random Function) en Blockchain.» | OT | Funcional | E |
| RQ-179 | §8.1 p.51–52 | «Se establece la obligatoriedad de auditorías de seguridad» del contrato inteligente por firmas reconocidas en blockchain; sin certificación de al menos una firma el contrato «será considerado inválido»; el informe incluye revisión del código, vulnerabilidades críticas, altas, medias y bajas, correcciones y certificación de estándares; con vulnerabilidades críticas o altas no se despliega hasta mitigarlas. | OT | Certificación | E |
| RQ-180 | §8.1 p.52 | El operador entrega toda la información del contrato (documentación, manuales, diagramas, accesos, esquemas, arquitectura) y paga la auditoría y las pruebas. | OT | Administrativo | E |
| RQ-181 | §8.1 p.52 | El operador consigue los GNA; las TDV que lo usen deben estar avaladas por el laboratorio; disponibles para emitir y sortear. | OT | Certificación | E |
| RQ-182 | §8.1 p.52 | «se debe implementar el uso de oráculos» para obtener la aleatoriedad de fuentes externas, verificable. | OT | Funcional | E |
| RQ-183 | §8.2 p.54 | Desplegar el contrato en «una blockchain pública que soporte más de 80 mil transacciones por segundo»; guardar su dirección y su ABI; integrar el SCJ con el contrato. | OT | Infraestructura | E |
| RQ-184 | §8.2 p.54–55 | Interfaz pública, intuitiva y accesible para verificar resultados que muestre: hash de la transacción; fecha y hora; enlace directo al explorador de bloques; número aleatorio generado. | OT | Funcional | E |

## 9. Comunicaciones (p. 56–57)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-185 | §9 p.56 | Puede usarse cualquier sistema de comunicación que garantice la integridad entre el SCJ y los dispositivos; las autoridades pueden fijar condiciones adicionales. | OT | Infraestructura | D |
| RQ-186 | §9.1 p.56 | Red segura que conecte todos los componentes y TDV, con conexión segura a internet y a las nubes. | OT | Infraestructura | E |
| RQ-187 | §9.1 p.56 | Entregar a Coljuegos, para aprobación, el diagrama de red, la topología física y lógica, capacidades y estructura; todo cambio de la red se informa a Coljuegos para aprobación. | OT | Administrativo | E |
| RQ-188 | §9.1 p.56 | Red ampliable, multitecnología y con rutas alternas para TDV, internet, respaldo y réplica. | OT | Infraestructura | E |
| RQ-189 | §9.1 p.56 | Transmitir transacciones simultáneas desde múltiples puntos sin degradar el tiempo de respuesta hasta la generación de la boleta. | OT | Infraestructura | E |
| RQ-190 | §9.1 p.57 | Entregar al SCJ los logs de toda la arquitectura de telecomunicaciones en un módulo de diagnóstico con opciones de solución. | OT | Funcional | E |
| RQ-191 | §9.2 p.57 | Protocolo con detección de errores y recuperación que impida acceso, interceptación o alteración (guía IEEE 802 e ISO 27001); toda comunicación crítica con detección y corrección de errores «para asegurar una precisión del 100 %» y con cifrado. | OT / CI | Seguridad | E |
| RQ-192 | §9.3 p.57 | Si se cae la comunicación con el SCJ, no se acepta ninguna apuesta que no se valide en línea con el SGR; lo registrado después en la TDV es inválido hasta que vuelva la conexión. | OT / CI | Funcional | E |

## 10. Protección de datos personales (p. 58–59)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-193 | §10 p.58 | El operador tecnológico es responsable del tratamiento de los datos personales. | OT | Administrativo | E |
| RQ-194 | §10 p.58 | Informar de manera previa al titular el uso de sus datos y pedirle en la plataforma su «consentimiento previo, expreso e informado». | OT / CI | Seguridad | E |
| RQ-195 | §10 p.58 | Política de tratamiento visible en la plataforma o con enlace; autorización formal al registrar la cuenta; informar cualquier cambio antes de implementarlo, «requiriendo la aceptación del usuario». | OT / CI | Seguridad | E |
| RQ-196 | §10 p.58 | Recursos para proteger registros y bases contra adulteración, pérdida, consulta, uso o acceso no autorizado. | OT | Seguridad | E |
| RQ-197 | §10 p.59 | Cumplir las leyes 1266 de 2008 (hábeas data), 1480 de 2011 (estatuto del consumidor), 1581 de 2012 y la guía de responsabilidad demostrada de la SIC. | OT | Administrativo | E |
| RQ-198 | §10 p.59 | Evaluaciones de impacto de protección de datos permanentes y documentadas (factores, análisis, conclusiones y medidas); privacidad por diseño y por defecto. | OT | Administrativo | E |

## 11. Requisitos tecnológicos del SGR: reloj y base de datos (p. 59–63)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-199 | §11.1 p.59 | Reloj en hora local; SGR compatible con el reloj del sistema operativo; servidores y TDV sincronizados con la hora oficial del Instituto Nacional de Metrología (INM). | OT | Infraestructura | E |
| RQ-200 | §11.2 p.59 | Base de producción que guarda en línea y tiempo real control, resultados y transacciones; transacciones ACID. | OT | Datos | E |
| RQ-201 | §11.2 p.59–60 | Mantenimiento automático, copias, logs de transacciones, control de acceso a las tablas y niveles de privilegio; respaldos siempre disponibles y actualizados; históricos accesibles a la autoridad o al interventor. | OT | Infraestructura | E |
| RQ-202 | §11.2.1 p.60 | Mecanismos de verificación y control para auditoría continua que eviten la modificación directa o indirecta de la base; control permanente del acceso del personal. | OT | Seguridad | E |
| RQ-203 | §11.2.1 p.60 | Autoridades y CNJSA con acceso de consulta al SGR y a la réplica: extraer muestras, revisar logs de auditoría; acceso «solo a nivel de consulta», sin riesgo para las ventas. | OT | Seguridad | E |
| RQ-204 | §11.2.2(a) p.60 | Información del operador: NIT del operador tecnológico; número de contrato; fecha de inicio del contrato; fecha final del contrato. | OT | Datos | E |
| RQ-205 | §11.2.2(b) p.60–61 | Punto de venta (TDV): código único; nombre; dirección; barrio (opcional); municipio (código DANE). | OT · TDV | Datos | E |
| RQ-206 | §11.2.2(c) p.61 | Terminal de venta: tipo (fijo, móvil); identificación única; latitud; longitud; municipio (código DANE); punto de venta asociado. | OT · TDV | Datos | E |
| RQ-207 | §11.2.2(d) p.61 | Jugador: tipo de identificación; número; primer nombre; segundo nombre (opcional); primer apellido; segundo apellido (opcional); género; fecha de nacimiento; lugar de nacimiento; fecha de expedición del documento; lugar de expedición; fecha de vencimiento de la cédula de extranjería (si aplica); correo; teléfono móvil; georreferenciación latitud; georreferenciación longitud; municipio (código DANE). | OT / CI | Datos | E |
| RQ-208 | §11.2.2 p.61–62 | Información de control (eventos de TDV, internet o del SCJ, como la desconexión de una TDV): fecha y hora; identificación de la TDV o del jugador; código exclusivo del evento; texto breve; otra información acordada. | OT / CI | Datos | E |
| RQ-209 | §11.2.2 p.62 | Transacciones identificables: cada apuesta, acumulado por municipio, tablas de pago y porcentaje de retorno de cada sorteo; contadores de sorteos realizados. | OT | Datos | E |
| RQ-210 | §11.2.2 p.62–63 | Información de auditoría (apuestas, anulaciones, resultados y pagos de premios), con: tabla de fecha, hora y tramas transmitidas diariamente a la réplica; registros de cualquier intento de modificación; registros de las operaciones en la base hechos automáticamente por el motor. | OT | Datos | E |
| RQ-211 | §11.2.2 p.63 | El software de administración y configuración del SGR no permite usuarios no registrados (guía ISO 27001). | OT | Seguridad | E |

## 12. Seguridad (p. 63–70)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-212 | §12 p.63–64 | Mínimos (guía ISO 27001): transmisión que garantice la privacidad; un módulo de auditoría; efectividad, eficiencia, confidencialidad, integridad, disponibilidad y cumplimiento de la información entre TDV, DCR y SGR. | OT | Seguridad | E |
| RQ-213 | §12 p.64; §13 p.70 | Conservar eventos de control, resultados y apuestas (y la base segura y los registros del operador) durante la vigencia del contrato más dos años, con protección y respaldo. | OT | Datos | E |
| RQ-214 | §12 p.64 | Funciones de auditoría y trazabilidad en el motor de base de datos que identifiquen e individualicen todos los movimientos. | OT | Seguridad | E |
| RQ-215 | §12 p.64; §12.2 p.66; §12.8 p.70 | No modificar la información que llega de la TDV o del DCR (ni contadores), con trazabilidad de todo intento; tras un número fijo de ingresos fallidos, notificar al administrador y bloquear al usuario de la TDV o al jugador. | OT / CI | Seguridad | E |
| RQ-216 | §12 p.64 | Proteger la integridad de los datos ante fallas; registros de auditoría y bases protegidos; seguridad física y lógica contra accesos no autorizados. | OT | Seguridad | E |
| RQ-217 | §12 p.64 | Proteger las claves de sistemas, bases, sistemas operativos y jugadores; «evitar el uso de claves compartidas, genéricas o para grupos»; identificación y autenticación única y personalizada. | OT / CI | Seguridad | E |
| RQ-218 | §12 p.64 | Discos con RAID o réplica entre discos, con soporte abierto para copias y restauración. | OT | Infraestructura | E |
| RQ-219 | §12 p.64 | Copia de seguridad «al menos una vez todos los días»; poder restaurar de forma segura «la información de 5 años atrás». | OT | Infraestructura | E |
| RQ-220 | §12 p.64 | Informar a las autoridades el manejo y la seguridad de los medios de almacenamiento. | OT | Administrativo | E |
| RQ-221 | §12 p.64–65 | Ante falla catastrófica, recargar la base desde la última copia viable con eventos significativos, auditoría y configuración (juego, cuentas de seguridad). | OT | Infraestructura | E |
| RQ-222 | §12.1 p.65 | Sin acceso de usuarios no registrados; registros de acceso y de modificación en la auditoría; protección física y lógica contra intrusiones, con registro. | OT | Seguridad | E |
| RQ-223 | §12.1 p.65 | El menú de configuración o instalación del SGR solo para personal autorizado, con acceso seguro. | OT | Seguridad | E |
| RQ-224 | §12.1 p.65 | «No debe haber medios disponibles para que un Operador tecnológico lleve a cabo una programación en el servidor que permita modificar la base de datos de resultados de los eventos y las transacciones generadas en los TDV o los DCR». | OT | Seguridad | E |
| RQ-225 | §12.1 p.65 | Protección contra copias del software de servidores o TDV, con documentación completa del método y verificación individual de cada dispositivo. | OT | Seguridad | E |
| RQ-226 | §12.2 p.66 | Estructura jerárquica en la que usuario y contraseña definen el acceso a programas y opciones de menú. | OT | Seguridad | E |
| RQ-227 | §12.2 p.66 | «Se puede fortalecer la seguridad del acceso remoto» con un elemento físico y firma digital (verificación en 2 pasos). | OT | Seguridad | Rec |
| RQ-228 | §12.2 p.66 | Protocolo de acceso físico y lógico con procedimientos, lista de personas autorizadas y operaciones que pueden hacer. | OT | Administrativo | E |
| RQ-229 | §12.2 p.66 | Conservar el registro de accesos al SGR y a la réplica durante el contrato y dos años más. | OT | Datos | E |
| RQ-230 | §12.2 p.66 | SGR y réplica accesibles solo por personas designadas y, en inspección, por la autoridad; medidas que impidan y detecten accesos no autorizados. | OT | Seguridad | E |
| RQ-231 | §12.2 p.66 | Pruebas de vulnerabilidad mínimo una vez al año, documentadas, con plan de mitigación, informadas a las autoridades. | OT | Seguridad | E |
| RQ-232 | §12.2 p.66 | Seguridad en la definición de roles y perfiles; gestión, registro y seguimiento del acceso de usuarios; control de acceso a redes, sistema operativo y aplicaciones; seguridad en desarrollo y mantenimiento. | OT | Seguridad | E |
| RQ-233 | §12.3 p.67 | Toda comunicación entre componentes del SCJ, incluido el acceso remoto, pasa por al menos un firewall a nivel de aplicación, también por la ruta alterna. | OT | Seguridad | E |
| RQ-234 | §12.3 p.67 | El firewall registra cambios de configuración, intentos de conexión exitosos y fallidos, IP de origen y destino y puerto; si su registro se llena, «debe desactivar todas las comunicaciones y generar un evento de error»; disponible para la autoridad. | OT | Seguridad | E |
| RQ-235 | §12.4 p.67 | Acceso remoto con firewall, VPN, usuario y contraseña; por internet con SSL estándar y navegador. | OT | Seguridad | E |
| RQ-236 | §12.4 p.67–68 | Registro de la actividad remota (usuario, fecha y hora, duración, actividad, áreas y cambios); sin funciones administrativas, base de datos ni sistema operativo sin autorización; «No se deben realizar sesiones remotas sin que se genera la grabación de esta»; filtro de red si el acceso remoto a la base es constante; el fabricante entra autorizado, grabado y por medio seguro; registros disponibles para la autoridad. | OT | Seguridad | E |
| RQ-237 | §12.5 p.68 | El SGR no permite alterar información de control ni transacciones; si se altera, registro automático con: dato alterado; valor previo; valor posterior; hora y fecha; usuario activo que lo hizo. | OT | Seguridad | E |
| RQ-238 | §12.6 p.69 | SGR, validación de apuestas, GNA y capa media «podrán estar en nubes públicas»; conexiones seguras para control en tiempo real; inspecciones presenciales. | OT | Infraestructura | E |
| RQ-239 | §12.6 p.69 | El operador mantiene una VPN para que las autoridades accedan al SGR y a su respaldo con actualización en línea. | OT | Infraestructura | E |
| RQ-240 | §12.7 p.69 | Copias redundantes de cada archivo de registro y de cada base, con soporte abierto para copia y recuperación. | OT | Infraestructura | E |
| RQ-241 | §12.8 p.70 | Recuperación desde copias «en un plazo no mayor a doce (12) horas»; «Se recomienda» incluir auditoría, información administrativa, de control y financiera. | OT | Infraestructura | E (contenido: Rec) |

## 13. Registro, trazabilidad y continuidad (p. 70–71)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-242 | §13 p.70 | Trazabilidad de todas las operaciones de juego y transacciones económicas que permita «la reconstrucción fiel de los sorteos y las transacciones realizadas: apuestas realizadas, ganadoras, pagadas, no pagadas y anuladas». | OT | Datos | E |
| RQ-243 | §13 p.70 | Base segura con los datos de control de la autoridad, un registro de eventos que incluya al menos «las interrupciones del servicio o inhabilitación de juegos», y los demás datos que se pidan. | OT | Datos | E |
| RQ-244 | §13.1 p.71 | DRP con recuperación en máximo 12 horas; disponibilidad del 99,982 % (1,57 horas de indisponibilidad al año); el DRP y los resultados de sus pruebas se presentan a Coljuegos para aprobación. | OT | Infraestructura | E |
| RQ-245 | §13.1 p.71 | «el sistema central de juego y el respaldo deben estar en al menos 2 zonas diferentes de la nube pública». | OT | Infraestructura | E |
| RQ-246 | §13.1 p.71 | Plan de contingencia con medidas técnicas, humanas y organizativas; informar a los clientes las políticas de interrupción y tratarlos con justicia; no perder nunca datos o transacciones; Coljuegos puede exigir medidas adicionales. | OT | Administrativo | E |
| RQ-247 | §13.1 p.71 | Al menos un simulacro al año del plan de contingencia, avalado por Coljuegos o el interventor. | OT | Administrativo | E |

## 14. Aspectos administrativos (p. 72)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-248 | §14 p.72 | Procesos implementados (guía «ISO/IEC 9001»): administración de niveles y continuidad del servicio; de servicios de terceros; de desempeño y capacidad; de la seguridad; educación y entrenamiento a usuarios; configuración; problemas; datos; ambiente físico; operaciones; procedimientos cuando se evidencie alteración o manipulación de máquinas o información. | OT | Administrativo | E |

## 15. Información almacenada en el SGR y la réplica (p. 72–84)

Todos los campos de las tablas 15.2.x son «de obligatorio diligenciamiento» (p. 73). Los nombres van tal cual.

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-249 | §15 p.72 | Coljuegos puede pedir modificar, agregar o eliminar campos de las tablas de la réplica; su actualización es independiente de otros informes. | OT | Administrativo | D |
| RQ-250 | §15.2 p.73 | El operador define la estructura de tablas de la réplica «agregando como mínimo, las tablas y campos estipulados en el diseño de referencia del modelo de datos»; «Todos los campos descritos a continuación son de obligatorio diligenciamiento». | OT | Datos | E |
| RQ-251 | §15.2.1 p.73 | Operador: `nit_operador`; `numero_contrato` (si aplica); `acto_administrativo` (número de la resolución de autorización); `fecha_inicio_contrato` (si aplica); `fecha_fin_contrato` (si aplica). | OT | Datos | E |
| RQ-252 | §15.2.2 p.74 | Punto de venta («No aplica para internet»): `id`; `cod_tdv`; `nombre`; `dirección`; `barrio` (opcional); `cod_municipio` (DIVIPOLA); `created_at`; `updated_at`. | OT · TDV | Datos | E |
| RQ-253 | §15.2.3 p.74 | Terminal de venta: `id`; `cod_tdv`; `georef_latitud`; `georef_longitud` (si es móvil, ubicación del vendedor o usuario); `estado_tdv` (Activa, Inactiva); `tipo` (Fijo, Móvil); `id_punto_de_venta`; `cod_municipio`; `nit_propietario`; `propietario_tdv`; `created_at`; `updated_at`. | OT · TDV | Datos | E |
| RQ-254 | §15.2.4 p.75–76 | Jugador («Aplica para Internet»): `id`; `tipo_documento` (cédula de ciudadanía; cédula de extranjería vigente; pasaporte; Permiso Especial de Permanencia PEP; PEPFF; NIT; demás autorizados); `documento`; `fecha_expedicion` (anterior a la creación del usuario); `lugar_expedicion` (municipio DIVIPOLA); `fecha_expiracion` (CE, PPT y PEP); `primer_nombre`; `segundo_nombre`; `primer_apellido`; `segundo_apellido`; `telefono`; `dirección_de_residencia`; `genero` (el del documento); `fecha_nacimiento`; `lugar_nacimiento` (DIVIPOLA); `correo`; `cod_departamento` (DIVIPOLA); `cod_ciudad` (DIVIPOLA); `password` («Contraseña encriptada del usuario»); `ruta_certificado_representacion_legal` (si aplica); `estado` (A: Activo, I: Inactivo); `id_grupos_usuarios`; `created_at`; `updated_at`; `deleted_at`. | OT / CI | Datos | E |
| RQ-255 | §15.2.5 p.76 | Eventos por usuario: `id`; `id_usuario`; `cod_evento` (cambio de estado, etc.); `descripcion`; `created_at`; `updated_at`. | OT / CI | Datos | E |
| RQ-256 | §15.2.6 p.76–77 | Venta (apuestas): `id`; `id_usuario` (FK `scj_usuarios`); `id_rifa` (FK `scj_rifas`); `id_transaccion` (FK `scj_transacciones`); `id_boleto` (FK `scj_boletos`); `valor_boleta_con_iva`; `valor_boleta_sin_iva`; `Valor_iva`; `created_at`. | OT / CI | Datos | E |
| RQ-257 | §15.2.7 p.77 | Medios de pago: `id`; `Nombre`; `corto` (EF, BC, CR, IN, GI, PR, OT); `estado` (activo, inactivo); `created_at`; `updated_at`. | OT | Datos | E |
| RQ-258 | §15.2.8 p.77–79 | Sorteos (la rifa): `id`; `id_usuario` (responsable); `nombre_rifa`; `numero_acto_administrativo`; `ruta_acto_administrativo`; `fecha_acto_administrativo`; `hora_acto_administrativo`; `cc_representante_legal`; `certificado_existencia_representacion_legal`; `tipo_de_sorteo` (GNA o Lotería); `loteria_del_sorteo`; `lugar_sorteo`; `fecha_hora_apertura`; `fecha_hora_cierre`; `fecha_hora_rifa`; `estado` (activa, cerrada, etc.); `valor_boleta_con_iva`; `valor_boleta_sin_iva`; `cantidad_boletas`; `hash_transaccion_blockchain_sorteo`; `created_at`; `updated_at`; `deleted_at`. | OT | Datos | E |
| RQ-259 | §15.2.9 p.79 | Boletos: `id`; `numero_apuesta`; `código_hash` (único); `estado` («vendido, reservado, no vendido, anulado, ganador, etc.»); `id_blockchain_boleto` (de `scj_blockchain_boleto`); `metadatos_adicionales`; `hash_boleto`; `created_at`; `updated_at`. | OT / CI | Datos | E |
| RQ-260 | §15.2.10 p.79–80 | Boletos por rifa: `id`; `id_rifa`; `id_boleto`; `created_at`; `updated_at`. | OT | Datos | E |
| RQ-261 | §15.2.11 p.80 | Boletos en blockchain: `id`; `id_blockchain`; `fecha_firma_blockchain`; `registro_anchor`; `id_anchor`; `estado_anchor`; `ruta_pdf` (si aplica); `hash_pdf`; `altura_block`; `ruta_ots` (si aplica); `hash_ots`; `firma`; `created_at`; `updated_at`. | OT | Datos | E |
| RQ-262 | §15.2.12 p.80–81 | Ganadores por rifa: `id`; `id_rifa`; `id_boleto`; `combinacion_ganadora`; `Id_usuario`; `id_transaccion_blockchain`; `id_premio`; `estado` (de la entrega del premio); `fecha_entrega`; `created_at`; `updated_at`. | OT | Datos | E |
| RQ-263 | §15.2.13 p.81 | Transacciones: `id`; `fecha_pago`; `hora_pago`; `codigo_unico`; `id_tdv`; `valor_total_transaccion_con_iva`; `valor_total_transaccion_sin_iva`; `id_medio_pago`; `tipo_transaccion`; `estado` (pendiente, completada, etc.); `cod_municipio` (DIVIPOLA, donde está el usuario al comprar); `created_at`; `updated_at`. | OT / CI | Datos | E |
| RQ-264 | §15.2.14 p.81 | Derechos de explotación: `id`; `id_entidad_territorial`; `id_transaccion`; `valor_total_pagado` (sin IVA); `created_at`; `updated_at`. | OT | Datos | E |
| RQ-265 | §15.2.15 p.82 | Entidades territoriales: `id`; `nombre`; `cuenta_bancaria`; `tipo_cuenta`; `entidad_bancaria`; `estado`; `created_at`; `updated_at`. | OT | Datos | E |
| RQ-266 | §15.2.16 p.82 | Premios: `id`; `id_rifa`; `nombre`; `descripcion`; `adjuntos`; `orden` (1, 2, 3…); `valor_premio` (pesos); `Fecha_caducidad`; `created_at`; `updated_at`. (La tabla trae por error, al inicio, tres filas de la de entidades territoriales: ver DUDAS.) | OT | Datos | E |
| RQ-267 | §15.2.17 p.82–83 | Datos para el reporte diario y mensual «Resultados totales por sorteo»: número de sorteo (consecutivo); número de tiquetes válidos; número de tiquetes anulados; cantidad de ganadores; total premio ganadores (bruto, sin retenciones). | OT | Reportes | E |
| RQ-268 | §15.2.18 p.83 | Datos para el reporte diario y mensual «Ingresos terminal de venta»: identificación única de la terminal; código del punto de venta; código del sorteo; ventas totales sin IVA del sorteo 1; valor total de premios pagados del sorteo 1 (bruto); cantidad de premios pagados del sorteo 1. | OT · TDV | Reportes | E |
| RQ-269 | §15.2.19 p.83–84 | Datos para el reporte diario y mensual «Premios por tiquete»: número de sorteo; código hash de seguridad de la venta; fecha de venta del tiquete; combinación ganadora; valor del premio; estado del premio (Pagado, Por pagar, Prescrito); fecha de pago del premio. | OT | Reportes | E |

## 16. Consulta para las autoridades y el CNJSA (p. 84–91)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-270 | §16.1 p.84 | «Generador de reportes» de usuario final para las autoridades, conectado en línea y tiempo real a la réplica del TIER III, con un usuario de consulta sobre la información de §15.2. | OT | Reportes | E |
| RQ-271 | §16.1 p.85 | Permite elegir uno o varios datos de una o varias tablas y exportar «en un archivo plano delimitado por comas y/o PDF». | OT | Reportes | E |
| RQ-272 | §16.1 p.85 | Entregar el procedimiento para pedir el usuario de consulta y el manual del generador; el usuario solo consulta lo de §15.2, con ciclo de vida y custodia de credenciales controlados. | OT | Administrativo | E |
| RQ-273 | §16.1 p.85 | El generador opera indistintamente sobre el SGR o la réplica, a elección de la entidad y de forma sencilla. | OT | Reportes | E |
| RQ-274 | §16.1.1 p.85–86 | Reportes financieros con trazabilidad de cada transacción; liquidación con «modelos de recaudo referenciado», identificación automática y registro inmediato de cada transacción; monitoreo de pagos y reportes en tiempo real; alta disponibilidad y seguridad. | OT | Reportes | E |
| RQ-275 | §16.2 p.86 | «Tableros de control» con estadísticas de ventas, apuestas, número de ganadores, premios, DE y GA por sorteo, con fechas de corte desde el inicio del acto de autorización hasta el mes anterior; consultan en línea la réplica. | OT | Reportes | E |
| RQ-276 | §16.2 p.86 | Procedimiento para pedir el usuario del tablero (cómo y quién) y manual; ese usuario solo accede al tablero; el tablero opera sobre el SGR o la réplica; «Permitir exportar los datos en Excel»; tableros según las especificaciones de las autoridades. | OT | Reportes | E |
| RQ-277 | §16.2.1 p.87 | Filtros por botones: combinación ganadora; año, trimestre, mes, día, año-mes; periodicidad gráfica; ubicación geográfica (TDV, ventas, usuarios, premios entregados, entre otros); puntos de venta; tipo de tiquete (físico o electrónico); sorteos; número de contrato; autoridades competentes. | OT | Reportes | E |
| RQ-278 | §16.2.1 p.87–88 | Botón 1 «Ventas Netas (En millones)»: gráfica según la periodicidad elegida y tabla en valores completos y en millones: TOTAL PERÍODO, PROMEDIO TRIMESTRAL, PROMEDIO MENSUAL y PROMEDIO DÍAS CON SORTEOS. | OT | Reportes | E |
| RQ-279 | §16.2.1 p.89–90 | Botón 2 «Apuestas, ganadores y premios»: gráficas (trimestral y mensual) de cantidad de ganadores, valor de los premios y por tipo de apuesta; tabla en valores completos y en millones de apuestas, ganadores y premios por período y promedios trimestral, mensual y de días con sorteos. | OT | Reportes | E |
| RQ-280 | §16.2.1 p.90–91 | Botón 3 «Derechos de explotación y Gastos de administración»: gráficas (trimestral y mensual) de total de ventas y de DE + GA; tabla de D.E., G.A. y D.E. + G.A. por total del período y promedios trimestral, mensual y de días con sorteos. | OT | Reportes | E |

## 17. Certificación (p. 91–92)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-281 | §17 p.91 | Quien quiera acreditarse como operador tecnológico somete su SCJ a un laboratorio avalado por Coljuegos, que le da una certificación en español; la envía en el plazo que fijen Coljuegos y el CNJSA; Coljuegos verifica el funcionamiento antes de acreditarlo. | OT | Certificación | E |
| RQ-282 | §17 p.91 | Ensayos de seguridad, cumplimiento y funcionalidad, en el laboratorio o donde el proveedor, con las TDV, con los DCR de internet y en campo. | OT | Certificación | E |
| RQ-283 | §17 p.91 | Todo cambio del SCJ certificado pasa por control de calidad y validación del certificador antes de producción; costos a cargo del operador. | OT | Certificación | E |
| RQ-284 | §17 p.92 | La certificación vale doce meses; recertificación antes del vencimiento, presentada a Coljuegos dentro de los 15 días hábiles antes del inicio de cada año de operación. | OT | Certificación | E |

## 18. Mesa de ayuda (p. 92–93)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-285 | §18 p.92 | Mesa de ayuda con recepción por los canales habilitados (portal web, correo, chatbot o llamadas); el sistema asigna número de ticket automáticamente y clasifica: incidencias críticas, errores funcionales, consultas generales. | OT | Administrativo | E |
| RQ-286 | §18 p.92 | Asignación por categoría y complejidad; protocolo de respuesta inmediata y escalamiento a desarrollo para alta prioridad; resolución dentro de los SLA internos del operador; soluciones temporales cuando aplique. | OT | Administrativo | E |
| RQ-287 | §18 p.93 | Validar la solución antes de cerrar el ticket; al cerrar, informe detallado con el problema, las acciones y las recomendaciones. | OT | Administrativo | E |
| RQ-288 | §18 p.93 | Encuestas de satisfacción tras cada ticket («se deben realizar»); métricas como tiempo medio de resolución, reabiertos y volumen («se pueden establecer»). | OT | Administrativo | E (métricas: Rec) |

## 19. Modificaciones (p. 93)

| ID | Sección · pág. | Requisito | Obliga a | Tipo | Carácter |
| --- | --- | --- | --- | --- | --- |
| RQ-289 | §19 p.93 | Los nuevos desarrollos deben ser compatibles con los mínimos; el operador puede proponer mejoras a las autoridades si conserva las características del juego y las condiciones mínimas, sin poner en riesgo la seguridad. | OT | Administrativo | D |

## Conteo

**289 requisitos** (contados con un script sobre esta tabla).

- **A quién obliga:** solo al operador, 199; al operador y al canal de internet, 28; solo al canal de internet, 23; al
  operador y al gestor, 21 (18 «OT / G» y 3 «G / OT»); solo al gestor, 5; al gestor y al canal, 1; solo con venta física
  por terminales (OT · TDV), 12.
- **Carácter:** exige, 278 (271 sin matiz y 7 con una nota en la fila: redacción blanda, parte recomendada o alcance
  dudoso); exige la función y da el producto como ejemplo, 3; recomienda o permite, 2; descriptivo, 6.
- **Tipo** (un requisito puede tener dos): funcional 80, datos 52, seguridad 48, infraestructura 43, administrativo 38,
  reportes 21, certificación 10.
