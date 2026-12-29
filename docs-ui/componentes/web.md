# Componentes web de las apps (`@clover/ui-web`)

Componentes de React para Next.js. Cada uno produce el marcado `cl-*` de `diseno/clover/componentes.html` y usa los estilos de `src/estilos/componentes.css` (copia de `clover.css`). Los ajustes propios del código están en `src/estilos/codigo.css`, cada uno con su porqué. Panel y componentes nuevos (Calendario, gráficas, etc.) están en [`web-panel-avanzados.md`](web-panel-avanzados.md).

```tsx
// app/layout.tsx
import "@clover/ui-web/estilos.css";
<html lang="es-CO"><body className="cl-app">…</body></html>

import { Boton, TarjetaRifa, Campo, Entrada } from "@clover/ui-web";
```

Reglas comunes:

- Todo dato (precio, fecha, número, código) llega **ya formateado como texto**. Los conteos que llegan como número (`vendidos`, `total`, `cuenta`, cifras del perfil) se formatean con punto de miles («1.000») y nunca se abrevian.
- Todo componente acepta `className` y los atributos HTML de su elemento raíz (`id`, `style`, `aria-*`, `data-*`). Los que tienen eventos aceptan también los nativos (`onClick`, `onChange`).
- `etiqueta` es siempre el texto accesible.
- Los enlaces aceptan `comoEnlace` para usar `Link` de Next.js: `<TarjetaRifa href="/rifas/1" comoEnlace={Link} … />`.
- Solo llevan `"use client"` los que tienen estado o crean manejadores: formularios con contexto, `BarraPestanas`, `Pestanas`, `Segmentado`, `CuadriculaNumeros`, `Numero`, `Dialogo`, `HojaInferior`, `Redactar`. Los demás se pueden pintar desde un Server Component (sin pasarles funciones).
- La galería con todos los estados está en `apps/galeria/web` (puerto 3100).

> **Diseño 2026.** Las medidas y colores de abajo que no coincidan con [SISTEMA-2026.md](../SISTEMA-2026.md), sección 4, son de la versión anterior.

## Base

### Texto

Clase: `cl-display`, `cl-h1`, `cl-h2`, `cl-h3`, `cl-cuerpo`, `cl-cuerpo-fuerte`, `cl-pie`, `cl-dato`, `cl-rotulo`, `cl-mono`, `cl-texto-2`, `cl-texto-verde`, `cl-texto-error`, `cl-centrado`, `cl-balanceado`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `nivel` | `"display" \| "h1" \| "h2" \| "h3" \| "cuerpo" \| "cuerpo-fuerte" \| "pie" \| "dato" \| "rotulo"` | `"cuerpo"` | Estilo de la escala (64, 40, 28, 20, 16, 12; 14 solo en mono) |
| `mono` | `boolean` | `false` | Geist Mono al tamaño del nivel (`cl-mono`) |
| `tono` | `"normal" \| "secundario" \| "verde" \| "error"` | `"normal"` | «verde» es Verde Texto #00804A; «error» solo en formularios |
| `como` | `ElementType` | h1/h2/h3 o p | Elemento HTML |
| `centrado`, `balanceado` | `boolean` | — | Alineación y `text-wrap: balance` |

```tsx
<Texto nivel="h2" mono como="span">$ 32.000.000</Texto>
```

Accesibilidad: los niveles h1–h3 son encabezados de verdad; usa `como` para no romper la jerarquía. Un `dato` o un texto `mono` lleva `cl-sin-partir` (no se parte en dos líneas).

### Negativo

Clase: `cl-negativo`. Props: `como?: ElementType` (div), `children`. Invierte a blanco sobre negro; el verde de texto pasa a Verde Trébol.

```tsx
<Negativo className="cl-mesa-movil">…</Negativo>
```

### Boton

Clase: `cl-btn`, `cl-btn--compra`, `cl-btn--secundario`, `cl-btn--texto`, `cl-btn--bloque`, `cl-btn__dato`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `variante` | `"principal" \| "compra" \| "secundario" \| "texto"` | `"principal"` | Negro; verde con texto negro (una compra por pantalla); con borde; subrayado |
| `bloque` | `boolean` | `false` | Todo el ancho |
| `icono`, `iconoFinal` | `NombreIcono` | — | Ícono de 20 antes o después |
| `dato` | `string` | — | Parte en mono: «$ 160.000» |
| `cargando` | `boolean` | `false` | Reloj, `aria-busy`, «(cargando)» para lectores y sin clics |
| `deshabilitado` | `boolean` | `false` | `disabled` (o `aria-disabled` si es enlace) |
| `href` | `string` | — | Lo vuelve `<a>` |
| `comoEnlace` | `ElementType` | `"a"` | `Link` de Next.js |

```tsx
<Boton variante="compra" bloque dato="$ 160.000">Pagar</Boton>
<Boton variante="secundario" icono="compartir" href="/compartir">Compartir</Boton>
```

Accesibilidad: `type="button"` por defecto; 48 px de alto; el nombre accesible incluye el dato («Pagar $ 160.000»). Verbo primero, sin signos de exclamación.

### BotonIcono

Clase: `cl-btn-icono`, `--relleno`, `--tinta`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `icono` | `NombreIcono` | — | Ícono |
| `etiqueta` | `string` | — | Obligatoria: `aria-label` |
| `variante` | `"normal" \| "relleno" \| "tinta" \| "sobre-video"` | `"normal"` | «sobre-video» es el normal: dentro de `cl-video` ya es blanco |
| `presionado` | `boolean` | — | `aria-pressed` (sonido, guardar) |
| `tamanoIcono` | `16 \| 20 \| 24 \| 32 \| 48` | `24` | Tamaño del ícono |
| `deshabilitado` | `boolean` | — | `disabled` |

```tsx
<BotonIcono icono="cerrar" etiqueta="Cerrar" onClick={cerrar} />
```

Accesibilidad: 48 × 48; el ícono es decorativo y el nombre sale de `etiqueta`.

## Formularios

### Campo

Clase: `cl-campo`, `__etiqueta`, `__ayuda`, `__error`, `.is-error`, `.is-deshabilitado`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `etiqueta` | `string` | — | Etiqueta del control |
| `ayuda` | `string` | — | Texto de ayuda |
| `error` | `string` | — | Qué pasó y cómo arreglarlo; rojo funcional con ícono |
| `opcional` | `boolean` | — | Suma «(opcional)» |
| `deshabilitado` | `boolean` | — | Atenúa y deshabilita el control |
| `como` | `"etiqueta" \| "grupo"` | `"etiqueta"` | «grupo» para `CodigoVerificacion` (role=group) |
| `idControl` | `string` | generado | id del control |
| `children` | control | — | `Entrada`, `AreaTexto`, `Selector`, `CodigoVerificacion` |

```tsx
<Campo etiqueta="Número de cédula" error="Faltan cifras. La cédula tiene entre 8 y 10 números.">
  <Entrada mono tipo="numero" valor={cedula} alCambiar={setCedula} />
</Campo>
```

Accesibilidad: como en el diseño, el `<label class="cl-campo">` envuelve todo; el control además apunta a la etiqueta con `aria-labelledby` (así el nombre no incluye la ayuda), a la ayuda y al error con `aria-describedby`, y lleva `aria-invalid` con error.

### Entrada

Clase: `cl-entrada`, `--mono`, `__prefijo`, `__sufijo`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `tipo` | `"texto" \| "correo" \| "telefono" \| "numero" \| "clave" \| "buscar"` | `"texto"` | type e inputMode («numero» usa texto con teclado numérico, sin redondeos) |
| `valor` / `alCambiar` | `string` / `(v) => void` | — | Controlada (también sirve `defaultValue` y `onChange`) |
| `prefijo`, `sufijo` | `string` | — | Texto fijo en mono: «$», «COP» |
| `icono`, `iconoFinal` | `NombreIcono` | — | Ícono de 20 antes o después («buscar») |
| `mono` | `boolean` | — | Valor en mono (cédula, montos) |
| `error` | `boolean` | — | `aria-invalid` sin Campo |
| `deshabilitado` | `boolean` | del Campo | `disabled` |

```tsx
<Campo etiqueta="Valor del premio"><Entrada mono tipo="numero" prefijo="$" sufijo="COP" valor={v} alCambiar={setV} /></Campo>
```

Accesibilidad: texto de 16 px (el celular no hace zoom); borde gris 500 (3,9:1).

### AreaTexto

Clase: `cl-entrada` con `textarea`. Props: `valor`, `alCambiar`, `filas`, `error`, `deshabilitado`. Va dentro de un Campo.

```tsx
<Campo etiqueta="Describe el premio" ayuda="Sin promesas ni frases como «gana seguro»."><AreaTexto valor={d} alCambiar={setD} /></Campo>
```

### Selector

Clase: `cl-entrada` con `select` y la flecha `abajo`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `opciones` | `{ valor; etiqueta }[]` | — | Opciones |
| `valor` / `alCambiar` | `string` / `(v) => void` | — | Controlado |
| `marcador` | `string` | — | Primera opción vacía no elegible |
| `error`, `deshabilitado` | `boolean` | — | Estados |

Accesibilidad: `select` nativo (teclado y lectores del sistema).

### CodigoVerificacion

Clase: `cl-codigo`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `longitud` | `number` | `6` | Cifras |
| `valor` / `alCambiar` | `string` / `(v) => void` | — | Código escrito |
| `alCompletar` | `(v) => void` | — | Cuando están todas |
| `error`, `deshabilitado` | `boolean` | — | Estados |

```tsx
<Campo etiqueta="Código que te enviamos" como="grupo"><CodigoVerificacion valor={c} alCambiar={setC} alCompletar={verificar} /></Campo>
```

Accesibilidad: grupo con nombre; cada casilla «Cifra N de 6», `inputmode="numeric"` y `autocomplete="one-time-code"` en la primera. Escribir salta, Retroceso vuelve, flechas para moverse, pegar llena todo.

### Casilla

Clase: `cl-casilla`, `__texto`, `.is-error`. Props: `marcada`, `alCambiar(marcada)`, `error?: string`, `deshabilitado`, `children` (texto).

```tsx
<Casilla marcada={mayor} alCambiar={setMayor}>Declaro que soy mayor de 18 años.</Casilla>
```

Accesibilidad: checkbox nativo; toda la fila (48 px) es la etiqueta; el error va en `aria-describedby` con `aria-invalid`.

### GrupoOpciones y Opcion

Clase: `cl-campo` (role=radiogroup) y `cl-casilla` con radio.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `GrupoOpciones.etiqueta` | `string` | Pregunta del grupo |
| `GrupoOpciones.nombre` | `string` | `name` de los radios (por defecto generado) |
| `GrupoOpciones.error`, `deshabilitado` | — | Estados |
| `Opcion.seleccionada` / `alElegir` | `boolean` / `() => void` | Estado |
| `Opcion.descripcion` | `string` | Texto de apoyo (`aria-describedby`) |

```tsx
<GrupoOpciones etiqueta="Tipo de persona">
  <Opcion seleccionada={p === "natural"} alElegir={() => setP("natural")}>Persona natural</Opcion>
</GrupoOpciones>
```

Accesibilidad: radios nativos con el mismo `name`: flechas dentro del grupo, una sola parada de Tab.

### Interruptor

Clase: `cl-interruptor` en una `cl-fila`. Props: `activo`, `alCambiar(activo)`, `etiqueta` (texto visible), `deshabilitado`.

```tsx
<Interruptor etiqueta="Avisarme el día del sorteo" activo={a} alCambiar={setA} />
```

Accesibilidad: `role="switch"` con `<label for>`; Espacio lo cambia.

### CargaArchivo

Clase: `cl-carga` (vacío, cargando, error) y `cl-archivo` (listo).

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `titulo`, `ayuda` | `string` | — | «Sube la cédula por ambas caras», «JPG o PDF, máximo 10 MB» |
| `estado` | `"vacio" \| "cargando" \| "listo" \| "error"` | `"vacio"` | Estado |
| `nombreArchivo`, `detalleArchivo` | `string` | — | En «listo» |
| `error` | `string` | — | En «error» (role=alert) |
| `icono` | `NombreIcono` | `"cedula"` | Documento |
| `textoAccion`, `iconoAccion` | | «Tomar foto», `camara` | Botón |
| `alElegir` | `() => void` | — | Abre cámara o archivos (lo pone la app) |
| `alEliminar` | `() => void` | — | Quita el archivo |

Accesibilidad: el botón de eliminar se llama «Eliminar <archivo>»; al cargar, el botón lleva `aria-busy`.

## Navegación

### Cabecera

Clase: `cl-cabecera`, `--marca`, `--linea`, `--transparente`, `__titulo`, `__acciones`, `__logo`, `cl-cabecera-grande`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `variante` | `"logo" \| "titulo" \| "grande"` | `"titulo"` | Con firma, con título o título grande de 28 |
| `titulo`, `subtitulo`, `rotulo` | `string` | — | Textos (subtítulo en mono) |
| `alVolver` | `() => void` | — | Muestra el botón de volver |
| `iconoVolver` | `"atras" \| "cerrar"` | `"atras"` | Ícono de volver |
| `etiquetaVolver` | `string` | «Volver»/«Cerrar» | Nombre accesible |
| `inicio` | `ReactNode` | — | Entre volver y título (avatar del chat) |
| `acciones` | `ReactNode` | — | `BotonIcono` de la derecha |
| `linea`, `transparente` | `boolean` | — | Modificadores |
| `logo` | `NombreLogo` | positivo | En negativo: `horizontal_negativo_sinfondo` |

```tsx
<Cabecera titulo="Elige tus números" subtitulo="Moto Yamaha MT-03 2027" linea alVolver={volver}
  acciones={<BotonIcono icono="compartir" etiqueta="Compartir" />} />
```

Accesibilidad: `<header>` (banner) con `h1`; la firma tiene alt «Clover».

### BarraPestanas

Clase: `cl-tabbar`, `--negativo`, `__crear`, `__aviso`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `conjunto` | `"compradores" \| "rifadores"` | — | Descubrir, Rifas, Boletos, Mensajes, Perfil · Inicio, Mis rifas, Crear, Mensajes, Perfil |
| `activa` | `ClavePestana` | — | `aria-current="page"` |
| `alCambiar` | `(clave) => void` | — | Sin enlaces, cada pestaña es botón |
| `enlaces` | `Partial<Record<clave, string>>` | — | Con enlaces, cada pestaña es `<a>` |
| `comoEnlace` | `ElementType` | `"a"` | `Link` de Next.js |
| `insignias` | `Partial<Record<clave, number>>` | — | Sin leer: `{ mensajes: 3 }` |
| `negativo` | `boolean` | — | Sobre video |

Accesibilidad: `<nav aria-label="Principal">`; la insignia es decorativa y se anuncia «(3 sin leer)». La activa va en negro, nunca en verde.

### Pestanas y Segmentado

Clase: `cl-pestanas` y `cl-segmentado` (role=tablist).

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `pestanas` / `opciones` | `{ clave; etiqueta; cuenta? }[]` | Pestañas (la cuenta va en mono) |
| `activa`, `alCambiar` | | Estado |
| `etiqueta` | `string` | Nombre del tablist (obligatorio en Segmentado) |
| `idPanel` | `(clave) => string` | `aria-controls` |

```tsx
<Segmentado etiqueta="Estado de las rifas" opciones={[{ clave: "activas", etiqueta: "Activas" }, { clave: "pasadas", etiqueta: "Pasadas" }]} activa={v} alCambiar={setV} />
```

Accesibilidad: patrón tablist con tabindex itinerante; flechas izquierda/derecha (circulares), Inicio y Fin; activación automática.

### Chips y Chip

Clase: `cl-chips` (o `cl-sugerencias`), `cl-chip`, `__cuenta`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `Chips.etiqueta` | `string` | Nombre del grupo |
| `Chips.sugerencias` | `boolean` | Chips del chat (borde discontinuo) |
| `Chip.seleccionado` | `boolean` | `aria-pressed`; sin la prop no es de alternar |
| `Chip.icono`, `iconoFinal` | `NombreIcono` | 16 px |
| `Chip.cuenta` | `number` | En mono |
| `Chip.alPresionar`, `deshabilitado` | | |

Accesibilidad: 40 px a la vista con área táctil de 48 (`::after`).

### Pasos y BarraPasos

Clase: `cl-pasos`, `cl-paso.is-hecho|is-actual|is-observacion|is-pendiente` y `cl-pasos-barra`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `Pasos.pasos` | `{ titulo; detalle?; fecha?; estado }[]` | `estado`: hecho, actual, observacion, pendiente |
| `BarraPasos.actual`, `total` | `number` | «Paso 2 de 6» |
| `BarraPasos.titulo` | `string` | Nombre del paso |
| `BarraPasos.nota` | `string` | Algo corto a la derecha («Guardado 09:41»). Con esta prop, el nombre va junto al paso: «Paso 2 de 6 · Números y precio». |

Accesibilidad: `<ol>`; el actual lleva `aria-current="step"` y cada paso dice su estado a lectores («Hecho: …»). La barra es un `progressbar` con `aria-valuetext`.

## Rifa

### TarjetaRifa

Clase: `cl-rifa`, `__cuerpo`, `__nombre`, `__datos`, `__pie`, `__cifras`, `cl-rifa--destacada`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `titulo`, `precio`, `fechaSorteo` | `string` | — | Siempre visibles |
| `boletos` | `string` | — | «1.000 boletos», junto al precio |
| `vendidos`, `total` | `number` | — | Barra de progreso (fina en lista) |
| `premio` | `string` | — | Solo destacada |
| `rifador`, `verificado` | | — | Línea del rifador |
| `destacada` | `boolean` | — | Negativo, una por pantalla |
| `etiqueta` | `ReactNode` | — | Etiqueta extra en el pie |
| `nivel` | `"verificada"`, `"cinco"` | `"verificada"` | Qué dice el sello |
| `sello` | `ReactNode` | El sello de su nivel | `null` para quitarlo |
| `foto`, `accion` | `ReactNode` | marcador, «Elegir números» | |
| `href` / `alPresionar` / `comoEnlace` | | — | Enlace, botón o artículo |
| `nivelTitulo` | `2 \| 3 \| 4` | `3` | Encabezado |

```tsx
<TarjetaRifa titulo="Moto Yamaha MT-03 2027" precio="$ 80.000" fechaSorteo="15/01/2027" vendidos={640} total={1000} href="/rifas/1" />
```

Accesibilidad: la de lista es un solo enlace; la destacada es un `article` con su botón de compra. El precio y la fecha no se parten.

### FotoPremio

Clase: `cl-foto`, `--4x3`, `--16x9`, `__nota`. Props: `proporcion` (`"1:1"`), `etiqueta` (nota en mono), `tamanoIcono` (32), `imagen`, `alt`, `categoria` («motos», o un ícono si no es un premio: dibuja la categoría en el marcador sin foto). Decorativa salvo con imagen y alt. Nunca fotos de terceros.

### Ilustracion y TarjetaInteres

Los diez dibujos de categoría viven en `@clover/tokens/categorias` y los usan las cinco apps: cambiar uno allí lo cambia en todas. `Ilustracion { categoria; tamano? = 44; sobreTrebol?; sobreOscuro? }` es decorativa. `TarjetaInteres { categoria; texto; elegida; alAlternar }` es la losa de «¿Qué te gusta?»: dibujo, nombre y marca; elegida, a Trébol pleno.

Accesibilidad: es una casilla (`checkbox`) con su nombre y si está marcada; no depende solo del color.

### Etiqueta

Clase: `cl-etiqueta--activa|ganador|exito|pendiente|neutra|alerta|dato`. Props: `tono`, `icono?` (16), `children`.

```tsx
<Etiqueta tono="alerta" icono="error-circulo">Rechazado</Etiqueta>
```

Accesibilidad: el estado se dice con palabra (y ícono), no solo con color; «alerta» nunca es roja.

### Verificado

Clase: `cl-verificado`. Props: `etiqueta` («Verificado»), `soloIcono` (el texto pasa a nombre accesible del ícono).

### SelloGarantias y Garantias

Clase: `cl-sello`, `__cuenta`; `cl-garantias`, `__cabeza`, `__item`, `__titulo`, `__detalle`, `__estado`, `.is-pendiente`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `SelloGarantias.nivel` | `"verificada"`, `"cinco"` | «Verificada por Clover» o «5 garantías» |
| `SelloGarantias.resolucion` | `string` | Solo con `nivel="cinco"` y un número real |
| `Garantias.items` | `{ clave; titulo; detalle; icono; estado?; comprobante?; alVer? }[]` | Cada garantía |
| `Garantias.titulo`, `nivelTitulo`, `comoEnlace` | | |

Accesibilidad: el estado de cada ítem es un ícono con nombre («Cumplida», «Pendiente»); la cuenta «5 de 5» va en una etiqueta.

### Boleto

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `orientacion` | `"vertical" \| "horizontal"` | `"vertical"` | Celular, o para compartir y escritorio |
| `numero`, `rifa`, `sorteo`, `valor`, `titular`, `loteria` | `string` | — | Se leen siempre; valor y titular solo se ven en el horizontal |
| `rifador` | `string` | — | Quién la organiza |
| `nivel` | `"verificada" \| "cinco"` | — | El sello de la rifa. Sin él no se muestra ninguno |
| `codigo`, `alCopiar` | `string`, función | — | Código de verificación y su botón «Copiar» |
| `qr`, `alAbrirQr` | `ReactNode`, función | `QrMarcador` | QR real, y verlo grande |
| `estado` | `"vigente" \| "por-confirmar" \| "ganador" \| "no-ganador" \| "vencido"` | `"vigente"` | Trébol mientras juega, negro si ganó, gris si ya se sorteó; siempre con palabra |
| `acciones` | `ReactNode` | — | Botones al pie |
| `legal` | `string` | — | Línea al pie del talón; la de juego responsable la pone la pantalla |

Las dos muescas del troquel son **recortes de verdad**: se ve el fondo que haya detrás. No se pintan círculos ni existe `colorMuesca`.

Accesibilidad: `article` con nombre «Boleto N.º 0427, …»; el QR de marcador es `role="img"` con nombre. `QrMarcador` se exporta aparte.

### CuadriculaNumeros, Numero y LeyendaNumeros

Clase: `cl-numeros`, `cl-numero`, `.is-reservado|is-vendido|is-seleccionado|is-mio|is-ganador`, `cl-leyenda`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `CuadriculaNumeros.numeros` | `{ numero; estado }[]` | estado: libre, reservado, vendido, seleccionado, mio, ganador |
| `CuadriculaNumeros.alAlternar` | `(numero) => void` | Elegir o soltar |
| `CuadriculaNumeros.etiqueta` | `string` | Nombre del grid |
| `CuadriculaNumeros.columnas` | `number` | Fijas; si no, se leen de la cuadrícula CSS |
| `Numero.numero`, `estado`, `alAlternar` | | Una celda |
| `Numero.estatico` | `boolean` | `<span>` («tu boleto», ganador) |
| `LeyendaNumeros.items` | | Por defecto disponible, reservado, vendido, tu elección |

```tsx
<CuadriculaNumeros numeros={numeros} alAlternar={alternar} etiqueta="Números de Moto Yamaha MT-03 2027" />
```

Accesibilidad: patrón grid de ARIA (filas y celdas con `display: contents` para no romper la cuadrícula CSS), una sola parada de Tab, flechas, Inicio/Fin, Ctrl+Inicio/Fin y RePág/AvPág; Enter o Espacio eligen. Libre y seleccionado usan `aria-pressed`; vendido y reservado quedan recorribles con `aria-disabled` y nombre «0405, reservado». Celdas de 48 px; los estados se distinguen por forma.

### Progreso

Clase: `cl-progreso`, `--fina`, `__barra`, `__texto`. Props: `vendidos`, `total`, `texto` (derecha; por defecto «640 de 1.000»), `etiqueta` («Boletos vendidos»), `fina`.

Accesibilidad: `role="progressbar"` con `aria-valuetext` «64 % vendido, 640 de 1.000»; solo muestra 100 % cuando se vendió todo.

### Video

Clase: `cl-video`, `__medio`, `__arriba`, `__info`, `__rifador`, `__premio`, `__legal`, `__lateral`, `__accion.is-activo`, `__circulo`, `__seguir`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `titulo`, `rifador`, `rifadorVerificado`, `precio`, `fechaSorteo`, `vendidos`, `total`, `loteria`, `resolucion` | | Datos de la rifa |
| `children` | `ReactNode` | El medio (video o imagen) |
| `arriba` | `ReactNode` | Barra de arriba (logo, sonido, buscar) |
| `estadoSistema` | `ReactNode` | Solo maquetas |
| `seguido`/`alSeguir`, `guardado`/`alGuardar`, `alCompartir`, `alPreguntar` | | Acciones laterales (solo aparecen si hay manejador) |
| `guardados`, `compartidos`, `preguntas` | `number` | Conteos sin abreviar |
| `accion`, `hrefCompra`, `alElegir` | | Botón de compra |

Accesibilidad: las acciones laterales tienen nombre con su conteo («Guardar (1.204)») y `aria-pressed` cuando alternan. El velo oscuro es solo para legibilidad.

## Conversación

### Burbuja

Clase: `cl-burbuja--propia|ajena|asistente|automatica`, `__autor`, `__hora`. Props: `tipo`, `hora`, `autor` (por defecto «Asistente de Clover» y «Respuesta automática»), `children`.

Accesibilidad: el asistente siempre dice «IA» (`<abbr title="Inteligencia artificial">`).

### Chat, DiaChat, AvisoBloqueo, DatoOculto, ContextoChat, Redactar

| Componente | Clase | Props |
| --- | --- | --- |
| `Chat` | `cl-chat` (role=log) | `etiqueta`, `children` |
| `DiaChat` | `cl-chat__dia` | `children` («HOY») |
| `AvisoBloqueo` | `cl-chat__bloqueo` (role=note) | `children` |
| `DatoOculto` | `cl-dato-oculto` | `children` («número oculto») |
| `ContextoChat` | `cl-chat__contexto` | `titulo`, `detalle` (mono), `foto`, `href`/`alPresionar`/`comoEnlace` |
| `Redactar` | `cl-redactar` | `valor`, `alCambiar`, `alEnviar`, `alAdjuntar?`, `marcador`, `deshabilitado` |

```tsx
<Chat etiqueta="Conversación con Motos del Valle S.A.S.">
  <DiaChat>HOY</DiaChat>
  <Burbuja tipo="propia" hora="10:41">Hola. ¿La moto viene con SOAT?</Burbuja>
</Chat>
<Redactar valor={m} alCambiar={setM} alEnviar={enviar} alAdjuntar={adjuntar} />
```

Accesibilidad: `role="log"` anuncia los mensajes nuevos; Redactar es un formulario (Enter envía) con la caja nombrada «Mensaje»; enviar se apaga sin texto.

## Perfil

### Avatar

Clase: `cl-avatar`, `--s`, `--l`, `--rifador`. Props: `nombre`, `tamano` (`32 | 40 | 72`, 40), `rifador`, `imagen`, `iniciales` (por defecto de las palabras con mayúscula: «Motos del Valle S.A.S.» → «MV»), `decorativo`.

Accesibilidad: `role="img"` con el nombre, o `aria-hidden` si es decorativo (cuando el nombre ya está escrito al lado).

### Perfil

Clase: `cl-perfil`, `--fila`, `__cabeza`, `__nombre`, `__alias`, `__cifras`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `nombre`, `usuario`, `detalle` | `string` | Textos (alias en mono) |
| `verificado` | `boolean \| string` | Insignia («Rifador verificado» si `rifador`) |
| `rifador` | `boolean` | Avatar con esquina ganadora |
| `cifras` | `{ valor; etiqueta }[]` | Cifras en mono sin abreviar |
| `acciones` | `ReactNode` | Botones (en tarjeta, a partes iguales) |
| `variante` | `"tarjeta" \| "fila"` | |
| `avatar`, `nivelTitulo` | | |

## Estados, avisos y capas

| Componente | Clase | Props |
| --- | --- | --- |
| `EstadoVacio` | `cl-estado` | `icono` («boleto»), `titulo`, `detalle`, `accion`, `nivelTitulo` |
| `EstadoError` | `cl-estado` (role=alert) | `titulo`, `detalle`, `accion`, `codigo` (mono), `icono` («alerta») |
| `Cargando` | `cl-cargando`, `cl-giro` (role=status) | `texto` («Cargando»), `negativo`, `tamano` |
| `Esqueleto` | `cl-esqueleto`, `--texto`, `--titulo` | `forma` («linea», «titulo», «bloque», «tarjeta»), `ancho`, `alto` |
| `Aviso` | `cl-aviso`, `--exito`, `--alerta`, `--tinta` | `tono` («info»), `icono`, `titulo` (negrita), `children`, `accion` |
| `Cuenta` | `cl-cuenta`, `--grande` | `children` («09:42»), `icono`, `grande` |
| `Notificacion` | `cl-toast` (role=status) | `children`, `icono` («check»), `accion`, `alCerrar` |
| `BandaEnsayo` | `cl-banda-ensayo` (role=status) | `children` («Ninguna compra es real. Los pagos son de prueba.») |
| `LineaResponsable` | `cl-responsable` | `children` («Juega con responsabilidad · +18 · Aplican condiciones») |

```tsx
<EstadoError titulo="No pudimos cargar la rifa" detalle="Revisa tu conexión e intenta de nuevo." accion={<Boton>Intentar de nuevo</Boton>} codigo="Código E-503 · 30/11/2026 18:40" />
<Aviso tono="exito" titulo="Pago aprobado.">Tu boleto N.º 0427 ya está a tu nombre.</Aviso>
```

Accesibilidad: el error de pantalla va en negro con ícono y palabra, nunca en rojo; `Aviso` de alerta es `role="alert"`, los demás `role="status"`. `Cargando` y `Esqueleto` respetan «reducir movimiento» (el símbolo solo aparece; el esqueleto no pulsa). Toda pantalla de compra lleva `LineaResponsable`.

### Dialogo y HojaInferior

Clase: `cl-velo` (+ `--fijo`, `--centro` en código) y `cl-hoja` (+ `cl-dialogo` en código).

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `abierto` / `abierta` | `boolean` | — | Visible |
| `alCerrar` | `() => void` | — | Escape, velo o botón cerrar |
| `titulo` | `string` | — | Nombre del diálogo |
| `descripcion` (Dialogo) | `string` | — | `aria-describedby` |
| `extra` (HojaInferior) | `ReactNode` | — | Junto al título (`Cuenta`) |
| `acciones` | `ReactNode` | — | Botones al pie |
| `conCerrar` (Dialogo) | `boolean` | `true` | Botón cerrar |
| `cerrarConVelo` | `boolean` | `true` | Tocar el velo cierra |
| `enLinea` | `boolean` | `false` | Solo maquetas: sin portal, sin modal |

```tsx
<HojaInferior abierta={a} alCerrar={() => setA(false)} titulo="Confirma tu compra" extra={<Cuenta icono="reloj">09:42</Cuenta>}>
  <Resumen filas={filas} total={{ etiqueta: "Total", valor: "$ 160.000" }} />
  <Boton variante="compra" bloque dato="$ 160.000">Pagar</Boton>
  <LineaResponsable />
</HojaInferior>
```

Accesibilidad: `role="dialog"` con `aria-modal`, nombre y descripción; al abrir, el foco va al primer control (o a `[data-autofoco]`); Tab y Mayús+Tab quedan atrapados; Escape cierra; al cerrar el foco vuelve a quien abrió; el fondo no se desplaza. Se pintan en un portal en `document.body` (que debe tener `cl-app`).

## Listas

| Componente | Clase | Props |
| --- | --- | --- |
| `Lista` | `cl-lista` (+ `--sin-final`) | `sinLineaFinal`, `children` |
| `ElementoLista` | `cl-lista__fila`, `__texto`, `__dato` | `titulo`, `detalle`, `dato` (mono), `icono`, `final` (por defecto la flecha si navega), `href`/`alPresionar`/`comoEnlace` |
| `Resumen` | `cl-resumen`, `__fila`, `__total` | `filas: { etiqueta; valor; fuerte? }[]`, `total?` |

```tsx
<Lista sinLineaFinal>
  <ElementoLista icono="perfil" titulo="Datos personales" detalle="Laura Restrepo · laura.r" href="/perfil/datos" />
</Lista>
```

Accesibilidad: cada fila es un solo enlace o botón de 56 px; el resumen es una lista de definiciones (`dl`).

## Utilidades exportadas

- `cx(...clases)`: une clases.
- `formatearEntero(n)`: «1.000», «32.000.000».
- `porcentaje(vendidos, total)`: entero, sin llegar a 100 antes de tiempo.
- `iniciales(nombre)`: «MV».
- `useCampo()`: el contexto de un `Campo`, para controles propios.
- `useCapaModal(ref, abierta, alCerrar)`: foco atrapado, Escape y devolución de foco para capas propias.

## InsigniaVerificado

Insignia de rifador verificado (01/12/2026, reemplaza al escudo del manual): sello ondulado en Verde Trébol con el chulo en tinta, colores fijos. Equivale a la insignia dentro de `cl-verificado`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `tamano` | `16 \| 18 \| 20 \| 24 \| 40` | `16` | 16 junto a un nombre (variante afinada), 18–24 en listas y cabeceras, 40 en el perfil |
| `etiqueta` | `string` | `"Rifador verificado"` | nombre accesible cuando va sola |
| `decorativo` | `boolean` | `false` | ocúltala a lectores cuando el texto de al lado ya lo dice |

```tsx
<InsigniaVerificado tamano={16} />
<Verificado etiqueta="Rifador verificado" />
<Cabecera titulo="Motos del Valle S.A.S." subtitulo="Rifador verificado" verificado alVolver={volver} />
```

Accesibilidad: sola es una imagen con nombre «Rifador verificado»; decorativa, se oculta. No hereda el color del texto ni del tema.
