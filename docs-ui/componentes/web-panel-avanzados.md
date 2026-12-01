# Web: panel y componentes nuevos

Paquete `@clover/ui-web`, áreas `src/panel` y `src/avanzados`. Estilos nuevos en `src/estilos/avanzados.css` (entran solos con `import "@clover/ui-web/estilos.css"`). Galería: `http://localhost:3100/panel` y `http://localhost:3100/avanzados`.

```ts
import { MesaPanel, MenuLateral, Tabla, Calendario, Simulador, formatoPesos } from "@clover/ui-web";
```

Los componentes con estado o eventos llevan `"use client"`; se pueden poner directamente en una página de servidor de Next.js.

---

## Panel (solo web)

### MesaPanel

Equivale a `cl-mesa-panel`: menú de 272 px y área de trabajo.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `etiqueta` | `string` | — | Nombre accesible de la pantalla (`<section aria-label>`) |
| `menu` | `ReactNode` | — | Normalmente `<MenuLateral>` |
| `children` | `ReactNode` | — | `<AreaPanel>` o un tablero |
| `completa` | `boolean` | `false` | `false`: mesa de 1440 × 900 exactos, como el diseño. `true`: ocupa la ventana (100 % × 100 vh, mínimo 1280 de ancho). En la app real usa `completa` |

### AreaPanel, ColaPanel y Paginacion

Estructura de A3–A11: `cl-panel-area`, `cl-panel-cola` (con `cl-panel-cabecera` y `cl-panel-herramientas`) y `cl-paginacion`. No estaban en el contrato; los agregué porque todas las colas los repiten.

| Componente | Prop | Tipo | Para qué |
| --- | --- | --- | --- |
| `AreaPanel` | `children` | `ReactNode` | La cola |
| | `detalle?` | `ReactNode` | El `<Detalle>` de 432 px. Sin detalle, la cola ocupa todo |
| `ColaPanel` | `titulo` | `string` | h1 de la pantalla |
| | `rotulo?` | `string` | Rótulo en mono encima: «Cola» |
| | `resumen?` | `ReactNode` | Línea en mono: «14 por revisar · 3 con riesgo alto» |
| | `acciones?` | `ReactNode` | Exportar, Actualizar… |
| | `herramientas?` | `ReactNode` | Buscador y chips |
| | `pie?` | `ReactNode` | `<Paginacion>` |
| `Paginacion` | `texto` | `string` | «1–8 de 14» (se anuncia con `aria-live`) |
| | `alAnterior?`, `alSiguiente?` | `() => void` | Sin función, el botón queda deshabilitado |
| | `hayAnterior?`, `haySiguiente?` | `boolean` | Para forzar el estado |

### MenuLateral

Equivale a `cl-menu-lateral`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `secciones` | `{ clave; etiqueta; icono; cuenta?; grupo?; href? }[]` | — | El rótulo de grupo sale cuando `grupo` cambia |
| `activa` | `string` | — | Lleva `aria-current="page"` |
| `alCambiar?` | `(clave) => void` | — | Sin `href`, el enlace no navega y llama a esta función |
| `usuario?` | `{ nombre; rol?; iniciales? }` | — | Pie del menú con avatar |
| `encabezado?` | `ReactNode` | — | Entre el logo y las secciones (por ejemplo `<SoloLectura />` en A12) |
| `etiqueta` | `string` | `"Panel"` | Nombre de la navegación |
| `denso?` | `boolean` | más de 12 secciones | Filas de 36 px para que las quince colas y el usuario quepan en 900 px (`.px-menu-denso` del diseño) |

```tsx
<MenuLateral activa="rifas" alCambiar={ir} usuario={{ nombre: "Andrea Mejía", rol: "Revisora de rifas" }}
  secciones={[{ clave: "rifas", etiqueta: "Revisión de rifas", icono: "rifas", cuenta: 14, grupo: "Operación" }]} />
```

### Tabla

Equivale a `cl-tabla-envoltura` + `cl-tabla`. Cinco columnas como máximo.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `etiqueta` | `string` | — | `caption` oculto: nombre de la tabla |
| `columnas` | `{ clave; titulo; alineacion?: "inicio" \| "fin"; mono?; principal?; subMono? }[]` | — | `mono`: Geist Mono 14 sin partirse. `principal`: seminegrita. `"fin"`: a la derecha (montos). `subMono`: la segunda línea en mono (por defecto, igual que `mono`) |
| `filas` | `{ clave; celdas: Record<clave, ReactNode>; subs?: Record<clave, ReactNode> }[]` | — | `subs` es la segunda línea (`cl-tabla__sub`) |
| `seleccionada?` | `string` | — | Clave de la fila abierta (`aria-selected`) |
| `alElegir?` | `(fila) => void` | — | Sin ella, la tabla es estática (ni foco ni cursor de mano) |
| `vacio?` | `ReactNode` | — | Qué mostrar sin filas |
| `envoltura` | `boolean` | `true` | Desplazamiento propio con encabezado fijo |

```tsx
<Tabla etiqueta="Rifas por revisar" columnas={columnas} filas={rifas} seleccionada={abierta} alElegir={(f) => abrir(f.clave)} />
```

### Detalle, Datos, Documentos, Acciones, SoloLectura

| Componente | Clase | Props |
| --- | --- | --- |
| `Detalle` | `cl-detalle` | `titulo` (h2), `referencia?` (línea mono), `estado?` (etiquetas), `children` (cuerpo desplazable), `acciones?` (barra fija) |
| `Datos` | `cl-datos` | `filas: { etiqueta; valor; mono?; nota? }[]`, `una?` (una columna) |
| `Documentos` | `cl-documentos` | `items: { clave; nombre; icono?; href?; alAbrir? }[]`; con `href` o `alAbrir` la miniatura es enlace o botón «Abrir …» |
| `Acciones` | `cl-acciones` | `children` (botones), `campo?` (motivo), `nota?` (por qué algo está deshabilitado) |
| `SoloLectura` | `cl-solo-lectura` | `children?` = «Solo lectura» |

### Cifra

Equivale a `cl-cifra`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `valor` | `string` | Ya formateado y sin abreviar: «$ 51.200.000» |
| `etiqueta` | `string` | «Ventas de la semana» |
| `detalle?` | `ReactNode` | Línea mono: «en 11 colas» |
| `cambio?` | `string` | «+12 % frente a la semana pasada» |
| `cambioBueno?` | `boolean` | En Verde Texto (#00804A) con flecha. Si no, en gris |

**Accesibilidad del panel**
- La mesa es una región con nombre; el menú, una navegación con `aria-current`; el detalle, un `aside` nombrado por su título; las acciones, un grupo «Acciones».
- Tabla: `caption`, `th scope="col"`, fila elegida con `aria-selected`. Con `alElegir`, la tabla es una sola parada de Tab (la fila elegida). Las flechas arriba y abajo recorren las filas, Inicio y Fin van a la primera y a la última, y Enter o Espacio abren la fila. El `caption` lo explica.
- Las cuentas del menú se leen «14 pendientes».

---

## Componentes nuevos

Lo que el diseño dejó débil (`diseno/clover/SISTEMA.md`, «Lo que quedó débil o falta»). Las decisiones de diseño están al final.

### Calendario (R9)

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `valor?` | `string` «AAAA-MM-DD» | — | Fecha elegida |
| `minimo?`, `maximo?` | `string` | — | Límites. Fuera de ellos el día dice «antes de la primera fecha posible» |
| `alElegir` | `(fecha) => void` | — | Recibe «AAAA-MM-DD» |
| `motivoNoDisponible?` | `(fecha) => string \| null` | — | Por qué un día no sirve. Se lee en voz alta |
| `conHora?` | `boolean` | `false` | Campo de hora debajo |
| `hora?` | `string` «HH:MM» | — | Hora en 24 horas |
| `alElegirHora?` | `(hora) => void` | — | Sin ella la hora es de solo lectura («La fija la lotería») |
| `etiqueta` | `string` | «Fecha del sorteo» | |
| `etiquetaHora` | `string` | «Hora del sorteo» | |
| `leyenda` | `boolean` | `true` | Disponible / Elegida / No disponible |

```tsx
<Calendario valor={fecha} minimo="2026-12-31" alElegir={setFecha} conHora hora="23:00"
  motivoNoDisponible={(f) => esViernes(f) ? null : "no juega la Lotería de Medellín"} />
```

**Accesibilidad**: es el patrón *grid* de fecha de ARIA. Es una `table role="grid"` nombrada por la etiqueta y el mes («Fecha del sorteo Enero 2027»), y cada día de la semana trae `abbr` con el nombre completo. Cada día es una `gridcell` enfocable que se lee entera («viernes 15 de enero de 2027, elegida» o «…, no disponible: no juega la Lotería de Medellín»), con `aria-selected` y `aria-disabled`. Teclado:
- flechas: día y semana;
- Inicio y Fin: lunes y domingo;
- RePág y AvPág: mes; con Mayús, año;
- Enter o Espacio: elige el día.

Un solo Tab entra a la cuadrícula. La fecha elegida se repite debajo en DD/MM/AAAA, con `aria-live`.

### GraficaBarras y GraficaLinea (A2, A7, R14)

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `titulo` | `string` | — | Título de la figura y de su tabla |
| `descripcion?` | `ReactNode` | — | Línea mono: el periodo |
| `datos` (barras) | `{ etiqueta; valor }[]` | — | |
| `series` (línea) | `{ nombre; puntos: { etiqueta; valor }[]; resaltada? }[]` | — | Comparten etiquetas |
| `formato?` | `(v) => string` | `formatoNumero` | Para dinero, `formatoPesos` |
| `resaltada?` (barras) | `number` | — | Índice de la barra resaltada |
| `nombreEje` | `string` | «Periodo» | Encabezado de la tabla |
| `nombreValor` (barras) | `string` | «Valor» | |
| `alto` | `number` | `240` | Alto del dibujo en px |
| `tabla` | `"alternable" \| "visible" \| "oculta"` | `"alternable"` | Tabla equivalente: con botón, siempre visible o solo para lectores |

**Accesibilidad**: es una `figure` con `figcaption`. El SVG va `aria-hidden` y lo accesible es la tabla equivalente (`caption`, encabezados de columna y de fila), que siempre existe. Con `"alternable"` el botón «Ver los datos en tabla» la muestra y lleva `aria-expanded`. Las series se distinguen por la forma del trazo (continuo, guiones, puntos), no por el color.

### Simulador (R8)

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `precio`, `boletos` | `number` | — | Precio de un boleto y cantidad emitida |
| `costos` | `{ etiqueta; valor: number \| (ingresos) => number; detalle? }[]` | — | Con una función, el costo depende de lo vendido (derechos del 14 %, comisión) |
| `alCambiar?` | `({ precio, boletos }) => void` | — | Con ella, precio y cantidad se editan aquí (campos mono con punto de miles) |
| `escenarios` | `number[]` | `[100]` | Porcentajes vendidos. Con más de uno sale el selector «Si vende todo / Si vende el 60 %» |
| `premio?` | `number` | — | Muestra «Premio / total emitido» y avisa si no llega al mínimo |
| `minimoPremio` | `number` | `0.4` | El 40 % legal |
| `formato` | `(v) => string` | `formatoPesos` | |
| `titulo` | `string` | «Simulador» | |

```tsx
<Simulador precio={80000} boletos={1000} escenarios={[100, 60]} premio={32000000} alCambiar={setV}
  costos={[{ etiqueta: "Derechos de explotación", valor: (i) => i * 0.14, detalle: "14 % de lo vendido" }]} />
```

**Accesibilidad**: los campos tienen etiqueta. Los escenarios son un `radiogroup` que se recorre con flechas. La utilidad está en un `<output aria-live>` y los avisos en una zona `aria-live`. Los costos se leen «menos $ …».

### MarcoCamara (C13, C15, R3)

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `modo` | `"qr" \| "documento" \| "rostro"` | Forma de la guía y textos |
| `estado` | `"pidiendo-permiso" \| "denegado" \| "listo" \| "leyendo" \| "error"` | |
| `instruccion` | `string` | La frase que guía, que se anuncia como estado |
| `children?` | `ReactNode` | La vista de la cámara (`<video>`), que pone la app. Solo se muestra en `listo` y `leyendo` |
| `alPermitir?` | `() => void` | Botón «Permitir la cámara» |
| `alReintentar?` | `() => void` | «Intentar de nuevo» en `denegado` y `error` |
| `alUsarArchivo?` | `(archivo: File) => void` | «Subir un archivo». **Pásala siempre**: es la alternativa si la cámara no sirve |
| `mensajeError?` | `string` | Detalle del error |
| `accionAlterna?` | `ReactNode` | Junto a subir archivo, por ejemplo «Escribir el código» |

**Accesibilidad**: es una región «Cámara para el QR». La instrucción va en `role="status"`, y en `leyendo` la región lleva `aria-busy` y la instrucción dice «Leyendo…». La guía es decorativa. El selector de archivo está oculto y se abre con un botón real. El barrido se detiene con `prefers-reduced-motion`.

### MapaNumeros (R14)

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `total` | `number` | De 100 a 1.000 |
| `estados` | `Record<string, "vendido" \| "reservado" \| "ganador">` | Solo los que no están libres. Acepta «0427» o «427» |
| `etiqueta` | `string` | Nombre del mapa |
| `alElegirBloque?` | `(desde, hasta) => void` | Cada bloque de 100 se vuelve un botón para abrir sus números |

Exporta además `resumenMapa(cuenta)`.

**Accesibilidad**: las celdas son dibujo (`aria-hidden`) y nunca botones. Hay un resumen en texto, que también es la descripción de la región («640 vendidos, 12 reservados, 348 libres»), una leyenda con los conteos y un resumen por bloque («Números 0600 a 0699: 40 vendidos, 12 reservados, 48 libres»). Los estados se distinguen sin color.

### Pasarela (C31)

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `concepto` | `string` | «Boleto 0427 · Moto Yamaha MT-03 2027» |
| `total` | `string` | «$ 80.000», ya formateado |
| `medios` | `{ clave: "pse" \| "nequi" \| "tarjeta" \| "daviplata"; etiqueta }[]` | |
| `medio?` | `ClaveMedio` | Sin medio, «Ir a pagar» está deshabilitado |
| `alElegirMedio` | `(clave) => void` | |
| `alPagar` | `() => void` | Lleva a la pasarela del proveedor |
| `cargando?` | `boolean` | «Abriendo Wompi…» |
| `proveedor` | `string` | «Pago procesado por Wompi» |

**Accesibilidad**: es una región nombrada «Pago procesado por …». Los medios son radios nativos en un `fieldset` con `legend`. El botón explica con `aria-describedby` que se va a la página del proveedor. No tiene ningún campo de texto.

### Formatos

`formatoNumero(80000)` da «80.000» y `formatoPesos(-1200000)` da «−$ 1.200.000» (signo menos tipográfico). Además, `formatoPorcentaje(0.383, 1)` da «38,3 %» y `formatoBoleto(7)` da «0007». No dependen de los datos de región del motor y nunca abrevian.

---

## Decisiones de diseño de los componentes nuevos

No existían en el diseño. Las tomé con las reglas de marca y con lo que las pantallas de `diseno/rifa`, `diseno/comp` y `diseno/panel` ya insinuaban.

1. **Calendario**
   - Parte de la cuadrícula `r5-cal` de R9: lunes primero, días de dos cifras en Geist Mono 14 y celdas de 48 px con un cuadro de 44 y la esquina ganadora.
   - El día disponible lleva el borde gris 500, como las celdas de número.
   - El día elegido va en tinta con texto papel, no en verde: elegir una fecha no es «algo bueno» en el sentido de la marca (ganar, vender, avanzar).
   - El día no disponible va en gris 400, sin borde ni tachado (el tachado ya significa «vendido»).
   - La hora es un campo de texto en mono con formato HH:MM de 24 horas («2230» se vuelve «22:30»). No es el control nativo `type="time"` porque en es-CO muestra «11:00 p. m.», y los datos van en 24 horas. Si la fija la lotería, queda de solo lectura con la ayuda «La fija la lotería».
   - Los días no disponibles siguen enfocables, para que el lector de pantalla diga por qué no se pueden elegir.
2. **Gráficas**
   - El SVG se dibuja al ancho real del contenedor (lo mide un `ResizeObserver`) y no se escala con `viewBox`. Así los textos quedan en 12 px exactos y respetan la escala.
   - Barras en gris 500, que da 3,9:1 sobre papel (gráfico ≥ 3:1).
   - La resaltada va en Verde Trébol con borde de tinta y su valor escrito encima, igual que el número seleccionado de la cuadrícula.
   - Las barras llevan la esquina ganadora: la izquierda de arriba redondeada (4 px) y la derecha recta.
   - Las líneas van en tinta y gris, y se distinguen por la forma del trazo.
   - El verde de la línea es solo un punto: el último valor de la serie `resaltada`, con borde de tinta y la cifra encima. Así el verde no pasa del 10 % y no hay texto verde sobre blanco.
   - Ejes en mono 12 gris; la base, en tinta.
   - Escala de 1, 2, 2,5 o 5 × 10ⁿ desde cero, porque las barras no deben mentir.
   - Las etiquetas del eje X se saltan si no caben, pero nunca se abrevian.
3. **Simulador**
   - Usa `cl-resumen`. Cada fila lleva su base en segunda línea («640 × $ 80.000», «14 % de lo vendido»), como las filas de desglose de R8.
   - Los costos van con el signo menos tipográfico.
   - Si la utilidad sale negativa, la fila se llama «Pérdida» y aparece un `cl-aviso--tinta`: fondo negro, ícono de alerta y frase con la cifra («Con estos números pierdes $ 15.200.000») y qué hacer.
   - El incumplimiento del 40 % es un `cl-aviso--alerta` (borde negro), porque es una regla y no una pérdida.
   - Nada en rojo: no es un error de formulario.
4. **MarcoCamara**
   - El marco va en negativo (`cl-negativo`), como los visores de C13 y C15.
   - En `qr` y `documento`, la guía son cuatro esquinas de 4 px en papel: tres redondeadas a 16 px y la superior derecha recta.
   - El documento usa la proporción de la cédula (ID-1, 1,586) y el rostro un óvalo, como en C13-d.
   - Mientras lee, la guía pasa a Verde Trébol (progreso) y un barrido verde la recorre. Con «reducir movimiento» el barrido queda quieto en el centro.
   - Los estados sin vista (permiso, bloqueada, error) usan el patrón de `cl-estado`: ícono en caja, título h3 y una frase.
   - El error es negro, con ícono y palabra, nunca rojo.
   - Ningún estado deja sin salida: siempre está «Subir un archivo», y el QR puede sumar «Escribir el código».
5. **MapaNumeros**
   - Toma los bloques de 100 de R14, pero dibuja cada bloque como una cuadrícula de 10 × 10 celdas de 8 px, en lugar de la barra apilada.
   - Así 1.000 números caben en 358 px (tres bloques por fila) y en escritorio quedan en una sola franja.
   - Sin color: vendido relleno de tinta, reservado rayado con borde discontinuo, libre vacío con borde gris 500 y ganador verde con borde de tinta.
   - Los números van con cuatro cifras como mínimo (decisión 15 del sistema).
6. **Pasarela**
   - Toma la franja de C31, pero sin el formulario de tarjeta.
   - La franja lleva un candado y «Pago procesado por <proveedor>», sobre gris 50 y con la esquina de la tarjeta.
   - Debajo van el resumen (concepto y total en mono 20), los medios como radios con ícono (PSE = banco, Nequi y Daviplata = celular, tarjeta = tarjeta) y una nota: «Te llevamos a la página segura de … Clover no ve ni guarda los datos de tu tarjeta».
   - El botón es de compra: verde con texto negro, «Ir a pagar $ 80.000».
   - Cierra con la línea de juego responsable.
   - Cambio frente al diseño: C31 mostraba campos de tarjeta dentro del chat, y el encargo pide no pedirlos nunca. El formulario de la tarjeta es del proveedor.
