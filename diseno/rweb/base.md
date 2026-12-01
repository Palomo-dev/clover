# Clover · Rifadores · Web — armazón (rweb/base.md)

Fuente común para los cuatro flujos de la web de rifadores (R1 a R28). Orden de autoridad: manual de marca > `encargo/LEEME.md` > `rifa/COMUN.md` (datos, cifras y nombres de la app móvil) > este archivo. Lo marcado **(decisión web)** lo decidió esta sesión; va a `rweb/ENTREGA.md`.

## 1. Qué es la web del rifador

- **Escritorio es la mesa de trabajo.** Crear una rifa con documentos, seguir ventas y responder mensajes se hace mejor con pantalla ancha. Las 28 pantallas se replantean para 1440 px: no es la app estirada.
- **Celular web (390 px) es la puerta de un enlace.** Solo R1, R2, R6, R13 y R14: lo que el rifador abre desde un correo, un SMS o una notificación sin tener la app. Llevan una invitación sobria a instalar la app (§7).
- **Mismas palabras que la app.** Títulos, botones, mensajes, estados y cifras salen de `rifa/f4.md` a `rifa/f7.md` y `rifa/COMUN.md`, tal cual. Cambia la disposición, no las palabras. Solo se escriben textos nuevos donde la plataforma lo exige (arrastrar archivos, cámara web, «Abrir en la app»); van marcados **(texto web)**.
- Sin barra de estado del teléfono, sin barra de pestañas nativa, sin hojas inferiores ni teclado en pantalla: en escritorio las hojas inferiores de la app pasan a **diálogo centrado** (confirmaciones) o **panel lateral derecho** (detalles, selecciones).

## 2. Mesas de trabajo

| Ancho | Alto | Uso |
| --- | --- | --- |
| 1440 | 900 | Por defecto. Columnas con desplazamiento interno, como en un navegador real. |
| 1440 | libre (mín. 900, máx. 1600) | Solo cuando hay que revisar la página completa (p. ej. R12 Resumen y pagos, R18). Se anota en la especificación. |
| 390 | 844 | Web en celular. Alto libre (máx. 1800) si la página se lee entera desplazándose; se anota. |

Cada mesa lleva fuera del lienzo de la pantalla su rótulo: `R14 · Panel de la rifa · 1440` (o `· 390`), y los estados como mesas aparte: `R4 · Estado de la verificación · En revisión manual · 1440`.

## 3. Marco de escritorio (1440)

```
┌──────────┬───────────────────────────────────────────────────────────┐
│ Menú     │ Cabecera de página (72 px)                                 │
│ lateral  │  migas · Título (28/32)            acciones de la página   │
│ 272 px   ├───────────────────────────────────────────────────────────┤
│          │ Contenido (1168 px; márgenes 32; 12 columnas, medianil 24) │
│          │                                                            │
└──────────┴───────────────────────────────────────────────────────────┘
```

### 3.1 Menú lateral (272 px, igual al del panel de administración)

Fondo de superficie (gris 50), borde derecho gris 200. De arriba abajo:

1. Firma horizontal positiva (logo tal cual, 128 px de ancho).
2. Botón principal en píldora, ancho completo: **«Crear rifa»** (negro). Es la pestaña «Crear» de la app convertida en acción. **(decisión web)**
3. Ítems principales (las pestañas de la app, mismo nombre y orden): **Inicio · Mis rifas · Mensajes** (con contador en Geist Mono) · **Perfil**.
4. Grupo «Contenido» **(decisión web: rótulo de grupo)**: **Videos** (R20, R21) · **Preguntas** (R26, con contador).
5. Grupo «Herramientas»: **Asistente de Clover** (con la etiqueta «Inteligencia artificial») · **Respuestas automáticas** (R28).
6. Grupo «Cuenta»: **Historial y cuenta** (R18) · **Datos bancarios** (R5).
7. Al pie: cupo del mes («Te queda 1 rifa en noviembre», cifra en mono) y la ficha del usuario: avatar, «Motos del Valle S.A.S.», insignia de verificado (la pone el sistema).

Ítem activo: fondo blanco, borde gris 200, texto 600; nunca verde. Íconos de 20 px, oficiales o de `clover/iconos/`.

Qué ítem está activo en cada pantalla:

| Ítem | Pantallas |
| --- | --- |
| Inicio | R6 |
| Mis rifas | R13, R14, R15, R16, R17 |
| Crear rifa (botón en estado presionado) | R7 a R12 |
| Mensajes | R22, R23, R24, R25 |
| Perfil | R19 |
| Videos | R20, R21 |
| Preguntas | R26 |
| Asistente de Clover | R27 |
| Respuestas automáticas | R28 |
| Historial y cuenta | R18 |
| Datos bancarios | R5 (cuando ya tiene cuenta; en el alta no hay menú) |

### 3.2 Cabecera de página (72 px)

- Izquierda: migas en 12/17 gris 600 (p. ej. «Mis rifas / Moto Yamaha MT-03 2027») y el título de la pantalla en 28/32, 600.
- Derecha: acciones de la página (máximo una principal en negro), campana de notificaciones y el botón del **Asistente de Clover** (ícono asistente) que abre el panel del asistente (§5.6).
- Línea inferior gris 200 solo cuando el contenido se desplaza por debajo.

### 3.3 Retícula del contenido

- Área de contenido: 1168 px; márgenes laterales 32 px → 1104 px útiles; 12 columnas, medianil 24 px.
- Espacios verticales en la escala del token: 8 · 12 · 16 · 24 · 32 · 48.
- Ancho de lectura máximo para formularios: 640 px (8 columnas). Nunca un campo de texto a 1104 px.
- Tarjetas con esquina ganadora (16 px; superior derecha recta). Tablas sin esquina ganadora en el contenedor de la tabla, sí en su tarjeta envolvente.

## 4. Puntos de quiebre

Se diseñan 1440 y 390; los intermedios se describen para desarrollo.

| Rango | Menú | Cambios |
| --- | --- | --- |
| ≥ 1280 | Menú lateral 272 completo | Diseño de referencia (1440). |
| 1024–1279 | Riel de íconos de 72 px con nombre al pasar el cursor | El simulador del asistente de creación se mantiene a la derecha a 320 px; los paneles de detalle bajan a 400 px. |
| 768–1023 | Menú en cajón (botón en la cabecera) | Dos columnas como máximo: el simulador pasa a una barra fija inferior plegable con «Pagas por adelantado» y el neto; el chat muestra bandeja o conversación, no las dos. |
| < 768 | Cabecera web móvil (§6) | Una columna. Solo se diseñan R1, R2, R6, R13 y R14. El resto, si se abre en celular, muestra la versión de una columna con la invitación a la app. |

## 5. Plantillas de pantalla

Cada pantalla declara una plantilla. Medidas a 1440.

### 5.1 Entrada (alta: R1 a R5 cuando aún no tiene cuenta)

Sin menú lateral. «Negro para entrar, blanco para elegir»:
- **Columna de marca** a la izquierda, 560 px, en negativo (fondo negro): firma horizontal negativa, el paso del alta y, en R1, el título grande. En R2 a R5, un indicador vertical del alta: **Cuenta · Identidad · Estado · Banco** **(decisión web: nombres cortos de los pasos; si `rifa/f4.md` los nombra, se usan esos)**. Verde solo en el paso hecho (marca de verificación) o la barra de avance.
- **Columna de trabajo** a la derecha (880 px), blanca, contenido a 480–560 px de ancho, centrado verticalmente; acción principal en negro, ancho del formulario.
- Pie de la columna blanca: términos, tratamiento de datos y «Juega con responsabilidad · +18 · Aplican condiciones» solo donde la app lo pone.
- R1 puede ocupar toda la mesa en negativo con los requisitos en tarjetas blancas.

### 5.2 Tablero (R6, R14, R17, R18)

- Fila de cifras (4 tarjetas de 3 columnas o 3 de 4): etiqueta 12/17, valor en Geist Mono 500 28/32, variación o nota en 12/17.
- Cuerpo en 8 + 4 columnas: a la izquierda lo que se trabaja (ventas, mapa, tabla); a la derecha tareas, estado, acciones de compartir.
- La barra de progreso de ventas es el uso principal del verde en el tablero (sobre gris 200).

### 5.3 Asistente por pasos (crear rifa, R7 a R12)

Modo enfoque **(decisión web)**: el menú lateral se reduce a riel de 72 px para dar aire a las tres columnas.

```
┌────┬─────────────┬──────────────────────────────┬───────────────────┐
│riel│ Pasos       │ Formulario del paso          │ Simulador         │
│ 72 │ 248 px      │ 1fr (máx. 640 de contenido)  │ 376 px, fijo      │
│    │ 1 Premio ✓  │                              │ siempre visible   │
│    │ 2 Números…  │                              │                   │
│    │ …           │                              │                   │
│    ├─────────────┴──────────────────────────────┴───────────────────┤
│    │ Barra de acciones fija (80 px): Atrás · Guardar borrador · Siguiente │
└────┴────────────────────────────────────────────────────────────────┘
```

- **Pasos** (columna izquierda, fondo gris 50): número, nombre del paso tal como en la app, estado (hecho con marca de verificación, actual en negrita, pendiente en gris). Arriba, el nombre de la rifa en borrador; abajo, el cupo del mes y «Guardado a las 10:42» en mono.
- **Formulario**: título del paso 28/32, ayuda en 16/24 gris 600, campos en una o dos columnas dentro de 640 px.
- **Simulador** (columna derecha, tarjeta blanca con borde, esquina ganadora): mismas filas y cifras que la app (`rifa/COMUN.md` §Simulador). Arriba «Pagas por adelantado» con el total; luego dos escenarios lado a lado o en pestañas: «Si vendes todo» y «Si vendes el 60 %». La regla del 40 % siempre a la vista con su estado (cumple / no cumple). Los conceptos supuestos (comisión, póliza, pasarela) llevan la etiqueta «Supuesto» y la nota «Porcentajes de ejemplo. Los valores finales los confirma Clover.» El simulador se actualiza en cada paso; antes de R8 muestra lo que ya sabe (valor del premio) y las demás filas en gris con guion.
- **Barra de acciones** al pie, ancho de las columnas de pasos + formulario: «Atrás» (secundario), «Guardar borrador» (texto) **(texto web si la app no lo tiene)**, y la acción principal del paso en negro a la derecha («Siguiente», o «Pagar y enviar a revisión» en R12).

### 5.4 Formulario con archivos (R3, R10, R11, R20)

- Dos zonas: a la izquierda la **lista de lo que se pide** (cada documento con estado: falta, cargado, revisando, rechazado con motivo); a la derecha la **zona de carga** con arrastrar y soltar y la vista previa del archivo elegido (PDF o imagen a la vista, nombre y peso en mono).
- Textos web de carga **(texto web)**: «Arrastra el archivo aquí» · «Elegir archivo» · «PDF, JPG o PNG hasta 10 MB».
- Cámara: R3 (selfie con prueba de vida) y R20 (grabar) ofrecen la cámara web y, como alternativa, **«Continúa en tu celular»** con un código QR **(decisión web)**. Se muestra el permiso del navegador como paso propio, igual que la app muestra el del sistema.

### 5.5 Chat (R22 a R26)

```
┌──────────────┬───────────────────────────────┬────────────────┐
│ Bandeja      │ Conversación                  │ Contexto       │
│ 360 px       │ 1fr                           │ 320 px         │
│ filtros      │ cabecera con rifa a la vista  │ rifa, boletos  │
│ lista        │ mensajes                      │ del comprador, │
│              │ sugerencias + redactar        │ reportar,      │
│              │                               │ bloquear       │
└──────────────┴───────────────────────────────┴────────────────┘
```

- La bandeja filtra con pestañas iguales a la app (compradores, grupos, canales). La conversación abierta se marca con fondo gris 50, sin verde.
- El aviso de bloqueo (teléfono o enlace de pago) va dentro del hilo, con el texto de `rifa/COMUN.md`.
- Las respuestas sugeridas por la IA van encima del campo de redactar, en chips, con la etiqueta «Inteligencia artificial».
- El campo de redactar es una caja de varias líneas; Intro envía, Mayús+Intro salta de línea **(decisión web)**.

### 5.6 Asistente de Clover (R27)

- Página propia (ítem del menú) con la conversación a la izquierda (1fr) y una columna de 400 px con **lo que falta** y las sugerencias aplicables.
- Además, en cualquier pantalla se abre como **panel lateral derecho de 400 px** desde la cabecera, sin tapar la acción principal. En el asistente de creación reemplaza temporalmente al simulador. Siempre con la etiqueta «Inteligencia artificial».

### 5.7 Tabla con detalle (R18, R21, R26, compradores de R14)

- Herramientas arriba (buscar, filtros en chips, orden), tabla a la izquierda, **panel de detalle de 480 px** a la derecha con la fila elegida (como el panel de administración).
- Filas de 56 px; números, fechas y montos en Geist Mono alineados a la derecha; estados con las etiquetas de `clover.css`.

### 5.8 Estado y línea de tiempo (R4, R13, R15, R16)

- Columna izquierda de 7 columnas con la línea de tiempo vertical (pasos con fecha en mono); columna derecha de 5 con el detalle del paso actual y su acción.
- El estado actual se lee en el título; el verde solo en pasos completos o en el resultado aprobado.

## 6. Web en celular (390)

- **Cabecera web móvil** de 56 px, blanca: símbolo o firma horizontal a la izquierda, a la derecha campana y botón de menú (abre un cajón con los ítems del §3.1). No hay barra de pestañas inferior: eso es de la app nativa.
- Sin barra de estado del teléfono ni barra del navegador en la mesa **(decisión web)**: el rótulo «· 390» indica que es web.
- Margen lateral 16 px; botones a ancho completo, 48 px de alto.
- R1 en negativo, como en la app.

## 7. Invitación a la app (solo 390)

Una sola por pantalla, sobria, descartable, sin verde y sin tapar la acción principal **(texto web)**:
- **Banda superior** bajo la cabecera, 64 px, gris 50, borde inferior gris 200: símbolo de Clover en su contenedor, «Sigue tus rifas desde la app de Clover.» y botón secundario pequeño «Abrir la app»; a la derecha, cerrar.
- En R1 y R2 (aún sin cuenta), en vez de banda: enlace al pie «¿Prefieres la app? Descárgala para iOS o Android.»
- Nunca promesas («vende más», «gana más»).

## 8. Color y verde (≤ 10 % por pantalla)

- Verde Trébol solo en: barras de progreso, marca de paso hecho, estado aprobado/ganador, cifra destacada puntual. Nada de fondos grandes verdes.
- **Mapa de números (R14, R15):** vendidos en negro, reservados en gris 400, disponibles en blanco con borde gris 200, ganador (R15) en verde. Nunca los 640 vendidos en verde.
- Texto o enlaces verdes sobre blanco: Verde Texto `#00804A`.
- La acción principal es negra. El rifador no compra boletos: no hay botón verde de compra en esta web, salvo que `rifa/` lo use para pagar derechos (se sigue lo que haga la app).
- Rojo `#C62828` solo para errores de formulario (y la regla del 40 % incumplida, que es un error de formulario).

## 9. Tipografía en escritorio

- Título de página 28/32 · secciones 20/25 · cuerpo 16/24 · etiquetas 12/17 · dato 14/18 mono.
- Cifras de tablero en Geist Mono 500 a 28/32. Título 40/43 solo en R1 y en estados de pantalla completa (R4 aprobada).
- Geist 400 y 600; Geist Mono 500. Nada más.

## 10. Datos

Los de `rifa/COMUN.md`, sin excepción, en su versión vigente (los cambios se registran en `rifa/CAMBIOS.md`). A 30/11/2026: hoy lunes 30/11/2026 (pantallas en vivo), 640 vendidos (64 %), 18 reservados, 342 disponibles, $ 51.200.000; simulador con 14 % de derechos, comisión 8 % **(supuesto)**, póliza 2 % **(supuesto)** y pasarela 2,9 % **(supuesto)**; pago adelantado $ 18.240.000; cierre con 900 vendidos y desembolso $ 71.672.000. Sello «Autorizada · Res. 0000 de 2026», «Póliza N.º 000000». Las cuentas deben cuadrar al peso con la app.

## 11. Formato de cada especificación (`rweb/f4.md` … `f7.md`)

Por pantalla:
1. **Código · nombre · plantilla · ítem activo del menú.**
2. **Mesas:** anchos y altos, y estados como mesas aparte.
3. **Disposición a 1440:** zonas con medidas en columnas o px, de arriba abajo y de izquierda a derecha.
4. **Disposición a 390** (solo R1, R2, R6, R13, R14).
5. **Textos:** títulos, botones, mensajes y estados tal cual de `rifa/fN.md`; si aún no existe, propuesta marcada «⟨pendiente rifa/⟩». Textos solo web marcados **(texto web)**.
6. **Datos de ejemplo** usados.
7. **Verde:** dónde aparece y estimación del porcentaje.
8. **Diferencias con la app** y **decisiones propias**.
