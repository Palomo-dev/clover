# Clover Rifadores web · auditoría y plan del rediseño 2026

Fase A (23/12/2026): auditoría y plan, **sin tocar código**. Manda `docs-ui/DIRECCION-2026.md` (aquí «D» y su sección); la identidad es la del manual 2026 (aquí «M» y su página). La fase B empieza cuando la directora avise que la base del sistema está lista.

- Un componente propio no se rediseña aquí: se retira, sube al sistema o se queda como composición (D4 bis). El inventario está en la sección 4.
- Capturas de antes: `rediseno/antes/<pantalla>[-estado]-<390|768|1440>.png`, con `rediseno/antes/indice.json`. Se repiten igual para «después» con `node rediseno/capturar.mjs despues`.
- Regla de oro: ninguna función, estado, acción, texto legal ni regla se pierde. Cada pantalla trae su **lista de comprobación**; en la fase B se marca una por una.

## Índice

- [1. Diagnóstico: por qué se ve genérica](#1-diagnóstico-por-qué-se-ve-genérica)
- [2. Decisiones comunes (valen para todas las pantallas)](#2-decisiones-comunes-valen-para-todas-las-pantallas)
- [3. Pantalla por pantalla](#3-pantalla-por-pantalla)
- [3.1 Alta e inicio (R1 a R6, Mis rifas y marco)](#31-alta-e-inicio-r1-a-r6-mis-rifas-y-marco)
  - [R1 · Bienvenida y requisitos · /bienvenida](#r1--bienvenida-y-requisitos--bienvenida)
  - [R2 · Registro · /registro](#r2--registro--registro)
  - [R3 · Verificación de identidad · /identidad](#r3--verificación-de-identidad--identidad)
  - [R4 · Estado de la verificación · /identidad/estado](#r4--estado-de-la-verificación--identidadestado)
  - [R5 · Datos bancarios · /banco (alta) y /cuenta/banco (menú)](#r5--datos-bancarios--banco-alta-y-cuentabanco-menú)
  - [R6 · Inicio · /inicio](#r6--inicio--inicio)
  - [Mis rifas · /rifas](#mis-rifas--rifas)
  - [Marco común · todas las rutas con sesión, y las sueltas](#marco-común--todas-las-rutas-con-sesión-y-las-sueltas)
- [3.2 Crear rifa (R7 a R13 y TR1)](#32-crear-rifa-r7-a-r13-y-tr1)
  - [Marco del asistente · /crear/* (los seis pasos)](#marco-del-asistente--crear-los-seis-pasos)
  - [R7 · Premio · /crear/premio](#r7--premio--crearpremio)
  - [R8 · Números y precio · /crear/numeros](#r8--números-y-precio--crearnumeros)
  - [R9 y TR1 · Sorteo · /crear/sorteo](#r9-y-tr1--sorteo--crearsorteo)
  - [R10 · Evidencias · /crear/evidencias](#r10--evidencias--crearevidencias)
  - [R11 · Póliza · /crear/poliza](#r11--póliza--crearpoliza)
  - [R12 · Resumen y pago · /crear/resumen](#r12--resumen-y-pago--crearresumen)
  - [R13 · Estado de la revisión · /rifas/[id]/revision](#r13--estado-de-la-revisión--rifasidrevision)
- [3.3 Vender (R14, piezas para compartir, TR3 y R18)](#33-vender-r14-piezas-para-compartir-tr3-y-r18)
  - [R14 · Panel de la rifa · /rifas/[id]](#r14--panel-de-la-rifa--rifasid)
  - [R14 · Piezas para compartir · /rifas/[id]?estado=compartir](#r14--piezas-para-compartir--rifasidestadocompartir)
  - [TR3 · Sello de tus boletos · /rifas/[id]/sello](#tr3--sello-de-tus-boletos--rifasidsello)
  - [R18 · Historial y cuenta · /historial](#r18--historial-y-cuenta--historial)
- [3.4 Cerrar (R15, TR2, R16 y R17)](#34-cerrar-r15-tr2-r16-y-r17)
  - [R15 · Sorteo y resultado (con lotería) · /rifas/[id]/sorteo](#r15--sorteo-y-resultado-con-lotería--rifasidsorteo)
  - [TR2 · Día del sorteo con número aleatorio · /rifas/[id]/sorteo (rifas con tipoSorteo: 'aleatorio')](#tr2--día-del-sorteo-con-número-aleatorio--rifasidsorteo-rifas-con-tiposorteo-aleatorio)
  - [R16 · Entrega del premio · /rifas/[id]/entrega](#r16--entrega-del-premio--rifasidentrega)
  - [R17 · Liquidación · /rifas/[id]/liquidacion](#r17--liquidación--rifasidliquidacion)
- [3.5 Mensajes (R22 a R26)](#35-mensajes-r22-a-r26)
  - [R22 · Mensajes · /mensajes](#r22--mensajes--mensajes)
  - [R23 · Conversación con comprador · /mensajes/[id]](#r23--conversación-con-comprador--mensajesid)
  - [R24 · Canal de la rifa · /mensajes/CV-canal](#r24--canal-de-la-rifa--mensajescv-canal)
  - [R25 · Grupos y chat de un grupo · /mensajes/grupos (y /mensajes/CV-moteros)](#r25--grupos-y-chat-de-un-grupo--mensajesgrupos-y-mensajescv-moteros)
  - [R26 · Preguntas · /preguntas](#r26--preguntas--preguntas)
- [3.6 Contenido y asistente (R19 a R21, R27 y R28)](#36-contenido-y-asistente-r19-a-r21-r27-y-r28)
  - [R19 · Perfil público · /perfil](#r19--perfil-público--perfil)
  - [R20 · Nuevo video · /videos/nuevo](#r20--nuevo-video--videosnuevo)
  - [R21 · Mis videos · /videos](#r21--mis-videos--videos)
  - [R27 · Asistente de Clover · /asistente](#r27--asistente-de-clover--asistente)
  - [Panel del asistente · se abre sobre cualquier pantalla (y R27-panel-r10)](#panel-del-asistente--se-abre-sobre-cualquier-pantalla-y-r27-panel-r10)
  - [R28 · Respuestas automáticas · /respuestas-automaticas](#r28--respuestas-automáticas--respuestas-automaticas)
- [4. Inventario de componentes propios (D4 bis)](#4-inventario-de-componentes-propios-d4-bis)
- [5. Pedidos al sistema](#5-pedidos-al-sistema)
- [6. Dudas para la directora](#6-dudas-para-la-directora)
- [7. Fallos de hoy](#7-fallos-de-hoy)
- [8. Datos de ejemplo que hacen falta](#8-datos-de-ejemplo-que-hacen-falta)
- [9. Orden propuesto para la fase B](#9-orden-propuesto-para-la-fase-b)
- [Anexo · Notas por flujo](#anexo--notas-por-flujo)

## 1. Diagnóstico: por qué se ve genérica

1. **Todo pesa igual.** Cada dato vive en su caja con contorno, del mismo tamaño y con el mismo peso. Nada dice «mira esto primero»: el recaudo, el cierre de ventas y las piezas para compartir compiten.
2. **La plata está contada como tabla técnica.** Monoespaciada, chips «Supuesto» y «Regla legal» junto a cada cifra, y el mismo dinero repetido en tres tarjetas con tres nombres.
3. **El premio no se ve.** Un rectángulo gris con un regalo ocupa el mejor espacio de Inicio y no dice nada.
4. **El siguiente paso está escondido.** Los pendientes van de últimos, abajo a la derecha, con el mismo peso que un enlace.
5. **Pantallas a medio llenar.** Con la mitad en blanco no falta ancho: falta decidir qué es lo importante y darle tamaño.
6. **El celular es una versión recortada, no diseñada.** Crear rifa pierde el avance de pasos y la hora de guardado; la banda de la app y dos cabeceras se comen el primer cuarto de la pantalla.
7. **Negro sobre negro.** Botones, chips, mapa de números y simulador son negros: el color no ayuda a leer nada.

## 2. Decisiones comunes (valen para todas las pantallas)

### 2.1 Color y bloque protagonista
- Como máximo **un bloque de color pleno por vista** (D2). En Rifadores: **Verde Menta** para lo cotidiano (Inicio, estados amables), **Verde Pino** para la plata en curso y la confianza (panel de la rifa, simulador, sello), y **Verde Trébol solo cuando hay dinero a favor** (la liquidación). El ganador va en **Negro con el número en Trébol**, como el boleto ganador del manual (M17).
- El bloque lleva una sola cifra monumental. Si una pantalla es un formulario o una bandeja, no lleva bloque: «ninguno» es una respuesta válida.
- Botón Trébol: uno por pantalla, el que hace avanzar. El resto, negro (principal neutro), o suave (`#EEF2F0`, texto negro). Se acaban los botones de contorno negro.
- Etiquetas de estado: chip con nombre, sin contorno negro. En venta, Autorizada y Aprobada por Clover en Menta; En revisión y Borrador en superficie hundida; Con observaciones y Devuelto en alerta suave con su ícono, como los dibuja el sistema. Fuera de eso, el Rojo solo en errores de campo y acciones destructivas; el Amarillo solo en Reservado.
- «Supuesto» y «Regla legal» **se conservan como dato**, pero dejan de ser un chip por línea: van en el detalle de la cuenta («Fijado por ley» / «Valor de Clover, puede cambiar»), a un toque, y siempre visibles en R12 antes de pagar.

### 2.2 Tipografía y cifras
- Sale la monoespaciada. Plus Jakarta Sans en titulares, cifras, fechas destacadas y números; Inter en lo demás; cifras tabulares siempre. Excepción (D3.2): huellas y transacciones largas en TR2 y TR3.
- Una cifra monumental por pantalla (72 en escritorio, 56 en celular; si no cabe, baja de escala, no se parte). El `$` y el número nunca se separan.

### 2.3 Superficie, tarjetas y espacio
- Tableros y listados: fondo `#F6F8F7`, tarjetas blancas sin contorno, con la elevación de tarjeta. Formularios, chat y detalle: fondo blanco, sin tarjetas; los grupos se separan con aire (32) y titular H2.
- Listas (datos, pendientes, compradores, pasos): filas sin caja, separador sutil. Una tarjeta nunca contiene otra tarjeta.
- Se mantienen las reglas de ancho vigentes: área al lado del menú, tope 1600 centrado, lateral de 360 a 440, texto a ancho de lectura.

### 2.4 Navegación en sus tres anchos
- **≥ 1200 · menú abierto (272):** sobre `#F6F8F7`, sin línea divisoria ni contornos. «Crear rifa» en negro arriba. El activo es una píldora Menta con texto Pino. Los diez destinos siguen, en los mismos grupos, con rótulos en minúscula. El cupo del mes («Te queda 1 rifa en noviembre») y la ficha con la insignia van abajo. No es Pino: ese menú es el del Panel (D4), y así el bloque protagonista de cada pantalla no compite con una columna de color.
- **768–1199 · franja (88, hoy 72):** ícono **con su nombre corto debajo, siempre visible**, en lugar de depender del cursor (en tablet no hay cursor). Arriba «Menú», que abre el panel completo. Van visibles los cinco destinos principales; los otros seis se ven si hay alto y, si no, quedan a un toque en el panel. El panel es una hoja lateral sólida con velo.
- **< 768 · barra de pestañas flotante de vidrio claro:** cinco pestañas (Inicio, Mis rifas, Crear, Mensajes, Perfil), activa en píldora Menta. «Crear» es un círculo negro.
- **Cuando hay acción principal en celular, dock y pestañas son una sola cápsula de vidrio con dos pisos** (acción arriba, pestañas abajo): nunca hay un ancho sin navegación y nunca hay vidrio sobre vidrio. Con el teclado abierto, el piso de pestañas se esconde.
- Se conserva todo lo de hoy: «Abrir/Cerrar menú», Escape, foco de vuelta, memoria del menú contraído, contadores con «—» cuando no hay dato.

### 2.5 Cabecera
- Escritorio: título H1 en el contenido, no en una barra con línea. La barra superior queda transparente y pasa a vidrio claro solo cuando hay contenido debajo; lleva migas, campana, asistente y la acción de la pantalla.
- Celular: una sola barra (atrás o logo, título al desplazar, campana, menú). La invitación «Sigue tus rifas desde la app» deja de ser una franja fija en todas las pantallas: pasa a una tarjeta descartable en Inicio y a Historial y cuenta. **Se conserva el botón y su cierre; cambia dónde vive.**

### 2.6 Dónde hay vidrio y dónde no
- **Sí:** barra de pestañas y dock en celular; barra superior con contenido debajo; barra de pasos de crear rifa; dock de acción de crear rifa, R13 a R16 y perfil; controles sobre el video (R20, R21).
- **No:** menú lateral, paneles y diálogos, simulador, cifras, mapa de números, chat (el compositor es sólido), bandeja, tablas y texto legal.

### 2.7 Imagen
- Foto del premio a sangre con Esquina Ganadora. Sin foto: marcador Menta con Patrón Giro e ícono de la categoría (D3.6). **Hoy la API solo da referencias `ARC-…`**: mientras no haya una dirección de imagen que la web pueda mostrar, casi siempre se verá el marcador. Por eso el marcador tiene que ser bueno.

### 2.8 Vacíos, errores y cargas
- Vacío: marcador con Patrón Giro, un titular que dice qué hacer y un botón. Sin contacto visual con «no hay nada».
- Error: qué pasó, que nada se perdió (si es cierto) y «Reintentar». Sin rojo: el rojo es para campos.
- Carga: esqueleto con la forma de la pantalla. Hoy todas usan tres líneas genéricas.

### 2.9 Dos niveles de garantías (D8 bis)
Clover funciona de dos formas y las dos se diseñan: **Verificada por Clover** (rifador y premio verificados, aprobación manual del equipo) y **Cinco garantías** (además autorización, póliza y derechos). El nivel es un dato de cada rifa.
- **Un solo diseño, no dos apps.** Las pantallas son las mismas; cambian las filas, los pasos y las cifras que existen. Nada queda tachado, en cero ni en gris donde antes había una garantía: si no aplica, la fila no está. La excepción es el detalle de garantías, que muestra las cinco con su estado real.
- En «Verificada por Clover» no se piden ni se cobran póliza, derechos ni radicación, y ningún texto dice «legal», «autorizada», «oficial» ni «Coljuegos».
- El sello dice «Verificada por Clover» (nunca «2 de 5») y reemplaza al número de autorización donde hoy aparece.
- Qué se dice de lo que falta, siempre igual y sin fechas: «Clover revisa tu identidad y tu premio. Cuando trabajemos con un operador, tu rifa podrá sumar autorización, póliza y derechos.»
- **Datos:** mientras la API no lo entregue, la fuente de ejemplo tendrá las dos variantes. Es un cambio **aditivo** de `packages/datos-rifadores` (un campo de garantías por rifa y el nivel con que se crean las nuevas). Se hace en la fase B y se avisa a la app móvil. Sin el dato, la web no afirma ninguna garantía.

### 2.10 Pendiente que debe quedar escrito
- Dos reglas de celular se tocan con lo ya aprobado y las propongo así, avisando: la franja de tablet pasa de 72 a 88 con nombre visible, y la invitación a la app cambia de lugar.
- Los dominios (`clover.co/r/…`, `sorteos.clover.co/…`) son datos del repositorio; ninguno se escribe en la interfaz (D9.6).

---

## 3. Pantalla por pantalla

Cada ficha trae lo que hace hoy (lista de comprobación), qué la hace genérica, cómo queda en los tres anchos y en los dos niveles de garantías, y qué sale de lo local. Los nombres de componentes que faltan se unifican en la sección 5. **Si una ficha y `SISTEMA-2026.md` describen distinto cómo se ve un componente (burbuja, banda de ensayo, contador de las pestañas, etiqueta), manda el sistema.**

## 3.1 Alta e inicio (R1 a R6, Mis rifas y marco)

Pantallas: R1, R2 (y R2.1), R3, R4, R5 (alta y menú), R6, Mis rifas y el marco común. Código en `src/locales/f4/`, `src/locales/marcos.tsx`, `sesion-reemplazada.tsx`, `estados.tsx`, `dialogo.tsx` y `src/app/`.

**Decisión propia del alta (vale para R2 a R5): se retira la columna negra de 560.** Gasta el 39 % de un escritorio de 1440 para decir «Paso 1 de 3», y entre 768 y 1023 desaparece y se lleva el logo y los pasos (`app.css:120`; `PasosBarra` solo sale por debajo de 768). La reemplaza una **cabecera de alta** igual en los tres anchos: logo, atrás o cerrar, los tres pasos y la acción de la derecha («Más tarde»). El contenido va centrado, a 560 (formularios) o 1040 (R3).

---

### R1 · Bienvenida y requisitos · `/bienvenida`
**Hoy hace (lista de comprobación)**
- [ ] Logo de Clover (128 en escritorio, 112 en celular), con `alt="Clover"`.
- [ ] Rótulo «PARA RIFADORES», H1 «Rifas legales. / Reglas claras.» y dos párrafos: «Antes de empezar, conoce lo que pide la ley en Colombia. Estas reglas te protegen a ti y a quienes te compran.» y «Creas la cuenta una vez. Después, cada rifa la revisamos contigo antes de publicarla.»
- [ ] «Seis reglas para cada rifa», con «Son de la ley de juegos de suerte y azar. Te las mostramos todas antes de que pagues algo.»
- [ ] Regla 01: pagas por adelantado el 14 % del total de boletos que emites, y su porqué (derechos de explotación; se devuelve la diferencia al cerrar).
- [ ] Regla 02: el premio vale al menos el 40 % de ese total, y su porqué.
- [ ] Regla 03: máximo 2 rifas al mes, y su porqué (cuentan por el mes en que envías).
- [ ] Regla 04: premio nuevo y con factura a tu nombre; nunca dinero ni bienes usados, y su porqué.
- [ ] Regla 05: sorteo a más de 30 días desde que creas la rifa, y su porqué.
- [ ] Regla 06: póliza por el valor del premio, y su porqué.
- [ ] 14 %, 40 %, 2 y 30 salen de `obtenerReglas()`; mientras cargan o si falla, «—». Nunca un número escrito a mano.
- [ ] Ejemplo «La rifa de una moto»: 1.000 boletos a $ 80.000, total emitido $ 80.000.000, adelanto $ 11.200.000, premio mínimo $ 32.000.000. Se calcula con los porcentajes de las reglas.
- [ ] Cierre del ejemplo: con 900 boletos vendidos, los derechos se calculan sobre $ 72.000.000 y se devuelven $ 1.120.000.
- [ ] «Además pagas la comisión de Clover y la póliza. Antes de pagar ves cada valor en el simulador.»
- [ ] «Ten a mano»: cédula original (o la del representante legal), NIT y certificado de Cámara de Comercio, certificación bancaria, unos 10 minutos y buena luz.
- [ ] Enlace «Lee las reglas completas» (`#reglas-completas`, sin destino hoy).
- [ ] Texto legal «Solo mayores de 18 años pueden crear rifas o comprar boletos.»
- [ ] «Crear cuenta» lleva a `/registro`. «¿Ya tienes cuenta? Ingresar» lleva a `/inicio`.
- [ ] Solo en celular: «Desliza para ver las reglas» (`#reglas`), franja fija con la acción, e invitación «¿Prefieres la app? Descárgala para iOS o Android.» (`#descargar-app`, sin destino).
- [ ] Se llega también desde R6 nuevo («Repasa las seis reglas»), al cerrar sesión (R18) y desde «Ingresar de nuevo».
- [ ] Estados: principal; reglas cargando o con error (solo «—», sin aviso). **No existen** `?estado=` ni un error visible con «Reintentar».

**Qué la hace genérica o poco amigable**
- **Entre 768 y 1023 se pierde media pantalla** (`R1-768.png`): no hay logo, ni H1, ni «Ten a mano», ni «Lee las reglas completas», ni **el texto legal de mayores de 18**. Es el fallo más serio de esta pantalla.
- Seis reglas con el mismo ícono gris, el mismo tamaño y un número al lado que no aporta. El único dato que asusta o convence (cuánto pones tú) está en la regla 01, igual que las demás.
- Lo concreto, el ejemplo de la moto, va de último y en una caja gris. Es lo que mejor explica todo.
- En escritorio «Crear cuenta» queda a 1.120 px de alto: no se ve al entrar.
- El hueco blanco de `R1-390.png` es de la captura (la hoja mide `100vh` y la ventana creció); no pasa en un celular real.

**Cómo queda**
- *Lo primero que se ve.* Escritorio: a la izquierda, bloque Pino fijo con logo, H1, la promesa en una frase, «Crear cuenta» (Trébol) e «Ingresar». A la derecha se desplazan, en este orden, el ejemplo de la moto, las reglas y «Ten a mano». Celular: el mismo bloque arriba, ejemplo, reglas, «Ten a mano», y la acción en dock. Tablet: el bloque va arriba a todo el ancho; **nada se esconde en ningún ancho**.
- *Bloque protagonista:* **Verde Pino**, con la frase «Rifas legales. Reglas claras.» en H1 (40/44 y 28/32). Sin cifra: el rifador aún no tiene ninguna suya.
- *Dock:* celular, «Crear cuenta» en Trébol y debajo «¿Ya tienes cuenta? Ingresar». *Vidrio:* solo el contenedor de ese dock. La línea de mayores de 18 va fuera del vidrio, sobre sólido.
- *Ejemplo:* pasa a ser un resumen de tres filas con las cifras en 28/32, y el cierre debajo como frase: «Si al cierre vendes 900 boletos… te devolvemos $ 1.120.000».
- *Reglas:* lista de una columna sin íconos en caja. La regla en 600 y su porqué debajo; el número o porcentaje de cada una (14 %, 40 %, 2, 30) a la izquierda en Jakarta 800, y el ícono de trazo cuando la regla no tiene número (04 y 06).
- *Estados:* **carga**, esqueleto en el lugar de cada cifra, texto ya visible. **Error**, las reglas con «—» y una línea «No pudimos traer los valores. Reintentar»; «Crear cuenta» sigue activo.
- *Componentes:* bloque → `Bloque tono="pino"`; acción → `Boton variante="compra"`; dock → `Vidrio forma="dock"`; ejemplo → `Resumen`; reglas → `Lista` con entrada de cifra a la izquierda **[pedir]**; «Ten a mano» → `Lista`; logo → `Logo` negativo.
- *Textos que cambian:* «Desliza para ver las reglas» se retira: el contenido ya asoma. «18» se lee de `edadMinima` (`textoMayores` en `reglas.ts`), con el mismo sentido.

**En los dos niveles**
- **De dónde sale el nivel aquí:** el rifador nuevo no tiene rifa ni sesión, así que no puede salir de una rifa. Propongo que salga de `obtenerReglas()` (`GET /parametros`, que ya es público y ya alimenta esta pantalla), con un dato nuevo y aditivo: **el nivel con que se crean hoy las rifas nuevas**. Es el mismo dato que REDISENO 2.9 prevé para crear rifa. **Si no llega, R1 no afirma ningún nivel**: muestra solo las reglas comunes (premio nuevo con factura) y la frase «Antes de pagar ves cada valor en el simulador.»
- *Verificada por Clover:*
  - H1: «Tu rifa, verificada. / Reglas claras.»
  - Entrada: «Antes de empezar, conoce cómo revisamos cada rifa. Estas reglas te protegen a ti y a quienes te compran.»
  - Primero, «Qué revisa Clover»: «Tu identidad: tu cédula y una selfie en vivo.» y «Tu premio: que exista, sea nuevo y tenga factura a tu nombre.» Cierra con la frase común de 2.9: «Clover revisa tu identidad y tu premio. Cuando trabajemos con un operador, tu rifa podrá sumar autorización, póliza y derechos.»
  - Título: «Cuatro reglas para cada rifa», con «Son las reglas de Clover. Te las mostramos todas antes de que pagues algo.» **Desaparecen la 01 (derechos) y la 06 (póliza).**
  - Quedan, sujetas a las dudas: «El premio vale al menos el 40 % del total de boletos que emites.»; «Puedes enviar a revisión máximo 2 rifas al mes.», con porqué «Cuentan por el mes en que envías cada rifa a revisión.»; «El premio es nuevo y tiene factura a tu nombre. Nunca dinero ni bienes usados.»; «El sorteo es a más de 30 días desde que creas la rifa.», con porqué «Da tiempo para revisar y vender sin afanes.» El título cuenta las reglas que de verdad se muestran.
  - Ejemplo: quedan dos filas, total emitido $ 80.000.000 y premio mínimo $ 32.000.000. Se van $ 11.200.000 y toda la frase del cierre con $ 1.120.000. El pie dice: «Además pagas la comisión de Clover. Antes de pagar ves cada valor en el simulador.»
  - En R6 nuevo, el enlace «Repasa las seis reglas» pasa a «Repasa las reglas».
- *Cinco garantías:* como en «Cómo queda».

**Se retira de lo local** — `w4-r1-*`, `w4-r1m*`, `r4-r1m`, `r4-hoja`, `w4-reglas*`, `w4-regla*`, `w4-ejemplo*`, `w4-ej-fila`, `w4-mano*`, `w4-franja*`, y las dos versiones paralelas del contenido (`Intro`, `TenAMano`, `EjemploEscritorio`, `EjemploMovil` y `Accion` con `movil`).

---

### R2 · Registro · `/registro`
**Hoy hace (lista de comprobación)**
- [ ] «Volver» lleva a `/bienvenida`. Título de barra «Crear cuenta». Paso 1 de 3 · Tu cuenta.
- [ ] «Crea tu cuenta de rifador» y «Te enviamos un código para confirmar que eres tú. No necesitas contraseña.»
- [ ] «¿Cómo quieres entrar?»: Correo o Celular (grupo de opciones con `aria-checked`). Cambiar de medio conserva lo escrito en el otro.
- [ ] Correo: teclado de correo, autocompletado, marcador `nombre@empresa.com`, ayuda «Aquí te llega el código y los avisos de tus rifas.»
- [ ] Celular: prefijo +57, teclado telefónico, autocompletado nacional, marcador `300 000 0000`, ayuda «Te enviamos el código por SMS.»
- [ ] «¿A nombre de quién vas a rifar?»: Persona natural o Persona jurídica, cada una con su explicación. Sin elección inicial con la API.
- [ ] Jurídica: razón social («Tal como aparece en la Cámara de Comercio.»), NIT («Con el dígito de verificación.»), nombre y cédula del representante legal.
- [ ] Jurídica: certificado de existencia y representación legal, expedido hace menos de 30 días, solo PDF hasta 10 MB; arrastrar y soltar, elegir archivo («Subir archivo» en celular), ver nombre y peso, y «Cambiar».
- [ ] El certificado se sube al verificar el código, cuando ya hay sesión.
- [ ] Jurídica: aviso «En el paso 2, el representante legal se verifica con su cédula y una selfie. Si no eres tú, ten a esa persona cerca.»
- [ ] Natural: nombre completo («Como aparece en tu cédula.») y número de cédula.
- [ ] Casilla de mayoría de edad, con la edad de `GET /parametros` («Soy mayor de edad» si no llega); con jurídica suma «y puedo actuar en nombre de esta empresa».
- [ ] Casilla de «Términos y condiciones para rifadores» y casilla de «Política de tratamiento de datos», separadas, cada una con enlace (`#terminos`, `#politica-datos`, sin destino hoy).
- [ ] Validación al enviar, con los 13 mensajes de `validarRegistro`: correo, celular, tipo, razón, NIT (vacío o formato), representante, su cédula (vacía, o entre 6 y 10 dígitos), certificado (falta, o no es PDF de 10 MB), nombre, cédula, mayoría, términos y datos.
- [ ] Resumen «Revisa N datos para seguir.» con enlaces a cada campo; recibe el foco y se anuncia (`role="alert"`). Singular con 1.
- [ ] Al corregir un campo se borra su error. Errores enlazados con `aria-invalid` y `aria-describedby`.
- [ ] «Continuar» pasa a «Enviando código…», con todo deshabilitado; luego va a `/registro?paso=codigo`.
- [ ] Error de red: «No pudimos enviar el código. Revisa tu conexión e inténtalo de nuevo.»; conserva lo escrito.
- [ ] Guarda contacto, medio y segundos de reenvío en la sesión del navegador (tolera que falle).
- [ ] «¿Ya tienes cuenta? Ingresar». En celular, franja fija e invitación a la app.
- [ ] Con el ejemplo sale lleno; con la API sale vacío.
- [ ] Estados: principal, `?estado=errores`, carga (4 barras), error de carga, enviando, error de red. Sin captura: persona natural, celular y formulario vacío.

**Qué la hace genérica o poco amigable**
- Es un solo formulario con cuatro temas distintos (cómo entras, quién eres, papeles y permisos): 1.790 px en celular (`R2-390.png`). D5 pide un tema por paso.
- Cada campo tiene contorno gris oscuro y la opción elegida contorno negro de 2 px: la pantalla es una malla de cajas.
- Valida solo al enviar: el error del NIT se descubre al final del recorrido.
- En `R2-768.png` no hay logo ni avance de pasos.
- `R2-1440.png` y `R2-768.png` están cortadas a 900 px: el `form` se desplaza por dentro y el capturador no lo mide (`capturar.mjs`, `FALTA`). No es un fallo de la pantalla.

**Cómo queda**
- *Jerarquía:* cabecera de alta con los tres pasos; H1 «Crea tu cuenta de rifador»; y **tres grupos separados por aire (32) y titular H2**, en la misma ruta y en este orden: «¿Cómo quieres entrar?», «¿A nombre de quién vas a rifar?» y «Tus permisos». Los campos del segundo grupo aparecen al elegir el tipo. No propongo dividirlo en rutas: es la misma llamada y la misma prueba. En escritorio, una columna de 560; razón social y NIT comparten fila.
- *Bloque protagonista:* ninguno, es un formulario.
- *Dock:* celular, «Continuar» en Trébol y debajo «¿Ya tienes cuenta? Ingresar». En escritorio, el botón va al final del formulario. *Vidrio:* solo el contenedor del dock.
- *Validación:* al salir del campo, con los mismos mensajes, y al enviar con el resumen de hoy.
- *Estados:* **errores**, campo sobre blanco con borde Rojo Alerta de 2 px, ícono y mensaje; el resumen en superficie hundida con ícono, título negro y enlaces Pino. **Enviando**, botón con carga. **Error de red**, aviso neutro encima del dock. **Carga**, esqueleto de etiqueta y campo; mejor, que el registro no espere ninguna carga (ver fallos).
- *Componentes:* cabecera → `Cabecera` y `BarraPasos`; medio → `Segmentado` como grupo de opciones **[pedir]**; campos → `Campo` y `Entrada`; tipo → `GrupoOpciones` y `Opcion` en tarjeta **[pedir]**; certificado → `CargaArchivo` con arrastrar y «Cambiar» **[pedir]**; permisos → `Casilla` con enlace dentro; avisos → `Aviso`; resumen de errores → `ResumenErrores` **[pedir]**.
- *Textos que cambian:* ninguno legal. «Persona jurídica» conserva el nombre y sube su explicación: «Las rifas van a nombre de tu empresa, con NIT y representante legal.»

**En los dos niveles** — Igual en los dos niveles. «Representante legal», «existencia y representación legal» y «Autorizo el tratamiento de mis datos» son nombres propios y se quedan.

**Se retira de lo local** — `CampoTexto`, `ErrorCampo`, `PasosBarra`, `CabeceraMovilAlta`, `BarraAlta`, `w4-opcion*`, `w4-casillas`, `w4-dos`, `w4-grupo*`, `w4-seg`, `r4-carga-fila`, `w4-archivo*`, `r4-registro`.

#### R2.1 · Código · `/registro?paso=codigo`
**Hoy hace (lista de comprobación)**
- [ ] «Escribe el código», con «Lo enviamos a …» o «Lo enviamos por SMS al +57 300 000 0000».
- [ ] «Cambiar correo» o «Cambiar celular» y «Volver» llevan a `/registro`.
- [ ] Seis casillas: avanza sola, Retroceso vuelve, pegar o autocompletar llena todo, solo cifras, selecciona al enfocar, Enter verifica, teclado numérico y `one-time-code`. Cada casilla dice «Dígito N».
- [ ] Verifica sola al completar las seis; también con «Continuar» («Verificando…»). Menos de seis: «El código tiene 6 dígitos.»
- [ ] Incorrecto: «El código no coincide. Te quedan 2 intentos.» (singular con 1); el foco vuelve a la primera y al escribir se empieza de cero.
- [ ] Tres intentos. Al agotarlos: «Superaste los intentos. Pide un código nuevo en 10:00.», con casillas y botón deshabilitados.
- [ ] Cuenta «Puedes pedir otro código en 00:45» (segundos de la API) y luego «Reenviar código», con «Te enviamos un código nuevo.» por 4 s, anunciado; devuelve los 3 intentos.
- [ ] «El código vence en 10 minutos.»
- [ ] Correcto: confirma y a los 400 ms pasa a `/identidad` sin dejar la pantalla en el historial.
- [ ] Error de red al verificar y al reenviar, con su texto. Invitación a la app en celular.
- [ ] Estados: principal, `?estado=codigo-incorrecto`, verificando, correcto, bloqueado, reenviado, error de red.

**Qué la hace genérica o poco amigable**
- Seis cajas de contorno iguales flotando en 900 px de blanco (`R2-codigo-1440.png`). La única acción real es leer el correo, y nada lo dice.
- Tres líneas de letra pequeña seguidas (reenviar, vence, cambiar) en tres estilos.
- El código correcto se confirma con un chulo Trébol sobre blanco (2,6:1) que dura 0,4 s.
- El foco no cae en la primera casilla al llegar.

**Cómo queda**
- *Jerarquía:* H1 «Escribe el código»; a quién se envió, con «Cambiar correo» en la misma línea; casillas grandes en superficie hundida; una línea de ayuda; «Reenviar código». Arriba, no centrado en el vacío: en celular el teclado tapa la mitad.
- *Bloque protagonista:* ninguno.
- *Dock:* «Continuar» en Trébol; con el teclado abierto queda justo encima. *Vidrio:* su contenedor.
- *Estados:* **incorrecto**, casillas con borde rojo sobre blanco y mensaje. **Correcto**, casillas en Menta con cifra Pino y el Giro una vez (420 ms). **Bloqueado**, casillas inactivas, y la cuenta y el reenvío dicen lo mismo (ver fallos). **Reenviado**, `Notificacion`.
- *Componentes:* `CodigoVerificacion` en `Campo como="grupo"`, `Cuenta`, `Notificacion`, `Boton`.
- *Textos que cambian:* ninguno.

**En los dos niveles** — Igual en los dos niveles.

**Se retira de lo local** — `cl-codigo`/`w4-codigo`/`r4-codigo*`, `r4-exito-codigo`, `w4-bloque480`, y la lógica de casillas de `PasoCodigo` que ya trae el componente.

---

### R3 · Verificación de identidad · `/identidad`
**Hoy hace (lista de comprobación)**
- [ ] Jurídica: «Verifica al representante legal» y «Andrés Gómez, como representante legal de Motos del Valle S.A.S. Lo haces una sola vez.» Natural: «Verifica tu identidad» y «…Tarda unos 3 minutos.»
- [ ] Cuatro pasos en orden, con estado Pendiente, Lista, «Toma la foto otra vez» o «Primero da la autorización»: cédula frente, cédula reverso, autorización de datos biométricos, selfie con prueba de vida. El actual lleva `aria-current="step"`.
- [ ] Se puede abrir cualquier paso; la selfie está bloqueada (`aria-disabled`) hasta autorizar.
- [ ] Al completar uno se abre solo el siguiente pendiente.
- [ ] Aviso «Tus fotos viajan cifradas y solo se usan para verificarte.», con «Cómo cuidamos tus datos» (sin destino).
- [ ] Cédula: tres consejos (original; superficie oscura; cuatro esquinas) y «Sirven la cédula amarilla con hologramas y la cédula digital.»
- [ ] Cédula: arrastrar, «Subir una imagen» (JPG o PNG hasta 10 MB), «Tomar foto», «Continúa en tu celular».
- [ ] Archivo que no es imagen: «No reconocemos una cédula colombiana. Usa la cédula original.» Muy pesado: «Pesa más de 10 MB.» Cortada: «No vemos las cuatro esquinas. Aleja un poco el celular.»
- [ ] Vista previa «Se lee bien», con «Leímos: Andrés Gómez · C.C. …» en el frente; «Usar esta foto» y «Tomar otra».
- [ ] Error: «Toma la foto otra vez», motivo anunciado, «Subir una imagen» y «Tomar otra vez».
- [ ] Permiso previo «Clover necesita tu cámara», cuatro usos, «Ahora tu navegador te pedirá el permiso.», «Continuar» y «Ahora no» (vuelve a donde estabas). Solo la primera vez y **solo tras un clic**.
- [ ] Cámara de la cédula con guía, «Buscando las cuatro esquinas…» anunciado, «Tomar foto» y «Subir una imagen».
- [ ] Cámara bloqueada: explicación, «Ya la activé», «Continúa en tu celular», «Subir una imagen» (solo cédula) y «Verifícate por videollamada».
- [ ] Autorización: «Tu cara, solo para verificarte»; para qué, quién, cuánto tiempo (90 días) y tus derechos; «No es obligatorio autorizarlo. Si no lo haces, te verificamos por videollamada.»; casilla sin marcar; «Lee la autorización completa» (sin destino); «Marca la casilla para autorizar.»; «Prefiero no autorizarlo» y «Autorizar y seguir» (deshabilitado sin la casilla).
- [ ] Selfie: tres consejos, «Empezar» y «Continúa en tu celular».
- [ ] Prueba de vida: cuatro instrucciones anunciadas (2,5 s cada una), óvalo con anillo de avance, «Paso 2 de 4», «Listo, procesando…», foto automática. Imagen en espejo. Sin audio.
- [ ] «Listo, ya tenemos tu selfie» y «Seguir».
- [ ] Celular: QR de 200, «El código vence en 10:00» con cuenta real, «Esperando tu celular…», «Mejor sigo en este computador» (reinicia la cuenta). En ensayo, dice que simula y a los 5 s da por lista la selfie.
- [ ] Resumen con cuatro miniaturas y «Lista».
- [ ] «Completa los cuatro pasos para enviar.»; «Enviar» deshabilitado hasta entonces; «Enviando tus fotos… No cierres esta pantalla.»; error «No pudimos enviar…» y «Reintentar». Luego va a `/identidad/estado`.
- [ ] Diálogo «Verifícate sin la selfie» (10 minutos; días hábiles de la API), «Volver» y «Pedir videollamada».
- [ ] «Más tarde» abre «¿Terminas después?», con «Terminar después» (a `/inicio`) y «Seguir verificando».
- [ ] La cámara se apaga al cambiar de paso, al terminar y al salir. Foco atrapado y Escape en los diálogos.
- [ ] `?paso=frente|reverso|selfie` abre solo lo que hay que corregir y da lo demás por listo. `?verificacion=` elige la respuesta en ensayo.
- [ ] Estados (9): principal, `frente-lista`, `reverso-error`, `autorizacion`, `permiso`, `camara-web`, `camara-bloqueada`, `celular`, `todo-listo`. Sin `?estado=`: cámara de la cédula, antes de la selfie, selfie lista, enviando, error de envío, los dos diálogos, carga y error. **No existen** código QR vencido ni «Cancelar» durante la selfie.

**Qué la hace genérica o poco amigable**
- **En celular y tablet el paso que toca hacer está debajo de todo.** En `R3-390.png` la tarea empieza a 800 px, después de la lista, el aviso y un «Enviar» gris. Al tocar un paso parece que no pasó nada.
- **Recortes a 1440:** «Continúa en tu celular» se sale de la tarjeta (`R3-1440.png`), «Autorizar y seguir» sale cortado y la casilla de autorización queda a medias bajo el pie, con «Lee la autorización completa» fuera de la vista (`R3-autorizacion-1440.png`). También se cortan la cédula (`R3-frente-lista-1440.png`), el óvalo (`R3-camara-web-1440.png`) y las miniaturas (`R3-todo-listo-1440.png`). La zona mide 358 px útiles y lo de adentro 400 fijos (`web.css:389, 416, 425`) con `overflow:hidden` (`web.css:267`).
- Tres botones compiten para una sola acción (dar la foto). En un celular, «Arrastra el archivo aquí» y «Continúa en tu celular» no tienen sentido, y «Tomar foto», que es lo natural, va de segundo.
- La selfie, el momento más delicado, va en un cuadro pequeño junto a una lista.
- «Enviar» deshabilitado está siempre a la vista, compitiendo con el paso.

**Cómo queda**
- *Jerarquía.* **Celular y tablet:** cabecera de alta, «Paso 1 de 4 · Cédula: frente» con barra de cuatro segmentos, y la tarea arriba. La lista de los cuatro pasos queda debajo, como «Tus cuatro pasos». **Escritorio (1040):** lista a la izquierda (320) y tarea a la derecha, con al menos 640 útiles. Los medios se adaptan al ancho (`aspect-ratio`), nada mide 400 fijo.
- *Una acción por paso:* en computador la principal es «Subir una imagen»; en celular, «Tomar foto». Las otras dos van debajo, como texto. «Continúa en tu celular» se conserva en los dos; en celular dice «Seguir en otro celular».
- *Enviar:* aparece como acción principal cuando los cuatro están listos. Mientras tanto queda la frase «Completa los cuatro pasos para enviar.» al pie de la lista.
- *Bloque protagonista:* ninguno en las fotos ni en la autorización. En la selfie, la cámara a sangre sobre negro hace ese papel, con el anillo Trébol.
- *Dock:* la acción del paso, en celular. En Trébol las que avanzan: «Usar esta foto», «Autorizar y seguir», «Seguir», «Enviar». *Vidrio:* contenedor del dock y controles sobre la cámara. **Nunca en la autorización:** su texto y su casilla van en sólido y completos, sin caja con desplazamiento interno.
- *Estados:*
  - **frente-lista:** la foto grande, con sello Menta «Se lee bien».
  - **reverso-error:** la foto, el motivo en rojo sobre blanco y una sola acción, «Tomar otra vez».
  - **autorizacion:** texto de lectura a 560, cuatro filas, casilla visible sin desplazarse por dentro. «Prefiero no autorizarlo» tiene el mismo tamaño que «Autorizar y seguir»: no se empuja a nadie.
  - **permiso:** cuatro filas y «Continuar»; «Ahora no» como texto.
  - **camara-web:** cámara a todo el ancho, instrucción en H2 encima, avance «2 de 4» y «Cancelar».
  - **camara-bloqueada:** qué pasó, «Ya la activé» y las salidas en lista.
  - **celular:** QR sobre blanco con margen, cuenta y espera. **Vencido (nuevo):** «El código venció» y «Generar otro».
  - **todo-listo:** cuatro miniaturas tocables para repetir y «Enviar».
  - **carga:** esqueleto de la lista y de la tarea. **error:** `EstadoError` con «Reintentar».
- *Componentes:* pasos → `BarraPasos` (celular) y `Lista` con estado (escritorio) **[pedir]** `ListaPasos` con paso bloqueado y con error; foto → `CargaArchivo` **[pedir]** con arrastrar, vista previa y dos alternativas; cámara → `MarcoCamara` (`documento` y `rostro`) **[pedir]** anillo de avance y pasos en `rostro`; QR → `QrMarcador`; diálogos → `Dialogo`; casilla → `Casilla`.
- *Textos que cambian:* «Selfie con prueba de vida» → «Selfie en vivo» en la lista. La autorización completa no se toca.

**En los dos niveles** — Igual en los dos niveles: la identidad se verifica siempre. «Autorización de datos biométricos» es de datos personales y se queda; en la barra corta conviene «Permiso para tu selfie» para no confundirla con la autorización de la rifa.

**Se retira de lo local** — `w4-zonas`, `w4-zona-izq`, `w4-lista-pasos`, `w4-fila-paso*`, `r4-fila-boton`, `w4-paso-abierto*`, `w4-vista*`, `w4-selfie*`, `r4-ovalo`, `w4-resumen-fotos`, `w4-mini-*`, `w4-carga`, `w4-consejos`, `w4-qr`, `w4-esperando`, `Anillo`, `CamaraTachada`, `VistaCedula`.

---

### R4 · Estado de la verificación · `/identidad/estado`
**Hoy hace (lista de comprobación)**
- [ ] «Cerrar» («Ir al inicio») lleva a `/inicio`. Los pasos del alta marcan la identidad como hecha solo si está aprobada.
- [ ] **Aprobada:** insignia ondulada, etiqueta «Aprobada», «Identidad verificada», «Andrés Gómez quedó verificado como representante legal de Motos del Valle S.A.S.» (natural: «Ya eres un rifador verificado.»).
- [ ] Aprobada: Enviada, Revisada y Aprobada con fecha y hora; «Qué sigue» (registra la cuenta; tu perfil muestra la insignia, la pone Clover y no se edita); «Continuar» a `/banco`.
- [ ] **En revisión manual:** «Estamos revisando tus datos» y su explicación («…no significa que haya un problema.»); hitos con «Desde …» y «Pendiente».
- [ ] En revisión: «Respuesta a más tardar» con fecha y hora de la API (días hábiles y festivos), y su pie; sin dato, «—».
- [ ] En revisión: «Mientras tanto» (puedes registrar la cuenta y preparar un borrador; para enviar necesitas la aprobación), «Continuar» a `/banco` e «Ir al inicio».
- [ ] **Videollamada:** «Elegiste verificarte por videollamada. Te escribimos a … para agendarla.», plazo «Hasta 3 días hábiles.»
- [ ] **Rechazada:** «Falta corregir una foto», «Lo demás quedó bien…», motivo, miniatura, «Cómo corregirlo» numerado, botón que lleva a corregir solo eso, «Puedes corregir y reenviar las veces que necesites.» y «¿Crees que es un error? Escríbenos».
- [ ] Cinco motivos con su botón y destino: reverso, frente, selfie, Cámara de Comercio (a `/registro`), cédula vencida (a soporte).
- [ ] Permiso de notificaciones: a los 600 ms, solo si el navegador no ha preguntado, la revisión es real y no viene de `?estado=`. «Ahora no» y «Activar notificaciones»; si se niega, agrega «Te avisaremos por correo a …».
- [ ] Línea de tiempo con `aria-current`; colores siempre con su nombre.
- [ ] Estados: aprobada (principal), `revision`, `rechazada`, `videollamada`, carga («Cargando el estado de tu verificación…») y error con «Reintentar». **No existe** «todavía no has enviado nada»: sale como error de carga.

**Qué la hace genérica o poco amigable**
- **Rota en celular.** En `R4-rechazada-390.png` el motivo va en una columna de dos palabras, el botón se sale por la derecha y tapa el texto, y «Escríbenos» no se puede leer ni tocar. En `R4-revision-390.png` «Ir al inicio» queda cortado. Las dos columnas nunca pasan a una (`app.css:181-182`, `web.css:299`, y el ancho 380 en `r4-estado.tsx:291`).
- El mejor momento del alta («Identidad verificada») se ve igual que un trámite: mismo tamaño, mismos hitos.
- En la revisión, la única pregunta es «¿cuándo me responden?» y la fecha está en una caja gris de 20 px, a la derecha.
- En la rechazada, la lista de fechas va antes que el motivo.

**Cómo queda**
- *Jerarquía (una columna de 640 en todos los anchos):* bloque con el estado y su dato, qué hacer, y al final la línea de tiempo.
- *Bloque protagonista:*
  - Aprobada → **Verde Menta**, insignia ondulada grande y «Identidad verificada». El Giro una vez.
  - En revisión y videollamada → **Verde Menta**, «Respuesta a más tardar» y la fecha como cifra: «06/03/2025 · 18:00».
  - Rechazada → **ninguno**. Titular negro, motivo a tamaño de cuerpo grande y pasos. No se castiga con color.
- *Dock:* celular, la acción única: «Registrar mi cuenta», «Corregir la foto del reverso». *Vidrio:* su contenedor.
- *Estados:* **carga**, esqueleto del bloque y tres filas. **Error**, `EstadoError`. **Sin enviar (nuevo),** «Aún no has enviado tu verificación» y «Verificar mi identidad» a `/identidad`: el dato ya llega (`null`), solo que hoy se trata como error.
- *Componentes:* `Bloque`, `CifraMonumental tamano="precio"` para la fecha, `InsigniaVerificado`, `Etiqueta`, `Pasos`, `Lista`, `Dialogo`, `EstadoVacio`, `EstadoError`.
- *Textos que cambian:* «Continuar» → «Registrar mi cuenta» (dice a dónde va). «Estamos revisando tus datos» → «Estamos revisando tu identidad». «Falta corregir una foto» solo cuando el motivo es una foto; si no, «Tenemos que revisar algo contigo», y «Lo demás quedó bien» solo en las fotos.

**En los dos niveles**
- La pantalla es igual y ninguno de sus textos promete autorización, póliza ni derechos. «Representante legal» se queda.
- *Verificada por Clover:* una precisión. En este nivel el equipo también revisa **la rifa** a mano, así que «En revisión manual» se presta a confusión. En R4 la etiqueta dice «Identidad en revisión» y la frase «Para enviar una rifa a revisión necesitas la verificación aprobada.» pasa a «Para enviar una rifa necesitas tu identidad verificada.» Sirve para los dos niveles.

**Se retira de lo local** — `Hito`, `Filas`, `w4-estado*`, `w4-hitos`, `w4-tiempo`, `w4-motivo`, `w4-mini`, `w4-numerada`, `w4-filas`, `w4-acc-estado`, `r4-caja-insignia`, `r4-estado*`.

---

### R5 · Datos bancarios · `/banco` (alta) y `/cuenta/banco` (menú)
**Hoy hace (lista de comprobación)**
- [ ] «¿Dónde te enviamos el dinero?» y «Aquí te desembolsamos lo recaudado después de entregar el premio. La cuenta debe estar a nombre de …» («a tu nombre», si es natural).
- [ ] Titular en solo lectura, con NIT o C.C., candado «No se puede cambiar» y «Es el titular verificado. Por seguridad, no se puede cambiar.»
- [ ] Banco (lista `BANCOS`), «Elige tu banco». Tipo: Ahorros o Corriente.
- [ ] Número de cuenta y confirmación: teclado numérico, sin autocompletar, y **no deja pegar en la confirmación**.
- [ ] Certificación bancaria: menos de 30 días, a nombre del titular, solo PDF hasta 10 MB; arrastrar, elegir y «Cambiar». Se sube al elegirla («Subiendo la certificación…») y se guarda su referencia. Mensajes de la API si no sirve.
- [ ] Aviso: «Revisamos que la certificación coincida con el titular y el número. Si después cambias de cuenta, te pediremos un código y una certificación nueva.»
- [ ] Validaciones: «Elige el banco.», «Elige si es de ahorros o corriente.», «Escribe el número de cuenta completo.» (6 a 20 dígitos), «Los números de cuenta no coinciden. Revísalos.», «Sube la certificación bancaria.» Lleva el foco al primer error.
- [ ] Titular que no coincide: aviso con el nombre, explicación, «Subir otra certificación» y «Guardar» deshabilitado.
- [ ] «Guardar» pasa a «Guardando…» y «Reintentar»; error «No pudimos guardar. Revisa tu conexión; lo que escribiste sigue aquí.» Deshabilitado mientras sube.
- [ ] Guardada: «Cuenta guardada. La confirmamos en máximo 1 día hábil.», anunciado. En el alta, a los 1,5 s va a `/inicio`.
- [ ] Alta: «Lo hago después» abre «¿Lo dejas para después?» («…necesitas la cuenta antes de enviarla a revisión.»), con «Ir al inicio» y «Registrar ahora».
- [ ] Alta: «Volver» con cambios sin guardar abre «¿Sales sin guardar?», con «Salir sin guardar» y «Seguir aquí».
- [ ] Menú: «Cuenta / Cuenta bancaria», mismo formulario vacío, aviso a la derecha (debajo por debajo de 1024), sin «Lo hago después».
- [ ] Estados: principal, `?estado=titular`, `?estado=despues`, carga, error, subiendo, guardando, guardada, error de red, `R5-menu`. **No existe** «ya tienes una cuenta registrada».

**Qué la hace genérica o poco amigable**
- **Desde el menú no se ve la cuenta que ya registraste** (`R5-menu-1440.png`): pide todo de cero, como si no hubiera ninguna, aunque `rifador.cuentaBancaria` trae banco, tipo, últimos cuatro dígitos y si está confirmada. Para quien entra a comprobar a dónde le llega la plata, es alarmante.
- **Recortes:** en `R5-768.png` el tipo de cuenta se sale 112 px del formulario; en `R5-despues-390.png` el diálogo se sale y «Registrar ahora» queda cortado.
- Es la pantalla del dinero y nada transmite seguridad: el candado es un ícono gris y el aviso clave va de último.
- En el menú, doble titular: «Cuenta bancaria» y «¿Dónde te enviamos el dinero?», ambos grandes. El menú la llama «Datos bancarios».

**Cómo queda**
- *Alta. Jerarquía:* H1 «¿Dónde te enviamos el dinero?», una frase, el titular como línea verificada (sin caja, con insignia), y dos grupos: «Tu cuenta» y «Tu certificación». El aviso va junto a la certificación. Una columna de 560.
- *Menú, con cuenta (nuevo estado, con datos que ya llegan):* primero la cuenta en uso, «Banco de ejemplo · Corriente · termina en 4321», con su estado («Confirmada» o «La estamos confirmando») y «Cambiar cuenta», que abre el formulario de hoy.
- *Menú, sin cuenta:* el formulario directo.
- *Bloque protagonista:* ninguno en el formulario. En el menú con cuenta, **Verde Pino** con «···· 4321» en grande: es confianza, no saldo.
- *Dock:* celular, «Guardar» en Trébol y, en el alta, «Lo hago después». En el menú se une a las pestañas (cápsula de dos pisos). *Vidrio:* solo ese contenedor.
- *Estados:* **titular**, archivo y explicación sobre blanco, texto en rojo solo en la primera línea. **Subiendo**, avance en la fila del archivo. **Guardada**, `Notificacion` y, en el menú, vuelve a la cuenta en uso. **Carga** y **error**, con la forma del formulario.
- *Componentes:* `Campo`, `Entrada`, `Selector`, `Segmentado` como opciones **[pedir]**, `CargaArchivo` **[pedir]**, `Aviso`, `Dialogo`, `Notificacion`, `Bloque`, `CifraMonumental tamano="precio"`.
- *Textos que cambian:* unificar en «Cuenta bancaria» el menú y el título. Los demás se quedan.

**En los dos niveles** — Igual en los dos niveles.

**Se retira de lo local** — `ErrorBanco`, `w4-lectura*`, `w4-fila-banco`, `r4-fila-banco`, `w4-carga-banco`, `w4-form-menu`, `w4-col-9`, `r4-reticula-banco`, `r4-toast-zona`, `w4-aviso-titular`, `w4-aviso-error`, `r4-leyendo`.

---

### R6 · Inicio · `/inicio`
**Hoy hace (lista de comprobación)**
- [ ] «Hola, Motos del Valle» (razón social sin «S.A.S.») y fecha «Lunes 30/11/2026».
- [ ] Ventas de hoy: 38 boletos y $ 3.040.000, «En todas tus rifas en venta.» En escritorio, además, lo de hoy por cada rifa.
- [ ] Con cero ventas: «Hoy aún no hay ventas. Compartir tu rifa ayuda.», con «Compartir» (`/rifas/{id}?estado=compartir`).
- [ ] Rifas activas con su cuenta y «Ver todas mis rifas».
- [ ] Rifa en venta: estado, título, sorteo con fecha y hora, lotería, días que faltan, autorización, barra con `role="progressbar"`, «640 de 1.000 boletos · 64 %», recaudo $ 51.200.000 y disponibles 342 (descuenta reservados). Toda la tarjeta lleva a su panel.
- [ ] Rifa en trámite (En revisión, Con observaciones, Radicada, Autorizada): estado, título, «Enviada a revisión el …»; lleva a su revisión.
- [ ] Cupo: segmentos con nombre accesible, «1 de 2», «Te queda 1 rifa en noviembre», «Cuentan por el mes en que envías la rifa a revisión.» y «Crear rifa».
- [ ] Sin cupo: «Ya creaste 2 rifas en noviembre. Podrás crear otra desde el 01/12/2026.» y «Preparar un borrador».
- [ ] Pendientes, con su cuenta: preguntas sin responder, mensajes sin leer, un video en revisión (con fecha de envío) y registrar la cuenta si falta. Cada uno con su destino.
- [ ] Contadores en `null` (API sin módulo): no hay tarea.
- [ ] Nuevo: «Aún no tienes rifas», «Te guiamos paso a paso: premio, boletos, sorteo, evidencias y póliza. La revisamos contigo antes de publicarla.», pendientes «Completa tu perfil público» y «Registra tu cuenta bancaria», y «Repasa las seis reglas». El menú muestra cupo y contadores de ese caso.
- [ ] Campana con punto, asistente, invitación a la app en celular.
- [ ] Estados: principal, `?estado=nuevo`, `?estado=sin-cupo`, carga («Cargando tu inicio…»), error con «Reintentar». Sin variante para verlos: día sin ventas, varias rifas, API con `null` y sin pendientes.

**Qué la hace genérica o poco amigable**
- El 45 % del escritorio es un regalo gris de 352 px (`R6-1440.png`). La plata de hoy va arriba a la derecha, en 16 px y en gris.
- La cifra grande es «38 boletos» y no los $ 3.040.000: al revés de lo que el rifador quiere saber.
- Los pendientes van de últimos: en `R6-768.png` empiezan a 1.260 px.
- «Crear rifa» sale dos veces en escritorio y tres en celular, y es el botón más fuerte aunque haya cuatro personas esperando respuesta.
- La línea «38 boletos · $ 3.040.000» se repite idéntica cuando solo hay una rifa.
- En `R6-nuevo-1440.png`, 770 px vacíos con un regalo y **ningún botón**: el siguiente paso está en otra caja.

**Cómo queda**

*1. El bloque protagonista: Verde Menta, a todo el ancho del área, primero en los tres anchos.* Dos mitades sin caja adentro (una debajo de la otra en celular):
- **Cifra:** rótulo «Vendiste hoy», **$ 3.040.000** en monumental (72 en escritorio; 56 en celular, y baja de escala si no cabe, nunca se parte) y «38 boletos en tus rifas en venta».
- **Siguiente paso:** rótulo «Sigue con esto», el primer pendiente en H2 («Responde 4 preguntas») y su botón **negro** con el verbo («Responder»). Negro y no Trébol: Trébol sobre Menta da 2,1:1 y el botón se pierde. En R6 no hay botón Trébol.

*2. Qué es «el siguiente paso».* Un solo orden, de lo que frena la plata a lo que puede esperar:

| Orden | Pendiente | Botón | De dónde sale |
| --- | --- | --- | --- |
| 1 | Verificación rechazada o sin terminar | «Corregir» / «Verificarme» | `pendientes` de la API |
| 2 | Rifa con observaciones | «Corregir» | `pendientes` |
| 3 | Rifa lista para publicar | «Publicar» | `pendientes` |
| 4 | Falta la cuenta bancaria | «Registrar cuenta» | `cuentaBancaria` o `pendientes` |
| 5 | Preguntas sin responder | «Responder» | contador |
| 6 | Mensajes sin leer | «Leer» | contador |
| 7 | Video por corregir | «Corregir» | `pendientes` |
| 8 | Borrador a medias | «Terminar» | `pendientes` |
| 9 | Completar el perfil público | «Completar» | variante nueva |
| 10 | Nada pendiente, con rifa en venta | «Compartir» la que se sortea primero | rifas |
| 11 | Nada pendiente, sin rifa en venta | «Crear rifa», o «Preparar un borrador» si no hay cupo | cupo |

«Tu video está en revisión» **no es un paso**: nadie puede hacer nada. Va en la lista, sin botón y con su fecha.

*3. Los casos del bloque.*

| Caso | Titular del bloque | Apoyo |
| --- | --- | --- |
| Con ventas hoy | **$ 3.040.000** | 38 boletos en tus rifas en venta |
| Con rifas en venta, sin ventas hoy | El siguiente paso en H1. Sin pendientes: «Comparte tu rifa» | «Hoy aún no hay ventas. Compartir tu rifa ayuda.» |
| Solo rifas en trámite | El siguiente paso, o «Tu rifa está en revisión», con «Ver estado» | «Enviada a revisión el 27/11/2026» |
| Nuevo, sin rifas | **«Crea tu primera rifa»**, con «Crear rifa» | «Aún no tienes rifas. Te guiamos paso a paso…» |
| Sin cupo y sin nada en venta | «Prepara tu próxima rifa», con «Preparar un borrador» | «Podrás crear otra desde el 01/12/2026.» |

**Nunca aparece $ 0 en grande.**

En «nuevo» manda «Crea tu primera rifa» aunque falten el perfil y la cuenta: el alta ya permite preparar la rifa. Esos dos quedan de primeros en la lista. Si la verificación está rechazada, gana la verificación.

*4. Con la API, mensajes y preguntas en `null`.* `null` no es cero ni es una tarea: **no sale en el bloque ni en la lista**, y el menú sigue con «—». La pantalla no se queda sin siguiente paso porque usa `inicio.pendientes`, que **la API ya entrega y hoy la web ignora**: observaciones, por publicar, verificación, cuenta y borrador. Si tampoco hay pendientes, el paso es «Compartir». La sección «Pendientes» desaparece cuando está vacía.

*5. Varias rifas activas.*
- El bloque suma todas; lo de hoy por rifa pasa a cada tarjeta («Hoy: 38 boletos · $ 3.040.000»), así no se pierde y no se repite.
- Orden: en venta, por fecha de sorteo más cercana; luego cerradas y sorteadas; luego en trámite, con las que esperan algo de ti primero.
- **Una:** tarjeta ancha. **Dos o tres:** tarjetas iguales en dos columnas desde 1200, una columna por debajo. **Cuatro o más:** filas compactas (miniatura, título, recaudo, avance, días). Se muestran todas.
- Una rifa sale **una sola vez** (se junta por `id`; hoy se duplica con la API).
- Si falla `obtenerVentas` de una rifa, su «Hoy» dice «—», no 0.

*6. Tarjeta de rifa activa.* Orden de lectura: **recaudo $ 51.200.000** en 28/32; título; barra fina con «640 de 1.000 boletos · 64 %»; «Faltan 46 días» destacado y «Sorteo 15/01/2027 · 23:00 · Lotería de Medellín»; «342 disponibles»; sello. Imagen: foto a sangre arriba si la hay. **Sin foto, miniatura de 88 y no banda a sangre**: un marcador Menta grande competiría con el bloque Menta.

*7. Lo demás.* Escritorio ≥ 1280: rifas a la izquierda; a la derecha (360 a 440), «También tienes pendiente» y al final el cupo. Celular y tablet: bloque, rifas, pendientes, cupo e invitación a la app descartable.
- *Cupo:* una línea pequeña, «Te queda 1 rifa en noviembre», con segmentos, «1 de 2», su nota y «Crear rifa» como botón suave.
- *Dock:* ninguno. La acción vive en el bloque, que ya está arriba; las pestañas quedan solas. *Vidrio:* pestañas y cabecera al desplazar.
- *Estados:* **carga**, esqueleto del bloque (en hundida, no en Menta), dos tarjetas y tres filas. **Error**, `EstadoError` con «No pudimos cargar tu inicio.» y «Reintentar», sin bloque. **sin-cupo**, cambia la línea del cupo; el bloque sigue igual.
- *Componentes:* bloque → `Bloque tono="menta"`; cifra → `CifraMonumental`; acción → `Boton`; tarjeta → **[pedir]** `TarjetaRifaPropia` (la `TarjetaRifa` del sistema es la del comprador: manda el precio); avance → `Progreso`; imagen → `FotoPremio`; sello → `SelloGarantias` **[pedir]** en dos niveles; pendientes → `Lista` y `ElementoLista`; cupo → `Progreso` por segmentos **[pedir]**; invitación → `Aviso` descartable **[pedir]**.
- *Textos que cambian:* «VENTAS DE HOY» → «Vendiste hoy». «Responde 4 preguntas sobre la moto» → «Responde 4 preguntas» (hoy dice «la moto» aunque sea otro premio), con singular. «Faltan 1 días» → «Falta 1 día» y «Se sortea hoy». «Pendientes» → «También tienes pendiente».
- *Pruebas que deben seguir pasando:* región «Ventas de hoy» como nombre accesible, «38 boletos» como texto propio, «Aún no tienes rifas», «0 de 2» y «2 de 2», región «Pendientes» y enlace «Preparar un borrador».

**En los dos niveles**
- *Verificada por Clover:* donde va «Res. 0000 de 2026», la tarjeta dice **«Verificada por Clover»**. No existen Radicada ni Autorizada. El trámite es En revisión → Con observaciones → aprobada → En venta. El pendiente 3 dice «Tu rifa «…» está aprobada. Publícala para empezar a vender.» El vacío dice «Te guiamos paso a paso: premio, boletos, sorteo y evidencias. La revisamos contigo antes de publicarla.» (sin póliza). **Las cifras de R6 no cambian:** recaudo, boletos y avance son ventas.
- *Cinco garantías:* el sello dice «5 garantías · Res. 0000 de 2026».
- *Conviven:* cada tarjeta lleva su propio sello; el bloque suma las dos sin distinguir. **Sin el dato de nivel, la tarjeta no lleva sello.**

**Se retira de lo local** — `Escritorio` y `Movil` (dos árboles del mismo contenido), `RifaGrande`, `RifaMovil`, `RifaEnCurso`, `VentasHoy`, `TarjetaCupo`, `Segmentos`, `Tareas`, `Progreso`; `w4-inicio`, `w4-col-izq/der`, `w4-rifa-g*`, `w4-rifa-v*`, `w4-rifa-r`, `w4-ventas-v`, `w4-tarjeta-m`, `w4-cupo*`, `w4-segmentos`, `w4-tareas`, `w4-movil-saludo`, `w4-vacio-rifas`, y las reglas de `app.css:153-169`.

---

### Mis rifas · `/rifas`
**Hoy hace (lista de comprobación)**
- [ ] Grupos por estado, con su cuenta y en orden: En venta, Con observaciones, En revisión, Radicada, Autorizada, Ventas cerradas, Sorteada, Premio entregado, Liquidada. Los vacíos no salen.
- [ ] Cada fila lleva a la pantalla de su estado (`rutaDeRifa`).
- [ ] En trámite: «Enviada a revisión el …». Las demás: sorteo con fecha y hora, y lotería.
- [ ] En venta: barra con nombre propio («Boletos vendidos de Moto…») y «640 de 1.000 boletos · 64 % · $ 51.200.000».
- [ ] «Rifas anteriores», con cuenta y enlace «Historial y cuenta»: estado, sorteo, lotería, vendidos, «Boleto ganador N.º 0815» (cifras según el tamaño) y «Premio entregado 02/10/2026». Cada una lleva a `/historial`.
- [ ] Rejilla de una a tres columnas.
- [ ] Vacío: «Aún no tienes rifas», texto y «Crear rifa».
- [ ] Estados: principal, vacío (solo con la API), carga («Cargando tus rifas…»), error con «Reintentar». Ninguno tiene `?estado=`: hace falta para vacío y carga.

**Qué la hace genérica o poco amigable**
- Cinco tarjetas idénticas con el mismo regalo (`MisRifas-1440.png`): la única que hoy da plata pesa igual que una liquidada en marzo.
- **Se parten las cifras:** «$ / 51.200.000» en `MisRifas-1440.png` y «64 / %» en `MisRifas-390.png`.
- En las anteriores, el dato útil (vendidos, ganador, entrega) es una frase de 12 px con cuatro cosas.
- El estado se dice dos veces: en el título del grupo y en la etiqueta.
- No hay forma de encontrar un borrador: no aparece aquí ni en Inicio.

**Cómo queda**
- *Jerarquía:* H1 «Mis rifas». Primero las que están en curso, como **tarjetas de rifa propia** (la misma de R6: recaudo, avance, días). Luego, los grupos en trámite y cerradas como filas. Al final, «Rifas anteriores» en filas densas sin caja: título, sorteo, vendidos, ganador y entrega en columnas desde 1024; dos líneas en celular.
- La etiqueta de estado queda solo en las tarjetas; en las filas lo dice el grupo.
- *Bloque protagonista:* ninguno. Es una lista, y la suma del día ya está en Inicio.
- *Dock:* ninguno («Crear» está en las pestañas). *Vidrio:* pestañas y cabecera al desplazar.
- *Estados:* **vacío**, Patrón Giro, «Crea tu primera rifa», texto de hoy y «Crear rifa». **Carga**, dos tarjetas y tres filas. **Error**, con «Reintentar».
- *Componentes:* `TarjetaRifaPropia` **[pedir]**, `Lista` y `ElementoLista`, `Etiqueta`, `Progreso`, `EstadoVacio`, `EstadoError`, `Esqueleto`.
- *Textos que cambian:* sin ganador vendido, «Sin boleto ganador vendido»; sin fecha de entrega, la línea no sale.

**En los dos niveles**
- *Verificada por Clover:* los grupos Radicada y Autorizada no salen, porque ninguna rifa llega a esos estados. Las tarjetas y filas en venta dicen «Verificada por Clover». El vacío pierde «y póliza».
- *Cinco garantías:* como hoy; la fila de una rifa Autorizada suma su número.
- *Conviven:* no se separan por nivel. Cada una lleva su sello.

**Se retira de lo local** — `Fila`, `FilaRifa`, `FilaPasada`, `claseEtiqueta`, `r4-mis-rifas`, `r4-fila-rifa`, `r4-avance`, `r4-vacio-rifas`, `w4-seccion-cab`, `w4-pila-*`.

---

### Marco común · todas las rutas con sesión, y las sueltas
**Hoy hace (lista de comprobación)**

*Menú lateral abierto (≥ 1200)*
- [ ] Logo, «Cerrar menú» (se contrae a la franja, se recuerda entre visitas y el foco pasa a «Abrir menú»), «Crear rifa».
- [ ] Diez destinos en cuatro grupos: Inicio, Mis rifas, Mensajes, Perfil; Contenido (Videos, Preguntas); Herramientas (Asistente de Clover, Respuestas automáticas); Cuenta (Historial y cuenta, Datos bancarios). Actual con `aria-current`.
- [ ] Contadores de mensajes y preguntas: «8 sin leer», «4 sin responder»; `null` dice «—» («sin dato»); 0 no se muestra.
- [ ] Cupo («Te queda 1 rifa en noviembre», o el texto sin cupo con su fecha) y ficha con iniciales, nombre e insignia de verificado.

*Franja (768 a 1199, menú contraído y crear rifa)*
- [ ] «Abrir menú», «Crear rifa», cuatro principales arriba y seis abajo; nombre al pasar el cursor o enfocar. En ≥ 1200 reabre el menú; por debajo, o en crear rifa, abre el panel.

*Panel de menú (< 1200)*
- [ ] Menú completo superpuesto, foco atrapado; se cierra con Escape, con la X, tocando el velo o eligiendo; devuelve el foco.

*Barra de pestañas (< 768)*
- [ ] Inicio, Mis rifas, Crear, Mensajes (con cuenta o «—»), Perfil. Preguntas y Asistente marcan Mensajes; Videos, Respuestas, Historial y Banco marcan Perfil. Respeta el área segura.

*Cabecera*
- [ ] Escritorio: migas o fecha, H1, acciones de la página, campana (con punto y «hay nuevas») y asistente (abre su panel; no sale en `/asistente`).
- [ ] Celular: logo, campana, «Abrir menú». `sinCabeceraEnMovil` esconde el título.

*Invitación a la app (< 768)*
- [ ] «Sigue tus rifas desde la app de Clover.», «Abrir la app» (`#abrir-app`, sin destino) y cerrar.

*Sesión reemplazada*
- [ ] Al recibir `SESION_REEMPLAZADA`: candado, «Abriste Clover en otro dispositivo», mensaje de la API anunciado, «Por seguridad, solo puedes tener una sesión abierta a la vez.» e «Ingresar de nuevo» (a `/bienvenida`). No se cierra con Escape ni con el velo.

*Página no encontrada*
- [ ] «No encontramos esta página», «Puede que el enlace esté incompleto o que la página ya no exista.» e «Ir a Inicio».

*Banda de ensayo*
- [ ] «Entorno de ensayo · Ninguna compra es real», fija arriba, solo con `NEXT_PUBLIC_CLOVER_ENSAYO=1`; la mesa descuenta sus 29 px.

*General*
- [ ] «Saltar al contenido», `lang="es-CO"`, títulos de pestaña con plantilla, `/` redirige a `/inicio`.
- [ ] Estados comunes: `Cargando` (4 barras iguales, con texto oculto), `ErrorCarga` (sin rojo, con «Reintentar») y `Vacio`.
- [ ] Capturas: `Menu-abierto` (390 y 768), `Menu-contraido` (1440), `Sesion-reemplazada`, `NoEncontrada`. La banda de ensayo no tiene captura.

**Qué lo hace genérico o poco amigable**
- **La campana no hace nada.** Tiene punto de «hay nuevas» y no tiene acción, en escritorio ni en celular (`marcos.tsx:409, 446`). El punto es fijo: lo pone la pantalla, no un dato.
- **El diálogo de sesión se sale en celular** (`Sesion-reemplazada-390.png`): el mensaje queda cortado. Es el mismo fallo de todos los diálogos cuando la ventana es más angosta que su ancho fijo (480 o 560).
- En la franja (`R6-768.png`) hay once íconos sin nombre, y en tablet no hay cursor para verlos.
- En celular, dos cabeceras y la invitación ocupan 180 px (`MisRifas-390.png`), y la invitación **vuelve en cada pantalla**: el cierre no se recuerda.
- «No encontrada» no tiene logo ni menú: no parece de Clover (`NoEncontrada-1440.png`).
- En `Menu-abierto-390.png` el cupo queda pegado a la ficha.

**Cómo queda** (aplica 2.4, 2.5 y 2.6 de REDISENO; aquí solo lo que falta decir)
- *Menú abierto:* igual a 2.4. Contador en texto Pino a la derecha, sin globo. Cupo y ficha fijos abajo; los destinos se desplazan si falta alto.
- *Franja de 88:* «Crear» primero, como círculo negro. Nombres cortos: Inicio, Rifas, Mensajes, Perfil, Videos, Preguntas, Asistente, Respuestas, Historial, Banco. El nombre accesible sigue completo («Mis rifas», «Respuestas automáticas»…). Con menos de 900 px de alto quedan los cinco principales y «Menú».
- *Panel:* hoja lateral sólida de 320, velo, sin vidrio.
- *Pestañas:* `Vidrio` claro; el contador, en negro con texto blanco; «—» con el mismo tamaño, sin fondo.
- *Cabecera:* campana y asistente con nombre. En celular el asistente sigue a un toque en el menú, como hoy.
- *Invitación a la app:* tarjeta en Inicio e Historial; al cerrarla se recuerda.
- *Bloque protagonista:* ninguno en el marco.
- *Sesión reemplazada:* diálogo centrado (hoja inferior en celular), sin X, un solo botón negro.
- *No encontrada:* logo, Patrón Giro, H1, texto y «Ir a Inicio», alineado a la izquierda en 560. Sin menú, porque puede no haber sesión.
- *Banda de ensayo:* **negro con texto blanco, 12/16**, una línea. No usa Amarillo: ese es solo de la reserva.
- *Estados comunes:* se retiran `Cargando`, `ErrorCarga` y `Vacio` y se usan los del sistema. Cada pantalla declara su esqueleto.
- *Componentes:* `MenuLateral` **[pedir]** con acción arriba, contraer, franja, panel y pie; `BarraPestanas conjunto="rifadores"` **[pedir]** contador `null`; `Cabecera`; `Vidrio forma="barra"`; `HojaInferior`; `Dialogo` **[pedir]** sin salida; `BandaEnsayo`; `EstadoError`; `EstadoVacio`; `Esqueleto`; `Avatar`; `InsigniaVerificado`; `Cuenta`.
- *Textos que cambian:* «Datos bancarios» → «Cuenta bancaria». Rótulos de grupo en minúscula.

**En los dos niveles** — Menú, pestañas, sesión, no encontrada y ensayo: iguales. Solo cambia la descripción del sitio (`app/layout.tsx:16`): «Crea, vende y cierra tus rifas legales en Clover.» → «Crea, vende y cierra tus rifas en Clover.» Sirve para los dos, porque no se puede saber el nivel antes de cargar.

**Se retira de lo local** — `MenuLateral`, `Riel`, `BarraPestanas`, `PanelMenu`, `CabeceraMovil`, `InvitacionApp`, `MarcoEntrada`, `Cuenta`, `dialogo.tsx`, `estados.tsx`, y en estilos `w-riel`, `r-menu-*`, `r-riel-boton`, `r-tabbar*`, `w-cabecera*`, `w-invitacion`, `w-entrada*`, `w-velo`, `w-dialogo*`, `r-estado`, `r-cargando`, `r-ensayo`. Se conserva la lógica de memoria del menú contraído.

---

## 3.2 Crear rifa (R7 a R13 y TR1)

Fuentes: `apps/rifadores-web/src/locales/f5/`, `packages/datos-rifadores/src/simulador.ts`, las capturas `rediseno/antes/` y tres vistas de hoy a 1024, 1200 y 1280 (esos anchos no están en las capturas). «D» es la dirección; «Común» es `REDISENO.md` §2. Las cifras se comprobaron **ejecutando** `simular()`.

Los dos niveles de garantías se nombran así: **Verificada** («Verificada por Clover») y **Cinco** («Cinco garantías»).

---

### Marco del asistente · `/crear/*` (los seis pasos)

**Hoy hace (lista de comprobación)**

Navegación y avance
- [ ] Seis pasos con ruta propia: Premio, Números y precio, Sorteo, Evidencias, Póliza, Resumen.
- [ ] Paso actual con `aria-current="step"`; pasos hechos con check y «(hecho)» para lector; los futuros no son enlace.
- [ ] Tocar un paso hecho guarda y navega. «Paso N de 6 · Nombre».
- [ ] Tarjeta del borrador: miniatura, nombre («Rifa sin nombre» si falta) y etiqueta «Borrador». Los nombres con guion no se parten.
- [ ] «Paso anterior» (no sale en el paso 1) guarda y vuelve, sin validar.
- [ ] «Siguiente» valida; si falla, se queda y marca los errores; si pasa, guarda con el paso más avanzado y navega.
- [ ] «Siguiente» puede estar deshabilitado, con ayuda enlazada por `aria-describedby`.
- [ ] Menú en franja (modo enfoque) también en escritorio; «Abrir menú» abre el panel completo.

Guardado
- [ ] «Guardado HH:MM», «Guardando…», «Sin conexión. Guardamos al volver.» en región `aria-live`.
- [ ] «Guardar y salir»: guarda, aviso «Guardamos tu borrador. Lo encuentras en Mis rifas.» y a los 1,5 s va a Inicio.
- [ ] El estado se conserva entre pasos (vive en `crear/layout.tsx`). Si algo cambió mientras se guardaba, no se pisa.
- [ ] Al entrar se lee el borrador guardado, las reglas, el cupo, la sesión (titular y NIT, ensayo, «hoy» del servidor).

Asistente de Clover
- [ ] Botón «Asistente de Clover · Inteligencia artificial» con `aria-expanded`; su panel reemplaza al simulador; Escape lo cierra. «Redactar con el asistente» (R7) abre el mismo.

Simulador (`simulador.tsx`)
- [ ] «Simulador · Las cuentas cambian al instante.»
- [ ] Total emitido con su cuenta (1.000 boletos × $ 80.000). Premio mínimo con su porcentaje y origen.
- [ ] Estado de la regla: «Elige la cantidad y el precio en el paso 2.», «No cumple. Faltan $ X de valor de premio.», «Cumple. Tu premio está justo en el mínimo.», «Cumple. Tu premio supera el mínimo.», y «Si subes el precio o la cantidad, el premio ya no alcanza.».
- [ ] «Pagas por adelantado»: total (anunciado con `aria-live`), derechos, comisión, póliza, cada uno con porcentaje, base y origen.
- [ ] Con póliza propia: «Póliza propia · $ 0 · No la pagas en Clover».
- [ ] Gastos de administración e impuesto de timbre **solo si la API los publica**; el timbre dice «No aplica: los derechos no superan $ X» cuando es 0.
- [ ] «Derechos y comisión se ajustan a lo que vendas al cerrar. La póliza no se devuelve.» (nombra gastos y timbre si existen).
- [ ] «Lo que te queda» en dos escenarios (todo y el parcial de las reglas, 60 %): boletos, ventas, te quedan, ganancia estimada, «Después de restar el premio».
- [ ] «Lo que te desembolsamos, menos lo que pagaste por adelantado. Son estimaciones: lo que vendas depende de tu rifa.»
- [ ] «Ver el cálculo completo» (inactivo sin datos) abre «Cómo se calcula» con dos pestañas y «Cerrar»: ventas, pasarela, devolución de derechos, de comisión y de cargos, «Te desembolsamos», «Pagaste por adelantado», te quedan, valor del premio, ganancia. Si no hay ajuste: «Ajuste de derechos y comisión · $ 0 · Ya pagaste lo justo».
- [ ] «Porcentajes de ejemplo. Los valores finales los confirma Clover.», «Pasarela de pagos: 2,9 % de lo vendido.» y «Los boletos que no se vendan no participan en el sorteo.»
- [ ] En R7 solo se calcula la póliza; en R12 el cálculo de los dos escenarios sale completo y sin «Pagas por adelantado» (va en el formulario).
- [ ] Si incumple el 40 %, las cuentas se ocultan: «Las cuentas aparecen cuando la rifa cumpla la regla del 40 %.»

Por ancho
- [ ] ≥ 1280: 248 + formulario + 376. 1024–1279: 220 + formulario + 320. 768–1023: sin pasos. < 768: todo apilado, sin pasos ni hora de guardado.

Estados
- [ ] Cargando y error con «Reintentar» (sin `?estado=`). Guardando, guardado, sin conexión.
- [ ] **No existen y hacen falta:** aviso visible de «sin conexión» en celular y tablet; aviso de que «Guardar y salir» falló; ganancia negativa.

**Qué la hace genérica o poco amigable**
1. La misma plata está contada tres veces (adelanto, te quedan, ganancia) y nunca como una resta. Hay que abrir otro panel para entender de dónde salen los $ 59.440.000.
2. **En tablet el asistente no se puede usar.** De 768 a 1023 el simulador tapa el formulario: `R7-768`, `R8-768`, `R9-768`, `R10-768`, `R11-768`, `R12-768`. En `R8-768` los botones caen encima de las cifras.
3. **De 1024 a 1280 el formulario está cortado**: mide 640 fijos y no cabe. A 1024 no se ve la opción «10.000» ni «Tu premio»; a 1200 y 1280 «10.000» y «Cambiar» salen partidos. La tarjeta «Si vendes el 60 %» también se corta a 1024 y 1200.
4. En celular, la cabecera, la invitación, las migas, «Guardar y salir» y el asistente gastan 306 de 844 px antes del primer campo. No hay avance, y «Siguiente» queda al final de hasta 4.200 px (`R9-390`, `R12-390`).
5. El simulador no avisa si con el 60 % se pierde plata: solo muestra un número con signo menos.

**Cómo queda**

*Lo primero que se ve:* el título del paso y su primera decisión. A su lado, una sola cifra: lo que te quedan.

**La cuenta (nivel Cinco, moto MT-03, 1.000 × $ 80.000, premio $ 32.000.000)**

Selector arriba: **Si vendes todo | Si vendes el 60 %** (el porcentaje sale de `reglas.escenarioParcial`). Cambia toda la cuenta y se recuerda entre pasos.

| Línea | Si vendes todo | Si vendes el 60 % | De dónde sale (a un toque) |
| --- | ---: | ---: | --- |
| Vendes | $ 80.000.000 | $ 48.000.000 | 1.000 (600) boletos × $ 80.000 |
| menos Pasarela de pagos | − $ 2.320.000 | − $ 1.392.000 | 2,9 % de lo vendido · Valor de Clover |
| menos Derechos de explotación | − $ 11.200.000 | − $ 6.720.000 | 14 % de lo vendido · Fijado por ley |
| menos Comisión Clover | − $ 6.400.000 | − $ 3.840.000 | 8 % de lo vendido · Valor de Clover |
| menos Póliza | − $ 640.000 | − $ 640.000 | 2 % del premio · Valor de Clover · no cambia con las ventas |
| **Te quedan** (bloque Verde Pino) | **$ 59.440.000** | **$ 35.408.000** | |
| menos el premio | − $ 32.000.000 | − $ 32.000.000 | Lo que escribiste en el paso 1 |
| **Ganas** (estimado) | **$ 27.440.000** | **$ 3.408.000** | |

Las dos columnas cuadran con `teQuedan` y `ganancia` de `simular()`. La resta directa (ventas − pasarela − derechos ajustados − comisión ajustada − cargos ajustados − póliza) da **siempre** `teQuedan`: se probó con 20.000 combinaciones y dos escenarios cada una, con póliza propia, gastos y timbre, y no hubo descuadres. No hace falta tocar `simulador.ts` en el nivel Cinco.

**Aparte: «Hoy pagas $ 18.240.000»**. Va debajo de la cuenta, en blanco, separado por aire y con una frase que evita restarlo dos veces: **«No es un cobro más: ya está restado arriba.»**

| Pagas hoy | | Si vendes todo te devolvemos | Si vendes el 60 % te devolvemos |
| --- | ---: | ---: | ---: |
| Derechos (14 % del total emitido) | $ 11.200.000 | $ 0 | $ 4.480.000 |
| Comisión (8 % del total emitido) | $ 6.400.000 | $ 0 | $ 2.560.000 |
| Póliza (2 % del premio) | $ 640.000 | No se devuelve | No se devuelve |
| **Total** | **$ 18.240.000** | **$ 0** | **$ 7.040.000** |

- Con «todo»: «Si vendes todo, no hay nada que devolver: pagaste lo justo.»
- Con el 60 %: «Te devolvemos $ 7.040.000 al cerrar. La póliza no se devuelve.»
- El desembolso se conserva como última línea del detalle: «Al cerrar te transferimos $ 77.680.000» (todo) o «$ 53.648.000» (60 %: $ 46.608.000 de ventas sin pasarela + $ 7.040.000 devueltos). Desembolso menos lo pagado hoy = te quedan.

**Dónde queda cada cosa**
- **«Fijado por ley» y «Valor de Clover, puede cambiar»:** en la segunda línea de cada fila. Un solo botón, «Ver de dónde sale cada valor», abre todas las segundas líneas; reemplaza a «Ver el cálculo completo». En R12 están siempre abiertas. «Porcentajes de ejemplo. Los valores finales los confirma Clover.» queda siempre visible al pie.
- **Regla del 40 %:** primera línea, antes de la cuenta, porque es una condición y no un costo. Cumple: chip Menta «Tu premio cumple el mínimo: $ 32.000.000» y, al tocarlo, total emitido, 40 %, y la frase de «justo en el mínimo» o «supera». No cumple: la cuenta se reemplaza por el aviso (ver R8).
- **Gastos de administración y timbre:** filas propias después de Derechos, solo si `simular()` las trae. Ejemplo con gastos del 1 %: − $ 112.000 (todo) y − $ 67.200 (60 %); te quedan $ 59.328.000 y $ 35.340.800; hoy pagas $ 18.352.000. El timbre puede existir en «todo» y ser $ 0 en el 60 % porque los derechos bajan del umbral: la fila se queda y dice «No aplica: los derechos no superan $ X».
- **Póliza propia:** la fila sigue, en $ 0, «No la pagas en Clover». Te quedan $ 60.080.000 (todo) y $ 36.048.000 (60 %); hoy pagas $ 17.600.000.
- **Si pierdes:** la última fila pasa de «Ganas» a **«Pierdes $ 4.752.000»**, en negro con ícono de alerta y sin rojo (caso real: premio de $ 40.000.000 vendiendo el 60 %). Es un dato que ya existe (`ganancia < 0`).

*Bloque protagonista:* Verde Pino con «Te quedan» y la cifra. Es el único bloque de color pleno de R7 a R12: los formularios no llevan otro.

**Anchos** (el menú en franja mide 88)

| Ancho | Avance | Formulario | La cuenta |
| --- | --- | --- | --- |
| ≥ 1440 | Columna de 232, con borrador y guardado al pie | 1 columna central, hasta 720 | Columna de 360 fija, siempre abierta |
| 1024–1439 | **Barra de pasos horizontal arriba** (vidrio al desplazar): seis nombres con su marca, y el guardado a la derecha | Flexible (unos 536 a 1024) | Columna de 360 fija |
| 768–1023 | La misma barra: nombre del actual y números de los demás | Todo el ancho, hasta 640, centrado | **No va en columna:** línea de resumen en el dock; se abre como hoja lateral derecha de 400 |
| < 768 | Barra compacta: «Paso 2 de 6 · Números y precio», seis segmentos y «Guardado 10:48». Al tocarla se abre la lista de pasos | Todo el ancho, márgenes de 20 | Línea de resumen en el dock; se abre en hoja inferior |

En 768–1023 las tres cosas no caben juntas: el formulario manda, el avance es una línea y la cuenta es una cifra que se abre.

*Dock (vidrio claro el contenedor, botones sólidos)*
- **Escritorio:** «Paso anterior» (suave) a la izquierda; ayuda y «Siguiente» (Trébol) a la derecha.
- **768–1023:** resumen a la izquierda, botones a la derecha, en una fila.
- **Celular, de arriba abajo:** (1) línea de resumen de 48 sobre franja **blanca sólida**, porque lleva precios; (2) botón circular «Paso anterior» y «Siguiente» a todo el ancho; (3) las pestañas.
- **La línea de resumen lleva dos pares, no una frase corrida:** «Pagas hoy **$ 18.240.000**» | «Si vendes todo, te quedan **$ 59.440.000**» y flecha arriba. Tiene que nombrar el escenario: sin eso, los $ 59.440.000 parecen seguros. Es un botón: «Abrir la cuenta completa. Pagas hoy…, te quedan…».
- Con el teclado abierto quedan el resumen y «Siguiente»; se esconden las pestañas. Así, al escribir el precio en R8 se ve cambiar la plata.
- Sin datos todavía: «La cuenta aparece en el paso 2» (y en R7, «Póliza $ 640.000»).

*Vidrio:* dock y barra de pasos. **No:** la cuenta, las cifras, los campos ni las hojas.

*Cabecera:* «Crear rifa», el guardado, «Guardar y salir» y el asistente (con nombre en ≥ 1024; ícono con etiqueta accesible por debajo). En celular, «Guardar y salir» es el botón de cerrar de la barra, con ese nombre para lector y como texto en la lista de pasos.

*Estados*
- **Carga:** esqueleto con la forma del paso, la barra de pasos y la cuenta.
- **Error:** «No pudimos cargar tu borrador. Lo que guardaste sigue ahí.» y «Reintentar».
- **Sin conexión:** la hora cambia por «Sin conexión. Guardamos al volver.», con ícono, en todos los anchos.
- **Falla al salir:** no sale; «No pudimos guardar. Tus cambios siguen en esta página.» y «Reintentar».
- **Asistente abierto:** panel de 400 sobre la columna de la cuenta (≥ 1024) u hoja (menos). La línea del dock sigue visible.

*Componentes del sistema por parte*
- Avance → `BarraPasos` **[pedir ampliar]**; lista de pasos → `Lista` y `ElementoLista`.
- Cuenta → `Simulador` **[pedir rehacer]**: hoy calcula por su cuenta, no resta el premio y no conoce lo que se paga hoy.
- Selector → `Segmentado`. Hoja → `HojaInferior`; hoja lateral **[pedir]**. Dock de tres pisos **[pedir]**.
- Avisos → `Notificacion`; error → `EstadoError`; carga → `Esqueleto`; borrador → `Etiqueta`.

*Textos que cambian*
- «Pagas por adelantado» → «Hoy pagas». «Ganancia estimada» → «Ganas (estimado)». «Te desembolsamos» → «Al cerrar te transferimos».
- «Regla legal» → «Fijado por ley». «Supuesto» → «Valor de Clover, puede cambiar».
- «Simulador» → «Tu cuenta» (el nombre accesible sigue diciendo «Simulador de la rifa»).

**En los dos niveles**
- *Verificada por Clover:* **cinco pasos**: 1 Premio, 2 Números y precio, 3 Sorteo, 4 Evidencias, 5 Resumen. «Paso 2 de 5». Los números siguen de corrido, sin hueco.

  **Quien tenía un borrador de 6 pasos:** el paso se traduce por **nombre**, no por número. Del 1 al 4 quedan iguales; Póliza (5) y Resumen (6) llevan a Resumen (5). `/crear/poliza` redirige a `/crear/resumen`. Al entrar ve una sola vez: «Ahora son 5 pasos. Para esta rifa ya no pedimos póliza. Lo demás sigue como lo dejaste.» La póliza que cargó no se borra ni se cobra. Si una rifa pasa de 5 a 6, el paso nuevo aparece sin marcar: «Falta un paso: Póliza».

  **La cuenta**, comprobada con `simular()` con derechos y póliza en 0:

  | Línea | Si vendes todo | Si vendes el 60 % |
  | --- | ---: | ---: |
  | Vendes | $ 80.000.000 | $ 48.000.000 |
  | menos Pasarela de pagos | − $ 2.320.000 | − $ 1.392.000 |
  | menos Comisión Clover | − $ 6.400.000 | − $ 3.840.000 |
  | **Te quedan** | **$ 71.280.000** | **$ 42.768.000** |
  | menos el premio | − $ 32.000.000 | − $ 32.000.000 |
  | **Ganas** (estimado) | **$ 39.280.000** | **$ 10.768.000** |

  Hoy pagas **$ 6.400.000** (solo la comisión). Si vendes el 60 % te devolvemos $ 2.560.000; al cerrar te transferimos $ 49.168.000 (todo: $ 77.680.000).

  Las filas de derechos, póliza, gastos y timbre **no aparecen**, ni en $ 0: un cero sugiere que existen. «Fijado por ley» no aparece en ninguna parte. La nota queda «La comisión se ajusta a lo que vendas al cerrar.» Dock: «Pagas hoy $ 6.400.000 | Si vendes todo, te quedan $ 71.280.000».
- *Cinco garantías:* como en «Cómo queda».

**Qué se le explica al rifador** (mismo bloque en R7, R12 y R13; en R7, plegable)
- Título: **«Qué revisa Clover hoy»**. «Verificamos tu identidad y tu premio. Una persona del equipo aprueba cada rifa antes de que salga a la venta. Tus compradores verán «Verificada por Clover».»
- **«Qué llega cuando haya operador»**. «Las rifas podrán tener también autorización con su número, póliza y pago de derechos. Hoy no te los pedimos ni te los cobramos. Todavía no hay fecha.»

**Se retira de lo local** — `Simulador`, `PanelCalculo`, `SimuladorConCalculo`, `TarjetaEscenario`, `FilasCalculo`, `NotaComun`; `M`, `ChipOrigen`, `ChipSupuesto`, `conMono`, `monoNumeros`; `Aviso` y `useAvisoBreve`; clases `w-crear*`, `w5-sim*`, `w5-esc*`, `w5-negra*`, `w5-calc*`, `w5-des*`, `w5-seg*`, `w5-pasos*`, `w5-paso*`, `w5-borrador*`, `w5-barra*`, `w5-mono`, `w5-chip*`, `r5-toast-zona`, y las reglas de `w-crear` en `app.css` 97, 113–114, 133–134, 202 y 214–220.

---

### R7 · Premio · `/crear/premio`

**Hoy hace (lista de comprobación)**
- [ ] Título «¿Qué vas a rifar?» y «Cuéntanos del premio. Así lo verán los compradores.»
- [ ] Cupo: «Al enviarla a revisión, esta rifa usa 1 de tus 2 rifas de noviembre.»
- [ ] Reglas del premio: «Nuevo, sin uso.», «Con factura a nombre de {titular}.», «Nada de dinero, bienes usados, armas, alcohol ni tabaco.»
- [ ] «Qué no se puede rifar» abre un panel con 9 prohibiciones, «Si tu premio no encaja en ninguna categoría, escríbenos antes de crear la rifa.», «Escribir a soporte» (Mensajes) y «Entendido».
- [ ] Nombre: máximo 60, contador, ayuda «Marca, modelo y año. Sin precios ni promesas.»
- [ ] Categoría: lista de la API, solo las disponibles para crear; «· por validar»; «Cargando categorías…»; error con «Reintentar»; conserva una categoría vieja que ya no está en la lista.
- [ ] Descripción: máximo 600, contador, ayuda «Qué incluye, color, garantía y dónde se entrega.»
- [ ] «Redactar con el asistente», identificado como inteligencia artificial.
- [ ] Valor: solo dígitos, con separador de miles. «El valor de la factura, con IVA. Con él revisamos la regla del 40 % y calculamos la póliza.» Al cambiarlo se actualiza el valor asegurado de la aliada.
- [ ] Fotos: de 3 a 8; JPG, PNG o WEBP de hasta 10 MB; arrastrar varias o elegir; contador «5 de 8».
- [ ] Cada foto se sube al elegirla: «Subiendo…», «Falta 1 foto.» o «Faltan N fotos.»; si falla, sale de la lista con el mensaje de la API.
- [ ] Portada = la primera; se reordena arrastrando; quitar una por una («Quitar foto N»).
- [ ] Video opcional: uno, vertical, hasta 60 s, MP4 o MOV; ver nombre, duración y peso; cambiar y quitar; si falla vuelve el anterior.
- [ ] «Este video va en la ficha de la rifa. Los videos para Descubrir se suben aparte, cuando la rifa esté en venta.»
- [ ] «Subida de ejemplo: el archivo no sale de tu equipo.» solo con la fuente de ejemplo.
- [ ] Errores: nombre, categoría, descripción y valor vacíos; «Sube al menos 3 fotos del premio. Llevas N.»; «Espera a que terminen de subir las fotos.» / «…el video.». El foco va al primer campo con error.
- [ ] Diálogo «Tienes una rifa sin terminar»: nombre, fecha y hora; «Seguir con el borrador» (foco inicial y Escape) y «Empezar otra rifa» (descarta; si la API no deja, muestra su mensaje).
- [ ] Diálogo sin cupo: «Ya creaste 2 rifas en noviembre. Podrás crear otra desde el 01/12/2026.», «Puedes dejarla lista como borrador y enviarla desde esa fecha.», «Preparar un borrador»; cerrar lleva a Inicio. Detrás queda el mismo aviso.
- [ ] Estados: principal, `?estado=borrador`, `?estado=sin-cupo`; categorías cargando y con error; subiendo; errores de campo.
- [ ] **No existen y hacen falta:** formulario vacío revisable por `?estado=`; errores a la vista por `?estado=`.

**Qué la hace genérica o poco amigable**
1. La foto es lo que vende la rifa y va de séptima, después de cinco campos, en cuadros grises con un regalo.
2. Arrancar con una caja gris de reglas se siente como un trámite.
3. En `R7-390`, «Redactar con el asistente» tapa la ayuda de la descripción y «Elegir archivos» se sale de su recuadro; el nombre del video queda en «vi…».
4. En `R7-borrador-390` y `R7-sin-cupo-390` los diálogos se salen de la pantalla: se cortan «Seguir con el borrador» y la X de cerrar.
5. Reordenar fotos solo se puede arrastrando: no funciona con teclado ni bien en celular.

**Cómo queda**
- *Orden:* título → **fotos** (portada grande a la izquierda y las demás en tira) → nombre y categoría → valor → descripción → video. Es un cambio de orden, no de contenido.
- *Celular:* portada a todo el ancho, tira horizontal y un campo por fila.
- *Reglas del premio:* tres líneas sin caja bajo el título, con «Qué no se puede rifar».
- *Bloque protagonista:* el de la cuenta (Pino), que aquí dice «Tu cuenta aparece en el paso 2» y la póliza ya calculada.
- *Dock:* «Siguiente» (Trébol). *Vidrio:* dock y barra de pasos; en las fotos, botones de quitar y mover.
- *Estados:* sin fotos, zona Menta con Patrón Giro, «Sube 3 fotos o más» y «Elegir fotos». Subiendo, la foto real con velo y avance. Borrador y sin cupo: diálogo en escritorio, hoja inferior en celular con botones apilados.
- *Componentes:* campos → `Campo`, `Entrada`, `Selector`, `AreaTexto`; fotos → galería que se ordena **[pedir]** con `FotoPremio`; video → `CargaArchivo` **[pedir: miniatura y avance]**; diálogos → `Dialogo` y `HojaInferior`; prohibiciones → hoja lateral **[pedir]**.
- *Textos:* «Arrastra una foto para moverla. La primera es la portada.» → «La primera es la portada. Arrástralas o usa las flechas para ordenarlas.»

**En los dos niveles**
- *Verificada por Clover:* la ayuda del valor queda «El valor de la factura, con IVA. Con él revisamos que el premio alcance.» La cuenta dice solo «Tu cuenta aparece en el paso 2». Aquí va, plegado, «Qué revisa Clover hoy». La factura se sigue pidiendo: es la prueba del premio.
- *Cinco garantías:* como en «Cómo queda».

**Se retira de lo local** — `ErrorCampo`, `SeccionFotos`, los dos diálogos; `w5-soltar*`, `w5-foto*`, `w5-rejilla`, `w5-video*`, `w5-reglas`, `w5-vinetas`, `w5-cupo`, `r5-aviso-cupo`, `r5-panel*`, `r5-lista-no`, `r5-agregar-video`, `r5-foto-img`.

---

### R8 · Números y precio · `/crear/numeros`

**Hoy hace (lista de comprobación)**
- [ ] Cantidad: catálogo de la API (100, 1.000, 10.000); 100.000 «por validar» solo en ensayo, con su nota enlazada.
- [ ] Grupo de radios con flechas y un solo punto de tabulación.
- [ ] Ayuda por tamaño: «Boletos del N.º 0000 al N.º 0999. Gana el que coincida con las tres últimas cifras del premio mayor.» (y la regla con serie).
- [ ] Precio: solo dígitos, separador de miles, «En pesos, sin centavos.»
- [ ] «Con 1.000 boletos, el precio máximo para tu premio es $ 80.000.» (múltiplos de $ 100).
- [ ] «Tu premio: $ 32.000.000» y «Cambiar» (paso 1).
- [ ] Regla del 40 %: «Con este precio, el premio debe valer al menos $ 36.000.000. El tuyo vale $ 32.000.000. Baja el precio o la cantidad de boletos.», `role="alert"`, «Siguiente» deshabilitado y «Ajusta el precio o la cantidad para seguir.»
- [ ] Errores: «Escribe el precio del boleto.», «El precio debe ser mayor que $ 0.», con foco en el campo.
- [ ] La cuenta cambia al escribir.
- [ ] Estados: principal, `?estado=incumple`, `?estado=calculo-todo`, `?estado=calculo-60`; ensayo con 100.000.
- [ ] **No existen y hacen falta:** sin premio (paso 1 vacío); ganancia negativa.

**Qué la hace genérica o poco amigable**
1. Es la decisión de negocio más importante y ocupa un cuarto de la pantalla; el resto es blanco (`R8-1440`).
2. El precio, que se prueba varias veces, es un campo igual a cualquier otro.
3. El 40 % se dice dos veces, en rojo a la izquierda y en negro a la derecha, y la cuenta desaparece justo cuando uno la está ajustando.
4. En `R8-390` hay que bajar una pantalla entera para ver el efecto de cambiar el precio.

**Cómo queda**
- *Jerarquía:* cantidad en tarjetas grandes («1.000 boletos · 0000 a 0999») → **precio en cifra grande** (28/32) con el máximo debajo → «Tu premio $ 32.000.000 · Cambiar» → la cuenta.
- *Celular:* cantidad y precio en la primera vista, y el resumen del dock cambiando al escribir.
- *Bloque protagonista:* «Te quedan $ 59.440.000», Verde Pino, en la cuenta. Es la pantalla donde más importa.
- *Dock:* «Siguiente». *Vidrio:* solo el dock y la barra de pasos.
- *Estados:* **no cumple**, error en el campo y, en el sitio de la cuenta, «A tu premio le faltan $ 4.000.000» con el mínimo ($ 36.000.000) y el precio máximo ($ 80.000); la línea del dock dice «Tu premio no alcanza» con ícono, y «Siguiente» sigue apagado. **Sin premio:** «Primero dinos cuánto vale tu premio» y «Ir al paso 1». **Pérdida:** «Pierdes $ X si vendes el 60 %»; no bloquea.
- *Componentes:* cantidad → `GrupoOpciones` con `Opcion` en tarjeta **[pedir variante]**; precio → `Campo` y `Entrada` **[pedir tamaño grande]**; aviso → `Aviso`.
- *Textos:* «Gana el que coincida con…» se conserva: es la regla.

**En los dos niveles**
- *Verificada por Clover:* la cuenta sin derechos ni póliza (cifras en el marco). Si el 40 % sigue (duda 1), su origen dice **«Regla de Clover»**, nunca «Fijado por ley». El tamaño de 100.000 no se ofrece: necesita número aleatorio, que está apagado; en ensayo su nota sería «Tamaño en validación. Por ahora solo en ensayo.»
- *Cinco garantías:* como en «Cómo queda».

**Se retira de lo local** — `SelectorCantidad`, `conMonoBoletos`, `w5-seg*`, `w5-fila-campos*`, `w5-cuentas-gris`.

---

### R9 y TR1 · Sorteo · `/crear/sorteo`

**Hoy hace (lista de comprobación)**

Tipo de sorteo (TR1)
- [ ] «¿Cómo se elige al ganador?», «Elige una forma. No la puedes cambiar después de que la autoridad apruebe la rifa.»
- [ ] Lotería tradicional, con sus 4 puntos: tamaños permitidos, transmite la lotería, fecha de un sorteo de esa lotería a más de 30 días, registrar número y enlace.
- [ ] Número aleatorio en vivo: número comprobable, cualquier tamaño, transmisión obligatoria, día y hora a elección, costo **solo si las reglas traen un número**.
- [ ] Con 100.000 boletos la lotería se apaga: «No disponible para 100.000 boletos: el premio mayor tiene 4 cifras.»
- [ ] Aleatorio no disponible: apagado, «Pronto», motivo, «Avisarme cuando esté» («Te avisamos cuando esté disponible.» / «No pudimos guardar tu aviso. Inténtalo de nuevo.») y «Mientras tanto, las rifas de 100.000 boletos no se pueden crear.»
- [ ] Tocar una opción apagada explica por qué. Al cambiar de tipo y volver se recupera lo elegido.
- [ ] «En los dos, si el número cae en un boleto sin vender: no hay ganador en ese intento y debes pedir a la autoridad una nueva fecha. Clover te guía.»

Lotería y fecha
- [ ] Cuatro loterías con día de juego y primera fecha posible; «Todas sortean a las 23:00.» solo si coinciden.
- [ ] Al cambiar de lotería se borra la fecha: «Cambiaste a la Lotería de X. Juega los Y: elige una fecha de nuevo.»
- [ ] Calendario de dos meses; solo fechas válidas; flechas, Inicio, Fin y cambio de mes por teclado; no va antes del mes mínimo.
- [ ] Fecha apagada: explica «queda muy pronto» (con la primera fecha posible) o «no juega la Lotería de X. Elige un viernes.»
- [ ] Leyenda Disponible, Elegida, No disponible.
- [ ] «El sorteo debe quedar al menos 30 días después de radicar la solicitud de autorización.», «Contamos desde hoy (10/11/2026)», «más N días de revisión» si la API lo da, y «Si la radicación se demora, la fecha puede tener que cambiar.»

Día y hora (aleatorio)
- [ ] Cualquier día válido; hora cada 30 min dentro de la ventana (08:00 a 22:00).
- [ ] «Lo que implica»: transmisión en Clover y al menos dos redes (nombradas si vienen), enlace único, costo si existe, boleto sin vender.

Resumen
- [ ] «Tu sorteo»: tipo o lotería, día, fecha, hora («La fija la lotería.» o «La eliges tú, entre…»), cierre de ventas **leído del borrador guardado** (la app no lo calcula), regla del cierre con su origen, y desde cuándo se vende.
- [ ] Elegir fecha (y hora) guarda el borrador para recibir el cierre.
- [ ] «Cómo sale el número ganador»: texto de la regla, ejemplo «5427» → «N.º 0427» con las cifras subrayadas, y rango de boletos.
- [ ] Errores: «Elige una lotería.», «Elige la fecha del sorteo.», «Elige la hora del sorteo.», «Elige una hora entre las 08:00 y las 22:00.» y el caso sin tipo posible.
- [ ] Estados: principal, `?estado=aleatorio`, `?estado=aleatorio-no-disponible`, sin fecha, sin lotería, con ajuste por días de revisión.
- [ ] **No existen y hacen falta:** cierre «calculando» mientras se guarda; falla al guardar la fecha.

**Qué la hace genérica o poco amigable**
1. Tres decisiones (tipo, lotería, fecha) y cuatro bloques de explicación con el mismo peso: 1.953 px en escritorio y más de 4.200 en celular, donde la captura se corta (`R9-390`).
2. El resultado («viernes 15 de enero, 23:00») sale casi al final, en monoespaciada y dentro de una caja negra.
3. La regla de los 30 días aparece tres veces.
4. Ocho opciones con contorno negro seguidas (`R9-1440`); en `TR1-aleatorio-1440` el calendario son 59 casillas con borde.
5. El aviso «si cae en un boleto sin vender» interrumpe antes de elegir lotería.

**Cómo queda**
- *Jerarquía:* tipo en dos tarjetas cortas → lotería en filas → calendario → «Tu sorteo» → «Cómo sale el número ganador» (ejemplo a la vista, regla plegada).
- «Tu sorteo» se fija arriba del paso apenas hay fecha: «**Viernes 15/01/2027 · 23:00**, Lotería de Medellín. Las ventas cierran el 14/01/2027 a las 23:00.»
- Las explicaciones del tipo se ven solo en la opción elegida. La regla de los días va una vez, bajo el calendario; el toque en una fecha apagada sigue explicando.
- *Celular:* un mes a la vez con flechas; las loterías en filas de 56.
- *Bloque protagonista:* el de la cuenta. «Tu sorteo» va en blanco con cifra grande, para no competir.
- *Dock:* «Siguiente». *Vidrio:* dock y barra de pasos.
- *Estados:* **no disponible**, tarjeta en superficie hundida con «Avisarme cuando esté» dentro; **cambio de lotería**, aviso junto al calendario; **cierre en camino**, «Calculando el cierre…»; **falló al guardar**, «No pudimos guardar la fecha» y «Reintentar».
- *Componentes:* tipo y lotería → `GrupoOpciones` y `Opcion`; calendario → `Calendario` **[pedir: dos meses, aviso al tocar un día apagado, cambio de mes controlado]**; hora → `Selector`; ganador → `Numero` con cifras marcadas **[pedir]**; implicaciones → `Lista`.
- *Textos:* «Con una lotería tradicional» → «Con una lotería»; el resto igual.

**En los dos niveles**
- *Verificada por Clover:* el número aleatorio queda **apagado**, con el estado que ya existe, sin «Pronto» (sugiere una fecha):

  | Antes | Después |
  | --- | --- |
  | «Pronto» | «No disponible todavía» |
  | «Todavía no está disponible. Lo activamos cuando el operador y la autoridad aprueben el generador.» | «Todavía no está disponible. Por ahora, el ganador sale con una lotería.» |
  | «No la puedes cambiar después de que la autoridad apruebe la rifa.» | «No la puedes cambiar después de que Clover apruebe la rifa.» |
  | «…registras el número ganador y el enlace oficial.» | «…registras el número ganador y el enlace del resultado.» |
  | «…debes pedir a la autoridad una nueva fecha. Clover te guía.» | «…hay que fijar una nueva fecha. Clover te guía.» |
  | «…30 días después de radicar la solicitud de autorización.» | Depende de la duda 2. Por defecto: «El sorteo debe quedar al menos 30 días después de enviar la rifa a revisión.» |
  | «Si la radicación se demora, la fecha puede tener que cambiar.» | «Si la revisión se demora, la fecha puede tener que cambiar.» |
  | «Desde que publiques la rifa autorizada hasta el cierre.» | «Desde que publiques la rifa aprobada hasta el cierre.» |

  «Lo que implica» no aparece, porque es del aleatorio. El origen del cierre no dice «Fijado por ley».
- *Cinco garantías:* como en «Cómo queda»; el aleatorio depende de `reglas.sorteoAleatorio`, como hoy.

**Se retira de lo local** — `calendario.tsx`, `OpcionTipo`, `Punto`, `EjemploGanador`; `w5-cal*`, `w5-dias`, `w5-mes*`, `w5-leyenda`, `w5-opcion*`, `r5-tipo*`, `r5-pronto`, `r5-avisarme`, `r5-implica*`, `r5-tu-sorteo`, `r5-campo-hora`.

---

### R10 · Evidencias · `/crear/evidencias`

**Hoy hace (lista de comprobación)**
- [ ] «Pruebas del premio», «Con estos documentos verificamos que el premio es nuevo y es tuyo.», «2 de 3 listas» anunciado.
- [ ] Tres pruebas: Factura de compra, Serial del premio, Prueba de propiedad; cada una con Falta, Subiendo (con %), Lista o el error.
- [ ] Ayuda propia de cada una; la factura nombra al titular.
- [ ] Solo PDF, hasta 10 MB: arrastrar o elegir; se revisa antes de subir con los mensajes de la API.
- [ ] Archivo: nombre, peso, «Ver» (pestaña nueva), «Cambiar»; en curso, «Cancelar». Una respuesta vieja no pisa el archivo nuevo.
- [ ] Serial: chasis (17, contador, mayúsculas) y número de motor.
- [ ] Factura: vista previa (dibujo) y lectura del asistente con vendedor, comprador, número, fecha, producto, valor y chasis; «Coincide con tu cuenta» y «Coincide con el valor del premio»; «El asistente puede equivocarse. Revisa cada dato antes de confirmar.»; «Sí, usar estos datos» y «Corregir un dato».
- [ ] Errores: «Sube la factura de compra.», «Sube el PDF con el número de chasis.», «Sube la prueba de propiedad.», «Espera a que termine de subir el archivo.»; abre la primera que falla.
- [ ] «Subida de ejemplo…» solo con la fuente de ejemplo.
- [ ] Estados: principal, `?estado=error-tamano`, falta, subiendo, lista, error de la API.

**Modo corrección** (`?estado=correccion&rifa=…`, desde R13)
- [ ] «Corregir rifa», migas con la rifa, asistente. Sin pasos ni cuenta.
- [ ] «Observación del 12/11/2026» con el motivo.
- [ ] La observada dice «Por corregir»; las demás, «Lista · Sin cambios» con candado.
- [ ] Subir, cancelar, cambiar; errores de la API.
- [ ] «No tienes que pagar de nuevo.» y «Reenviar a revisión» (apagado sin archivo) → «Enviamos tu corrección.» → R13.
- [ ] Cargando y error con «Reintentar».
- [ ] **No existen y hacen falta:** falla al reenviar; varias pruebas observadas.

**Qué la hace genérica o poco amigable**
1. La lectura de la factura **es inventada**: «Distribuidora de motos (marcador)», «FE-0000» y «Motocicleta Yamaha MT-03» salen para cualquier premio, también con la API.
2. La vista previa es un dibujo gris: ocupa espacio y no muestra la factura.
3. Lista a la izquierda y detalle a la derecha obligan a ir y volver; en celular el detalle queda debajo de las tres tarjetas y el cambio no se ve.
4. `R10-390`: «2 de 3 listas» se corta en el borde.
5. **La corrección está rota en celular y tablet:** en `R10-correccion-correccion-390` y `-768` el contenido de 736 fijos se sale por la izquierda; no se lee el motivo.
6. Las ayudas hablan de «la moto» aunque se rife un televisor.

**Cómo queda**
- *Jerarquía:* título con «Llevas 2 de 3» → una lista vertical de tres pruebas que se abren en su sitio. La primera pendiente llega abierta; al quedar lista se cierra y se abre la siguiente.
- *Escritorio y celular:* el mismo patrón; en ≥ 1440 el chasis y el motor van en dos columnas.
- *Lectura del asistente:* solo si hay una lectura real; los datos en `Lista`, con lo que no coincide de primero.
- *Bloque protagonista:* la cuenta. *Dock:* «Siguiente». *Vidrio:* dock y barra de pasos.
- *Corrección:* columna única de 640. Arriba, lo que hay que hacer: «Sube de nuevo la factura» y el motivo; la zona de carga; las otras dos en una línea, «Serial y prueba de propiedad: sin cambios». **Sin bloque de color**: es una tarea. Dock con «No tienes que pagar de nuevo» y «Reenviar a revisión» (Trébol).
- *Estados:* error, en la misma fila, con el motivo y «Elegir otro archivo»; subiendo, avance fino en la fila; falla al reenviar, «No pudimos enviar tu corrección. El archivo sigue aquí.» y «Reintentar».
- *Componentes:* pruebas → lista que se abre en su sitio **[pedir]** con `CargaArchivo` **[pedir: arrastrar, avance, Ver y Cambiar]**; datos → `Datos`; observación → `Aviso`; carga de la corrección → `Esqueleto`.
- *Textos:* «Están en la factura y grabados en la moto.» → según la categoría (duda 11).

**En los dos niveles**
- *Verificada por Clover:* las tres pruebas y la corrección **siguen iguales**: son lo que sostiene «premio verificado». Cambia el subtítulo: «Con estos documentos, una persona de Clover verifica que el premio es nuevo y es tuyo.» En la corrección, «No tienes que pagar de nuevo.» sigue siendo cierto.
- *Cinco garantías:* como en «Cómo queda».

**Se retira de lo local** — `Soltar`, `Hoja`, `Estado`, `CambiarArchivo`; `w5-docs*`, `w5-doc*`, `w5-soltar-grande`, `w5-archivo*`, `w5-pdf*`, `w5-lectura`, `w5-corr*`, `w5-coincide`, `r5-doc-boton`.

---

### R11 · Póliza · `/crear/poliza`

**Hoy hace (lista de comprobación)**
- [ ] «Póliza del premio», «La póliza respalda que el ganador reciba su premio.»
- [ ] Requisito: cubrir al menos el valor del premio y estar vigente 4 meses después del sorteo (15/05/2027), marcado como supuesto.
- [ ] Dos caminos: aseguradora aliada («La pagas aquí, junto con los derechos y la comisión.») o póliza propia («Si ya tienes una que cumple el requisito.»).
- [ ] Aliada: «Cotizando con la aseguradora aliada…», tipo de póliza, valor asegurado, vigencia, prima $ 640.000 con 2 % y origen; «La aseguradora la expide cuando confirmemos tu pago. La prima no se devuelve.»; «Ver condiciones de la póliza».
- [ ] «Elegir esta póliza» → «Elegiste esta póliza. La pagas en el resumen.» y «Cambiar». «Siguiente» también la da por elegida.
- [ ] Propia: PDF (10 MB) con avance, Cancelar o Quitar; aseguradora, número, valor asegurado y «Vigente hasta» (DD/MM/AAAA).
- [ ] «Revisamos la póliza con la aseguradora antes de autorizar la rifa. No pagas póliza en Clover.»
- [ ] Errores: sin elegir modo; sin PDF o subiendo; aseguradora y número vacíos; «La póliza cubre $ X. Debe cubrir al menos $ Y, el valor del premio.»; «La póliza vence el X. Debe estar vigente al menos hasta el Y.»
- [ ] La cuenta cambia con la propia: hoy pagas $ 17.600.000.
- [ ] Estados: principal, `?estado=propia`, cotizando, elegida, errores.
- [ ] **No existen y hacen falta:** falla de la cotización; sin fecha de sorteo (hoy la vigencia sale «—»).

**Qué la hace genérica o poco amigable**
1. El requisito y la cotización repiten la cobertura y la vigencia: se lee dos veces lo mismo.
2. Hay tres maneras de decir que sí: elegir la opción, «Elegir esta póliza» y «Siguiente».
3. La prima, el único dato para decidir, está al final de la tarjeta.
4. En `R11-390` y `R11-propia-390` el «$» queda separado de «32.000.000».
5. «Arrastra el archivo aquí» no funciona en la póliza propia.

**Cómo queda**
- *Jerarquía:* una pregunta, «¿Cómo aseguras el premio?», con dos opciones que ya dicen el precio: «Con la aseguradora aliada · **$ 640.000**» y «Con mi póliza · $ 0 en Clover». Debajo, solo lo de la opción elegida.
- *Aliada:* «Cubre $ 32.000.000 hasta el 15/05/2027», tipo, condiciones y «La prima no se devuelve.» El requisito se dice una vez, sobre las opciones.
- *Propia:* PDF primero, después los cuatro datos; una columna en celular.
- *Bloque protagonista:* la cuenta. *Dock:* «Siguiente». «Elegir esta póliza» y su confirmación se funden con la opción: la función se conserva, el paso doble no.
- *Vidrio:* dock y barra de pasos.
- *Estados:* cotizando, esqueleto de la tarjeta; falla, «No pudimos cotizar. Puedes seguir y volver después, o subir tu póliza.» y «Reintentar»; sin fecha, «Elige la fecha del sorteo para saber hasta cuándo debe cubrir» y enlace al paso 3.
- *Componentes:* `GrupoOpciones`, `Opcion`, `Datos`, `CargaArchivo`, `Campo`, `Entrada` y campo de fecha **[pedir]**.
- *Textos:* «Prima» → «Lo que cuesta (prima)».

**En los dos niveles**
- *Verificada por Clover:* **este paso no existe.** No está en el avance, `/crear/poliza` lleva al Resumen, no se pide ni se cobra. No se muestra una versión apagada.
- *Cinco garantías:* como en «Cómo queda».

**Se retira de lo local** — `w5-opcion*`, `w5-dl`, `w5-nota`, `w5-archivo*`, `fechaDeTexto`, el esqueleto suelto.

---

### R12 · Resumen y pago · `/crear/resumen`

**Hoy hace (lista de comprobación)**
- [ ] «Revisa y paga», «Revisa tu rifa. Al pagar, la enviamos a revisión.»
- [ ] «Tu rifa», con «Editar» por sección: premio (categoría, fotos, video, valor); números (boletos, numeración, precio, total emitido, «Cumple la regla del 40 %»); sorteo (lotería o tipo, fecha, cierre, regla del ganador, nota de «Próximo a reprogramar»); evidencias (N de 3); póliza (modo, número, cobertura y vigencia).
- [ ] «Pagas ahora»: derechos, comisión, gastos y timbre si existen, póliza, total; porcentaje, base y origen de cada uno.
- [ ] «Al cerrar las ventas, ajustamos derechos y comisión a lo que vendas y te devolvemos la diferencia. La póliza no se devuelve.», «Si la rifa no se autoriza, te devolvemos los derechos y la comisión.» y «Porcentajes de ejemplo…»
- [ ] Medio de pago: PSE, tarjeta, Nequi, Daviplata; «Paga desde una cuenta o tarjeta a nombre de {titular}…»
- [ ] «Al pagar, se abre la pasarela de pagos. Clover no ve ni guarda los datos de tu banco ni de tu tarjeta.»
- [ ] Casilla 1: información y documentos verdaderos, premio nuevo y a su nombre. Casilla 2: reglamento de la rifa y términos para rifadores.
- [ ] «Al enviarla, usas 1 de tus 2 rifas de noviembre.»
- [ ] Barra: «Total a pagar $ 18.240.000» y «Pagar y enviar a revisión». Apagado si faltan casillas («Marca las dos casillas para seguir.»), sin cupo («Podrás enviarla desde el 01/12/2026.») o si incumple el 40 %.
- [ ] Pasarela en diálogo (simulada, sin campos de tarjeta) → velo «Confirmando tu pago… No cierres esta página.» → enviado.
- [ ] Rechazado: «Tu pago no se aprobó. No se hizo ningún cobro…» y «Intentar de nuevo». Cancelado: «No completaste el pago. Tu rifa sigue guardada como borrador.» Sin cupo: mensaje de la API.
- [ ] **Enviado:** «Tu rifa está en revisión», «Recibimos tu pago…», comprobante (número, valor, fecha y hora, medio), «Ver el estado de la revisión» y «Descargar comprobante» (.txt).
- [ ] Estados: principal, `?estado=enviado`; pasarela, confirmando, rechazado, cancelado, sin cupo (sin `?estado=`).
- [ ] **No existen y hacen falta:** faltan datos de un paso; pago sin confirmar.

**Qué la hace genérica o poco amigable**
1. Es el momento de pagar $ 18.240.000 y la cifra aparece tres veces con el mismo peso, entre 1.600 px de detalle.
2. La columna derecha repite los dos cálculos completos: unas 30 filas de números junto al botón de pagar.
3. **`R12-390` está rota:** se montan «N.º 0000 a N.º 0999» y «Precio del boleto»; «Factura, serial…» se encima con «3 de 3 listas» y «Editar»; el nombre de la moto se sale.
4. **`R12-enviado-390` está cortada por los dos lados:** no se lee «Tu rifa está en revisión» ni el valor pagado.
5. Al faltar algo de un paso anterior, la pantalla no lo dice.

**Cómo queda**
- *Escritorio:* izquierda, «Tu rifa» en cinco filas de una línea que se abren (cada una con «Editar»); luego **«Hoy pagas»** con su desglose abierto; medio; casillas. Derecha, la cuenta con las segundas líneas abiertas.
- *Celular:* «Hoy pagas $ 18.240.000» arriba, desglose, «Tu rifa» en filas, medio y casillas. La cuenta, en la hoja.
- *Bloque protagonista:* en R12 la decisión es pagar: el bloque **Verde Pino pasa a «Hoy pagas $ 18.240.000»** y en la cuenta «Te quedan» va en blanco con cifra grande. Uno solo, como pide D2.
- «Fijado por ley» y «Valor de Clover, puede cambiar» siempre visibles aquí.
- *Dock:* total y «Pagar y enviar a revisión» (Trébol). En celular el total reemplaza la línea de resumen. *Vidrio:* solo el dock.
- *Estados:* **faltan datos**, filas incompletas con ícono y «Completar», y el dock dice cuántas faltan; **confirmando**, pantalla completa Verde Pino con el símbolo; **rechazado, cancelado y sin cupo**, aviso junto al medio de pago; **sin confirmar**, «Estamos confirmando tu pago. No pagues otra vez.»; **enviado**, abajo.
- **Enviado:** bloque Verde Menta, «Tu rifa está en revisión»; debajo, «Pagaste $ 18.240.000» y el comprobante en `Lista`; qué sigue en tres pasos; dock con «Ver el estado de la revisión» y «Descargar comprobante».
- *Componentes:* `Resumen`, `ElementoLista`, `GrupoOpciones`, `Casilla`, `Pasarela` (con los medios que entregue la API, D9.4), `Aviso`; bloque de cifra **[pedir]**.
- *Textos:* «Pagas ahora» → «Hoy pagas». Las casillas y las notas de devolución no cambian.

**En los dos niveles**
- *Verificada por Clover:* no hay fila Póliza en «Tu rifa» ni derechos, póliza, gastos o timbre en el pago.
  - **«Hoy pagas $ 6.400.000»**: Comisión Clover, 8 % de $ 80.000.000. «Al cerrar las ventas, ajustamos la comisión a lo que vendas y te devolvemos la diferencia.»
  - «Si la rifa no se autoriza…» → «Si no aprobamos la rifa, te devolvemos la comisión.» (es el supuesto de hoy sin los derechos; duda 6).
  - Casillas: la 1 igual; la 2 igual **solo si** el reglamento de este nivel no habla de autorización, póliza ni derechos (duda 7). No se agrega ninguna.
  - Nota del sorteo: «…el sorteo se reprograma y Clover te avisa la nueva fecha.»
  - Antes de pagar va «Qué revisa Clover hoy» y «Qué llega cuando haya operador».
  - Enviado: «Recibimos tu pago. Una persona del equipo revisa el premio y las evidencias, y te avisamos aquí y por correo.» El comprobante dice «Comisión Clover», con ícono de recibo y no el de derechos pagados.
  - Si la comisión no se cobra por adelantado (duda 5), no hay medio de pago ni pasarela y el botón es «Enviar a revisión».
- *Cinco garantías:* como en «Cómo queda».

**Se retira de lo local** — `FilaPago`, `TuRifa`, `Pasarela`, `Enviado`; `w5-r12`, `w5-total-barra`, `w5-exito*`, `w5-centro`, `r5-pasarela*`, `r5-velo-negro`, `r5-aviso-negro`, `r5-enviado`, y los estilos en línea.

---

### R13 · Estado de la revisión · `/rifas/[id]/revision`

**Hoy hace (lista de comprobación)**
- [ ] Rifa: nombre, boletos, precio, fecha del sorteo y etiqueta de estado con ícono.
- [ ] Línea de tiempo con la historia real: Enviada, En revisión, Con observaciones, Corregida, Radicada ante el operador, Autorizada, En venta; fecha y nota por paso; «Ahora»; hecho, pendiente, resuelto o actual para lector.
- [ ] En revisión: «Revisamos el premio, las evidencias, la póliza y tu pago. Si falta algo, te avisamos aquí y por correo.»; corregida: «Revisamos tu corrección. Te avisamos aquí y por correo.»
- [ ] Con observaciones: «Qué corregir», prueba, motivo, «Lo demás está bien. No tienes que pagar de nuevo.», «Corregir» (R10 corrección). En celular: «Puedes corregirla aquí, en tu computador o en la app.»
- [ ] Radicada: «Clover radicó tu rifa ante el operador. Esperamos su respuesta.»
- [ ] Autorizada: número de resolución, «El operador autorizó tu rifa. Ya puedes publicarla.», «Ver la resolución», «Publicar rifa», «Ver cómo la verán los compradores».
- [ ] Sello con cinco garantías y sus números; insignia de rifador verificado.
- [ ] Publicar: diálogo con «Saldrá en Descubrir y en Rifas, y se abren las ventas.», cierre, sorteo, boletos; «Todavía no» y «Publicar ahora» («Publicando…»); aviso «Tu rifa está en venta.» y va al panel; si falla, «No pudimos publicar la rifa. Intenta de nuevo.»
- [ ] «Tu pago»: valor, fecha, comprobante; «Ver comprobante» en diálogo.
- [ ] «Así la verán los compradores»: título, boletos, precio, sello y «Juega con responsabilidad · +18 · Aplican condiciones».
- [ ] «¿Dudas? Escribir a soporte». Asistente. En celular, «Mis rifas» para volver y barra fija con la acción.
- [ ] Estados: `?estado=observaciones`, `?estado=autorizada`, en revisión, corregida, radicada, cargando, error.
- [ ] **No existen y hacen falta:** `?estado=` para en revisión y radicada; rifa ya en venta.

**Qué la hace genérica o poco amigable**
1. Lo que hay que hacer está a la derecha o abajo: en `R13-768`, «Corregir» queda después del pago y de soporte.
2. La autorización, el momento más esperado, es un número en monoespaciada dentro de una caja negra.
3. Seis pasos con el mismo peso; los tres futuros ocupan tanto como lo que pasa hoy.
4. La vista «Así la verán» muestra un regalo gris, no la rifa.

**Cómo queda**
- *Jerarquía:* estado con su frase y su acción → línea de tiempo compacta → pago → soporte.
- *Bloque protagonista*, según el estado: **Con observaciones**, Negro, «Sube de nuevo la factura» con el motivo y «Corregir»; **En revisión o Radicada**, Menta, «Estamos revisando tu rifa»; **Autorizada**, Verde Pino, «Tu rifa está autorizada», número y «Publicar rifa». El Trébol se reserva al botón.
- *Escritorio:* bloque a todo el ancho; debajo, línea a la izquierda y pago y sello a la derecha.
- *Celular y tablet:* una columna con el bloque de primero, y la acción en el dock.
- *Dock:* «Corregir» o «Publicar rifa»; ninguno en espera. *Vidrio:* dock y barra superior.
- *Estados:* carga con la forma de la pantalla; error con «Reintentar»; **ya en venta**, «Tu rifa está en venta desde el 21/11/2026» y «Ir al panel».
- *Componentes:* línea → `Pasos` **[pedir: estado «resuelto»]**; estado → `Etiqueta`; sello → `Garantias`; vista previa → `TarjetaRifa`; publicar → `Dialogo` (hoja en celular); comprobante → `Resumen`.
- *Textos:* «Radicada ante el operador» se conserva: es el nombre del hecho.

**En los dos niveles**
- *Verificada por Clover:*
  - **Línea:** Enviada → En revisión → (Con observaciones → Corregida) → **Aprobada por Clover** → En venta. No existen «Radicada ante el operador» ni «Autorizada», tampoco como pendientes.
  - Notas pendientes: «Aprobada por Clover: una persona del equipo aprueba tu rifa.» y «En venta: desde que la publiques.»
  - En revisión: «Una persona del equipo revisa el premio y las evidencias. Si falta algo, te avisamos aquí y por correo.»
  - Bloque de aprobada, Verde Pino: **«Clover aprobó tu rifa»**, «Ya puedes publicarla.», «Publicar rifa». Sin número, sin «Ver la resolución».
  - Sello: **«Verificada por Clover»**. En el detalle, las cinco: Rifador verificado y Premio verificado, cumplidas; «Esta rifa no tiene todavía autorización de operador», «…póliza» y «…pago de derechos», en gris y sin alarma.
  - «Tu pago»: «Pagaste $ 6.400.000 el 10/11/2026 · Comisión Clover».
  - Debajo, «Qué llega cuando haya operador». Una rifa aprobada **no sube sola** de nivel: el texto habla de rifas en general.
- *Cinco garantías:* como en «Cómo queda».

**Se retira de lo local** — `Chip`, `Linea`, `Sello`, `Pago`, `Detalle` y el doble `<main>`; `w5-tl*`, `w5-ahora`, `w5-detalle*`, `w5-pago`, `w5-sello*`, `w5-rifa-cab`, `w5-barra-movil`, `r5-movil*`, `r5-escritorio-solo`, `r5-revision`, `r5-rifa-movil`. `linea.ts` se queda (es lógica) y recibe el nivel.

---

## 3.3 Vender (R14, piezas para compartir, TR3 y R18)

Rutas de código relativas a `apps/rifadores-web/src/locales/f6/`. «D» es la dirección y «M» el manual.


---

### R14 · Panel de la rifa · `/rifas/[id]`

**Hoy hace (lista de comprobación)**

*Cabecera y datos de la rifa*
- [ ] Migas «Mis rifas / Moto Yamaha MT-03 2027» y título con la etiqueta de estado al lado (dentro del `h1`).
- [ ] Celular: enlace «Mis rifas» para volver, título, etiqueta, miniatura del premio y los datos.
- [ ] Franja: sorteo con fecha y hora (15/01/2027 · 23:00), lotería o «Número aleatorio en vivo», precio del boleto ($ 80.000), cantidad de boletos (1.000) y número de autorización si existe. Grupo con nombre para lector («Datos legales de la rifa»).
- [ ] Botón «Compartir» en la cabecera (abre el panel en «Historia») y, en celular, botón fijo abajo.
- [ ] Celular: «Compartir» usa la hoja del sistema (`navigator.share`, con título y mensaje de texto); si no existe, abre el panel.
- [ ] «Más opciones»: Ver la ficha pública; Descargar el reporte de ventas (PDF); Ir al canal de la rifa (al chat del canal, o a `/mensajes` si no hay); Ver las preguntas de la rifa; Respuestas automáticas; Subir video; Ayuda con esta rifa.
- [ ] El menú se cierra con Escape, con clic afuera y al elegir los dos primeros; `aria-haspopup` y `aria-expanded`.
- [ ] En solo lectura, la cabecera cambia a: Sorteo y resultado, Entrega, Liquidación.

*Ventas*
- [ ] Vendidos (640) «de 1.000 boletos vendidos».
- [ ] Barra de avance con porcentaje redondeado (64 %) y nombre para lector «64 % vendido: 640 de 1.000 boletos».
- [ ] Recaudo ($ 51.200.000).
- [ ] Vendidos hoy: 38 boletos y $ 3.040.000 (el dinero de hoy solo sale en escritorio).
- [ ] Reservados ahora (18) y Disponibles (342).
- [ ] «Un número reservado vuelve a estar disponible si no se paga en 10 minutos.» Los minutos salen de `reglas.reservaMinutos`; singular y plural; texto alterno sin cifra si la regla no viene.
- [ ] «Actualizado 09:41»: con la API, hora real de la consulta.
- [ ] Se actualiza solo cada 30 segundos sin mover la pantalla (solo el resumen de ventas).

*Cierre de ventas*
- [ ] Cuenta regresiva «45 días 13:18:59», segundo a segundo, `role="timer"` sin anunciarse.
- [ ] «Las ventas cierran el 14/01/2027 a las 23:00, el día hábil anterior al sorteo. Después ya no se puede comprar.»
- [ ] La fecha sale de `rifa.cierreVentas`; sin ella no hay cuenta ni hora inventada, solo la regla. Regla alterna: «N horas antes del sorteo».

*Mapa de números*
- [ ] Rango completo («0000 a 0999»; «00000 a 99999»).
- [ ] Buscador: teclado numérico, tope de cifras, ejemplo con el número de la última venta; busca al completar las cifras o con Enter; abre el bloque y el tramo y elige el número.
- [ ] Error del buscador: «Escribe un número entre 0000 y 0999.» (`role="alert"`, `aria-invalid`, `aria-describedby`).
- [ ] Leyenda con conteos: Vendido 640, Reservado 18, Disponible 342. Cerradas: Vendido, No vendido y Ganador (este solo si el ganador se vendió).
- [ ] Lista de bloques con rango, barra apilada (vendidos y reservados) y conteos; bloque abierto marcado; nombre accesible «Números 0400 a 0499: 66 vendidos, 0 reservados, 34 disponibles».
- [ ] Al llegar, queda abierto el bloque de la venta más reciente con su número elegido (0427). En celular los bloques llegan cerrados.
- [ ] Celular: bloques en acordeón (`aria-expanded`); tocar el abierto lo cierra.
- [ ] Tramo abierto: «Números 0400 a 0499», resumen «66 vendidos · 0 reservados · 34 disponibles» y 100 celdas.
- [ ] Cada celda es un botón con nombre («Número 0427, vendido»), `aria-pressed` y `title` con el detalle.
- [ ] Línea de detalle (`role="status"`): «N.º 0427 · Vendido · laura.r · 30/11/2026 · 09:12»; sin comprador conocido, solo número y estado.
- [ ] Clic en un vendido con comprador conocido abre su panel (solo escritorio).
- [ ] Bloque anterior y siguiente, deshabilitados en los extremos; con bloques de más de 100, Tramo anterior y siguiente.
- [ ] «Haz clic en un bloque para ver sus 100 números.» («Toca…» en celular; la cantidad cambia con el tamaño).
- [ ] Celdas en carga con su forma y `aria-busy`. Solo se pide el tramo visible.

*Compradores*
- [ ] Total de compradores distintos (412).
- [ ] Aviso: «Ves el alias y el nombre parcial de cada comprador. Los datos completos solo aparecen del ganador, cuando Clover verifique su identidad.»
- [ ] Orden «Más recientes» y «Más boletos».
- [ ] Tabla: comprador (inicial, alias, nombre parcial), números, boletos y hora («Hoy, 09:12» o fecha y hora).
- [ ] Números: uno, varios separados por coma, o seguidos «N.º 0902 a N.º 0904».
- [ ] Cinco filas; «Ver los 412 compradores» amplía y muestra «Buscar por alias».
- [ ] Celular: fila desplegable con alias, nombre parcial y números.
- [ ] Vacío: «Aún no hay ventas en esta rifa. Cuando alguien compre, lo verás aquí.», sin tabla ni botón.

*Panel del comprador*
- [ ] Alias, nombre parcial, boletos, comprado (fecha y hora), total y el aviso de privacidad.
- [ ] «Escribirle a laura.r» lleva a su chat (o a `/mensajes`).
- [ ] Foco inicial en el título, foco atrapado, Escape cierra y el foco vuelve.

*Garantías*
- [ ] Rifador verificado: nombre y NIT. Premio verificado: «Factura y serial revisados por Clover».
- [ ] Autorizada con su número y «Autorizada el 20/11/2026». Póliza vigente con número y «Aseguradora aliada» si aplica. Derechos pagados con valor ($ 11.200.000) y comprobante.
- [ ] Cada fila sale solo si hay dato. En celular, desplegable.
- [ ] «Ver los comprobantes»: panel con autorización, póliza y comprobante, cada uno con «Descargar» (solo escritorio).
- [ ] «Tus compradores ven este mismo sello en la ficha de la rifa y en su boleto.»
- [ ] Acceso «Sello de tus boletos»: «634 de 640 sellados», «… · 2 demorados» o «Todavía no hay datos del sello». Si el sello falla, no tumba el panel.

*Estados*
- [ ] En venta: sin parámetro.
- [ ] `compartir`, `comprador`, `bloque` (este solo cambia algo en celular: llega desplazado al bloque abierto).
- [ ] `cerradas`: sin compartir ni cuenta; «Las ventas se cerraron el 14/01/2027 a las 23:00, el día hábil anterior al sorteo. Vendiste 900 de 1.000 boletos.» y «Ver el sorteo».
- [ ] `lectura`: Liquidada, cifras del cierre (900, $ 72.000.000), sin compartir.
- [ ] `sin-conexion`: «No pudimos actualizar las ventas. Lo que ves es de las 09:41.» con «Reintentar» y cifras en gris.
- [ ] `cargando` y `error` («No pudimos cargar la rifa.», «Revisa tu conexión.», «Reintentar»).
- [ ] Más opciones abierto (gesto). Rifa de 100.000: `/rifas/RF-00231` (cerrada) y `/rifas/RF-00150` (en venta).
- [ ] **No existen y hacen falta:** rifa recién publicada con cero ventas (hoy, un 0 y diez barras vacías); todo vendido; ventas cerradas sin resultado aún; tramo que falla al cargar (hoy se pinta todo «Disponible»); búsqueda de alias sin resultados; no se pudo copiar; rifa que aún no está en venta (hoy se abriría como si vendiera).

**Qué la hace genérica o poco amigable**
1. La cifra más grande es «640» y la plata queda al lado, del mismo peso que «Reservados ahora 18».
2. Lo vendido se ve negro y pesado: un bloque que va muy bien parece bloqueado.
3. Los conteos «66 · 0 · 34» obligan a memorizar un orden. En celular no hay cómo saber qué es cada número.
4. Compartir, lo que más vende, ocupa seis elementos y ninguno manda.
5. El celular pierde funciones: no hay «Más opciones», ni orden, hora o total de compradores, ni panel del comprador, ni comprobantes, ni el dinero de hoy.
6. **Recortes:** en `R14-768.png` y `R14-cerradas-768.png` las celdas se enciman, el detalle se corta y «Bloque siguiente» queda fuera. Causa: 288 px fijos para los bloques dejan 270 a la cuadrícula (24 px por celda). En la Tracer a 768 también se sale «Disponibles 28.096». En `R14-cerradas-390.png` la etiqueta se sale del margen. A 768 el título se corta («Moto Yamaha …»).

**Cómo queda**

- *Estructura:* **un solo árbol que se acomoda**, no dos pantallas (`r6-escritorio` y `Movil`). Es lo que devuelve al celular lo que perdió.
- *Escritorio (1440), en orden:*
  1. Título H1, etiqueta de estado, y a la derecha «Más opciones» y **Compartir** (Trébol).
  2. Datos de la rifa en una línea de texto, sin franja con bordes.
  3. **Bloque Pino a todo el ancho.** Izquierda (dos tercios): «Recaudo», **$ 51.200.000** monumental, «640 de 1.000 boletos vendidos» y la barra con «64 %». Derecha (un tercio), sin cajas: «Hoy», $ 3.040.000, «38 boletos»; y «Cierre de ventas en», 45 días 13:18:59, con su frase completa.
  4. Bajo el bloque, en texto: «18 reservados ahora · 342 disponibles» y el aviso de los 10 minutos.
  5. **Mapa de números a todo el ancho** (deja de compartir fila: ahí nace el recorte).
  6. Compradores (principal) y columna lateral de 360 a 440 con «Comparte tu rifa» y «Garantías de esta rifa».
- *Tablet (768):* igual, en una columna. En el bloque, «Hoy» y «Cierre» bajan a una fila de dos.
- *Celular (390):* barra con volver, título y «Más opciones»; bloque Pino (recaudo, avance, hoy, cierre); **compradores recientes, tres filas con hora y total**; comparte tu rifa; mapa; garantías y sello. Los compradores suben porque «quién compró» se revisa a diario y el mapa se consulta.
- *Bloque protagonista:* Verde Pino, **$ 51.200.000**, texto blanco y Menta (Menta sobre Pino: 10:1). La barra va **Menta sobre Pino claro, no Trébol**, para que Compartir sea el único Trébol. La cifra se ajusta al ancho del bloque sin partirse: parte de 72 en escritorio y de unos 44 en celular (56 no cabe en 302 px útiles); con $ 143.808.000 baja más. Confirmar con la fuente real.
- *Dock:* celular, **Compartir** (Trébol) en la cápsula de dos pisos. Cerradas: el dock pasa a **Ver el sorteo**. Solo lectura: sin dock. En tablet y escritorio no hay dock.
- *Vidrio:* dock con pestañas y barra superior con contenido debajo. Nunca en bloque, mapa, leyenda, compradores ni paneles.

**El mapa de números**

*Colores de celda (M13), iguales en las tres apps*

| Estado | Fondo y texto | Otra señal | Contraste |
| --- | --- | --- | --- |
| Disponible | blanco, negro | borde sutil | 21:1 |
| Reservado | `#FFB800`, negro | ícono de reloj de 12, **sin cuenta** (no hay dato del tiempo restante) | 12,1:1 |
| Vendido | `#E8EEEC`, `#5D6A64` | número tachado | 4,8:1 |
| No vendido | `#F5F7F6`, `#5A6560` | borde discontinuo | 5,6:1 |
| Ganador | `#00B86B`, negro | borde negro de 2 px | 8,1:1 |
| Seleccionado | negro, blanco | es el número que consultas | 21:1 |

- Al consultar un número, la celda pasa a negro y pierde su color; el estado se lee en la ficha de detalle y en el nombre accesible: «Número 0427, vendido, en consulta». **El ganador no pierde su verde:** al consultarlo recibe un anillo negro separado.
- La línea de detalle pasa a ficha que se parte en líneas: número grande, chip de estado, alias, fecha y hora, y «Ver al comprador» si se conoce. Sirve igual en celular, donde hoy no se puede abrir al comprador.
- Leyenda con nombres completos y conteos, solo los estados posibles en ese momento. «Tuyo» no aparece.

*Cómo se celebra lo vendido*
- El color bueno vive en el **bloque**, no en la celda. Cada bloque: rango, barra **Pino sobre riel Menta** (10:1) y a la derecha «**66** vendidos» en Pino con «34 disponibles» debajo. Los reservados, si hay, van en Amarillo con 1 px blanco de separación (Amarillo contra Menta da solo 1,4:1) y en texto: «2 reservados».
- Bloque sin disponibles ni reservados: chip Menta «Completo» con check. Sale del conteo que ya existe.
- Cabeza del tramo: «66 de 100 vendidos», no tres cifras del mismo peso.
- Bloque abierto: fondo Menta y texto Pino, sin filete negro.

*Cuadrícula: manda el ancho del mapa, no el de la ventana*

| Ventana | Ancho útil del mapa | Bloques | Celdas | Medida de celda |
| --- | --- | --- | --- | --- |
| 390 | 350 | lista de una columna; el abierto se despliega en su lugar | **5 columnas** | 63 × 48, separación 8 |
| 768 | ≈ 584 | arriba, en 2 columnas de 5 | **10 columnas** | 53 × 44, separación 6 |
| 1440, menú abierto | ≈ 1.056 | izquierda, 320 | **10 columnas** a la derecha | 65 × 44, separación 6 |

- Regla: mapa desde 960 de ancho útil, bloques al lado; menos, arriba. Cuadrícula desde 520, 10 columnas; menos, 5. Nunca otra cantidad: así las decenas siempre alinean. Cubre 1024 y 1200 sin casos especiales.
- El número va **siempre completo** (M13). El celular de hoy muestra «27» en lugar de «0427»: se corrige.
- Con 5 columnas, 100 números miden unos 1.100 px. En celular el tramo se parte en dos con un segmentado «0400 a 0449» y «0450 a 0499» (10 filas). «Bloque anterior» y «Bloque siguiente» siguen moviendo de a 100.
- Cinco cifras: misma cuadrícula, texto un paso menor a 768. Confirmar con la fuente real que «35427» cabe en 53 px con cifras tabulares.
- Los dos botones de moverse van en rejilla que se parte; si no caben con texto, se apilan.

*Bloques de varios niveles: siempre diez opciones por nivel*

| Boletos | Nivel 1 | Nivel 2 | Nivel 3 | Final |
| --- | --- | --- | --- | --- |
| 100 | — | — | — | 100 celdas |
| 1.000 | 10 de 100 | — | — | 100 celdas |
| 10.000 | 10 de 1.000 | 10 de 100 | — | 100 celdas |
| 100.000 | 10 de 10.000 | 10 de 1.000 | 10 de 100 | 100 celdas |

- Migas del mapa: «Todos › 30000–39999 › 35000–35999 › 35400–35499»; cada parte vuelve a su nivel. En celular, «Volver a 35000–35999» y el nivel actual.
- Hoy, con 100.000 se pasa de un bloque de 10.000 directo a tramos de 100: llegar al 09900 son 99 toques en «Tramo siguiente».
- **Se puede hacer sin cambiar la API:** pedir los bloques de tamaño `max(100, boletos/100)`, que es el que ya usa la API, y sumarlos de a diez para los niveles 1 y 2. El nivel 3 de 100.000 se cuenta con un tramo de 1.000 (`obtenerMapa` ya lo acepta).
- El buscador salta al número desde cualquier nivel.

- *Estados:*
  - **Compartir / comprador:** panel lateral sólido con velo (hoy el del comprador no tiene velo); hoja inferior en celular.
  - **Bloque:** despliegue en su lugar, sin saltos.
  - **Cerradas:** el bloque sigue Pino; sale «Hoy» y entra «Las ventas se cerraron el 14/01/2027…». «Ventas en vivo», «Reservados ahora» y el aviso de los 10 minutos no se muestran: ya no son ciertos.
  - **Lectura:** igual, etiqueta «Liquidada» y tres accesos en lista (Sorteo y resultado, Entrega, Liquidación), también en celular.
  - **Sin conexión:** aviso claro con ícono sobre el bloque. Las cifras conservan contraste; no se agrisan. «Actualizado 09:41» pasa a chip.
  - **Cargando:** esqueleto con forma: bloque Pino con la cifra en blanco translúcido, diez filas y cuadrícula.
  - **Error:** en su lugar, sin rojo, con «Reintentar».
  - **Más opciones:** menú sólido con íconos, en tres grupos (rifa, comunicación, ayuda); hoja inferior en celular.
  - **Cero ventas:** el bloque dice «$ 0» y «Comparte tu rifa para vender el primer boleto»; compradores en vacío con botón Compartir (suave, no Trébol).
  - **Tramo que falla:** «No pudimos cargar estos números» y «Reintentar» dentro de la cuadrícula.
- *Componentes por parte:* bloque → `Bloque` tono Pino, `CifraMonumental` (ya apareció en `ui-web`) y `Progreso` **[pedir: tono sobre bloque oscuro]**; cierre → `Cuenta`; estado → `Etiqueta`; mapa → `CuadriculaNumeros`, `Numero`, `LeyendaNumeros` **[pedir: ver notas]**; bloques → **[pedir: `BloquesNumeros`]**; buscador → `Campo` y `Entrada`; compradores → `Tabla` (lista en celular), `Avatar`, `Segmentado`; garantías → `Garantias`; paneles → **[pedir: `PanelLateral`]** y `HojaInferior`; menú → **[pedir: `Menu`]**; dock → `Vidrio` forma `dock` y `Boton` compra; avisos → `Aviso`, `Notificacion`; estados → `Esqueleto`, `EstadoError`, `EstadoVacio`.
- *Textos que cambian:*
  - «Ventas en vivo» → «Recaudo» como rótulo del bloque.
  - «Vendidos hoy» → «Hoy».
  - «Haz clic en un bloque…» y «Toca un bloque…» → «Elige un bloque para ver sus 100 números.» en los dos.
  - «Tramo anterior / siguiente» → «100 anteriores / 100 siguientes».
  - «Tus compradores ven este mismo sello…» → «Tus compradores ven estas mismas garantías…», para no confundirlo con el sello de los boletos.

**En los dos niveles**
- *Verificada por Clover:*
  - **Franja de datos:** donde va «Res. 0000 de 2026» dice **«Verificada por Clover»** con ícono. Nombre para lector: «Datos de la rifa» (hoy «Datos legales de la rifa»; sirve en los dos niveles).
  - **Garantías de esta rifa:** se ven las cinco. Con check Menta:
    - «Rifador verificado» · Motos del Valle S.A.S. · NIT 900.000.000-0
    - «Premio verificado» · Factura y serial revisados por Clover

    Debajo, grupo **«Todavía no aplican»**, con ícono de trazo gris, sin alerta ni candado:
    - «Autorización» · Esta rifa no tiene todavía autorización de operador
    - «Póliza» · Esta rifa no tiene todavía póliza
    - «Derechos» · Esta rifa no tiene todavía derechos pagados

    Cierre: «Hoy el equipo de Clover revisa a mano quién eres y que el premio exista. Las otras tres llegan cuando Clover trabaje con un operador.» Sin fecha.
  - **Ver los comprobantes:** el panel de hoy solo lista los tres que no existen y quedaría vacío. No se ofrece hasta que la API entregue la evidencia del rifador y del premio (dudas).
  - **Etiqueta de estado:** nunca «Autorizada» ni «Radicada» (dudas).
  - **Cifras:** recaudo, vendidos y avance no cambian. Desaparece «Derechos pagados $ 11.200.000», que hoy **se calcula en pantalla** a partir del porcentaje, no de un pago.
  - **Cierre de ventas:** la frase de la API se conserva; «el día hábil anterior al sorteo» viene de la norma (dudas).
- *Cinco garantías:* como en «Cómo queda», con número, póliza y comprobante.
- El nivel se lee del dato de la rifa. **No se deduce de que falte `rifa.autorizacion`:** una rifa en trámite tampoco lo tiene.

**Se retira de lo local** — `Movil`, `BarraVentas`, `Garantia`, `MasOpciones`, `PanelComprador` y `PanelComprobantes` como marcado propio; `Leyenda`, `FilaBloque` y `TramoAbierto` (queda la lógica de `useMapa` y `mapa.ts`); `EtiquetaContorno`, `TituloConEtiqueta`, `AvisoBreve`, `CLASE_ESTADO`; clases `w6-ventas*`, `w6-mapa*`, `w6-bloque*`, `w6-celda*`, `w6-m-*`, `w6-garantia`, `w6-menu`, `w6-panel*`, `r6-gris`, `r6-velo`, `r6-celdas--5`, `r6-bloque--ancho`, `r6-escritorio`, `r6-movil`. Ojo: R15 a R17 usan varias; se retiran al final del flujo.

---

### R14 · Piezas para compartir · `/rifas/[id]?estado=compartir`

**Hoy hace (lista de comprobación)**
- [ ] Tarjeta «Comparte tu rifa»: enlace de solo lectura con «Copiar» y aviso «Enlace copiado» (2 segundos).
- [ ] Tres miniaturas: Historia (1080 × 1920), Publicación (1080 × 1350) y Mensaje de texto. Cada una abre el panel en su pieza. En celular, carrusel.
- [ ] «Descargar el código QR de la rifa».
- [ ] «Las piezas se generan con los datos de tu rifa. El texto legal no se puede quitar.»
- [ ] «Juega con responsabilidad · +18 · Aplican condiciones».
- [ ] Panel con pestañas Historia, Publicación y Mensaje de texto; vista previa con nombre accesible y medidas.
- [ ] Historia y publicación: logo, foto, título, «Premio avaluado en $ 32.000.000», boleto, boletos, sorteo, lotería y cómo se gana, sello, «Rifa de Motos del Valle S.A.S.», «Compra tu boleto en Clover», enlace, QR y línea de juego responsable.
- [ ] Mensaje armado con los datos: rifador sin «S.A.S.», título, boletos, precio, fecha, hora, lotería, autorización, enlace y línea responsable.
- [ ] Copiar enlace y descargar QR también dentro del panel.
- [ ] Pie: «Descargar» (imagen) o «Copiar el mensaje», con aviso «Mensaje copiado».
- [ ] Cerrar con botón, Escape o velo; foco inicial en el título.
- [ ] Solo existe con ventas abiertas.
- [ ] **No existen y hacen falta:** descargando, no se pudo descargar, no se pudo copiar.

**Qué la hace genérica o poco amigable**
1. La pieza que vende la rifa es un formulario en miniatura: regalo gris, textos diminutos y mucho blanco.
2. El premio, el precio y la fecha tienen casi el mismo tamaño: no pasa la prueba de los 3 segundos.
3. Las miniaturas son rayas grises: no se sabe qué se va a publicar.
4. En `R14-compartir-390.png` y `-768.png` la vista previa queda arriba y la acción muy abajo, con la mitad vacía.
5. En celular la hoja del sistema comparte solo texto: las imágenes no se ofrecen.

**Cómo queda**
- *Lo primero que se ve:* la pieza real, grande. Luego la acción, el enlace y el QR.
- *Tarjeta en R14:* enlace con «Copiar» y tres miniaturas que son **la pieza real reducida**, misma altura, nombre debajo; las medidas pasan al panel. Luego QR y la línea responsable.
- *La pieza:* bloque **Trébol** con texto negro a sangre. Arriba, foto o marcador Menta con Patrón Giro; título enorme; **«$ 80.000 el boleto»** como segunda voz; «Sorteo 15/01/2027 · 23:00 · Lotería de Medellín». Pie blanco con sello, rifador, enlace y QR. Línea responsable siempre sólida y legible. La publicación es la misma en horizontal partido.
- *Bloque protagonista:* la pieza es contenido, no interfaz. Con el panel abierto y el velo puesto no compite con el bloque Pino.
- *Dock:* en celular, el pie de la hoja lleva «Descargar» o «Copiar el mensaje». *Vidrio:* no.
- *Estados:* descargando → botón con carga; error → «No pudimos crear la imagen. Inténtalo de nuevo.»; no se pudo copiar → «No pudimos copiar. Mantén presionado el enlace para copiarlo.»
- *Componentes:* pestañas → `Segmentado`; miniatura y pieza → **[pedir: `PiezaCompartir`]**; enlace → **[pedir: `CampoCopiar`]**; foto → `FotoPremio`; sello → `SelloGarantias`; QR → `QrMarcador`; legal → `LineaResponsable`.
- *Textos que cambian:* «rifamos una {título}» → «rifamos {título}», porque hoy sale «rifamos una Carro Renault Duster». El resto, igual.

**En los dos niveles** — *es lo que leen los compradores; va antes que lo visual*

| Dónde | Cinco garantías | Verificada por Clover |
| --- | --- | --- |
| Sello de historia y publicación | «Rifador verificado · Autorizada · Res. 0000 de 2026» | **«Verificada por Clover»** y debajo «Rifador y premio verificados» |
| Mensaje de texto | «Rifa autorizada: Res. 0000 de 2026.» | **«Rifa verificada por Clover: revisamos al rifador y el premio.»** |
| Ayuda | «El texto legal no se puede quitar.» | **«La línea de juego responsable no se puede quitar.»** |
| Línea responsable | igual | igual |

- Mensaje completo en este nivel: «En Motos del Valle rifamos {título}. 1.000 boletos a $ 80.000. Sorteo el 15/01/2027 a las 23:00 con la Lotería de Medellín. Rifa verificada por Clover: revisamos al rifador y el premio. Compra tu boleto aquí: {enlace} · Juega con responsabilidad · +18 · Aplican condiciones».
- La lotería se nombra porque es con la que se juega; nunca «lotería oficial» ni «respaldada por».
- Ícono: insignia o check, **nunca** `autorizacion`.
- Una pieza descargada queda circulando. Si la rifa cambia de nivel, la vieja dice menos de lo que hay, nunca más: es el lado seguro.
- Sin el dato de garantías, la pieza **no se genera**. Hoy, sin autorización, saldría «Rifa autorizada: .» y «Autorizada · ».

**Se retira de lo local** — `CampoEnlace`, `DescargarQr`, `Miniaturas`, `Pieza`; clases `w6-mini*`, `w6-pieza*`, `w6-historia*`, `w6-enlace`, `w6-vista`, `r6-publicacion*`, `r6-mensaje`. Queda `mensajeDeTexto`.

---

### TR3 · Sello de tus boletos · `/rifas/[id]/sello`

**Hoy hace (lista de comprobación)**
- [ ] Migas «Mis rifas / Moto Yamaha MT-03 2027 / Sello», título y franja de datos; en celular, «Volver a la rifa».
- [ ] Nombre de la rifa y «Tus 640 boletos vendidos tienen huella».
- [ ] «Cada boleto que vendes queda con un sello público que prueba que no se alteró. No tienes que hacer nada: Clover lo hace solo.»
- [ ] Barra con «634 sellados» y «de 640», con valores para lector. El porcentaje se redondea hacia abajo: nunca parece completo si falta uno.
- [ ] Datos: Sellados 634; Sellando (normal, unas horas) 6; Con sello demorado 0; Último sello 30/11/2026 · 23:58.
- [ ] «Para tus compradores»: explicación, «Compartir el verificador» (copia el enlace) y el enlace visible.
- [ ] Avisos «Enlace copiado» y «No pudimos copiar el enlace».
- [ ] «Descargar el reporte de sellos (CSV)» como `sellos-RF-00142.csv`; si falla, «No pudimos descargar el reporte».
- [ ] `demorados`: «2 boletos con sello demorado», «El registro público no respondió. Clover los reintenta solo; tus compradores y sus boletos no se afectan.»; sin barra ni último sello.
- [ ] Lista de demorados: número, «Intento 3 de 6» y «El próximo a las 02:10».
- [ ] «Si en 24 horas siguen sin sello, los revisa el equipo de Clover y te avisamos. El sorteo no se mueve por esto.» (horas del dato).
- [ ] Vacío (API sin sello; se ve en `/rifas/RF-00231/sello`): «Todavía no hay datos del sello» con su explicación, sin barra ni reporte.
- [ ] `cargando` y `error`: «No pudimos cargar el sello de tus boletos.»
- [ ] **No existen y hacen falta:** todos sellados (640 de 640); cero vendidos (hoy diría «Tus 0 boletos vendidos tienen huella»); descargando el reporte.

**Qué la hace genérica o poco amigable**
1. 634 y 640 salen dos veces, en barra y en tabla, y el dato que tranquiliza queda en letra chica.
2. Con dos demorados de 640 la pantalla entera se vuelve alarma negra y desaparece lo bueno: 632 sellados.
3. Media pantalla vacía en escritorio.
4. «Compartir el verificador» solo copia.

**Cómo queda**
- *Lo primero que se ve:* «634 de 640 boletos sellados» y que no hay que hacer nada. Luego, qué falta; luego, compartir el verificador; al final, el reporte.
- *Bloque protagonista:* **Pino** (confianza), con Patrón Giro lejos del texto. Cifra **634**, «de 640 boletos ya tienen su sello público», barra Menta y «Último sello: 30/11/2026 · 23:58».
- *Debajo del bloque:* «6 sellándose · es normal, tarda unas horas» y «0 demorados», en filas sin caja.
- *Escritorio:* bloque y datos a la izquierda; «Para tus compradores» y el reporte en el lateral de 360 a 440. *Celular:* una columna en ese orden.
- *Dock:* celular, «Copiar el enlace del verificador», negro. No hay Trébol: aquí nada avanza un flujo. *Vidrio:* solo dock y barra superior.
- *Estados:*
  - **Demorados:** el bloque **se queda** con 632 de 640; el aviso va debajo, claro, con ícono, y luego los números 0611 y 0612.
  - **Todos sellados:** «Tus 640 boletos están sellados», chip Menta «Completo», sin barra.
  - **Sin datos:** marcador Menta con Patrón Giro y el texto de hoy; sin bloque Pino. **Cero vendidos:** «Aún no hay boletos para sellar».
  - **Cargando:** esqueleto con forma. **Error:** en su lugar, con «Reintentar».
- *Componentes:* `Bloque`, `CifraMonumental`, `Progreso` **[pedir: etiqueta libre, hoy siempre dice «vendido»]**, `Datos`, `Aviso`, `Lista`, `Numero` estático, **[pedir: `CampoCopiar`]**, `Boton`, `Notificacion`, `EstadoVacio`, `EstadoError`, `Esqueleto`.
- *Textos que cambian:* «Compartir el verificador» → «Copiar el enlace del verificador»; «Tus 640 boletos vendidos tienen huella» → «634 de 640 boletos ya tienen su sello público».

**En los dos niveles**
- *Verificada por Clover:* la pantalla es igual: la huella no depende del operador. Cambia la franja («Verificada por Clover» en lugar de la resolución). «Registro público» se conserva; nunca «registro oficial». No se mezcla con las garantías: el sello habla de los boletos, no de quién respalda la rifa.
- *Cinco garantías:* sin cambios.

**Se retira de lo local** — `AccesoSello` (pasa a fila de `Lista`); clases `r6-tr*`, `r6-datos`, `r6-lista`, `r6-numero-boleto`, `r6-acceso-sello*`, `r6-seccion`, `r6-botones`, `r6-descarga`. TR2 y R15 usan `r6-tr*`: coordinar. Queda `descargarTexto`.

---

### R18 · Historial y cuenta · `/historial`

**Hoy hace (lista de comprobación)**

*Común*
- [ ] Iniciales (MV), nombre, «Rifador verificado» si aplica, NIT si existe, «En Clover desde 03/2025» y «Ver mi perfil público» (`/perfil`).
- [ ] Reputación: Rifas realizadas 12; Premios entregados 12; Premios entregados a tiempo 12 de 12; Reclamos resueltos 3 de 3. Con la API, las dos últimas dicen «—» con nombre «sin dato».
- [ ] «Así te ven los compradores en tu perfil: solo hechos que Clover verifica. Una entrega es a tiempo si ocurre en los 30 días siguientes al sorteo. No hay calificaciones con estrellas.»
- [ ] Pestañas Rifas, Documentos y Soporte, guardadas en la dirección (`?seccion=`; también `?estado=`), sin perder la posición.

*Rifas*
- [ ] «Buscar una rifa» por título y filtro por año (Todas y los años con rifas).
- [ ] «En venta»: título, estado, sorteo, lotería, «640 de 1.000 vendidos» y barra; abre R14. No la afectan el buscador ni el año.
- [ ] «Anteriores» con total (4). Tabla: rifa, boletos y precio, sorteo y lotería, vendidos, estado.
- [ ] La primera llega abierta; clic en otra cambia el detalle; fila elegida marcada.
- [ ] Detalle: estado, boletos, vendidos con barra, sorteo, «Ganó», premio entregado (o «Pendiente»); Acta de entrega y Liquidaciones con «Descargar»; «Abrir la rifa»; cerrar.
- [ ] Sin ganador vendido: el texto de la API o «Sin ganador vendido»; nunca «N.º -1». Cifras según el tamaño. Sin fecha: «Sin fecha» o el texto de la API.
- [ ] «Haz clic en una rifa para ver sus ventas, su sorteo, la entrega y la liquidación.»
- [ ] Vacío: «Aún no tienes rifas terminadas», «Aquí verás cada rifa cuando entregues el premio.»

*Documentos*
- [ ] «De tu empresa» y «De tus rifas»: nombre, estado, detalle, «Actualizado…» y «Vence…», con «Descargar» y «Subir una versión nueva».
- [ ] Resúmenes: Pólizas (13, vigente), Resoluciones de autorización (13, última), Actas de entrega (12), Liquidaciones (12).
- [ ] Aviso: «Tu certificado de cámara de comercio vence el 02/12/2026. Súbelo de nuevo antes de crear tu próxima rifa.» Con la API, solo si vence en 30 días o menos.
- [ ] Zona para arrastrar o «Elegir archivo»; «PDF, JPG o PNG hasta 10 MB»; nombre elegido anunciado; «Clover revisa cada documento nuevo antes de aceptarlo.»

*Soporte*
- [ ] Casos: asunto, número, estado y fecha. Vacío: «No tienes casos abiertos ni cerrados.» «Ver todos los casos».
- [ ] Ayuda: Preguntas frecuentes del rifador, Reglas de las rifas, Cómo se calcula tu liquidación (al asistente).
- [ ] «Escribir a Soporte de Clover» y «Te respondemos de lunes a sábado, de 08:00 a 18:00.»
- [ ] Asistente marcado «Inteligencia artificial».
- [ ] Cuenta: Datos de la empresa, Datos bancarios («Cuenta terminada en 4321»), Notificaciones, Términos y condiciones, Tratamiento de datos personales.
- [ ] Cerrar sesión con confirmación: «Tendrás que ingresar de nuevo con tu correo o celular.»

*Estados*
- [ ] Sin parámetro, `documentos`, `soporte`, `cargando` y `error` («No pudimos cargar tu historial. Revisa tu conexión.»). Estos dos funcionan pero **no están en la lista de capturas**.
- [ ] **No existen y hacen falta:** búsqueda sin resultados (hoy, tabla vacía); subiendo, subido, error de tipo o tamaño; sin documentos; descarga que falla.

**Qué la hace genérica o poco amigable**
1. Son cuatro pantallas en una: reputación, historial, documentos y soporte, y la reputación empuja el contenido en las tres pestañas.
2. **En celular y tablet está rota.** `R18-390.png`: el detalle tapa la lista, las cifras se cortan («12 de», «3 de»), «Ver mi perfil públi…» se sale (82 px de desborde). `R18-768.png`: el detalle tapa la tabla y los textos se enciman. `R18-documentos-390.png`: los nombres quedan en «C…» y «R…» bajo «Descargar», y las tarjetas se salen.
3. Cuatro cajas iguales para un solo mensaje: cumples.
4. «Liquidada» se repite en cada fila sin decir nada nuevo.
5. Mucho parece tocable y no hace nada (ver fallos).

**Cómo queda**
- *Lo primero que se ve:* quién eres y qué has cumplido, en un bloque compacto; de inmediato, las pestañas.
- *Bloque protagonista:* **Menta** con texto Pino: «**12** premios entregados», y en una línea «12 rifas realizadas · 12 de 12 a tiempo · 3 de 3 reclamos resueltos». Avatar, nombre, insignia, NIT y «Ver mi perfil público». Completo en Rifas; en Documentos y Soporte se reduce a la identidad en una fila. Los «—» de la API se omiten del renglón y se dicen en texto: «Aún no calculamos tus entregas a tiempo».
- *Rifas:* buscador y años en píldoras; «En venta» como fila destacada; «Anteriores» en lista.
  - Desde 1200: lista y detalle fijo de 400. De 768 a 1199: lista completa y el detalle en panel lateral. Celular: el detalle en hoja inferior a toda altura.
  - **Bajo 1200 no llega nada abierto:** se abre al tocar.
- *Documentos:* primero el aviso de vencimiento con su botón; luego «De tu empresa» y «De tus rifas» en filas. En celular cada fila abre una hoja con «Descargar» y «Subir una versión nueva». La zona de arrastre solo desde 768; en celular, botón.
- *Soporte:* «Escribir a Soporte de Clover» arriba (negro), casos, ayuda, asistente, cuenta y cerrar sesión al final. En celular se agrega la invitación a la app (decisión 2.5).
- *Dock:* ninguno. En la hoja del detalle, «Abrir la rifa» (negro) al pie. *Vidrio:* solo barra superior y pestañas de navegación.
- *Estados:* vacío → marcador con Patrón Giro y «Crear rifa»; búsqueda sin resultados → «No encontramos "…"» y «Quitar filtros»; subida → `CargaArchivo` con sus cuatro estados; cargando → bloque y filas con forma; error → dentro de la sección, sin tumbar la identidad.
- *Componentes:* `Bloque`, `Avatar`, `Verificado`, `Pestanas`, `Entrada`, `Chips`, `Lista`, `Tabla`, `Progreso` fino, `Detalle` y `Datos`, **[pedir: `PanelLateral`]**, `HojaInferior`, `CargaArchivo` **[pedir: arrastrar y soltar]**, `Aviso`, `Dialogo`, `EstadoVacio`, `EstadoError`, `Esqueleto`.
- *Textos que cambian:* «Haz clic en una rifa para ver…» → «Elige una rifa para ver…».

**En los dos niveles**
- *Verificada por Clover:*
  - **Reputación:** igual; son hechos que Clover verifica.
  - **Rifas:** el detalle agrega «Garantías»: «Verificada por Clover» o «5 garantías · Res. 0000 de 2026». Así se distinguen cuando convivan.
  - **Documentos, «De tus rifas»:** Pólizas y Resoluciones de autorización cuentan **solo las rifas que las tienen**. Si ninguna, las dos filas se reemplazan por: «Tus rifas las revisa el equipo de Clover. Todavía no tienen autorización de operador ni póliza.» Actas de entrega y Liquidaciones siguen.
  - **Documentos, «De tu empresa»:** sin «Res. …» ni «Derechos de explotación» (hoy salen ahí por error).
  - «Certificado de existencia y representación legal» se conserva: es el nombre del documento.
  - **Soporte:** «Reglas de las rifas» se conserva; el contenido que abre el asistente debe responder según el nivel (otro flujo).
- *Cinco garantías:* como en «Cómo queda».

**Se retira de lo local** — `Identidad`, `Reputacion`, `Detalle`, `FilaDocumento` como marcado propio; clases `w6-identidad`, `w6-rep`, `w6-cifra*`, `w6-historial`, `w6-detalle*`, `w6-envivo`, `w6-doc*`, `w6-enlace-fila`, `w6-lista-enlaces*`, `w6-carga`, `w6-asistente`, `w6-casos`, `w6-rifas`, `r6-docs`, `r6-fila-boton`.

---

## 3.4 Cerrar (R15, TR2, R16 y R17)

Rutas del código: `apps/rifadores-web/src/locales/f6/` (`sorteo.tsx`, `dia-sorteo.tsx`, `entrega.tsx`, `liquidacion.tsx`, `comunes.tsx`, `datos-locales.ts`). «V» = nivel «Verificada por Clover»; «5G» = nivel «Cinco garantías». Las cifras de este archivo salen de correr `simulador.ts`, no de copiar la captura.

**Reparto del color en el flujo.** R15 y TR2 celebran en **Negro** con el número en Verde Trébol (como el boleto ganador del manual, p17; contraste 8,1:1). R16 no lleva bloque hasta que Clover valida. R17 es la única con bloque **Verde Trébol**.

---

### R15 · Sorteo y resultado (con lotería) · `/rifas/[id]/sorteo`

**Hoy hace (lista de comprobación)**

Común
- [ ] Título «Sorteo y resultado» con etiqueta: «Ventas cerradas», «Sorteada» o «Próximo a reprogramar» (esta, si el número ganador no se vendió).
- [ ] Migas «Mis rifas / [título de la rifa]».
- [ ] Franja «Datos legales de la rifa»: sorteo (fecha · hora), lotería, precio del boleto, cantidad de boletos y número de autorización si la rifa lo trae. **Hoy se oculta por debajo de 768.**
- [ ] Si `rifa.tipoSorteo === 'aleatorio'`, la misma ruta muestra TR2; si no, R15.
- [ ] Bloque «Cómo se elige al ganador»: regla según el tamaño (`textoAyudaSorteo`), con lotería y fecha, y qué pasa si el número ganador no se vendió. Aparece en ventas cerradas y en resultado.

Ventas cerradas
- [ ] «Reporte previo al sorteo»: explica que es la lista de los 900 boletos vendidos y que se envía antes para que nadie la cambie.
- [ ] Cinco pasos con estado: Ventas cerradas · Lista enviada a Clover · Lista enviada al operador · Sorteo de la [lotería] (fecha y hora) · Resultado publicado en Clover. Los dos últimos pasan a hechos cuando hay `resultadoPublicado`.
- [ ] Horas de envío y «Código del reporte RP-0000-2027» solo con la fuente de ejemplo; con la API no se inventan.
- [ ] Botón «Ver el reporte (PDF)» y nota de privacidad: tu copia trae número y alias; Clover y el operador reciben además nombre y documento.
- [ ] «Cierre de ventas»: fecha y hora reales del cierre (`ventasCerradas` → `rifa.cierreVentas` → `resultado.cierreVentas`) y su razón («el día hábil anterior al sorteo» u «N horas antes del sorteo»); si no hay hora, solo la razón.
- [ ] 900 de 1.000 vendidos, barra con 90 % y nombre accesible, Recaudo $ 72.000.000, No vendidos 100 boletos, «Los 100 boletos no vendidos no participan en el sorteo».
- [ ] Cuenta regresiva «El sorteo empieza en» HH:MM:SS (`role="timer"`, sin anunciar cada segundo), con fecha, hora y lotería.
- [ ] «Coordinar la entrega» deshabilitado, con la ayuda enlazada «Podrás coordinar la entrega cuando Clover verifique al ganador».

Resultado
- [ ] «Resultado oficial · [lotería] · Sorteo del [fecha]», «Premio mayor» 5427 con la cifra que no cuenta en gris y las que cuentan subrayadas; etiqueta de lector «Premio mayor 5427. Cuentan: 4, 2, 7.».
- [ ] «Serie» con el mismo tratamiento, solo si la regla del tamaño es número y serie (rifas de 100.000: 123 y 5427 → 35427).
- [ ] Explicación «Las últimas tres cifras del número 5427: 0427.» (`explicarGanador`).
- [ ] «Evidencia oficial»: captura, Fuente 1 (sitio de la lotería), Fuente 2 (acta de la lotería), «Confirmado por Clover» con fecha y hora, botón «Ver la evidencia».
- [ ] «Boleto ganador» N.º 0427 con ceros a la izquierda (5 cifras en rifas de 100.000), etiqueta «Ganador», nombre, alias y ciudad. Con la API sin ciudad: «Ciudad por confirmar». Cédula terminada en 4821 solo con la fuente de ejemplo.
- [ ] Símbolo que gira 12° una sola vez; quieto con «reducir movimiento».
- [ ] «El boleto N.º 0427 ganó la Moto Yamaha MT-03 2027.» + «Clover ya le avisó al ganador.» solo si consta el aviso + «Tiene 12 meses para reclamarlo.» de `reglas.plazoReclamoPremio` (meses o días; si no viene, no se dice).
- [ ] «Verificación del ganador»: cuatro pasos de la API (`lineaGanador`) o los de ejemplo, con sus fechas.
- [ ] Aviso según identidad: verificada (con fecha, «Ya puedes coordinar la entrega»), rechazada (alerta con el texto de la API y «Todavía no puedes coordinar la entrega») o pendiente («Podrás coordinar…»). Los dos últimos con `role="status"`.
- [ ] «Debes entregar el premio antes del 14/02/2027, 30 días después del sorteo.», de `reglas.plazoEntregaDias`; singular y plural.
- [ ] «Coordinar la entrega» → `/rifas/[id]/entrega`, activo solo con identidad verificada; si no, deshabilitado con ayuda enlazada.
- [ ] «Escribir en el canal de la rifa» → canal de esa rifa, o `/mensajes` si no existe.
- [ ] «Mapa al cierre»: abre en el tramo de 100 del ganador, cuenta «66 vendidos · 34 no vendidos», selector «Bloque» con todos los rangos, celda con nombre accesible («Número 0427, ganador»), leyenda Vendido / No vendido / Ganador (Ganador solo si se vendió), `aria-busy` al cargar.

Ganador no vendido
- [ ] Tarjeta «Próximo a reprogramar»: «El número ganador 427 no se vendió. El sorteo se reprograma con el operador y Clover te avisa la nueva fecha.» y «Los 900 boletos vendidos siguen en la rifa». Sin verificación, sin entrega; sí canal, evidencia, mapa y «Cómo se elige».

- [ ] Estados: resultado (sin parámetro), ventas cerradas (`?estado=cerradas` o sin resultado), ganador no vendido (solo por datos: `vendido: false`), identidad pendiente y rechazada (solo por datos de la API), `?estado=cargando`, `?estado=error` con «Reintentar».
- [ ] **No existen y hacen falta:** ventas todavía abiertas (hoy dice «Ventas cerradas»), ganador vendido sin sus datos (hoy la columna del ganador queda vacía), error al cargar el mapa (hoy queda «cargando» para siempre) y `?estado=no-vendido` para poder revisarlo.

**Qué la hace genérica o poco amigable**
1. El ganador es lo tercero que se lee. En celular aparece después de tres tarjetas y de 100 celdas (`R15-390.png`, a unos 1.500 px del inicio).
2. Hay dos números grandes compitiendo, 5427 y 0427, y el que importa es el más pequeño y está a la derecha.
3. La prueba y el papeleo pesan igual que la noticia: seis tarjetas con el mismo contorno.
4. La acción («Coordinar la entrega») queda por debajo del pliegue en los tres anchos.
5. Cuatro pasos ya cumplidos ocupan más que el nombre de Laura.
6. **Fallos vistos:** en `R15-390.png` los números de las celdas se parten («040» arriba, «0» abajo), «Bloque» se escribe en vertical y el selector se sale de la tarjeta. En `R15-cerradas-1440.png` la lista se envía a las 20:05 y a las 20:12, antes del cierre de las 23:00.

**Cómo queda**
- *Escritorio (resultado).* Dos zonas. Izquierda: bloque del ganador y debajo la prueba. Lateral de 400: verificación, plazo y acción.
  1. Bloque negro: chip «Ganador», número monumental **0427** en Trébol, «Laura Restrepo», «laura.r · Medellín» y al pie «Moto Yamaha MT-03 2027».
  2. Una línea que une las dos cifras: «La Lotería de Medellín sacó el 5**427**. En esta rifa cuentan las tres últimas cifras.» Con serie: las dos cifras, igual que hoy.
  3. Lateral: estado de la identidad en una frase, fecha límite («Entrega el premio antes del 14/02/2027»), botón y canal. Los cuatro pasos quedan en lista compacta, sin tarjeta.
  4. «Evidencia» en filas, con su botón.
  5. «Mapa al cierre».
  6. «Cómo se elige al ganador», plegable y abierto por defecto en ventas cerradas.
- *Celular.* Bloque → frase de la identidad y plazo → cómo salió el número → evidencia → mapa → regla. El mapa pasa a 5 columnas con números completos (también con 5 cifras) y el selector ocupa su propia línea.
- *Tablet.* Una columna; bloque a todo el ancho y mapa de 10 columnas.
- *Bloque protagonista:* **Negro con el número en Verde Trébol** en el resultado. Sin foto inventada, sin confeti: Patrón Giro a baja densidad y el Giro de 12° una vez al entrar (600 ms). En ventas cerradas, **Verde Menta** con «900 de 1.000 boletos vendidos» y debajo «El sorteo es el 15/01/2027 a las 23:00». Sin vender, **ninguno**: número en negro grande sobre superficie hundida.
- *Dock:* celular, «Coordinar la entrega» (Trébol) con identidad verificada. Si está pendiente o rechazada, el dock lleva la frase que lo explica y el botón apagado. En ventas cerradas y sin vender no hay dock. *Vidrio:* dock, pestañas y barra superior; nunca en el bloque ni en el mapa.
- *Estados:*
  - Ventas cerradas: bloque Menta, cuenta regresiva en cifra tabular, pasos del reporte en lista, recaudo y no vendidos en filas.
  - Pendiente: el bloque se ve igual (el número ya ganó); el nombre va con «Verificando identidad». No se dice «Ya puedes…».
  - Rechazada: aviso negro con ícono y el texto de la API. Sin rojo.
  - Sin vender: titular «El 0427 no se vendió» y las dos frases de hoy.
  - Vendido sin datos del ganador: bloque con el número y «Estamos confirmando los datos de quien ganó».
  - Ventas abiertas: «Las ventas siguen abiertas» con el cierre y enlace al panel. No marca pasos como hechos.
  - Carga: silueta del bloque, dos filas y el mapa. Error: mensaje de hoy y «Reintentar»; el fallo del mapa se resuelve dentro del mapa.
- *Componentes del sistema por parte:* título y etiqueta → `Cabecera` + `Etiqueta`; bloque → **[pedir]** `BloqueProtagonista`; cifras que cuentan → **[pedir]** `CifrasPremio`; pasos → `Pasos`; avisos → `Aviso`; evidencia → `Lista`/`ElementoLista`; barra → `Progreso`; cuenta → `Cuenta`; mapa → `Numero` + `LeyendaNumeros` con el estado «No vendido» **[pedir]**; selector → `Selector`; botones → `Boton`; franja → **[pedir]** `DatosRifa`.
- *Textos que cambian:* «El sorteo empieza en 02:47:59 / Hoy, 15/01/2027…» → «Faltan 02:47:59» y la fecha; «Hoy» solo si de verdad es hoy. «N.º 0427» → «0427» dentro del bloque; el resto lo conserva.

**En los dos niveles**
- *Verificada por Clover:* el resultado sigue saliendo de la lotería; cambia quién recibe la lista y qué palabras se usan.
  - Franja: en vez del número de autorización, «Verificada por Clover».
  - Desaparece el paso «Lista enviada al operador»; quedan cuatro.
  - «Se envía antes del sorteo para que nadie pueda cambiarla después.» → «Clover la recibe antes del sorteo para que nadie pueda cambiarla después.»
  - Nota de privacidad → «Tu copia muestra el número y el alias de cada boleto. Clover recibe además el nombre y el documento de cada comprador.»
  - «Resultado oficial · Lotería de Medellín · Sorteo del 15/01/2027» → «Resultado de la Lotería de Medellín · Sorteo del 15/01/2027».
  - «Evidencia oficial» → «De dónde sale el resultado»; «Captura del resultado oficial» → «Captura del resultado»; «Sitio oficial de la Lotería de Medellín» → «Página de la Lotería de Medellín». El acta de la lotería y «Confirmado por Clover» quedan igual.
  - «El sorteo se reprograma con el operador y Clover te avisa la nueva fecha.» → «El sorteo se reprograma y Clover te avisa la nueva fecha.» (tarjeta sin vender y «Cómo se elige»).
  - Las cifras no cambian: 900 vendidos, $ 72.000.000 de recaudo.
- *Cinco garantías:* textos y cinco pasos como hoy, con el número de autorización visible también en celular.

**Se retira de lo local** — `EtiquetaContorno`, `Paso`, `Reloj`, `ComoSeElige`, `CifrasPremio` y las celdas de `MapaCierre`; clases `w6-ganador*`, `w6-premio`, `r6-premio`, `r6-giro`, `w6-evidencia*`, `w6-celda*`, `w6-celdas--cierre`, `r6-celdas-cierre`, `r6-celdas--5`, `w6-leyenda`, `w6-muestra*`, `w6-tiempo*`, `w6-barra`, `w6-ventas__grande`, `w6-cuenta`, `w6-bloque-ayuda`, `r6-selector`, `r6-deshabilitado`, `r6-etiqueta-sola`.

---

### TR2 · Día del sorteo con número aleatorio · `/rifas/[id]/sorteo` (rifas con `tipoSorteo: 'aleatorio'`)

**Hoy hace (lista de comprobación)**

Común
- [ ] Título y etiqueta por estado: «Sorteo de hoy» o «Día del sorteo» / Ventas cerradas; «Sorteo en vivo» / En vivo; «Resultado» / Sorteada; «Resultado» / Próximo a reprogramar.
- [ ] Franja con «Número aleatorio en vivo» en lugar de una lotería.
- [ ] «Volver a la rifa», solo en celular.
- [ ] Nunca hay un botón para pedir otro número.
- [ ] Cada paso dice su estado en texto para lector («Hecho.», «En curso.», «Pendiente.») y marca el actual con `aria-current`.

Antes (TR2a)
- [ ] Nombre de la rifa, «Hoy a las 20:00» o «El 05/02/2027 a las 20:00», y «Faltan 3 h 12 min · número aleatorio en vivo» (días y horas, horas y minutos, o minutos; «Empieza ahora» al llegar a cero). Se actualiza cada 30 s; reloj de la escena con el ejemplo y real con la API.
- [ ] «Todo listo para el sorteo», cinco pasos: Ventas cerradas (71.904 de 100.000), Boletería reportada a la autoridad, Lista de vendidos sellada (huella c81d…44f0), Prueba de transmisión (canal alterno · sin fallas), Sorteo en vivo («Lo conduce el equipo de Clover a las 20:00.»).
- [ ] «Comparte el enlace»: enlace visible, «Copiar» con aviso «Enlace copiado» (2 s, `aria-live`), «Compartir» con la hoja del sistema o copia si no la hay.
- [ ] «También sale en YouTube y Facebook de Clover.» (solo si hay redes) y «Ya avisamos a los 4.812 compradores.»
- [ ] «Ver la transmisión» deshabilitado con su razón: «Se activa cuando empiece la transmisión, a las 20:00.»

En vivo (TR2c)
- [ ] Cuadro negro «Transmisión del sorteo»: «En vivo», 4.770 personas («Lo están viendo…» para lector), «Pidiendo el número» o «Esperando el número» (`role="status"`), cinco puntos, número de autorización y «+18 · Juega con responsabilidad».
- [ ] «Quién lo está viendo»: Clover (app y web) 3.218, YouTube 1.040, Facebook 512, y la nota de que esas cifras las da cada red y pueden tardar.
- [ ] «Paso a paso» (`aria-live="polite"`): Número pedido con hora y segundos (20:03:12), Esperando el número con su prueba, Boleto ganador.

Hay ganador (TR2d)
- [ ] «Boleto ganador» 31508, etiqueta «Vendido».
- [ ] Quién ganó (Ana P. · Bucaramanga), Número al azar …127**31508** con las cifras que cuentan subrayadas, Registrado 05/02/2027 · 20:04:41, Prueba 0x7f3c…a9e1.
- [ ] «No tienes que registrar nada» con su explicación.
- [ ] «Lo que sigue»: Clover verifica a quien ganó; Entregas el premio (se coordina en Mensajes).
- [ ] «Ir a la entrega del premio» → `/rifas/[id]/entrega`.

Sin vender (TR2e)
- [ ] «Número sorteado» 86203 y «Sin vender · próximo a reprogramar».
- [ ] «Pide una nueva fecha» y por qué. Formulario prellenado: fecha 12/02/2027 (ayuda «La autoridad puede pedir otra.») y hora 20:00.
- [ ] Datos de solo lectura: Motivo, Soporte, Boletos que siguen (71.904). Nota «Por confirmar».
- [ ] Validación al enviar: fecha que exista («Escribe una fecha que exista, como dd/mm/aaaa.»), posterior al sorteo («La nueva fecha tiene que ser después del 05/02/2027.»), hora de 00:00 a 23:59. Errores enlazados al campo.
- [ ] «Enviar la solicitud» → «Enviando…» → «Solicitud enviada» con lo pedido, cuándo se envió y «Te avisamos cuando responda; puede pedir otra fecha.» El formulario desaparece. Error de envío con `role="alert"`, sin perder lo escrito.

- [ ] Estados: antes (sin parámetro), `?estado=en-vivo`, `?estado=ganador`, `?estado=sin-vender`, solicitud enviada (al enviar), sin datos del día («Todavía no hay datos del día del sorteo»), `?estado=cargando`, `?estado=error`.
- [ ] **No existen y hacen falta:** transmisión interrumpida o atrasada, y el paso solo de «en vivo» a «resultado» (hoy no se actualiza).

**Qué la hace genérica o poco amigable**
1. El número 31508 está centrado en una caja gris: el momento más importante de la rifa se ve como un campo inactivo (`TR2-ganador-1440.png`).
2. Antes del sorteo, lo único que el rifador puede hacer es compartir, y está al lado, con el mismo peso que un dato.
3. Un botón gris enorme que no sirve («Ver la transmisión») ocupa el lugar de la acción en `TR2-390.png`.
4. «huella c81d…44f0», «canal alterno» y «0x7f3c…a9e1» aparecen sin decir para qué sirven.
5. **Fallo:** la persona lee un código interno, «(DUDAS D-22)» (`TR2-sin-vender-390.png`).
6. Media pantalla queda en blanco en 1440 en los tres primeros estados.

**Cómo queda**
- *Antes.* Bloque **Verde Menta**: «Hoy a las 20:00» monumental, «Faltan 3 h 12 min» y el nombre de la rifa. Debajo, «Comparte el enlace» con el botón; después, los cinco pasos en lista. En escritorio los pasos van a la izquierda y compartir en el lateral, dentro de la primera vista.
- *En vivo.* El cuadro de video es el protagonista, **Negro**, a todo el ancho de la columna. Los controles y las cifras de audiencia van sobre vidrio oscuro; la franja con la autorización y el +18 va sobre negro sólido. Los puntos son tantos como cifras tenga la rifa y no giran ni simulan números. Paso a paso en el lateral; en celular, inmediatamente debajo del video, antes de la audiencia.
- *Hay ganador.* Bloque **Negro** con **31508** monumental en Trébol, «Ganador», «Ana P. · Bucaramanga» y Giro de 12° una vez. Debajo, «Cómo lo comprobamos»: una frase («Salió del número al azar …12731508: cuentan las cinco últimas cifras»), la hora y la prueba a un toque, con «Copiar». Lateral: lo que sigue y la acción.
- *Sin vender.* **Ningún bloque.** «El 86203 no se vendió» como titular, calma, formulario de dos campos y los datos fijos en lista. La solicitud enviada usa `Aviso` de éxito y deja a la vista lo pedido.
- *Dock (celular):* antes, «Compartir el enlace»; hay ganador, «Ir a la entrega del premio»; sin vender, «Enviar la solicitud». En vivo, ninguno. *Vidrio:* dock, pestañas y controles sobre el video. No en el número, los pasos ni la franja legal.
- *Estados:* sin datos, el texto de hoy con Patrón Giro; carga, silueta del bloque y cinco filas; error, el de hoy.
- *Componentes del sistema por parte:* bloque → **[pedir]** `BloqueProtagonista`; pasos → `Pasos`; compartir → `Boton` + `Notificacion`; cuadro en vivo → **[pedir]** `CuadroEnVivo` (el `Video` actual es de compra); audiencia y prueba → `Lista`; formulario → `Campo` + `Entrada`; avisos → `Aviso`; vacío → `EstadoVacio`.
- *Textos que cambian:* «Vendido» → «Ganador» en el chip del ganador (el boleto ya se dice que ganó); «Prueba» → «Prueba del sorteo»; «Con número aleatorio el sistema registra el ganador y el enlace a la prueba solo. Con lotería, tú los escribes.» → «El sistema ya registró el número ganador y su prueba.» (la segunda frase contradice a R15, donde lo confirma Clover); se quita «(DUDAS D-22)», que es una referencia interna.

**En los dos niveles**
- *Verificada por Clover:* **esta pantalla no existe en este nivel.** El código lo dice: el número aleatorio está apagado «mientras el operador y la autoridad no aprueben el generador» (`transparencia.ts:18`). La puerta se cierra antes, en TR1. Si aun así la API entrega una rifa V con número aleatorio, no se muestra ningún día de sorteo; se usa el estado sin datos con este texto: «El sorteo con número aleatorio todavía no está disponible. Llegará cuando Clover trabaje con un operador.», sin fecha prometida. Consecuencia: el tamaño de 100.000 solo admite número aleatorio (`tiposPermitidos`), así que tampoco se podría ofrecer en V. Va a dudas.
- *Cinco garantías:* como en «Cómo queda», con autorización en la franja del video, «Boletería reportada a la autoridad» y la solicitud a la autoridad.

**Se retira de lo local** — `PasoLegible`, `IconoEnVivo` (pedir el ícono oficial), `AvisoBreve`/`useAvisoBreve`; clases `r6-tr*`, `r6-gris`, `r6-resultado`, `r6-numero-grande`, `r6-numero-medio`, `r6-azar`, `r6-video*`, `r6-vivo`, `r6-conectados`, `r6-huella`, `r6-datos`, `r6-aviso-gris`, `r6-por-confirmar`, `r6-meta`, `r6-toast-zona`.

---

### R16 · Entrega del premio · `/rifas/[id]/entrega`

**Hoy hace (lista de comprobación)**

Común
- [ ] Etiqueta: Entrega pendiente, Entrega en curso, Esperando validación, Premio entregado. Migas y franja legal.
- [ ] Cuatro pasos: Coordinar, Entregar, Registrar, Validación de Clover.
- [ ] Tarjeta del ganador: nombre completo, boleto, ciudad (o «Ciudad por confirmar»), «Identidad verificada» con fecha o el texto de su estado; documento y celular solo con el ejemplo. «Usa estos datos solo para la entrega del premio.»
- [ ] «Escribirle a Laura» → su conversación, o `/mensajes`.

Por coordinar
- [ ] «Propón fecha, hora y lugar. Laura los confirma desde su app.»
- [ ] Campos: Fecha de la entrega, Hora, Lugar, Quién entrega (prellenado con el representante legal), Teléfono de contacto para la entrega.
- [ ] Ayuda «Debe ser antes del 14/02/2027, 30 días después del sorteo.», de `reglas.plazoEntregaDias`.
- [ ] Validaciones: «Elige una fecha a partir de hoy.»; «La fecha debe ser antes del …»; «Escribe la dirección completa, con ciudad.» (10 caracteres y una coma); «Escribe quién va a entregar el premio.»; «Escribe un teléfono de 10 cifras.»
- [ ] «Enviar la propuesta a Laura» → aviso «Enviaste la propuesta el … Esperando que Laura la confirme.», campos en solo lectura y «Cambiar la propuesta».
- [ ] «Acta de entrega» y «Declaración jurada» visibles y apagadas: «Disponible cuando acuerden la entrega».

En curso
- [ ] Cita acordada: fecha · hora y lugar.
- [ ] Acta: Premio, Serial, Rifa (autorización), Entrega.
- [ ] Casilla «Laura autorizó tomar fotos de la entrega para el acta.» Al quitarla se oculta la foto con el ganador.
- [ ] Casilla «Laura autorizó publicar esas fotos en el perfil de Motos del Valle S.A.S.» y ayuda «Pídele permiso antes de tomar las fotos. Si no autoriza, toma solo la foto del premio.»
- [ ] Foto del premio entregado (obligatoria: «Agrega la foto del premio entregado.»). JPG, PNG o WEBP, hasta 10 MB.
- [ ] Foto de la entrega con el ganador (opcional). JPG, PNG o WEBP, hasta 10 MB.
- [ ] Tarjeta de propiedad o trámite de matrícula a nombre de Laura (obligatoria: «Agrega la tarjeta de propiedad o el trámite de matrícula.»). Solo PDF, hasta 10 MB.
- [ ] En cada archivo: «Elegir archivo», arrastrar y soltar, QR «Continúa en tu celular» en las fotos, marca «Tomada con tu celular», nombre, peso, fecha y hora, «Repetir», «Quitar».
- [ ] Revisión previa con los mensajes de la API: tipo, archivo vacío, más de 10 MB. Error con `role="alert"`.
- [ ] Firmas de quien entrega y de quien recibe, con nombre, fecha y hora.
- [ ] Texto completo de la declaración jurada, en una región con foco de teclado.
- [ ] Casilla «Leí la declaración y la firmo como representante legal.» (obligatoria: «Marca la casilla de la declaración jurada.»).
- [ ] «Declaración jurada firmada» en PDF: opcional al registrar, con «Tienes 5 días hábiles después del acta para subir la declaración jurada en PDF.» de `reglas.plazoDeclaracionDiasHabiles`.
- [ ] «Declaración jurada de Laura · Recibida [fecha · hora]».
- [ ] «Registrar la entrega» valida todo; «Te faltan N datos para registrar la entrega.» con `role="alert"`.
- [ ] Diálogo «¿Registrar la entrega?»: «Después de registrarla no podrás cambiar el acta. Clover la revisa antes de liberar tu desembolso.», «Cancelar» y «Registrar». Foco atrapado, Escape y velo cierran.

Esperando y validada
- [ ] Esperando: «Registraste la entrega el … Clover la revisa en hasta 5 días hábiles. Te avisamos cuando la valide.» Sección para subir la declaración en PDF si falta.
- [ ] Validada: «Clover validó la entrega el 26/01/2027. Ya aprobamos tu desembolso.», «Ver la liquidación» → `/rifas/[id]/liquidacion`, interruptor «Fotos publicadas en tu perfil / Mostrar en mi perfil».
- [ ] Acta en solo lectura con su hora de firma, «Descargar el acta (PDF)», tres archivos, dos firmas, las dos declaraciones y el PDF subido.

- [ ] Estados: en curso (sin parámetro), `?estado=pendiente` (y propuesta enviada), `?estado=esperando`, `?estado=validada`, `?estado=cargando`, `?estado=error`.
- [ ] **No existen y hacen falta:** aún no se puede coordinar (sin ganador o identidad sin verificar), Clover pide corregir el acta, error al registrar y subida en curso.

**Qué la hace genérica o poco amigable**
1. Es un acta en una sola página de 4.045 px en celular, con la acción al final, después de la ficha del ganador (`R16-390.png`).
2. No separa lo que se hace **antes**, **durante** y **después** del encuentro. El rifador está de pie junto a una moto, con el celular en la mano, no frente a un formulario.
3. El avance (Coordinar, Entregar…) no dice cuánto falta de lo que sí depende de él.
4. Todo aparece ya marcado y cargado, incluso la firma bajo juramento: no se distingue qué falta de qué está hecho.
5. **Fallos vistos en `R16-390.png` y `R16-esperando-390.png`:** los títulos de las firmas se escriben letra por letra en vertical, «Repetir» y «Quitar» se montan entre columnas, «Quitar» se sale de la pantalla (14 px de desborde medido) y «Premio», «Serial» y «Entrega» se parten. En `R16-pendiente-390.png` el campo «Quién entrega» mide 36 px y no se lee, y la fecha sale cortada («22/01/202»). «Entrega del pre…» queda cortado en el título.

**Cómo queda**

R16 pasa a **cuatro etapas**, las mismas de hoy, y la de «Entregar» se divide en **cinco tareas cortas**. Es una sola entrega: se puede saltar entre tareas, nada se envía por partes y solo «Registrar la entrega» lo manda.

| Tarea | Qué contiene (todos los campos de hoy) | Se marca lista cuando |
| --- | --- | --- |
| 1. La cita y el premio | Fecha y hora, lugar, premio, serial, rifa | Es de lectura |
| 2. Permiso para las fotos | Las dos casillas y la ayuda. Sin la primera, la segunda se apaga | Respondió las dos |
| 3. Fotos y documento | Foto del premio, foto con el ganador (opcional, solo con permiso), tarjeta de propiedad o matrícula | Están las dos obligatorias |
| 4. Firmas | Quien entrega y quien recibe, con su hora | Están las dos |
| 5. Declaración jurada | Texto completo, casilla, PDF firmado (opcional ahora, con su plazo) y la declaración de Laura | Marcó la casilla |

- *Lo primero que se ve (escritorio):* titular «Entrega la moto a Laura» con la cita debajo («22/01/2027 · 10:00 · Sede de Motos del Valle, Cali»). A la izquierda, la tarea abierta; en el lateral de 400, la lista de tareas con su estado, la ficha corta de Laura con «Escribirle a Laura», y «Registrar la entrega».
- *Celular:* una tarea por pantalla, con `BarraPasos` («Tarea 3 de 5 · Fotos y documento») y «Continuar». Al final, «Revisa y registra»: las cinco con su estado y un enlace a cada una que falte. Las fotos se toman una debajo de otra, con la cámara primero.
- *Tablet:* como escritorio, con la lista de tareas arriba y plegable.
- *Bloque protagonista:* **ninguno** mientras es formulario. Al validarse, **Verde Menta**: «Premio entregado», «Clover validó la entrega el 26/01/2027», y el paso a la liquidación.
- *Dock:* «Enviar la propuesta a Laura», «Continuar» o «Registrar la entrega» según la etapa (un solo Trébol); validada, «Ver la liquidación». *Vidrio:* dock y pestañas; nunca en campos, archivos, firmas ni declaración.
- *Estados:*
  - Por coordinar: un formulario de cinco campos en una columna en celular; fecha y hora con selector. Las tareas siguientes se ven en gris con «Cuando acuerden la entrega». Enviada: los datos en lectura y «Cambiar la propuesta».
  - Faltan datos: resumen arriba, «Te faltan 2 cosas para registrar», con enlaces; el foco va al resumen. Rojo solo en el campo.
  - Esperando: qué pasa ahora y el plazo; si falta el PDF, esa es la única tarea destacada.
  - Error al registrar: «No pudimos registrar la entrega. Tus datos siguen aquí.» y «Reintentar».
  - Carga: titular, cinco filas y ficha lateral.
- *Componentes del sistema por parte:* avance → `BarraPasos` + `Pasos`; tareas → `Lista` + `ElementoLista`; campos → `Campo` + `Entrada`; fecha → `Calendario`; casillas → `Casilla`; archivos → `CargaArchivo`, con vista previa, arrastrar y QR **[pedir]**; firma → **[pedir]** `Firma`; confirmación → `Dialogo`; interruptor → `Interruptor`; avisos → `Aviso`; ganador → `Avatar` + `Lista`.
- *Textos que cambian:* «Te faltan 1 datos…» → singular correcto; «Continúa en tu celular» → «Toma la foto con tu celular». La declaración, las casillas y el diálogo no cambian en 5G.

**En los dos niveles**
- *Verificada por Clover:* las cinco tareas siguen; Clover revisa la entrega a mano y de eso depende el desembolso.
  - Franja y ficha del acta: «Rifa · Res. 0000 de 2026» → «Rifa · RF-00142 · Verificada por Clover».
  - Declaración: «…de la rifa autorizada con la Res. 0000 de 2026, nuevo y a su nombre…» → «…de la rifa RF-00142, publicada en Clover, nuevo y a su nombre…». El resto, «declaro bajo la gravedad de juramento» incluido, queda igual. **Es texto legal: propuesta que debe aprobar un abogado antes de publicarse.**
  - En la revisión se dice qué mira Clover: «Clover revisa las fotos, el documento a nombre de Laura, las firmas y la declaración antes de liberar tu desembolso.» Es una descripción de lo que hoy se entrega; confirmar con el equipo que es su lista real.
  - Plazos de 30 días y 5 días hábiles: siguen a la vista mientras la API los entregue. Ver dudas.
  - Las cifras no aplican en esta pantalla.
- *Cinco garantías:* como en «Cómo queda», con el número de autorización en el acta y en la declaración.

**Se retira de lo local** — `Campo`, `CasillaArchivo`, `Firma`, `DatosActa`, `TarjetaGanador` como tarjeta con contorno, el botón oculto `r6-registrar`; clases `w6-foto*`, `w6-fotos*`, `w6-firma*`, `w6-firmas--lectura`, `w6-datos2`, `w6-cita*`, `w6-plegada*`, `w6-form*`, `w6-declaracion`, `w6-interruptor-fila`, `r6-carga*`.

---

### R17 · Liquidación · `/rifas/[id]/liquidacion`

**Hoy hace (lista de comprobación)**
- [ ] Título «Liquidación» con etiqueta: En revisión, Aprobado, Transferido, Pago devuelto, o el texto de la API («Espera la entrega del premio»).
- [ ] Franja legal con «900 de 1.000 boletos vendidos».
- [ ] «Descargar la liquidación en PDF».
- [ ] «Te vamos a desembolsar» o «Te desembolsamos» $ 71.672.000, con banco, tipo, terminación y titular de la cuenta (de la API si vienen; si no, la cuenta del rifador).
- [ ] «Pagaste por adelantado» $ 18.240.000: derechos $ 11.200.000 + comisión $ 6.400.000 + póliza $ 640.000, con el origen del porcentaje.
- [ ] «Neto después de costos» $ 53.432.000. «Neto después del premio» $ 21.432.000, con el premio − $ 32.000.000.
- [ ] «La póliza (2 % del valor del premio) no se devuelve.» y «Este resultado es una referencia para ti. No incluye impuestos ni otros gastos de tu empresa.»
- [ ] Desglose · Ventas: 900 × $ 80.000 = $ 72.000.000; pasarela 2,9 % = − $ 2.088.000.
- [ ] Desglose · Derechos de explotación: adelantado 14 % de $ 80.000.000 = $ 11.200.000; corresponden a lo vendido 14 % de $ 72.000.000 = $ 10.080.000; te devolvemos + $ 1.120.000.
- [ ] Desglose · Comisión de Clover: adelantada 8 % = $ 6.400.000; corresponde $ 5.760.000; te devolvemos + $ 640.000.
- [ ] Total «Desembolso» con su fórmula y «Porcentajes de ejemplo. Los valores finales los confirma Clover.»
- [ ] Origen de cada porcentaje: «Supuesto» o «Regla legal».
- [ ] «Estado del desembolso», siempre cuatro pasos: Entrega registrada, En revisión («Desde el …»), Aprobado (doble aprobación por encima de $ 20.000.000, con el texto de la API si viene), Transferido (fecha y cuenta, o «Programado para el 27/01/2027»). El paso actual sin fecha va «En curso», no hecho; muestra la nota de la API.
- [ ] En revisión: «Liberamos tu desembolso cuando Clover valide la entrega del premio.»
- [ ] Devuelto: «El banco devolvió la transferencia a la cuenta terminada en 4321. Revisa tus datos bancarios y la volvemos a enviar.» y «Revisar datos bancarios» → `/cuenta/banco`.
- [ ] «Ver comprobante»: apagado con su razón hasta que haya transferencia. Diálogo con Fecha, Valor, Titular, NIT, Cuenta y Referencia (esta solo con el ejemplo), «Cerrar» y «Descargar (PDF)». Foco inicial en el título, Escape y velo cierran.
- [ ] «¿Algo no cuadra? Escríbenos» → `/historial?seccion=soporte`.
- [ ] Estados: transferido (sin parámetro), `?estado=comprobante`, `revision`, `aprobado`, `devuelto`, `cargando`, `error`.
- [ ] **No existen y hacen falta:** todavía no hay liquidación (hoy se ve como error de conexión), resultado final negativo y «Espera la entrega del premio» como estado propio con su acción.

**Qué la hace genérica o poco amigable**
1. Cuatro cifras del mismo tamaño y ninguna manda. La que importa es la primera, pero nada lo dice.
2. La cuenta se cuenta dos veces: arriba en tarjetas con «neto» y abajo en un desglose de nueve filas.
3. Las filas no se pueden sumar en orden: «Pagaste», «Corresponden» y «Te devolvemos» están en la misma columna, pero solo la tercera entra en el total.
4. Habla de contabilidad («Neto después de costos», «emitidos») a alguien que pregunta «¿cuánto me llega y cuándo?».
5. **Fallos vistos:** en `R17-768.png` las cuatro cifras se salen de sus tarjetas y se pisan («$ 71.672.», «$ 18.240.»), y el título se corta en «Liqu…». En `R17-390.png` «Pasarela de pagos» se parte letra por letra. En `R17-comprobante-390.png` el diálogo se sale por la derecha: no se ven los valores, ni la equis, ni «Descargar».

**Cómo queda**

*1. El bloque (Verde Trébol, texto negro, único de la pantalla).*
> Te vamos a desembolsar
> **$ 71.672.000**
> A tu cuenta corriente terminada en 4321 · Motos del Valle S.A.S.
> Paso 2 de 4 · En revisión — Lo liberamos cuando Clover valide la entrega del premio.

El avance es una barra de cuatro tramos con el nombre del paso actual; la línea completa, con fechas y doble aprobación, queda en el lateral (escritorio) o justo debajo (celular). Los botones dentro del bloque son negros: Trébol sobre Trébol no existe.

*2. La cuenta que suma hasta esa cifra.* Solo entran las filas que suman o restan. **Comprobada contra `liquidacion.tsx:172` y `simulador.ts`:**

| | |
| --- | ---: |
| Vendiste 900 boletos | $ 72.000.000 |
| Menos la pasarela de pagos | − $ 2.088.000 |
| Más derechos que te devolvemos | + $ 1.120.000 |
| Más comisión que te devolvemos | + $ 640.000 |
| **Te vamos a desembolsar** | **$ 71.672.000** |

72.000.000 − 2.088.000 + 1.120.000 + 640.000 = 71.672.000 ✔

*3. El detalle, a un toque en cada fila.* Pasarela: «2,9 % de lo vendido». Derechos: «Pagaste $ 11.200.000 por 1.000 boletos (14 % de $ 80.000.000). Por los 900 vendidos eran $ 10.080.000. Te devolvemos la diferencia.» Comisión: lo mismo con $ 6.400.000 y $ 5.760.000 al 8 %. Cada uno con su origen: «Fijado por ley» o «Valor de Clover, puede cambiar». «Ver todo el detalle» los abre a la vez; al imprimir salen abiertos.

*4. «Al final te quedó», aparte y sin color.*

| | |
| --- | ---: |
| Te desembolsamos | $ 71.672.000 |
| Menos lo que pagaste por adelantado (derechos, comisión y póliza) | − $ 18.240.000 |
| Después de los costos | $ 53.432.000 |
| Menos el valor del premio | − $ 32.000.000 |
| **Al final te quedó** | **$ 21.432.000** |

71.672.000 − 18.240.000 = 53.432.000 ✔ · 53.432.000 − 32.000.000 = 21.432.000 ✔ · 11.200.000 + 6.400.000 + 640.000 = 18.240.000 ✔. Siguen las dos notas de hoy (póliza y referencia).

*5. Cuando el resultado final es negativo.* Es el caso de `RF-00203` en `liquidacion-linea.json`: 7 boletos vendidos de 100.000, premio de $ 90.000.000.
- El desembolso **nunca** es negativo: son $ 44.010.514. Pero $ 43.996.920 de esa cifra son dinero que el rifador ya había puesto. La cuenta: 14.000 − 406 + 27.998.040 + 15.998.880 = 44.010.514 ✔.
- Final: 44.010.514 − 45.800.000 = − 1.789.486; menos el premio de 90.000.000 = **− 91.789.486** ✔.
- **El bloque pasa a Verde Pino con texto blanco.** La cifra y el dato son los mismos, pero celebrar en Trébol a quien perdió dinero sería una burla. Se suma una línea: «De esta cifra, $ 43.996.920 son derechos y comisión que habías pagado de más.»
- El titular de la segunda cuenta cambia de «Al final te quedó» a **«En esta rifa pusiste más de lo que recibiste»**, con la cifra en positivo: «$ 91.789.486». La tabla conserva los signos. Todo en negro, sin rojo, sin flecha hacia abajo.
- Debajo, solo hechos: «Vendiste 7 de 100.000 boletos. El premio y los costos sumaron más que las ventas.» Sin consejos ni invitación a hacer otra rifa. Queda a la mano «¿Algo no cuadra? Escríbenos».
- Si el resultado es exactamente cero: «Al final quedaste a ras».

- *Escritorio:* bloque a todo el ancho del área principal, las dos cuentas debajo; lateral de 360 con los cuatro pasos, comprobante y ayuda. *Tablet:* una columna; la cifra baja de escala antes que partirse. *Celular:* bloque, pasos, cuenta, «Al final…», ayuda. «Descargar la liquidación en PDF» deja la cabecera y va al final de la cuenta.
- *Bloque protagonista:* Verde Trébol con $ 71.672.000; Verde Pino si el resultado final es negativo; Negro si el banco devolvió el pago.
- *Dock:* ninguno por defecto. Transferido: «Ver comprobante» (negro). Devuelto: «Revisar datos bancarios» (Trébol). *Vidrio:* barra superior, dock y pestañas; nunca en cifras ni en la cuenta.
- *Estados:*
  - Espera la entrega: el mismo bloque, «Paso 1 de 4», y enlace a la entrega.
  - Aprobado: «Programado para el 27/01/2027».
  - Transferido: «Te desembolsamos» y «Llegó a tu cuenta… el 27/01/2027». Los cuatro pasos se pliegan.
  - Devuelto: bloque Negro con ícono de alerta y el texto de hoy; la cifra sigue visible para que nadie crea que se perdió.
  - Todavía no hay liquidación: «Tu liquidación aparece cuando se cierre el sorteo».
  - Carga: silueta del bloque y cinco filas. Error: «No pudimos cargar tu liquidación» + «Tu dinero no cambia por esto» + «Reintentar».
  - Comprobante: `Dialogo` en escritorio y `HojaInferior` en celular, valores en la segunda línea si no caben.
- *Componentes del sistema por parte:* bloque → **[pedir]** `BloqueProtagonista` con avance; cuentas → **[pedir]** `CuentaDetallada` (`Resumen` no tiene signo, subtotal ni detalle plegable); pasos → `Pasos`; comprobante → `Dialogo`/`HojaInferior` + `Resumen`; aviso → `Aviso`; botones → `Boton`; ayuda → `ElementoLista`.
- *Textos que cambian:* «Neto después de costos» → «Después de los costos»; «Neto después del premio» → «Al final te quedó»; «Boletos vendidos» → «Vendiste 900 boletos»; «Regla legal» → «Fijado por ley»; «Supuesto» → «Valor de Clover, puede cambiar»; «NIT» → «Documento» cuando el titular es una persona.

**En los dos niveles**
- *Verificada por Clover:* sin derechos ni póliza la cuenta tiene una fila menos. Moto con 900 vendidos, `calcularEscenario` con derechos y póliza en 0:

| La cuenta | V | 5G |
| --- | ---: | ---: |
| Vendiste 900 boletos | $ 72.000.000 | $ 72.000.000 |
| Menos la pasarela (2,9 %) | − $ 2.088.000 | − $ 2.088.000 |
| Más derechos que te devolvemos | no existe la fila | + $ 1.120.000 |
| Más comisión que te devolvemos | + $ 640.000 | + $ 640.000 |
| **Te vamos a desembolsar** | **$ 70.552.000** | **$ 71.672.000** |
| Menos lo que pagaste por adelantado | − $ 6.400.000 (solo comisión) | − $ 18.240.000 |
| Después de los costos | $ 64.152.000 | $ 53.432.000 |
| Menos el valor del premio | − $ 32.000.000 | − $ 32.000.000 |
| **Al final te quedó** | **$ 32.152.000** | **$ 21.432.000** |

  - Ojo con la lectura: en V el desembolso es **$ 1.120.000 menor** y al rifador le quedan **$ 10.720.000 más** (los $ 10.080.000 de derechos y los $ 640.000 de póliza que no pagó). Por eso las dos cuentas tienen que verse juntas.
  - Desaparecen: fila y detalle de derechos, «póliza» en el adelanto, «La póliza (2 %…) no se devuelve» y el origen «Fijado por ley». No se muestran en $ 0.
  - «Menos lo que pagaste por adelantado» → «Menos la comisión que pagaste por adelantado».
  - Franja: «Verificada por Clover» en lugar de la autorización. La revisión de la entrega y la doble aprobación siguen: son controles de Clover.
  - Si en V la comisión no se cobra por adelantado (duda 5): 72.000.000 − 2.088.000 − 5.760.000 = **$ 64.152.000** de desembolso, sin adelanto; al final quedan los mismos $ 32.152.000.
  - Negativo en V, para probar: la misma moto con 390 vendidos desembolsa $ 34.199.200 y termina en − $ 4.200.800. `RF-00203` en V: desembolso $ 16.012.474 y final − $ 89.987.526.
- *Cinco garantías:* como en «Cómo queda».

**Se retira de lo local** — `Origen`, `Fila`, el diálogo propio del comprobante; clases `w6-cifras`, `w6-cifra*`, `w6-desglose*`, `w6-supuesto`, `r6-fija`, `r6-dialogo-comprobante`, `r6-foco-titulo`, `w6-datos*`, `w6-franja`, `r6-franja`.

---

## 3.5 Mensajes (R22 a R26)

Código leído: `src/locales/f7m/` completo con sus pruebas, `src/estilos/f7m.css` y las reglas del chat en `web.css`, `app.css` y `clover.css`. Capturas: las 63 de R22 a R26. No se tocó código.

### Decisiones del flujo (valen para las cinco pantallas)

**1. Lo privado y lo público se distinguen por la forma, no por un letrero.**

| | Privado | Uno a muchos | Público |
| --- | --- | --- | --- |
| Dónde | R23 y chat de grupo | R24 canal | R26 preguntas |
| Fondo | Blanco | Blanco | Superficie `#F6F8F7` |
| Contenido | Burbujas a dos lados | Una columna de publicaciones firmadas | Ficha pregunta y respuesta, como la ve el comprador. Nunca burbujas |
| Señal fija | Candado y «Privada» bajo el nombre | Megáfono y «412 compradores» | Franja Menta con ojo y «Pública» |
| Verbo del botón | Enviar | Publicar | Publicar |

**2. Burbujas, con contraste medido (WCAG).** La propia va en **Verde Pino**, no en negro: en el manual el Pino es «tuyo», y así el negro queda para los botones. Con negro, la burbuja y «Enviar» pesaban igual.

| Pieza | Fondo | Texto | Contraste | Hora y rótulo |
| --- | --- | --- | --- | --- |
| Propia | `#063D27` | `#FFFFFF` | 12,32 | Blanco al 72 %: 7,16 |
| Ajena | `#EEF2F0` | `#000000` | 18,59 | `#5D6A64`: 5,01 |
| Automática (IA) | `#B8F5D4` | `#000000` | 17,05 | Pino: 10,00 (no `#5D6A64`: da 4,59, muy justo) |
| Fragmento oculto | `#FFFFFF` | Pino | 12,32 | Igual dentro de propia y de ajena |
| Aviso de bloqueo | `#F6F8F7` | Pino | 11,55 | Ícono candado |
| Error de campo | `#FFFFFF` | `#E11D48` | 4,70 | Sobre `#EEF2F0` baja a **4,16 y no pasa**: el mensaje va debajo del campo, sobre blanco |

La ajena contra el lienzo da 1,13: no se separa por color, sino por lado, forma y texto. Por eso no se quita la alineación ni la Esquina Ganadora. En la propia, la esquina recta es la superior derecha. En la ajena se propone redondear las cuatro: hoy usa la superior **izquierda** recta, que no es la forma de la marca.

**3. Columnas según el ancho del área, no el de la ventana** (con consultas de contenedor, porque el menú se contrae):

| Área disponible | Se ve |
| --- | --- |
| ≥ 1120 (ventana de 1440 con menú abierto, 1280 contraído) | Bandeja 320 · hilo flexible (528 en 1440) · contexto 320 |
| 680 a 1119 (incluye tablet de 768) | Bandeja 264 a 320 · hilo. El contexto se abre con «Detalles» en un panel lateral sólido |
| < 680 (celular) | Una columna: bandeja, o conversación con «Volver a Mensajes». «Detalles» es una hoja inferior |

Hoy en 1280 con el menú abierto al hilo le quedan 328 px, y en 768 solo hay una columna aunque caben dos. El hilo se limita a 720 de lectura, centrado.

**4. Celular.** La conversación ocupa el alto visible (`dvh`): cabecera de 56 (atrás, avatar, nombre, opciones), hilo con desplazamiento propio y compositor abajo. No se repiten «Mensajes», las migas ni la invitación a la app. Compositor y pestañas forman una sola barra **sólida** de dos pisos; con el teclado abierto se esconde el de pestañas. Es la excepción a la cápsula de vidrio de 2.4, coherente con 2.6.

**5. Sin bloque protagonista** en ninguna. Excepción acotada: el diálogo de publicar del canal, que es una vista propia.

---

### R22 · Mensajes · `/mensajes`

**Hoy hace (lista de comprobación)**
- [ ] Título y migas «Mensajes»; botón «Respuestas automáticas» a `/respuestas-automaticas`.
- [ ] Campo «Buscar en mensajes» (con nombre accesible): filtra por título y último mensaje, sin distinguir mayúsculas; en grupos, por nombre y descripción.
- [ ] Fila fijada «Asistente de Clover», «Inteligencia artificial», «Te ayudo con tus rifas, tus videos y tus respuestas.», ícono con nombre «Fijada»; lleva a `/asistente`. Sale también en vacío, carga y error.
- [ ] Banda «Tienes 4 preguntas sin responder» (singular con 1), «Son públicas: las ven todos en la ficha de la rifa.»; lleva a `/preguntas`; no sale con 0.
- [ ] Filtros Todos, Compradores, Canales, Grupos (`aria-pressed`, grupo «Filtrar») y enlace «Ver grupos» a `/mensajes/grupos`.
- [ ] Fila de comprador: iniciales (del nombre real si compró; si no, del alias), alias, rifa, último mensaje, fecha y no leídos («2 sin leer»).
- [ ] Fila de canal: megáfono y «Canal · 412 compradores». Fila de grupo: usuarios y «Grupo · 248 miembros».
- [ ] Hora si es de hoy (`09:34`); si no, fecha (`28/11/2026`).
- [ ] Respuesta automática en la vista previa: ícono de rayo y el texto «Respuesta automática: …».
- [ ] La vista previa ya llega filtrada: «Enlace oculto», nunca el enlace.
- [ ] Con «Grupos»: ayuda «Grupos para conversar con tus seguidores. Las ventas y los pagos van siempre por la rifa, nunca por el grupo.»; filas con «Creado por ti» o «Administras», miembros y último mensaje o descripción; abren `/mensajes/grupos?grupo=…`.
- [ ] Acciones por fila al pasar el cursor o enfocar: Silenciar o Quitar silencio, Archivar (no en canales) y «Más opciones de laura.r» con Marcar como leído o no leído, Silenciar y Archivar.
- [ ] Archivar avisa «Archivamos la conversación con laura.r.» con «Deshacer»; dura 6 segundos.
- [ ] Silenciada: ícono con nombre. Marcar como no leído pone al menos 1. La conversación abierta no muestra contador.
- [ ] Menú: abre con el foco en la primera opción, flechas arriba y abajo, Escape cierra y devuelve el foco, clic afuera cierra.
- [ ] Fila abierta con `aria-current`; foco visible en filas, asistente y banda.
- [ ] Centro: «Elige una conversación», «Abre un chat, un canal o un grupo de la lista.»
- [ ] Avisos: «Entérate cuando te escriban», «Te avisamos de mensajes de compradores, preguntas nuevas y de la revisión de tus rifas y videos. Nada de publicidad.», «Activar notificaciones», «Ahora no». El permiso del navegador solo se pide tras un clic.
- [ ] Avisos negados: «Las notificaciones están desactivadas. Revisa Mensajes con frecuencia o actívalas desde el candado de la barra de direcciones.», con cerrar.
- [ ] Sin datos en la API: a un rifador que no es el sembrado le llega la bandeja vacía; el menú muestra «—».
- [ ] Anchos hoy: tres columnas desde 1280; dos entre 1024 y 1279; solo bandeja por debajo de 1024.
- [ ] Estados: principal; `notificaciones`; `notificaciones-negado`; `vacio`; carga (cinco filas de esqueleto, «Cargando tus mensajes…») y error («No pudimos cargar tus mensajes.», «Revisa tu conexión e inténtalo de nuevo.», «Reintentar»), estos dos sin `?estado=`.
- [ ] Sin resultados: «No encontramos “…” en tus mensajes.»; «No tienes canales.» con «Cada rifa en venta tiene su canal. Se crea solo cuando empiezan las ventas.»; «No tienes grupos.» con «Crear un grupo»; «No tienes chats con compradores.»
- [ ] No existen y harían falta: `?estado=cargando` y `error` para revisarlos; dónde ver lo archivado.

**Qué la hace genérica o poco amigable**
- Antes de la primera persona hay cinco cosas. En `R22-390.png` laura.r aparece a 645 px de alto: en un celular real, casi fuera de la primera pantalla.
- Lo urgente no destaca: Laura (dos sin leer, con un enlace sospechoso) pesa lo mismo que juanca88, ya resuelto. Leído y no leído solo cambian en la bolita.
- El último mensaje se corta a unos 25 caracteres en 1440 por reservar la columna de la fecha en las tres líneas.
- «Grupos» y «Ver grupos», juntos, parecen lo mismo y hacen cosas distintas; además parten los filtros en dos renglones.
- **Fallo:** el vacío no existe por debajo de 1024. `R22-vacio-390.png` y `R22-vacio-768.png` son una página en blanco con el asistente arriba.
- **Fallo:** las acciones de fila dependen del cursor; en pantalla táctil no se llega a Silenciar, Archivar ni Marcar.

**Cómo queda**
- *Lo primero que se ve:* las personas que esperan respuesta. Orden en escritorio: título H1 y buscador; filtros en un renglón; franja de preguntas; filas; asistente fijado como fila compacta de 56, arriba de las conversaciones. Lo no leído va con nombre y mensaje en 700 y contador Pino con texto blanco; lo leído, en peso normal. El último mensaje usa dos renglones.
- *Celular:* título y buscador en una sola barra, filtros con desplazamiento horizontal, franja de preguntas de 56 y filas desde unos 280 px. «Respuestas automáticas» pasa al menú de opciones de la cabecera, con su nombre completo.
- *Tablet:* bandeja de 264 a 320 y al lado el centro; así el vacío y «Elige una conversación» se ven.
- *Filas:* sin caja, separador sutil alineado al texto, 76 de alto. Seleccionada: Menta. Personas con iniciales; canal y grupo con ícono. Todas con Esquina Ganadora.
- *Franja de preguntas:* Menta, ícono de ojo, «4 preguntas públicas por responder». Es la única franja de color de la bandeja.
- *Acciones de fila:* botón «Más opciones» de 44 siempre visible en táctil; en escritorio, al pasar el cursor o enfocar. Deslizar sería un extra, nunca el único camino.
- *«Ver grupos»:* pasa a «Administrar grupos» dentro del filtro Grupos, junto a «Crear un grupo». No se pierde el enlace.
- *Bloque protagonista:* ninguno; el contenido son las personas.
- *Dock:* ninguno. *Vidrio:* pestañas del celular y barra superior con contenido debajo; no en filas ni en el buscador.
- *Estados:* **vacío** ocupa el centro en dos y tres columnas y va debajo del asistente en celular, con Patrón Giro, su texto de hoy y «Ver mis rifas»; se ocultan buscador y filtros. **Carga:** filas con avatar cuadrado y dos líneas; al releer se conservan las filas. **Error:** en el lugar de las filas, con «Reintentar»; el asistente sigue. **Notificaciones:** aviso de una frase y dos botones encima de las filas. **Negadas:** una línea con ícono y cerrar de 44. El diálogo del navegador dibujado sale de la pantalla: lo pinta el navegador.
- *Componentes:* buscador → `Entrada`; filtros → `Chips` y `Chip`; filas → **[pedir]** `FilaConversacion`; avatar → `Avatar` (**[pedir]** Esquina Ganadora en personas y 48 px); franja y avisos → `Aviso`; archivar → `Notificacion`; opciones → **[pedir]** `MenuOpciones`; vacío → `EstadoVacio`; error → `EstadoError`; carga → `Esqueleto`; columnas → **[pedir]** `TresColumnas`.
- *Textos:* «Tienes 4 preguntas sin responder» → «4 preguntas públicas por responder». «Ver grupos» → «Administrar grupos». El resto queda.

**En los dos niveles** — Igual en los dos niveles. La bandeja no lleva sello: repetirlo en cada fila sería ruido. Si el último mensaje cita una autorización, es texto de quien lo escribió y no se altera.

**Se retira de lo local** — `w7-buscar`, `w7-fijada`, `w7-banda`, `w7-filtros`, `w7-conv*`, `w7-noleidos`, `w7-n1*`, `w7-permiso-nav`, `r7m-fila*`, `r7m-esq*`, `r7m-esqueleto*`, `r7m-n3`, `r7m-menu*`, `r7m-toast`, `r7m-sin-resultados`; `AvisoBreve`, `MenuOpciones`, `CentroVacio`, `ContextoVacio`, `DialogoNavegador`, `iniciales`.

---

### R23 · Conversación con comprador · `/mensajes/[id]`

**Hoy hace (lista de comprobación)**
- [ ] Abre según el tipo: comprador (esta), canal (R24) o grupo (chat de grupo). Migas «Mensajes / laura.r».
- [ ] Bandeja a la izquierda con la conversación marcada; por debajo de 1024 se oculta y sale «Volver a Mensajes».
- [ ] Cabecera: iniciales, alias, «Compradora · 1 boleto de esta rifa» (singular y plural; no sale sin compras) y «Más opciones».
- [ ] Opciones: Silenciar o Quitar silencio, Respuestas automáticas, Reportar, Bloquear (no si ya está bloqueada).
- [ ] Rifa citada: nombre, `$ 80.000`, `640 de 1.000 vendidos` con barra, sorteo `15/01/2027 · 23:00`, lotería; abre `/rifas/RF-00142` («… : ver el panel de la rifa»).
- [ ] Aviso fijo: «Esta conversación es privada. Los teléfonos y los enlaces de pago se ocultan solos. Puedes reportar o bloquear desde el menú.»
- [ ] Separador «Hoy · 30/11/2026» o fecha. Hora en cada burbuja. «Leído» si la otra persona escribió después.
- [ ] Teléfono o enlace oculto: píldora con ojo tachado, «Teléfono oculto» o «Enlace oculto»; `••••` para lector y copia.
- [ ] Debajo, visible para las dos partes: «Ocultamos un número de teléfono. En Clover los pagos y los datos de contacto no se comparten por chat.» u «Ocultamos un enlace de pago. Los boletos solo se pagan dentro de Clover.»
- [ ] Los dominios de Clover sí se pueden compartir. No se confunden con teléfonos los montos, boletos ni fechas.
- [ ] Automática: «Respuesta automática · Inteligencia artificial» con rayo, del lado del rifador. Mensajes del sistema: aviso con ícono.
- [ ] Aviso previo al escribir (se anuncia): «Tu mensaje tiene un número de teléfono. Si lo envías, lo ocultamos. En Clover los datos de contacto no se comparten por chat.» y «Tu mensaje tiene un enlace de pago. Si lo envías, lo ocultamos. Los boletos solo se pagan dentro de Clover.»
- [ ] Sugerencias: «Sugerida por el asistente · Inteligencia artificial», «Ocultar»; al tocar una, se copia al campo, lleva el foco y **no** se envía. Desaparecen al escribir.
- [ ] Con texto sugerido: «Texto sugerido por el asistente. Revísalo y edítalo antes de enviar.» y «Quitar». El aviso de contenido oculto tiene prioridad.
- [ ] Compositor: crece de 72 a 144 px; Intro envía, Mayús + Intro salta de línea, la composición del teclado no envía; «Enviar» inactivo si está vacío.
- [ ] «Adjuntar» inactivo: «Adjuntar fotos todavía no está disponible en la web».
- [ ] Envío inmediato ya filtrado; «Enviando…» para lector; si falla, «No se envió. Haz clic para reintentar.» reintenta con el texto filtrado.
- [ ] El hilo baja al último mensaje y recibe foco de teclado.
- [ ] Contexto: iniciales, alias, «Laura R.» (nombre e inicial), «Compró el 30/11/2026 · 09:12», «Ver perfil» (inactivo), «Sus boletos en esta rifa» con `N.º 0427` y `$ 80.000`, bloque «Rifa» (Autorizada · número, Póliza N.º, sorteo, lotería) y acciones Reportar, Bloquear o Desbloquear, Respuestas automáticas.
- [ ] Reportar: cinco motivos, «Detalles (opcional)», «Cuéntanos qué pasó. El equipo de Clover revisa la conversación; laura.r no sabrá quién la reportó.», «Adjuntamos los últimos 20 mensajes, incluido lo que ocultamos, para que el equipo pueda revisarlo.», Cancelar, «Enviar el reporte».
- [ ] Tras reportar: «Recibimos tu reporte», «Te avisamos en Mensajes cuando lo revisemos. Si quieres, también puedes bloquear a laura.r.», «Bloquear a laura.r», «Listo». Si falla, lo dice y permite repetir.
- [ ] Bloquear: «No podrá escribirte ni ver tus respuestas en este chat. Sus boletos siguen vigentes y participa en el sorteo igual.»
- [ ] Bloqueada: «Bloqueaste a laura.r. No puede escribirte.» y «Desbloquear» en lugar del compositor.
- [ ] Diálogos: foco atrapado, Escape, clic en el velo, foco de vuelta.
- [ ] Estados: principal; `enlace`; `bloqueada`; `reportar`; `sugerencia`; carga («Cargando la conversación…»); error con «Reintentar»; no encontrada («No encontramos la conversación.», «Elige otra de la lista.»). Sin `?estado=`: carga, error, no encontrada, envío fallido, reporte enviado o fallido, bloquear.
- [ ] No existen y harían falta: conversación sin mensajes; rifa citada en cada estado; `?estado=` para lo anterior.

**Los estados de la rifa citada.** Hoy la tarjeta es idéntica en los diez estados: una rifa sorteada sigue mostrando precio y avance como si vendiera. Con los datos que `Rifa` ya trae:

| Estado | Segunda línea | Etiqueta |
| --- | --- | --- |
| En venta | `$ 80.000` · 640 de 1.000 vendidos · Sorteo 15/01/2027 | En venta (Menta) |
| Ventas cerradas | 640 de 1.000 vendidos · Sorteo 15/01/2027 · 23:00 | Ventas cerradas (hundida) |
| Sorteada | Se sorteó el 15/01/2027 · Lotería de Medellín | Sorteada (Pino, texto Menta) |
| Premio entregado, Liquidada | Se sorteó el 15/01/2027 | Su nombre (hundida) |
| Borrador, En revisión, Con observaciones, Radicada, Autorizada | Sorteo 15/01/2027 | Su nombre |
| Sin rifa | No se dibuja la franja (como hoy) | — |

**Qué la hace genérica o poco amigable**
- **Fallo grave:** en celular no se ven los mensajes. En `R23-390.png`, `R23-enlace-390.png`, `R23-sugerencia-390.png` y `R23-bloqueada-390.png` el hilo mide 32 px: se pasa de la rifa al compositor.
- **Fallo grave:** en `R23-reportar-390.png` el diálogo se sale por la derecha y «Enviar el reporte» queda cortado.
- El mensaje sospechoso de Laura ocupa menos que los dos textos sugeridos. En 1440 las sugerencias y el compositor se llevan un tercio del alto.
- Cuatro cajas grises casi iguales: aviso de privacidad, burbuja ajena, aviso de bloqueo y rifa.
- Los datos de la compra y de la rifa desaparecen por debajo de 1280.
- «Ver perfil» y «Adjuntar» son botones que nunca funcionan.

**Cómo queda**
- *Lo primero que se ve:* el último mensaje de Laura y el campo para contestarle. Jerarquía: quién es y qué compró; el hilo; la respuesta.
- *Escritorio:* cabecera de 64 con avatar, alias, «Compró 1 boleto · Privada» con candado, y opciones. Debajo, la rifa citada como franja de 56 sin caja: miniatura, nombre, datos y etiqueta. El aviso de privacidad abre el hilo como texto centrado sin caja.
- *Contexto (320):* «Laura R.»; «N.º 0427» en Jakarta 800 de 28 con `$ 80.000`; la rifa; al final, Respuestas automáticas, Reportar y Bloquear como filas. Sin líneas entre bloques: aire de 32. «Ver perfil» queda como hoy: visible, inactivo y con «Todavía no está disponible».
- *Celular:* ver decisión 4. La rifa citada baja a 48 (nombre y etiqueta) y el resto va en «Detalles», que se abre tocando el nombre o desde las opciones.
- *Burbujas:* según la tabla. Agrupadas si son seguidas del mismo autor. El aviso de lo ocultado va pegado a su burbuja, con candado y el texto completo de hoy.
- *Sugerencias:* fila horizontal de chips de hasta dos renglones con «Sugerida por el asistente · Inteligencia artificial» siempre a la vista; el texto completo aparece en el campo al tocarla. Chip en superficie hundida, sin borde discontinuo.
- *Compositor:* sólido, de una línea (48) que crece hasta cinco. «Enviar» negro con ícono y nombre; en celular, círculo de 48 con nombre accesible. No va en Trébol: contestar es rutina, no el avance del flujo.
- *Bloque protagonista:* ninguno. *Dock:* el compositor. *Vidrio:* ninguno en el hilo ni en el compositor.
- *Estados:* **enlace o teléfono al escribir:** aviso encima del campo con candado; se puede enviar, como hoy. **Bloqueada:** el compositor se cambia por la frase y «Desbloquear» como botón suave; el hilo sigue legible. **Sugerencia en el campo:** línea con «Quitar». **Envío fallido:** burbuja al 100 % con alerta y texto debajo. **Vacía:** «Aún no hay mensajes con laura.r» y el compositor listo. **Carga:** franja de rifa y tres burbujas. **Error y no encontrada:** en el hilo, con «Volver a Mensajes». **Reportar:** diálogo en escritorio, hoja inferior en celular con los botones fijos abajo; ningún motivo marcado de entrada.
- *Componentes:* hilo → `Chat`, `DiaChat`, `Burbuja` (**[pedir]** estado de envío, «Leído» y autor de grupo); oculto → `DatoOculto` (**[pedir]** ícono y tipo); aviso → `AvisoBloqueo`; rifa → `ContextoChat` (**[pedir]** etiqueta y avance); escribir → `Redactar` (**[pedir]** varias líneas y ranura de avisos); sugerencias → `Chips` con `sugerencias`; reporte → `Dialogo` u `HojaInferior`, `GrupoOpciones`, `AreaTexto`; detalles → **[pedir]** `PanelLateral`; contexto → `Lista`, `Garantias`, `Numero`.
- *Textos:* «Compradora · 1 boleto de esta rifa» → «Compró 1 boleto» (hoy el género se adivina por la última letra del nombre). «Haz clic para reintentar» → «Toca para reintentar».

**En los dos niveles**
- *Verificada por Clover:*
  - Rifa citada: solo el sello compacto «Verificada por Clover». Precio, avance y fecha no cambian.
  - Contexto: desaparecen «Autorizada · Res. 0000 de 2026» y «Póliza N.º 000000». Quedan el sello, «Rifador verificado», «Premio verificado», sorteo y lotería, y «Ver las garantías», que abre las cinco con su estado real.
  - En ese detalle, sin alarma y en `#5D6A64`: «Esta rifa no tiene todavía autorización de operador», «Esta rifa no tiene todavía póliza» y «Esta rifa no tiene todavía pago de derechos». Al pie: «Hoy el equipo de Clover revisa la identidad del rifador y el premio. Lo demás se suma cuando haya un operador.» Sin fechas.
  - Sugerencia si preguntan por la autorización: «Todavía no tiene autorización de operador. El equipo de Clover verificó nuestra identidad y revisó el premio antes de publicarla.» No se ofrece la respuesta de hoy («Sí. Está autorizada con la Res. 0000 de 2026.»).
  - Las cifras no cambian: el chat no muestra costos.
- *Cinco garantías:* sello «5 garantías» con el número de autorización en la rifa citada; en el contexto, las filas de hoy y el mismo «Ver las garantías» con sus comprobantes.
- El nivel llega con la rifa. **No se deduce** de que falte `autorizacion`: una rifa de cinco garantías en revisión tampoco la tiene.

**Se retira de lo local** — `Burbujas`, `AvisoBloqueo`, `TextoConOcultos` (queda solo la partición del texto), `TarjetaRifaFija`, `ConCifras` (ya no hay monoespaciada), `Compositor`, `DialogoBloquear`, `DialogoConfirmar`, `HiloCargando`, `BloqueRifa`; `w7-hilo-barra*`, `w7-tarjeta-fija`, `w7-mensajes`, `w7-leido`, `w7-oculto`, `w7-sugeridas*`, `w7-chip-ia*`, `w7-redactar*`, `w7-compositor`, `w7-barra-bloqueo`, `w7-contexto*`, `w7-accion-ctx`, `r7m-hilo`, `r7m-volver`, `r7m-reintentar`.

---

### R24 · Canal de la rifa · `/mensajes/CV-canal`

**Hoy hace (lista de comprobación)**
- [ ] Cabecera «Canal de la rifa» y nombre; opción «Ver la rifa». Rifa citada como en R23. Migas «Mensajes / Canal de la rifa».
- [ ] «Solo tú publicas aquí. Los 412 compradores de esta rifa lo leen y reciben una notificación. Para preguntas, usan el chat o las preguntas de la rifa.»
- [ ] Novedades: iniciales, nombre, insignia «Rifador verificado» si lo es, fecha y hora, foto opcional y texto. El hilo baja al final.
- [ ] Recién publicada: «Enviando a 412 compradores…» y luego «Lo vieron 0 compradores».
- [ ] Tres ideas: «Contar cuántos boletos quedan», «Recordar la fecha del sorteo», «Explicar cómo se elige al ganador»; con cifras de la rifa; reemplazan el campo y no publican. Van bajo «Sugerida por el asistente · Inteligencia artificial».
- [ ] Al entrar, el campo ya trae la primera idea.
- [ ] Revisión: «quedan pocos» o «se acaban» muestra «Asistente de Clover · Inteligencia artificial», «“Quedan pocos” y “se acaban” presionan a comprar. Quedan 342 boletos: mejor di la cifra exacta.», «Usar: “Quedan 342 boletos de 1.000.”» e «Ignorar». No impide publicar.
- [ ] «Usar» abre «¿Cambiar el texto de la novedad?» con Antes y Después, «Sí, cambiar» y «Cancelar».
- [ ] Teléfono o enlace **impide** publicar: «Quita el número de teléfono. Las novedades no pueden llevar datos de contacto.» o «Quita el enlace. Los boletos solo se pagan dentro de Clover.» (el teléfono primero).
- [ ] «Llega a los 412 compradores de esta rifa, con notificación.»
- [ ] Campo de 500 caracteres con contador; Intro abre la confirmación, Mayús + Intro salta de línea.
- [ ] Adjuntar foto: miniatura, «Foto: sin menores, sin dinero en efectivo y sin datos de contacto.», «Quitar la foto».
- [ ] Confirmar: «¿Publicar esta novedad?», «La reciben los 412 compradores de Moto Yamaha MT-03 2027, con notificación. No se puede editar después; sí puedes borrarla.», vista previa, «Seguir editando», «Publicar».
- [ ] Éxito «Publicamos tu novedad.»; fallo «No se envió. Haz clic para reintentar.», con el texto conservado.
- [ ] Contexto: «Quiénes la reciben», 412 compradores, rifa con avance y autorización.
- [ ] Estados: principal; `revision`; `error`; `confirmar`; sin novedades («Aún no publicas novedades», «Cuenta cómo va la rifa: la llegada del premio, cuántos boletos van, la fecha del sorteo.»); carga; error («No pudimos cargar el canal.»). Sin `?estado=`: vacío, carga, error, publicando, fallo.
- [ ] No existen y harían falta: canal con las ventas cerradas o la rifa sorteada; canal sin rifa.

**Qué la hace genérica o poco amigable**
- Notificar a 412 personas se siente igual que mandar un mensaje: el mismo compositor, un botón «Publicar» y un diálogo pequeño donde 412 va en medio de una frase.
- El 412 aparece cinco veces en pantalla y ninguna pesa.
- **Fallo:** en `R24-390.png` la novedad publicada queda en 32 px y el campo, con unos 170 de ancho útil, corta el texto a la mitad de un renglón («15/01/2027 a las»).
- **Fallo grave:** en `R24-confirmar-390.png` el botón «Publicar» queda fuera de la pantalla: desde un celular no se alcanza a la vista.
- El texto que ya viene escrito lo propuso la IA, pero no lo dice, a diferencia del chat.
- La revisión del asistente y las ideas ocupan el mismo lugar con el mismo peso.

**Cómo queda**
- *Lo primero que se ve:* lo que ya contaste y a cuántos les llega. No es un chat: es una columna de publicaciones firmadas, sin burbujas, de la más vieja a la más nueva como hoy.
- *Escritorio:* cabecera con megáfono, nombre y «412 compradores · Solo tú publicas». Novedades de hasta 560, sin caja, separadas por aire; la foto a sangre con Esquina Ganadora. Abajo, un **editor** en superficie hundida a todo el ancho: texto arriba; abajo foto, contador y **«Revisar y publicar»** en negro. Contexto: 412 en cifra de 28 con «compradores la reciben», y la rifa.
- *Celular:* novedades a la vista y, abajo, «Escribe una novedad»; al tocarla se abre el editor a pantalla completa, con el campo a todo el ancho, las ideas y el botón. Lo escrito se conserva al volver.
- *El momento de peso:* el diálogo «¿Publicar esta novedad?» lleva arriba un bloque Pino con **412** monumental (72; 56 en celular) y «compradores reciben una notificación», en Menta. Debajo, la vista previa exacta, «No se puede editar después» y dos botones: «Seguir editando» y **«Publicar a 412 compradores»** en Trébol. Es el único Trébol de la pantalla. Sin cuenta regresiva ni doble casilla: el peso lo da la cifra.
- *Bloque protagonista:* ninguno en la pantalla; el de Pino vive solo en el diálogo.
- *Dock:* el editor, sólido. *Vidrio:* ninguno.
- *Estados:* **revisión:** tarjeta del asistente junto al campo, con la frase que presiona citada, «Usar» e «Ignorar»; las ideas se esconden mientras tanto. **Error:** borde y texto en Rojo debajo del campo, sobre blanco; botón inactivo. **Texto sugerido:** la misma línea del chat, con «Quitar». **Publicando:** botón «Publicando…» y campo inactivo. **Publicada:** aparece arriba del editor con «Enviando a 412 compradores…». **Fallo:** aviso con botón «Reintentar» y el texto en su sitio. **Vacío:** titular de hoy y las tres ideas como primer paso. **Carga y error:** con la forma de la columna. **Ventas cerradas o sorteada:** no se ofrece «Contar cuántos boletos quedan».
- *Componentes:* novedad → **[pedir]** `Publicacion` (la usa también el canal del comprador); editor → `AreaTexto` en `Campo` (**[pedir]** contador en `Campo`); foto → `CargaArchivo`; revisión → `Burbuja` tipo asistente con acciones; antes y después → **[pedir]** `AntesDespues`; confirmación → `Dialogo` u `HojaInferior`; cifra → `Cifra`; insignia → `InsigniaVerificado`.
- *Textos:* «Publicar» (editor) → «Revisar y publicar». «Publicar» (diálogo) → «Publicar a 412 compradores». Con uno: «Publicar a 1 comprador». «Haz clic para reintentar» → botón «Reintentar». El aviso «Llega a los 412 compradores…» se une al subtítulo.

**En los dos niveles**
- *Verificada por Clover:* en el contexto, «Autorizada · Res. 0000 de 2026» se cambia por el sello «Verificada por Clover» con acceso al detalle. Las tres ideas no citan autorización ni póliza: quedan igual. El 412 y las cifras no cambian. La insignia junto al nombre sigue: es del rifador, no de la rifa.
- *Cinco garantías:* sello «5 garantías» con el número de autorización.

**Se retira de lo local** — `TarjetaNovedad`, `DialogoAntesDespues`, `DialogoConfirmar`; `w7-novedad*`, `w7-redactar-canal`, `w7-revision-canal`, `w7-error-canal`, `w7-contador`, `w7-cifra`, `w7-aviso-chat`, `w7-antes*`, `w7-despues`, `r7m-foto-adjunta`, `r7m-novedad-foto`.

---

### R25 · Grupos y chat de un grupo · `/mensajes/grupos` (y `/mensajes/CV-moteros`)

**Hoy hace (lista de comprobación)**
- [ ] Título «Grupos», migas «Mensajes / Grupos», «Crear un grupo».
- [ ] Bandeja filtrada por Grupos (ver R22). Abre `?grupo=GR-…` o, sin él, el primer grupo.
- [ ] Chat: ícono, nombre, «248 miembros», opción Silenciar o Quitar silencio, «Volver a Mensajes» en anchos angostos.
- [ ] Aviso: «Solo mayores de 18 años. Nadie entra sin aceptar. En el grupo también se ocultan teléfonos y enlaces de pago.» La edad sale de las reglas; sin ella, «Solo mayores de edad.»
- [ ] Burbujas con el alias encima de las ajenas; fechas, ocultos, automáticas, reintento y «Leído» como en R23.
- [ ] Compositor como en R23, sin sugerencias del asistente. Al reintentar usa el texto filtrado.
- [ ] Administración: descripción; «Quién puede entrar», «Con invitación», «Entra quien reciba el enlace y lo acepte.»; enlace con «Copiar enlace» («Copiamos el enlace.»); miembros con total, «Buscar miembros» y «Ver los 248» (ambos inactivos).
- [ ] Crear: foto opcional; nombre obligatorio de 40 con contador; descripción opcional de 200 con contador; «Con invitación» o «Tus seguidores» con su ayuda; aviso de mayores; Cancelar, Crear y cerrar.
- [ ] Ayuda de seguidores: «Cualquiera de tus N seguidores puede pedir entrar.»; sin dato, «Cualquiera de tus seguidores puede pedir entrar.» Nunca «0 seguidores».
- [ ] Validaciones: «Escribe un nombre para el grupo.»; «Ese nombre tiene un enlace. Quítalo.»; máximo cinco: «Ya creaste 5 grupos, el máximo. Para crear otro, cierra uno.»; fallo «No se envió. Haz clic para reintentar.»
- [ ] Al crear: «Creamos el grupo …», se abre el grupo y «Invita a tu grupo».
- [ ] Invitar: nombre, enlace, «Copiar enlace», «Elegir entre tus seguidores» (inactivo), «Después».
- [ ] Estados: principal; `crear`; `invitar`; `vacio` («Aún no tienes grupos», «Crea un grupo para conversar con tus seguidores. Ellos eligen si entran.», «Crear un grupo»); carga; error del chat. Sin `?estado=`: carga, error, límite de cinco, fallo al crear.
- [ ] No existen y harían falta: **error de la pantalla** (si falla la lista, el centro queda vacío, sin mensaje); grupo recién creado sin mensajes; aviso si no se pudo copiar.

**Qué la hace genérica o poco amigable**
- **Fallo:** en celular y tablet «Ver grupos» abre directo el primer chat y la lista queda oculta (`R25-390.png`, `R25-768.png`). El atrás lleva a Mensajes, no a la lista de grupos.
- **Fallo:** por debajo de 1280 no se puede copiar el enlace ni ver la descripción, quién entra o los miembros.
- **Fallo grave:** en `R25-390.png` no se ven los mensajes; en `R25-crear-390.png` se cortan «Tus seguidores» y «Crear»; en `R25-invitar-390.png`, el diálogo entero.
- `R25-vacio-390.png` y `R25-vacio-768.png`: texto de ayuda y media pantalla en blanco, sin el mensaje de vacío.
- Un grupo se parece demasiado a un chat privado: nada recuerda que leen 248 personas.
- «Crear un grupo» compite en negro con «Crear rifa» y con «Enviar».

**Cómo queda**
- *Lo primero que se ve:* en `/mensajes/grupos`, tus grupos; en un grupo, la conversación. Escritorio y tablet: lista y primer grupo abierto, como hoy. Celular: **la lista**, y el grupo solo al elegirlo; atrás vuelve a la lista.
- *Señal de grupo:* cabecera con dos siluetas, «248 miembros leen esto», burbujas ajenas con avatar de 32 y alias en Pino.
- *Contexto o «Detalles»:* primero el enlace con «Copiar enlace» (lo que más se usa), luego quién entra, descripción y miembros. Lo inactivo sigue visible con «Todavía no está disponible».
- *Crear:* un solo diálogo (hoja en celular) con «Crear» fijo abajo. Orden: nombre, quién entra, descripción, foto. «Crear» en Trébol.
- *Bloque protagonista:* ninguno. *Dock:* el compositor en el chat; en la lista de celular, «Crear un grupo». *Vidrio:* solo ese dock de la lista, unido a las pestañas; ninguno en el chat.
- *Estados:* **vacío** visible en los tres anchos, con Patrón Giro y el botón. **Recién creado:** «Aún no hay mensajes. Invita a tu grupo.» y «Copiar enlace». **Límite:** el aviso arriba del diálogo y «Crear» inactivo. **Error de campo:** en Rojo, al salir del campo. **Carga y error:** como R22 y R23, con error propio de la lista.
- *Componentes:* los de R22 y R23, más `Dialogo`, `HojaInferior`, `Campo`, `Entrada`, `AreaTexto`, `CargaArchivo`, `GrupoOpciones`. `Segmentado` es de pestañas; aquí se elige una opción, así que va `GrupoOpciones`.
- *Textos:* «No se envió. Haz clic para reintentar.» (al crear) → «No pudimos crear el grupo. Inténtalo de nuevo.» El aviso de mayores no cambia.

**En los dos niveles** — Igual en los dos niveles: un grupo no pertenece a una rifa ni muestra garantías.

**Se retira de lo local** — los diálogos `DialogoCrearGrupo` y `DialogoInvitar` se rehacen con el sistema; salen `w7-foto-grupo`, `w7-dialogo-objeto`, `w7-campo-cabeza`, `w7-rol-borde`, `w7-radios`, `w7-btn-chico`, la regla de `.cl-segmentado [role="radio"]` y `ENLACE_GRUPO`.

---

### R26 · Preguntas · `/preguntas`

**Hoy hace (lista de comprobación)**
- [ ] Pestañas «Pendientes 4» y «Respondidas 0»; selector de rifa (solo las que tienen preguntas).
- [ ] «Las preguntas y tus respuestas son públicas: las ve cualquiera en la ficha de la rifa.»
- [ ] Fila: alias, hora o fecha, pregunta (botón «Responder a carlos.q: …», `aria-pressed`) y «Sugerir respuesta». En Respondidas, la respuesta.
- [ ] La primera pendiente se elige sola y su sugerencia llega **copiada al campo, sin publicar**.
- [ ] Panel: pregunta, alias, hora y opción «Ocultar pregunta».
- [ ] Sugerencia: «Asistente de Clover · Inteligencia artificial», «Te propongo esta respuesta con las reglas de tu rifa:», texto que se copia al tocarlo, «Revísala antes de publicar. Puede equivocarse.» Mientras llega: «Estoy escribiendo una propuesta…».
- [ ] Campo «Respuesta pública a carlos.q», 500 caracteres con contador; ayuda «Se publica en la ficha de la rifa con tu nombre.»
- [ ] Validaciones al responder: «Escribe tu respuesta.»; «Quita el número de teléfono. Las respuestas públicas no pueden tener datos de contacto.»; «Quita el enlace. Las respuestas públicas no pueden tener enlaces.» No se publica.
- [ ] Revisión de promesas: «“Ganar es fácil” es una promesa. Te sugiero explicar cómo se elige al ganador.», «Usar sugerencia» (con «¿Cambiar tu respuesta?», Antes y Después) e «Ignorar». No impide publicar.
- [ ] Confirmar: «¿Publicar tu respuesta?», «Se verá en la ficha de Moto Yamaha MT-03 2027 y le avisamos a carlos.q.», vista previa, «Seguir editando», «Publicar». Luego «Publicamos tu respuesta.» y pasa a la siguiente.
- [ ] Cambiar de pregunta con texto: «¿Descartar tu respuesta?», «Se borra lo que escribiste.», «Descartar», «Seguir escribiendo».
- [ ] Ocultar: «¿Ocultar esta pregunta?», «Deja de verse en la ficha. Úsalo solo si es ofensiva o no tiene que ver con la rifa. Queda registrado.»
- [ ] Respondida: «Respondida por ti», «Editar» (vuelve a pasar por validación y confirmación) y «Ver en la ficha».
- [ ] Si la API rechaza la respuesta, su mensaje sale en el campo.
- [ ] Anchos: dos columnas desde 1024; por debajo, la lista y el panel al final.
- [ ] Estados: principal; `revision`; `confirmar`; `vacio` («No tienes preguntas pendientes», «Las preguntas nuevas de tus rifas aparecen aquí.»); carga; error con «Reintentar». Sin `?estado=`: carga, error, sugerencia en camino, respondidas, ocultar, descartar, error de campo.
- [ ] No existen y harían falta: Respondidas vacía (hoy, en blanco); marca de respuesta automática; ninguna rifa con preguntas; sugerencia que no llegó.

**Qué la hace genérica o poco amigable**
- Se ve igual que cualquier formulario del panel: lo público solo se sabe leyendo un aviso gris.
- La misma respuesta aparece dos veces, una sobre otra: en la tarjeta del asistente y en el campo (`R26-1440.png`).
- Cinco cajas por vista y un panel de 480 a 900 de alto, medio vacío.
- **Fallo:** en `R26-390.png` y `R26-768.png` el panel queda debajo de todas las preguntas: tocar la cuarta no cambia nada a la vista; hay que bajar unos 1.000 px.
- **Fallo:** en `R26-390.png` el selector de rifa se corta en «Mo».
- **Fallo grave:** el diálogo de `R26-confirmar-390.png` deja «Publicar» fuera de la pantalla.
- `R26-vacio-390.png` y `R26-vacio-1440.png` dibujan un panel gris vacío, sin nada que hacer.

**Cómo queda**
- *Lo primero que se ve:* la pregunta, grande, y el espacio para contestarla. En 3 segundos: «me preguntaron esto, lo leerá cualquiera».
- *Escritorio:* fondo superficie. Franja Menta de una línea con ojo: «Públicas: las ve cualquiera en la ficha de la rifa». Lista de 360 a 440 sin cajas; a la derecha, una tarjeta blanca que es **la ficha tal como la verá el comprador**: pregunta en H2, alias y fecha, y debajo «Respuesta de Motos del Valle S.A.S.» con el campo dentro.
- *Celular:* solo la lista. Al tocar una, pantalla propia con atrás, la pregunta y el botón en dock. *Tablet:* dos columnas, lista de 264.
- *Sugerencia:* no se repite. Si ya está en el campo, queda la línea «Texto sugerido por el asistente · Inteligencia artificial. Revísalo antes de publicar. Puede equivocarse.» con «Quitar»; si no, el botón «Sugerir respuesta» junto al campo. Desde la lista también se conserva.
- *Bloque protagonista:* ninguno: la franja Menta es una señal, no un bloque. *Dock:* en celular, «Publicar respuesta». *Vidrio:* solo el contenedor de ese dock, unido a las pestañas.
- *Acción:* «Publicar respuesta» en Trébol: es lo que hace avanzar la cola.
- *Estados:* **vacío:** Patrón Giro, titular de hoy y «Ver respondidas» si las hay; sin panel gris. **Respondidas vacía:** «Aún no has respondido preguntas». **Confirmar:** diálogo u hoja con la ficha completa. **Revisión:** aviso junto al campo con la frase citada. **Error:** Rojo bajo el campo, sobre blanco. **Automática:** «Respuesta automática · Inteligencia artificial» con rayo, en lugar de «Respondida por ti». **Publicada:** aviso y siguiente pregunta, sin recargar la pantalla. **Carga:** esqueleto de lista y ficha.
- *Componentes:* pestañas → `Pestanas` con cuenta; rifa → `Selector` (texto fijo si solo hay una); lista → `Lista`; ficha → **[pedir]** `PreguntaRespuesta` (la misma de la ficha del comprador); campo → `Campo` y `AreaTexto`; confirmar → `Dialogo` u `HojaInferior`; antes y después → **[pedir]** `AntesDespues`.
- *Textos:* «Responder» → «Publicar respuesta». «Publicar» (diálogo) → «Publicar respuesta». El sentido de los avisos no cambia. La prueba que busca el botón «Responder» se actualiza por nombre, no por comportamiento.

**En los dos niveles**
- *Verificada por Clover:* junto al nombre de la rifa, «Verificada por Clover». Si preguntan por la autorización, la sugerencia es la de R23: «Todavía no tiene autorización de operador. El equipo de Clover verificó nuestra identidad y revisó el premio antes de publicarla.» Si preguntan por la póliza: «Esta rifa no tiene todavía póliza.» La sugerencia sale del nivel de la rifa de esa pregunta. Una respuesta pública ya escrita no se cambia sola.
- *Cinco garantías:* sello «5 garantías»; las sugerencias pueden citar la autorización y la póliza **solo** con el número que entregue la API.

**Se retira de lo local** — `ChipRifa`, `w7-pregunta*`, `w7-detalle`, `w7-r26`, `w7-seg-auto`, `w7-sugerencia-bloque`, `w7-area`, `w7-entrada-error`, `w7-estado-ancho`, `r7m-r26*`, `r7m-pregunta__texto`.

---

## 3.6 Contenido y asistente (R19 a R21, R27 y R28)

Rutas de código relativas a `apps/rifadores-web/src/`. Capturas en `rediseno/antes/`. «D» es la dirección; «§2» son las decisiones comunes de `REDISENO.md`.

**Cuatro decisiones que ordenan el flujo**
1. **Lo que ve el comprador manda en su pantalla.** R19 y R20 se organizan alrededor de la vista previa, no del formulario.
2. **R28 responde tres preguntas en orden:** ¿responde sola?, ¿qué responde?, ¿qué ha respondido?
3. **El asistente es una conversación, también en el celular.** Hoy en el celular no hay ni hilo ni dónde escribir.
4. **Nada afirma lo que la rifa no tiene.** Franja del video, guion, respuestas del asistente y respuestas automáticas salen de las garantías de esa rifa.

---

### R19 · Perfil público · `/perfil`

**Hoy hace (lista de comprobación)**

Datos y edición
- [ ] Ayuda inicial: «Esto es lo que ven los compradores cuando entran a tu perfil desde un video, una rifa o un chat.»
- [ ] Foto: avatar de 96 con foto o iniciales («Motos del Valle S.A.S.» → «MV»).
- [ ] «Cambiar foto» abre el selector de archivos (`image/jpeg`, `image/png`).
- [ ] Arrastrar una imagen sobre el avatar: borde discontinuo y «Suelta la imagen aquí».
- [ ] Ayudas de foto: «Usa tu logo o una foto tuya. Sin dinero, sin menores y sin datos de contacto.» y «JPG o PNG hasta 10 MB».
- [ ] Foto de otro tipo o de más de 10 MB: la ayuda «JPG o PNG hasta 10 MB» pasa a error (`role="alert"`).
- [ ] Subida de la foto: anillo de progreso y «Subiendo foto… N %» (`aria-live`). Hoy es simulada.
- [ ] Nombre público de solo lectura, con candado («No editable») y «Tu nombre sale de tu verificación de identidad.»
- [ ] Descripción con contador «110 / 300», que pasa a error al superar 300.
- [ ] Ayuda de la descripción: «Cuenta quién eres y cómo entregas tus premios. No pongas teléfonos, enlaces ni promesas de ganar.»
- [ ] Validación al escribir, con varios errores apilados: «Máximo 300 caracteres. Llevas N.», «Quita el número de teléfono. Los datos de contacto no se publican en Clover.», «Quita el enlace. Tu perfil no puede llevar enlaces.», «Quita “…”. En Clover no se promete ganar.»
- [ ] Ciudad editable, con «Se muestra junto a tu nombre.»
- [ ] Error de la API bajo su campo: bajo Ciudad si el mensaje la nombra; si no, bajo Descripción. `role="alert"`, `aria-invalid`, y se quita al volver a escribir.
- [ ] Error sin mensaje: «No pudimos guardar tu perfil. Intenta de nuevo.»

Lo pone Clover
- [ ] Bloque «Lo pone Clover» con candado «No editable».
- [ ] Insignia de rifador verificado con estado «Activa» o «Inactiva».
- [ ] Activa: «Clover la pone cuando apruebas la verificación de identidad y la quita si la verificación deja de estar vigente. No la puedes editar ni quitar desde aquí.»
- [ ] Inactiva: «Tu verificación necesita una actualización. La insignia vuelve cuando Clover la apruebe.» y enlace «Actualizar verificación» a `/identidad/estado`.
- [ ] Rifas realizadas (12), Premios entregados (12), En Clover desde (03/2025) y «Estas cifras las calcula Clover con tus rifas cerradas y tus actas de entrega.»
- [ ] «Cómo se gana la insignia» abre un diálogo con su texto completo y «Entendido».

Vista previa y salida
- [ ] «Así te ven los compradores», en vivo con lo que se escribe: avatar, nombre, «Rifador verificado» solo si lo está, ciudad y antigüedad, seguidores, rifas realizadas, premios entregados, descripción a 3 líneas, «Ver más», «Seguir», «Escribirle», cuatro pestañas y un cuadro por video publicado.
- [ ] Seguidores sin dato (`null`): «—» con nombre accesible «Seguidores: sin dato»; nunca 0.
- [ ] La vista previa es inerte (`inert`): «Vista previa. Los botones no funcionan aquí.»
- [ ] «Ver a pantalla completa» abre un diálogo de 430 con banda «Vista previa · Así te ven los compradores» y cerrar («Cerrar la vista previa»).
- [ ] «Guardar» deshabilitado sin cambios, con errores o mientras guarda. Aviso «Guardamos tu perfil.» (se va a los 6 s).
- [ ] Salir con cambios: «¿Salir sin guardar?» · «Perderás los cambios en tu perfil.» · «Seguir editando» (principal) y «Salir sin guardar». Recargar o cerrar usa el aviso del navegador.
- [ ] Diálogos: foco atrapado, Escape, clic afuera y foco de vuelta.
- [ ] Por ancho: dos columnas desde 1024; una por debajo, con la vista previa al final.
- [ ] Estados que existen: principal, `editando`, `errores`, `cargando`, `error` («No pudimos cargar tu perfil.» + Reintentar).
- [ ] Estados con gesto: subiendo foto, foto rechazada, soltando, diálogo de insignia, vista completa, salir sin guardar, error de la API.
- [ ] Faltan con `?estado=`: insignia inactiva, guardando, error al guardar, perfil sin videos ni rifas, seguidores sin dato.

**Qué la hace genérica o poco amigable**
- La pantalla promete «así te ven» y la vista previa no se parece a la app: hoy el comprador ve las pestañas **Rifas, Videos y Entregas**, abre en Rifas y encuentra tarjetas de rifas. Aquí ve «Videos, Rifas activas, Rifas pasadas, Premios…» (cortada) y dos rectángulos negros.
- Lo que más confianza da (12 premios entregados, la insignia) está en la caja gris del final, como tabla.
- El nombre, que no se edita, tiene el mismo aspecto que un campo editable.
- «Ver más» sale aunque la descripción quepa completa (`R19-1440`), y no hace nada.
- **Fallo:** en tablet la vista previa tapa el bloque «Lo pone Clover»: títulos montados y cifras ocultas (`R19-768`).
- La vista previa está recortada a 640 de alto y no se desplaza: ese contenido no se puede ver.

**Cómo queda**
- *Escritorio (≥ 1024):* a la izquierda, formulario en blanco, sin cajas, hasta 720. A la derecha, la vista previa de 390 fija al desplazar, sobre superficie `#F6F8F7`. Orden del formulario: foto, descripción, ciudad y «Lo que pone Clover». El nombre se muestra como dato con candado junto a la foto, no como campo.
- *Tablet:* una columna; la vista previa va **después** de los campos, centrada a 390, sin tapar nada.
- *Celular:* `Segmentado` «Editar | Así te ven» bajo el título. Cambiar de lado no borra lo escrito. Reemplaza al desplazamiento largo; «Ver a pantalla completa» se conserva en tablet y escritorio.
- *Vista previa = perfil real del comprador:* la cabecera y las tarjetas que construya la sesión de compradores, con datos del rifador: secciones **Rifas** (activas con foto o marcador Menta, precio, avance y sello; pasadas con «Premio entregado»), **Videos** y **Entregas**. Las secciones se pueden recorrer y el contenido se desplaza; Seguir, Escribirle y los enlaces siguen inertes.
- *Bloque protagonista:* ninguno en el formulario. El color vive solo en la vista previa.
- *«Lo que pone Clover»:* fila con la insignia y su estado, y tres datos en línea: **12** rifas realizadas · **12** premios entregados · **03/2025** en Clover. En lista limpia, sin caja gris.
- *Dock:* en celular, «Guardar» con «Tienes cambios sin guardar» cuando los haya; sin cambios, el dock no aparece. En escritorio, «Guardar» en la cabecera. Botón negro: guardar no hace avanzar un flujo.
- *Vidrio:* dock de celular y barra superior con contenido debajo. En nada del formulario.
- *Estados:* **cargando**, esqueleto con avatar, campos y marco de 390. **Error**, mensaje, «Reintentar» y sin vista previa a medias. **Errores**, mensaje bajo el campo; la vista previa sigue mostrando el texto pero con la nota «Todavía no se publica: corrige la descripción». **Inactiva**, aviso arriba con «Actualizar verificación», no escondido al final. **Vacío de la vista previa**, los mismos vacíos que ve el comprador.
- *Componentes:* cabecera → `Cabecera`; foto → `Avatar` **[pedir: tamaño 96 editable, con progreso]**; campos → `Campo`, `Entrada`, `AreaTexto` **[pedir: contador]**; insignia → `InsigniaVerificado`; datos → `Lista`/`Datos`; vista previa → **[pedir: `PerfilRifador` compartido con compradores]**, `TarjetaRifa`, `Pestanas`; lados en celular → `Segmentado`; diálogos → `Dialogo`; avisos → `Notificacion`.
- *Textos:* «Esto es lo que ven los compradores cuando entran a tu perfil desde un video, una rifa o un chat.» → «Así te conocen los compradores antes de comprar.» · «Lo pone Clover» → «Lo que pone Clover». El resto igual.

**En los dos niveles**
- *Verificada por Clover:* la insignia de rifador no cambia (habla de la persona, no de la rifa). Cambia el sello de cada rifa en la vista previa: «Verificada por Clover», sin número. Ninguna tarjeta muestra «Res. …» ni una cuenta de garantías.
- *Cinco garantías:* la tarjeta muestra «5 garantías» y su número de autorización.
- Si el rifador tiene rifas de los dos niveles, cada tarjeta lleva el suyo. Si la API no trae el dato, la tarjeta va sin sello.

**Se retira de lo local** — `Avatar`, `VistaPerfil` y su `w7-c19*` (perfil.tsx:391-500), `w7-marco390`, `r7-foto`, `r7-anillo`, `w7-lopone`, `w7-dato-fila`, `w7-campo-cabeza`, `w7-contador`, `w7-area`, `r7-completa*`, `ConCifras`.

---

### R20 · Nuevo video · `/videos/nuevo`

**Hoy hace (lista de comprobación)**

Reglas
- [ ] Tarjeta «Reglas para que publiquemos tu video»: «Lo revisa una persona del equipo de Clover. Si no cumple, lo rechazamos y te decimos por qué.»
- [ ] Debe tener: Formato vertical (9:16) · Ligado a una rifa en venta · El premio real, el mismo de la rifa · Solo personas adultas en cámara · La fecha del sorteo y el precio del boleto, dichos o escritos.
- [ ] No puede tener: Menores de edad · Dinero en efectivo ni lujo ostentoso · Promesas como “gana seguro” · Teléfonos, redes, enlaces o datos de pago.
- [ ] Franja «Lo ponemos nosotros: el número de autorización (…) y la línea “Juega con responsabilidad · +18 · Aplican condiciones” se sobreimprimen solos en tu video.»
- [ ] «Ver todas las reglas» abre un diálogo de 640 con seis secciones (El video, Las personas, Lo que dices, Lo que no se muestra, Contacto y pagos, Lo que agrega Clover) y «Entendido».

Traer el video
- [ ] Tres caminos: «Elegir archivo», «Grabar», «Continúa en tu celular».
- [ ] «De 15 a 60 segundos · hasta 200 MB · MP4 o MOV».
- [ ] Zona para soltar: «Graba o elige un video vertical», «Arrastra el video aquí», botón «Elegir archivo» (deshabilitado sin rifas en venta).
- [ ] Celular: código QR y «Escanea el código con tu celular y graba desde la app. El video aparece aquí cuando lo subas.»
- [ ] Errores: «No podemos leer este archivo. Usa un video MP4 o MOV.» · «El video pesa N MB. El máximo es 200 MB.» · «Este video es horizontal. Clover solo publica videos verticales (9:16).» · «El video dura mm:ss. El máximo es 01:00.» · «El video dura mm:ss. El mínimo es 00:15.»
- [ ] La cámara se pide solo tras un clic. Pantalla previa: «Para grabar tu video, necesitamos tu cámara y tu micrófono», razón de cada permiso, nota de uso, «Continuar» y «Ahora no» (vuelve a elegir archivo).
- [ ] Permiso negado o navegador sin cámara: «No tenemos acceso a tu cámara ni a tu micrófono.», cómo activarlos y «Elegir archivo».
- [ ] Cámara lista: vista en vivo, «00:00 / 01:00», guía «Graba en vertical, con buena luz. Muestra el premio y di la fecha del sorteo y el precio.» y «Grabar».
- [ ] Grabando: tiempo en vivo, «Detener», corte solo a los 60 s. Grabado: reproductor con controles, «Repetir» y «Usar video». La cámara se apaga al salir.

Subida y revisión previa
- [ ] Archivo cargado: miniatura, nombre, duración, peso y medidas; «Cambiar video».
- [ ] Subiendo: barra con `role="progressbar"`, «Subiendo video… 62 %» y «Cancelar subida».
- [ ] Revisando: «Estoy revisando tu video con las reglas de Clover. Tarda unos segundos.» con esqueleto.
- [ ] Revisado, siempre firmado «Asistente de Clover · Inteligencia artificial»: «Revisión previa: todo en orden» o «Revisión previa: N cosas por revisar».
- [ ] Nueve reglas con «Cumple» o «Revisar», ícono y palabra.
- [ ] Fecha y precio: «No se oye ni se lee la fecha del sorteo. Agrégala al texto del video.» + «Agregar al texto».
- [ ] Promesa en el audio: «En el segundo 00:21 dices “seguro te la llevas”. Es una promesa de ganar. Graba de nuevo ese tramo o córtalo.» + «Ver el segundo 00:21», que lleva el video a ese punto.
- [ ] Todo en orden: «No encontré nada que incumpla las reglas. Igual lo revisa una persona antes de publicarlo.»
- [ ] Siempre: «Esta revisión es una ayuda y puede equivocarse. La decisión final la toma una persona del equipo de Clover.»

Datos del video
- [ ] «¿De qué rifa es el video?»: solo rifas en venta; debajo «En venta · Sorteo 15/01/2027 · $ 80.000» y «Solo puedes ligar videos a rifas en venta. El video se retira solo cuando cierran las ventas.»
- [ ] Sin rifas en venta: «No tienes rifas en venta. Los videos solo se publican ligados a una rifa en venta.» + «Ir a Mis rifas».
- [ ] Texto del video, contador «40 / 150», marcador «Cuenta qué rifas, cuándo es el sorteo y cuánto vale el boleto.» y ayuda «Aparece debajo del video. Sin teléfonos, enlaces ni promesas.»
- [ ] Errores del texto: largo, teléfono, enlace y promesa. Con error no se puede enviar.
- [ ] Portada: seis cuadros (grupo de radios, «Cuadro N, segundo mm:ss») o «Subir imagen» (JPG o PNG), con la imagen elegida a la vista. «La portada es lo primero que ven en tu perfil.» Antes de cargar: «Disponible cuando cargues el video.»
- [ ] `?rifa=` y `?texto=` llegan llenos desde R21 y el asistente.

Vista previa, envío y salida
- [ ] «Así se verá»: video en bucle y sin sonido, avatar, nombre, texto, autorización de la rifa y línea responsable; «Esto se agrega solo».
- [ ] «Enviar a revisión» deshabilitado, con su razón: «Espera a que termine de subir.» o «Primero pasa la revisión previa del asistente.» (`aria-describedby`).
- [ ] Con pendientes: «¿Enviar con 2 cosas por revisar?» · «Si lo envías así, es probable que lo rechacen. Puedes corregirlo ahora.» · «Corregir primero» (principal) y «Enviar así».
- [ ] «¿Cambiar el texto del video?» con antes y después, «Solo cambia el texto del video. Puedes editarlo después.»; luego «Cambiamos el texto del video.» con «Deshacer».
- [ ] Enviado: «Enviamos tu video a revisión», «Lo revisa una persona del equipo de Clover. Suele tardar menos de 24 horas. Te avisamos en Mensajes y en Mis videos.», código, fecha y hora, «Ver mis videos» y «Subir otro video».
- [ ] Cancelar o salir con algo hecho: «¿Descartar este video?» · «Se borra lo que subiste y escribiste.» · «Seguir editando» (principal) y «Descartar».
- [ ] Estados que existen: principal (revisado con 2 pendientes), `eligiendo`, `permiso`, `subiendo`, `texto`, `enviado`. `cargando` y `error` solo por el repositorio.
- [ ] Faltan con `?estado=`: revisando, todo en orden, archivo rechazado, código QR, cámara negada, lista, grabando y grabado, sin rifas en venta, texto con errores, enviando y **error al enviar** (este último no existe ni en código).

**Qué la hace genérica o poco amigable**
- Primero se leen nueve reglas y después se trae el video. En el celular el botón para elegirlo aparece tras una pantalla entera de reglas (`R20-390`).
- Las mismas nueve reglas salen dos veces: en la tarjeta y en la revisión previa.
- La revisión da el mismo peso a siete «Cumple» que a los dos «Revisar» que importan.
- El video, que es el tema, va a la derecha en escritorio y **de último** en celular.
- **Fallo:** en tablet el video tapa la rifa, el texto y la portada: no se puede completar el formulario (`R20-768`).
- **Fallo:** en celular «Enviar a revisión» se sale de la pantalla y «Continúa en tu celular» se corta: la página se desborda 139 px en `eligiendo` y `permiso`, 66 en `subiendo`. El diálogo del texto deja su botón principal por fuera (`R20-texto-390`).
- **Fallo:** en `R20-enviado-1440` el texto de confirmación se monta sobre la tarjeta de reglas.

**Cómo queda**
- *Escritorio:* dos columnas. Izquierda (360 a 400, fija al desplazar): **el video**, 9:16. Derecha (hasta 720): el siguiente paso arriba. Orden: revisión previa, rifa, texto, portada.
- *Eligiendo:* la columna derecha abre con «Trae tu video» y tres opciones con ícono: Elegir archivo, Grabar, Seguir en el celular. Debajo, «De 15 a 60 segundos · hasta 200 MB · MP4 o MOV» y las reglas abiertas en dos listas cortas. La zona del video es un marcador Menta con Patrón Giro donde también se puede soltar el archivo, no un rectángulo negro.
- *Con video cargado:* la tarjeta de reglas se pliega a «Reglas de contenido» (a un toque) y la revisión previa ocupa su lugar. **Primero lo que hay que corregir**, con su acción; después una fila «7 reglas cumplidas» que se despliega con las siete.
- *Tablet:* video a la izquierda (280) y formulario al lado; si no cabe, una columna con el video arriba.
- *Celular:* video arriba, revisión, rifa, texto y portada. Las seis portadas, en fila deslizable con botones de 48.
- *Bloque protagonista:* ninguno; el video es el protagonista. En «enviado» sí: bloque **Verde Menta** con «Enviamos tu video a revisión», la portada del video y «menos de 24 horas».
- *Dock (celular):* «Enviar a revisión» en Trébol, con la razón encima cuando no se puede. «Cancelar» sube a la barra. En escritorio, los dos en la cabecera.
- *Vidrio oscuro:* solo controles sobre el video: reproducir, sonido, «Cambiar video», «Repetir», tiempo de grabación. «Grabar» y «Detener» son sólidos. **La franja con la autorización y +18 no es vidrio** (M11): va sobre velo, siempre visible.
- *Estados:* **subiendo**, avance sobre el propio video y el resto ya editable. **Revisando**, firma del asistente y esqueleto de tres filas. **Todo en orden**, una línea con ícono y la nota de que decide una persona. **Permiso, negado y grabando**, dentro del mismo marco 9:16. **Error de archivo**, junto a las tres opciones y sin perder rifa ni texto. **Error al enviar** (nuevo), «No pudimos enviar tu video. Lo que escribiste sigue aquí.» + Reintentar. **Sin rifas**, vacío completo con «Ir a Mis rifas», no un formulario que no sirve. **Cargando**, silueta de video y campos.
- *Componentes:* opciones → **[pedir: `OpcionGrande`: ícono, título y ayuda]**; subida → `CargaArchivo` **[pedir: porcentaje]**; cámara → `MarcoCamara` **[pedir: modo video 9:16, grabando y repetir]**; vista previa → **[pedir: `MarcoVideo` 9:16 con controles y franja, sin las acciones de compra de `Video`]**; revisión → **[pedir: `ListaRevision`]**; rifa → `Selector`; texto → `Campo` + `AreaTexto`; portada → **[pedir: `SelectorPortada`]**; antes y después → `Dialogo` **[pedir: `AntesDespues`]**; reglas → **[pedir: `Plegable`]**.
- *Textos:* «Elegir archivo / Grabar / Continúa en tu celular» → «Elegir archivo / Grabar / Seguir en el celular». «sobreimprimen» → «agregan». Reglas y línea responsable, sin cambios.

**En los dos niveles**
- *Verificada por Clover:* desaparece el número de autorización de la franja, de la tarjeta y del diálogo de reglas.
  - Franja: «Verificada por Clover» y debajo «Juega con responsabilidad · +18 · Aplican condiciones».
  - Tarjeta: «Lo ponemos nosotros: el sello “Verificada por Clover” y la línea “Juega con responsabilidad · +18 · Aplican condiciones” se agregan solos a tu video.»
  - Diálogo, «Lo que agrega Clover»: «El sello “Verificada por Clover” y la línea “Juega con responsabilidad · +18 · Aplican condiciones” se agregan solos.»
  - La revisión previa sigue con nueve reglas; ninguna habla de autorización.
- *Cinco garantías:* franja «5 garantías · [número real]» y los textos de hoy.
- La franja cambia al cambiar la rifa del selector. Sin rifa elegida o sin dato: «El sello de tu rifa y la línea…», nunca «Res. 0000 de 2026».

**Se retira de lo local** — `ListaChequeo`, `DialogoAntesDespues`, `DialogoConfirmar`, `AvisoBreve`, `SobreimpresionLegal`, `LineasEsqueleto`, `TarjetaReglas`, `w7-reglas*`, `w7-archivo*`, `w7-mini*`, `w7-chequeo*`, `w7-portada`, `w7-video*`, `w7-soltar`, `w7-permiso-previo`, `w7-enviado`, `r7-select`, `r7-qr`, `r7-camara*`, `r7-portada*`. El dibujo del permiso del navegador (video-nuevo.tsx:708-723) se quita: solo servía para la mesa y lleva un dominio escrito a mano.

---

### R21 · Mis videos · `/videos`

**Hoy hace (lista de comprobación)**
- [ ] «Subir video» en la cabecera lleva a `/videos/nuevo?estado=eligiendo`.
- [ ] Resumen «Noviembre de 2026 · videos publicados»: 30.730 vistas, 1.536 guardados, 115 boletos vendidos.
- [ ] Filtro por rifa («Todas las rifas» y las que tienen videos).
- [ ] Filtro por estado con conteo: Todos 5, En revisión 1, Publicados 2, Rechazados 1, Retirados 1 (`aria-pressed`).
- [ ] Vacío por filtro: «No tienes videos en revisión / publicados / rechazados / retirados.» o «No tienes videos de esta rifa.»
- [ ] Tabla: miniatura, título, rifa, línea de estado con fecha y duración, estado, vistas, guardados, boletos vendidos. En revisión y Rechazado muestran «—».
- [ ] Cuatro estados distinguibles sin color: ícono, palabra y tratamiento.
- [ ] Elegir un video por clic en la fila o con teclado en el título.
- [ ] Nota: «Boletos vendidos: compras hechas en las 24 horas siguientes a ver el video, por la misma persona. Es una estimación.»
- [ ] Detalle (`aria-live`): estado, «Código VD-288», título, rifa, fecha y duración, video 9:16 con autorización y línea responsable.
- [ ] Publicado o Retirado: tres cifras y «Datos al 30/11/2026».
- [ ] Publicado: «Compartir» (hoja del sistema o portapapeles) y «Retirar video».
- [ ] En revisión: «Lo revisa una persona del equipo de Clover. Las cifras aparecen cuando se publique.» y «Cancelar envío» deshabilitado.
- [ ] Rechazado: motivo, «¿Crees que es un error? Escríbenos» (a soporte) y «Subir versión corregida» (con la rifa ya elegida).
- [ ] Retirado: «Lo retiraste el …» o «Se retiró solo cuando cerraron las ventas de la rifa. Los videos se muestran mientras su rifa está en venta.»
- [ ] Retirar: «¿Retirar este video?», ficha del video, «Deja de verse en Descubrir y en tu perfil. Sus cifras se guardan. No se puede volver a publicar: tendrías que subirlo otra vez.», «Cancelar» y «Retirar video»; luego «Retiramos el video.»
- [ ] Abre con el primer publicado elegido.
- [ ] Estados que existen: principal, `rechazado`, `retirar`, `vacio`, `cargando` («Cargando tus videos…»), `error` («No pudimos cargar tus videos.» + Reintentar).
- [ ] Vacío con rifa en venta: «Aún no tienes videos», «Los videos cortos ayudan a que los compradores conozcan el premio. Cada video va ligado a una rifa en venta.», «Subir video». Sin rifa en venta: «Para subir un video necesitas una rifa en venta.», «Ir a Mis rifas».
- [ ] Faltan con `?estado=`: en revisión, retirado, vacío sin rifa en venta, filtro sin resultados y **error al retirar** (no existe en código).

**Qué la hace genérica o poco amigable**
- «¿Mis videos venden?» se responde con 115 boletos, pero esa cifra pesa igual que 1.536 guardados.
- El rechazado, lo único que pide hacer algo, es la cuarta fila.
- Cinco rectángulos negros iguales con un triángulo que parece reproducir y no reproduce.
- **Fallo:** en tablet el detalle queda encima de la tabla; no se lee ninguno de los dos (`R21-768`).
- **Fallo:** en celular la tabla parte los títulos palabra por palabra, el estado tapa la rifa y «Boletos vendidos» se corta sin poder desplazarse (`R21-390`). «18.420» se sale de la tarjeta en 390 y 1440.
- **Fallo:** el diálogo de retirar deja «Retirar video» fuera de la pantalla (`R21-retirar-390`).

**Cómo queda**
- *Orden:* 1) bloque de resultado; 2) aviso si hay un video por corregir; 3) filtros; 4) lista.
- *Bloque protagonista:* **Verde Menta**, «**115** boletos vendidos» monumental, «Noviembre de 2026 · videos publicados» y al lado 30.730 vistas · 1.536 guardados. La nota de la estimación va **dentro** del bloque: una cifra estimada no se muestra sin decirlo.
- *Aviso:* «“Gánatela este enero” fue rechazado» + «Ver motivo», que abre su detalle. Solo si hay rechazados.
- *Escritorio:* lista a la izquierda y detalle de 400 a 440 fijo a la derecha. Cada fila: miniatura 9:16, título, rifa y fecha, estado, y sus tres cifras alineadas. Fila elegida en Menta.
- *Tablet y celular:* filas con miniatura, título, estado y una línea «18.420 vistas · 74 boletos». El detalle se abre como hoja inferior (celular) o panel lateral (tablet); nunca debajo de la lista.
- *Dock (celular):* «Subir video». En escritorio, en la cabecera, en Trébol. «Compartir» es negro y «Retirar video» suave; el rojo solo aparece en la confirmación.
- *Vidrio oscuro:* solo el botón de reproducir y los controles sobre el video. Si no hay archivo que reproducir, se quita el botón. La franja con autorización y +18, sobre velo.
- *Estados:* **rechazado**, motivo primero, luego «Subir versión corregida», «¿Crees que es un error?» y al final el video pequeño. **En revisión**, sin cifras y con qué sigue. **Retirado**, miniatura atenuada y su explicación. **Vacío**, marcador con Patrón Giro y el botón según haya o no rifa en venta. **Cargando**, bloque, chips y cinco filas con miniatura. **Error**, con «Reintentar» y «Subir video» disponible.
- *Componentes:* bloque → **[pedir: `BloqueProtagonista`, común a los tableros]**; filtros → `Chips` + `Chip`; rifa → `Selector` compacto; lista → `Lista` + `ElementoLista` **[pedir: miniatura 9:16 y cifras a la derecha]**; estado → `Etiqueta`; detalle → `Detalle`/`HojaInferior`; video → `MarcoVideo` de R20; confirmación → `Dialogo`; vacío, error y carga → `EstadoVacio`, `EstadoError`, `Esqueleto`.
- *Textos:* `title` de «Cancelar envío» «La API todavía no permite cancelar un envío.» → texto visible «Todavía no se puede cancelar un envío.» · «Datos al» → «Cifras al».

**En los dos niveles**
- *Verificada por Clover:* la franja del video dice «Verificada por Clover» y la línea responsable. Lo demás no cambia.
- *Cinco garantías:* «5 garantías · [número real]».
- La franja usa el nivel de **la rifa del video**, también en rifas terminadas. Hoy las del historial llegan sin autorización y su video no muestra ninguna: sin el dato, solo va la línea responsable.

**Se retira de lo local** — `EtiquetaVideo`, `Detalle` local, `w7-metricas*`, `w7-cifra`, `w7-tabla-tarjeta`, `w7-celda-video`, `w7-detalle*`, `w7-motivo`, `w7-retirado`, `w7-dialogo-objeto`, `r7-fila-boton`, `r7-select-pie`.

---

### R27 · Asistente de Clover · `/asistente`

**Hoy hace (lista de comprobación)**

Identidad y marco
- [ ] Título con etiqueta «Inteligencia artificial»; cada respuesta firmada «Asistente de Clover · Inteligencia artificial».
- [ ] Presentación: «Hola. Soy el Asistente de Clover, una inteligencia artificial. Te ayudo a crear tu rifa y tus videos. Puedo equivocarme: revisa lo que te sugiero. No cambio nada sin que lo confirmes.»
- [ ] Pie fijo: «El asistente es una inteligencia artificial y puede equivocarse. No cambia nada sin tu confirmación.»
- [ ] Contexto: «Creando: Moto Yamaha MT-03 2027 · Paso 4 de 6 · Evidencias» + «Ir al paso»; en videos, «Nuevo video: …» + «Ir al video».
- [ ] Más opciones: «Borrar conversación» (confirma: «Se borra este historial. Lo que ya aplicaste a tu rifa no cambia.») y «Cómo funciona el asistente» (qué lee, que no ve datos bancarios, que el equipo puede revisar lo hablado).

Conversación
- [ ] Separador «Hoy · 10/11/2026».
- [ ] Preguntas de inicio para crear: «Explícame la regla del 40 %», «Redacta la descripción», «Lee mi factura», «¿Qué me falta?». Para video: «Guion para un video», «Subtítulos para mi video», «Revisa mi video».
- [ ] Escribir y enviar con Enter; Mayús + Enter baja de línea; enviar deshabilitado sin texto.
- [ ] Adjuntar PDF, JPG o PNG con el botón o soltándolo sobre el hilo («Suelta el archivo para que el asistente lo lea»).
- [ ] Archivo que no sirve: «No pude leer este archivo. Sube la factura en PDF, de máximo 10 MB.»
- [ ] Espera con «Escribiendo…» o «Leyendo factura-mt03.pdf…» (`role="status"`).
- [ ] Fallo: «No se envió. Toca para reintentar.»
- [ ] El hilo baja solo a lo último y se anuncia (`aria-live`).
- [ ] Pide presión de venta («que compren ya», «quedan poquitos»): se niega y ofrece un texto exacto con «Usar este texto» (copia).

Respuestas
- [ ] **Regla del 40 %:** 1.000 boletos, $ 80.000, total emitido $ 80.000.000, premio mínimo $ 32.000.000, tu premio $ 32.000.000, «Cumples, justo en el mínimo.» y qué pasa si sube el precio a $ 90.000.
- [ ] **Descripción:** propuesta con «Aplicar a la descripción», «Otra versión», «Copiar». Diálogo con dónde cambia, antes y después; guarda el borrador; «Cambiamos la descripción.» con «Deshacer».
- [ ] **Factura:** ocho datos con «Leído», «Coincide con tu cuenta», «Coincide con tu rifa», «Cumple la regla» o «Revisar»; aviso de lo que no se pudo leer; «Usar estos datos», «Corregir un dato», «Subir otra foto». Diálogo «¿Llenar el paso Evidencias con estos datos?» y «Nada se envía a revisión todavía.»
- [ ] **Qué falta:** «4 de 7 listos», barra, siete filas «Listo» o «Falta», «Ir al paso» en las que faltan, y el pago por adelantado de $ 18.240.000 con su advertencia de valores de ejemplo.
- [ ] **Guion:** cuatro tramos con imagen y texto; «Usar este guion en un video» (confirma y abre R20 lleno), «Copiar guion», «Otra versión».
- [ ] **Subtítulos:** seis líneas con tiempo y alerta en la promesa del 00:21; «Agregar subtítulos al video» (confirma), «Editar subtítulos».
- [ ] **Revisión del video:** la lista de nueve reglas y «Volver al video».

Columna lateral
- [ ] Crear: «Lo que falta» y «Sugerencias» (la más nueva arriba), con «Aplicada» + «Deshacer» cuando ya se usó.
- [ ] Videos: «Para tu video» con guion, subtítulos y revisión previa.
- [ ] Estados que existen: principal, `descripcion`, `factura`, `videos`, `panel-r10`. `cargando` y `error` solo por el repositorio.
- [ ] Faltan con `?estado=`: conversación nueva, esperando, fallo al enviar, archivo ilegible, petición rechazada, sugerencia aplicada, cargando, error y **rifador sin rifas** (hoy cae en error).

**Qué la hace genérica o poco amigable**
- **Fallo grave:** en celular no hay conversación ni dónde escribir. Solo se ve «Lo que falta» y miles de píxeles en gris (`R27-390`, `R27-videos-390`). El asistente no se puede usar.
- **Fallo:** en tablet la factura se lee letra por letra y el estado tapa el valor (`R27-768`); el compositor queda de 110 px.
- Todo sale dos veces: la sugerencia y la factura están en el hilo y al lado, con el mismo botón negro. En `R27-videos-1440` guion, subtítulos y revisión también.
- Las respuestas son cajas dentro de cajas con borde discontinuo; parecen un formulario, no una conversación.
- Todo tiene botón negro: no se sabe qué es lo siguiente.

**Cómo queda**
- *Escritorio (≥ 1200):* hilo centrado a 680 sobre blanco y columna de 360 solo con **contexto**: en crear, «Lo que falta»; en videos, la revisión previa. Las sugerencias viven en el hilo; en la columna queda una línea por cada una («Descripción del premio · Aplicada» o «Por revisar») que lleva a su mensaje y conserva «Deshacer».
- *Tablet y celular:* **el hilo es la pantalla**. El contexto se resume arriba en una fila («Moto Yamaha MT-03 2027 · 4 de 7 listos») que abre el detalle en hoja inferior.
- *Respuestas:* texto del asistente sin burbuja, con su firma; el contenido, en tarjeta blanca del sistema. Mensajes propios en Verde Pino con texto blanco. La cifra manda: en la regla del 40 %, «$ 32.000.000» grande y «Cumples, justo en el mínimo»; el cálculo debajo.
- *Factura:* primero lo que hay que revisar (serial y número de motor); después «6 datos leídos», desplegable. Filas de una columna en anchos menores.
- *Preguntas de inicio:* chips que quedan junto al compositor mientras la conversación está vacía.
- *Bloque protagonista:* ninguno: es una conversación.
- *Dock:* ninguno. *Compositor:* **sólido**, blanco, pegado abajo, con adjuntar, texto y enviar; el pie de inteligencia artificial queda siempre a la vista. En celular, con el teclado abierto se esconden las pestañas.
- *Vidrio:* barra superior con contenido debajo. En nada del hilo ni del compositor.
- *Estados:* **nueva**, presentación y chips, sin hueco arriba. **Esperando**, firma y dos líneas de esqueleto. **Fallo al enviar**, bajo el mensaje y con «Reintentar» como botón real. **Cargando**, silueta de hilo. **Error**, con «Reintentar». **Sin rifas**, conversación nueva con ayuda general, no un error.
- *Componentes:* hilo → `Chat`, `DiaChat`, `Burbuja` tipo `asistente` **[pedir: variante sin burbuja que acepte tarjetas]**; tarjetas → **[pedir: `TarjetaAsistente`: título, contenido, acción principal, secundarias y estado «Aplicada»]**; compositor → `Redactar` **[pedir: varias líneas, soltar archivo y archivo adjunto]**; datos → `Datos`; pendientes → `Lista` + `Progreso`; antes y después → `AntesDespues`; menú → **[pedir: `Menu`]**.
- *Textos:* «Porcentajes de ejemplo. Los valores finales los confirma Clover.» se conserva. «Te sugiero grabar de nuevo ese tramo o cortarlo» se conserva. «(marcador)» en el vendedor se quita del ejemplo.

**En los dos niveles**
- *Verificada por Clover:*
  - Pasos: sin Póliza. «Paso 4 de 5 · Evidencias» (el total sale del flujo, no escrito a mano).
  - Lo que falta: sale la fila de la póliza; «4 de 6 listos».
  - Pie de costos: sin derechos ni póliza. De $ 18.240.000 (derechos $ 11.200.000, comisión $ 6.400.000, póliza $ 640.000) quedaría solo la comisión: «Al final pagas por adelantado $ 6.400.000 de comisión de Clover. Es un valor de ejemplo; el final lo confirma Clover.» Depende de la duda 3.
  - Regla del 40 %: «Es una regla legal: si no se cumple…» → «Es una regla de Clover: si no se cumple, no se puede enviar la rifa a revisión.» Depende de la duda 1.
  - Guion, último tramo: «La autorización y la póliza están en la ficha.» → «Clover verificó mi identidad y revisó el premio.» El resto del tramo igual.
  - ¿Está autorizada mi rifa?: «Tu rifa está verificada por Clover: el equipo revisó tu identidad y el premio. No tiene todavía autorización de operador, así que no lo digas en tus textos ni en tus videos.»
  - ¿Cuánto son los derechos?: «En esta rifa no se cobran derechos, porque no tiene todavía autorización de operador.» No cita el 14 %.
  - Pide escribir que es autorizada u oficial: se niega como hoy con la presión de venta: «No puedo escribir eso, porque esta rifa no tiene autorización de operador. Puedo ayudarte con un texto cierto: “Rifa verificada por Clover. Sorteo el 15/01/2027 con la Lotería de Medellín.”»
  - Sugerencia de revisión previa: «…y muestra el número de autorización. Puedes enviarlo.» → «El texto no promete resultados. El sello “Verificada por Clover” se agrega solo.»
- *Cinco garantías:* las respuestas de hoy, con números reales de esa rifa.
- Si la rifa no trae el dato: «No tengo ese dato de tu rifa. Míralo en su ficha.» Nunca se completa con un supuesto.

**Se retira de lo local** — `Burbuja` y `Redactar` locales, `MenuMas`, `TarjetaDatosFactura`, `FilaDato`, `FilaCalculo`, `BotonAplicar`, `w7-r27*`, `w7-franja*`, `w7-tarjeta-sug`, `w7-sug-lado*`, `w7-datos`, `w7-falta`, `w7-pendiente`, `w7-circulo`, `w7-guion*`, `w7-subs*`, `w7-adjunto`, `w7-etiqueta-ia`, `r7-calculo`, `r7-hilo*`, `r7-menu*`.

---

### Panel del asistente · se abre sobre cualquier pantalla (y `R27-panel-r10`)

**Hoy hace (lista de comprobación)**
- [ ] Botón «Asistente de Clover» en la cabecera (`aria-expanded`), en todas las pantallas menos `/asistente`. **Solo desde 768**; en crear rifa tiene su propio botón con «Inteligencia artificial».
- [ ] Panel de 400 a la derecha (100 % en celular), no modal: la pantalla sigue visible.
- [ ] Barra «Asistente de Clover» + «Inteligencia artificial» y «Cerrar el asistente».
- [ ] Escape lo cierra; con un diálogo abierto, Escape cierra solo el diálogo. Tab circula dentro y el foco vuelve al botón.
- [ ] Contexto por ruta: crear rifa («Creando: … · Paso N de 6 · …», abre con «¿Qué me falta?»), videos (chips de video y sugerencias), preguntas y mensajes (respuestas sugeridas), general (chips de crear).
- [ ] Sugerencias con «Sugerida por el asistente · Inteligencia artificial» y «Copiar» en las aplicables.
- [ ] Todo lo de R27: adjuntar, soltar, preguntar, aplicar con confirmación, deshacer, avisos y pie de inteligencia artificial.
- [ ] En crear rifa ocupa el lugar del simulador.
- [ ] Estados: cargando, error con «Reintentar», conversación.
- [ ] No existe: conservar la conversación al cerrar o cambiar de pantalla.

**Qué la hace genérica o poco amigable**
- Se abre con medio panel en blanco y el saludo abajo (`Asistente-panel-1440`, `-768`).
- En Inicio ofrece «Lee mi factura» y «Redacta la descripción», que son de crear rifa.
- Un desvanecido fijo arriba ensucia el primer mensaje: «¿Qué me falta?» se ve degradado (`R27-panel-r10-1440`).
- En tablet tapa más de la mitad de la pantalla, y también la campana y el botón que lo abrió.

**Cómo queda**
- *Lo primero que se ve:* saludo y chips **arriba**; el compositor sólido abajo. La conversación crece hacia abajo.
- *Forma:* panel lateral sólido y blanco, elevación flotante, sin línea. 400 en escritorio; en tablet, panel con velo; en celular, `/asistente` a pantalla completa.
- *Contexto:* una fila («Moto Yamaha MT-03 2027 · Paso 4 de 6»). En Inicio, los mismos cuatro chips, con «¿Qué me falta?» de primero.
- *Bloque, dock y vidrio:* ninguno.
- *Estados:* carga con silueta de hilo; error dentro del panel, sin afectar la pantalla de atrás.
- *Componentes:* **[pedir: `PanelLateral` no modal, con foco y Escape]**; lo demás, igual a R27.

**En los dos niveles** — Igual que R27: pasos, lista de lo que falta, costos y respuestas salen de la rifa.

**Se retira de lo local** — `Barra`, `w7-panel*`, y `PanelDerecho` cuando exista `PanelLateral`.

---

### R28 · Respuestas automáticas · `/respuestas-automaticas`

**Hoy hace (lista de comprobación)**

Configurar
- [ ] Explicación: «Cuando no alcanzas a responder, el Asistente de Clover contesta preguntas frecuentes con los datos de tu rifa. Cada respuesta llega marcada como “Respuesta automática” y como inteligencia artificial.»
- [ ] Interruptor por rifa (`role="switch"`) con título, estado y fecha del sorteo; «Solo funciona en rifas en venta.»
- [ ] Apagado: secciones deshabilitadas y «Activa el interruptor para elegir temas.»
- [ ] Cuándo contesta: «Si no respondo en 10 minutos» o «Al instante» (grupo de radios); «Si contestas tú antes, el asistente no responde.»
- [ ] Cinco temas con un ejemplo real cada uno: Fecha y lotería del sorteo · Precio y boletos disponibles · Cómo se elige al ganador · Autorización y póliza · Entrega del premio.
- [ ] Tema recién marcado, señalado. «Usa solo los datos de la rifa y de tu descripción. Si algo no está ahí, no lo inventa.»
- [ ] Sin temas: «Elige al menos un tema o apaga las respuestas automáticas.» y no deja guardar.
- [ ] Nunca contesta (con candado): Pagos por fuera de Clover · Promesas de ganar o “trucos” para ganar · Datos personales tuyos o de otros compradores · Quejas, reclamos y devoluciones.
- [ ] Qué hace en esos casos: «…le dice al comprador “Le pasé tu pregunta a Motos del Valle S.A.S. Te responderá por este chat.” y te avisa.»
- [ ] «Tienes cambios sin guardar.» (`role="status"`), «Guardar» y «Guardamos tus respuestas automáticas.»
- [ ] Al encender y guardar: «¿Activar respuestas automáticas?» con la rifa, los temas y la etiqueta que llevará cada respuesta.
- [ ] Salir con cambios: «¿Salir sin guardar?» · «Tus respuestas automáticas siguen como estaban.»

Registro
- [ ] «Últimos 7 días: 3 respondidas · 0 pasadas a ti».
- [ ] Cada fila: pregunta, hora (o fecha y hora si no es de hoy), respuesta firmada «Respuesta automática · Inteligencia artificial», tema y «Ver conversación».
- [ ] Menú de la respuesta → «Reportar esta respuesta»: «¿Qué tiene de malo?», tres motivos (Dato equivocado, No debía contestar esto, Otro motivo), «Detalles (opcional)», «Enviar» solo con motivo; «Gracias. El equipo de Clover la revisa.»
- [ ] «Ver más» desde la quinta.
- [ ] Vacío: «Aún no hay respuestas automáticas. Cuando el asistente conteste algo, lo verás aquí con la hora.»
- [ ] Nota: «Si una respuesta automática está mal, escríbele al comprador desde la conversación. Puedes reportarla al equipo de Clover desde el menú de la respuesta.»
- [ ] Estados que existen: principal, `cambios`, `activar`, `desactivado`, `error`, `cargando`, `error-carga`, `sin-rifas`.
- [ ] Faltan con `?estado=`: registro vacío, reportar, guardando y **error al guardar** (no existe en código).

**Qué la hace genérica o poco amigable**
- «¿Está respondiendo por mí ahora?» se contesta con un interruptor pequeño, bajo dos párrafos y un subtítulo.
- El título de cada tema es la opción y la respuesta, que es lo que lee el comprador, va en gris de 12.
- El registro, la prueba de que funciona, está al lado con el mismo peso; en celular queda de último.
- Cinco cajas, un segmentado y una caja gris: página de ajustes, no una ayuda que trabaja por ti.
- **Fallo:** en tablet el registro tapa los temas y «Nunca contesta»: no se pueden marcar (`R28-768`).
- **Fallo:** en celular «Si no respondo en 10 minutos» se sale de su opción (`R28-390`). En todos los anchos se lee «S.A.S.. Te responderá».

**Cómo queda: tres preguntas, en orden**
1. **¿Responde sola?** *Bloque protagonista* **Verde Menta**: «**Responde por ti**», debajo «Moto Yamaha MT-03 2027 · si no contestas en 10 minutos» y el interruptor grande a la derecha. Apagada, el bloque pasa a superficie hundida: «**Está apagada**» y «Los compradores esperan tu respuesta.» El bloque dice **lo guardado**. Con cambios sin guardar agrega «Se activa cuando guardes» o «Se apaga cuando guardes».
2. **¿Qué responde?** Cada tema es una pregunta y respuesta: título, la respuesta como burbuja automática legible (16) y su casilla. Encima, «Cuándo contesta» en una línea. «Nunca contesta» va aquí mismo, como cierre de la lista: es parte de la respuesta.
3. **¿Qué ha respondido?** «**3** respondidas en los últimos 7 días» y las últimas tres.
- *Escritorio:* bloque a todo el ancho; debajo, qué responde (hasta 760) y qué ha respondido (360 a 440).
- *Tablet:* una columna en el orden 1, 2, 3.
- *Celular:* 1; luego `Segmentado` «Qué responde | Qué ha respondido (3)».
- *Dock (celular):* «Guardar» y «Tienes cambios sin guardar», solo con cambios. En escritorio, en la cabecera. Negro.
- *Vidrio:* dock y barra superior. Nunca las respuestas.
- *Estados:* **cambios**, el tema nuevo con «Nuevo» y fondo Menta, sin borde negro. **Activar**, el diálogo de hoy, con los temas en lista. **Desactivado**, los temas se leen con contraste completo y sin poder marcarlos: hoy quedan en gris claro ilegible. **Error**, el mensaje arriba de la lista y casillas en rojo. **Cargando**, silueta del bloque, cinco preguntas y registro. **Error de carga**, sin afirmar si está encendida o apagada. **Sin rifas**, el vacío de hoy con marcador Menta. **Registro vacío**, el texto de hoy. **Error al guardar** (nuevo), «No pudimos guardar. Tus respuestas siguen como estaban.» + Reintentar.
- *Componentes:* bloque → `BloqueProtagonista`; interruptor → `Interruptor` **[pedir: grande, sobre bloque de color]**; cuándo → `GrupoOpciones` + `Opcion`; temas → `Casilla` **[pedir: contenido debajo del título]**; respuestas → `Burbuja` tipo `automatica`; registro → `Lista`; menú → `Menu`; reportar y activar → `Dialogo`.
- *Textos:* «Por rifa» se retira: la rifa va en el bloque · «Temas que puede contestar» → «Qué responde» · «Registro de lo respondido» → «Qué ha respondido» · «0 pasadas a ti» no se muestra mientras no sea un dato (duda 7).

**En los dos niveles**
- *Verificada por Clover:* estas respuestas le llegan al comprador; es la pantalla con más riesgo del flujo.
  - Tema «Autorización y póliza» → «**Qué verificó Clover**» (en el diálogo, «qué verificó Clover»).
  - Respuesta: «Esta rifa está verificada por Clover: el equipo revisó la identidad del rifador y el premio. No tiene todavía autorización de operador.» Es la que se envía también a «¿La rifa está autorizada?»; no empieza por «Sí».
  - «Cómo se elige al ganador», «Precio» y «Fecha» no cambian.
  - Las respuestas ya enviadas quedan en el registro como se enviaron.
- *Cinco garantías:* «La rifa está autorizada con la [número real] y tiene [póliza real] por $ 32.000.000.», solo si están los dos datos.
- La respuesta se arma **al enviarla**, con las garantías que la rifa tenga en ese momento. Con un dato faltante, no contesta y le pasa la pregunta al rifador. Hoy, sin autorización, diría «está autorizada con la resolución en trámite».

**Se retira de lo local** — `FilaRegistro`, `DialogoReportar`, `AutorAutomatica`, `w7-seccion*`, `w7-rifa-fila`, `w7-casilla*`, `w7-nunca`, `w7-registro*`, `w7-reg-*`, `w7-radio*`, y la regla local de `cl-segmentado` (f7.css:89-90).

---

## 4. Inventario de componentes propios (D4 bis)

Contados en `src/locales/` el 23/12/2026, sin pruebas: **275 componentes propios**. Del sistema, la app hoy usa **uno**: `InsigniaVerificado`. Todo lo demás es una copia de 2025 (`src/estilos/clover.css`) y piezas hechas aquí.

| Destino | Cuántos |
| --- | --- |
| Se retira: el sistema ya lo cubre | 104 |
| Sube al sistema: se funde en 25 piezas (sección 5) | 65 |
| Se queda: composición de pantalla, contexto o frase | 106 |

Hay 13 nombres repetidos entre carpetas. Los peores: tres `AvisoBreve`, tres `Fila`, tres `Detalle`, dos `DialogoConfirmar`, dos `DialogoAntesDespues`, dos `DialogoReportar` y dos `ConCifras`. Los que se quedan no dibujan nada propio: ordenan piezas del sistema. Las pantallas y sus pasos conservan nombre; ninguno puede llamarse como uno del sistema.

#### Sube al sistema (65)

| Archivo | Componentes | Pasa a |
| --- | --- | --- |
| `dialogo.tsx` | `PanelDerecho` | `PanelLateral` |
| `marcos.tsx` | `MenuLateral`, `Fragmento`, `Riel`, `PanelMenu` | `MenuLateral` (tema Rifadores) |
| `marcos.tsx` | `Cuenta` | ficha de cuenta de `MenuLateral` |
| `marcos.tsx` | `InvitacionApp` | `AvisoDescartable` |
| `f4/mis-rifas.tsx` | `FilaRifa`, `FilaPasada` | `TarjetaRifaPropia`, tamaño fila |
| `f4/r3-identidad.tsx` | `VistaCedula`, `Anillo`, `CamaraTachada` | `MarcoCamara` (documento, rostro y cámara bloqueada) |
| `f4/r6-inicio.tsx` | `Segmentos`, `TarjetaCupo` | `Cupo` (segmentos 1 de 2) |
| `f4/r6-inicio.tsx` | `RifaGrande`, `RifaMovil`, `RifaEnCurso` | `TarjetaRifaPropia`, ancha y media |
| `f5/comun.tsx` | `ChipOrigen`, `ChipSupuesto` | origen de la cifra, dentro de `CuentaDetallada` |
| `f5/r7-premio.tsx` | `SeccionFotos` | `GaleriaFotos` |
| `f5/r9-sorteo.tsx` | `EjemploGanador` | `CifrasPremio` |
| `f5/simulador.tsx` | `Cifra`, `Fila`, `BaseGastos`, `BaseTimbre`, `FilasCalculo`, `NotaComun`, `TituloEscenario`, `TarjetaEscenario`, `Simulador`, `PanelCalculo` | `CuentaDetallada` |
| `f6/compartir.tsx` | `CampoEnlace` | `CampoCopiar` |
| `f6/compartir.tsx` | `Pieza` | `PiezaCompartir` |
| `f6/comunes.tsx` | `FranjaLegal` | `DatosRifa` |
| `f6/comunes.tsx` | `ComoSeElige` | explicación del ganador; la necesitan también compradores |
| `f6/dia-sorteo.tsx` | `IconoEnVivo` | ícono oficial «en vivo» |
| `f6/dia-sorteo.tsx` | `NumeroAlAzar` | `CifrasPremio` |
| `f6/entrega.tsx` | `Firma` | `Firma` |
| `f6/mapa-numeros.tsx` | `FilaBloque`, `AyudaBloques` | `BloquesNumeros` |
| `f6/panel-rifa.tsx` | `CuentaRegresiva` | `Cuenta` en tono neutro (la de hoy es amarilla, de reserva) |
| `f6/panel-rifa.tsx` | `MasOpciones` | `Menu` |
| `f6/sorteo.tsx` | `Reloj` | `Cuenta` en tono neutro |
| `f6/sorteo.tsx` | `CifrasPremio` | `CifrasPremio` |
| `f7/asistente-pagina.tsx` | `BotonAplicar` | acción de `TarjetaAsistente` |
| `f7/asistente.tsx` | `TarjetaDatosFactura`, `FilaDato`, `FilaCalculo` | `TarjetaAsistente` |
| `f7/asistente.tsx` | `ListaRevision` | `ListaRevision` |
| `f7/automaticas.tsx` | `DialogoReportar` | `DialogoReportar`, uno para reportar en R23 y R28 |
| `f7/comun.tsx` | `ListaChequeo`, `FilaDeChequeo` | `ListaRevision` |
| `f7/comun.tsx` | `DialogoAntesDespues` | `AntesDespues` |
| `f7/comun.tsx` | `SobreimpresionLegal` | franja de `MarcoVideo` |
| `f7/comun.tsx` | `MenuMas` | `Menu` |
| `f7/perfil.tsx` | `VistaPerfil` | `PerfilRifador`, el mismo de compradores |
| `f7/video-nuevo.tsx` | `TarjetaReglas` | `Plegable` |
| `f7/video-nuevo.tsx` | `Camara` | `MarcoCamara` en modo video |
| `f7m/bandeja.tsx` | `FilaConversacion` | `FilaConversacion` |
| `f7m/canal.tsx` | `TarjetaNovedad` | `Publicacion` |
| `f7m/comun.tsx` | `MenuOpciones` | `Menu` |
| `f7m/dialogos.tsx` | `DialogoReportar` | `DialogoReportar`, uno para reportar en R23 y R28 |
| `f7m/dialogos.tsx` | `DialogoAntesDespues` | `AntesDespues` |
| `f7m/notificaciones.tsx` | `TarjetaNotificaciones` | `AvisoDescartable` |
| `f7m/preguntas.tsx` | `ChipRifa` | `Menu` con elección de rifa |

#### Se retira (104)

| Archivo | Componentes | Pasa a |
| --- | --- | --- |
| `dialogo.tsx` | `Dialogo` | `Dialogo` |
| `estados.tsx` | `Cargando` | `Esqueleto` con la forma de cada pantalla |
| `estados.tsx` | `ErrorCarga` | `EstadoError` |
| `estados.tsx` | `Vacio` | `EstadoVacio` |
| `icono.tsx` | `Icono` | `Icono` |
| `marcos.tsx` | `BarraPestanas` | `BarraPestanas` |
| `marcos.tsx` | `CabeceraMovil` | `Cabecera` |
| `panel-asistente.tsx` | `Barra` | cabecera de `PanelLateral` |
| `panel-asistente.tsx` | `Conversacion` | `Chat` |
| `f4/comun.tsx` | `MarcaAlta`, `PasosBarra` | `BarraPasos` |
| `f4/comun.tsx` | `BarraAlta`, `BotonBarra` | `Cabecera` y `BotonIcono` |
| `f4/comun.tsx` | `InvitaApp` | `AvisoDescartable` |
| `f4/mis-rifas.tsx` | `Fila` | `ElementoLista` |
| `f4/r1-bienvenida.tsx` | `Intro`, `EjemploEscritorio`, `EjemploMovil`, `Accion` | se funden: hoy el contenido está escrito dos veces |
| `f4/r2-registro.tsx` | `ErrorCampo`, `CampoTexto` | `Campo` y `Entrada` |
| `f4/r2-registro.tsx` | `CabeceraMovilAlta` | `Cabecera` |
| `f4/r3-identidad.tsx` | `Consejos` | `Lista` |
| `f4/r4-estado.tsx` | `Hito` | `Pasos` |
| `f4/r4-estado.tsx` | `Filas` | `Resumen` |
| `f4/r5-banco.tsx` | `ErrorBanco` | `Campo` con error |
| `f4/r6-inicio.tsx` | `Progreso` | `Progreso` |
| `f4/r6-inicio.tsx` | `Tareas` | `Lista` y `ElementoLista` |
| `f4/r6-inicio.tsx` | `VentasHoy` | `Bloque` Menta con `CifraMonumental` |
| `f4/r6-inicio.tsx` | `Escritorio`, `Movil` | se funden en un solo árbol |
| `f5/asistente-pasos.tsx` | `Aviso` | `Notificacion` |
| `f5/calendario.tsx` | `Calendario` | `Calendario` |
| `f5/comun.tsx` | `Pct` | texto con cifras tabulares |
| `f5/comun.tsx` | `AvisoSimulado` | `Aviso` |
| `f5/r10-evidencias.tsx` | `Soltar`, `CambiarArchivo` | `CargaArchivo` |
| `f5/r10-evidencias.tsx` | `Hoja` | vista previa de `CargaArchivo` |
| `f5/r10-evidencias.tsx` | `Estado` | `Etiqueta` |
| `f5/r12-resumen.tsx` | `FilaPago` | fila de `CuentaDetallada` |
| `f5/r12-resumen.tsx` | `TuRifa` | `Resumen` |
| `f5/r12-resumen.tsx` | `Pasarela` | `Pasarela` |
| `f5/r13-revision.tsx` | `Chip` | `Etiqueta` |
| `f5/r13-revision.tsx` | `Linea` | `Pasos` |
| `f5/r13-revision.tsx` | `Sello` | `Garantias` en los dos niveles |
| `f5/r13-revision.tsx` | `Pago` | `Resumen` |
| `f5/r13-revision.tsx` | `Detalle` | se funde: hoy hay dos `<main>` |
| `f5/r7-premio.tsx` | `ErrorCampo` | `Campo` con error |
| `f5/r7-premio.tsx` | `BotonRedactar` | `Boton` suave |
| `f5/r8-numeros.tsx` | `SelectorCantidad` | `GrupoOpciones` |
| `f5/r9-sorteo.tsx` | `Punto` | `Lista` |
| `f5/r9-sorteo.tsx` | `OpcionTipo` | `Opcion` en tarjeta |
| `f6/compartir.tsx` | `Miniaturas` | `GrupoOpciones` |
| `f6/comunes.tsx` | `TituloConEtiqueta` | `Cabecera` con `Etiqueta` |
| `f6/comunes.tsx` | `EtiquetaContorno` | `Etiqueta` |
| `f6/comunes.tsx` | `Paso` | `Pasos` |
| `f6/comunes.tsx` | `AvisoBreve` | `Notificacion` |
| `f6/dia-sorteo.tsx` | `PasoLegible` | `Pasos` |
| `f6/entrega.tsx` | `TarjetaGanador`, `DatosActa` | `Resumen` |
| `f6/entrega.tsx` | `Campo` | `Campo` y `Entrada` |
| `f6/entrega.tsx` | `CasillaArchivo` | `CargaArchivo` |
| `f6/historial.tsx` | `Identidad`, `Reputacion` | `Perfil` y `Bloque` Menta |
| `f6/historial.tsx` | `Detalle` | `PanelLateral` con `Resumen` |
| `f6/historial.tsx` | `FilaDocumento` | `ElementoLista` y `CargaArchivo` |
| `f6/liquidacion.tsx` | `Origen`, `Fila` | `CuentaDetallada` |
| `f6/mapa-numeros.tsx` | `Buscador` | `Entrada` de buscar |
| `f6/mapa-numeros.tsx` | `Leyenda` | `LeyendaNumeros` |
| `f6/mapa-numeros.tsx` | `TramoAbierto` | `CuadriculaNumeros` |
| `f6/panel-rifa.tsx` | `AvisoReserva` | `Aviso` |
| `f6/panel-rifa.tsx` | `BarraVentas` | `Progreso` |
| `f6/panel-rifa.tsx` | `FilasGarantias`, `Garantia` | `Garantias` en los dos niveles |
| `f6/panel-rifa.tsx` | `Movil` | se funde en un solo árbol |
| `f6/sello.tsx` | `AccesoSello` | `ElementoLista` |
| `f7/asistente.tsx` | `Burbuja` | `Burbuja` |
| `f7/asistente.tsx` | `Redactar` | `Redactar` |
| `f7/automaticas.tsx` | `FilaRegistro` | `ElementoLista` |
| `f7/comun.tsx` | `AutorAsistente`, `AutorAutomatica` | autor de `Burbuja` |
| `f7/comun.tsx` | `DialogoConfirmar` | `Dialogo` |
| `f7/comun.tsx` | `AvisoBreve` | `Notificacion` |
| `f7/comun.tsx` | `EtiquetaVideo` | `Etiqueta` |
| `f7/comun.tsx` | `LineasEsqueleto` | `Esqueleto` |
| `f7/perfil.tsx` | `Avatar` | `Avatar` editable |
| `f7/texto.tsx` | `ConCifras` | sin monoespaciada ya no hace falta |
| `f7/videos.tsx` | `Detalle` | `PanelLateral` con `Resumen` |
| `f7m/compositor.tsx` | `Compositor` | `Redactar` |
| `f7m/comun.tsx` | `TextoConOcultos` | `DatoOculto` |
| `f7m/comun.tsx` | `AvisoBloqueo` | `AvisoBloqueo` |
| `f7m/comun.tsx` | `ConCifras` | sin monoespaciada ya no hace falta |
| `f7m/comun.tsx` | `TarjetaRifaFija` | `ContextoChat` |
| `f7m/comun.tsx` | `AvisoBreve` | `Notificacion` |
| `f7m/comun.tsx` | `ContextoVacio`, `CentroVacio` | `EstadoVacio` |
| `f7m/conversacion.tsx` | `HiloCargando` | `Esqueleto` |
| `f7m/conversacion.tsx` | `VolverBandeja` | `Cabecera` con atrás |
| `f7m/conversacion.tsx` | `Burbujas` | `Chat` y `Burbuja` |
| `f7m/conversacion.tsx` | `BloqueRifa` | `Resumen` y `SelloGarantias` |
| `f7m/dialogos.tsx` | `DialogoBloquear`, `DialogoConfirmar` | `Dialogo` |
| `f7m/notificaciones.tsx` | `DialogoNavegador` | se quita: es un dibujo del permiso del navegador |

#### Se queda (106)

| Archivo | Componentes | Por qué |
| --- | --- | --- |
| `marcos.tsx` | `MarcoEscritorio` | une menú, cabecera y contenido; es el marco de las rutas con sesión |
| `marcos.tsx` | `MarcoEntrada` | marco del alta, sin la columna negra |
| `panel-asistente.tsx` | `PanelAsistente`, `ContenidoPanel` | conecta el panel con el asistente, sobre `PanelLateral` |
| `sesion-reemplazada.tsx` | `AvisoSesionReemplazada` | conecta el aviso con la sesión, sobre `Dialogo` sin salida |
| `f4/comun.tsx` | `YaTienesCuenta` | frase y enlace de R1 y R2 |
| `f4/mis-rifas.tsx` | `MisRifas` | pantalla |
| `f4/r1-bienvenida.tsx` | `TenAMano`, `Encabezado`, `Cierre` | texto de R1, en un solo árbol |
| `f4/r1-bienvenida.tsx` | `Bienvenida` | pantalla |
| `f4/r2-registro.tsx` | `FormularioRegistro`, `PasoFormulario`, `PasoCodigo`, `Registro` | pantalla y sus pasos; las casillas pasan a `CodigoVerificacion` |
| `f4/r3-identidad.tsx` | `Identidad`, `VerificacionIdentidad` | pantalla |
| `f4/r4-estado.tsx` | `Estado`, `EstadoVerificacion` | pantalla |
| `f4/r5-banco.tsx` | `FormularioBanco`, `DatosBancariosAlta`, `DatosBancariosMenu` | un formulario y sus dos entradas |
| `f4/r6-inicio.tsx` | `TextoCupo` | frase del cupo; la usan Inicio y el menú |
| `f4/r6-inicio.tsx` | `Inicio` | pantalla |
| `f5/asistente-pasos.tsx` | `AbrirAsistente` | contexto, no dibuja |
| `f5/asistente-pasos.tsx` | `AsistentePasos` | marco de crear rifa, sobre `BarraPasos` y dock |
| `f5/contexto.tsx` | `ProveedorAsistente` | contexto, no dibuja |
| `f5/r10-evidencias.tsx` | `R10Evidencias`, `R10Asistente`, `ModoCorreccion` | pantalla y su corrección |
| `f5/r11-poliza.tsx` | `R11Poliza` | pantalla |
| `f5/r12-resumen.tsx` | `R12Resumen`, `Resumen`, `Enviado` | pantalla y su «enviado» |
| `f5/r12-resumen.tsx` | `EnviadoEjemplo` | solo para revisar estados |
| `f5/r13-revision.tsx` | `R13Revision` | pantalla |
| `f5/r7-premio.tsx` | `DialogoBorrador`, `DialogoSinCupo` | textos y acciones, sobre `Dialogo` |
| `f5/r7-premio.tsx` | `R7Premio` | pantalla |
| `f5/r8-numeros.tsx` | `R8Numeros` | pantalla |
| `f5/r9-sorteo.tsx` | `RangoBoletos` | frase del rango según el tamaño |
| `f5/r9-sorteo.tsx` | `R9Sorteo` | pantalla |
| `f5/simulador.tsx` | `SimuladorConCalculo` | conecta `simular()` con `CuentaDetallada` |
| `f6/compartir.tsx` | `DescargarQr` | acción de descarga, sobre `Boton` |
| `f6/compartir.tsx` | `PanelCompartir` | composición, sobre `PanelLateral` |
| `f6/comunes.tsx` | `TextoCierre` | frase del cierre |
| `f6/dia-sorteo.tsx` | `DiaDelSorteo`, `SinDatos`, `Preparacion`, `EnVivo`, `ConGanador`, `SinVender` | pantalla TR2 y sus estados |
| `f6/entrega.tsx` | `PlazoDeclaracion` | frase del plazo |
| `f6/entrega.tsx` | `EntregaPremio`, `Pantalla`, `Propuesta`, `ActaEnCurso`, `ActaLectura` | pantalla R16 y sus estados |
| `f6/historial.tsx` | `HistorialCuenta`, `Rifas`, `Documentos`, `Soporte` | pantalla R18 y sus secciones |
| `f6/liquidacion.tsx` | `LiquidacionRifa`, `Pantalla` | pantalla R17 |
| `f6/panel-rifa.tsx` | `Compradores` | lista de compradores, sobre `Lista` |
| `f6/panel-rifa.tsx` | `PanelComprador`, `PanelComprobantes` | contenido, sobre `PanelLateral` |
| `f6/panel-rifa.tsx` | `PanelRifa`, `Tablero` | pantalla R14 |
| `f6/sello.tsx` | `SelloRifa`, `SinSello`, `Sello` | pantalla TR3 y sus estados |
| `f6/sorteo.tsx` | `SorteoResultado`, `VentasCerradas`, `Resultado`, `MapaCierre` | pantalla R15 y sus estados |
| `f7/asistente-pagina.tsx` | `PantallaAsistente`, `Asistente`, `LadoCrear`, `LadoVideo` | pantalla R27 |
| `f7/asistente-pagina.tsx` | `PanelSobreR10` | solo para revisar estados |
| `f7/asistente.tsx` | `ListaFalta`, `PieAdelanto`, `BloqueGuion`, `BloqueSubtitulos`, `PiezaHilo`, `DialogosAsistente` | contenido del asistente, dentro de `TarjetaAsistente` |
| `f7/automaticas.tsx` | `PantallaAutomaticas`, `FormularioAutomaticas` | pantalla R28 |
| `f7/perfil.tsx` | `PantallaPerfil`, `FormularioPerfil` | pantalla R19 |
| `f7/video-nuevo.tsx` | `DialogoReglas` | texto de las reglas, sobre `Dialogo` |
| `f7/video-nuevo.tsx` | `PantallaVideoNuevo`, `FormularioVideo` | pantalla R20 |
| `f7/videos.tsx` | `PantallaVideos` | pantalla R21 |
| `f7m/bandeja.tsx` | `Bandeja` | lista con filtros y búsqueda |
| `f7m/canal.tsx` | `ChatCanal` | pantalla R24 |
| `f7m/conversacion.tsx` | `PantallaConversacion`, `ChatComprador` | pantalla R23 |
| `f7m/grupo.tsx` | `ChatGrupo` | pantalla del grupo |
| `f7m/grupos.tsx` | `PantallaGrupos`, `DialogoCrearGrupo`, `DialogoInvitar` | pantalla R25 y sus formularios, sobre `Dialogo` |
| `f7m/mensajes.tsx` | `AccionRespuestasAutomaticas`, `PantallaMensajes` | pantalla R22 |
| `f7m/preguntas.tsx` | `PantallaPreguntas` | pantalla R26 |

## 5. Pedidos al sistema

Lo que hace falta y no está en la sección 3 de la dirección ni en los componentes publicados. Los nombres son propuestas. En las fichas, «`BloqueProtagonista`» es `Bloque` con `CifraMonumental`, que ya existen, y `Menu`, `MenuOpciones` y `MenuMas` son el mismo `Menu`. El detalle por flujo está en el anexo.

### 5.1 Sin esto no se puede empezar
| Pieza | Dónde | Qué debe hacer |
| --- | --- | --- |
| `MenuLateral`, tema Rifadores | Todas | Claro, con «Crear rifa» arriba, cupo y ficha verificada abajo; abierto en 272, franja de 88 con nombre corto y panel completo |
| Cápsula inferior | Todas, en celular | Dock y pestañas en una sola pieza de vidrio con dos pisos, y resumen sólido opcional encima; con el teclado abierto se esconden las pestañas; contador `null` se ve «—» |
| `PanelLateral` | R7, R8, R14, R18, R21, R23 a R25, asistente | Sólido, con velo y foco; por debajo de 768 es hoja inferior; variante no modal |
| `Menu` | R14, R21 a R28 | Flechas, Escape, foco de vuelta, grupos e íconos; hoja en celular |
| `Dialogo` ampliado | Todas | Nunca más ancho que la pantalla; hoja con botones fijos por debajo de 768; variante sin salida (sesión reemplazada) |
| `Garantias` y `SelloGarantias` en dos niveles | R1, R6, R13, R14, R18 a R24, R26 | Estado por garantía, «todavía no aplica», «Verificada por Clover» y el caso sin dato, que no pinta nada. **Hoy `SelloGarantias` dice «5/5» por defecto** |
| `CuentaDetallada` | R7 a R12, R17, R27 | Filas con signo, subtotal, total, origen de la cifra y detalle a un toque. Recibe las cifras **ya calculadas** por `simular()`; el `Simulador` actual calcula solo y redondea distinto |
| `TarjetaRifaPropia` | R6, Mis rifas | Mandan recaudo, avance y días que faltan, no el precio; ancha, media y fila |
| `BloquesNumeros` | R14, R15, y el selector de compradores | Rangos con barra y conteo, por niveles, hasta 100.000. `MapaNumeros` llega a 1.000 |

### 5.2 Ampliar lo que ya existe
- **`CargaArchivo`:** arrastrar y soltar, avance en %, vista previa, «Ver», «Cambiar», «Cancelar» y «Toma la foto con tu celular».
- **`Opcion` y `GrupoOpciones`:** tarjeta completa tocable, dato a la derecha, sin elección inicial, error, y motivo cuando está apagada. **`Segmentado`** como grupo de opciones, no solo como pestañas.
- **`BarraPasos`:** pasos variables (5 o 6), nombres, hechos con enlace, hora de guardado, versión completa y compacta. **`Pasos`:** estado «resuelto», paso que se abre y texto de estado para lector.
- **`Numero`, `CuadriculaNumeros` y `LeyendaNumeros`:** modo consulta (un vendido se puede tocar), estado «no vendido» en el tipo, 5 o 10 columnas según el contenedor, cinco cifras, carga y conteos en la leyenda.
- **`Cuenta`:** tono neutro para el cierre de ventas; hoy solo existe en amarillo, que es de reserva.
- **`Progreso`:** sobre bloque oscuro y etiqueta libre. Trébol sobre hundida da 2,30:1; pido riel con borde o avance Pino en listas, con el porcentaje siempre escrito.
- **`Calendario`:** dos meses, mes controlado y aviso al tocar un día apagado. **`Entrada`:** versión grande para dinero y fecha DD/MM/AAAA. **`Campo`:** contador de caracteres. **`Casilla`** con contenido debajo. **`Interruptor`** grande sobre bloque.
- **`MarcoCamara`:** rostro con instrucciones, video y cámara bloqueada.
- **`Burbuja`:** enviando, error, leído y autor de grupo; «Inteligencia artificial» completo, no «IA». **`Redactar`:** varias líneas, adjunto y ranura para avisos. **`DatoOculto`:** teléfono o enlace. **`ContextoChat`:** estado, avance y sello.
- **`Avatar`:** 48 y 96, este editable.

### 5.3 Piezas nuevas
- **De varias apps:** `PerfilRifador` (el mismo de compradores, en modo inerte), `MarcoVideo` (sin compra, con la franja en los dos niveles), `Publicacion`, `PreguntaRespuesta`, `CifrasPremio` (cifras que cuentan, resaltadas), `DatosRifa` (autorización o «Verificada por Clover»), la explicación de cómo se elige al ganador, `CampoCopiar`, `FilaConversacion`, `TresColumnas`, `DialogoReportar`.
- **Del rifador:** `PiezaCompartir` (vista y exportación a 1080 × 1920 y 1080 × 1350), `GaleriaFotos` (portada y orden, también con teclado), `Firma`, `CuadroEnVivo`, `Cupo`.
- **Del asistente:** `TarjetaAsistente`, `AntesDespues`, `ListaRevision`.
- **De apoyo:** `Plegable`, `ResumenErrores` (con enlaces al campo), `AvisoDescartable`.
- **Íconos que no están entre los 88:** categorías de premio (moto, carro, celular…), «en vivo» y archivar.

## 6. Dudas para la directora

Cada una trae lo que haré si no hay otra respuesta.

### 6.1 Frenan la fase B
1. **Cómo llega el nivel de garantías.** Campo explícito por rifa, por borrador y para las rifas nuevas, con el estado de cada garantía. *Por defecto:* aditivo en los datos de ejemplo; nunca se deduce de que falte `autorizacion`. Debe conocerse desde el primer paso, porque decide si son 5 o 6.
2. **Módulos sin API.** Con una cuenta real, videos, asistente, respuestas automáticas y entrega usan el ejemplo: el rifador creería que Clover contesta por él, que su video se envió o que su entrega quedó registrada. *Por defecto:* fuera del ejemplo, «Todavía no está disponible».
3. **No hay pantalla de ingreso.** Fuera de ensayo, quien ya tiene cuenta no puede volver a entrar, y «Cerrar sesión» solo cambia de pantalla. *Por defecto:* proponerla en la fase B reutilizando R2.1; necesita la operación en la API.
4. **Nombre del estado entre revisión y venta en el primer nivel.** `EstadoRifa` no lo tiene, y la API lo traduce hoy a «En revisión»: el rifador no sabría que ya puede publicar. *Por defecto:* «Aprobada por Clover», aditivo.

### 6.2 Reglas del nivel «Verificada por Clover»
Varias vienen de la norma o del operador. No las resuelvo; propongo esto:

| Regla | Por defecto |
| --- | --- |
| Premio mínimo del 40 %, 30 días antes del sorteo, cupo de 2 al mes, cierre el día hábil anterior | Siguen como «Regla de Clover», nunca «lo pide la ley» |
| Comisión por adelantado ($ 6.400.000 en la moto) | Sigue. Conviene que el usuario la confirme: es lo único que se paga antes de vender |
| Devolución si Clover no aprueba | Se devuelve toda la comisión |
| Número ganador sin vender | Clover fija la nueva fecha y avisa. Falta la regla |
| Declaración jurada y sus 5 días hábiles | Sin acuerdo entre flujos: el alta propone no pedirla, y la entrega, mantenerla como prueba para liberar el dinero. *Por defecto:* mantenerla, sin nombrar a una autoridad |
| Sorteo con número aleatorio | No se ofrece. Deja fuera las rifas de 100.000 boletos |
| Reglamento y términos | No abrir el pago en este nivel hasta tener su versión |

**Revisión de abogado:** la respuesta pública «Todavía no tiene autorización de operador», la declaración jurada y el reglamento de este nivel. Términos, política de datos y autorización de datos hoy se aceptan sin poder abrirlos.

### 6.3 De diseño
1. **Burbuja propia:** el sistema la dibuja negra; el flujo de mensajes la propone en Verde Pino («tuyo»), para que no pese igual que «Enviar». *Por defecto:* manda el sistema, negra.
2. **R17 con resultado negativo:** Verde Pino, sin Trébol y sin rojo: «En esta rifa pusiste más de lo que recibiste». *Por defecto:* así.
3. **Franja de tablet de 72 a 88** con el nombre visible, y la **invitación a la app** como tarjeta en Inicio y en Historial y cuenta. Cambian algo ya aprobado. *Por defecto:* así.
4. **R14 en celular:** compradores antes que el mapa. *Por defecto:* así.
5. **Lo que el rifador escribe** («autorizada», «legal», «oficial», «Coljuegos») en una rifa del primer nivel. Hoy nada lo frena, y la regla 5 de D8 bis se incumpliría por ahí. *Por defecto:* avisar sin impedir en mensajes y preguntas; en el video, pedir que lo quite antes de enviarlo.
6. **Botones sin destino** (reportes, descargas, soporte, términos). *Por defecto:* se conectan los que tengan operación; los demás se ven apagados con «Disponible pronto», nunca mudos.

## 7. Fallos de hoy

Existen antes del rediseño. La lista completa, con archivo y línea, está en el anexo. Los marcados con ✔ los comprobé yo en el código o en pantalla; los demás los reportó la auditoría leyendo el código. Ninguno se probó contra la API en vivo: está apagada.

### 7.1 Afirman algo que no es cierto
- ✔ R16: la **declaración bajo juramento viene marcada**, igual que los permisos de fotos. `f6/entrega.tsx:563`
- ✔ R16: fotos y tarjeta del ejemplo aparecen también con la API, y `registrarEntrega` no llega a la API. `f6/entrega.tsx:560`
- ✔ R10: «Leímos tu factura» y «FE-0000» están escritos a mano; el chasis y el motor arrancan en ceros y así se pueden enviar. `f5/r10-evidencias.tsx:176`, `:394`
- ✔ R14: una rifa **sin evidencias** sale con «Premio verificado». `f6/panel-rifa.tsx:624`
- ✔ R14: sin autorización, el mensaje para compartir diría «Rifa autorizada: .», y una rifa con número aleatorio nombra una lotería. `f6/compartir.tsx:27`
- ✔ R28: sin autorización respondería a los compradores «está autorizada con la resolución en trámite». `f7/logica.ts:227`
- ✔ R20: `/videos/nuevo` abre con un video de ejemplo listo para enviar. `f7/video-nuevo.tsx:124`
- ✔ R24 y R25: la foto de la novedad no se envía, y el enlace de invitación al grupo es falso. `f7m/canal.tsx:159`, `f7m/grupo.tsx:19`
- ✔ R16: «Enviar la propuesta» no envía nada. `f6/entrega.tsx:282`
- ✔ R19: la foto del perfil parece subir y se pierde. `f7/perfil.tsx:80`
- R4: puede mostrar un motivo de rechazo que no es. `f4/r4-estado.tsx:59`

### 7.2 Dinero, permisos y datos personales
- ✔ R12: el medio de pago elegido **no llega a la API**, que recibe siempre PSE. `f5/r12-resumen.tsx:95`
- ✔ R18: «Cerrar sesión» solo navega; el repositorio no tiene cómo cerrarla. `f6/historial.tsx:706`
- ✔ R3, solo en ensayo: «Continúa en tu celular» da por hecha la selfie sin la autorización biométrica. `f4/r3-identidad.tsx:308`
- R12: ante cualquier error dice «No se hizo ningún cobro», aunque no lo sepa. `f5/r12-resumen.tsx:98`
- R16: la foto con el ganador se registra aunque se quite el permiso. `f6/entrega.tsx:579`
- R26: al cambiar de rifa, el borrador queda sobre otra pregunta y se puede publicar allí. `f7m/preguntas.tsx:178`

### 7.3 Pantallas que no se pueden usar
- ✔ En celular **no se ven los mensajes** de los chats (R23, R24, grupos), y R27 no tiene conversación ni dónde escribir. `estilos/app.css:133`, `estilos/web.css:1357`
- ✔ En celular **los diálogos se salen** y cortan el botón principal. `estilos/web.css:96`
- ✔ R12, R15, R16, R17 y R18 se cortan en celular; el mapa de R14, en tablet.
- ✔ Crear rifa entre 768 y 1023: el simulador tapa el formulario. Entre 1024 y 1280 el formulario queda cortado. `estilos/web.css:64`, `:545`
- Con la API y sin sesión, el registro no abre. `f4/r2-registro.tsx:593`
- Con la API, las rifas en trámite salen dos veces en Inicio y sus pendientes no salen. `f4/r6-inicio.tsx:103`
- ✔ Con la API, la corrección siempre apunta a la factura. `f5/r10-evidencias.tsx:541`

El rediseño corrige por sí solo casi todo 7.3. Los de 7.1 y 7.2 necesitan cambios de lógica y de API: en la fase B se arreglan junto con su pantalla, y conviene que no lleguen a producción antes.

## 8. Datos de ejemplo que hacen falta

Aditivos en `packages/datos-rifadores`, en la fase B y avisando a la app móvil:
1. **El nivel** en rifa, borrador, rifa pasada y reglas para rifas nuevas, con el estado y la evidencia de cada garantía. Derechos y póliza deben poder **faltar**, no valer cero.
2. **La vida completa de una rifa «Verificada por Clover»:** borrador (5 pasos), en revisión, con observaciones en la prueba de propiedad, aprobada sin publicar, en venta con varios compradores, ventas cerradas, sorteada con ganador, liquidada y pasada. `RF-00142` queda como la de cinco garantías.
3. **Casos límite:** sin ventas, todo vendido, número ganador sin vender, liquidación negativa, pago devuelto, premio con pérdida al 60 %, y una rifa sin el dato de garantías.
4. **Alrededor de esa rifa:** conversación, canal, preguntas (una respondida por la automática), dos videos y su configuración de respuestas.
5. **Entregas y resultados por rifa.** Hoy hay una sola entrega para todas, y la Tracer muestra la de la moto.
6. **Cuentas:** persona natural, verificación sin enviar y Mis rifas vacía.

## 9. Orden propuesto para la fase B

1. **Marco:** cambiar a `@clover/ui-web/estilos.css`, borrar `clover.css`, tema Rifadores, menú en tres anchos, cápsula inferior, cabecera, diálogos, vacíos, errores y cargas. Arregla los diálogos cortados en todas las pantallas a la vez.
2. **Datos de ejemplo** de los dos niveles.
3. **R6 y Mis rifas**, y luego **crear rifa** (R7 a R13).
4. **R14** con piezas para compartir y TR3; después R15, TR2, R16 y R17.
5. **R22 a R26**, y luego R19 a R21, R27 y R28.
6. **Alta** (R1 a R5) y R18.
7. Lista de comprobación marcada, capturas de «después», pruebas en los dos niveles y recuento de componentes propios.

---

## Anexo · Notas por flujo

Lo que cada auditoría dejó escrito, con archivo y línea. **Si algo se contradice, mandan las secciones 2, 5 y 6.**

### A1 · Alta e inicio (R1 a R6, Mis rifas y marco)

#### (a) Pedidos al sistema
1. **`TarjetaRifaPropia`** · R6 y Mis rifas · la `TarjetaRifa` es la del comprador (manda el precio). Aquí mandan recaudo, avance y días que faltan. Tres tamaños: ancha, media y fila.
2. **`CargaArchivo` completo** · R2, R3, R5 (y R10, R11, R16) · hoy no tiene arrastrar y soltar, vista previa, «Cambiar» ni acciones alternas.
3. **`Segmentado` como grupo de opciones** (`radiogroup`, sin elección inicial, con error) · R2 y R5 · el actual es `tablist` y siempre tiene una activa.
4. **`Opcion` en tarjeta** · R2 y otros · título, explicación y tarjeta completa tocable; elegida sin contorno negro.
5. **`ResumenErrores`** · R2 (y crear rifa) · «Revisa 3 datos para seguir», con enlaces y foco.
6. **`ListaPasos`** · R3 · paso bloqueado, con error, listo y abierto; `Pasos` es una línea de tiempo que no se toca.
7. **`MarcoCamara` modo rostro** · R3 · anillo de avance, instrucción por paso y «Cancelar».
8. **`Dialogo` sin salida y que quepa en 390** · sesión reemplazada · hoy `alCerrar` es obligatorio.
9. **`MenuLateral` de rifadores** · marco · acción arriba, contraer, franja de 88 con nombre, versión panel, cupo y ficha verificada.
10. **`BarraPestanas` con contador `null`** («—») y la cápsula de dos pisos (acción y pestañas).
11. **`SelloGarantias` en los dos niveles** · R6 y Mis rifas · más el caso «sin dato», que no pinta nada.
12. **Barra de avance con contraste** · Trébol sobre hundida (`#EEF2F0`) da 2,30:1 y no llega a 3:1. Pido riel con borde o relleno Pino en listas; el porcentaje va siempre escrito.
13. **Rojo Alerta sobre hundida** da 4,16:1: el texto de error debe ir siempre sobre blanco (4,70:1).
14. **Fila de lista con cifra a la izquierda** · reglas de R1. **Segmentos de cupo** (1 de 2) · R6 y menú. **Aviso descartable** · invitación a la app.
15. **Ícono por categoría** · marcador del premio · el sprite tiene 88 íconos y **ninguno es de categoría** (moto, carro, celular…). Mientras tanto, `premio`.

#### (b) Dudas para la directora
1. **No existe una pantalla de ingreso.** «Ingresar» va a `/inicio` y «Ingresar de nuevo» a `/bienvenida`; fuera de ensayo ninguna abre sesión, así que un rifador con cuenta no puede volver a entrar salvo repitiendo el registro. ¿Se diseña (correo o celular, y R2.1)? Por defecto: sí, reutilizando R2.1. Es función nueva, por eso no la incluí.
2. **Campana:** ¿qué abre? No hay lista de notificaciones. Por defecto: quitar el punto hasta que haya un dato y llevarla a Mensajes.
3. **Enlaces sin destino:** términos, política de datos, autorización completa, cómo cuidamos tus datos, reglas completas, descargar y abrir la app. ¿Quién entrega los documentos y las direcciones? Los tres primeros son legales y hoy se aceptan sin poder leerlos.
4. **¿Desde el menú se puede cambiar la cuenta ya registrada?** El texto promete «un código y una certificación nueva» y el código no existe. Por defecto: mostrar la cuenta en uso y dejar el cambio con certificación, sin inventar el código.
5. **Franja de alto corto y nombres cortos** («Rifas», «Banco», «Respuestas»): ¿de acuerdo?
6. **Estado de una rifa aprobada en «Verificada por Clover».** `EstadoRifa` no tiene «Aprobada» y la API la traduce hoy a «En revisión» (`repositorio-api.ts:199`), así que el rifador no sabría que ya puede publicar. Por defecto: estado visible «Aprobada», aditivo.
7. **Reglas de la norma que no es obvio si siguen en «Verificada por Clover»** (propongo un valor por defecto; no las resuelvo):

| Regla | Por defecto | Por qué |
| --- | --- | --- |
| Premio mínimo del 40 % | Sigue, como regla de Clover | Protege al comprador y evita cambiar el simulador; no puede decir «lo pide la ley» |
| Más de 30 días desde que creas la rifa | Sigue | La API ya lo exige; quitarlo cambia el calendario |
| Cupo de 2 al mes | Sigue, sin decir «Lo pone la ley» | Está en R6, menú y crear rifa; el equipo revisa a mano |
| Cierre el día hábil anterior | Sigue | Es dato de la API y no depende del operador |
| Declaración jurada en 5 días hábiles | Preguntar; por defecto no se pide | Es ante la autoridad; sin operador no hay a quién |
| Comisión por adelantado | Preguntar; sin cifra en R1 | Hoy se cobra junto con derechos y póliza, que ya no existen |
| Premio nuevo y con factura | Sigue | Es lo que hace verdad «premio verificado» |
| Mayor de 18 | Sigue siempre | No depende del nivel |

#### (c) Fallos de hoy para la fase B

**Graves**
1. **El registro no abre sin sesión con la API.** El formulario espera `obtenerRifador()`, que pide sesión; fuera de ensayo falla y sale un error de carga en lugar del formulario. `r2-registro.tsx:593-597`. Leído en el código, sin probar en vivo.
2. **Inicio ignora los pendientes de la API.** «Tiene observaciones», «Publícala para empezar a vender» y «Corrige tu verificación» llegan en `inicio.pendientes` y no se pintan. `r6-inicio.tsx:117-142`.
3. **Rifas duplicadas en Inicio con la API.** `rifas_activas` ya trae las que están en revisión, y se suman otra vez desde `listarRifas`. `r6-inicio.tsx:103-111`.
4. **R1 pierde el texto legal de mayores de 18, el logo y el H1 entre 768 y 1023.** `app.css:119-120`. En R2 a R5 se pierden logo y pasos.
5. **R4 rota en celular:** botón y enlaces fuera de la pantalla. `app.css:181-182`, `web.css:299`, `r4-estado.tsx:291`.
6. **Diálogos más anchos que el celular** (sesión, banco y los demás). `web.css:96-98, 436-437`.
7. **R4 muestra un motivo equivocado.** Si el motivo de la API no calza con los cinco textos, dice «El reverso de la cédula quedó cortado». `r4-estado.tsx:59-61`. El backend tiene más motivos (cédula alterada, menor de edad, ya registrada…). Además siempre dice «Falta corregir una foto» (`:260-261`) y «las veces que necesites» (`:295`), aunque `puedeReintentar` sea falso.
8. **En ensayo se salta la autorización biométrica.** «Continúa en tu celular» desde la cédula da por lista la selfie a los 5 s, sin haber autorizado. `r3-identidad.tsx:306-311`.

**Medios**
9. «Guardamos lo que ya hiciste» no es cierto: nada se guarda al salir de R3. `r3-identidad.tsx:826`. Lo mismo con «Tus fotos siguen guardadas en este navegador» (`:753`): viven solo en memoria.
10. «Leímos: …» muestra los datos del registro, no los de la foto; con persona natural la cédula sale vacía. `r3-identidad.tsx:333-334, 395-399`. «Pedir videollamada» no le avisa a la API (`:784`), y las fotos no se envían, solo nombres (`:318-324`, ya en BRECHAS).
11. R5, persona natural: «C.C.» vacío y documento del titular vacío al guardar. `r5-banco.tsx:141, 156`.
12. Cualquier error se cuenta como problema de conexión, aunque la API diga otra cosa: `r2-registro.tsx:284, 668`, `r3-identidad.tsx:326`, `r5-banco.tsx:146`.
13. R2.1 muestra el correo de ejemplo si no hay contacto guardado, también con la API. `r2-registro.tsx:627`.
14. R2.1 se contradice: «Pide un código nuevo en 10:00» mientras «Reenviar código» ya se puede tocar. `r2-registro.tsx:721-724, 787-795`.
15. Mis rifas no muestra borradores (`mis-rifas.tsx:27`). Sin ganador vendido pinta un número con −1 (`:100`).
16. Recortes de R3 a 1440 (`web.css:267, 389, 416, 425`) y del tipo de cuenta en R5 a 768 (`web.css:305`, `f4.css:121-122`).
17. Campana sin acción y punto fijo: `marcos.tsx:409, 446`.
18. `RUTA_TAREA` no conoce R3 ni R4: esas tareas llevan a `/inicio`, y las de R13 con rifa van al panel en vez de a su revisión. `repositorio-api.ts:576-589`. El `aviso` de la API se descarta en `inicioDesdeApi`.

**Menores**
19. Si falla `obtenerVentas`, dice 0 boletos. `r6-inicio.tsx:105-106`.
20. Una rifa con sorteo aleatorio muestra una lotería que no aplica: `r6-inicio.tsx:206`, `mis-rifas.tsx:74`. Una lotería fuera de la lista local tumba la pantalla (`loteria()` lanza error).
21. «sobre la moto» fijo y sin singular: `r6-inicio.tsx:126, 136, 241, 280`.
22. Cifras partidas: `mis-rifas.tsx:85`.
23. El selector del certificado ofrece JPG y PNG, pero solo se acepta PDF. `r2-registro.tsx:464`.
24. En R5 desde el menú, el aviso de «Cuenta guardada» no se va nunca (`r5-banco.tsx:113-117`), y si el error es el tipo o la certificación el foco no va a ninguna parte (`:132`).
25. «18» escrito a mano en R1: `r1-bienvenida.tsx:279, 350`. La invitación a la app no recuerda que se cerró: `marcos.tsx:439`.


#### (d) Datos de ejemplo que hacen falta en `packages/datos-rifadores` (aditivos)
1. **Garantías por rifa** (cuáles cumple y con qué evidencia) y **nivel de las rifas nuevas** en `ReglasRifa`.
2. **Rifa en venta «Verificada por Clover»**, sin `autorizacion`, `poliza` ni `comprobanteDerechos`, y con una línea de tiempo sin Radicada ni Autorizada. Junto a la Moto Yamaha permite ver los dos niveles y «varias rifas activas».
3. **Rifa «Verificada por Clover» aprobada y sin publicar**, para el pendiente «Publicar».
4. **Rifa con observaciones**, en cualquiera de los dos niveles, y **un borrador**.
5. **Una rifa anterior** «Verificada por Clover», para Mis rifas.
6. **Variantes de Inicio:** día sin ventas, contadores en `null` con y sin pendientes, y cuatro rifas activas.
7. **Mis rifas vacía**, **verificación `null`** (R4 sin enviar) y **persona natural** (R3, R4 y R5).
8. Hoy la rifa «En revisión» de `?estado=sin-cupo` está escrita en la pantalla (`r6-inicio.tsx:32-33`): conviene pasarla a los datos.

#### (e) Textos afectados por los dos niveles (lista de trabajo)

| Archivo y línea | Texto o uso de hoy | En «Verificada por Clover» |
| --- | --- | --- |
| `r1-bienvenida.tsx:148` | «Rifas legales.» | «Tu rifa, verificada.» |
| `r1-bienvenida.tsx:153` | «conoce lo que pide la ley en Colombia» | «conoce cómo revisamos cada rifa» |
| `r1-bienvenida.tsx:165, 167` | «Seis reglas…», «Son de la ley de juegos de suerte y azar.» | «Cuatro reglas…», «Son las reglas de Clover.» |
| `r1-bienvenida.tsx:57-66` | Regla 01, derechos del 14 % | No sale |
| `r1-bienvenida.tsx:72` | «El premio vale al menos el 40 % de ese total.» | «…del total de boletos que emites.» (ya no hay regla 01 a la que se refiera) |
| `r1-bienvenida.tsx:85` | «Lo pone la ley.» | Se quita esa frase |
| `r1-bienvenida.tsx:101` | «…tramitar la autorización…» | «Da tiempo para revisar y vender sin afanes.» |
| `r1-bienvenida.tsx:104-108` | Regla 06, póliza | No sale |
| `r1-bienvenida.tsx:186, 229` | «Pagas por adelantado (14 %)» | No sale |
| `r1-bienvenida.tsx:200, 241` | «Además pagas la comisión de Clover y la póliza.» | «Además pagas la comisión de Clover.» |
| `r1-bienvenida.tsx:205-212` | Cierre con derechos y devolución | No sale |
| `r6-inicio.tsx:35` | Estados Radicada y Autorizada | No ocurren; suma «Aprobada» (duda 6) |
| `r6-inicio.tsx:244, 294-296` | `rifa.autorizacion` | Sello «Verificada por Clover» |
| `r6-inicio.tsx:343` | «Repasa las seis reglas» | «Repasa las reglas» |
| `r6-inicio.tsx:401, 455`; `mis-rifas.tsx:129` | «…evidencias y póliza.» | «premio, boletos, sorteo y evidencias.» |
| `mis-rifas.tsx:27, 28, 33` | Radicada y Autorizada | No ocurren; suma «Aprobada» (duda 6) |
| `rutas.ts:8-9` | Rutas de Radicada y Autorizada | Se conservan; suma «Aprobada» |
| `app/layout.tsx:16` | «…tus rifas legales en Clover.» | «…tus rifas en Clover.» (en los dos) |

**Se quedan como están** (cargo, documento o datos personales): «representante legal» y «existencia y representación legal» en `r2-registro.tsx:44, 45, 48, 98, 99, 439, 449, 450, 455, 501`, `r1-bienvenida.tsx:112`, `r3-identidad.tsx:699, 700` y `r4-estado.tsx:45, 46, 143`; «autorizo» y «autorización» de datos en `r2-registro.tsx:117, 544` y `r3-identidad.tsx:52, 549-572, 710`. Los comentarios que nombran a Coljuegos (`sesion-reemplazada.tsx:4`) no se ven en pantalla.

**Fuera de estos archivos:** los textos que arma la API también llegan a estas pantallas y dependen del nivel: `vacio.cuerpo` («…evidencias y póliza») y la tarea «está autorizada. Publícala…» en `backend/app/modulos/rifadores/servicio.py:1082, 1113`.

### A2 · Crear rifa (R7 a R13 y TR1)

#### (a) Pedidos al sistema
1. **`Simulador` rehecho como cuenta** (R7–R12): recibe las filas ya calculadas por `simular()`, el selector, «Te quedan», el premio, «Ganas» o «Pierdes» y «Hoy pagas». El actual calcula solo y usa otra redondeada (`Math.round` contra `Math.floor` de `simular()`).
2. **`BarraPasos` ampliada** (marco): N pasos variables (5 o 6), nombres, hechos con enlace, guardado, versión completa y compacta. Hoy solo recibe actual, total y título.
3. **Dock de pisos** (marco, R10 corrección, R12, R13): resumen sólido, acción y pestañas en una cápsula; se reduce con el teclado abierto.
4. **Hoja lateral** (cuenta en 768–1023, «Qué no se puede rifar», vista de compradores): `HojaInferior` solo sale de abajo.
5. **Galería de fotos que se ordena** (R7): portada, quitar, subiendo, mover con botones y teclado.
6. **`CargaArchivo` ampliado** (R7, R10, R11): arrastrar, avance en %, «Ver», «Cambiar», «Cancelar». Hoy solo elige y elimina.
7. **Lista que se abre en su sitio** (R10, R12): fila con estado y contenido plegado.
8. **`Opcion` en tarjeta** (R8, R9, R11, R12): dato grande a la derecha y motivo cuando está apagada pero se puede tocar.
9. **`Calendario`** (R9): dos meses, mes controlado y aviso al tocar un día apagado.
10. **`Numero` con cifras marcadas** (R9): el ejemplo 5**427** → 0**427**.
11. **`Entrada` grande para dinero** (R8) y **campo de fecha** DD/MM/AAAA (R11).
12. **Bloque de cifra** Pino, Menta o Negro (R12, R13).
13. **`Pasos` con «resuelto»** (R13): hoy tiene hecho, actual, observación y pendiente.
14. **`Garantias` y `SelloGarantias` en dos niveles** (R13): estado por garantía, «Verificada por Clover» y nunca una cuenta. Hoy `SelloGarantias` trae «5/5» por defecto.

#### (b) Dudas para la directora

Reglas de hoy que vienen de la norma: ¿siguen en «Verificada por Clover»?
1. **Premio mínimo del 40 %.** Por defecto: sigue, como «Regla de Clover»; protege al comprador y ya está en las cuentas.
2. **30 días antes del sorteo.** Por defecto: sigue, contado desde el envío a revisión; da tiempo a la revisión manual. El número debería ser un parámetro por nivel.
3. **Cierre el día hábil anterior.** Por defecto: sigue; la fecha la da la API y no se dice «ley».
4. **Cupo de 2 al mes.** Por defecto: sigue; limita la carga de la revisión manual.
5. **Comisión por adelantado.** Por defecto: sigue ($ 6.400.000), como dice el encargo. Conviene confirmarlo: sin derechos ni póliza es el único cobro antes de vender.
6. **Devolución si Clover no aprueba.** Por defecto: se devuelve toda la comisión (hoy es un supuesto que incluye los derechos).
7. **Reglamento y términos.** ¿Hay versión para este nivel? Sin ella, la casilla 2 haría aceptar cláusulas que no aplican. Por defecto: no abrir el pago en este nivel hasta tenerla. Los enlaces hoy no abren nada.
8. **Boleto ganador sin vender.** Hoy la nueva fecha la da la autoridad. Por defecto: la fija Clover con el rifador; falta la regla.

Otras
9. **¿Cuándo se sabe el nivel de un borrador?** Hace falta desde el paso 1, porque define 5 o 6 pasos. Por defecto: llega en las reglas para rifas nuevas y queda fijo en el borrador al crearlo.
10. **Costo del sorteo aleatorio.** R9 promete que «se suma a los pagos previos del resumen», pero ni `simular()` ni R12 lo suman. Hoy no se ve porque no hay valor. Por defecto: no publicarlo hasta que entre en la cuenta.
11. **Ayudas de evidencias por categoría.** Hoy dicen «la moto». Por defecto: texto neutro («en el premio») hasta que la API entregue el texto.
12. **Pestañas en celular durante el asistente.** Resumen + botón + pestañas suman unos 168 px. Por defecto: se quedan, según Común 2.4, y se esconden con el teclado.

#### (c) Fallos de hoy para la fase B

Graves
1. **Asistente inutilizable de 768 a 1023:** `.w-crear__sim` conserva `grid-column: 3` cuando la rejilla pasa a una columna. `estilos/web.css:64` y `estilos/app.css:112–114`.
2. **Formulario cortado de 1024 a 1280 (visto a 1024, 1200 y 1280):** `.w5-form` mide 640 fijos. `estilos/web.css:545` y `estilos/app.css:97`. `.w5-escenarios` también (`web.css:675`).
3. **La API siempre recibe PSE:** `pagarYEnviar(guardado.id)` no pasa el medio y el repositorio usa `'pse'` por defecto; el comprobante muestra el que se eligió. `r12-resumen.tsx:95`, `repositorio-api.ts:1211`. Los nombres visibles no sirven como código: hay que traducirlos.
4. **Lectura de factura inventada, también con la API:** `r10-evidencias.tsx:389–474`. «Coincide» sale siempre. Debe depender de una lectura real.
5. **La corrección siempre apunta a la factura:** la API nunca marca «Por corregir» (`repositorio-api.ts:404`), así que `r10-evidencias.tsx:541` cae en `'factura'`. El motivo está escrito a mano en `r10-evidencias.tsx:586` y `r13-revision.tsx:152–155`; la nota del hito existe y no se usa ahí. Si observan la propiedad, el rifador corrige otra cosa.
6. **Chasis falso:** al subir el serial sin escribirlo se envían `00000000000000000` y `0000000000`. `r10-evidencias.tsx:176–177` y `201`. Tampoco se valida que sean 17.
7. **«No se hizo ningún cobro» sin saberlo:** cualquier error, también de red después de cobrar, muestra ese texto. `r12-resumen.tsx:98–101`.
8. **R13 de una rifa ya en venta** muestra «Con observaciones» y «Corregir» si alguna vez las tuvo. `linea.ts:36–38`.

Medios
9. «Guardar y salir» dice «Guardamos tu borrador» aunque falle. `asistente-pasos.tsx:100–104`.
10. R8 deja seguir sin cantidad de boletos. `r8-numeros.tsx:120–127`.
11. R12 deja pagar con fotos, sorteo o evidencias incompletas: solo mira casillas, cupo y 40 %. `r12-resumen.tsx:113`. La API ya entrega `faltantes` y `puede_pagar`.
12. Reenviar corrección no maneja el error y el botón queda apagado. `r10-evidencias.tsx:544–550`. Solo permite una prueba observada.
13. «Arrastra el archivo aquí» no recibe archivos en la póliza propia. `r11-poliza.tsx:304–311`.
14. Aseguradora y vigencia de la póliza propia no se guardan: se pierden al recargar. `r11-poliza.tsx:327` y `376`, `ejemplo.ts:93–100`.
15. Botones que no hacen nada: «Corregir un dato» (`r10-evidencias.tsx:469`), «Ver» de un archivo ya guardado (`:375`), «Ver condiciones» (`r11-poliza.tsx:216`), reglamento y términos (`r12-resumen.tsx:268–272`), «Ver la resolución» (`r13-revision.tsx:167`).
16. Diálogos que se salen a 390: `estilos/web.css:97` con el ancho fijo de `dialogo.tsx`.
17. Contenido fijo que se corta en celular: `.w5-corr__contenido` (`web.css:764`, también a 768) y `.w5-exito` (`web.css:691`).
18. El paso más avanzado no se puede volver a abrir desde el avance: `p.n < alcanzado`. `asistente-pasos.tsx:167`.
19. R13 recalcula lo pagado con los porcentajes de hoy en vez de leer el monto (la API lo trae en `pago_previo.monto`). `r13-revision.tsx:210–213`; igual en R12 enviado, `r12-resumen.tsx:518–521`.
20. R13 con número aleatorio nombra una lotería. `r13-revision.tsx:280`.

Menores
21. «S.A.S..» con doble punto: `r7-premio.tsx:453`, `r12-resumen.tsx:253` y `262`.
22. Radios sin flechas de teclado en R9, R11 y R12 (R8 sí las tiene).
23. `role="listitem"` sobre un `<button>` le quita el rol de botón. `r10-evidencias.tsx:289–292`.
24. El calendario apunta a `r9-explica`, que no existe sin lotería elegida. `r9-sorteo.tsx:591` y `597`.

#### (d) Datos de ejemplo que hacen falta en `packages/datos-rifadores`
1. **Nivel por rifa y por borrador**, con sus garantías y el estado de cada una. Los porcentajes de derechos y póliza deben poder **faltar**: con 0 las cuentas cuadran, pero la interfaz no distingue «cuesta cero» de «no aplica».
2. Borrador Verificada, moto MT-03, 5 pasos, en el paso 2.
3. Borrador Verificada que venía de 6 pasos, con póliza cargada y `paso: 5` (prueba la traducción).
4. Rifa Verificada **En revisión**.
5. Rifa Verificada **Con observaciones en la prueba de propiedad**, con nota propia (prueba el fallo 5).
6. Rifa Verificada **Aprobada por Clover**, sin publicar. Hace falta un estado o hito nuevo: hoy solo existe «Autorizada».
7. Rifa Verificada **En venta**, junto a RF-00142 (Cinco), para ver los dos niveles en la misma lista.
8. Un caso con pérdida al 60 % (premio de $ 40.000.000) y reglas con gastos y timbre.
9. `?estado=` nuevos: `R7 vacio`, `R7 errores`, `R8 perdida`, `R12 rechazado`, `R12 sin-cupo`, `R12 faltan`, `R13 en-revision`, `R13 radicada`, `R13 aprobada`.

#### (e) Textos afectados por el nivel (lista de trabajo de la fase B)

Salen de `grep` sobre `src/locales/f5/` (sin pruebas ni comentarios).

| Archivo y línea | Texto | En «Verificada» |
| --- | --- | --- |
| `asistente-pasos.tsx:24` | Paso «Póliza» | No existe; los pasos dependen del nivel |
| `asistente-pasos.tsx:198` | «Paso N de 6» | «de 5» (sale de la lista) |
| `comun.tsx:29` | «Regla legal» | No aparece; «Regla de Clover» si aplica |
| `comun.tsx:104` | Cierre el día hábil anterior | Igual, sin origen «ley» (duda 3) |
| `simulador.tsx:70–71, 79, 91, 95` | Gastos y timbre | No aparecen |
| `simulador.tsx:132, 136, 172` | Ajuste y devolución de derechos | Solo comisión |
| `simulador.tsx:287` | Origen del 40 % | «Regla de Clover» (duda 1) |
| `simulador.tsx:339, 367, 370, 376` | Derechos y póliza | No aparecen |
| `simulador.tsx:382` | «Derechos y comisión se ajustan…» | «La comisión se ajusta a lo que vendas al cerrar.» |
| `r7-premio.tsx:579` | «…y calculamos la póliza» | Texto nuevo en R7 |
| `r9-sorteo.tsx:61, 442` | Radicar la solicitud, radicación | «enviar la rifa a revisión», «revisión» |
| `r9-sorteo.tsx:255` | Operador y autoridad aprueban el generador | Texto nuevo en R9 |
| `r9-sorteo.tsx:406` | «la autoridad apruebe la rifa» | «Clover apruebe la rifa» |
| `r9-sorteo.tsx:485` | «enlace oficial» | «enlace del resultado» |
| `r9-sorteo.tsx:503, 509, 675, 708, 784` | Hora autorizada, autorización, autoridad | No se ven (aleatorio apagado) |
| `r9-sorteo.tsx:537` | «pedir a la autoridad una nueva fecha» | «hay que fijar una nueva fecha» (duda 8) |
| `r9-sorteo.tsx:758` | «rifa autorizada» | «rifa aprobada» |
| `r11-poliza.tsx` completo | Todo el paso | No existe |
| `r12-resumen.tsx:172, 193–202` | Derechos y póliza | No aparecen |
| `r12-resumen.tsx:217–218, 221` | Ajuste y devolución | Textos nuevos en R12 (duda 6) |
| `r12-resumen.tsx:429–430` | Autoridad, operador | «el sorteo se reprograma y Clover te avisa la nueva fecha» |
| `r12-resumen.tsx:453–467` | Fila Póliza | No aparece |
| `r12-resumen.tsx:522, 543, 550` | Comprobante de derechos, «la póliza», ícono | Comprobante de la comisión, texto nuevo, recibo |
| `r13-revision.tsx:40–44` | Etiqueta «Autorizada» | «Aprobada por Clover» |
| `r13-revision.tsx:85–98` | Sello de cinco | «Verificada por Clover» y detalle con estado real |
| `r13-revision.tsx:124, 304–305` | Comprobante de derechos | Comprobante de la comisión |
| `r13-revision.tsx:159–168` | Resolución y operador | «Clover aprobó tu rifa. Ya puedes publicarla.» |
| `r13-revision.tsx:174–177` | Radicada | No existe |
| `r13-revision.tsx:183` | «…la póliza y tu pago» | Texto nuevo en R13 |
| `linea.ts:18, 27–28, 82–83, 92–93, 97` | Radicada, Autorizada, resolución | «Aprobada por Clover» |

Fuera de `f5/`, pero se ven en este flujo: `f7/asistente.tsx:35–36` (el panel del asistente también tiene los 6 pasos escritos a mano) y `:146` (guion de video que afirma autorización y póliza); `packages/datos-rifadores/src/validaciones.ts:63` («en validación con el operador»); `tipos.ts:186` (falta el estado «Aprobada por Clover»).

### A3 · Vender (R14, piezas para compartir, TR3 y R18)

#### (a) Pedidos al sistema
1. **`BloquesNumeros`** (R14, R15 y selector de compradores): lista de rangos con barra Pino sobre Menta, tramo Amarillo y «Completo», con niveles. `MapaNumeros` no alcanza: llega a 1.000, recibe todos los estados y pinta cada celda.
2. **`Numero` y `CuadriculaNumeros`, modo consulta**: hoy un vendido queda `aria-disabled` y no se puede tocar; el rifador consulta vendidos.
3. **`Numero`: estado «no vendido»** (falta en el tipo), reloj en «reservado», y nombre «Disponible» en lugar de «libre».
4. **`CuadriculaNumeros`: 5 o 10 columnas** según el ancho del contenedor, estado de carga y cinco cifras.
5. **`LeyendaNumeros`: conteos** y lista de estados según el momento.
6. **`Progreso`**: tono sobre bloque oscuro y etiqueta libre (hoy siempre «% vendido»).
7. **`PanelLateral`** (comprador, compartir, comprobantes, detalle R18): sólido, con velo, foco y paso automático a `HojaInferior` bajo 768. `Dialogo` es centrado.
8. **`Menu`** (Más opciones): flechas, Escape, grupos e íconos; hoja en celular. El de hoy no responde a flechas.
9. **`CampoCopiar`** (R14, TR2, TR3): valor de solo lectura, «Copiar», confirmación y fallo.
10. **`PiezaCompartir`** (R14; sirve a Clover): vista reducida y exportación a 1080 × 1920 y 1080 × 1350.
11. **`Garantias`: estado «todavía no aplica»**. Hoy solo «listo» y «pendiente», y «pendiente» suena a trámite en curso.
12. **`SelloGarantias`: variante «Verificada por Clover»**, sin cuenta. Hoy su texto es «5/5».
13. **`CargaArchivo`: arrastrar y soltar** desde 768.

#### (b) Dudas para la directora
1. **Nombre del estado entre revisión y venta en el nivel nuevo.** `EstadoRifa` tiene «Radicada» y «Autorizada». Por defecto: saltar «Radicada» y mostrar «Aprobada por Clover», porque es lo que pasó.
2. **Descargar la historia y la publicación.** Hoy el botón no hace nada y el QR es un marcador. ¿Se genera la imagen en el navegador en la fase B? Por defecto: sí; si no, el botón no se muestra.
3. **Acciones que no llevan a ninguna parte** (lista en c). Por defecto: conservarlas en el diseño y conectar las que tengan destino; las demás, deshabilitadas con «Disponible pronto», nunca mudas. ¿De acuerdo?
4. **Evidencia de las dos garantías nuevas.** ¿El rifador podrá ver qué revisó Clover y cuándo? Hace falta fecha y evidencia en la API. Por defecto: solo el texto, sin «Ver los comprobantes».
5. **Compradores antes que el mapa en celular.** Lo propongo por uso diario; cambia el orden actual.
6. **Reglas de la norma que se ven en este flujo, en el nivel «Verificada por Clover»:**
   - *Cierre el día hábil anterior al sorteo.* Por defecto: se conserva; protege el sorteo y la fecha ya la da la API.
   - *Reserva de 10 minutos.* Por defecto: se conserva; es regla de producto útil en los dos niveles.
   - *Entrega a tiempo = 30 días después del sorteo.* Por defecto: se conserva para que la reputación sea comparable.
   - *Reprogramar «con el operador» si el ganador no se vendió* (`comunes.tsx:130`, se ve en R15). Sin operador, la frase es falsa. Por defecto: «Clover reprograma el sorteo y te avisa la nueva fecha», **si** esa es la regla; confirmarlo.
   - *Premio mínimo 40 %, 30 días desde la solicitud, cupo de 2 al mes, declaración jurada y comisión por adelantado:* no se ven en mis pantallas; las anotan sus flujos.

#### (c) Fallos de hoy para corregir en la fase B

*Afirman algo que no es cierto (primero)*
1. **La rifa sin evidencias sale con «Premio verificado».** `panel-rifa.tsx:624` usa `every` sobre una lista vacía, que da verdadero. Se ve en la Tracer (`evidencias: []`).
2. **La rifa con número aleatorio se comparte con una lotería que no tiene.** `compartir.tsx:27`, `:121-122` y `:126` usan `rifa.loteria` sin mirar `tipoSorteo`: el mensaje y la pieza de la Tracer dirían «Lotería de Medellín». `nombreSorteo` ya lo resuelve.
3. **Sin autorización, las piezas dicen «Rifa autorizada: .» y «Autorizada · ».** `compartir.tsx:28` y `:146`.
4. **«Derechos pagados» muestra un valor calculado**, no el pagado. `panel-rifa.tsx:623` y `:671`.
5. **Pólizas y resoluciones se cuentan suponiendo una por rifa.** `historial.tsx:451`.

*El estado real de la rifa no manda*
6. **`enVenta` sale de `?estado=`, no de `rifa.estado`.** `panel-rifa.tsx:227-229`. La Tracer, con «Ventas cerradas», muestra «Cierre de ventas en 66 días», «Compartir» y las piezas; también pasaría con «Sorteada» o «Liquidada» de la API.
7. **Enlaces que dependen del parámetro de revisión:** `panel-rifa.tsx:333` (`/sorteo?estado=cerradas`) e `historial.tsx:387` (`?estado=lectura`).
8. **Celular sin salida con ventas cerradas o liquidada:** no hay «Ver el sorteo» ni los tres accesos. `panel-rifa.tsx:466-474`; la cabecera se oculta en `:354`.
9. **«Sin conexión» nunca aparece de verdad:** el fallo de la actualización se descarta. `panel-rifa.tsx:212`.
10. **Un tramo que falla se pinta «Disponible».** `mapa-numeros.tsx:81` y `:297`.
11. **Con la API, 10.000 y 100.000 boletos traen 100 bloques** (`backend/app/modulos/boletos/servicio.py:306`) y el panel pintaría 100 filas. Lo leí en el código; no lo probé con la API.

*Recortes*
12. Mapa a 768: `web.css:849` (288 px fijos), `:866`, `:872` (`nowrap`), `:873`. «Disponibles» fuera de la tarjeta en la Tracer: `web.css:828`.
13. R18 bajo 1200: `web.css:1031` (432 px fijos), `:1029`, `:1032`, `:1126`.
14. Etiqueta fuera del margen en `R14-cerradas-390.png`.

*Botones y filas sin acción*
15. `panel-rifa.tsx:715` ficha pública, `:718` reporte PDF, `:811` descargar comprobante; `compartir.tsx:253` descargar pieza.
16. `historial.tsx:379` y `:433` descargar, `:624` ver todos los casos, `:643` escribir a Soporte, `:683-684` notificaciones, términos y datos personales; `:482-529` cuatro tarjetas con flecha que no son botones.
17. **Los documentos no se suben:** solo se guarda el nombre (`historial.tsx:452`), sin revisar tipo ni tamaño, y todas las filas usan la misma entrada, sin saber qué documento es (`:453`).
18. **«Cerrar sesión» solo cambia de pantalla** (`historial.tsx:706`); no encontré ningún método que cierre la sesión en el repositorio. Revisar por seguridad.

*Menores*
19. Si copiar falla no se avisa: `panel-rifa.tsx:251` y `:254`.
20. «Ver los 412 compradores» muestra como máximo 20 (`panel-rifa.tsx:87` pide 20; `:538` corta en 25).
21. Datos escritos a mano: 30 días (`historial.tsx:167`, existe `reglas.plazoEntregaDias`), 10 MB (`:568`), horario (`:648`).
22. «1 días» en la cuenta regresiva: `panel-rifa.tsx:166`.
23. Ejemplo contradictorio: cerradas dice 640 vendidos y «Vendiste 900»; lectura dice 900 y los bloques suman 640.
24. «Ventas cerradas» ya muestra al ganador antes de «Ver el sorteo».

#### (d) Datos de ejemplo que hacen falta en `packages/datos-rifadores`
1. **Tipo:** en `Rifa`, un dato de garantías entregado por la API: cada una de las cinco con estado (cumplida o todavía no aplica) y evidencia opcional. También en `RifaPasada`.
2. **Rifa nueva «Verificada por Clover», En venta**, 1.000 boletos, rifador y premio verificados, sin autorización, póliza ni comprobante, con ventas recientes. `RF-00142` queda como el caso de cinco garantías.
3. **La misma en «Ventas cerradas»** y una **en el historial**, para ver R18 con los dos niveles conviviendo.
4. **Una rifa con cero ventas** y **una con todo vendido**.
5. **`RF-00150` con ventas recientes** (el resumen dice 18.904 compradores y la lista llega vacía) y **`RF-00231` con evidencias aprobadas**.
6. **Resultado y bloques coherentes** para cerradas y lectura.

#### (e) Textos afectados por los dos niveles (lista de trabajo)

| Archivo y línea | Hoy | Verificada por Clover |
| --- | --- | --- |
| `comunes.tsx:60` | «Datos legales de la rifa» (lector) | «Datos de la rifa» |
| `comunes.tsx:75-78` | número de autorización | «Verificada por Clover» |
| `comunes.tsx:130` | «se reprograma con el operador» | por definir (duda 6) |
| `panel-rifa.tsx:278` | `rifa.estado` («Autorizada», «Radicada») | por definir (duda 1) |
| `panel-rifa.tsx:435`, `:1019` | «El texto legal no se puede quitar.» | «La línea de juego responsable no se puede quitar.» |
| `panel-rifa.tsx:622`, `:644-662` | «Autorizada · …», «Autorizada el…» | «Esta rifa no tiene todavía autorización de operador» |
| `panel-rifa.tsx:663-668` | «Póliza vigente» | «Esta rifa no tiene todavía póliza» |
| `panel-rifa.tsx:623-625`, `:669-673` | «Derechos pagados» | «Esta rifa no tiene todavía derechos pagados» |
| `panel-rifa.tsx:793` | comprobantes de los tres | no se ofrece (duda 4) |
| `panel-rifa.tsx:899-903` | número de autorización (celular) | «Verificada por Clover» |
| `compartir.tsx:28` | «Rifa autorizada: …» | «Rifa verificada por Clover: revisamos al rifador y el premio.» |
| `compartir.tsx:145-146` | ícono y «Autorizada · …» | insignia y «Verificada por Clover» |
| `historial.tsx:450-451`, `:484-493` | Pólizas | cuenta real, o frase única |
| `historial.tsx:499-508` | Resoluciones de autorización | cuenta real, o frase única |

- **No cambian** (comentarios o nombres internos): `panel-rifa.tsx:9`, `:47`, `:356`; `mapa.ts:61`, `:66`; `comunes.tsx:4`, `:6`, `:57-58`; `sello.tsx:5`, `:19`, `:78`; `compartir.tsx:188` (clase). `datos-locales.ts:21` es de R15.
- **Llegan como dato:** nombres de documentos con «Res.», «Póliza» o «Derechos» en `listarDocumentos`, y notas de `rifa.linea` («Radicada ante el operador»). La API no debe enviarlos en este nivel.
- **Pruebas:** `f6.test.tsx:566`, `:567` y `:663` buscan el grupo «Datos legales de la rifa»; `:377` y `:384` esperan una póliza; `:452` espera «con el operador» (R15). Falta repetir R14, piezas y R18 en el nivel nuevo, con una prueba que busque las palabras prohibidas en la pantalla y en el mensaje.

### A4 · Cerrar (R15, TR2, R16 y R17)

#### (a) Pedidos al sistema
1. `BloqueProtagonista` (R15, TR2, R16, R17): color por papel, rótulo, cifra monumental que baja de escala sin partirse, línea de apoyo, Patrón Giro opcional, Giro de 12° una vez y ranura de avance. No hay ninguno; `Cifra` es una celda del panel.
2. `CuentaDetallada` (R17; sirve a R8 y R12): filas con signo, subtotal, total y detalle a un toque. `Resumen` solo tiene etiqueta y valor.
3. Estado «No vendido» en `Numero`, `LeyendaNumeros` y `MapaNumeros` (R15, R14): hoy no existe. También 5 cifras legibles y mapas de más de 1.000 números, que es su tope declarado.
4. `CifrasPremio` (R15, TR2): número con las cifras que cuentan resaltadas y su lectura accesible, con y sin serie.
5. `DatosRifa` (R14 a R17): franja de sorteo, lotería, precio y boletos que muestre autorización **o** «Verificada por Clover» según la rifa, también en celular.
6. `CargaArchivo` con vista previa de imagen, arrastrar y soltar, y «Toma la foto con tu celular» con QR (R16).
7. `Firma` (R16): trazo, quién y cuándo, en una columna en celular.
8. `CuadroEnVivo` (TR2) e ícono oficial «en vivo». El `Video` actual está armado para comprar.
9. `Pasos` con texto de estado para lector («Hecho», «En curso», «Pendiente»).

#### (b) Dudas para la directora
1. **R17 negativo:** propongo Verde Pino en lugar de Trébol cuando el resultado final es menor que cero. Es una excepción a «R17 en Trébol»; ¿va?
2. **Premio no entregado:** si el número ganador no se vendió, ¿la liquidación resta el valor del premio? Hoy `netoPremio` lo resta siempre. Por defecto: no mostrar «Al final te quedó» hasta que haya ganador.
3. **R16 en celular por tareas:** hoy nada se guarda hasta registrar. Si la persona cierra a la mitad, pierde todo. Hace falta un borrador en la API. Por defecto: guardar en el dispositivo los datos y avisar que los archivos no se guardan.
4. **¿Quién recibe la notificación de «Clover pide corregir el acta»?** La API no trae ese estado de entrega; sin él, un acta mal hecha no tiene salida.
5. **Reglas de la norma en el nivel V** (no las resuelvo; propongo la opción por defecto):
   - *Comisión por adelantado sobre lo emitido.* Por defecto, se mantiene: es de Clover, no de la norma, y ya está en la cuenta. Conviene revisarla, porque en V es lo único que el rifador paga antes de vender.
   - *Entregar en 30 días.* Por defecto, se mantiene como compromiso con quien ganó, dicho como regla de Clover.
   - *Declaración jurada y sus 5 días hábiles.* Por defecto, se mantiene: es la prueba que Clover usa para liberar el dinero. El texto necesita abogado.
   - *12 meses para reclamar.* Está marcado `origen: 'ley'`. Por defecto, se muestra solo si la API lo entrega para esa rifa.
   - *Cierre el día hábil anterior.* Por defecto, se mantiene: da tiempo de sellar la lista. Cambia la razón, no la hora.
   - *Número ganador sin vender.* Sin operador, ¿quién decide la nueva fecha? Por defecto, la fija el equipo de Clover y avisa.
   - *Premio mínimo del 40 %, 30 días desde la solicitud y cupo de 2 al mes.* No se ven en estas pantallas; por defecto, lo que decidan los flujos de crear rifa.
6. **Número aleatorio en V:** confirmo por defecto que no se ofrece. Eso deja fuera las rifas de 100.000 en este nivel.
7. **«Representante legal» en la casilla de la declaración:** si quien vende es persona natural, ¿firma «en nombre propio»? Hoy siempre dice representante legal.

#### (c) Fallos de hoy para corregir en la fase B

Graves (afirman algo falso, o afectan dinero, permisos o privacidad)
1. `entrega.tsx:563` — la declaración **bajo juramento viene marcada**. También los permisos de fotos y de publicación (`:558`, `:559`).
2. `entrega.tsx:579` — si se desmarca el permiso de fotos, la foto con el ganador se oculta pero **se registra igual** en el acta. El permiso de publicar tampoco se envía, y al validar el interruptor aparece encendido siempre (`:700`).
3. `entrega.tsx:83` — la pantalla no lee `entrega.estado`: siempre abre «en curso», aunque la entrega esté validada. Al recargar se pierde lo registrado.
4. `entrega.tsx:560-562`, `:519`, `:596`, `:635-636`, `:662`, `:714` — fotos, PDF, serial, firmas y horas del ejemplo salen **también con la API**, sin la guarda `origen === 'ejemplo'`. Además `obtenerEntrega` no está en `OPERACIONES_API`, así que con la API la entrega completa es la de la moto de ejemplo, sea cual sea la rifa.
5. `entrega.tsx:577-585` — sin manejo de error: si `registrarEntrega` falla, el botón queda apagado sin mensaje. Solo se envían los nombres; los archivos no se suben (`subirArchivo` ya existe).
6. `entrega.tsx:282` — «Enviar la propuesta» no llama al repositorio: dice «Enviaste la propuesta» y no se envió nada.
7. `sorteo.tsx:101` y `:164-166` — sin resultado, la pantalla dice «Ventas cerradas» y marca como hechas «Lista enviada a Clover» y «Lista enviada al operador», aunque la rifa siga en venta.
8. `sorteo.tsx:225` y `:227` — la cuenta regresiva usa una hora fija del ejemplo (20:12) también con la API, y siempre dice «Hoy».
9. `liquidacion.tsx:115` — la póliza se calcula por descarte (`adelanto − derechos − comisión`): cualquier otro cargo aparecería como «póliza». La API ya da `poliza_pagada`, `derechos_pagados` y `comision_pagada`; el mapeo (`repositorio-api.ts:685`) los descarta.
10. `liquidacion.tsx:110` y `:266` — los porcentajes salen de las reglas vigentes, no de los usados al liquidar (`LiquidacionSalida.porcentajes`), y «Porcentajes de ejemplo» se muestra incluso con el dinero ya transferido.

Medios
11. `liquidacion.tsx:55` — sin liquidación dice «Revisa tu conexión».
12. `liquidacion.tsx:81-83` y `:136` — con la forma simple de la API (sin paso `actual`), una liquidación «Aprobado» se muestra «En revisión». Y «Pago devuelto» solo existe por `?estado=devuelto`: ningún dato lo produce.
13. `liquidacion.tsx:342` — «NIT» fijo aunque el titular sea una persona.
14. Botones sin acción: `sorteo.tsx:176` y `:332`, `entrega.tsx:726`, `liquidacion.tsx:180` y `:362`.
15. `RF-00231` (Tracer): «Ir a la entrega del premio» lleva a R16 con datos de la moto MT-03 y sin nombre de ganador (`entrega.tsx:97`), y se ofrece antes de que Clover verifique (`dia-sorteo.tsx:402`), al revés que R15.
16. `dia-sorteo.tsx:565` — «(DUDAS D-22)» a la vista. `f6.test.tsx:632` lo exige: esa prueba se actualiza.
17. TR2 en vivo no se refresca: no pasa sola a «hay ganador». Los cinco puntos son fijos (`dia-sorteo.tsx:291`).
18. `sorteo.tsx:374` — vendido y sin datos del ganador: la columna queda vacía.
19. `sorteo.tsx:478` — si falla el mapa, queda «cargando» sin aviso.
20. `f6.css:25` — en celular desaparecen la franja y el número de autorización en R15, R16 y R17.
21. `entrega.tsx:797` — el recordatorio de la declaración en PDF no aparece si `entrega.declaracion` ya trae valor, y después de registrar no se vuelve a leer. (La condición está en `:697`.)
22. `entrega.tsx:224` acepta fechas que no existen (31/02) y la hora no se valida; TR2 ya lo hace bien (`dia-sorteo.tsx:414`).
23. `datos-locales.ts:20-21` — lista enviada a las 20:05 y 20:12, antes del cierre de las 23:00.
24. `dia-sorteo.tsx:200` — si no se puede copiar, no dice nada.

De anchos: `web.css:97` (diálogo que se sale en 390), `web.css:1009` (cuatro cifras a 768), `web.css:985` y `:996` (fotos y firmas a 390), `web.css:972` (celdas partidas a 390).

#### (d) Datos de ejemplo que hacen falta en `packages/datos-rifadores`
La API debe entregar por rifa el nivel y el estado de cada garantía; hoy `Rifa` solo tiene `autorizacion?`, `poliza` y `comprobanteDerechos`, y la ausencia de número no basta para deducir el nivel.
1. **Rifa V sorteada:** copia de la moto con otro id (por ejemplo `RF-00260`), 1.000 boletos a $ 80.000, 900 vendidos, sin autorización, póliza ni derechos; ganador verificado, entrega «Por coordinar».
2. **Su liquidación V:** ventas 72.000.000, pasarela 2.088.000, derechos 0 y 0, comisión 5.760.000 y 640.000, desembolso 70.552.000, adelanto 6.400.000, en revisión.
3. **Rifa V con el número ganador sin vender.**
4. **Liquidación con resultado negativo:** 5G con los datos de `liquidacion-linea.json` y V con la moto a 390 vendidos.
5. **Entregas por rifa:** una por estado (Por coordinar, Pendiente de validación, Validada), y resultado y entrega propios para `RF-00231`. Hoy hay una sola entrega para todas.
6. **Ganador con identidad pendiente y rechazada**, para verlos sin escribir pruebas.
7. **Pago devuelto** como dato y no como parámetro.

#### Lista de trabajo · textos que cambian con el nivel
Resultado de `grep` en los archivos del flujo, sin nombres de variables, comentarios ni falsos positivos.

| Archivo y línea | Texto | En V |
| --- | --- | --- |
| `comunes.tsx:60` | «Datos legales de la rifa» (nombre accesible) | «Datos de la rifa» |
| `comunes.tsx:75-78` | Número de autorización | «Verificada por Clover» |
| `comunes.tsx:130` | «se reprograma con el operador» | sin operador |
| `sorteo.tsx:166` | «Lista enviada al operador» | se quita el paso |
| `sorteo.tsx:181` | «Clover y el operador reciben» | «Clover recibe» |
| `sorteo.tsx:285`, `:287` | «Resultado oficial» | «Resultado de la Lotería de…» |
| `sorteo.tsx:308`, `:310` | «Evidencia oficial» | «De dónde sale el resultado» |
| `sorteo.tsx:315` | «Captura del resultado oficial» | «Captura del resultado» |
| `sorteo.tsx:321` | «Sitio oficial de la…» | «Página de la…» |
| `sorteo.tsx:381` | «se reprograma con el operador» | sin operador |
| `dia-sorteo.tsx:295` | Autorización en el video | no aplica (TR2 no existe en V) |
| `dia-sorteo.tsx:476`, `:486`, `:521`, `:565` | «la autoridad», «La norma te pide» | no aplica |
| `ejemplo/transparencia.ts:56` | «Boletería reportada a la autoridad» (dato) | no aplica |
| `entrega.tsx:523` | «Rifa · Res. …» | código de la rifa |
| `entrega.tsx:547` | «rifa autorizada con la Res. …» | texto por aprobar con abogado |
| `liquidacion.tsx:88` | «Regla legal» | no aparece |
| `liquidacion.tsx:172` | Fórmula con derechos | sin ese sumando |
| `liquidacion.tsx:210-211`, `:228` | Derechos y póliza en el adelanto; «La póliza… no se devuelve» | se quitan |
| `liquidacion.tsx:247-251` | «Derechos de explotación» y sus tres filas | se quitan |

Se quedan en los dos niveles: «Representante legal» (`entrega.tsx:266`, `:541`, `:647`), que es un cargo, y «autorizó» las fotos (`:613`, `:618`, `:621`), que es un permiso de la persona. Pruebas que fijan textos afectados: `f6.test.tsx:269`, `:310`, `:452`, `:554`, `:566`, `:567`, `:632`, `:662` y `:663`.

### A5 · Mensajes (R22 a R26)

#### (a) Pedidos al sistema
1. `TresColumnas`: tres, dos o una columna por ancho del contenedor, cada una con su desplazamiento. R22 a R25. `MesaPanel` es del panel y no contempla celular.
2. `PanelLateral`: contexto por debajo de tres columnas; hoja inferior en celular. R23, R24, chat de grupo. Hoy solo existe el `PanelDerecho` local.
3. `FilaConversacion`: avatar o ícono, título, segunda línea, vista previa de dos renglones, fecha, no leídos y acciones. R22 y R25. `ElementoLista` no tiene avatar, no leídos ni acciones.
4. `MenuOpciones`: menú accesible con flechas y Escape; hoja en celular. Las cinco pantallas. No hay menú en el sistema.
5. `Avatar`: Esquina Ganadora también en personas, y 48 px. Hoy las personas van redondas; la dirección pide lo contrario.
6. `Burbuja`: propia en Pino; estados enviando, error y leído; autor visible en grupos. El rótulo «Inteligencia artificial» completo: hoy dice «IA».
7. `DatoOculto`: tipo teléfono o enlace, con ícono y texto para lector. Hoy solo «número oculto».
8. `Redactar`: varias líneas, Mayús + Intro, protección de la composición del teclado y ranura para avisos. Hoy es un `input` de una línea.
9. `ContextoChat`: etiqueta de estado, avance, sello de garantías en los dos niveles y variante de 48.
10. `Publicacion`: novedad firmada con foto. R24 y el canal del comprador.
11. `PreguntaRespuesta`: ficha pública con marca de automática. R26 y la ficha de la rifa.
12. `AntesDespues`: comparación para aplicar una sugerencia. R24 y R26, y sirve a R27.
13. `Campo`: contador de caracteres. R24, R25 y R26.
14. `Garantias` y `SelloGarantias`: los dos niveles, con el estado «todavía no». R23, R24 y R26.
15. `Dialogo`: que en menos de 768 sea hoja con los botones fijos, y que nunca supere el ancho visible.

#### (b) Dudas para la directora
1. **Forma en que llega el nivel.** Propuesta por defecto: un campo explícito por rifa y la lista de garantías con su estado; nunca deducirlo de `autorizacion`. Sin eso, R23, R24 y R26 no se pueden construir bien.
2. **Texto sobre autorización en el nivel nuevo.** La respuesta sugerida («Todavía no tiene autorización de operador…») la verá el público. Por defecto se construye así, pero conviene revisión jurídica antes de publicar.
3. **¿El asistente debe avisar si el rifador escribe «autorizada», «legal», «oficial» o «Coljuegos» en una rifa Verificada por Clover?** Hoy no existe. Por defecto: avisar sin impedir, como con «quedan pocos», en R24 y R26. Sin esa revisión, la regla 5 de 8 bis se cumple en los textos de Clover, pero no en lo que publica el rifador.
4. **Borrar una novedad.** El diálogo promete «sí puedes borrarla», pero no hay botón ni operación. Por defecto: quitar esa promesa hasta que exista.
5. **Foto de la novedad y del grupo, y «Quién puede entrar».** Se eligen, pero no se envían. Por defecto: conservar los controles, inactivos y con «Todavía no está disponible», hasta que la API los reciba.
6. **Silenciar, archivar, marcar, desbloquear y ocultar pregunta** solo viven en la pestaña abierta. Por defecto: se conservan y se piden a la API; «Queda registrado» no debería decirse hasta que sea cierto.
7. **Tarjeta de notificaciones.** Hoy nadie la ve sin `?estado=`. Por defecto: mostrarla cuando el navegador aún no ha preguntado y no se haya elegido «Ahora no».
8. **Reglas que vienen de la norma y tocan este flujo.** «Solo mayores de 18 años» en grupos: por defecto sigue en los dos niveles; protege a las personas y ya sale de las reglas. Ganador por lotería («las del premio mayor»): por defecto sigue; es la mecánica del sorteo, sin llamarla «oficial». «Se sortea igual, se vendan o no todos los boletos»: por defecto sigue, pero hay que confirmarlo para este nivel, porque el asistente lo afirma en público. El 40 %, los 30 días, el cupo y los derechos no aparecen en R22 a R26.

#### (c) Fallos de hoy para la fase B
Rutas desde `apps/rifadores-web/`.

**Graves**
1. **En celular no se ven los mensajes** de R23, R24 ni de los grupos. `.w-chat` pasa a `display:block` (`src/estilos/app.css:133`) y el hilo, con `flex:1 1 0` (`src/estilos/web.css:1434`), se queda en su relleno de 32 px.
2. **Diálogos cortados en 390**, con el botón principal fuera: reportar, publicar novedad, crear grupo, invitar, publicar respuesta. `src/estilos/web.css:96-97`: el ancho de 560 agranda la columna de la rejilla y el tope en porcentaje se calcula sobre ella. Afecta a todos los diálogos que usan `locales/dialogo.tsx`.
3. **Una respuesta puede publicarse en otra pregunta.** Cambiar de rifa no limpia el campo ni avisa: `preguntas.tsx:178` y `:73`. El borrador de una queda sobre la primera pregunta de la otra rifa. La confirmación sí muestra a quién va.
4. **Automáticas atribuidas a la persona.** `Pregunta.automatica` existe, pero la pantalla siempre dice «Respondida por ti»: `preguntas.tsx:282`.
5. **Enlace de invitación falso.** `clover.co/g/000000` está escrito a mano (`grupo.tsx:19`), es igual para todos y se copia como si sirviera. Incumple 9.6.
6. **La foto se pierde en silencio.** `canal.tsx:159` envía solo el texto y dice «Publicamos tu novedad.». Igual con la foto y «Tus seguidores» del grupo (`grupos.tsx:132`); después, el chat dice siempre «Con invitación» (`grupo.tsx:116`).
7. **Sorteo aleatorio (TR1) explicado como lotería.** `canal.tsx:69-78`, `comun.tsx:129` y `conversacion.tsx:482` no miran `tipoSorteo`; la idea «Explicar cómo se elige al ganador» publicaría algo falso.

**Medios**
8. Los vacíos de R22 y R25 no se ven por debajo de 1024: `app.css:117`. En R25, además, la bandeja calla: `bandeja.tsx:232`.
9. «Ver grupos» abre un chat y no la lista en celular y tablet: `grupos.tsx:42` y `:55`.
10. El contexto se oculta por debajo de 1280 sin alternativa: `app.css:99`. En grupos se pierde copiar el enlace.
11. Acciones de fila solo con cursor: `f7m.css:17-18`.
12. Cada envío pone la bandeja en carga (`bandeja.tsx:77` y `src/datos/proveedor.tsx`, `useDatos`). En `/mensajes/grupos` se desmonta el chat: `grupos.tsx:34` y `:40`; lo que se esté escribiendo se pierde. En R26 parpadea toda la pantalla: `preguntas.tsx:149`.
13. Si falla la lista de grupos no hay mensaje de error: `grupos.tsx:57-74`.
14. «Desbloquear» no llama a la API: `conversacion.tsx:316` y `:410`. No hay operación en el repositorio.
15. «Haz clic para reintentar» sin nada que tocar: `canal.tsx:170`, `dialogos.tsx:66`, `grupos.tsx:229`.
16. «Lo vieron 0 compradores» es fijo, no un dato: `canal.tsx:215`.
17. La sugerencia copiada cuenta como texto propio: cambiar de pregunta pide descartar algo que nadie escribió. `preguntas.tsx:108`. En cambio, cambiar de pestaña sí borra lo escrito sin avisar: `preguntas.tsx:120-127`.
18. En angosto, el panel de respuesta queda debajo de la lista: `f7m.css:74-76`. El selector de rifa se corta: `preguntas.tsx:168-180`.
19. «Contar cuántos boletos quedan» se ofrece aunque las ventas hayan cerrado: `canal.tsx:67-80`. El campo se llena con texto de IA sin marcarlo: `canal.tsx:122-129`.
20. «Ver en la ficha» lleva al panel del rifador, no a la ficha pública: `preguntas.tsx:297`.

**Menores**
21. Con teléfono y enlace en un mismo mensaje, los rótulos pueden salir cruzados: `comun.tsx:63` reparte por orden de aviso y el enlace siempre va primero.
22. «Compradora» o «Comprador» se adivina por la última letra: `conversacion.tsx:270`.
23. Los boletos del comprador salen de las 100 ventas más recientes: `conversacion.tsx:224`. Uno antiguo puede salir sin boletos o con menos.
24. El primer motivo de reporte viene marcado: `dialogos.tsx:17`.
25. Cifras sin punto de miles (`disponibles`, `vendidos`, `compradores`): `canal.tsx:73`, `:146`, `:150`. Con 18.904 compradores se vería «18904».
26. El dominio del diálogo dibujado está escrito a mano: `notificaciones.tsx:89`. «Ahora no» se guarda y nunca se lee: `:40`.
27. Respondidas vacía no tiene mensaje: `preguntas.tsx:185`. El selector de rifa no cierra con Escape ni al tocar afuera: `preguntas.tsx:440-468`.
28. El ícono de Archivar es «descargar»: `bandeja.tsx:306` y `:346`. No hay ícono de archivar entre los 88.

#### (d) Datos de ejemplo que hacen falta
En `packages/datos-rifadores/src/ejemplo/datos.ts`:
1. **Una rifa Verificada por Clover, En venta**, con el nivel explícito, sin `autorizacion`, `poliza` ni `comprobanteDerechos`, evidencias aprobadas y ventas con varios compradores. No reutilizar RF-00142, que es la de cinco garantías.
2. **Una conversación de esa rifa** donde pregunten «¿La rifa está autorizada?», y otra con respuesta automática en el nivel nuevo.
3. **Su canal**, con una novedad y otro número de compradores, para que 412 no parezca fijo.
4. **Dos preguntas públicas de esa rifa:** una pendiente sobre la autorización y otra respondida con `automatica: true`. Hoy no hay ninguna respondida, y el selector solo tiene una rifa.
5. **Conversaciones sobre una rifa con ventas cerradas y otra sorteada**, para la tabla de estados de la rifa citada.
6. **Sugerencias por referencia:** `sugerenciasAsistente` ignora la conversación y la pregunta (`repositorio-ejemplo.ts:419`); por eso todos los chats agradecen a «Laura» y todas las preguntas reciben la respuesta del SOAT.

#### (e) Textos que cambian por nivel (búsqueda en los archivos del flujo)

| Archivo y línea | Hoy | En «Verificada por Clover» |
| --- | --- | --- |
| `f7m/conversacion.tsx:461-468` | «Autorizada · Res. 0000 de 2026» e ícono `autorizacion` | Sello «Verificada por Clover» y sus dos garantías |
| `f7m/conversacion.tsx:457` y `:469-476` | «Póliza N.º 000000» e ícono `poliza` | No sale; queda en «Ver las garantías» como «todavía no» |
| `f7m/canal.tsx:339-346` | «Autorizada · Res. 0000 de 2026» | Sello «Verificada por Clover» |
| `f7m/conversacion.tsx:455` | Comentario «sello, póliza y sorteo» | Actualizar el comentario |

Las demás coincidencias (`bandeja.tsx:27` y `:185`, `canal.tsx:4`, `grupos.tsx:65` y `:124`) son parte de «compradores» o «seguidores»: no cambian. `f7m.css`: ninguna.

Fuera de mis archivos, pero se ven en este flujo:

| Archivo y línea | Texto | Qué hacer |
| --- | --- | --- |
| `ejemplo/datos.ts:421` | «Sí. Está autorizada con la Res. 0000 de 2026.» | Respuesta según el nivel de la rifa |
| `ejemplo/datos.ts:415` | Tema automático `autorizacion` activo | En el nivel nuevo, contestar con las garantías reales. Coordinar con R28 |
| `locales/f7/logica.ts:226-227` | «La rifa está autorizada con la … y tiene … por $ …»; sin datos rellena con «resolución en trámite» y «póliza» | **Afirmaría una garantía que la rifa no tiene.** En el nivel nuevo, otra respuesta; nunca relleno. Es de R28 |
| `locales/f7/logica.ts:193` | Tema «Autorización y póliza» | Nombre según el nivel. Es de R28 |
| `ejemplo/repositorio-ejemplo.ts:426-428` | Derechos del 14 % y premio del 40 % | Es de R27; que no lo afirme en el nivel nuevo |
| `ejemplo/datos.ts:167-168` y `:213-214` | Números de relleno | Solo en rifas de cinco garantías |

### A6 · Contenido y asistente (R19 a R21, R27 y R28)

#### (a) Pedidos al sistema
- **`BloqueProtagonista`** · R21, R28, enviado de R20 · frase o cifra monumental, detalle, acción o interruptor. `Cifra` no lleva color ni jerarquía.
- **`MarcoVideo`** · R20, R21, R19 · 9:16 con controles en vidrio oscuro y franja fija en los dos niveles. `Video` obliga a llevar precio, compra y acciones del comprador.
- **`PerfilRifador`** · R19 · el perfil real de compradores, con modo inerte. Sin él, la vista previa vuelve a ser una copia que se desactualiza. `Perfil` no trae secciones.
- **`TarjetaAsistente`** · R27 y panel · contenido y acciones con estado «Aplicada». `Burbuja` solo es texto.
- **`PanelLateral` no modal** · panel, R21 en tablet · `Dialogo` y `HojaInferior` son modales.
- **`AntesDespues`** · R20, R27, panel · contenido para `Dialogo`.
- **`ListaRevision`** · R20, R27 · regla, resultado, observación y acción; pendientes primero.
- **`Plegable`** · R20, R27 · reglas y datos ya leídos.
- **`Menu`** · R27, R28 · flechas, Escape y foco de vuelta; el local no los tiene completos.
- **`OpcionGrande`** y **`SelectorPortada`** · R20.
- **`MarcoCamara` modo video** · R20 · hoy solo QR, documento y rostro.
- **`Redactar`** de varias líneas, con archivo adjunto y soltar · R27 y panel.
- **`AreaTexto` con contador** · R19, R20. **`Avatar` 96 editable** · R19. **`Interruptor` grande** · R28. **`Casilla` con contenido** · R28. **`CargaArchivo` con porcentaje** · R20.
- **`SelloGarantias` y `Garantias` en dos niveles** · R19, R20, R21 · hoy el sello dice «Garantías 5/5» **por defecto** (`packages/ui-web/src/rifa/SelloGarantias.tsx:13`) y el detalle cuenta «N de 5». Sin dato no debe afirmar nada.

#### (b) Dudas para la directora
Reglas que vienen de la norma y tocan este flujo:
1. **Premio mínimo del 40 %** en «Verificada por Clover». *Por defecto:* sigue, como «regla de Clover», porque protege al comprador y el simulador ya la usa.
2. **El video se retira al cerrar las ventas.** *Por defecto:* sigue; es del producto.
3. **Comisión por adelantado** ($ 6.400.000 en el ejemplo). *Por defecto:* se muestra solo la comisión, marcada como valor de ejemplo, hasta que el usuario confirme si se cobra y cuándo. Debe quedar igual que en R12.
4. **Textos escritos por el rifador** (descripción, texto del video) que digan «autorizada», «legal», «oficial» o «Coljuegos» en una rifa sin operador. Hoy nada los frena. *Por defecto:* tratarlos como las promesas de ganar, con «Quita “…”. Esta rifa no tiene todavía autorización de operador.» Es una regla nueva; en el perfil, que no es de una rifa, haría falta decidir contra qué nivel se mide.
5. **Franja del video ya publicado.** Si la rifa cambia de nivel, ¿la franja cambia? *Por defecto:* se dibuja al reproducir y sale de la rifa; no se graba en el archivo.

Del producto:
6. **R28 con varias rifas en venta.** Hoy solo se configura la primera. *Por defecto:* selector de rifa en el bloque; el repositorio ya recibe `rifaId`.
7. **«0 pasadas a ti»** está escrito a mano. *Por defecto:* se oculta hasta que la API lo dé.
8. **«Cuándo contesta»** no existe en los datos: se elige, dice «guardamos» y se pierde. *Por defecto:* agregar el campo a la configuración; mientras tanto, mostrar solo «Si no respondo en 10 minutos».
9. **Módulos sin API para rifadores reales.** Videos, asistente y respuestas automáticas responden con el ejemplo: un rifador real vería que Clover contesta por él y que su video se envió, y no es cierto. *Por defecto:* fuera del ejemplo, un estado «Todavía no está disponible». Cambia lo que se construye.
10. **Asistente en celular.** Hoy el botón no existe por debajo de 768. *Por defecto:* se llega por el menú y por crear rifa, a pantalla completa; no se agrega otro ícono a la barra.

#### (c) Fallos de hoy para la fase B
**Se afirma algo que no pasó**
- `locales/f7/video-nuevo.tsx:124-126` · `/videos/nuevo` sin parámetro abre con un video de ejemplo cargado, revisado y listo para enviar. Llevan ahí `locales/f6/panel-rifa.tsx:730`, `locales/f7/asistente-pagina.tsx:126` y `locales/f7/asistente.tsx:719`.
- `packages/datos-rifadores/src/api/repositorio-api.ts` (el objeto `...ejemplo`) · con la API, `obtenerAutomaticas`, `subirVideo`, `retirarVideo` y `preguntarAsistente` salen del ejemplo para cualquier cuenta; solo las listas se limitan a la cuenta sembrada.
- `locales/f7/perfil.tsx:80` y `:91` · la foto nueva no activa «Guardar» ni se envía, y la guardada (`fotoRef`) nunca se muestra. El rifador ve «subir» su foto y la pierde.
- `locales/f7/asistente.tsx:324` · «Usar estos datos» y «Agregar subtítulos» solo marcan «Aplicada»; no llenan nada.
- `locales/f7/asistente.tsx:327-333` · «Deshacer» en la columna dice «Volvimos a la descripción anterior» y no restaura el borrador (el del aviso sí, `:314`).
- `locales/f7/asistente.tsx:382-415`, `:666` y `asistente-pagina.tsx:135`, `:196` · «4 de 7» y «Paso 4 de 6» están escritos a mano; no miran el borrador. También fecha de factura (`:506`, `:917`) y «1 página · 820 KB» para cualquier archivo (`:581`).
- `locales/f7/asistente.tsx:946` · «El guion completo queda en tus notas del video»: no hay notas.
- `locales/f7/automaticas.tsx:122-123`, `:141` · «Cuándo contesta» no se guarda. `:189-192` · el reporte no se envía a ninguna parte.
- `locales/f7/videos.tsx:138-139` · dice «Copiamos el enlace del video.» y copia el título.
- `locales/f7/video-nuevo.tsx:280-286` · la portada propia no se envía.

**Se ven rotas**
- `estilos/web.css:1196` y `:1201` · filas que se encogen (`min-height:0` en un contenedor de alto fijo): causa probable de los solapes de R19, R20, R21 y R28 entre 768 y 1023. Confirmar al corregir.
- `estilos/web.css:1357` (`.w7-r27`, dos columnas con 400 fijos) · no hay regla por debajo de 1024: sin conversación en celular y factura ilegible en tablet.
- `estilos/web.css:96-97` · los diálogos se salen de la pantalla en celular. Es de todos los flujos.
- `estilos/web.css:1468` · «Enviado» mide 560 fijos y se monta sobre las reglas.
- `estilos/web.css:1447` · el desvanecido del panel tapa el primer mensaje.
- `locales/f7/automaticas.tsx:298` · punto doble tras «S.A.S.».

**Lógica y uso**
- `locales/f7/logica.ts:227` · sin autorización responde «está autorizada con la resolución en trámite».
- `locales/f7/logica.ts:229` · la entrega dice «matriculada y con SOAT» para cualquier premio.
- `locales/f7/logica.ts:179` · «Retirado el» y «Rechazado el» usan la fecha de envío.
- `locales/f7/videos.tsx:118-119` · el filtro por rifa está dentro del resumen, pero no cambia sus cifras ni los conteos.
- `locales/f7/videos.tsx:308-310` · el botón de reproducir es un dibujo.
- `locales/f7/video-nuevo.tsx:883` · la grabación sale `.webm` y se salta la revisión de tipo y peso, aunque la regla pide MP4 o MOV. Menos de 15 s o en horizontal se rechaza solo al final.
- `locales/f7/video-nuevo.tsx:280`, `videos.tsx:123`, `automaticas.tsx:138` · sin manejo de error ni «enviando»: si falla, no pasa nada; con doble clic se envía dos veces.
- `locales/f7/asistente.tsx:125` · sin rifas lanza un error; un rifador nuevo no puede usar el asistente, ni en crear rifa.
- `locales/f7/asistente.tsx:288` · «Toca para reintentar» no es un botón. `:636`, `:680`, `:738`, `:752` · copiar no avisa.
- `locales/f7/automaticas.tsx:352` · «Ver conversación» lleva a la bandeja, no a esa conversación (el registro no trae cuál es).
- `locales/f7/comun.tsx:267-309` · el menú no se recorre con flechas ni devuelve el foco.
- `locales/f7/video-nuevo.tsx:712` · dominio escrito a mano.

#### (d) Datos de ejemplo que hacen falta en `packages/datos-rifadores`
- Campo aditivo de garantías por rifa (§2.9), también en `RifaPasada`, para la franja de los videos retirados y las tarjetas de «Pasadas».
- **RF-00142** (moto, en venta) queda con las cinco.
- **Una rifa nueva «En venta» en «Verificada por Clover»** (por ejemplo RF-00158): sin `autorizacion`, `poliza` ni `comprobanteDerechos`, y con línea de estados sin «Radicada» ni «Autorizada».
- **Un borrador** en ese nivel, en Evidencias, para R27 y el panel (5 pasos, 4 de 6 listos).
- **Dos videos** de RF-00158: uno publicado y uno en revisión.
- **Configuración y registro de R28** para RF-00158, con «¿La rifa está autorizada?» y la respuesta nueva. `obtenerAutomaticas` del ejemplo ignora el `rifaId`: hay que corregirlo.
- **Una rifa sin el dato de garantías**, para probar que no se afirma nada.
- Sugerencias de video (`SG-5`) por nivel.

#### (e) Textos afectados por los niveles (lista de trabajo)
Búsqueda pedida sobre `locales/f7/`, `panel-asistente.tsx` y las cinco páginas. Se omiten los falsos positivos («caracteres.», «enlaces.», «promete ganar.»).

| Archivo y línea | Texto o uso | En «Verificada por Clover» |
| --- | --- | --- |
| `locales/f7/asistente.tsx:35-36` | Paso «Póliza» y su ruta | Sin ese paso |
| `locales/f7/asistente.tsx:146` | «La autorización y la póliza están en la ficha.» | «Clover verificó mi identidad y revisó el premio.» |
| `locales/f7/asistente.tsx:408` | «Póliza por $ …: cotízala o sube la tuya» | Sin esa fila |
| `locales/f7/asistente.tsx:454` | «…en derechos, comisión y póliza.» | Solo comisión (duda 3) |
| `locales/f7/asistente.tsx:614` | «Es una regla legal…» | «Es una regla de Clover…» (duda 1) |
| `locales/f7/asistente-pagina.tsx:135` | «Paso 4 de 6» | Total según el nivel |
| `locales/f7/comun.tsx:226-244` | «Autorizada · Res. …» | «Verificada por Clover» |
| `locales/f7/logica.ts:193` | «Autorización y póliza» | «Qué verificó Clover» |
| `locales/f7/logica.ts:226-227` | Respuesta de autorización y póliza | Respuesta nueva de R28 |
| `locales/f7/logica.ts:238` | Reconoce el tema por palabras | Sumar «verificada» |
| `locales/f7/video-nuevo.tsx:300`, `:657`, `:731` | Pasan la autorización | Pasan las garantías de la rifa |
| `locales/f7/video-nuevo.tsx:763` | Tarjeta de reglas, con «Res. 0000 de 2026» de respaldo | Texto nuevo de R20, sin respaldo |
| `locales/f7/video-nuevo.tsx:780` | «Lo que agrega Clover» | Texto nuevo de R20 |
| `locales/f7/videos.tsx:16`, `:27`, `:39`, `:312` | Franja del detalle | Nivel de la rifa |
| `locales/f7/f7.test.tsx:110` | Busca «Autorización y póliza» | Se conserva y se agrega la del nivel nuevo |
| `packages/datos-rifadores/src/ejemplo/datos.ts:401` | «…muestra el número de autorización.» | Texto por nivel |
| `packages/datos-rifadores/src/ejemplo/datos.ts:421` | «Sí. Está autorizada con la Res. 0000 de 2026.» | Se queda en RF-00142; otra para RF-00158 |
| `packages/datos-rifadores/src/ejemplo/repositorio-ejemplo.ts:427-428` | Derechos del 14 % | Respuesta nueva de R27 |

Sin coincidencias en `perfil.tsx`, `automaticas.tsx`, `texto.tsx`, `panel-asistente.tsx` ni en las páginas. `automaticas.tsx` y `panel-asistente.tsx` igual cambian: muestran los textos de `logica.ts` y `asistente.tsx`.
