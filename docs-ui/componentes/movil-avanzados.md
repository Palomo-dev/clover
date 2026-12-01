# Componentes nuevos en móvil (`@clover/ui-movil`, área `avanzados`)

Lo que el diseño dejó débil y las apps necesitan (`diseno/clover/SISTEMA.md`, «Lo que quedó débil o falta»). No tenían clase `cl-*`: las decisiones de forma están explicadas en cada ficha. **Mismas props que `@clover/ui-web`** (área `avanzados`, de la sesión web); las diferencias de plataforma se marcan como «solo móvil».

```ts
import {
  Calendario, GraficaBarras, GraficaLinea, Simulador, MarcoCamara, MapaNumeros, Pasarela,
  formatoPesos, formatoNumero, aTextoFecha,
} from "@clover/ui-movil";
```

Todo funciona en iOS, Android y Expo para web (react-native-web). Las gráficas y el mapa usan `react-native-svg`, que ya es dependencia de las apps.

Capturas de la galería (Expo para web, puerto 8100): [`capturas/movil-avanzados/`](../capturas/movil-avanzados/).

## Formatos

| Función | Ejemplo | Para qué |
| --- | --- | --- |
| `formatoPesos(n)` | `80000` → «$ 80.000»; `-2240000` → «−$ 2.240.000» | Dinero, igual que la web (signo menos tipográfico) |
| `formatoNumero(n)` | `1000` → «1.000» | Conteos con punto de miles |
| `aTextoFecha(iso)` | «2027-01-15» → «15/01/2027» | Fechas visibles |
| `aTextoLargo(iso)` | «viernes 15 de enero de 2027» | Fechas para lectores de pantalla |

---

## Calendario

Equivale a: nuevo; sigue `r5-cal` de `diseno/rifa/p/R09.html` (R9 · Sorteo).

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `valor` | `string` «AAAA-MM-DD» | — | Fecha elegida |
| `minimo`, `maximo` | `string` «AAAA-MM-DD» | — | Rango que se puede elegir; fuera de él, el día queda apagado y la flecha de mes también |
| `alElegir` | `(fecha: string) => void` | — | Se llama al tocar un día disponible |
| `motivoNoDisponible` | `(fecha) => string \| null \| undefined` | — | Por qué un día no se puede elegir («no juega la Lotería de Medellín»); se lee con el día |
| `conHora` | `boolean` | `false` | Muestra la hora debajo |
| `hora` | `string` «HH:MM» | — | Hora elegida |
| `alElegirHora` | `(hora) => void` | — | Sin él, la hora es de solo lectura (con candado) |
| `horas` | `string[]` | — | **Solo móvil**: horas para elegir como opciones (la web usa un campo de hora) |
| `ayudaHora` | `string` | — | **Solo móvil**: ayuda bajo la hora («La fija la lotería.») |
| `etiqueta` | `string` | «Fecha del sorteo» | Nombre del calendario (se lee con el mes) |
| `etiquetaHora` | `string` | «Hora del sorteo» | Nombre del campo de hora |
| `leyenda` | `boolean` | `true` | Leyenda Disponible / Elegida / No disponible |
| `mesInicial` | `string` «AAAA-MM» | mes de `valor`, de `minimo` o el actual | **Solo móvil**: mes que se abre |
| `style`, `testID` | | | |

```tsx
<Calendario
  valor={fecha}
  minimo="2026-12-11"
  motivoNoDisponible={(f) => (esViernes(f) ? null : "no juega la Lotería de Medellín")}
  alElegir={setFecha}
  conHora
  hora="23:00"
  ayudaHora="La fija la lotería."
/>
```

Decisiones de diseño:

- Cuadrícula de 7 columnas de 48 (336 en total, cabe en 375 − 2 × 16). Cada día es un objetivo de 48 × 48 con una caja visible de 44 en **esquina ganadora pequeña** (8 0 8 8), como `r5-dia`.
- Tres estados que se distinguen sin color: disponible con borde tinta, **elegido relleno de tinta** (texto papel), apagado sin borde y en `texto-3`. El verde no aparece: elegir una fecha no es «algo bueno», es una acción.
- Semana de lunes a domingo, como se usa en Colombia. Días y año en Geist Mono; el nombre del mes en Geist.
- Debajo, siempre, la fecha elegida en **DD/MM/AAAA** (más « · HH:MM» si hay hora), en mono, para que no haya que leerla en la cuadrícula.
- Las fechas se calculan en UTC sobre textos ISO: la zona horaria del teléfono nunca corre un día.

Accesibilidad: cada día es `accessibilityRole="button"` con nombre en palabras («viernes 15 de enero de 2027, elegida» / «…, no disponible: no juega la Lotería de Medellín») y `accessibilityState` `{ selected, disabled }`. Las flechas son `BotonIcono` de 48 con «Mes anterior» / «Mes siguiente» y quedan deshabilitadas fuera del rango. El mes es `header` con región viva: al cambiar se anuncia. Las horas para elegir son `radio` dentro de un `radiogroup`. La fila de días de la semana y la leyenda están ocultas al lector (cada día ya dice su nombre y su estado).

---

## GraficaBarras y GraficaLinea

Equivale a: nuevo (el diseño solo tenía `cl-cifra`). Pantallas: A2, A7 y R14 (ventas por día, avance, recaudo).

### GraficaBarras

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `titulo` | `string` | — | Título visible y comienzo del resumen accesible |
| `descripcion` | `ReactNode` | — | Texto bajo el título (el periodo) |
| `datos` | `{ etiqueta: string; valor: number }[]` | — | Una barra por dato (valores ≥ 0) |
| `formato` | `(v) => string` | `formatoNumero` | Cómo escribir valores y eje; para dinero, `formatoPesos` |
| `resaltada` | `number` | — | Índice de la barra resaltada: la única en verde |
| `nombreEje`, `nombreValor` | `string` | «Periodo», «Valor» | Encabezados de la lista |
| `alto` | `number` | `160` (la web usa 240) | Alto del dibujo |
| `tabla` | `"alternable" \| "visible" \| "oculta"` | `"alternable"` | Lista equivalente: con botón, siempre visible o solo el resumen accesible |
| `style`, `testID` | | | |

### GraficaLinea

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `titulo`, `descripcion` | | | Igual que en barras |
| `series` | `{ nombre; puntos: { etiqueta; valor }[]; resaltada?: boolean }[]` | — | Todas comparten las etiquetas del eje X |
| `formato`, `nombreEje`, `alto`, `tabla` | | | Igual que en barras |

```tsx
<GraficaBarras titulo="Boletos vendidos por día" datos={ventas} resaltada={4} />
<GraficaLinea titulo="Avance de ventas" series={[{ nombre: "Vendidos", resaltada: true, puntos }, { nombre: "Meta", puntos: meta }]} />
<GraficaLinea titulo="Recaudo" series={recaudo} formato={formatoPesos} />
```

Decisiones de diseño:

- SVG propio con `react-native-svg`, sin librerías de gráficas. El ancho se mide con `onLayout`.
- **Gris y tinta por defecto**; el verde solo para lo bueno o lo resaltado. Las barras normales van en `linea-control` (#808080, 3,9:1 sobre papel, cumple el 3:1 de objetos no textuales). La resaltada va en Verde Trébol **con borde tinta** (como `cl-numero.is-seleccionado`), porque el verde solo no llega a 3:1 sobre blanco; su valor se escribe encima.
- Barras con la **esquina ganadora**: arriba a la izquierda redondeada (4), arriba a la derecha recta.
- Líneas que se distinguen sin color: la resaltada en verde de 3 px con puntos de borde tinta; las demás en tinta continua, gris discontinuo (6 4) y gris punteado (2 4). Leyenda con la muestra de cada trazo.
- Ejes y valores en **Geist Mono 12**. Tres marcas (0, mitad y techo «redondo»: 1, 2, 2,5, 5 o 10 por potencia de diez); si la mitad escrita se confunde con otra marca, se omite. Si las etiquetas del eje X no caben, se muestra una de cada *n*, siempre la resaltada.
- Sin datos: una caja gris con «Sin datos todavía.» en lugar de ejes vacíos.

Accesibilidad: el dibujo es una imagen accesible (`accessibilityRole="image"`) cuyo nombre es el **resumen de los datos** («Boletos vendidos por día. Gráfica de barras con 7 datos. Mayor: vi, 64. Menor: lu, 22. Resaltado: vi, 64.»; en línea, de dónde a dónde va cada serie y su máximo). La **vista en lista** es la tabla equivalente de la web: filas de 48 con la etiqueta y el valor en mono, que se leen como «vi: 64, resaltado». El botón «Ver como lista / Ver como gráfica» mide 48 de alto.

---

## Simulador

Equivale a: nuevo; el diseño proponía `cl-resumen` + `cl-aviso--alerta` (R8 · Números y precio).

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `precio` | `number` | — | Precio del boleto, en pesos |
| `boletos` | `number` | — | Boletos emitidos |
| `costos` | `{ etiqueta; valor: number \| (ingresos) => number; detalle? }[]` | — | Costos fijos o calculados sobre lo vendido |
| `alCambiar` | `({ precio, boletos }) => void` | — | Si llega, precio y cantidad se escriben aquí mismo |
| `formato` | `(v) => string` | `formatoPesos` | Cómo escribir dinero |
| `escenarios` | `number[]` (%) | `[100]` | Escenarios de venta: con dos o más, un segmentado «Si vende todo / Si vende el 60 %» |
| `premio` | `number` | — | Si llega, se compara con el mínimo legal del total emitido |
| `minimoPremio` | `number` | `0.4` | Fracción mínima del total emitido que debe valer el premio |
| `titulo` | `string` | «Simulador» | Título |
| `style`, `testID` | | | |

```tsx
<Simulador
  precio={80_000}
  boletos={1_000}
  escenarios={[100, 60]}
  premio={32_000_000}
  costos={[
    { etiqueta: "Derechos de explotación", detalle: "14 % del total emitido", valor: 11_200_000 },
    { etiqueta: "Comisión Clover", detalle: "8 % de lo vendido", valor: (ingresos) => ingresos * 0.08 },
  ]}
  alCambiar={({ precio, boletos }) => …}
/>
```

Decisiones de diseño:

- Ingresos = precio × boletos vendidos del escenario (con la cuenta «1.000 × $ 80.000» debajo, en mono); cada costo con «−»; utilidad = ingresos − costos, en mono de 20.
- Utilidad positiva en **verde de texto** (#00804A sobre papel): es lo bueno. Cero, en tinta.
- **Pérdida**: la fila cambia a «Pérdida» y aparece un aviso **en tinta** (`cl-aviso--tinta`: fondo negro, texto papel, ícono `alerta`) con la palabra y la salida: «Con estos números pierdes $ 2.240.000. Sube el precio, vende más boletos o baja los costos.» Nunca rojo: el rojo es solo de formularios.
- Si el premio no llega al mínimo, un segundo aviso con borde tinta (`cl-aviso--alerta`).
- Los montos dentro de una frase usan espacios duros: «$ 2.240.000» nunca se parte entre líneas.
- Los campos son de 48 de alto, en mono, con teclado numérico; aceptan «90.000» y guardan 90000.

Accesibilidad: cada fila es un elemento que se lee entero («Póliza: menos $ 640.000»); la utilidad es región viva; los avisos son `alert`. El segmentado de escenarios es un `radiogroup` con `radio` y estado `checked`. Los campos tienen `accessibilityLabel` y `accessibilityLabelledBy` con su etiqueta visible.

---

## MarcoCamara

Equivale a: nuevo; el diseño solo tenía los íconos `escanear` / `prueba-vida` y `cl-carga` (C13, C15, R3).

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `modo` | `"qr" \| "documento" \| "rostro"` | — | Forma de la guía |
| `estado` | `"pidiendo-permiso" \| "denegado" \| "listo" \| "leyendo" \| "error"` | — | |
| `instruccion` | `string` | — | Qué hacer, en una frase; se anuncia al cambiar |
| `children` | `ReactNode` | — | La vista de la cámara que pone la app (`CameraView` de expo-camera). El paquete **no** depende de expo-camera |
| `alPermitir` | `() => void` | — | Botón «Permitir la cámara» |
| `alReintentar` | `() => void` | — | «Intentar de nuevo» en `denegado` y `error` |
| `alAbrirAjustes` | `() => void` | — | **Solo móvil**: «Abrir ajustes» en `denegado` (`Linking.openSettings()`) |
| `alUsarArchivo` | `() => void` | — | «Subir un archivo», en todos los estados. En móvil la app abre el selector (en la web recibe el `File`) |
| `mensajeError` | `string` | «Revisa la luz y que no haya reflejos.» | Detalle del error |
| `accionAlterna` | `ReactNode` | — | Otra salida junto a subir un archivo («Escribir el código») |
| `alto` | `number` | `360` | **Solo móvil**: alto del visor |
| `style`, `testID` | | | |

```tsx
<MarcoCamara
  modo="qr"
  estado={estado}
  instruccion="Apunta al QR del talón del boleto"
  alPermitir={pedirPermiso}
  alAbrirAjustes={() => Linking.openSettings()}
  alUsarArchivo={elegirImagen}
  accionAlterna={<Boton variante="texto" icono="editar" onPress={escribir}>Escribir el código</Boton>}
>
  <CameraView style={{ flex: 1 }} onBarcodeScanned={leer} />
</MarcoCamara>
```

Decisiones de diseño:

- **Todo el marco va en negativo** (negro para entrar, como la cámara): las esquinas se ven sobre cualquier imagen y el texto papel siempre tiene contraste. El marco lleva la esquina ganadora grande (16 0 16 16); el visor, la mediana.
- **Guía con la esquina ganadora**: cuatro esquinas de 32 × 4 en papel, tres redondeadas y la superior derecha recta. QR cuadrado (64 % del visor), documento en proporción de cédula ID-1 (1,586:1), rostro en **óvalo** vertical (como la web: una cara no es un documento).
- **Leyendo**: la guía pasa a Verde Trébol (progreso, lo bueno) y un barrido verde recorre el marco en 1,6 s. Con **reducir movimiento** el barrido queda quieto en el centro; el texto «Leyendo…» lo dice igual.
- Permiso, bloqueo y error van **dentro del visor** con un ícono en caja de 64, título y explicación; nunca rojo. «Necesitamos tu cámara» explica para qué se usa según el modo.
- **Siempre hay salida sin cámara**: «Subir un archivo» (botón de texto con ícono `subir`) en todos los estados, más la `accionAlterna` opcional.

Accesibilidad: la instrucción es una región viva; sin visor (permiso, bloqueo, error) sigue existiendo como texto solo para lectores. El error es `alert`. La guía y el barrido están ocultos al lector. Los botones son `Boton` de la base (48 de alto). El marco se anuncia ocupado (`busy`) mientras lee.

---

## MapaNumeros

Equivale a: nuevo; variante mini de `cl-numeros` (R14 · Panel de la rifa).

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `total` | `number` | — | De 100 a 1.000 números |
| `estados` | `Record<string, "vendido" \| "reservado" \| "ganador">` | — | Solo los que no están libres; clave «0427» o «427» |
| `etiqueta` | `string` | — | Nombre del mapa, se lee con el resumen |
| `alElegirBloque` | `(desde: string, hasta: string) => void` | — | Si llega, cada bloque de 100 es un botón |
| `style`, `testID` | | | |

```tsx
<MapaNumeros total={1000} etiqueta="Mapa de números" estados={estados} alElegirBloque={(d, h) => abrir(d, h)} />
```

Decisiones de diseño:

- **Bloques de 100** (10 × 10 celdas de 8 con 1 de aire), como el diseño de R14 y la web; tres bloques por fila en un teléfono de 375. Cada bloque lleva su rango en mono («0400–0499»).
- **No es táctil celda por celda**: solo se mira. Si la app quiere detalle, pasa `alElegirBloque` y cada bloque (no cada celda) se vuelve un botón con flecha.
- **Rinde con 1.000 números**: un SVG por bloque con un `Path` por estado (como mucho 40 trayectos en total), nunca 1.000 vistas. Los trayectos se calculan con `useMemo`.
- Estados que se distinguen sin color: libre con borde gris, reservado con borde tinta discontinuo, vendido relleno de tinta, ganador en Verde Trébol con borde tinta.
- Arriba, el **resumen textual en mono** («640 vendidos, 12 reservados, 348 libres», y «1 ganador» si lo hay) y la leyenda con las cuentas.

Accesibilidad: el resumen se lee con el nombre del mapa («Mapa de números: 640 vendidos, 12 reservados, 348 libres»). Cada bloque se lee entero («Números 0400 a 0499: 64 vendidos, 2 reservados, 34 libres»); si es botón, con rol `button`. La leyenda está oculta al lector porque repite el resumen.

---

## Pasarela

Equivale a: nuevo; el diseño ponía campos de tarjeta en una `cl-hoja` (C31 · Compra guiada en el chat).

| Prop | Tipo | Por defecto | Para qué |
| --- | --- | --- | --- |
| `concepto` | `string` | — | «Boleto 0427 · Moto Yamaha MT-03 2027» |
| `total` | `string` | — | Total ya formateado: «$ 80.000» |
| `medios` | `{ clave: "pse" \| "nequi" \| "tarjeta" \| "daviplata"; etiqueta }[]` | — | Medios que ofrece la pasarela |
| `medio` | `ClaveMedio` | — | Medio elegido; sin él, el botón de pagar está apagado |
| `alElegirMedio` | `(clave) => void` | — | |
| `alPagar` | `() => void` | — | Lleva a la pasarela del proveedor (la app abre su página) |
| `cargando` | `boolean` | `false` | Mientras se abre la pasarela |
| `proveedor` | `string` | — | Quién procesa el pago |
| `style`, `testID` | | | |

```tsx
<Pasarela
  concepto="Boleto 0427 · Moto Yamaha MT-03 2027"
  total="$ 80.000"
  medios={[{ clave: "pse", etiqueta: "PSE" }, { clave: "nequi", etiqueta: "Nequi" }]}
  medio={medio}
  alElegirMedio={setMedio}
  alPagar={() => WebBrowser.openAuthSessionAsync(urlPasarela)}
  proveedor="Wompi"
/>
```

Decisiones de diseño:

- **Nunca pide datos de tarjeta**: no hay ni un campo. Se elige el medio y el botón lleva a la página del proveedor. Es un cambio deliberado frente al dibujo de C31 (que mostraba número, vence y CVV): así Clover y el asistente nunca tocan esos datos.
- Tarjeta con borde (`linea`) y esquina ganadora grande, sin sombra (no flota). Arriba «Pasarela de pagos», «Pago seguro» con candado y el rótulo **«Pago procesado por <proveedor>»**.
- Resumen en caja gris: concepto y total en mono de 20.
- Medios como filas de 56 con ícono (`banco`, `celular`, `tarjeta`) y radio dibujado; el elegido con borde tinta de 2.
- Botón de **compra** (Verde Trébol, texto tinta, nunca blanco) «Ir a pagar $ 80.000», deshabilitado sin medio y ocupado mientras abre.
- Nota: «Pagas en la página segura de <proveedor>. Clover no te pide ni guarda los datos de tu tarjeta ni de tu banco.» y la **línea de juego responsable** al final.

Accesibilidad: los medios son `radio` dentro de un `radiogroup` «Medio de pago», con `checked`. El botón se lee «Ir a pagar $ 80.000 en <proveedor>» y anuncia `busy` mientras abre. El resumen se lee junto («Boleto 0427 · Moto Yamaha MT-03 2027. Total: $ 80.000»).

---

## Notas de implementación

- Usan `Boton`, `BotonIcono`, `Icono`, `Negativo`, `useTema`, `useReducirMovimiento` y `familiaPara` de la base de `ui-movil`. La línea de juego responsable es interna hasta que la base publique `LineaResponsable`.
- Ningún componente importa APIs del navegador: todo pasa por React Native, así corre igual en Expo para web.
- Pruebas: `src/avanzados/*.test.tsx` (jest-expo y Testing Library): roles, nombres, estados, eventos, mono y sin abreviar, 48 de objetivo táctil, sin texto blanco sobre verde, sin rojo en los errores y «reducir movimiento».
