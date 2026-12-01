# Compradores · cómo se construyen las pantallas (fase B)

Vale para los tres subagentes de construcción. Lo escribe la sesión de compradores.

## Qué haces

Conviertes en HTML las pantallas especificadas en tu `comp/fN.md`, una **mesa de trabajo de 390 × 844** por pantalla y por estado clave, usando el sistema de diseño de la base. Es diseño visual con datos de ejemplo, no código de producción: sin JavaScript.

Lee antes de escribir (rutas relativas a la carpeta raíz compartida):
1. `clover/SISTEMA.md` completo: plantilla de mesa, todas las clases `cl-`, íconos disponibles y decisiones de la base. **Manda sobre tu especificación en lo visual** (medidas, colores, radios, la barra de pestañas de 64 + 20 px, la pestaña activa en negro, verde solo donde la base lo pone).
2. `clover/componentes.html`: el marcado real de cada componente. Busca ahí (con Grep o por secciones; pesa 160 KB) el HTML de cada componente antes de usarlo y cópialo. No inventes estructuras que la base ya resuelve.
3. `clover/clover.css` cuando dudes de qué hace una clase.
4. `comp/CONTEXTO.md`, sobre todo «Acuerdos de la unificación» y los datos de ejemplo.
5. Tu especificación, `comp/fN.md`: textos exactos, zonas, estados. **Copia los textos tal cual**; si tienes que cambiar uno, anótalo en tu informe (yo lo llevo a `comp/CAMBIOS.md`).

## Dónde escribes (solo ahí)

- Un fragmento por mesa en `comp/p/`: `C17.html` para el estado principal y `C17-a-cargando.html`, `C17-b-ensayo.html`… para los otros estados de esa pantalla. La letra ordena los estados.
- Tus estilos extra en tu propio archivo: flujo 1 → `comp/x1.css` (clases `c1-…`), flujo 2 → `comp/x2.css` (`c2-…`), flujo 3 → `comp/x3.css` (`c3-…`). Solo lo que la base no tiene, usando las variables `--cl-*` de `clover.css` (nunca colores sueltos fuera de los tokens). Nadie edita `clover/`, `comp/extra.css`, `comp/armar.py` ni los archivos de otro flujo.
- No toques `marca/`, `encargo/`, `clover/`, `rifa/`, `panel/`, `cweb/`.

## Forma de cada fragmento

```html
<!-- C4 · Selector de números · Normal -->
<section class="cl-mesa-movil" aria-label="C4 Selector de números">
  <div class="cl-estado-sistema"><span>9:41</span><span class="cl-estado-sistema__iconos"><i></i><i></i><i></i></span></div>
  …
  <div class="cx-inicio" aria-hidden="true"></div>   <!-- solo si la mesa NO lleva cl-tabbar -->
</section>
```

- Primera línea: comentario con `código · nombre · estado`. Si la mesa necesita mostrar todo un contenido largo, usa `class="cl-mesa-movil cl-mesa-movil--libre"` y añade el alto exacto al comentario: `<!-- C2 · Ficha de la rifa · Completa | alto: 1880 -->` (el alto debe cubrir todo el contenido; míralo en la captura).
- Una sola raíz `<section>`. Cierra todos los elementos, comillas en todos los atributos, sin `<script>`, sin `onclick`, sin `{{`.
- Íconos: `<svg class="cl-icono" aria-hidden="true"><use href="#cl-i-nombre"/></svg>` con los nombres de `SISTEMA.md`. Si falta uno, dibújalo en línea como `<svg viewBox="0 0 24 24">` con trazo de 2 px, extremos redondeados, `stroke="currentColor"`, `fill="none"`.
- Logos: `<img src="clover_horizontal_positivo_sinfondo.svg" alt="Clover">` con el nombre exacto de un archivo de `marca/logo/` (sin ruta). Nunca redibujados.
- QR: `<img src="qr-marcador.svg" alt="Código QR del boleto 0427">`.
- Fotos de premios: marcador sobrio de la base (`cl-foto` con su nota), nunca fotos.
- Pantallas sin barra de pestañas: termina con `<div class="cx-inicio" aria-hidden="true"></div>` (indicador de inicio, ya definido en `comp/extra.css`).
- Hoja inferior abierta: la pantalla de fondo, encima `cl-velo` con `cl-hoja` dentro (mira `componentes.html`).
- Banda de ensayo (donde tu especificación la pide): `<div class="cl-banda-ensayo"><b>ENSAYO</b>Ninguna compra es real.</div>` como primer hijo de la mesa. El texto acordado es «Entorno de ensayo · Ninguna compra es real»; usa el marcado de la base y anota la diferencia si la ves.
- Línea de juego responsable: `<p class="cl-responsable">Juega con responsabilidad · +18 · Aplican condiciones</p>` en toda pantalla donde se compra o se llega a comprar.

## Mirar cada pantalla renderizada (obligatorio)

Desde la carpeta raíz compartida:

```
python comp/armar.py ver C4            # una pantalla con todos sus estados
python comp/armar.py ver C4-a-tomado   # un estado
python comp/armar.py ver f1            # todo tu flujo
```

Genera `comp/ver/<nombre>.png` (390 px, con las fuentes reales) e imprime el **porcentaje de verde**. Abre cada PNG con la herramienta Read y míralo de verdad. Corrige hasta que no haya:
- texto cortado, desbordes horizontales ni elementos montados;
- contraste pobre (gris claro sobre blanco, blanco sobre verde: prohibido);
- desalineaciones o márgenes distintos de 16 px a los lados;
- más de **10 % de verde** (el script avisa);
- contenido importante escondido bajo la barra de pestañas o el pie fijo.

No pares en el primer intento: el resultado tiene que verse como un diseño terminado, sobrio y de producto real, fiel a la marca (mucho blanco, firme en negro, poco verde, esquina ganadora).

## Cuántas mesas

Una por pantalla en su estado principal, más una por cada estado que cambie la pantalla de forma visible (los que tu especificación lista como Vacío, Cargando, Error o variantes con otro contenido). Los estados que solo cambian una línea pueden quedarse en la especificación. Calcula de 2 a 3 mesas por pantalla en promedio; las que el encargo marca como críticas, todas las que hagan falta.

## Tu informe final (corto)

Archivos creados en orden, porcentaje de verde de cada mesa, textos que cambiaste respecto a la especificación y por qué, lo que quedó débil y las clases que pusiste en tu `xN.css`.
