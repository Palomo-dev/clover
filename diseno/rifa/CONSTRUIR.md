# Rifadores · cómo construir las pantallas (fase B)

Vale para los cuatro flujos. Léelo entero antes de escribir HTML.

## Qué se construye

Cada pantalla de tu flujo, y sus estados clave, como **mesas de 390 × 844** en HTML local que usan el sistema de diseño de la base. Después el director de rifadores las convierte (con `rifa/armar.py`) en mesas del lienzo Design «Clover · Rifadores · App móvil». Tú **no publicas** nada.

Fuente de verdad del contenido: tu especificación (`rifa/f4.md` … `rifa/f7.md`) y `rifa/COMUN.md` (cifras, nombres, navegación). Usa sus textos **exactos**. Si cambias un título, botón, mensaje o cifra respecto de la especificación, anótalo en tu informe final (el director lo pasa a `rifa/CAMBIOS.md`).

## Archivos

- Base (solo lectura; **nadie la edita**): `clover/SISTEMA.md` (léelo entero), `clover/clover.css`, `clover/componentes.html` (galería de cada componente con su HTML: cópialo de ahí), `clover/iconos.svg` (88 íconos `#cl-i-…`).
- Compartido de rifadores (solo lectura para ti): `rifa/extra.css` (componentes comunes `rx-`: indicador de inicio, barra de acción, teclados, asa, hoja abajo, diálogo del sistema, pantalla de permiso, chips «Regla legal»/«Supuesto», fila de desglose, tarjeta inversa, espera en negativo, banda sin conexión, no leídos). Plantilla: `rifa/p/_plantilla.html`.
- Tuyos (los únicos que escribes):
  - `rifa/p/R01.html` … una página por pantalla de tu flujo (código de dos cifras). Subpantallas y estados van como mesas extra dentro de la misma página.
  - `rifa/eN.css` (N = 4, 5, 6 o 7): lo que la base y `extra.css` no traen. **Todas tus clases con prefijo `rN-`.** Solo tokens de la base (`var(--cl-…)`); ningún color fuera de la paleta.
  - `rifa/iN.svg` (opcional): íconos que falten, como `<svg xmlns="http://www.w3.org/2000/svg" style="display:none"><symbol id="rN-i-nombre" viewBox="0 0 24 24">…</symbol></svg>`; trazo 2 px, extremos redondeados, `stroke="currentColor" fill="none"`. Úsalos con `<use href="#rN-i-nombre"/>`.

## Esqueleto de cada página (copia `rifa/p/_plantilla.html`)

- `<head>`: `../../clover/clover.css`, `../../clover/clover-fuentes.css`, `../extra.css`, `../eN.css`, y `<script src="_base.js" defer></script>` (pega los íconos y define `revisar()`). El `<style>` del body de la plantilla solo acomoda las mesas en local.
- Cada mesa, exactamente así:
  `<section class="cl-mesa-movil" data-mesa="R08a" aria-label="R8 · Números y precio · Normal"> … </section><!--/mesa-->`
  - `data-mesa`: código de dos cifras + letra (`R08a`, `R08b`…), único. Solo letras, números y guion.
  - `aria-label`: «R8 · Nombre del listado · Estado». Es el nombre visible en el lienzo.
  - Termina SIEMPRE en `</section><!--/mesa-->` (sin espacio entre ambos).
  - Pantalla en negativo: `class="cl-mesa-movil cl-negativo"`.
  - Pantalla más alta (solo si el contenido largo es lo que hay que mostrar, p. ej. un desglose completo): `class="cl-mesa-movil cl-mesa-movil--libre" data-alto="1400" style="height:1400px"`. Prefiere 844 y una segunda mesa «desplazada» antes que mesas altas.
- Dentro de la mesa, de arriba a abajo: `cl-estado-sistema` (9:41) · cabecera (`cl-cabecera`, `--marca` con logo, o con atrás y título) · `main.cl-contenido` (lo que se desplaza) · barra de pestañas `cl-tabbar` (Inicio, Mis rifas, Crear, Mensajes, Perfil; íconos `inicio`, `mis-rifas`, `crear` dentro de `cl-tabbar__crear`, `mensajes`, `perfil`; insignia «8» en Mensajes) **o** `rx-barra-accion` en pantallas de pasos · y al final `<div class="rx-indicador"></div>`.
- Hojas inferiores: `<div class="cl-velo"></div>` + `<div class="cl-hoja rx-hoja-abajo"><span class="rx-asa"></span>…</div>` como hijos directos de la mesa. Diálogo del sistema: `rx-dialogo`. Teclado: `rx-teclado` (alfabético con `rx-teclado__fila`/`rx-tecla`, o `rx-teclado--numerico`), ocupando el lugar de la barra de pestañas.
- Logos: `<img src="../../marca/logo/clover_horizontal_positivo_sinfondo.svg" alt="Clover"/>` (en negativo, `clover_horizontal_negativo_sinfondo.svg`; símbolo solo: `clover_simbolo_…`). Nunca redibujados.
- Fotos de premio: marcador sobrio `cl-foto` (gris con ícono premio), nunca fotos.

## Reglas de marcado (para que el lienzo lo entienda; si no, falla en silencio)

1. Cierra todo elemento no vacío; comillas en todos los atributos; vacíos con `/>` (`<img …/>`, `<input …/>`, `<use …/>`).
2. Íconos: `<svg class="cl-icono"><use href="#cl-i-nombre"/></svg>` (nunca `xlink:href`). Decorativos con `aria-hidden="true"`.
3. Nada de `{{`, `<script>`, `<iframe>`, `<template>` ni `<style>` dentro de la mesa. Estilos en `eN.css`, no en línea. Único estilo en línea permitido: `style="--valor:64%"` de la barra de progreso y la altura de una mesa alta.
4. Botones reales `<button>`, enlaces `<a href="#">`, campos `<input>` con `<label for>`; `readonly` en los campos de muestra. Botones solo de ícono con `aria-label`.
5. Nada de JavaScript propio: todo estado es una mesa distinta.

## Reglas de marca que se revisan

- Verde Trébol solo en progreso, éxito, destacados, «Ganador» y botón de compra; **máximo 10 % de cada mesa** (`revisar()` lo mide). En rifadores casi no hay botón de compra: el botón principal es negro. «Autorizada», «Pagado», «Verificado» van en Verde Texto, sin fondo verde (SISTEMA.md, decisión 11). Pestaña activa en negro.
- Texto sobre verde en negro. Rojo `#C62828` solo en errores de formulario (`cl-campo.is-error`, `cl-texto-error`).
- Geist 400/600; todo número, precio, fecha, código y conteo en Geist Mono (`cl-mono`, `cl-dato`), sin abreviar: `$ 80.000`, `15/01/2027`, `N.º 0427`.
- Esquina ganadora en tarjetas, etiquetas, avisos y contenedores de íconos (ya la traen las clases de la base).
- Donde se vende o se empuja a comprar (piezas para compartir, vista previa de lo que ve el comprador): `cl-responsable`.
- Asistente: siempre «Asistente de Clover» con la etiqueta «Inteligencia artificial».
- Una sola acción principal negra por pantalla.

## Cómo revisar (obligatorio, mesa por mesa)

Hay un servidor local en `http://127.0.0.1:8765/` que sirve la carpeta común (la raíz donde están `clover/`, `marca/`, `rifa/`). Tu página: `http://127.0.0.1:8765/rifa/p/R08.html`.

1. Abre **tu propia pestaña** del navegador integrado con `mcp__Claude_Browser__tabs_create` y pasa ese `tabId` en TODAS tus llamadas al navegador (hay otros tres constructores usando el mismo navegador; nunca uses ni cierres pestañas ajenas). Ajusta tu pestaña con `resize_window` (`tabId`, 1700 × 950) para ver varias mesas a la vez.
2. Navega a tu página, espera 1 s, toma captura (`computer` `screenshot`, con `zoom` sobre una mesa para leer texto pequeño) y corre `mcp__Claude_Browser__javascript_tool` con `JSON.stringify(revisar())`: da el % de verde de cada mesa y los elementos que se salen o cortan texto.
3. Corrige texto cortado, desbordes, contraste, alineación y verde > 10 %, y vuelve a mirar. No des una mesa por terminada sin haberla visto.
4. Al terminar, cierra tu pestaña con `tabs_close`.

## Informe final (corto)

Lista de mesas hechas (`data-mesa` y estado), verde máximo medido, qué cambiaste respecto de la especificación (textos o cifras), qué quedó débil y qué componentes agregaste en `eN.css`.
