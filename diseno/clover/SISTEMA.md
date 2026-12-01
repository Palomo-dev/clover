# Clover · sistema visual

Base común para las tres sesiones de pantallas (compradores, rifadores y panel). Usa exactamente esto; no inventes estilos.

**Artefacto del sistema de diseño «Clover»:** https://claude.ai/artifact/4qhGvRBJJnFGUg3vdRwx8Y
(README de marca, tokens en dos temas, 26 componentes con vista previa, 30 logos, 88 íconos, gráfica y fuentes. Es privado hasta que el usuario lo comparta).

## Archivos de esta carpeta

| Archivo | Qué es |
| --- | --- |
| `clover.css` | La hoja de estilos única: tokens oficiales `--cl-*`, añadidos y todas las clases `cl-`. Carga las fuentes desde `../marca/fonts/`. |
| `clover-fuentes.css` | Geist y Geist Mono incrustadas en base64 (456 KB). Para artefactos y cualquier página que no alcance `marca/fonts/`. Va **después** de `clover.css`. |
| `iconos.svg` | Sprite con los 8 íconos oficiales y 80 nuevos (`#cl-i-nombre`). Se pega al inicio del `<body>`. |
| `iconos/` | Los 80 íconos nuevos sueltos (tinta #000000), para `<img>` o para Figma más adelante. Los 8 oficiales siguen en `marca/iconos/`. |
| `qr-marcador.svg` | QR de marcador para el boleto (no funcional). |
| `componentes.html` | Galería con cada componente y sus estados. Ábrela con un servidor local (las fuentes no cargan por `file://` en Chrome; con `clover-fuentes.css` igual funciona). |

## Cómo usarlo en una pantalla

### En un artefacto Design (lo normal)

El artefacto no puede leer `../marca/`. Publica junto a cada página, con el mapa `files`, estos archivos con rutas relativas: `clover.css`, `clover-fuentes.css` y los SVG de logo que uses (desde `marca/logo/`). Pega el contenido de `iconos.svg` dentro del `<body>`. Si el tipo Design no acepta archivos sueltos, copia `clover.css` y `clover-fuentes.css` dentro de un `<style>` y los logos como `<img src="data:image/svg+xml;base64,…">` (nunca redibujados).

Las fuentes **tienen** que ir incrustadas en un artefacto: su política de seguridad solo deja cargar fuentes de Google Fonts o `data:`. Por eso existe `clover-fuentes.css`. Si ves la letra del sistema en vez de Geist, falta ese archivo.

### Mesa de celular · 390 × 844

```html
<link rel="stylesheet" href="clover.css">
<link rel="stylesheet" href="clover-fuentes.css">
<body class="cl-app">
  <!-- contenido de iconos.svg -->
  <section class="cl-mesa-movil" aria-label="C1 Rifas">
    <div class="cl-estado-sistema"><span>9:41</span><span class="cl-estado-sistema__iconos"><i></i><i></i><i></i></span></div>
    <header class="cl-cabecera cl-cabecera--marca">
      <img class="cl-cabecera__logo" src="clover_horizontal_positivo_sinfondo.svg" alt="Clover">
      <div class="cl-cabecera__acciones">
        <button class="cl-btn-icono" aria-label="Buscar"><svg class="cl-icono"><use href="#cl-i-buscar"/></svg></button>
      </div>
    </header>
    <main class="cl-contenido">
      <div class="cl-pila">
        <!-- tarjetas cl-rifa, formularios, etc. -->
      </div>
    </main>
    <nav class="cl-tabbar" aria-label="Principal">
      <a href="#"><svg class="cl-icono"><use href="#cl-i-descubrir"/></svg>Descubrir</a>
      <a href="#" aria-current="page"><svg class="cl-icono"><use href="#cl-i-rifas"/></svg>Rifas</a>
      <a href="#"><svg class="cl-icono"><use href="#cl-i-boleto"/></svg>Boletos</a>
      <a href="#"><svg class="cl-icono"><use href="#cl-i-mensajes"/></svg>Mensajes</a>
      <a href="#"><svg class="cl-icono"><use href="#cl-i-perfil"/></svg>Perfil</a>
    </nav>
  </section>
</body>
```

- `cl-mesa-movil` mide 390 × 844 y recorta; `cl-contenido` es la zona que se desplaza, con 16 px de margen lateral. Para una mesa que debe mostrar todo el contenido largo, añade `cl-mesa-movil--libre`.
- Pantallas en negativo (bienvenida, carga, boleto, video): `class="cl-mesa-movil cl-negativo"`.
- Entorno de ensayo: `<div class="cl-banda-ensayo"><b>ENSAYO</b>Ninguna compra es real.</div>` como primer hijo de la mesa, antes de la barra de estado.
- Pie de cualquier pantalla de compra: `<p class="cl-responsable">Juega con responsabilidad · +18 · Aplican condiciones</p>`.

### Mesa del panel · 1440 × 900

```html
<body class="cl-app">
  <!-- contenido de iconos.svg -->
  <section class="cl-mesa-panel" aria-label="A4 Revisión de rifas">
    <nav class="cl-menu-lateral" aria-label="Panel">
      <img class="cl-menu-lateral__logo" src="clover_horizontal_positivo_sinfondo.svg" alt="Clover">
      <a href="#"><svg class="cl-icono cl-icono--20"><use href="#cl-i-tablero"/></svg>Tablero</a>
      <span class="cl-menu-lateral__grupo cl-rotulo">Colas</span>
      <a href="#" aria-current="page"><svg class="cl-icono cl-icono--20"><use href="#cl-i-rifas"/></svg>Revisión de rifas<span class="cl-menu-lateral__cuenta">14</span></a>
      <!-- … -->
      <div class="cl-menu-lateral__usuario">…</div>
    </nav>
    <div class="cl-panel-area">
      <section class="cl-panel-cola">
        <div class="cl-panel-cabecera">…título y exportar…</div>
        <div class="cl-panel-herramientas">…buscador y chips…</div>
        <div class="cl-tabla-envoltura"><table class="cl-tabla">…</table></div>
        <div class="cl-paginacion">…</div>
      </section>
      <aside class="cl-detalle">
        <div class="cl-detalle__cabeza">…</div>
        <div class="cl-detalle__cuerpo">…cl-datos, cl-documentos, cl-pasos…</div>
        <div class="cl-acciones">…motivo y botones…</div>
      </aside>
    </div>
  </section>
</body>
```

- Menú 272 px, cola 736 px, detalle 432 px. La tabla aguanta cinco columnas; mete datos secundarios en `cl-tabla__sub`.
- A2 (tablero) cambia `cl-panel-area` por una cuadrícula de `cl-cifra` y colas resumidas. A12 (fiscalización) quita `cl-acciones` y muestra `cl-solo-lectura`.
- El panel no se escala: la mesa mide 1440 de verdad.

## Clases

**Base:** `cl-app` · `cl-negativo` · `cl-mesa-movil` (`--libre`) · `cl-contenido` · `cl-mesa-panel` · `cl-estado-sistema` · `cl-pila` (`--4`, `--5`) · `cl-fila` · `cl-separador` · `cl-seccion`, `__titulo` · `cl-esquina`, `cl-esquina-s` · `cl-oculto`

**Tipografía:** `cl-display` · `cl-h1` · `cl-h2` · `cl-h3` · `cl-cuerpo` · `cl-cuerpo-fuerte` · `cl-pie` · `cl-dato` · `cl-mono` (combinable con la escala) · `cl-rotulo` · `cl-texto-2` · `cl-texto-verde` · `cl-texto-error` · `cl-enlace` · `cl-centrado` · `cl-balanceado`

**Íconos:** `cl-icono` (`--16`, `--20`, `--32`, `--48`) · `cl-icono-caja` (`--l`, `--tinta`, `--verde`)

**Botones:** `cl-btn` · `--compra` · `--secundario` · `--texto` · `--bloque` · `cl-btn__dato` · `:disabled` · `cl-btn-icono` (`--relleno`, `--tinta`) · `cl-grupo-botones` (`--apilado`)

**Rifa:** `cl-rifa` · `__cuerpo` · `__nombre` · `__datos` · `__pie` · `__cifras` · `cl-rifa--destacada` · `cl-foto` (`--4x3`, `--16x9`, `__nota`) · `cl-tarjeta` (`--gris`)

**Garantías:** `cl-sello` · `__cuenta` · `cl-garantias` · `__cabeza` · `__item` · `__titulo` · `__detalle` · `__estado` · `.is-pendiente`

**Números:** `cl-numeros` · `cl-numero` · `.is-reservado` · `.is-vendido` · `.is-seleccionado` · `.is-mio` · `.is-ganador` · `cl-leyenda`

**Boleto:** `cl-boleto` (`--horizontal`) · `__cuerpo` · `__cabeza` · `__rotulo` · `__rifa` · `__datos` · `__legal` · `__talon` · `__numero` · `__qr` · `__verificacion` · `__codigo` · variable `--cl-boleto-muesca`

**Progreso y estado:** `cl-progreso` (`--fina`) · `__barra` (con `--valor`) · `__texto` · `cl-etiqueta` (`--activa`, `--ganador`, `--exito`, `--pendiente`, `--neutra`, `--alerta`, `--dato`) · `cl-verificado` · `cl-pasos` · `cl-paso` (`.is-hecho`, `.is-actual`, `.is-observacion`, `.is-pendiente`) · `__marca` · `__titulo` · `__fecha` · `__texto` · `cl-pasos-barra` · `__segmentos` · `__texto` · `cl-cuenta` (`--grande`)

**Filtros y vistas:** `cl-chips` · `cl-chip` (`[aria-pressed]`, `__cuenta`) · `cl-segmentado` · `cl-pestanas`

**Formularios:** `cl-campo` · `__etiqueta` · `__ayuda` · `__error` · `.is-error` · `.is-deshabilitado` · `cl-entrada` (`--mono`, `__prefijo`, `__sufijo`) · `cl-codigo` · `cl-casilla` (`__texto`, `.is-error`) · `cl-interruptor` · `cl-carga` · `cl-archivo` (`__nombre`)

**Navegación:** `cl-cabecera` (`--marca`, `--linea`, `--transparente`) · `__titulo` · `__acciones` · `__logo` · `cl-cabecera-grande` · `cl-tabbar` (`--negativo`) · `cl-tabbar__crear` · `cl-tabbar__aviso`

**Video:** `cl-video` · `__medio` · `__arriba` · `__info` · `__rifador` · `__premio` · `__datos` · `__legal` · `__lateral` · `__accion` (`.is-activo`) · `__circulo` · `__seguir`

**Chat:** `cl-chat` · `__dia` · `__bloqueo` · `__contexto` · `cl-burbuja` (`--propia`, `--ajena`, `--asistente`, `--automatica`) · `__autor` · `__hora` · `cl-dato-oculto` · `cl-sugerencias` · `cl-redactar`

**Perfil:** `cl-avatar` (`--s`, `--l`, `--rifador`) · `cl-perfil` (`--fila`) · `__cabeza` · `__nombre` · `__alias` · `__cifras`

**Estados y avisos:** `cl-estado` · `__titulo` · `__texto` · `__codigo` · `cl-cargando` · `__texto` · `cl-giro` (`--una`) · `cl-esqueleto` (`--texto`, `--titulo`) · `cl-aviso` (`--exito`, `--alerta`, `--tinta`) · `cl-toast` · `cl-banda-ensayo` · `cl-responsable`

**Listas y hojas:** `cl-lista` · `__fila` · `__texto` · `cl-resumen` · `__fila` · `__total` · `cl-hoja` · `cl-velo`

**Panel:** `cl-menu-lateral` · `__logo` · `__grupo` · `__cuenta` · `__usuario` · `cl-panel-area` · `cl-panel-cola` · `cl-panel-cabecera` · `cl-panel-herramientas` · `cl-tabla-envoltura` · `cl-tabla` · `__dato` · `__num` · `__principal` · `__sub` · `cl-paginacion` · `cl-detalle` · `__cabeza` · `__cuerpo` · `cl-datos` (`--una`) · `cl-documentos` · `cl-acciones` · `__botones` · `cl-solo-lectura` · `cl-cifra` · `__valor` · `__nombre`

**Íconos disponibles** (`#cl-i-…`): oficiales `boleto balota sorteo premio fecha ganador verificado compartir`; nuevos `descubrir rifas mensajes perfil inicio mis-rifas crear buscar filtro ordenar cerrar atras adelante abajo arriba mas menos check mas-opciones menu editar eliminar copiar descargar subir enviar adjuntar enlace azar reproducir pausa volumen silencio guardar seguir siguiendo preguntar reportar bloquear alerta info check-circulo error-circulo reloj historial notificaciones candado ojo ojo-tachado ajustes salir documento factura derechos-pagados poliza autorizacion tarjeta banco cedula prueba-vida qr escanear camara imagen video video-revisado etiqueta fijar ubicacion celular correo usuarios canal asistente automatica tablero finanzas entregas bitacora auditar`.

## Decisiones que tomé por mi cuenta

Donde el manual y los tokens difieren, mandan los tokens:

1. **Esquina ganadora de 16 px**, no 14 (página 22 del manual). Botones de **48 px**, no 44.
2. **Pie y etiquetas en peso 500** (token), aunque el manual pide «máximo dos pesos». Queda así: 600 titulares, 400 lectura, 500 solo en `cl-pie` y en Geist Mono.

Lo que no estaba definido y elegí lo más sobrio:

3. **Grises añadidos** 300 (#BFBFBF), 500 (#808080) y 700 (#3D3D3D) para completar 50–900. El 500 es el borde de campos, casillas y celdas porque el 400 no llega a 3:1.
4. **Escala estricta**: ningún tamaño de Geist fuera de 64/40/28/20/16/12; los 14 px solo existen en Geist Mono (dato). Etiqueta de campo = estilo «Pie y etiquetas» (12/17).
5. **Alias semánticos** (`--cl-fondo`, `--cl-texto`, `--cl-accion`…) que cambian dentro de `cl-negativo`; en el artefacto son dos temas: Papel y Tinta.
6. **Esquinas ganadoras con nombre**: `--cl-forma-esquina-s/m/l` (8, 16, 24).
7. **Dónde va la esquina ganadora**: tarjetas, boletos, etiquetas, sellos, celdas de número, contenedores de íconos, avisos, hoja inferior y avatar de rifadores y empresas. Campos de texto con 8 px en las cuatro esquinas; avatar de personas redondo.
8. **Burbujas de chat**: la propia con la esquina superior derecha recta (coincide con la marca); la ajena, la del asistente y la automática con la superior izquierda recta, como reflejo, para que se lea quién habla.
9. **Chips de 40 px** a la vista con área táctil de 48 (no son botones de acción).
10. **El rojo solo en formularios**: «Rechazado», «Riesgo alto», «Con observaciones» y los errores de pantalla van en tinta con borde, ícono y palabra.
11. **Verde reservado**: «Ganador», «Destacada», números seleccionados, paso hecho, progreso y botón de compra. «Autorizada», «Pagado», «Verificado» usan Verde Texto (#00804A) como texto e ícono, sin fondo verde. La pestaña activa va en negro, no en verde.
12. **Sello compacto** = «Garantías 5/5» con el ícono verificado; el detalle está en el sello completo.
13. **Destacada en negativo**, una por pantalla (como en la página 22).
14. **Boleto vertical** para el celular (cuerpo negro arriba, talón blanco abajo, muesca en el centro de la perforación) y horizontal como versión principal del manual. La muesca toma el color del fondo con `--cl-boleto-muesca`.
15. **Números de boleto con cuatro cifras** siempre («0427»), como en los datos de ejemplo, aunque la rifa tenga 1.000 boletos.
16. **Cuadrícula**: estados distinguibles sin color (reservado discontinuo, vendido tachado). Añadí `is-mio` y `is-ganador`.
17. **Velo oscuro sobre el video** (degradado de negro) solo para legibilidad; el manual prohíbe degradados en el logo, no aquí.
18. **Banda de ensayo** en franjas negras y gris 800, con la etiqueta «ENSAYO» en mono.
19. **Giro de carga**: 0° → 12° en 600 ms y vuelve, en bucle; `cl-giro--una` para el giro único al revelar un ganador.
20. **Firma horizontal a 112 px** en cabeceras y boleto (el mínimo es 96; los SVG traen su margen de protección). Sobre el video, 104 px.
21. **Íconos nuevos** dibujados como trazo de 2 px (los oficiales vienen como contorno relleno; a la vista son iguales). Póliza = paraguas, autorización = sello de caucho, asistente = robot, respuesta automática = rayo. El asistente no usa la estrella porque esa es «ganador».
22. **Sombras** solo para lo que flota (hoja inferior, aviso emergente, boleto).
23. **Panel**: menú de 272 px y detalle de 432 px para que la cola tenga 736 px; tabla de cinco columnas máximo.

## Lo que quedó débil o falta

- **Calendario** para elegir la fecha del sorteo (R9): no hay componente; armarlo con `cl-numeros` como cuadrícula de días o con `cl-lista`.
- **Gráficas** del tablero y finanzas (A2, A7): solo existe `cl-cifra`; no hay estilo de gráfica de barras o línea.
- **Simulador de costos** (R8): no es un componente; usar `cl-resumen` + `cl-aviso--alerta`.
- **Visor de cámara / escáner QR** (C13, C15, R3): solo el ícono `prueba-vida`/`escanear` y `cl-carga`; falta el marco de cámara.
- **Mapa de números del rifador** (R14) en tamaño denso: `cl-numeros` está pensado para tocar (48 px); un mapa de 1.000 números necesita una variante mini.
- **Formulario de la pasarela de pago** dentro del chat (C31): usar `cl-campo` dentro de una `cl-hoja`, con un rótulo que diga que es de la pasarela.
- El ícono **ajustes** (engranaje) quedó algo genérico.
- No pude ver el artefacto en vivo (pide iniciar sesión en el navegador integrado); sus vistas previas sí las probé localmente con los mismos archivos.
