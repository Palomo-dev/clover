# Clover · Rifadores · Web — cómo construir las mesas (fase B)

Lee antes: `clover/SISTEMA.md`, `rweb/base.md`, tu especificación `rweb/fN.md`, `rifa/COMUN.md`, `rifa/CAMBIOS.md` y los textos de la app `rifa/fN.md`. Para el marcado de cada componente, busca su ejemplo en `clover/componentes.html` (es la referencia viva: copia su estructura de clases). Las clases web del armazón están en `rweb/project/extra.css`; un ejemplo armado del marco de escritorio está en `rweb/src/_muestra.html` (menú lateral completo, cabecera, retícula, cifras, barra de progreso).

## Qué puedes escribir

- Solo tus fuentes en `rweb/src/` (nombres que empiecen por tus códigos: `R14-…`) y tu hoja `rweb/project/xN.css` (N = tu flujo; todas tus clases con prefijo `wN-`).
- **Nunca** edites `clover/`, `rweb/project/extra.css`, `rweb/armar.py`, los archivos de otro flujo ni nada fuera de `rweb/`. Si te falta algo común, resuélvelo en tu `xN.css` y dilo en tu informe.

## Una fuente = una mesa

`rweb/src/<nombre>.html`, sin `<html>`, `<head>` ni `<body>`: solo el contenido de la mesa. Primera línea obligatoria:

```
<!-- mesa: R14 · Panel de la rifa · En vivo · 1440 | 1440x1520 | x6 -->
```
(título visible en el lienzo · ancho x alto · tu hoja). Nombres de archivo: `R14-1440`, `R14-1440-compartir`, `R14-390`, sin tildes ni espacios. El título lleva código, nombre, estado si lo hay y ancho.

Arma y fotografía con:
```
python rweb/armar.py --foto R14-1440 R14-390
```
Sale `rweb/project/R14-1440.dc.html` (lo que se publica) y `rweb/fotos/R14-1440.png` con el porcentaje de verde. **Mira cada foto con la herramienta Read** y corrige: texto cortado o con puntos suspensivos donde no debe, desbordes, cosas que se salen de la mesa o quedan tapadas, contraste, alineación, columnas que no cuadran, verde por encima del 10 %. Repite hasta que esté bien. El script avisa si usas un ícono que no existe.

## Reglas del marcado (el lienzo Design lo lee con un analizador estricto)

- Cierra todo elemento no vacío; comillas en todos los atributos; `<img …>`, `<input …>`, `<br>` sin cerrar está bien.
- Nada de `<script>`, `<iframe>`, `{{`, `<style>` dentro de la fuente, ni imágenes externas. Estilos: clases de `clover.css`, `extra.css` y tu `xN.css`; `style="…"` en línea solo para medidas puntuales.
- Íconos **exactamente** así (el script los incrusta): `<svg class="cl-icono cl-icono--20" aria-hidden="true"><use href="#cl-i-NOMBRE"></use></svg>`. Lista de nombres en `clover/SISTEMA.md` («Íconos disponibles»). Si falta uno, dibújalo en línea con trazo 2 px, retícula 24, extremos redondeados.
- Logos disponibles (en `rweb/project/`, úsalos por nombre de archivo, nunca redibujados): `clover_horizontal_positivo_sinfondo.svg`, `clover_horizontal_negativo_sinfondo.svg`, `clover_simbolo_positivo_sinfondo.svg`, `clover_simbolo_negativo_sinfondo.svg`, `clover_simbolo_positivo.svg`; QR de marcador: `qr-marcador.svg`.
- Fotos de premios, videos y documentos: marcadores sobrios (`cl-foto`, `w-placeholder`, `w-vista-previa`) con una nota corta, nunca fotos de terceros.
- Accesible aunque sea maqueta: `<button>`, `<a href="#">`, `<input>` con `<label>`, `aria-label` en botones de solo ícono.
- Barra de progreso: `<div class="cl-progreso"><div class="cl-progreso__barra"><span style="--valor:64%"></span></div>…</div>` (ver `componentes.html`).

## Raíces de cada plantilla

- **Escritorio con menú:** `<section class="w-mesa">` + `<nav class="cl-menu-lateral">` (copia el de `_muestra.html` y cambia el `aria-current="page"` al ítem activo de `base.md` §3.1; en crear rifa, el botón lleva `aria-current="page"`) + `<div class="w-area">` con `<header class="w-cabecera">` y `<main class="w-contenido">`.
- **Crear rifa (R7–R12):** `<section class="w-mesa w-mesa--enfoque">` + `<nav class="w-riel">` + `<div class="w-area">` con cabecera y `<div class="w-crear">` (`w-crear__pasos`, `w-crear__form`, `w-crear__sim`, `w-crear__barra`).
- **Alta (R1–R5 sin cuenta):** `<section class="w-entrada">` con `<div class="w-entrada__marca cl-negativo">` y `<div class="w-entrada__trabajo">`.
- **Chat:** dentro de `w-area`, `<div class="w-chat">` con `w-chat__bandeja`, `w-chat__hilo`, `w-chat__contexto`.
- **Tabla con detalle:** `cl-panel-area` / `cl-panel-cola` / `cl-detalle` de `clover.css`.
- **Diálogo sobre la pantalla:** al final de la mesa, `<div class="w-velo"><div class="w-dialogo" role="dialog" aria-label="…">…</div></div>`. Panel lateral: `w-panel-der`. Permiso del navegador: `w-permiso`.
- **Web en celular (390):** `<section class="w-movil">` + `<header class="w-cabecera-movil">` + `<div class="w-invitacion">` (texto de `base.md` §7) + `<main class="w-movil__contenido">`.
- Mesas de alto libre: pon el alto real en la cabecera de la fuente; las columnas que se desplazan en el navegador se muestran completas.

## Tipografía y color (resumen; manda el sistema)

Geist 400/600, Geist Mono 500 para precios, fechas, horas, números de boleto, conteos y códigos, sin abreviar. Escala 64/40/28/20/16/12 y dato 14 (mono). Verde Trébol solo para progreso, paso hecho, ganador y destacado; texto verde sobre blanco en `#00804A` (`cl-texto-verde`); nunca texto blanco sobre verde. Rojo solo en errores de formulario. Acción principal negra. Esquina ganadora en tarjetas, etiquetas y contenedores de íconos.
