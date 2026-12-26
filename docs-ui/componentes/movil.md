# Componentes móviles de las apps (`@clover/ui-movil`)

Componentes de React Native para las apps de Expo (iOS, Android y web con react-native-web). Mismos nombres y mismas props de contenido que `@clover/ui-web` ([`web.md`](web.md)); los eventos son los nativos (`onPress`, `onChangeText`) y los de contenido del contrato (`alCambiar`, `alElegir`, `alCerrar`, `alVolver`…). Los componentes nuevos (Calendario, gráficas, Simulador, MarcoCamara, MapaNumeros, Pasarela) están en [`movil-avanzados.md`](movil-avanzados.md).

```tsx
// App.tsx
import { ProveedorClover, Boton, TarjetaRifa } from "@clover/ui-movil";

export default function App() {
  return <ProveedorClover>{/* pantallas */}</ProveedorClover>;
}
```

Reglas comunes:

- Envuelve la app en `ProveedorClover`: carga Geist (400, 500, 600) y Geist Mono 500 con `@expo-google-fonts` y entrega el tema. En React Native cada peso es una familia (`familiaMovil` de `@clover/tokens`); nunca se usa `fontWeight` con Geist.
- Todo dato (precio, fecha, número, código) llega **ya formateado como texto** y va en Geist Mono sin partirse (`flexShrink: 0`). Los conteos que llegan como número (`vendidos`, `total`, conteos del video) se formatean con punto de miles («1.000») y nunca se abrevian.
- `etiqueta` es el texto accesible, salvo en `FotoPremio`, donde (como en la web) es la nota visible.
- Todos aceptan `style` y `testID`. Los colores salen de `useTema()`: dentro de `<Negativo>` todo se invierte (el verde de texto pasa a Verde Trébol).
- Áreas táctiles de 48 × 48 como mínimo; cuando lo visible es menor (chips de 40), se completa con `hitSlop`.
- «Reducir movimiento» se respeta en `Giro`, `Cargando`, `Esqueleto`, `Interruptor`, `Dialogo` y `HojaInferior` (`AccessibilityInfo.isReduceMotionEnabled`; en la web, `prefers-reduced-motion`).
- En la web (react-native-web) los roles salen como `role` y `aria-*` reales; `Modal` atrapa el foco y cierra con Escape.
- La galería con todos los estados está en `apps/galeria/movil` (Expo para web, puerto 8100): `npm run web -w @clover/galeria-movil`.
- Márgenes seguros: `BarraPestanas`, `HojaInferior` y `Redactar` aceptan `margenInferior`; pásales `useSafeAreaInsets().bottom` de `react-native-safe-area-context`.

> **Diseño 2026.** Las medidas y colores de abajo que no coincidan con [SISTEMA-2026.md](../SISTEMA-2026.md), sección 4, son de la versión anterior.

## Base

### ProveedorClover, Negativo y useTema

`ProveedorClover { children; mientrasCarga? }` carga las fuentes; si fallan, la app sigue con la fuente del sistema. `Negativo` (`cl-negativo`) es un `View` en negro que invierte el tema de todo lo de adentro. `useTema()` devuelve la paleta vigente (`fondo`, `superficie`, `texto`, `texto2`, `textoVerde`, `accion`, `sobreAccion`, `error`…); `useNombreTema()` dice `claro` o `negativo`. `ProveedorTema { nombre }` fuerza un tema.

```tsx
<Negativo style={{ flex: 1 }}><Texto nivel="h1">Bienvenida</Texto></Negativo>
```

### Texto

Clase: `cl-display`, `cl-h1`, `cl-h2`, `cl-h3`, `cl-cuerpo`, `cl-cuerpo-fuerte`, `cl-pie`, `cl-dato`, `cl-rotulo`, `cl-mono`, `cl-texto-2`, `cl-texto-verde`, `cl-texto-error`, `cl-centrado`, `cl-balanceado`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `nivel` | `"display" \| "h1" \| "h2" \| "h3" \| "cuerpo" \| "cuerpo-fuerte" \| "pie" \| "dato" \| "rotulo"` | `"cuerpo"` | Escala estricta: 64, 40, 28, 20, 16, 12; 14 solo en mono |
| `mono` | `boolean` | `false` | Geist Mono 500 al tamaño del nivel |
| `tono` | `"normal" \| "secundario" \| "verde" \| "error"` | `"normal"` | «verde» = #00804A en papel y Verde Trébol en negativo; «error» solo en formularios |
| `centrado` | `boolean` | `false` | `textAlign: "center"` |
| `balanceado` | `boolean` | `false` | `text-wrap: balance` en la web; sin efecto en iOS y Android |
| …`TextProps` | | | `numberOfLines`, `accessibilityRole`, `nativeID`… |

```tsx
<Texto nivel="h2">Tus boletos</Texto>
<Texto nivel="dato">$ 80.000</Texto>
<Texto nivel="h1" mono>0427</Texto>
```

Accesibilidad: display, h1, h2 y h3 se anuncian como encabezado (`accessibilityRole="header"`). El rótulo va en gris y en mayúsculas. También se exportan `estiloTexto(nivel, mono)`, `estiloDato(nivel)` y `familiaPara(peso, mono)` para estilos propios.

### Icono, Logo y CajaIcono

`Icono { nombre; tamano?: 16|20|24|32|48 = 24; color?; etiqueta? }` (`cl-icono`): decorativo sin `etiqueta`; con ella es imagen accesible. `Logo { variante?; alto? = 28; etiqueta? = "Clover" | null }`: el SVG original, nunca redibujado (firma horizontal de 112 px de ancho con `alto={44}`). `CajaIcono { icono; tamano?: "m" | "l"; tono?: "gris" | "tinta" | "verde" }` (`cl-icono-caja`, añadido móvil): 40 o 64 px con esquina ganadora; la verde lleva el ícono en tinta.

```tsx
<Icono nombre="boleto" />
<Logo variante="horizontal_positivo_sinfondo" alto={44} />
<CajaIcono icono="cedula" tamano="l" />
```

### Giro

`cl-giro`. Props: `tamano` (56), `una` (un solo giro, `cl-giro--una`), `negativo`. El símbolo gira 12° en 600 ms y vuelve, con `Animated` y la curva del token; con «reducir movimiento» solo aparece con un fundido de 150 ms. Es decorativo. Lo usan `Cargando`, `Boton cargando` y `CargaArchivo`.

### Boton

Clase: `cl-btn`, `cl-btn--compra`, `cl-btn--secundario`, `cl-btn--texto`, `cl-btn--bloque`, `cl-btn__dato`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `children` | `ReactNode` | — | Texto: empieza por verbo, sin exclamaciones |
| `variante` | `"principal" \| "compra" \| "secundario" \| "texto"` | `"principal"` | Negro; Verde Trébol con texto en tinta (una por pantalla); con borde; subrayado |
| `bloque` | `boolean` | `false` | Todo el ancho |
| `icono`, `iconoFinal` | `NombreIcono` | — | Ícono de 20 antes o después |
| `dato` | `string` | — | Parte en mono: «$ 160.000» |
| `cargando` | `boolean` | `false` | Símbolo girando, `busy` y sin toques |
| `deshabilitado` | `boolean` | `false` | Gris 100 con texto gris 400 |
| `onPress` | `() => void` | — | |
| `etiqueta` | `string` | — | Nombre accesible si el texto no basta |

```tsx
<Boton variante="compra" bloque dato="$ 160.000" onPress={pagar}>Pagar</Boton>
```

Accesibilidad: `accessibilityRole="button"`, `accessibilityState` con `disabled` y `busy`; 48 de alto como mínimo; foco visible en la web. Por defecto se ajusta a su contenido (`alignSelf: "flex-start"`); en contenedores centrados pásale `style={{ alignSelf: "center" }}`.

### BotonIcono

Clase: `cl-btn-icono`, `--relleno`, `--tinta`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `icono` | `NombreIcono` | — | Ícono |
| `etiqueta` | `string` | — | Obligatoria: nombre accesible |
| `variante` | `"normal" \| "relleno" \| "tinta" \| "sobre-video"` | `"normal"` | «sobre-video»: círculo translúcido con ícono blanco |
| `presionado` | `boolean` | — | Botón que alterna (sonido, guardar): `selected` |
| `tamanoIcono` | `16 \| 20 \| 24 \| 32 \| 48` | `24` | |
| `deshabilitado` | `boolean` | `false` | |
| `onPress` | `() => void` | — | |

```tsx
<BotonIcono icono="cerrar" etiqueta="Cerrar" onPress={cerrar} />
```

Accesibilidad: círculo de 48 × 48; el ícono es decorativo.

## Formularios

### Campo

Clase: `cl-campo`, `__etiqueta`, `__ayuda`, `__error`, `.is-error`, `.is-deshabilitado`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `etiqueta` | `string` | — | Etiqueta visible y nombre accesible del control |
| `ayuda` | `string` | — | Ayuda bajo el control |
| `error` | `string` | — | Qué pasó y cómo arreglarlo: rojo funcional con ícono |
| `opcional` | `boolean` | `false` | Suma «(opcional)» |
| `deshabilitado` | `boolean` | `false` | Deshabilita el control hijo |
| `children` | control | — | `Entrada`, `AreaTexto`, `Selector`, `CodigoVerificacion` |

```tsx
<Campo etiqueta="Número de cédula" error="Faltan cifras. La cédula tiene entre 8 y 10 números.">
  <Entrada tipo="numero" mono valor={cedula} onChangeText={setCedula} />
</Campo>
```

Accesibilidad: el control recibe la etiqueta como `accessibilityLabel` y la ayuda (o «Error: …») como `accessibilityHint`; la etiqueta visible se oculta al lector para no leerse dos veces. En la web el control lleva además `aria-invalid` y `aria-describedby` hacia el `nativeID` de la ayuda o del error. El error se anuncia con `accessibilityLiveRegion`. `useCampo()` da ese contexto a controles propios.

### Entrada

Clase: `cl-entrada`, `--mono`, `__prefijo`, `__sufijo`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `tipo` | `"texto" \| "correo" \| "telefono" \| "numero" \| "clave" \| "buscar"` | `"texto"` | `inputMode`, autocompletado y teclado; «clave» oculta; «buscar» pone la lupa |
| `valor` | `string` | — | Controlada |
| `onChangeText` / `alCambiar` | `(texto) => void` | — | Cualquiera de los dos (`alCambiar` es el nombre de la web) |
| `prefijo`, `sufijo` | `string` | — | Texto fijo en mono: «$», «COP» |
| `icono`, `iconoFinal` | `NombreIcono` | — | Ícono de 20 antes o después |
| `marcador` | `string` | — | Placeholder en gris 600 |
| `mono` | `boolean` | `false` | Valor en mono (cédula, montos) |
| `error`, `deshabilitado` | `boolean` | del Campo | Estados |
| `etiqueta` | `string` | del Campo | Nombre accesible sin Campo |
| …`TextInputProps` | | | `autoComplete`, `maxLength`, `onSubmitEditing`… |

```tsx
<Campo etiqueta="Valor del premio">
  <Entrada tipo="numero" mono prefijo="$" sufijo="COP" valor={valor} onChangeText={setValor} />
</Campo>
```

Accesibilidad: texto de 16 px (el celular no hace zoom); borde gris 500 (3,9:1); con foco el borde pasa a 2 px en tinta.

### AreaTexto

Clase: `cl-entrada` con textarea. Props: `valor`, `onChangeText`/`alCambiar`, `filas` (4, de 24 px), `marcador`, `error`, `deshabilitado`, `etiqueta`. Va dentro de un Campo.

```tsx
<Campo etiqueta="Describe el premio" ayuda="Sin promesas ni frases como «gana seguro».">
  <AreaTexto valor={desc} onChangeText={setDesc} />
</Campo>
```

### Selector

Clase: `cl-entrada` con la flecha `abajo`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `opciones` | `{ valor; etiqueta }[]` | — | Opciones |
| `valor` / `alCambiar` | `string` / `(v) => void` | — | Controlado |
| `marcador` | `string` | «Elige una opción» | Sin elegir |
| `error`, `deshabilitado` | `boolean` | — | Estados |
| `etiqueta` | `string` | del Campo | Nombre y título de la hoja |

```tsx
<Campo etiqueta="Categoría"><Selector opciones={categorias} valor={cat} alCambiar={setCat} /></Campo>
```

Accesibilidad: no hay un `<select>` común a iOS, Android y web, así que es un botón («Categoría: Motos») que abre una `HojaInferior` con `Opcion` (radios). Decisión propia del móvil.

### CodigoVerificacion

Clase: `cl-codigo`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `longitud` | `number` | `6` | Cifras |
| `valor` / `alCambiar` | `string` / `(v) => void` | — | Solo cifras, cortado a la longitud |
| `alCompletar` | `(v) => void` | — | Cuando están todas |
| `error`, `deshabilitado` | `boolean` | — | Estados |
| `etiqueta` | `string` | del Campo o «Código de verificación» | Nombre accesible |

```tsx
<Campo etiqueta="Código que te enviamos"><CodigoVerificacion valor={c} alCambiar={setC} alCompletar={verificar} /></Campo>
```

Accesibilidad: un solo `TextInput` invisible sobre las seis casillas (el lector oye un campo, no seis), `inputMode="numeric"`, `autoComplete="one-time-code"` y `textContentType="oneTimeCode"` para el código del SMS. Las casillas son de 56 px con la cifra en mono de 20.

### Casilla

Clase: `cl-casilla`, `__texto`, `.is-error`. Props: `marcada`, `alCambiar(marcada)`, `children` (texto), `error?: string`, `deshabilitado`.

```tsx
<Casilla marcada={mayor} alCambiar={setMayor}>Declaro que soy mayor de 18 años.</Casilla>
```

Accesibilidad: `role="checkbox"` con `checked`; toda la fila (48 de alto) responde; el error va como pista.

### GrupoOpciones y Opcion

Clase: `cl-campo` (radiogroup) y `cl-casilla` con radio.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `GrupoOpciones.etiqueta` | `string` | Pregunta del grupo (visible y nombre del radiogroup) |
| `Opcion.seleccionada` / `alElegir` | `boolean` / `() => void` | Estado |
| `Opcion.descripcion` | `string` | Texto de apoyo (también como pista) |
| `Opcion.deshabilitado` | `boolean` | |

```tsx
<GrupoOpciones etiqueta="Tipo de persona">
  <Opcion seleccionada={p === "natural"} alElegir={() => setP("natural")}>Persona natural</Opcion>
  <Opcion seleccionada={p === "juridica"} alElegir={() => setP("juridica")} descripcion="Con NIT y RUT">Persona jurídica</Opcion>
</GrupoOpciones>
```

Accesibilidad: `role="radiogroup"` y `role="radio"` con `checked`; filas de 48.

### Interruptor

Clase: `cl-interruptor` en una `cl-fila`. Props: `activo`, `alCambiar(activo)`, `etiqueta` (texto visible y nombre), `deshabilitado`, `etiquetaVisible` (true; `false` cuando la fila ya lo dice, p. ej. en `ElementoLista`).

```tsx
<Interruptor etiqueta="Avisarme el día del sorteo" activo={avisar} alCambiar={setAvisar} />
```

Accesibilidad: `role="switch"` con `checked`; la perilla se mueve en 150 ms (sin animación con «reducir movimiento»).

### CargaArchivo

Clase: `cl-carga` (vacío, cargando, error) y `cl-archivo` (listo).

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `titulo`, `ayuda` | `string` | — | «Sube la cédula por ambas caras», «JPG o PDF, máximo 10 MB» |
| `estado` | `"vacio" \| "cargando" \| "listo" \| "error"` | `"vacio"` | Estado |
| `nombreArchivo`, `detalleArchivo` | `string` | — | En «listo» («1,2 MB · subido 28/11/2026») |
| `error` | `string` | — | En «error» (role=alert) |
| `icono` | `NombreIcono` | `"cedula"` | Documento |
| `textoAccion`, `iconoAccion` | | «Tomar foto», `camara` | Botón |
| `alElegir` | `() => void` | — | Abre cámara o archivos (lo pone la app con expo-image-picker o expo-document-picker) |
| `alEliminar` | `() => void` | — | Quita el archivo |

```tsx
<CargaArchivo titulo="Sube la cédula por ambas caras" ayuda="JPG o PDF, máximo 10 MB" estado={estado} nombreArchivo={nombre} alElegir={elegir} alEliminar={quitar} />
```

Accesibilidad: el botón de eliminar se llama «Eliminar <archivo>»; los cambios de estado se anuncian (`accessibilityLiveRegion`). El nombre del archivo puede recortarse al medio (no es un dato).

## Navegación

### Cabecera

Clase: `cl-cabecera`, `--marca`, `--linea`, `--transparente`, `__titulo`, `__acciones`, `__logo`, `cl-cabecera-grande`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `variante` | `"logo" \| "titulo" \| "grande"` | `"titulo"` | Con firma (112 px), con título o título grande de 28 |
| `titulo`, `subtitulo`, `rotulo` | `string` | — | Subtítulo en mono; rótulo sobre el título grande |
| `alVolver` | `() => void` | — | Muestra el botón de volver |
| `iconoVolver` | `"atras" \| "cerrar"` | `"atras"` | |
| `etiquetaVolver` | `string` | «Volver»/«Cerrar» | Nombre accesible |
| `inicio` | `ReactNode` | — | Entre volver y título (avatar del chat) |
| `acciones` | `ReactNode` | — | `BotonIcono` a la derecha |
| `linea`, `transparente` | `boolean` | `false` | Modificadores |
| `logo` | `NombreLogo` | firma positiva (negativa en `<Negativo>`) | |

```tsx
<Cabecera titulo="Elige tus números" subtitulo="Moto Yamaha MT-03 2027" linea alVolver={volver}
  acciones={<BotonIcono icono="compartir" etiqueta="Compartir" />} />
```

Accesibilidad: el título es encabezado; 56 px de alto con botones de 48.

### BarraPestanas

Clase: `cl-tabbar`, `--negativo`, `__crear`, `__aviso`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `conjunto` | `"compradores" \| "rifadores"` | — | Descubrir, Rifas, Boletos, Mensajes, Perfil · Inicio, Mis rifas, Crear, Mensajes, Perfil |
| `activa` | `ClavePestana` | — | Pestaña seleccionada |
| `alCambiar` | `(clave) => void` | — | |
| `insignias` | `Partial<Record<clave, number>>` | — | `{ mensajes: 3 }` |
| `negativo` | `boolean` | `false` | Sobre video (también se invierte dentro de `<Negativo>`) |
| `margenInferior` | `number` | `0` | Margen seguro inferior |

```tsx
<BarraPestanas conjunto="compradores" activa="rifas" alCambiar={ir} insignias={{ mensajes: 3 }} margenInferior={insets.bottom} />
```

Accesibilidad: `tablist` con `tab` seleccionado; la insignia se anuncia «Mensajes, 3 sin leer». La activa va en negro y seminegrita, nunca en verde. Con Expo Router úsala como `tabBar` propio de `Tabs`.

### Pestanas y Segmentado

Clase: `cl-pestanas` y `cl-segmentado`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `pestanas` / `opciones` | `{ clave; etiqueta; cuenta? }[]` | La cuenta (Pestanas) va en mono |
| `activa`, `alCambiar` | | Estado |
| `etiqueta` | `string` | Nombre del tablist (obligatorio en Segmentado) |

```tsx
<Segmentado etiqueta="Estado de las rifas" opciones={[{ clave: "activas", etiqueta: "Activas" }, { clave: "pasadas", etiqueta: "Pasadas" }]} activa={v} alCambiar={setV} />
```

Accesibilidad: `tablist`/`tab` con `selected`. Pestañas de 48 de alto que se desplazan de lado; el segmentado es una píldora con la activa en blanco y sombra 1.

### Chips y Chip

Clase: `cl-chips` (o `cl-sugerencias`), `cl-chip`, `__cuenta`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `Chips.etiqueta` | `string` | Nombre del grupo |
| `Chips.sugerencias` | `boolean` | Chips del chat (borde discontinuo) |
| `Chip.seleccionado` | `boolean` | En negro, `selected` |
| `Chip.icono`, `iconoFinal` | `NombreIcono` | 16 px |
| `Chip.cuenta` | `number \| string` | En mono |
| `Chip.discontinuo` | `boolean` | Borde discontinuo suelto |
| `Chip.onPress`, `deshabilitado` | | |

```tsx
<Chips etiqueta="Categorías">
  <Chip seleccionado onPress={() => filtrar("todas")}>Todas</Chip>
  <Chip cuenta={12} onPress={() => filtrar("motos")}>Motos</Chip>
</Chips>
```

Accesibilidad: 40 px a la vista con 48 de área táctil (`hitSlop`).

### Pasos y BarraPasos

Clase: `cl-pasos`, `cl-paso.is-hecho|is-actual|is-observacion|is-pendiente` y `cl-pasos-barra`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `Pasos.pasos` | `{ titulo; detalle?; fecha?; estado }[]` | `estado`: hecho, actual, observacion, pendiente |
| `BarraPasos.actual`, `total` | `number` | «Paso 2 de 6» en mono |
| `BarraPasos.titulo` | `string` | Nombre del paso |
| `BarraPasos.nota` | `string` | Algo corto a la derecha («Guardado 09:41»). Con esta prop, el nombre va junto al paso: «Paso 2 de 6 · Números y precio». |

```tsx
<Pasos pasos={[{ titulo: "Enviada a revisión", fecha: "28/11/2026 10:42", estado: "hecho" }, { titulo: "Radicada", estado: "actual" }]} />
<BarraPasos actual={2} total={6} titulo="Números y precio" />
```

Accesibilidad: lista donde cada paso se lee completo («Paso 1: Enviada a revisión, hecho, 28/11/2026 10:42»). El hecho va en Verde Trébol con la marca en tinta. La barra es `progressbar` con su valor.

## Rifa

### TarjetaRifa

Clase: `cl-rifa`, `__cuerpo`, `__nombre`, `__datos`, `__pie`, `__cifras`, `cl-rifa--destacada`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `titulo`, `precio`, `fechaSorteo` | `string` | — | Siempre visibles (datos en mono) |
| `boletos` | `string` | — | «1.000 boletos» (sin progreso, va en los datos) |
| `vendidos`, `total` | `number` | — | Barra de progreso (fina en lista) |
| `premio` | `string` | — | Solo destacada |
| `rifador`, `verificado` | | — | Línea del rifador |
| `destacada` | `boolean` | `false` | Negativo, foto 16:10 y cifras; una por pantalla |
| `etiqueta` | `ReactNode` | — | Etiqueta extra en el pie |
| `nivel` | `"verificada"`, `"cinco"` | `"verificada"` | Qué dice el sello |
| `sello` | `ReactNode` | El sello de su nivel | `null` lo quita |
| `foto`, `accion` | `ReactNode` | marcador, — | Foto y botón (compra en la destacada) |
| `onPress` | `() => void` | — | Toda la tarjeta responde |

```tsx
<TarjetaRifa titulo="Moto Yamaha MT-03 2027" precio="$ 80.000" fechaSorteo="15/01/2027" boletos="1.000 boletos"
  vendidos={640} total={1000} onPress={() => router.push("/rifas/1")} />
```

Accesibilidad: con `onPress` es un solo botón con nombre completo («Moto Yamaha MT-03 2027, boleto $ 80.000, sorteo 15/01/2027, 64 % vendido»). Sin sombra.

### FotoPremio

Clase: `cl-foto`, `--4x3`, `--16x9`, `__nota`. Props: `proporcion` (`"4:3" | "1:1" | "16:9" | "16:10"`, 1:1), `etiqueta` (nota visible en mono), `imagen` (URL), `alt` (nombre accesible), `tamanoIcono` (sale del tamaño de la foto), `categoria` («motos», o un ícono si no es un premio: dibuja la categoría en el marcador sin foto).

```tsx
<FotoPremio proporcion="4:3" etiqueta="FOTO DEL PREMIO" />
```

Accesibilidad: decorativa salvo con `alt`. Nunca fotos de terceros.

### Ilustracion y TarjetaInteres

Los diez dibujos de categoría viven en `@clover/tokens/categorias` y los usan las cinco apps: cambiar uno allí lo cambia en todas. `Ilustracion { categoria; tamano? = 44; sobreTrebol?; sobreOscuro? }` es decorativa. `TarjetaInteres { categoria; texto; elegida; alAlternar }` es la losa de «¿Qué te gusta?»: dibujo, nombre y marca; elegida, a Trébol pleno.

Accesibilidad: es una casilla (`checkbox`) con su nombre y si está marcada; no depende solo del color.

### Etiqueta

Clase: `cl-etiqueta--activa|ganador|exito|pendiente|neutra|alerta|dato`. Props: `tono`, `icono?` (16), `children`.

```tsx
<Etiqueta tono="alerta" icono="error-circulo">Rechazado</Etiqueta>
```

Accesibilidad: el estado se dice con palabra; «ganador» es el único fondo verde (con texto en tinta); «exito» usa verde de texto #00804A; «alerta» va en tinta con borde, nunca roja.

### Verificado

Clase: `cl-verificado`. Props: `etiqueta` («Verificado»), `soloIcono` (el texto pasa a nombre accesible).

```tsx
<Verificado etiqueta="Rifador verificado" />
```

### SelloGarantias y Garantias

Clase: `cl-sello`, `__cuenta`; `cl-garantias`, `__cabeza`, `__item`, `__titulo`, `__detalle`, `__estado`, `.is-pendiente`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `SelloGarantias.nivel` | `"verificada"`, `"cinco"` | «Verificada por Clover» o «5 garantías» |
| `SelloGarantias.resolucion` | `string` | Solo con `nivel="cinco"` y un número real |
| `SelloGarantias.transparente` | `boolean` | Dentro de una tarjeta gris |
| `Garantias.items` | `{ clave; titulo; detalle; icono?; estado?: "lista" \| "pendiente"; comprobante?; alVer? }[]` | Cada garantía |
| `Garantias.titulo` | `string` | «Garantías» |

```tsx
<SelloGarantias nivel="cinco" resolucion={rifa.resolucion} />
<Garantias items={[{ clave: "autorizacion", titulo: "Autorización", detalle: rifa.resolucion, alVer: verComprobante }]} />
```

Accesibilidad: el sello se lee «Garantías 5 de 5»; cada ítem dice su estado («Cumplida», «Pendiente»); con `alVer` es un botón con la pista «Ver comprobante». En negativo y sobre video el sello pasa a translúcido con texto blanco.

### Progreso

Clase: `cl-progreso`, `--fina`, `__barra`, `__texto`. Props: `vendidos`, `total`, `texto` (derecha; por defecto «640 de 1.000»), `etiqueta` («Boletos vendidos»), `fina`.

```tsx
<Progreso vendidos={640} total={1000} />
```

Accesibilidad: `role="progressbar"` con valor 0–100 y texto «64 % vendido, 640 de 1.000»; nunca dice 100 % antes de venderse todo.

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

Accesibilidad: se lee como un solo elemento («Boleto N.º 0427. Moto Yamaha MT-03 2027. Sorteo…»). `QrMarcador { tamano? = 120 }` se exporta aparte.

### CuadriculaNumeros, Numero y LeyendaNumeros

Clase: `cl-numeros`, `cl-numero`, `.is-reservado|is-vendido|is-seleccionado|is-mio|is-ganador`, `cl-leyenda`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `CuadriculaNumeros.numeros` | `{ numero; estado }[]` | estado: libre, reservado, vendido, seleccionado, mio, ganador |
| `CuadriculaNumeros.alAlternar` | `(numero) => void` | Elegir o soltar (solo libres y seleccionados) |
| `CuadriculaNumeros.etiqueta` | `string` | Nombre de la grid |
| `Numero.numero`, `estado`, `onPress`, `estatico`, `ancho` | | Una celda |
| `LeyendaNumeros.items` | `{ estado; texto }[]` | Por defecto disponible, reservado, vendido, tu elección |

```tsx
<CuadriculaNumeros numeros={numeros} alAlternar={alternar} etiqueta="Números de Moto Yamaha MT-03 2027" />
<LeyendaNumeros />
```

Accesibilidad: columnas de al menos 52 px que llenan el ancho (se miden con `onLayout`), celdas de 48 de alto; cada celda es un botón «Número 0405, reservado por otra persona» con `selected` o `disabled`. Los estados se distinguen por forma: reservado discontinuo, vendido tachado, ganador con doble anillo. Seleccionado y ganador: Verde Trébol con texto en tinta. Para miles de números usa `MapaNumeros` (avanzados) o una `FlatList` por bloques.

### Video

Clase: `cl-video`, `__medio`, `__arriba`, `__info`, `__rifador`, `__premio`, `__legal`, `__lateral`, `__accion.is-activo`, `__circulo`, `__seguir`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `titulo`, `rifador`, `rifadorVerificado`, `precio`, `fechaSorteo`, `vendidos`, `total`, `loteria`, `resolucion` | | Datos de la rifa |
| `children` | `ReactNode` | El medio (`VideoView` de expo-video o una imagen); sin él, marcador gris |
| `arriba` | `ReactNode` | Barra de arriba (logo, sonido, buscar) |
| `seguido` / `alSeguir` | | Seguir al rifador |
| `guardado`/`alGuardar`, `alCompartir`, `alPreguntar` | | Acciones laterales (solo aparecen si hay manejador) |
| `guardados`, `compartidos`, `preguntas` | `number` | Conteos sin abreviar |
| `accion` / `alElegir` | | Botón de compra propio o el de siempre («Elegir números») |

```tsx
<Video titulo="Moto Yamaha MT-03 2027" rifador="Motos del Valle S.A.S." precio="$ 80.000" fechaSorteo="15/01/2027 23:00"
  vendidos={640} total={1000} loteria="Lotería de Medellín" resolucion={rifa.resolucion}
  alGuardar={guardar} guardados={1204} alElegir={elegir}>
  <VideoView player={reproductor} style={{ flex: 1 }} />
</Video>
```

Accesibilidad: las acciones laterales se llaman con su conteo («Guardar, 1.204») y `selected` cuando alternan. El velo oscuro (SVG con degradado) solo existe para que el texto se lea. Lleva sello, autorización y la línea de juego responsable.

## Conversación

### Chat y DiaChat

`Chat { etiqueta; children }` (`cl-chat`): `role="log"` que anuncia los mensajes nuevos con cortesía; el desplazamiento lo pone la pantalla. `DiaChat { children }` (`cl-chat__dia`): «HOY» en mono, como encabezado.

```tsx
<Chat etiqueta="Conversación con Motos del Valle S.A.S.">
  <DiaChat>HOY</DiaChat>
  <Burbuja tipo="propia" hora="10:41">Hola. ¿La moto viene con SOAT?</Burbuja>
</Chat>
```

### Burbuja

Clase: `cl-burbuja--propia|ajena|asistente|automatica`, `__autor`, `__hora`. Props: `tipo`, `hora`, `autor` (por defecto «Asistente de Clover» y «Respuesta automática»), `children`.

```tsx
<Burbuja tipo="ajena" hora="10:44">Escríbeme al <DatoOculto>número oculto</DatoOculto></Burbuja>
```

Accesibilidad: el asistente siempre dice «IA» (leído «Inteligencia artificial»). El texto y `DatoOculto` se juntan en un solo párrafo; los bloques (una `TarjetaRifa`) van aparte. La propia lleva la esquina superior derecha recta; las demás, la superior izquierda.

### AvisoBloqueo, DatoOculto y ContextoChat

| Componente | Clase | Props |
| --- | --- | --- |
| `AvisoBloqueo` | `cl-chat__bloqueo` (role=note) | `children`, `titulo` (seminegrita), `icono` («candado») |
| `DatoOculto` | `cl-dato-oculto` | `children` («dato oculto»); se lee «…, bloqueado por seguridad» |
| `ContextoChat` | `cl-chat__contexto` | `titulo`, `detalle` (mono), `onPress` |

```tsx
<ContextoChat titulo="Moto Yamaha MT-03 2027" detalle="$ 80.000 · 15/01/2027" onPress={abrirRifa} />
<AvisoBloqueo titulo="Ocultamos un número de teléfono.">Por tu seguridad, habla y paga solo dentro de Clover.</AvisoBloqueo>
```

### Redactar

Clase: `cl-redactar`. Props: `valor`, `alCambiar`, `alEnviar`, `alAdjuntar?`, `marcador` («Escribe un mensaje»), `deshabilitado`, `margenInferior`.

```tsx
<Redactar valor={m} alCambiar={setM} alEnviar={enviar} alAdjuntar={adjuntar} margenInferior={insets.bottom} />
```

Accesibilidad: la caja se llama «Mensaje»; «Enviar» se apaga sin texto; la tecla de enviar del teclado también envía.

## Perfil

### Avatar

Clase: `cl-avatar`, `--s`, `--l`, `--rifador`. Props: `nombre`, `tamano` (`32 | 40 | 48 | 64 | 72`, 40), `rifador` (esquina ganadora), `imagen` (URL), `iniciales` (por defecto de las palabras con mayúscula: «Motos del Valle S.A.S.» → «MV»), `decorativo`.

```tsx
<Avatar nombre="Motos del Valle S.A.S." tamano={48} rifador />
```

Accesibilidad: imagen con el nombre, u oculta si es decorativa (cuando el nombre ya está escrito al lado). `iniciales(nombre)` se exporta.

### Perfil

Clase: `cl-perfil`, `--fila`, `__cabeza`, `__nombre`, `__alias`, `__cifras`.

| Prop | Tipo | Para qué |
| --- | --- | --- |
| `nombre`, `usuario`, `detalle` | `string` | Textos (usuario en mono) |
| `verificado` | `boolean \| string` | Insignia («Rifador verificado» si `rifador`) |
| `rifador` | `boolean` | Avatar con esquina ganadora |
| `cifras` | `{ valor; etiqueta }[]` | En mono, sin abreviar |
| `acciones` | `ReactNode` | Botones (en tarjeta, al pie; en fila, a la derecha) |
| `variante` | `"tarjeta" \| "fila"` | |
| `avatar` | `ReactNode` | Avatar propio |

```tsx
<Perfil nombre="Motos del Valle S.A.S." rifador verificado usuario="@motosdelvalle · Cali"
  cifras={[{ valor: "3.480", etiqueta: "Seguidores" }]}
  acciones={<><Boton icono="seguir" style={{ flex: 1 }}>Seguir</Boton><Boton variante="secundario" style={{ flex: 1 }}>Escribirle</Boton></>} />
```

Accesibilidad: el nombre es encabezado; cada cifra se lee junta («3.480 Seguidores»). La insignia la pone el sistema.

## Estados, avisos y capas

| Componente | Clase | Props |
| --- | --- | --- |
| `EstadoVacio` | `cl-estado` | `icono` («boleto»), `titulo`, `detalle`, `accion` |
| `EstadoError` | `cl-estado` (role=alert) | `titulo`, `detalle`, `accion`, `codigo` (mono) |
| `Cargando` | `cl-cargando`, `cl-giro` | `texto`, `negativo`, `tamano` (56) |
| `Esqueleto` | `cl-esqueleto`, `--texto`, `--titulo` | `forma` («linea», «titulo», «bloque», «tarjeta»), `ancho`, `alto` |
| `Aviso` | `cl-aviso`, `--exito`, `--alerta`, `--tinta` | `tono` («info»), `icono`, `titulo` (seminegrita), `children`, `accion` |
| `Cuenta` | `cl-cuenta`, `--grande` | `children` («09:42»), `icono`, `grande`, `etiqueta` |
| `Notificacion` | `cl-toast` (role=status) | `children`, `icono` («check»), `accion`, `alCerrar` |
| `BandaEnsayo` | `cl-banda-ensayo` (role=status) | `children` («Ninguna compra es real.») |
| `LineaResponsable` | `cl-responsable` | `children` («Juega con responsabilidad · +18 · Aplican condiciones») |

```tsx
<EstadoError titulo="No pudimos cargar la rifa" detalle="Revisa tu conexión e intenta de nuevo." accion={<Boton onPress={reintentar}>Intentar de nuevo</Boton>} codigo="Código: RED-408" />
<Aviso tono="exito" titulo="Pago aprobado.">Tu boleto N.º 0427 ya está a tu nombre.</Aviso>
<Cargando texto="Cargando rifas" />
<BandaEnsayo />
<LineaResponsable />
```

Accesibilidad: el error de pantalla va en negro con ícono y palabra, nunca en rojo. `Aviso` de alerta es `alert` (región viva asertiva); los demás, `status`. `Cargando` es un `progressbar` ocupado con su texto; el símbolo gira 12° y vuelve (con «reducir movimiento» solo aparece). El `Esqueleto` está oculto al lector y no pulsa con «reducir movimiento». La banda de ensayo dibuja las franjas con un patrón SVG (no hay `repeating-linear-gradient` en React Native). `Cuenta` es `role="timer"`: pásale una `etiqueta` en palabras si el número cambia cada segundo. `Notificacion` no se ubica sola: la pantalla decide dónde flota y cuándo se va.

### Dialogo y HojaInferior

Clase: `cl-velo` y `cl-hoja`.

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `abierto` / `abierta` | `boolean` | — | Visible |
| `alCerrar` | `() => void` | — | Velo, botón cerrar, Atrás (Android) y Escape (web) |
| `titulo` | `string` | — | Nombre del diálogo (h3) |
| `descripcion` (Dialogo) | `string` | — | Bajo el título |
| `extra` (HojaInferior) | `ReactNode` | — | Junto al título (`Cuenta`) |
| `children` | `ReactNode` | — | Contenido (la hoja lo desplaza si no cabe) |
| `acciones` | `ReactNode` | — | Botones al pie |
| `conCerrar` (Dialogo) | `boolean` | `true` | Botón cerrar |
| `cerrarConVelo` | `boolean` | `true` | Tocar el velo cierra |
| `margenInferior` (HojaInferior) | `number` | `0` | Margen seguro |

```tsx
<HojaInferior abierta={a} alCerrar={() => setA(false)} titulo="Confirma tu compra" extra={<Cuenta icono="reloj">09:42</Cuenta>}
  acciones={<><Boton variante="compra" bloque dato="$ 160.000" onPress={pagar}>Pagar</Boton><LineaResponsable /></>}>
  <Resumen filas={filas} total={{ etiqueta: "Total", valor: "$ 160.000" }} />
</HojaInferior>
```

Accesibilidad: `Modal` de React Native con `role="dialog"`, `aria-modal` y `accessibilityViewIsModal` (VoiceOver no sale del diálogo); en la web react-native-web atrapa el foco y cierra con Escape; en Android cierra con Atrás. Con «reducir movimiento» aparecen sin animación. La hoja lleva la esquina superior derecha recta; el diálogo, la esquina ganadora grande. Ambos flotan: sombra 2.

## Listas

| Componente | Clase | Props |
| --- | --- | --- |
| `Lista` | `cl-lista` | `sinLineaFinal`, `children` |
| `ElementoLista` | `cl-lista__fila`, `__texto` | `titulo`, `detalle`, `dato` (mono), `icono`, `final` (por defecto la flecha si hay `onPress`), `onPress` |
| `Resumen` | `cl-resumen`, `__fila`, `__total` | `filas: { etiqueta; valor; fuerte? }[]`, `total?: { etiqueta; valor }` |

```tsx
<Lista sinLineaFinal>
  <ElementoLista icono="perfil" titulo="Datos personales" detalle="Laura Restrepo · laura.r" onPress={abrir} />
  <ElementoLista icono="ojo" titulo="Perfil público" final={<Interruptor etiqueta="Perfil público" etiquetaVisible={false} activo={p} alCambiar={setP} />} />
</Lista>
<Resumen filas={[{ etiqueta: "2 boletos × $ 80.000", valor: "$ 160.000" }]} total={{ etiqueta: "Total", valor: "$ 160.000" }} />
```

Accesibilidad: cada fila es un solo botón de 56 px como mínimo con su nombre completo; cada fila del resumen se lee junta («Total: $ 160.000»). Para listas largas, pon `ElementoLista` dentro de una `FlatList`.

## Utilidades exportadas

- `formatoMiles(n)`: «1.000», «32.000.000».
- `porcentaje(parte, total)`: entero, sin llegar a 100 antes de tiempo.
- `iniciales(nombre)`: «MV».
- `useCampo()`: el contexto de un `Campo`, para controles propios.
- `useReducirMovimiento()`: `true` si la persona pidió reducir movimiento.
- `estiloTexto`, `estiloDato`, `familiaPara`: la escala para estilos propios.
- `LineaPunteada`: línea discontinua de un solo lado (SVG).
- `PESTANAS`: definición de las pestañas de cada conjunto.

## Decisiones propias del móvil

- **Selector** abre una `HojaInferior` con radios: no hay `<select>` nativo común a iOS, Android y web.
- **CodigoVerificacion** usa un solo campo invisible: el lector oye un campo y el autocompletado del SMS funciona en iOS y Android.
- **Perforación del boleto, franjas de la banda de ensayo y velo del video** en SVG: React Native no tiene bordes discontinuos de un solo lado parejos ni degradados CSS.
- **Foco visible** solo en la web (react-native-web da `focused`); en iOS y Android el foco lo dibuja el sistema.
- **Pruebas**: `jest.setup.js` activa «reducir movimiento» por defecto para que los bucles de `Animated` no dejen a `act()` esperando; la prueba de `Cargando` lo apaga para comprobar el giro.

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
<ElementoLista titulo="Motos del Valle S.A.S." detalle="Hola" verificado onPress={abrir} />
```

Accesibilidad: sola es una imagen con nombre «Rifador verificado»; decorativa, se oculta. No hereda el color del texto ni del tema.
