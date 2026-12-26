# Clover · Panel de administración en código · entrega

App `@clover/panel` en `C:\Users\USUARIO\clover\apps\panel`: Next.js 16.4.6 (App Router), React 19.3.0 y TypeScript 6.0, escritorio a 1440 px, puerto **3103**. Las versiones son las de `docs-ui/VERSIONES.md`. Usa los estilos e íconos de `@clover/ui-web`. Fuente de verdad: `diseno/panel/` (fragmentos `fuente/*.html` y capturas `vista/*.png`).

## Rediseño 2026 (24/12/2026)

Todas las pantallas del panel pasaron al diseño «Editorial Luminosa & Audaz» aprobado. Lo que sigue de este archivo describe
las reglas y los datos, que no cambiaron; donde hable de `cl-mesa`, `px-…`, la banda de ensayo o `codigo.css`, eso ya no existe.

- **Reglas de diseño y piezas:** `REDISENO.md`. Estilos en `src/locales/estilos/` (`panel.css` es la base; un archivo por grupo de módulos).
- **Pantallas y estados:** `rediseno/estados/*.mts`. Para verlos: `node --experimental-strip-types rediseno/capturar.mts <prefijos>`
  (`ANCHOS=1` agrega 1024 y 1920). Los de carga y error se generan con
  `node ../../node_modules/vitest/vitest.mjs run -c rediseno/estados.config.mts`.
- **Formularios:** `onSubmit={conservar(enviar)}` (`src/locales/envio.ts`) para que un error del servidor no borre lo escrito.
- **Aviso de éxito:** `avisar()` en la acción; `Aviso.tsx` lo muestra apenas llega, sin recargar.
- **Cierre de ventas:** el día hábil anterior al sorteo, a las 23:00 (`HORA_CIERRE_VENTAS` en `src/reglas/dias-habiles.ts`).

**Diseñado y todavía sin construir** (llega con el servidor): revisión automática, orden de Descubrir, regalos, respaldos, pagos que
salen solos, combos, compra mínima, territorio por autoridad y países.

**Botones que esperan una operación del servidor:** pedir el estado de un trámite, escribirle al rifador desde Autorizaciones y
Entregas, descargar el acta y la prueba del sello, asignar capturas, volver a la señal principal, retirar un video de Descubrir,
reabrir un caso cerrado, nota al reasignar, adjuntar la respuesta de la autoridad, exportar comisiones y compradores, y el piso de 30 %.

## Cierre con el servidor (25/12/2026)

Recorrido con clics contra el servidor real. Las rutas y lo que el servidor debe corregir están en `BRECHAS-api.md`.

- **Giro de derechos** (`/finanzas?pestana=derechos`): lo registra una persona con valor, fecha, referencia y soporte; lo aprueba otra en
  la misma pestaña. No hay una página «Aprobaciones»: el Tablero lleva hasta ahí.
- **Desembolso:** el desglose suma el total. Trae la comisión y los derechos que se devuelven por lo no vendido y el premio que compró
  Clover. Una «Verificada por Clover» no muestra derechos en ninguna línea.
- **Errores del servidor junto al campo:** `CAMPO_DE` en `src/datos/api/cliente.ts`. Si el campo no está a la vista, el mensaje sale al pie
  del diálogo.
- **Campos que dependen de otro:** `si: { campo, valor }` en `DialogoServidor`.
- **Sorteo al azar:** con la revisión incompleta no se ofrece armarlo; con la fecha ya cambiada, el botón dice «Ver el cambio de fecha».
- **Pruebas nuevas:** `src/datos/api/cierre.test.ts` y `src/locales/servidor/dialogos.test.tsx`.

## Cómo correrla

```powershell
npm run dev -w @clover/panel
```

- **Datos de ejemplo:** es lo que usa por omisión. Ingreso con `agomez`, `jtorres`, `crios`, `smejia`, `vortiz` o `dcardenas` (equipo) o `fiscal.01` (autoridad). La contraseña y el código del segundo paso simulado están en `src/datos/ejemplo/equipo.ts`.
- **Contra la API:** `CLOVER_DATOS=api` y `CLOVER_API_URL=http://127.0.0.1:8000`. Se entra con usuario y contraseña y luego el código del segundo factor, que en ensayo llega a `GET /ensayo/buzon`. Las contraseñas de ensayo están en `backend/credenciales-ensayo.example.env` y no se copian en ningún otro lado.
- **Entorno:** `CLOVER_ENTORNO=produccion` apaga el modo simulado de Autorizaciones. Por omisión es `ensayo`.
- **Solo en desarrollo y con datos de ejemplo:**
  - `/ensayo/entrar?como=<persona>&ir=<ruta>` entra sin pasar por la pantalla de ingreso;
  - `/ensayo/escenario?nombre=…` lleva a estados que solo se alcanzan actuando;
  - `/ensayo/reiniciar` vuelve los datos a la semilla.

  Las tres rutas responden 404 en producción o con la API.
- **Capturas a 1440 × 900 con sesión:** `node plan/foto.mjs <salida.png> "<ruta>" [persona]`.

## Qué quedó

**Las 16 pantallas, con todas sus mesas del diseño.** Las 48 mesas tienen URL (tablas en `plan/g1.md`, `g2.md` y `g3.md`), y además hay estados extra: cola vacía, cargando y error en cada cola, y diálogos por `?accion=`.

| Pantalla | Ruta | Mesas del diseño comparadas con captura |
| --- | --- | --- |
| A1 Ingreso | `/ingreso` | 3 de 3 |
| A2 Tablero | `/tablero` | 2 de 3 («cargando» dura lo que tarda el servidor; revisado por código) |
| A3 Perfiles | `/perfiles` | 3 de 3 |
| A4 Revisión de rifas | `/rifas` | 3 de 3 |
| A5 Autorizaciones | `/autorizaciones` | 3 de 3 |
| A6 Sorteos | `/sorteos` | 3 de 3 |
| A7 Finanzas | `/finanzas` | 3 de 3, y las pestañas que el diseño no dibujó |
| A8 Entregas | `/entregas` | 3 de 3 |
| A9 Reclamos y fraude | `/reclamos` | 3 de 3 |
| A10 Bitácora | `/bitacora` | 3 de 3 |
| A11 Configuración | `/configuracion` | 3 de 3, más la sección nueva de tamaños |
| A12 Fiscalización | `/fiscalizacion/[pestana]` | 3 de 3, más las cinco pestañas |
| A13 Moderación de videos | `/videos` | 3 de 3 |
| A14 Reportes | `/reportes` | 3 de 3 |
| A15 Sanciones | `/sanciones` | 3 de 3 |
| A16 Calidad del asistente | `/asistente` | 3 de 3 |

Las capturas están en `plan/vista-g1/`, `plan/vista-g2/` y `plan/vista-g3/`. Al final revisé lado a lado A04, A07, A08, A09, A12 y A15 (`plan/revision/`) y corregí lo que difería: el ancho del detalle de A7–A9 y la fila de filtros de A7.

**Reglas de control en el código.** Están en `src/reglas/`, con pruebas, y las aplican dos capas: la interfaz, que no ofrece lo que no se puede hacer, y el repositorio, que lo rechaza igual si llega.
- **Motivo:** toda decisión negativa y todo cambio de configuración pide motivo, una opción de la lista más texto libre.
- **Doble aprobación, nunca la misma persona:**
  - reabrir una rifa;
  - corregir un resultado;
  - desembolsos de más de $ 20.000.000;
  - devolver dinero;
  - cambiar porcentajes, loterías o tamaños;
  - expulsar o levantar una expulsión.
- **Separación de funciones:** quien aprobó la rifa no captura ni confirma su sorteo, y el sorteo lo manejan tres personas distintas. Quien pide un desembolso no lo aprueba. Una sanción no la resuelve quien la puso. Cada bloqueo se ve como botón bloqueado con su razón escrita.
- **La inteligencia artificial solo sugiere:** «Sugerencia del asistente» lleva motivo y confianza, y no existe ninguna operación que la aplique sola.
- **La bitácora solo se lee:** el repositorio no tiene ninguna operación que la cambie. Exportar deja su propio registro.
- **Fiscalización (A12):** solo lectura. Sin `cl-acciones`, con `cl-solo-lectura`. Cualquier escritura con ese rol devuelve `solo_lectura`. Ese rol solo ve sus cinco pestañas.
- **Permisos:** siguen la matriz de A11 (`reglas/permisos.ts`). Lo que un rol no puede hacer no se le muestra.
- **Ingreso:** dos pasos, con un adaptador simulado para el código. Cinco intentos fallidos bloquean la cuenta.
- **Banda de ensayo:** aparece cuando el entorno es `ensayo`.

**Accesibilidad.**
- Hay «Saltar al contenido», un `<h1>` por pantalla y tablas con encabezados.
- Las filas de las colas son enlaces, así que se recorren con Tab.
- Los diálogos usan `<dialog>` nativo: el foco queda dentro, Escape los cierra y se anuncian con su título.
- Los errores de formulario usan `role="alert"` y van enlazados a su campo.
- Los íconos son decorativos y los botones que solo llevan ícono tienen nombre.
- Nada depende solo del color: las etiquetas de alerta llevan ícono y palabra.

**Datos.** Las pantallas leen siempre del repositorio (`src/datos/repositorio.ts`), que tiene dos implementaciones:
- **Ejemplo** (`src/datos/ejemplo/`): la historia del viernes 04/12/2026 a las 10:42, con los conteos del menú (23, 14, 9, 3, 18, 6, 11, 37, 21, 5 y 12; 159 en total) sacados de filas reales que bajan al actuar.
- **API** (`src/datos/api/`): ver la sección de brechas.

## Comprobación (resultado real, 01/12/2026)

| Qué | Resultado |
| --- | --- |
| Tipos (`tsc --noEmit`, y otra vez dentro de `next build`) | 0 errores |
| Lint (`eslint src herramientas plan/foto.mjs`) | 0 problemas |
| Pruebas (`vitest run --pool=threads --maxWorkers=2`) | 26 archivos · 345 pasan, ninguna saltada. Pruebas con Chrome: 39 de 39 (menú 11, contenido 25, insignia 3). Con la máquina cargada hay que limitar los trabajadores (`--maxWorkers=2`): con los de omisión, algunos archivos no alcanzan a arrancar. |
| `next build` | Compila sin errores (corrido de nuevo tras la segunda ronda de la API): 27 rutas, 26 dinámicas y `/_not-found` estática. |
| Servidor | Responden 200 en el 3103, con sesión y datos de ejemplo, las 14 rutas del equipo, las 5 pestañas de fiscalización y `/ingreso`. El rol de fiscalización que pide una ruta del equipo va a `/fiscalizacion/rifas` |
| API en vivo | Decisiones de A3–A6 contra la segunda ronda del backend, con cinco cuentas: 5 de 5 (ver «Decisiones probadas en vivo»). Antes, recorrido de lectura en el navegador. Antes, 7 de 7 lecturas e ingreso con `herramientas/probar-api.vivo.ts` |

Las pruebas cubren:
- las reglas (motivo, doble aprobación, separación de funciones, permisos y tamaños de rifa) y los formatos;
- los tres repositorios de ejemplo: conteos, caminos felices, `motivo_requerido`, `misma_persona`, `separacion_funciones` y `solo_lectura`;
- el repositorio de la API con `fetch` simulado: mapeo, errores, paginación y caída al ejemplo;
- los componentes: bloques comunes, diálogos, selector de sanción y dato enmascarado.

Las 2 pruebas saltadas esperan una operación que no existe (pedido abierto del grupo 2).

Con la máquina cargada, el pool por omisión de Vitest a veces da «Timeout waiting for worker». Por eso se usa `--pool=threads`.

## Componentes locales (en `src/locales/`, no en los paquetes compartidos)

De `@clover/ui-web` uso `estilos.css` e `Icono`; el resto de sus componentes figuraba como «pendiente» en `docs-ui/SISTEMA-codigo.md`. Todo lo propio del panel quedó aquí:

- **Comunes:**
  - `MenuLateral` y su configuración (`menu.ts`);
  - `BandaEnsayo`, `Aviso` (el aviso de éxito), `Dialogo` y `BotonCancelar`, `CampoMotivo`;
  - piezas de la cola: `CabeceraCola`, `Pestanas`, `Buscador`, `EnlaceFila`, `Paginacion`, `urlCon`;
  - bloques: `Etiqueta`, `Sugerencia`, `BloqueDobleAprobacion`, `Razon`, `BotonBloqueado`, `Historial`, `ColaVacia`, `ErrorCarga`, `FilasEsqueleto`;
  - `ConMono` (pone en Mono los datos dentro de un texto), `Icono` (adaptador del de ui-web), sesión (`exigirPantalla`) y formatos.
- **Operación (`operacion/`):**
  - `Ingreso`, con código de seis cifras que avanza solo y acepta pegar;
  - `DialogoAccion` y `DialogoPasar`;
  - el visor de comparar de A3;
  - el diálogo de devolver de A4;
  - los diálogos de A5;
  - los estados de cola;
  - piezas: etiquetas de estado y riesgo, `Vence`, `Pasos`, `ArchivoFila`, `Bloqueado`.
- **Dinero y control (`dinero/`):**
  - `DialogoDinero` (motivo y casilla obligatoria), `Desglose`, `Datos`;
  - en A7: cola con segmentado, detalles, diálogos y comisiones;
  - en A8 y A9: revisión de entrega, resolución, decisión de alerta y decisión de bloqueo;
  - en control: filtros, fechas, exportar, proponer un cambio, visor de comprobante, configuración del lado del cliente y descargas.
- **Moderación (`moderacion/`):**
  - `VistaPrevia` de video vertical (marcador 9:16 con marcas);
  - el hilo de chat con mensaje resaltado y el dato enmascarado;
  - el selector de sanción y el texto con contador;
  - las fichas de usuario y de grupo;
  - 13 diálogos y el editor de la respuesta corregida.
- **Estilos:**
  - `src/locales/estilos/panel.css` trae el `extra.css` del diseño (`px-…`) y una sección «Código» por grupo;
  - `codigo.css` adapta la mesa fija de 1440 × 900 a la ventana.

## Diferencias con el diseño

**Decisiones posteriores al diseño (pedidas por la sesión directora):**
- **El tamaño de la rifa ya no es una lista fija.** Hay un catálogo en A11: 100, 1.000 y 10.000 habilitados; 100.000 «Por validar». Habilitar un tamaño pide motivo y segunda aprobación.
  - En A6, cada fuente se captura como número de 4 cifras más serie de 3, y la pantalla muestra el ganador calculado con la regla del tamaño. En 100.000, la última cifra de la serie va adelante: serie 117 y número 4058 dan 74058.
  - En A4, un tamaño «por validar» es un punto de riesgo (rifa de ejemplo RF-00306, de 100.000 boletos).
  - Los números de boleto van siempre con todas sus cifras y nunca menos de cuatro (0427, 07431).
  - Ningún texto dice «100, 1.000 o 10.000».

**Por datos:**
- **Un solo resultado para la Lotería de Boyacá del 28/11/2026:** gana el de A6 (corregido a 4985). Por eso en A8 la ganadora de RF-00143 tiene el boleto 0085, no el 0058.
- **Ventas de A12:** el resumen da $ 131.950.000, que es la suma de las filas del propio diseño (el diseño decía 131.450.000).
- **Bitácora:** tiene unos 590 registros, no 1.284.
- **Usuarios:** Andrés Muñoz es de Cali y rifas.rapidas es comprador suspendido, como en el diseño de A3 y A15.

**Por ser una app y no una mesa fija:**
- **Banda de ensayo:** en ensayo todo baja 32 px, y A5 se ve en modo Simulado. Aliado y Propio se ven con `CLOVER_ENTORNO=produccion`.
- **Formularios:** los campos y las casillas obligatorias empiezan vacíos. «Usar la redacción del asistente» llena el texto solo cuando la persona lo pide.
- **Diálogos:** en las capturas sin interfaz no se pinta el velo oscuro.
- **Filtros:** las listas desplegables («Riesgo: Todos ▾», «Filtros») son menús `<details>` con enlaces, para que funcionen con teclado y sin JavaScript. A3–A5 tienen un solo desplegable «Filtros».
- **A11:** los cambios sin guardar viven en la URL.
- **Textos que dependían del género:** no lo deducen («Ganador por confirmar», «Paola Vargas recibe…»).

**Lo que no se hizo:**
- **«Deshacer» en el aviso de éxito:** el aviso solo muestra texto. El repositorio de moderación sí lo admite.
- **A1, cuenta bloqueada:** no muestra «Último intento desde» ni el desglose de intentos.
- **Botones sin operación detrás:** «Avisar a Daniel Cárdenas», «Ver comunicado», «Agregar lotería», «Agregar persona», «Ver el grupo completo» (A14) y «Reiniciar el ensayo» (A5).
- **Más pendientes:** las demás diferencias menores de cada pantalla (contadores y textos que no igualan la mesa) están en `plan/g1.md`, `g2.md` y `g3.md`.

## Menú lateral contraíble y anchos (diferencia con el diseño, 01/12/2026)

Regla decidida después del diseño, tras un error en la web de rifadores. El diseño solo tenía el menú abierto, a 1440 px.

- **Botón para contraer el menú:** es un `<button>` real, arriba del menú, junto a la firma. Su nombre accesible es «Cerrar menú» o «Abrir menú», lleva `aria-expanded` y se acciona con Enter o con la barra espaciadora.
- **Menú contraído:** queda una franja de íconos de 72 px con el símbolo de Clover. Cada enlace conserva su nombre accesible (el texto sigue en el HTML, oculto a la vista) y lo muestra en una burbuja al pasar el cursor o al enfocarlo, junto con sus pendientes. Los contadores de cada cola siguen visibles sobre el ícono.
- **La elección se recuerda** entre visitas con la cookie `clover_panel_menu`. Como la lee el servidor, el menú no parpadea al cargar.
- **Sin elección guardada:** abierto desde 1440 px y contraído de 1024 a 1439 px.
- **Por debajo de 1024 px** no se rediseña. La franja de íconos se mantiene y el contenido se desplaza en horizontal dentro de su zona (ancho mínimo de 960 px). La navegación nunca desaparece.
- **Aviso:** por debajo de 1280 px se muestra una sola vez «El panel está pensado para pantallas de 1280 px o más.». Se recuerda en el navegador.
- **Prueba automática con Chrome real** (`herramientas/anchos.e2e.mts`, `npm run prueba:anchos -w @clover/panel`, con `next dev` en el 3103 y datos de ejemplo). Resultado: **11 de 11**. Comprueba:
  - a 768, 1024, 1280 y 1440 px, en el tablero y en A4 con su detalle, que el menú y sus 15 enlaces se ven dentro de la ventana, tienen nombre y responden a un clic real;
  - que el botón se acciona con teclas reales y que la elección se recuerda;
  - que contraído se ven los 11 contadores y la burbuja;
  - el aviso de una sola vez.

  También hay una prueba de componente en `src/locales/MenuLateral.test.tsx`.

| Ancho | Menú abierto | Menú cerrado |
| --- | --- | --- |
| 1440 | `plan/anchos/A04-1440-abierto.png`, `A02-1440-abierto.png` | `plan/anchos/A04-1440-cerrado.png`, `A02-1440-cerrado.png` |
| 1024 | `plan/anchos/A04-1024-abierto.png`, `A02-1024-abierto.png` | `plan/anchos/A04-1024-cerrado.png`, `A02-1024-cerrado.png` |

**Límites:**
- A 1024 px con el menú abierto, el contenido no cabe y se desplaza en horizontal.
- Con el menú cerrado, la tabla de la cola (528 px) tampoco muestra todas sus columnas y se desplaza dentro de su zona.
- En la primera visita sin elección guardada, el HTML del servidor dice «abierto» hasta que el navegador mide el ancho, que es un instante.

## Contenido flexible en pantallas anchas (diferencia con el diseño, 01/12/2026)

Regla decidida después del diseño, que se dibujó a 1440 px con el menú abierto. El contenido ocupa todo lo que queda al lado del menú, con columnas flexibles en lugar de anchos fijos.

- **Tope de 1920 px:** el contenido crece hasta 1920 px; por encima se centra con márgenes iguales.
- **Cola y detalle en proporción:** 63 : 37, o 45 : 55 en las pantallas de detalle ancho (A3, A6, A13 y A16). A 1440 con el menú abierto dan los mismos 736 + 432 px (o 528 + 640) del diseño. Al contraer el menú o en pantallas más anchas crecen los dos; los mínimos son 400 y 360 px.
- **Tablas densas:** se ensanchan con la cola, y las columnas de texto que se cortaban con «…» crecen con ella (29 % del ancho de la cola, desde 760 px). En la bitácora, «Responsable» y «Acción» pasan a porcentaje (18,5 % y 22 %, con los 216 y 256 px del diseño como mínimo).
- **Tablero:** usa el ancho extra para mostrar más. Cuando el contenido pasa de 1400 px, el lateral se divide en dos columnas: «Sorteos del día» y «Alertas» lado a lado.
- **Prueba automática con Chrome** (`herramientas/contenido.e2e.mts`, dentro de `npm run prueba:anchos -w @clover/panel`): 25 de 25.
  - Mide el tablero, A4 con su detalle y la bitácora a 1280, 1440, 1600 y 1920 px, con el menú abierto y contraído.
  - Falla si queda una banda vacía a la derecha mayor que el margen izquierdo, si una tabla no llena su contenedor, si el detalle no llega al borde o se queda en menos de un tercio, si el lateral del tablero no pasa a dos columnas o si la columna «Acción» no crece.
  - Comprueba además que a 2560 px el contenido mide 1920 y queda centrado.
  - Antes del cambio habría fallado: a 1920 con el menú contraído, el detalle quedaba en el 23 % del área, el lateral del tablero en una columna y «Acción» en el 14 % de la tabla.
  - Junto con la prueba del menú: 36 de 36.

| Ancho | Menú abierto | Menú contraído |
| --- | --- | --- |
| 1600 | `plan/anchos/A02-1600-abierto.png`, `A04-1600-abierto.png`, `A10-1600-abierto.png` | `plan/anchos/A02-1600-cerrado.png`, `A04-1600-cerrado.png`, `A10-1600-cerrado.png` |
| 1920 | `plan/anchos/A02-1920-abierto.png`, `A04-1920-abierto.png`, `A10-1920-abierto.png` | `plan/anchos/A02-1920-cerrado.png`, `A04-1920-cerrado.png`, `A10-1920-cerrado.png` |

## Insignia de rifador verificado (cambio de marca, 01/12/2026)

El escudo de «rifador verificado» se reemplazó por `InsigniaVerificado` de `@clover/ui-web`: un sello ondulado en Verde Trébol con el chulo en tinta. Se usa a través de `Verificado`, del mismo paquete.

- **Dónde está:**
  - A3, en la fila de la cola (tabla densa, 16 px) y en la cabecera del detalle de un rifador aprobado;
  - A4, en la ficha del rifador, junto a su nombre;
  - A13, en el detalle del video, con el texto «Rifador verificado», y sola en la vista previa del video.
- **No había copias locales del escudo.** Tampoco había SVG pegados a mano ni sello de garantías en el panel.
- **El ícono de línea `verificado` (escudo) se queda donde no significa «rifador verificado».** Es la caja de los estados de cola vacía («No hay … por revisar»), como lo prevé el sistema de diseño.
- **Accesibilidad:** sola junto al nombre lleva `role="img"` y «Rifador verificado». Junto al texto que ya lo dice, es decorativa (`aria-hidden`).
- **Prueba con Chrome** (`herramientas/insignia.e2e.mts`, dentro de `npm run prueba:anchos -w @clover/panel`): 3 de 3. Comprueba en A3, A4 y A13 que:
  - mide 16 × 16 px;
  - el sello es `#00B86B` y el chulo `#000000`;
  - no cambia aunque cambie el color del texto que la rodea;
  - tiene el nombre accesible que corresponde;
  - en esa zona no queda ningún escudo.

  A3 usa el escenario de ejemplo `a3-rifador-aprobado` y al terminar devuelve los datos a la semilla. Ninguna prueba anterior comparaba contra el escudo.
- **Capturas:** `plan/insignia/A03-aprobado.png`, `A04-ficha-rifador.png` y `A13-video.png`. Las capturas anteriores del diseño (`plan/vista-g*/`) muestran el escudo y quedan como referencia histórica.

## Transparencia del sorteo (TA1–TA4, diseño `diseno/sorteo/`, 01/12/2026)

Diseño aprobado por el usuario (`docs/coljuegos/PLAN-transparencia.md`). Está construido con datos de ejemplo; el módulo del backend lo está haciendo otra sesión y se conecta cuando aparezca en `docs/api/CAMBIOS.md`.

| Mesa | URL (datos de ejemplo) | Persona | Captura |
| --- | --- | --- | --- |
| TA1a · armar (persona 1) | `/sorteos?id=RF-00231` | agomez | `plan/vista-g1/TA1a.png` |
| TA1b · armado (las dos) | escenario `ta1-armado`, luego `/sorteos?id=RF-00231` | vortiz | `plan/vista-g1/TA1b.png` |
| TA1c · esperando el número | `/sorteos?id=RF-00233` (recién reiniciados los datos) | agomez | `plan/vista-g1/TA1c.png` |
| TA1d · resultado y acta | `/sorteos?id=RF-00232` | vortiz | `plan/vista-g1/TA1d.png` |
| TA1e · falla sin respuesta | `/sorteos?id=RF-00234` | agomez | `plan/vista-g1/TA1e.png` |
| TA2a · en vivo | `/sorteos/transmision?id=RF-00233` | jtorres | `plan/vista-g1/TA2a.png` |
| TA2b · cayó la principal | `/sorteos/transmision?id=RF-00232` | jtorres | `plan/vista-g1/TA2b.png` |
| TA2c · prueba en el canal alterno | `/sorteos/transmision?id=RF-00231` | jtorres | `plan/vista-g1/TA2c.png` |
| TA3a · cola de sellado | `/sellado?id=L-0951` | vortiz | `plan/transparencia/TA3a.png` |
| TA3b · lote con falla y reintentos | `/sellado?pestana=falla&id=L-0953` | vortiz | `plan/transparencia/TA3b.png` |
| TA4a · sorteos y pruebas | `/fiscalizacion/sorteos?id=RF-00155` | fiscal.01 | `plan/transparencia/TA4a.png` |
| TA4b · boletos sellados (§15.2.11) | `/fiscalizacion/sellos?q=0427&rifa=RF-00142&boleto=427` | fiscal.01 | `plan/transparencia/TA4b.png` |
| TA4c · transmisiones | `/fiscalizacion/transmisiones?id=RF-00154` | fiscal.01 | `plan/transparencia/TA4c.png` |

**Las 13 mesas** se compararon con `diseno/sorteo/ver/` y coinciden en estructura, textos y controles.

**Reglas que se cumplen:**
- **El número lo pide el sistema a la hora autorizada, no una persona.**
  - No existe ningún botón, enlace ni opción que pida, repita o elija un número, y tampoco un método del repositorio ni una acción del servidor que lo haga.
  - Lo comprueban pruebas en los cinco momentos.
  - El aviso en pantalla de la transmisión no acepta números.
- **Doble control:** dos personas distintas arman el sorteo (`sorteos.armar`) y otras dos firman el acta (`sorteos.firmar_acta`). Quien aprobó la rifa no arma ni firma.
- **Falla sin respuesta:**
  - a los 10 minutos se abre la decisión «Seguir esperando» o «Suspender», con motivo y dos firmas;
  - «Reenviar» queda deshabilitado, con la nota «Por definir con Coljuegos», que es la pregunta abierta del diseño.
- **El ganador** son las últimas cifras del número al azar, según el tamaño de la rifa.
- **Sellado:**
  - reintentar un lote pide `sellado.reintentar` y deja rastro en la bitácora;
  - las esperas y el aviso salen de los parámetros `sellado_espera_minutos` y `sellado_aviso_horas`.
- **La autoridad (TA4)** solo lee y exporta: sin barra de acciones y con «Solo lectura». Exporta el registro completo de §15.2.11.
- **Permisos nuevos en la matriz** (`reglas/permisos.ts`): `sorteos.armar`, `sorteos.firmar_acta`, `transmision.ver`, `transmision.operar`, `sellado.ver` y `sellado.reintentar`.
- **Menú:** «Transmisión» y «Sellado de boletos» van en Operación, como en el diseño. La autoridad suma las pestañas «Sorteos y pruebas», «Boletos sellados» y «Transmisiones».

**Diferencias con el diseño:**
- **Una sola ancla, OpenTimestamps, por decisión del usuario.** TA3 no muestra la columna «Ancla rápida», ni su paso, ni el recuadro de dos anclas.
- **Fechas, horas y rifas:**
  - El diseño usa una sola rifa del 05/02/2027. Aquí son cuatro rifas del día de la historia, el 04/12/2026, una por momento: RF-00231 a RF-00234.
  - Los sorteos que ya cumplió la autoridad son de noviembre de 2026 (RF-00154 y RF-00155).
  - La cola de sellado va de 09:45 a 10:40, del lote más nuevo al más viejo.
  - Todas están registradas en `PLAN.md` §8.
- **El menú** no tiene contadores junto a «Transmisión» y «Sellado de boletos».
- **Botones deshabilitados en ensayo, con su razón:** el explorador de bloques, la grabación, ver el boleto (§6.1) y el `.ots` con su PDF.
- **TA4b:**
  - el total son los boletos de las 13 rifas de la autoridad;
  - se busca por número de boleto, no por código;
  - la tabla trae los 11 campos de §15.2.11 y no los 8 dibujados.
- **El motivo de la falla (TA1e)** es una lista más el texto, como en todo el panel.

**Pruebas:**
- `src/datos/ejemplo/operacion/transparencia.test.ts` y `src/locales/operacion/transparencia.test.tsx`: doble control, firmas, ningún camino para pedir un número, falla y permisos de la transmisión.
- `src/datos/ejemplo/dinero/dinero.test.ts`: una sola ancla, reintento con permiso y bitácora, y la autoridad que lee y exporta pero no escribe.

## Cambios de la norma de Coljuegos (bloque a de `docs/coljuegos/PLAN.md`, 01/12/2026)

Cambios aprobados por el usuario tras el documento de requerimientos técnicos de Coljuegos (abril de 2025). Se dice «boleto», no «boleta». Hechos con datos de ejemplo; la conexión con la API está en la sección siguiente.

- **Ningún plazo ni porcentaje escrito a mano.** Las pantallas los leen de `repo.parametros()`:
  - con datos de ejemplo, de `src/datos/ejemplo/parametros.ts`, con la clave, la fuente («ley» o «supuesto») y la norma que lo respalda;
  - con la API, de `GET /parametros`.
- **Días hábiles:** se cuentan con `src/reglas/dias-habiles.ts` y los festivos de `repo.festivos()`, copiados de `GET /calendario/festivos`.

| Cambio | Pantalla | Qué se ve | Captura (`plan/coljuegos/`) |
| --- | --- | --- | --- |
| A-06 · una sola sesión | A1 | Con `401 SESION_REEMPLAZADA` vuelve a A1 con «Abriste el panel en otro dispositivo». Hoy la API no cierra sesiones del panel por esto (`CAMBIOS.md`): el manejo queda listo y probado | `A01-sesion-reemplazada.png` |
| A-14 · interruptor general de ventas | A11, A2 | En A11, suspender es inmediato y pide motivo; reanudar pide doble aprobación, nunca la misma persona. Todo queda en la bitácora. En A2, con las ventas suspendidas sale arriba un aviso en tinta, con `role="alert"`, que dice quién, cuándo y por qué | `A02-ventas-suspendidas.png`, `A11-ventas-suspendidas.png` |
| A-01 · cierre un día hábil antes | A2, A4, A5, A6 | Cierre el día hábil anterior al sorteo, a la hora del sorteo; el día del sorteo no se vende. Ya no aparece «3 horas antes» | `A06-boleteria.png` |
| A-15 · la venta empieza sola | A4, A5, A6 | «Inicio de la venta»: la última entre la fecha pedida y el cargue del acto. La rifa autorizada pasa sola a «en venta» | `A06-boleteria.png` |
| A-16 · días mínimos desde la solicitud | A4, A5 | La regla cuenta desde la solicitud; en A5, si no cumple, «Radicar» queda bloqueado con su razón | `A05-dias-minimos.png` |
| A-10 · estados de los números | A4, A6, A12 | Autorizada (A), Disponible (D), Reservada (R), Vendida (V), No vendida (N) y Ganadora (G) | `A04-fechas-y-numeros.png`, `A12-estados-de-los-numeros.png` |
| A-20 · ganador no vendido | A6 | «Próximo a reprogramar», con la solicitud, la nueva fecha y la respuesta del operador. Ejemplo: RF-00314, que ganó con el 0007 sin vender | `A06-proximo-a-reprogramar.png` |
| A-22 · reporte de boletería al cierre | A6 | Vendidas, no vendidas y anuladas, descargable en CSV con la lista de números (`/sorteos/{id}/boleteria`); en PDF cuando la API lo dé | `A06-boleteria.png` |
| A-21 · gastos de administración y timbre | A7 | Liquidación de los derechos: gastos de administración y timbre con los porcentajes de los parámetros. Sin el valor de la UVT, el timbre dice «Pendiente» y no inventa un monto | `A07-gastos-y-timbre.png` |
| A-17, A-18, A-19 · premio | A8 | Estados pendiente por reclamar, prescrito y entregado, con su fecha de prescripción. Código de verificación del ganador: completo solo para quien cierra entregas, enmascarado para los demás. Plazo de 5 días hábiles para la declaración jurada, con alerta al vencer | `A08-premio-codigo-declaracion.png`, `A08-codigo-enmascarado.png` |
| A-07 · ingreso bloqueado | A9 | Alerta de «Ingreso bloqueado» con canal, motivo, intentos y hora. Con datos de ejemplo la abre el propio ingreso al quinto intento fallido | `A09-ingreso-bloqueado.png` |
| A-05 · datos del comprador | A8, A9, A12 | Nombres y apellidos por separado, género, nacimiento, expedición y municipio. El documento solo con sus 4 últimos dígitos y la dirección solo como «registrada» | `A09-datos-del-jugador.png` |
| A-25 · eventos por usuario | A10, A12 | Cada registro lleva su evento (EV-01 a EV-08). Hay filtros por código de usuario y por evento, también en la exportación | `A10-eventos-por-usuario.png` |

**Pruebas:**
- `src/datos/ejemplo/operacion/coljuegos.test.ts` y las de `dinero.test.ts`;
- `src/locales/sesion.test.tsx`;
- las de los componentes de los grupos;
- `src/reglas/reglas.test.ts` (días hábiles con sábados y festivos).

**Datos nuevos de ejemplo:** RF-00314, registrada en `PLAN.md` §8, y los escenarios `a11-ventas-suspendidas` y `a9-cuenta-bloqueada`.

**Supuestos de los datos de ejemplo**, anotados en `plan/g1.md`:
- la fecha pedida de inicio de la venta es la creación de la rifa + 14 días, a las 08:00;
- el acto se carga 5 días hábiles después de la aprobación.

**Con la API (tercera ronda, 01/12/2026):**
- **Parámetros y festivos:** `parametros()` lee `GET /parametros` (46 claves) y `festivos()` lee `GET /calendario/festivos`. Las 9 claves nuevas de la norma todavía no están en la API, así que en ese modo no se muestran ni se inventan:
  - A-01: `cierre_ventas_regla` y `cierre_ventas_hora`;
  - A-02: `plazo_reclamo_premio_meses`;
  - A-14: `ventas_suspendidas`;
  - A-19: `declaracion_jurada_dias_habiles`;
  - A-21: `gastos_administracion_pb`, `timbre_pb`, `timbre_umbral_uvt` y `uvt_valor`.
- **Sesión reemplazada:** un `401 SESION_REEMPLAZADA` lleva a A1 con su aviso.
- **A7, con el módulo «dinero y entrega»:**
  - Encabezado, desembolsos (pedir, aprobar, retener y liberar), conciliación, devoluciones y contracargos.
  - La segunda aprobación va por `/admin/aprobaciones`.
  - «Derechos» y «Comisiones» siguen con datos de ejemplo.
  - Probado en vivo solo en lectura: la base no tenía desembolsos por aprobar ni partidas abiertas.
- **A8:**
  - Conectado: cola, detalle, cerrar, pedir corrección e incumplimiento.
  - **En el 8000, `GET /admin/entregas*` y el segmento de retenidos de A7 responden 500.** El backend dice `column de_entregas.prescrita_en does not exist`: falta aplicar la migración `dinero_entrega_0002`. El panel muestra el error sin romperse, y A8 queda probado solo con `fetch` simulado.
- **A6, ganador no vendido:**
  - «Próximo a reprogramar» con la reprogramación que da `GET …/ganador-no-vendido`.
  - Un `503 MODULO_NO_DISPONIBLE` no rompe el detalle.
  - Probado en vivo con RF-00243 y RF-00244.
- **Estados nuevos:** la rifa «Cancelada» ya se muestra como tal (antes caía en «Suspendida»), y también los estados nuevos de desembolso, devolución, contracargo y premio.
- **Lo que la API aún no trae** sigue con datos de ejemplo o vacío, y quedó pedido a la integradora en `BRECHAS-api.md` §6–7, con ruta y campo:
  - el registro del jugador visible al panel (A-05);
  - el interruptor de ventas (A-14);
  - el código del ganador (A-18) y el plazo de la declaración (A-19);
  - gastos y timbre (A-21);
  - la boletería con listas (A-22);
  - los estados por número (A-10);
  - el inicio automático de la venta (A-15);
  - los eventos por usuario (A-25);
  - la alerta de ingreso bloqueado (A-07).
- **Módulo «soporte_control»:** `CAMBIOS.md` lo anunció después (A9, PDF de A10, escritura de A11 y A12). No está conectado: el 8000 todavía no lo sirve.

## Conexión a la API (segunda ronda del backend, 01/12/2026)

Contrato del 01/12/2026 a las 12:08: 128 de 128 operaciones, tipos regenerados en `src/datos/api/contrato.ts`. Con `CLOVER_DATOS=api`:

- **A1, ingreso de verdad:**
  - usuario y contraseña, luego el código del segundo factor;
  - `401 CREDENCIALES_INVALIDAS` con los intentos que quedan, y bloqueo al quinto (`423`);
  - el cierre por inactividad (15 minutos) vuelve a `/ingreso?motivo=inactividad` con su aviso.
- **Permisos, equipo y motivos desde el servidor:** `usuario.permisos` y `solo_lectura`, la matriz de `GET /admin/permisos` y el equipo de `GET /admin/equipo`. `403 SIN_PERMISO` y `403 SOLO_LECTURA` muestran su mensaje. De las 40 listas de `GET /admin/motivos`, 21 coinciden con las del panel y 19 de dinero no traen «otro» (en `BRECHAS-api.md`).
- **Menú y A2:** los contadores salen de `GET /admin/pendientes`, que no escribe en la bitácora.
- **A3–A6 completos:**
  - A3: decisión con código de motivo, nuevo intento y nota.
  - A4: cola filtrada en el servidor; devolver y rechazar con códigos; reapertura con doble aprobación.
  - A5: trámites, radicar, respuesta del operador, respuesta simulada y desistimiento.
  - A6: capturas con número y serie, nueva captura, corrección con doble aprobación y calendario del servidor.
- **A7:** liquidación con su cuenta y la línea del desembolso.
- **A10 y A12:** la bitácora de `/eventos`, paginada y con filtros, su detalle y la exportación CSV.
- **A11:** cambiar un parámetro, con doble aprobación.
- **Sigue con datos de ejemplo, con la misma sesión:**
  - A2, salvo las cifras de A3–A6;
  - A6 «pedir confirmación»;
  - A7, salvo la liquidación;
  - A8 y A9;
  - A12, salvo la Bitácora;
  - A13–A16.

  Con la API se ocultan los botones que caerían al ejemplo: «Pasar a otra persona», «Ver completo» y «Pedir confirmación».

### Decisiones probadas en vivo (01/12/2026, 12:30–12:40)

Con cinco cuentas del equipo y la del fiscalizador, sobre los casos que sembró el backend (`herramientas/decisiones.vivo.ts`, 5 de 5). Capturas en `plan/vivo2/`, revisadas una por una: ninguna muestra contraseñas ni códigos.

| Pantalla | Qué se hizo | Resultado | Captura |
| --- | --- | --- | --- |
| A3 | fiscal.01 intenta aprobar | `SOLO_LECTURA` | — |
| A3 | agomez aprueba US-200065 con nota; jtorres rechaza US-200066 con motivo | hecho | `a3-1-antes-de-rechazar.png`, `a3-2-despues-de-rechazar.png` |
| A4 | agomez devuelve RF-00208 y rechaza RF-00207 | hecho | `a4-1-devuelta.png` |
| A4 | Reapertura de RF-00207: agomez (la rechazó) no puede pedirla; jtorres la pide y no puede aprobarla; vortiz da la segunda aprobación; jtorres aprueba la revisión reabierta | `SEPARACION_DE_FUNCIONES`, `MISMA_PERSONA` y luego hecho | `a4-2-reapertura-quien-pide-no-aprueba.png` |
| A5 | Radicar RF-00207 esperando respuesta y registrar «autorizada» (Res. 0101); en RF-00241, respuesta simulada «con observaciones» | hecho | `a5-1-esperando-respuesta.png`, `a5-2-respuesta-registrada.png`, `a5-3-autorizadas.png` |
| A6 | RF-00244: dos fuentes por dos personas; agomez (aprobó la rifa) y quien capturó la fuente 1 no pueden capturar la 2; dcardenas confirma | bloqueos y luego hecho | `a6-1-dos-fuentes.png`, `a6-2-confirmado.png` |
| A6 | RF-00243: fuentes que no coinciden → confirmar falla → pedir nueva captura → recapturar → confirmar | hecho | — |
| A6 | RF-00245: corrección de la serie 531 → 532. Quien la pidió no la aprueba, quien confirmó el original tampoco, y fiscal.01 no puede; vortiz la aprueba | `MISMA_PERSONA`, `SEPARACION_DE_FUNCIONES`, `SOLO_LECTURA` y luego hecho | `a6-3-correccion-pendiente-quien-pide-no-aprueba.png`, `a6-4-correccion-aprobada.png` |
| A12 | El fiscalizador entra sin ninguna acción | hecho | `a12-fiscalizador-solo-lectura.png` |

La corrección cambió solo la serie, para no cambiar el ganador de datos que usan otras sesiones. No hizo falta reponer pendientes.

**Corregido durante la prueba:**
- En A5, «Autorizadas» y «Negadas» salían vacías.
- En A5, el número de la respuesta registrada salía como el simulado.
- Las acciones nuevas de la bitácora salían como código.

**Sin probar en vivo, solo con `fetch` simulado:**
- el cierre por inactividad (habría que esperar 15 minutos);
- desistir;
- exportar la bitácora;
- cambiar un parámetro de A11, porque habría cambiado un porcentaje que comparten las sesiones.

**Lo que falta del backend** está en `BRECHAS-api.md`: lo resuelto en la segunda ronda quedó tachado. Lo principal que sigue abierto:
- A7 (salvo la liquidación), A8, A9, A12 (salvo la Bitácora) y A13–A16 no tienen rutas;
- el tablero completo;
- la asignación de responsable;
- las sugerencias del asistente;
- imágenes y puntajes del proveedor en A3;
- «otro» en las 19 listas de motivos de dinero;
- escribir loterías, tamaños, categorías y la matriz en A11;
- `/admin/verificaciones` todavía escribe en la bitácora en cada consulta.

## Primer recorrido en vivo contra la API (01/12/2026, 08:05–08:20, primera ronda del backend)

El 3103 corrió con `CLOVER_DATOS=api` contra la API final (74 de 74 operaciones) y la base principal de ensayo, mientras las webs creaban rifas y compras. No se reinició ni se resembró la base. Las capturas están en `plan/vivo/`.

| Qué | Resultado | Captura |
| --- | --- | --- |
| A1 con `agomez` | Usuario, luego el código del buzón de ensayo, luego el tablero | — |
| A2 Tablero | Conteos de A3–A6 desde la API (0); lo demás, de ejemplo | `01-tablero.jpg` |
| A3 Perfiles | 3 verificaciones aprobadas con sus datos; **ninguna por revisar** | — |
| A4 Revisión de rifas | 6 rifas en «Aprobadas». La RF-00200 (100.000 boletos) muestra el punto de riesgo «tamaño por validar», los boletos «del 00000 al 99999» y la regla de 5 cifras; **ninguna en revisión** | `03-A4-RF-00200.jpg` |
| A5 Autorizaciones | Pendientes vacío; «Autorizadas» con las 6 rifas en modo Simulado y su radicado | `04-A5-autorizadas.jpg` |
| A6 Sorteos | Calendario (02/12 y 23/12) y «Próximos». En la RF-00151 se ve la separación de funciones: Andrea la aprobó y queda bloqueada para capturar y confirmar. **Ningún sorteo abierto** | `05-A6-proximos.jpg` |
| A7 Liquidación | Ninguna rifa sorteada, así que no hay liquidación en la API; el detalle cae al ejemplo | — |
| A10 Bitácora | 45 registros reales, con nombres y acciones en palabras | `02-bitacora.jpg` |
| Fiscalizador (`fiscal.01`) | Entra a Fiscalización, sin ninguna acción. Si pide `/rifas`, vuelve a Fiscalización. Su pestaña Bitácora muestra 77 registros reales. Contra la API, una decisión con su token da `403 SIN_PERMISO` | `06-A12-fiscal-rifas.jpg`, `07-A12-fiscal-bitacora.jpg` |

**Lo que se rompió del lado del panel y quedó corregido:**
- **A4:** una rifa en venta salía «En revisión» con aprobar, devolver y rechazar; ahora cuenta como aprobada y no ofrece nada. La pestaña «Aprobadas» salía vacía; ahora incluye todos los estados posteriores a la revisión.
- **A2:** mostraba la hora de la historia de ejemplo; ahora muestra la del servidor. Las cifras de ejemplo que no cuadraban con los conteos reales ya no se muestran.
- **A3:** las fechas vacías salían «NaN/NaN/NaN»; ahora salen «—». También se corrigieron el alias repetido y el texto de las imágenes que no llegan.
- **A5 y A6:** las fechas de la línea de tiempo salían en ISO crudo, y el premio decía «(0,0 %)».
- **A10 y A12:** las acciones salían como código («rifa.autorizada»).
- **Fiscalizador:** el menú pedía los pendientes de las colas, y cada pantalla suya dejaba «Consultó la cola de perfiles» en la bitácora.
- **A1 con la API:** el paso 2 hablaba de una app autenticadora; ahora dice que el código llegó al correo.

**Lo que no se probó en vivo, y por qué:**
- **Aprobar, devolver o rechazar (A3, A4), radicar (A5) y capturar o confirmar un sorteo (A6), con la rifa de 100.000 boletos incluida.** La base no tuvo nada que decidir: ninguna verificación por revisar, ninguna rifa en revisión y ningún sorteo. Las dos rifas nuevas de las webs (RF-00200 y RF-00201) pasaron de «en revisión» a «en venta» en el mismo minuto, aprobadas desde fuera del panel con la cuenta de Andrea Gómez.
- **A6:** además exige que el sorteo ya haya pasado, y eso solo se logra adelantando el reloj de ensayo que comparten todas las sesiones. No lo moví.
- **Cobertura:** estas escrituras están probadas con `fetch` simulado (`src/datos/api/repositorio.test.ts`). Le pregunté a la sesión directora si creo una cuenta de rifador de prueba o si las webs envían rifas a revisión.

**Después de la pausa de Docker (01/12/2026, 09:57–10:03):** la API volvió con los mismos datos y el disco con 63 GB libres. Ya había 13 rifas, pero ninguna en revisión, aprobada sin radicar o devuelta. Tampoco había verificaciones pendientes ni sorteos. Vigilé la base 5 minutos, cada 15 segundos, y no apareció nada que decidir. Según la bitácora, la misma cuenta de administrador (la de Andrea Gómez) aprobó cada rifa nueva entre 0 y 3 minutos después de que llegó a revisión, desde fuera del panel. Así que las escrituras en vivo siguen sin probar. Para probarlas hace falta que una web deje al menos una rifa en revisión (y una verificación pendiente) sin aprobarla.

Lo que es del backend quedó en `BRECHAS-api.md` §5, con la ruta y el ejemplo exacto: el filtro de un solo estado, evidencias sin datos, la semilla incoherente, la bitácora sin código de rifa, las consultas que escriben en la bitácora, las fechas del perfil y los sorteos que solo existen tras el cierre.

## Lo que no pude comprobar

- **Con la API:** el cierre por inactividad, desistir, exportar y cambiar un parámetro de A11 están probados solo con `fetch` simulado (ver arriba).
- **Lector de pantalla:** revisé la accesibilidad por estructura y con pruebas; no la probé con un lector de pantalla real.
- **«Cargando» de A2:** no se puede capturar, porque dura lo que tarda el servidor; lo revisé por código.

## Archivos

- `PLAN.md`: rutas, menú, estructura, reglas, cambios posteriores al diseño y registro de ids.
- `plan/g1.md`, `plan/g2.md`, `plan/g3.md`: detalle por pantalla, URL de cada mesa y diferencias.
- `plan/CONSTRUIR.md`: cómo se construye una pantalla.
- `BRECHAS-api.md`: brechas con la API.
- `herramientas/generar-tipos-api.mjs` (`npm run api:tipos -w @clover/panel`) y `herramientas/probar-api.vivo.ts`.
- `src/`:
  - `app` y `acciones`: rutas y acciones del servidor;
  - `datos/{tipos,ejemplo,api}`: tipos y las dos implementaciones del repositorio;
  - `reglas`: lógica pura de las reglas de control;
  - `locales`: componentes y estilos propios del panel.
