# Clover · Panel de administración en código · entrega

App `@clover/panel` en `C:\Users\USUARIO\clover\apps\panel`: Next.js 16.4.6 (App Router), React 19.3.0 y TypeScript 6.0, escritorio a 1440 px, puerto **3103**. Las versiones son las de `docs-ui/VERSIONES.md`. Usa los estilos e íconos de `@clover/ui-web`. Fuente de verdad: `diseno/panel/` (fragmentos `fuente/*.html` y capturas `vista/*.png`).

## Cómo correrla

```powershell
npm run dev -w @clover/panel
```

- **Datos de ejemplo:** es lo que usa por omisión. Ingreso con `agomez`, `jtorres`, `crios`, `smejia`, `vortiz` o `dcardenas` (equipo) o `fiscal.01` (autoridad). La contraseña y el código del segundo paso simulado están en `src/datos/ejemplo/equipo.ts`.
- **Contra la API:** `CLOVER_DATOS=api` y `CLOVER_API_URL=http://127.0.0.1:8000`. Se entra con usuario y contraseña y luego el código del segundo factor, que en ensayo llega a `GET /ensayo/buzon`. Las contraseñas de ensayo están en `backend/credenciales-ensayo.example.env` y no se copian en ningún otro lado.
- **Entorno:** `CLOVER_ENTORNO=produccion` quita la banda de ensayo. Por omisión es `ensayo`.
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
| Pruebas (`vitest run --pool=threads`) | 16 archivos · 234 pasan · 2 saltadas (incluye 54 del repositorio de la API con `fetch` simulado). Pruebas de anchos con Chrome: 36 de 36 (menú 11, contenido 25). Con la máquina cargada, una corrida puede perder un archivo por el tiempo de espera de los procesos; al repetirla pasan todos. |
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
