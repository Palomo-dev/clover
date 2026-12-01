# Compradores web · entrega

**Artefacto Design «Clover · Compradores · Web»:** https://claude.ai/artifact/6P6EveAZVzN63FqhHUtz2F
Es privado hasta que el usuario lo comparta desde el menú Compartir de la página.

30/11/2026 · sesión de la web de compradores.

## Qué hay

- **Escritorio, 1440 px: las 31 pantallas (C1 a C31).** Hay 60 mesas en total, porque se incluyen los estados (cargando, vacío, error) y las variantes.
- **Web en celular, 390 px: las 8 del camino por enlace.** Son C2, C3, C4, C5, C6, C7, C8 y C15, en 10 mesas: C8 tiene dos (pago fallido y reserva vencida) y C15 otras dos (inicial y boleto válido).
- **Portada** con los tres flujos y las convenciones.
- **Total en el lienzo:** 71 mesas. Se agrupan por flujo con un título por grupo y van en el orden de `encargo/pantallas.md`, una fila por pantalla. Cada mesa muestra arriba su código, nombre y ancho («C2 · Ficha de la rifa · 1440»).
- **Retícula:** cada mesa de 1440 trae una guía de 12 columnas (margen 120, medianil 24), oculta por defecto.

## Cómo se verificó

- **Fotos y revisión.** Cada mesa se fotografió en Chrome y se revisó: texto cortado, desbordes, recortes, alineación y contraste. La revisión la hizo primero cada subagente y luego yo, sobre hojas de contacto y muestras a tamaño real.
- **Verde, medido por píxel en cada tramo de pliegue.** Ninguna pasa del 10 %. El peor tramo es el 5,2 % de C6 · 390 y en las de escritorio el máximo es 1,7 %. Cada pantalla tiene un solo botón verde.
- **Línea de juego responsable.** Está en todas las pantallas donde se compra o se empuja a comprar: C17, C1 a C8 y C31, en todas sus mesas y anchos. También aparece en C19, C20, C25, C28 y C30, y en el pie web de las páginas públicas.
- **Conversión al formato del lienzo.** Cada `.dc.html` publicado se abrió en local y se comparó píxel a píxel con su original. Las 71 coinciden: la diferencia máxima es 0,18 %, por suavizado.
- **Lo que no pude ver.** No vi el lienzo dentro de claude.ai, porque el navegador integrado pide iniciar sesión. Lo verificado es el mismo HTML y CSS que se publicó, abierto fuera del editor.

## Archivos

| Ruta | Qué es |
| --- | --- |
| `base.md` | Armazón web: puntos de quiebre, retícula, navegación, tipos de pantalla, celular, textos solo web y decisiones |
| `f1.md`, `f2.md`, `f3.md` | Especificación de cada pantalla, con los textos de `comp/` |
| `f1/`, `f2/`, `f3/` | Una página HTML por mesa, más `indice.txt` con el orden y los títulos |
| `extra.css` | Capa web sobre `clover/clover.css` (que no se tocó). Incluye las clases propias de cada flujo (`cw-f1-`, `cw-f2-`, `cw-f3-`) |
| `plantilla-1440.html`, `plantilla-390.html`, `portada.html` | Marcado de referencia y portada |
| `CONSTRUIR.md` | Reglas de construcción. Desde la fusión, las hojas `xN.css` que menciona ya viven dentro de `extra.css` |
| `herramientas/` | `foto.py` fotografía y mide el verde; `armar.py` ensambla el lienzo; `comparar.py` compara píxel a píxel. Tienen rutas fijas a esta máquina |

## Faltan o quedaron débiles

- **Tableta (768 a 1279):** solo se describe en `base.md`, no se dibuja. C17, C18 y C1 no van a 390, por alcance.
- **Mesas largas:** solo marcan el primer pliegue (900 u 844). C1 · 1440 mide 1.559 por la columna de filtros, C13 · 1.680 y C16 · 2.274.
- **Celular:**
  - En C2, C5 y C6 · 390 la barra de compra fija va dentro del flujo, en el pliegue.
  - C5 · 390 deja un hueco de unos 80 px encima de esa barra.
  - En C6 · 390 se dibuja solo el botón fijo: con el del final, dos verdes caían en el mismo tramo.
- **C30:** la respuesta con la lista de las cinco garantías no cabía y salió. Queda la respuesta con la tarjeta de rifa y su sello de garantías.
- **Chats largos (C28, C30, C31):** los mensajes más viejos quedan cortados arriba, a propósito, como al abrir una conversación larga.
- **Textos provisionales, marcados [pendiente de comp/] en las especificaciones:** 11 en f1, 8 en f2 y 17 en f3. Son textos que solo existen en la web, como el diálogo de compartir en escritorio o «Continuar en el celular».
- **Dudas de producto abiertas:**
  - Si la prueba de vida funciona con la cámara del computador. En C13 la opción por defecto es «Continuar en el celular», con un QR.
  - Retención por ganancia ocasional y plazo para reclamar el premio.
  - Lugar de entrega y teléfono de contacto.

## Decisiones que tomé por mi cuenta

- **Navegación de escritorio:** Descubrir · Rifas · Boletos · Mensajes. Perfil es el avatar con la palabra «Perfil». La pestaña activa va en negro (peso y subrayado), nunca en verde.
- **Visitante:** Descubrir · Rifas · Verificar un boleto, más «Ingresar».
- **Navegación reducida de compra en C5, C6 y C8:** firma, pasos «Números · Tus datos · Pago», temporizador y «Salir de la compra».
- **Ancho de página:** Descubrir y Mensajes ocupan toda la ventana. El resto vive en un contenedor de 1200 px con 12 columnas.
- **Escritorio:**
  - Ficha: 7 + 5 columnas, con la de compra fija.
  - Compra: 8 + 4, con el resumen lateral y la acción en el resumen.
  - Mensajes: tres paneles de 360, flexible y 360.
  - Descubrir: video 9:16 centrado sobre negro y panel blanco de la rifa al lado.
- **Diálogos de 588 px en escritorio** donde la app usa hojas inferiores: C18 al primer ingreso, C27, C29 y las confirmaciones.
- **Celular:**
  - El navegador va dibujado como marcador neutro, con el dominio de ejemplo `clover.example`.
  - La invitación a la app es una franja gris que se puede cerrar, solo en C2, C3 y C15, más una tarjeta después de comprar en C7. Nunca aparece entre la persona y el pago, y nunca es obligatoria.
- **Textos solo web** (fijados en `base.md` §9): buscador, menú de Perfil, pasos de compra, pie, invitación a la app, pista de teclado en Descubrir y permisos del navegador.
- **Colores corregidos en `extra.css` sin tocar `clover.css`:** la celda «Tuyo» y el paso actual van en negro, como acordó `comp/`. `clover.css` los pinta en verde.
- **Código de verificación del 0427:** «CLV-0427-7KQ2», el de `comp/`. `clover/componentes.html` muestra «CLV-7F3K-0427».
- **Contador de Mensajes en la navegación:** cambia entre 3 y 4 según el estado de la bandeja en cada pantalla.
