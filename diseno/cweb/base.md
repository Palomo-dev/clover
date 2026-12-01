# Compradores web · armazón común (base.md)

Lo escribe la sesión de la web de compradores. Vale para `cweb/f1.md`, `f2.md` y `f3.md`. Complementa, no reemplaza:

- `encargo/LEEME.md` (reglas de marca y producto: manda siempre),
- `encargo/pantallas.md` (listado aprobado, C1 a C31),
- `comp/CONTEXTO.md` (vocabulario de componentes, textos fijos y datos de ejemplo de la app móvil; **son los mismos en la web**).

La web no es la app estirada. Mismas pantallas, mismas palabras, otra disposición.

## 1. Para qué existe la web

1. **Llegada por enlace.** Mucha gente abre una rifa desde WhatsApp en el navegador del celular, sin la app y sin cuenta. Ese camino (C2 → C3 → C4 → C5 → C6 → C7, con C8 si algo falla, y C15 para verificar un boleto) tiene que funcionar completo en el navegador, sin obligar a instalar nada.
2. **Escritorio.** Quien ya compra usa pantalla ancha: ver más a la vez (galería y compra juntas, bandeja y conversación juntas, filtros y catálogo juntos).

## 2. Anchos que se entregan

| Ancho | Qué pantallas | Mesa |
| --- | --- | --- |
| **Escritorio 1440 px** | Las 31 (C1 a C31) | 1440 × 900 (primer pliegue). Si la página es más larga, la mesa crece en alto (1440 × N) y se marca el pliegue a 900 px con una línea punteada gris 400 de 1 px y la etiqueta «Pliegue · 900» en Geist Mono 12 gris 600, fuera del contenido. |
| **Web en celular 390 px** | Solo el camino por enlace: C2, C3, C4, C5, C6, C7, C8, C15 | 390 × 844 con la barra del navegador dibujada (§6). Si la página es más larga, mesa libre en alto con el pliegue marcado a 844 px. |

Cada mesa lleva encima, fuera del diseño: código, nombre y ancho, así: **«C2 · Ficha de la rifa · 1440»** (Geist Mono 12, gris 600). Variantes de estado: «C4 · Selector de números · 1440 · Cargando».

## 3. Puntos de quiebre

Solo se dibujan 1440 y 390, pero la especificación debe decir qué pasa entre medias:

| Nombre | Rango | Retícula | Margen lateral | Navegación |
| --- | --- | --- | --- | --- |
| Celular | < 768 px | 4 columnas, medianil 16 | 16 px | Encabezado web (§6). Sin barra de pestañas para visitantes; con cuenta, barra de pestañas de 5 como en la app. |
| Tableta | 768 – 1279 px | 8 columnas, medianil 24 | 32 px | Navegación superior compacta (íconos con texto debajo). Las disposiciones de tres paneles pasan a dos (el panel de contexto se vuelve hoja lateral). |
| Escritorio | ≥ 1280 px | 12 columnas, medianil 24 | centrado en 1200 px | Navegación superior completa (§4). |

**Retícula de escritorio a 1440:** contenedor de 1200 px centrado (márgenes de 120 px), 12 columnas de 78 px con medianil de 24 px. Anchos útiles: 3 col = 282 · 4 col = 384 · 5 col = 486 · 6 col = 588 · 7 col = 690 · 8 col = 792 · 9 col = 894.

Excepciones a ancho completo (sin contenedor de 1200): Descubrir (C17) y Mensajes (C24 a C31), que son de aplicación y ocupan toda la ventana bajo la navegación.

Espaciado vertical: múltiplos de los tokens (`--cl-espacio-*`: 4, 8, 12, 16, 24, 32, 48, 64). Entre secciones de página, 48 o 64. Primer título de página a 48 px bajo la navegación.

## 4. Navegación de escritorio

**Barra superior** (nuevo componente: «Navegación superior»), 72 px de alto, fondo blanco, borde inferior 1 px gris 200, fija arriba al hacer scroll. Dentro del contenedor de 1200:

- Izquierda: firma horizontal positiva de Clover (`marca/logo/clover_horizontal_positivo_sinfondo.svg`), 28 px de alto, enlaza a Descubrir.
- A 48 px de la firma, las pestañas como enlaces de texto, Geist 16: **Descubrir · Rifas · Boletos · Mensajes**. La activa en 600 negro con subrayado negro de 2 px pegado al borde inferior de la barra; las demás en 400 negro. Mensajes lleva contador de no leídos (píldora negra, cifra en Geist Mono blanca, p. ej. `3`).
- Derecha: campo de búsqueda de 320 px con ícono buscar y el texto «Busca una rifa o un premio» (texto solo web; ver §9) · Botón de ícono de notificaciones · Avatar de 32 px con el alias **«laura.r»** y la palabra **«Perfil»** debajo o al lado: es la quinta pestaña. Al abrirlo, menú: Mi perfil, Privacidad, Cuenta y soporte, Intereses, Salir.
- El verde no se usa en la navegación.

**Visitante sin cuenta:** misma barra con **Descubrir · Rifas · Verificar un boleto** y, a la derecha, buscador + Botón secundario «Ingresar». No hay Boletos, Mensajes ni Perfil.

**Navegación reducida de compra** (C5, C6 y C8 en escritorio): sin pestañas ni buscador, para que nadie se salga a medias. Firma a la izquierda · al centro «Pasos con avance» horizontal: **Números · Tus datos · Pago** · a la derecha el Temporizador de reserva y el Botón de texto «Salir de la compra» (pide confirmación con Diálogo de confirmación; los números se liberan). C4 todavía usa la navegación completa. C7 vuelve a la completa.

**Pie de página** (nuevo: «Pie web»), solo en páginas públicas o de consulta (C1, C2, C3, C15, C19, C20, C9, C22 y las de ajustes de Perfil: C16, C21, C23). Fondo gris 50, 1200 de contenedor, 48 px arriba y abajo: firma, enlaces Geist 14 (**Verificar un boleto · Ayuda · Términos y condiciones · Tratamiento de datos**), y la Línea de juego responsable. Nada de redes sociales ni promesas. Mensajes, Descubrir, Asistente y el flujo de compra no llevan pie.

**Entorno de ensayo:** la Banda de ensayo («Entorno de ensayo · Ninguna compra es real») va a todo el ancho por encima de la navegación, 32 px, fija. Basta con dibujarla en una variante (sugerido: C6 · 1440 · Ensayo).

## 5. Cómo se adapta cada tipo de pantalla a 1440

### 5.1 Lista (C1 Rifas, C9 Boletos, C21/C19 secciones de rifas)
- Título de página a la izquierda (Título 1, 40/43) con contador en Geist Mono gris («128 rifas en venta»), orden a la derecha.
- **Filtros en columna izquierda de 3 columnas (282 px), fija al hacer scroll** con Chips de filtro y casillas: categoría, precio por boleto, fecha del sorteo, lotería. En celular son una fila de chips con hoja inferior.
- **Resultados en 9 columnas:** Tarjeta de rifa vertical (foto 4:3 arriba, datos abajo), **3 por fila** (282 px cada una ocupa 3 col de las 9). La tarjeta horizontal compacta solo se usa en listas de una columna (C9).
- C9 en escritorio: lista de una columna de 8 col con Boleto compacto por fila + columna lateral de 4 col con el boleto seleccionado (vista previa) o un resumen («Tienes 4 boletos · 1 sorteo pendiente»).
- Paginación: «Cargar más rifas» (Botón secundario centrado), no scroll infinito, para que el pie sea alcanzable.

### 5.2 Ficha (C2 Ficha, C19 Perfil del rifador, C10 Detalle de boleto, C11 Resultado)
- **Dos columnas: contenido 7 col (690 px) a la izquierda, columna de acción 5 col (486 px) a la derecha, fija (sticky) a 24 px bajo la navegación.**
- En C2: galería a la izquierda (imagen principal 690 × 518, 4:3, con miniaturas de 96 px debajo; la primera miniatura puede ser el video del premio con ícono reproducir), y bajo la galería: descripción, reglas, rifador, preguntas destacadas. A la derecha, la «columna de compra» (nuevo): nombre del premio, valor del premio, precio por boleto, Barra de progreso con vendidos en vivo, fecha y lotería, Sello de garantías compacto, **Botón de compra** «Elegir números» a todo el ancho de la columna, Línea de juego responsable debajo.
- Migas de pan arriba (nuevo: «Migas»): «Rifas / Motos / Moto Yamaha MT-03 2027», Geist 14 gris 600.

### 5.3 Flujo de compra y formularios largos (C4, C5, C6, C31 en página)
- **Principal 8 col (792 px) + resumen lateral 4 col (384 px) fijo.** El «resumen de compra» (nuevo) muestra siempre: rifa (miniatura + nombre), números elegidos en Geist Mono, precio por boleto, cantidad, total, fecha y lotería del sorteo, Temporizador de reserva cuando ya hay reserva, el botón de la acción principal del paso y la Línea de juego responsable.
- El botón de la acción va **en el resumen lateral** (no repetido abajo en el formulario). Solo un botón verde por pantalla.

### 5.4 Formularios cortos y ajustes (C5 si se ve solo, C13, C14, C16, C18, C21, C23, C27, C29)
- **Ajustes de Perfil (C16, C21 edición, C23, C18 edición):** subnavegación lateral de 3 col (Mi perfil · Privacidad · Intereses · Cuenta y soporte) + contenido de 6 col a la derecha, con 1 col de aire. La acción principal (Guardar) al pie del contenido, alineada a la izquierda.
- **Formularios autónomos (C13, C29, C27 y C18 al primer ingreso):** una sola columna centrada de 6 col (588 px) en una página con fondo gris 50 y la tarjeta en blanco, o como diálogo modal de 588 px sobre la página atenuada (C27, C29 y C18 al primer ingreso van como **diálogo**: se abren encima de donde estaba la persona).
- Etiquetas encima del campo, campos de 48 px, ancho completo de la columna; dos campos por fila solo si son cortos y relacionados (nombre / documento).

### 5.5 Chat (C24 a C31)
- **Tres paneles a toda la ventana bajo la navegación (alto 828 en la mesa de 900):**
  - Bandeja 360 px a la izquierda (borde derecho gris 200): buscador, filtros en Chips (Todos · Rifadores · Compradores · Grupos · Canales), Asistente de Clover fijado arriba, luego Filas de conversación.
  - Conversación, ancho flexible (≈ 720 px): cabecera de 64 px con avatar, nombre, insignia y acciones (reportar, bloquear, más); mensajes con ancho máximo de burbuja 480 px; Barra de escritura abajo.
  - Panel de contexto 360 px a la derecha (nuevo: «Panel de contexto»): con un rifador, la rifa de la que hablan (Tarjeta de rifa + Sello de garantías + Botón «Ver la rifa»); en un grupo, miembros y rifas compartidas; en un canal, la rifa y su estado; con el asistente, «Lo que puede hacer el asistente» y los boletos de Laura. Se puede cerrar.
- C24 (Bandeja) en escritorio = bandeja + estado vacío en el centro («Elige una conversación», sin acción verde) o la primera conversación abierta. Cada pantalla C25–C31 se dibuja con la bandeja visible, para que se lea como una sola aplicación.
- C30/C31: el asistente usa la misma disposición; las tarjetas de rifa dentro del chat miden como máximo 480 px. El formulario de la pasarela en C31 va dentro del hilo, en un bloque de 480 px con borde gris 200 y la leyenda de que es de la pasarela de pagos.
- Sin pie de página.

### 5.6 Video (C17 Descubrir)
- Escenario a toda la ventana bajo la navegación, **fondo negro** (el video es contenido; la navegación sigue blanca arriba).
- **Video vertical 9:16 centrado** en el escenario: alto 780 (900 − 72 − 48 de aire), ancho 439, esquinas 16 px (todas redondeadas; el video no es tarjeta). Controles del video encima: silencio/sonido, pausa, progreso fino blanco abajo.
- **A la derecha del video, pegada a él (16 px), columna de Botones de ícono** sobre fondo gris 800, con conteos en Geist Mono blanco: seguir, guardar, compartir, preguntar. Sobre negro el ícono va blanco.
- **Panel lateral de la rifa** (nuevo: «Panel de rifa del video») a la derecha del escenario, 384 px, tarjeta blanca con esquina ganadora: rifador (avatar, nombre, insignia, botón Seguir), nombre del premio, valor del premio, precio por boleto, Barra de progreso (64 %), fecha y lotería, Sello de garantías compacto con número de autorización, **Botón de compra «Elegir números»**, Línea de juego responsable. El número de autorización también va sobre el video (requisito).
- A la izquierda del escenario, flechas «anterior / siguiente» verticales (Botones de ícono blancos sobre gris 800) y la pista: «Usa ↑ y ↓ para cambiar de video» (texto solo web).
- En la web de celular, C17 no se entrega (quien llega por enlace llega a una ficha).

## 6. Web en celular (390 px), camino por enlace

### 6.1 Navegador dibujado
- **Barra del navegador** (nuevo: «Barra del navegador», marcador neutro, no es de Clover): arriba, barra de estado (47 px) y barra de dirección de 52 px en gris 50 con candado y la dirección en Geist Mono 14 gris 600, p. ej. `clover.example/r/moto-yamaha-mt-03` (dominio de ejemplo, marcador). Abajo, franja de 34 px para el indicador de inicio. No dibujar logos de navegadores reales.
- Alto útil real: 844 − 47 − 52 − 34 = **711 px**. Lo que importa (precio, fecha, botón) tiene que caber ahí.

### 6.2 Encabezado web de celular
- 56 px, blanco, borde inferior gris 200: firma horizontal (24 px de alto) a la izquierda; a la derecha Botón de texto «Ingresar» (visitante) o avatar (con sesión), y Botón de ícono compartir en fichas.
- Sin barra de pestañas para visitantes.

### 6.3 Invitación a la app (sobria)
- Componente nuevo: **«Invitación a la app»**. Una sola por pantalla y nunca entre la persona y el pago.
  - En C2 y C3: franja de 56 px bajo el encabezado, fondo gris 50, símbolo de Clover 24 px, texto «Sigue tus boletos en la app de Clover» y Botón de texto «Abrir la app», más cerrar (×). No bloquea, se puede cerrar, no aparece de nuevo en la misma visita.
  - En C4, C5, C6 y C8: **no hay invitación** (no distraer de la compra).
  - En C7 (boleto comprado): tarjeta al final, después de guardar/compartir: «Instala la app para ver el sorteo en vivo y recibir el resultado.» con Botón secundario «Instalar la app». La compra ya está hecha y el boleto vale igual sin la app: decirlo («Tu boleto ya es válido. También te llega por correo.»).
  - En C15: franja como en C2.
- Nunca ventanas emergentes a pantalla completa ni «Descarga la app para continuar».

### 6.4 Barra de compra fija
- En C2 (390): al hacer scroll aparece abajo, sobre la franja del navegador, una barra blanca de 72 px con borde superior gris 200: a la izquierda «$ 80.000 · boleto» en Geist Mono y la fecha del sorteo; a la derecha Botón de compra «Elegir números». La Línea de juego responsable va en la ficha, a la vista sobre el pliegue o pegada encima de la barra (12 px, gris 600).
- En C4 (390): la barra fija muestra cantidad elegida, total y «Reservar» (Botón principal negro o de compra, según comp/).
- En C5 y C6 (390): el botón de la acción va al final del formulario y, además, fijo abajo cuando el formulario es largo.

### 6.5 Sin cuenta
- Quien llega por enlace ve C2, C3 y C4 sin cuenta. La cuenta se pide en C5 (registro o ingreso con código), justo antes de pagar, y los números ya están reservados: decirlo en C5 con el temporizador.

## 7. Estados en web

- **Cargando:** Esqueleto con la misma retícula de la pantalla (columnas, tarjetas, columna de compra). Nunca un spinner a pantalla completa, salvo el símbolo girando 12° en 600 ms en la carga inicial.
- **Vacío:** Estado vacío centrado en la columna de contenido (no en toda la ventana), con su acción.
- **Error:** Estado de error en la zona que falló; la navegación sigue usable.
- **Interacción de escritorio:** hover de tarjeta = borde gris 400 (sin sombra fuerte, sin verde); foco visible = anillo negro de 2 px con separación de 2 px en todo lo interactivo; cursor de mano en tarjetas. Se describen; en las mesas se dibuja el estado de reposo salvo que la variante pida otro.
- **Teclado:** C4 navegable con flechas en la cuadrícula; C17 con ↑/↓; Mensajes con Enter para enviar y Mayús+Enter para salto de línea.

## 8. Verde ≤ 10 % (cómo contarlo en web)

- Mesa 1440 × 900 = 1.296.000 px² → máximo 129.600 px² de verde en el primer pliegue (y en cada tramo de 900 px de una mesa larga).
- Mesa 390 × 844 = 329.160 px² → máximo 32.916 px².
- Presupuesto típico: Botón de compra (≈ 486 × 48 = 23.328), Barras de progreso (8 px de alto), íconos de estado ganador. Nada de fondos o bloques grandes en verde. En el video de C17 el verde solo va en el botón y la barra de progreso.
- Texto verde sobre blanco: siempre Verde Texto `#00804A`. Sobre verde, texto negro.
- Un solo Botón de compra verde por pantalla (ni la navegación, ni las pestañas activas, ni los enlaces llevan Verde Trébol).

## 9. Textos

- **Regla:** títulos, botones, etiquetas, mensajes y estados se copian tal cual de `comp/f1.md`, `comp/f2.md` y `comp/f3.md` (la app móvil). Se cambia la disposición, no las palabras. Si `comp/` no tiene aún el texto, se escribe provisional y se marca **[pendiente de comp/]**.
- **Textos solo web** (no existen en la app; los fija este archivo y se usan iguales en las tres especificaciones):
  - Buscador de la navegación: «Busca una rifa o un premio».
  - Pestaña de visitante: «Verificar un boleto». Botón: «Ingresar».
  - Menú de Perfil: «Mi perfil», «Privacidad», «Intereses», «Cuenta y soporte», «Salir».
  - Navegación de compra: pasos «Números · Tus datos · Pago»; «Salir de la compra»; diálogo: «¿Salir de la compra?» / «Tus números se liberan y otras personas podrán elegirlos.» / «Salir» · «Seguir comprando».
  - Pie: «Verificar un boleto · Ayuda · Términos y condiciones · Tratamiento de datos».
  - Invitación a la app: «Sigue tus boletos en la app de Clover» · «Abrir la app»; en C7: «Instala la app para ver el sorteo en vivo y recibir el resultado.» · «Instalar la app» · «Tu boleto ya es válido. También te llega por correo.»
  - Descubrir: «Usa ↑ y ↓ para cambiar de video».
  - Mensajes sin conversación abierta: «Elige una conversación» / «Tus chats con rifadores, compradores, grupos y canales aparecen aquí.»
  - Migas: «Rifas / {categoría} / {rifa}».
- **Permisos en web** (según `comp/CAMBIOS.md`): los textos de permisos de la app («Abrir ajustes del teléfono», «La cámara está desactivada», Permiso previo) no aplican tal cual. En la web: «Permite el acceso a la cámara en tu navegador.» y «Permite las notificaciones en tu navegador.» con Botón secundario «Intentar de nuevo». Son textos solo web.
- Los cambios posteriores de textos de la app quedan en `comp/CAMBIOS.md`: revísalo antes de construir.
- Si un texto de la app no tiene sentido en escritorio («Desliza hacia arriba», «Toca»), se adapta lo mínimo («Usa ↑ y ↓», «Haz clic» → mejor verbo neutro: «Elige», «Abre») y se anota en Decisiones.

## 10. Componentes nuevos de la web (para pedir a la base o poner en `cweb/extra.css`)

Navegación superior · Navegación reducida de compra · Menú de Perfil · Pie web · Migas · Columna de compra · Resumen de compra (lateral) · Subnavegación de ajustes · Diálogo modal de escritorio (588 px) · Panel de contexto (chat) · Bandeja de tres paneles · Panel de rifa del video · Barra del navegador (marcador) · Encabezado web de celular · Invitación a la app · Barra de compra fija (web celular) · Marca de pliegue (solo en el lienzo).

## 11. Formato de cada especificación (`cweb/f1.md`, `f2.md`, `f3.md`)

En el orden del listado de cada flujo:

```
## C2 · Ficha de la rifa
**Propósito.** Una frase.
**Textos de comp/.** Listo · Parcial · Pendiente (de qué archivo salen).
### 1440
**Mesa.** 1440 × N · navegación (completa / visitante / reducida) · pie sí/no.
**Retícula.** Qué ocupa cada bloque en columnas (p. ej. galería 7 col · columna de compra 5 col fija).
#### Zonas (de arriba a abajo, y de izquierda a derecha dentro de cada fila)
1. …  (componente, texto exacto entre «», datos, medidas cuando importen)
#### Estados
- Normal · Cargando · Vacío · Error · variantes: qué cambia y cuáles se dibujan como mesa aparte.
### 390 (solo C2–C8 y C15)
… igual …
### Componentes
Vocabulario de comp/CONTEXTO.md + nuevos de este archivo (§10); (nuevo) si no está en ninguno.
### Notas
Verde usado y dónde, con cuenta aproximada en px²; accesibilidad; qué cambia respecto a la app y por qué.
```

Al final: **Decisiones y dudas**, **Textos pendientes de comp/** (lista exacta para revisar cuando existan los archivos) y **Componentes nuevos**.

## 12. Decisiones de este armazón

- Perfil vive en el avatar de la navegación (quinta pestaña) y no como texto, para que la barra quepa con el buscador; el avatar lleva la palabra «Perfil» para no perder la etiqueta.
- La pestaña activa se marca con negro (peso y subrayado), no con verde: el verde se reserva para compra y progreso.
- En escritorio el flujo de compra oculta la navegación desde C5 hasta el pago (como la app oculta la barra de pestañas).
- Descubrir y Mensajes son de ancho completo; el resto vive en el contenedor de 1200.
- Dominio de ejemplo `clover.example` en la barra del navegador: es un marcador, no el dominio real.
- La invitación a la app nunca interrumpe la compra y nunca es obligatoria.
