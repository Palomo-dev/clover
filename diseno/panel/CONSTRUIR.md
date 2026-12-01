# Panel · cómo se construyen las mesas (fase B)

Vale para los tres grupos. Lo que dice aquí manda sobre `COMUN.md` y sobre tu archivo de especificación (`g1.md`, `g2.md`, `g3.md`) cuando choquen.

## 1. Qué escribes y dónde

- Una mesa de trabajo de **1440 × 900** por archivo, como **fragmento HTML** en `panel/fuente/`:
  - `A04.html` es la mesa principal de la pantalla; sus estados aparte se llaman `A04-1-devolver.html`, `A04-2-vacio.html`… (número para el orden, palabra corta sin tildes ni espacios).
  - Línea 1 obligatoria: `<!-- titulo: A4 · Revisión de rifas -->` en la principal y `<!-- titulo: A4 · Revisión de rifas · Devolver con motivo -->` en los estados. Ese título se ve en el lienzo como nombre de la mesa: lleva el código y el nombre de la pantalla.
  - El resto del archivo es el contenido de la mesa, normalmente `<section class="cl-mesa-panel" aria-label="A4 Revisión de rifas">…</section>`.
- Los estilos que la base no trae van en **tu** archivo `panel/estilos/g1.css` (o `g2.css`, `g3.css`), con prefijo `px-` y solo con variables `--cl-*`. Antes de crear uno, mira si ya existe en `clover/clover.css` o en `panel/estilos/comun.css` (diálogo, sugerencia del asistente, doble aprobación, razón de bloqueo, chequeos, historial, medidor, comparador, barra).
- **No toques** `clover/`, `marca/`, `encargo/`, `panel/estilos/comun.css`, `panel/armar.py`, `panel/project/` a mano, ni los archivos de los otros grupos.

## 2. Armar y mirar (obligatorio para cada mesa)

Desde la carpeta raíz del proyecto:

```
python panel/armar.py A04 --foto
```

Esto: une los estilos en `panel/project/extra.css`, envuelve tus fragmentos de A04 en el formato del lienzo (`panel/project/A04*.dc.html`, con fuentes, íconos y estilos), toma la captura en `panel/vista/A04*.png` y mide el verde. Usa `PYTHONIOENCODING=utf-8` delante si la consola muestra caracteres raros.

**Abre cada PNG con la herramienta Read y míralo de verdad.** Corrige y repite hasta que no haya:
- texto cortado o montado, palabras partidas, filas de tabla que se doblan en dos líneas sin querer;
- contenido que se sale de su caja o de la mesa, o una barra de acciones que no se ve;
- contraste flojo (texto gris sobre gris), alineaciones torcidas, espacios desiguales;
- verde Trébol por encima del 10 % (la medición sale en consola; lo normal en el panel es menos del 1 %).

Si una columna no cabe, quítala o pásala a `cl-tabla__sub`; si un detalle es largo, que se desplace dentro de `cl-detalle__cuerpo` y que lo importante quede arriba. Nada de reducir el tamaño de letra fuera de la escala.

## 3. La mesa del panel (base: `clover/SISTEMA.md` y `clover/componentes.html`)

Lee `clover/SISTEMA.md` completo y la sección del panel de `clover/componentes.html` (busca `cl-mesa-panel`): ahí está el marcado de referencia.

```html
<section class="cl-mesa-panel" aria-label="A4 Revisión de rifas">
<!--MENU A4 agomez-->
<div class="cl-panel-area">
  <section class="cl-panel-cola">
    <div class="cl-panel-cabecera">…rótulo «Cola», título cl-h2, conteo en cl-dato, botón secundario…</div>
    <div class="cl-panel-herramientas">…buscador cl-entrada y chips cl-chip…</div>
    <div class="cl-tabla-envoltura"><table class="cl-tabla">…</table></div>
    <div class="cl-paginacion">…</div>
  </section>
  <aside class="cl-detalle">
    <div class="cl-detalle__cabeza">…</div>
    <div class="cl-detalle__cuerpo">…</div>
    <div class="cl-acciones">…motivo y botones…</div>
  </aside>
</div>
</section>
```

- **Menú lateral:** no lo escribas. Pon el marcador `<!--MENU A4 agomez-->` como primer hijo de la sección y el armador mete el menú común con la pantalla activa, los conteos y la persona al pie. Pantallas: A2…A16. Personas: `agomez`, `jtorres`, `crios`, `smejia`, `vortiz`, `dcardenas`; en A12 `<!--MENU A12 fiscal Rifas-->` (la última palabra es la pestaña activa: Rifas, Ventas, Resultados, Derechos o Bitácora). Quién tiene la sesión en cada pantalla: `COMUN.md` §11.4.
- **Medidas de la base:** menú 272, cola 736, detalle 432. En A3, A6, A13 y A16 puedes ensanchar el detalle a 640 con `style="--cl-detalle-ancho: 640px"` en `.cl-panel-area`.
- **No hay barra superior** (esto corrige COMUN §11.1 y lo que digan los g*.md): ni buscador global arriba ni campana. El buscador va en `cl-panel-herramientas`; las alertas viven en A2.
- **Tablas:** cinco columnas como máximo. Lo secundario va en `cl-tabla__sub` debajo del dato principal. Una fila elegida con `aria-selected="true"`. Números y montos a la derecha (`cl-tabla__num`), en `cl-tabla__dato` (Mono). Nombres largos en una línea con `px-una-linea` y un `max-width`.
- **A2 (tablero)** cambia `cl-panel-area` por una cuadrícula propia de `cl-cifra` y colas resumidas. **A10** y **A12** pueden ser tabla a todo el ancho. **A12** no lleva `cl-acciones`: lleva `cl-solo-lectura` y ningún botón que cambie datos.
- **A1** no tiene menú: `<section class="cl-negativo" style="width:1440px;height:900px;…">` con la firma `clover_vertical_negativo_sinfondo.svg` o `clover_horizontal_negativo_sinfondo.svg`.
- **Logos** disponibles junto a las mesas (`src="clover_horizontal_positivo_sinfondo.svg"`, `clover_horizontal_negativo_sinfondo.svg`, `clover_vertical_negativo_sinfondo.svg`, `clover_simbolo_positivo_sinfondo.svg`). Nunca redibujados ni recoloreados.
- **Íconos:** `<svg class="cl-icono cl-icono--20" aria-hidden="true"><use href="#cl-i-NOMBRE"></use></svg>`. Los 88 nombres están en `clover/SISTEMA.md`. La sugerencia del asistente usa `asistente` (nunca la estrella `ganador`).
- **Diálogos:** al final de la sección, después de `cl-panel-area`: `<div class="px-velo"><div class="px-dialogo">…</div></div>` (480 px; `px-dialogo--ancho` 560 px). La mesa de fondo se ve detrás con el velo.
- **Aviso de éxito:** `cl-toast` con `style="position:absolute; right:24px; bottom:24px; z-index:5"`.
- **Estados:** `cl-estado` (vacío y error, con `cl-estado__codigo`), `cl-esqueleto` (cargando), `cl-aviso` (`--alerta`, `--exito`, `--tinta`).

## 4. Etiquetas y color (de `clover/SISTEMA.md`, decisiones 10 y 11)

| Qué | Clase |
| --- | --- |
| Riesgo alto, Rechazado, Con observaciones, Con diferencia, Vencido | `cl-etiqueta cl-etiqueta--alerta` (tinta con borde, ícono y palabra; nunca rojo) |
| Riesgo medio, En revisión, Por radicar, Por aprobar, Aprobación 1 de 2 | `cl-etiqueta cl-etiqueta--pendiente` |
| Riesgo bajo, Vencida, Retirado, Descartado | `cl-etiqueta cl-etiqueta--neutra` |
| En venta, En vivo | `cl-etiqueta cl-etiqueta--activa` |
| Autorizada, Aprobado, Pagado, Conciliado, Premio entregado, Verificado | `cl-etiqueta cl-etiqueta--exito` (Verde Texto, **sin** fondo verde) |
| Ganador (solo el resultado confirmado de un sorteo) | `cl-etiqueta cl-etiqueta--ganador` (único fondo verde permitido) |

- Verde Trébol solo en: «Ganador», barras de progreso de ventas (`cl-progreso`), paso hecho, ícono de éxito del `cl-toast`. Ningún botón verde (en el panel no hay compra).
- Rojo funcional solo en errores de formulario (`cl-campo.is-error`, `cl-texto-error`).
- Tipografía solo con las clases de la base (`cl-h2`, `cl-h3`, `cl-cuerpo`, `cl-cuerpo-fuerte`, `cl-pie`, `cl-dato`, `cl-rotulo`, `cl-mono`). Geist solo 12/16/20/28/40/64; los 14 px solo en Mono. Todo número, monto, fecha, hora, id y código en Mono (`cl-dato` o `cl-mono`), sin abreviar.

## 5. Reglas del formato del lienzo (si fallan, la mesa sale en blanco)

- Cierra cada etiqueta que no sea vacía y pon comillas en todos los atributos. En SVG escribe `<use href="…"></use>`.
- **Nunca** `{{` ni `}}`, ni `<script>`, ni `<iframe>`, ni emojis, ni `url(…)` en estilos en línea, ni imágenes externas.
- Controles reales: `<button>`, `<input>` con `<label>`, `<select>`, `<a href="#">`. Nunca un `<button>` dentro de un `<a>`.
- Estilos en línea con moderación; lo repetido va a tu `gN.css`.
- Datos de ejemplo: los de tu `gN.md` y `COMUN.md` (§6 y §11). Textos en español de Colombia, tuteando; «boleto», «rifa», «sorteo», «rifador».

## 6. Cuántas mesas

Por pantalla: la principal y **como mucho dos** estados aparte, los que tu especificación marque como más importantes (A1 puede tener tres). Si un estado cabe como detalle de la principal (por ejemplo, un aviso dentro del detalle), mejor ahí.

## 7. Al terminar

Arma todas tus pantallas con `--foto` una última vez y responde con: la lista de mesas (archivo y título), el verde de cada una, lo que quedó débil y lo que decidiste por tu cuenta. No publiques nada: el ensamblado y la publicación los hace la sesión del panel.

## 8. Añadido: conteos del menú en una mesa de estado

Si una mesa muestra una cola vacía o un conteo distinto, cámbialo en el marcador: `<!--MENU A13 smejia A13=0-->` (0 oculta el número). Se pueden poner varios: `A7=17 A8=5`.
