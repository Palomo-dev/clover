# Panel de administración de Clover · convenciones comunes

> **Lee primero la sección 11 («Unificación»).** Se escribió después de revisar g1, g2 y g3 y manda sobre las secciones 2 a 4 y sobre cualquier cosa que digan los archivos de grupo.

Vale para A1 a A16. Lo fija la sesión del panel; los tres grupos (g1, g2, g3) lo siguen al pie de la letra. Si algo no está aquí, elige lo más sobrio y anótalo en la sección «Decisiones propias» de tu archivo.

## 1. Momento de la historia

Todas las pantallas muestran el mismo instante: **viernes 04/12/2026, 10:42** (hora de Bogotá).

- Anoche, jueves 03/12/2026, jugó la Lotería de Bogotá: el sorteo de la «Nevera Samsung 400 L» está **por confirmar** (A6).
- Hoy viernes 04/12/2026 juega la Lotería de Medellín a las 23:00: hay sorteos del día.
- La rifa principal «Moto Yamaha MT-03 2027» sigue en venta (sorteo 15/01/2027, 23:00, Lotería de Medellín).

## 2. Retícula de escritorio (1440 × 900 la vista visible; la mesa puede crecer hacia abajo)

```
┌──────────┬───────────────────────────────────────────────────────────┐
│ Menú     │ Barra superior (64 px): buscador global · entorno · usuario│
│ lateral  ├───────────────────────────────────────────────────────────┤
│ 248 px   │ Encabezado de la página: título (28/32) + resumen en Mono  │
│          │ Pestañas de estado y filtros (una fila)                    │
│          ├────────────────────────┬──────────────────────────────────┤
│          │ Cola (lista) 480 px    │ Detalle del elemento elegido      │
│          │ filas de 56–64 px      │ (secciones en tarjetas)           │
│          │                        ├──────────────────────────────────┤
│          │                        │ Barra de acciones fija abajo      │
└──────────┴────────────────────────┴──────────────────────────────────┘
```

- Márgenes internos de 24 px; separación entre bloques de 16 o 24 px (tokens `--cl-espacio-*`).
- Pantallas que no son cola + detalle: A1 (ingreso, sin menú), A2 (tablero), A10 (bitácora, tabla a todo el ancho), A11 (configuración, secciones), A12 (fiscalización, pestañas de consulta). Igual llevan menú y barra superior (salvo A1).

## 3. Menú lateral (idéntico en todas las pantallas salvo A1)

Fondo blanco, borde derecho gris 200. Arriba la firma horizontal positiva de Clover (`marca/logo/clover_horizontal_positivo_sinfondo.svg`) y debajo la etiqueta «Panel de administración». El elemento activo va con fondo gris 50, texto negro 600 y una barra de 3 px negra a la izquierda (no verde: el verde no marca navegación). El número de pendientes va a la derecha en Geist Mono 500, en una etiqueta con esquina ganadora gris 100. Si es 0 no se muestra.

| Grupo | Elemento | Pantalla | Pendientes |
| --- | --- | --- | --- |
| — | Tablero | A2 | — |
| Operación | Perfiles | A3 | 23 |
| Operación | Revisión de rifas | A4 | 14 |
| Operación | Autorizaciones | A5 | 9 |
| Operación | Sorteos | A6 | 3 |
| Dinero | Finanzas | A7 | 18 |
| Dinero | Entregas | A8 | 6 |
| Dinero | Reclamos y fraude | A9 | 11 |
| Moderación | Videos | A13 | 37 |
| Moderación | Reportes | A14 | 21 |
| Moderación | Sanciones | A15 | 5 |
| Moderación | Calidad del asistente | A16 | 12 |
| Control | Bitácora | A10 | — |
| Control | Configuración | A11 | — |
| Control | Fiscalización | A12 | — |

Al pie del menú: «Entorno: Producción» (o la banda de ensayo, ver 7), y «Ayuda». Los números del tablero (A2) y de cada encabezado deben coincidir con esta tabla.

**A12 (rol de la autoridad):** mismo componente de menú, mismo orden y estilo, pero el rol «Fiscalización · solo lectura» solo ve el grupo Control → Fiscalización y, dentro, sus pestañas. Arriba del menú, una etiqueta «Solo lectura».

## 4. Barra superior

- Buscador global: «Buscar rifa, usuario, boleto o radicado» con atajo `/`.
- A la derecha: campana de alertas con número en Mono, y la persona: iniciales en círculo gris 100 + «Andrea Gómez» + rol «Operaciones».

## 5. Equipo (personas inventadas)

| Persona | Rol | Usuario |
| --- | --- | --- |
| Andrea Gómez | Operaciones | `agomez` (la que tiene la sesión abierta en casi todas las pantallas) |
| Julián Torres | Operaciones | `jtorres` |
| Camila Ríos | Finanzas | `crios` |
| Santiago Mejía | Moderación | `smejia` |
| Valentina Ortiz | Cumplimiento | `vortiz` |
| Daniel Cárdenas | Superadministrador | `dcardenas` |
| Usuario de la autoridad | Fiscalización · solo lectura | `fiscal.01` |

La autoridad se nombra siempre como «la autoridad» o «ente de control», nunca con el nombre de una entidad real.

## 6. Datos de ejemplo (los mismos que las apps)

Rifas (identificador `RF-` + 5 cifras):

| Id | Rifa | Rifador | Boletos | Precio | Total emitido | Premio | Lotería y sorteo | Estado | Vendidos |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| RF-00142 | Moto Yamaha MT-03 2027 | Motos del Valle S.A.S. | 1.000 | $ 80.000 | $ 80.000.000 | $ 32.000.000 | Medellín · 15/01/2027 23:00 | En venta | 640 (64 %) |
| RF-00151 | iPhone 17 Pro | Tecno Pereira S.A.S. | 100 | $ 150.000 | $ 15.000.000 | $ 6.499.000 | Manizales · 09/12/2026 23:00 | En venta | 88 (88 %) |
| RF-00139 | Nevera Samsung 400 L | Hogar Bogotá S.A.S. | 100 | $ 60.000 | $ 6.000.000 | $ 2.890.000 | Bogotá · 03/12/2026 22:30 | Sorteo por confirmar | 100 (100 %) |

Más rifas para llenar colas (inventadas, coherentes con las reglas): «Bicicleta Specialized Rockhopper» (100 × $ 45.000, Boyacá), «Televisor LG OLED 65"» (1.000 × $ 25.000, Medellín), «Portátil Lenovo Yoga 7» (100 × $ 90.000, Manizales), «PlayStation 5 Pro» (100 × $ 50.000, Bogotá), «Kit de herramientas DeWalt» (100 × $ 30.000, Boyacá). Ids RF-00143 a RF-00160.

- Autorización: «Res. 0000 de 2026» (marcador; se muestra así).
- Rifador principal: «Motos del Valle S.A.S.», verificado, 12 rifas realizadas, 12 premios entregados, NIT `900.000.000-0` (marcador).
- Comprador: Laura Restrepo, alias «laura.r», boleto N.º 0427 de la RF-00142.
- Otros usuarios: «andres.m» (Andrés Muñoz), «pao.v» (Paola Vargas), «juanca88», «diana.s» (Diana Salazar), «karen.h». Usuarios `US-` + 6 cifras.
- Casos: `CS-` + 4 cifras. Radicados ante el operador: `RAD-2026-` + 5 cifras. Movimientos de dinero: `MV-` + 6 cifras. Videos: `VD-` + 5 cifras. Reportes: `RP-` + 5 cifras.
- Dinero: `$ 80.000` (espacio tras el signo, punto de miles, sin decimales). Fechas `DD/MM/AAAA` y horas `HH:MM` 24 h. Todo en Geist Mono 500, sin abreviar (nada de «80k» ni «hace 2 h» sin la hora exacta al lado).

Reglas de negocio de referencia: derechos de explotación 14 % del total emitido, pagados por adelantado; premio ≥ 40 % del total emitido; máximo 2 rifas por rifador al mes; sorteo a más de 30 días de la creación; póliza por el valor del premio; premio nuevo con factura a nombre del rifador, nunca dinero ni bienes usados. Comisión de Clover: 8 % de lo vendido. Costo de pasarela: 2,9 % por transacción. (Estos dos porcentajes viven en A11 y son editables con doble aprobación.)

## 7. Estados y vocabulario comunes

Estados de una rifa (etiquetas con esquina ganadora): Borrador · En revisión · Devuelta · Rechazada · Aprobada · Radicada · Autorizada · En venta · Ventas cerradas · Sorteo por confirmar · Sorteada · Premio entregado · Liquidada · Suspendida.

Etiquetas: fondo gris 100 y texto negro por defecto; **solo** «Autorizada», «Premio entregado», «Ganador» y «Conciliado» pueden llevar Verde Trébol de fondo con texto negro. Riesgo: «Riesgo alto» con borde negro y texto negro 600, «Riesgo medio» gris 200, «Riesgo bajo» gris 100. Errores con rojo funcional solo en mensajes de error de formulario o de carga.

Nombres de columna iguales en todo el panel: «Id», «Rifa», «Rifador», «Comprador», «Usuario», «Estado», «Riesgo», «Recibido» (fecha y hora de entrada a la cola), «Vence» (plazo), «Responsable», «Valor», «Fecha del sorteo», «Lotería». Orden por defecto de las colas: lo más urgente primero, y donde la inteligencia artificial puntúe, lo marcado como riesgoso primero.

Estados de pantalla, con estos textos base (adapta el sustantivo):
- **Cargando:** filas esqueleto gris 100 en la cola; el detalle muestra «Cargando…» sin girar el símbolo.
- **Cola vacía:** ícono oficial verificado en contenedor con esquina ganadora, «No hay [perfiles] por revisar.» y debajo en gris «Lo nuevo aparece aquí apenas llegue.»
- **Error:** «No pudimos cargar [la cola]. Revisa tu conexión e inténtalo de nuevo.» + botón secundario «Reintentar». Código del error en Mono: `ERR-503`.
- **Confirmación:** diálogo modal 480 px con título en pregunta («¿Aprobar este perfil?»), qué va a pasar en una o dos frases, campo de motivo si aplica, botón principal negro con el verbo («Aprobar») y secundario «Cancelar».
- **Éxito:** aviso breve abajo a la derecha, «Perfil aprobado. Queda en la bitácora.» con enlace «Deshacer» solo cuando de verdad se pueda.

## 8. Reglas del panel que se tienen que ver

1. Decide siempre una persona. Lo que marque la inteligencia artificial se muestra como **«Sugerencia del asistente»** con su motivo y su confianza (en Mono, `82 %`), en un bloque gris 50 con el ícono de chispa, y nunca como decisión tomada: los botones de decidir son de la persona.
2. **Motivo obligatorio** en todo rechazo, devolución, sanción, bloqueo y cambio de configuración. Se elige de una lista y se completa con texto libre.
3. **Doble aprobación** (una segunda persona con permiso confirma, nunca la misma) para: devolver dinero, reabrir una rifa, corregir un resultado, aprobar desembolsos sobre $ 20.000.000, cambiar porcentajes o loterías, expulsar a un usuario. Se ve como «Aprobación 1 de 2 · Camila Ríos · 04/12/2026 09:15 · Falta la segunda aprobación».
4. **Separación de funciones:** quien aprobó una rifa no ejecuta ni confirma su sorteo; quien pide un desembolso no lo aprueba.
5. Todo queda en la bitácora: cada detalle tiene un bloque «Historial» con las últimas acciones (quién, qué, cuándo).
6. A12 es de solo lectura: sin botones que cambien nada.
7. El verde no pasa del 10 % de la pantalla.

## 9. Banda de ensayo

Existe una variante del panel en entorno de ensayo: banda fija arriba, negra, a todo el ancho, 32 px, texto blanco «Entorno de ensayo · Nada de lo que hagas aquí mueve dinero ni tiene efecto legal». Solo se especifica una vez (en A5, modo simulado); no hace falta en las demás.

## 10. Botones

- Píldora, mínimo 48 px de alto. Principal negro con texto blanco. Secundario borde negro 1 px, fondo blanco. Terciario: texto subrayado.
- Acciones destructivas (rechazar, sancionar, bloquear): secundario con borde negro; el rojo no se usa en botones (solo para errores de formulario).
- En filas de tabla, las acciones van como enlaces de texto o íconos de 20 px, no como botones grandes.
- Ningún botón en Verde Trébol: en el panel no hay compra.

## 11. Unificación (revisión de g1, g2 y g3 · manda sobre todo lo anterior)

### 11.1 Retícula: manda la base

La base (`clover/clover.css`, sección 21) ya trae la retícula del panel. Se usa tal cual y se ajusta solo con variables en `panel/extra.css`:

- **Menú lateral: el de la base** (`.cl-menu-lateral`, 272 px, fondo gris 50, elemento activo con fondo blanco y borde gris 200, conteos en Mono a la derecha). Donde g1, g2 o g3 digan «248 px», «fondo blanco» o «barra negra de 3 px en el activo», ignóralo. El contenido del menú (grupos, elementos, orden y conteos) sigue siendo el de la §3. La persona con la sesión va al pie del menú (`.cl-menu-lateral__usuario`): iniciales, nombre y rol.
- **Barra superior de 64 px: se mantiene**, pero solo con el buscador global («Buscar rifa, usuario, boleto o radicado», tecla `/`) y la campana. La persona ya no va arriba (va al pie del menú). Campana con **«4»** en todas las pantallas; A12 sin campana.
- **Cola y detalle:** la base pone la cola flexible y el detalle en `--cl-detalle-ancho`. En el panel se fija `--cl-detalle-ancho: 640px` (cola de 528 px). Donde los archivos de grupo digan «cola 480 + detalle 712», usa 528 + 640. A6 y A13 pueden subir el detalle a 720 px si el comparador o el video no caben; anótalo.
- Encabezado de página (`.cl-panel-cabecera`), filtros (`.cl-panel-herramientas`), tabla (`.cl-tabla`), detalle (`.cl-detalle`, `.cl-datos`) y barra de acciones (`.cl-acciones`): los de la base.

### 11.2 Registro único de rifas

Los tres grupos inventaron rifas con los mismos ids. Ya se renumeraron en los archivos; este es el registro:

| Ids | Quién las define | Qué son |
| --- | --- | --- |
| RF-00139, RF-00142, RF-00151 | §6 | Nevera, Moto Yamaha, iPhone (las de las apps) |
| RF-00136, RF-00138 | g1 (A6) | Taladro Bosch y microondas Samsung, en venta, Boyacá 05/12/2026 |
| RF-00143 a RF-00159 | **g2** | Rifas ya sorteadas, entregadas o liquidadas, y las nuevas en revisión de pago de derechos (tabla en g2 §0) |
| RF-00161 a RF-00177 | g1 | Rifas en revisión (A4), por radicar o radicadas (A5) y en sorteo (A6). Antes eran RF-00143 a RF-00160 en g1 |
| RF-00178 a RF-00182 | g3 | Rifas en venta con videos en moderación (A13). Antes eran RF-00144 a RF-00150 en g3 |
| RF-00137, RF-00140, RF-00160 | g1 (fase B) | Rifas rechazadas de la pestaña «Rechazadas» de A4 (Bono de compra en efectivo, Moto Suzuki GN 125, Freidora de aire Philips XXL) |

Para que no se repitan premios entre rifas distintas, se cambiaron nombres en g1 (Televisor Samsung Neo QLED 65", Generador eléctrico Honda EU22i, Portátil HP Pavilion 15, Gafas Meta Quest 3, Lavadora Whirlpool 20 kg, Silla gamer Secretlab Titan, Licuadora Oster Pro 1200, Bicicleta Trek Marlin 5) y en g3 (Televisor Sony Bravia 8 65", Bicicleta Scott Scale 970, Reloj Apple Watch Series 11, Hidrolavadora Kärcher K5). El rifador «Gamer Zone Bogotá S.A.S.» de g2 pasó a llamarse «Gamer Store Bogotá S.A.S.», como en g1 y g3.

### 11.3 Registro único de usuarios

| Alias | Nombre | Id |
| --- | --- | --- |
| laura.r | Laura Restrepo | US-100214 |
| pao.v | Paola Vargas | US-100318 |
| juanca88 | Juan Carlos Pineda | US-100552 |
| diana.s | Diana Salazar | US-100631 |
| andres.m | Andrés Muñoz | US-100745 |
| karen.h | Karen Hoyos | US-100877 |
| k.hoyos22 | (cuenta ligada a karen.h) | US-104512 |
| compras.ya | — | US-104871 |
| rifas.rapidas | — | US-104590 |
| Motos del Valle S.A.S. | rifador | US-100142 |
| Tecno Pereira S.A.S. | rifador | US-102118 |

Andrés Muñoz compra boletos y además pidió ser rifador: por eso aparece en la cola de Perfiles (A3) con su verificación de rifador. El rifador de g1 «Juan Carlos Rincón» pasó a ser «Juan Pablo Rincón» para no confundirlo con juanca88.

### 11.4 Otras decisiones comunes

- **Ícono de la sugerencia del asistente:** el `asistente` de la base, no una chispa. La estrella de cuatro puntas es el ícono oficial de «ganador» y no se puede confundir con una sugerencia.
- **Persona con la sesión:** Andrea Gómez (Operaciones) en todas, salvo A7 (Camila Ríos · Finanzas), A11 (Daniel Cárdenas · Superadministrador), A13 a A16 (Santiago Mejía · Moderación) y A12 (`fiscal.01` · Fiscalización · solo lectura). El pie del menú muestra a esa persona.
- **Plazos de las colas** (columna «Vence»): perfiles 24 h, rifas 72 h, videos 24 h, reportes 24/48/72 h según riesgo, apelaciones 72 h, autorizaciones 2 o 15 días hábiles según el modo, entregas 30 días desde el sorteo.
- **Modo del operador (A5):** Propio para Lotería de Medellín; Aliado para Manizales, Bogotá y Boyacá; Simulado solo en el entorno de ensayo.
- **Sorteos:** cierre de ventas 3 h antes, reporte previo 1 h antes, confirmación del resultado antes de las 12:00 del día siguiente. Tres personas distintas por sorteo (fuente 1, fuente 2, confirmación) y ninguna aprobó la rifa.
- **Pagos al rifador:** solo con la entrega cerrada, en 3 días hábiles. Derechos: el rifador los paga por adelantado y Clover los gira al operador los días 15 y último de cada mes.
- **Iconos que ya existen en la base** (no se dibujan de nuevo): ver `panel/FALTAN.md`.
