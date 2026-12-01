# Compradores web · cómo construir las pantallas (fase B)

Vale para los tres flujos. Lo que construyes se ensambla después, automáticamente, en un artefacto Design: si sigues estas reglas al pie de la letra, tu pantalla llega igual al lienzo.

## Qué leer antes de empezar

1. `cweb/base.md`: armazón web (retícula, navegación, tipos de pantalla, celular).
2. **Tu especificación** `cweb/fN.md`: es la fuente principal. Textos, zonas, estados y mesas salen de ahí.
3. `comp/CAMBIOS.md`: cambios de texto de la app posteriores a tu especificación (aplícalos).
4. `clover/SISTEMA.md` y `clover/clover.css`: clases `cl-` que debes usar. Para ver el marcado de un componente, busca su clase en `clover/componentes.html` (Grep) y copia ese marcado.
5. `cweb/extra.css`: la capa web compartida (clases `cw-`: navegación superior, pie, migas, retícula, columna de compra, diálogos, tres paneles de mensajes, escenario de video, navegador del celular, invitación a la app, barra de compra fija).
6. `cweb/plantilla-1440.html` y `cweb/plantilla-390.html`: marcado de referencia de la navegación, el pie, la columna de compra y el navegador del celular. **Cópialo**, no lo reinventes.

## Archivos

- Una mesa = un archivo: `cweb/fN/<CÓDIGO>-<ancho>[-variante].html`. Ejemplos: `C2-1440.html`, `C2-390.html`, `C4-1440-cargando.html`, `C8-1440-vencida.html`. Solo letras sin tilde, cifras y guiones.
- `cweb/fN/indice.txt`: una línea por mesa, **en el orden del listado** y, dentro de cada pantalla, primero 1440 normal, luego sus estados, luego 390:
  ```
  C2-1440.html | C2 · Ficha de la rifa · 1440
  C2-1440-cargando.html | C2 · Ficha de la rifa · 1440 · Cargando
  C2-390.html | C2 · Ficha de la rifa · 390
  ```
  El título es lo que se ve sobre la mesa en el lienzo: código, nombre, ancho y, si aplica, variante.
- Lo que no exista en `clover.css` ni en `extra.css` va en **tu** hoja `cweb/xN.css` (x1, x2 o x3), con clases que empiecen por `cw-fN-`. Enlázala en el `<head>` después de `extra.css`.
- **No edites** `clover/clover.css`, `cweb/extra.css`, las plantillas ni archivos de otro flujo. Si una clase compartida te estorba, sobrescríbela en tu `xN.css` con un selector acotado (`.cw-fN-algo .cw-nav{…}`) y dilo en tu informe.

## Esqueleto de cada archivo

```html
<!doctype html>
<html lang="es-CO">
<head>
<meta charset="utf-8">
<title>C2 · Ficha de la rifa · 1440</title>
<link rel="stylesheet" href="../../clover/clover.css">
<link rel="stylesheet" href="../../clover/clover-fuentes.css">
<link rel="stylesheet" href="../extra.css">
<link rel="stylesheet" href="../x1.css">
</head>
<body class="cl-app cw-lienzo">
<main class="cw-mesa" aria-label="C2 Ficha de la rifa">
  … todo el diseño aquí dentro …
</main>
</body>
</html>
```

- Escritorio: `<main class="cw-mesa">` mide 1440 × 900 y recorta. Si la página es más larga: `class="cw-mesa cw-mesa--libre"` y, como **último hijo** de `main`, `<div class="cw-pliegue" aria-hidden="true"></div>`.
- Celular: `<main class="cw-movil">` (390 × 844) con `cw-navegador` arriba y `cw-inicio` abajo, como en la plantilla; si es más larga, `cw-movil cw-movil--libre` + pliegue.
- Diálogos y velos van **dentro** de `main` (`cw-velo` es absoluto sobre la mesa).
- Entorno de ensayo: `<div class="cl-banda-ensayo"><b>ENSAYO</b>Entorno de ensayo · Ninguna compra es real</div>` como primer hijo de `main`.

## Reglas de marcado (si se rompen, la pantalla falla en el lienzo sin avisar)

- Todo el diseño dentro de `<main>`. Nada de `<script>`, `<style>`, `<iframe>`, `<object>` ni `{{`.
- Cierra todo elemento no vacío. Comillas en **todos** los atributos. Atributos booleanos con valor: `checked="checked"`, `disabled="disabled"`, `selected="selected"`, `readonly="readonly"`.
- Íconos solo así, con nombres de la lista de `clover/SISTEMA.md`:
  `<svg class="cl-icono" aria-hidden="true"><use href="../../clover/iconos.svg#cl-i-buscar"></use></svg>`
- Logos solo con `<img src="../../marca/logo/clover_horizontal_positivo_sinfondo.svg" alt="Clover">` (o la variante que toque: `_negativo_sinfondo`, `clover_simbolo_positivo_sinfondo.svg`…). Nunca redibujados.
- QR: `<img src="../../clover/qr-marcador.svg" alt="Código QR del boleto">`.
- Sin otras imágenes: las fotos de premios son `cl-foto` (marcador gris con ícono de premio).
- `style="…"` en línea está permitido (variables incluidas: `style="--valor:64%"`).
- Controles reales: `<button type="button">`, `<a href="#">`, `<input>` con `<label>`; `aria-label` en botones de solo ícono.

## Reglas de diseño (resumen; manda `encargo/LEEME.md`)

- Solo colores de los tokens (`var(--cl-…)`), nada de hex nuevos. Verde Trébol solo en progreso, éxito, «Ganador», destacados y **un** botón de compra por pantalla. Texto verde sobre blanco = `var(--cl-texto-verde)`. «Tuyo» y el paso actual en negro (ya corregido en `extra.css`).
- Geist 400 y 600; Geist Mono 500 para precios, fechas, números de boleto, conteos y códigos, sin abreviar. Solo tamaños de la escala (64, 40, 28, 20, 16, 12 y dato 14 en mono).
- Esquina ganadora en tarjetas, boletos, etiquetas y contenedores (ya viene en las clases).
- Toda pantalla donde se compra o se empuja a comprar lleva `<p class="cl-responsable">Juega con responsabilidad · +18 · Aplican condiciones</p>`.
- Datos de ejemplo: los de `comp/CONTEXTO.md` y tu especificación. Hoy es 30/11/2026.

## Mirar cada mesa renderizada (obligatorio)

Hay un servidor local en `http://127.0.0.1:8791/` con la carpeta compartida como raíz. Para fotografiar y medir:

```
python "C:/Users/USUARIO/AppData/Local/Temp/claude/5dfe06581115b11b/651bd607-a46c-475d-87f7-060c56174eb8/scratchpad/foto.py" cweb/fN/C2-1440.html cweb/fN/C2-390.html
```

(ejecútalo desde la carpeta compartida). Imprime el tamaño, el % de verde total y el del peor tramo de 900 (o 844) px, y la ruta del PNG. Abre el PNG con la herramienta Read y revisa: texto cortado o solapado, desbordes, cosas recortadas por el borde de la mesa, alineación con la retícula, contraste, huecos vacíos sin sentido, que el texto sea el de la especificación. Corrige y vuelve a fotografiar hasta que esté bien. El verde debe quedar **≤ 10 %** en cada tramo.

## Al terminar

Informe final corto (menos de 200 palabras): cuántas mesas hiciste (1440 y 390), cuáles quedaron débiles o sin hacer, qué decidiste por tu cuenta y si tuviste que sobrescribir algo compartido.
