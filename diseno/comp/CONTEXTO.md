# Compradores · contexto común para los flujos

Lo escribe la sesión de compradores. Vale para f1, f2 y f3. Complementa (no reemplaza) `encargo/LEEME.md`.

## Qué estamos haciendo

Clover es una plataforma web de rifas legales en Colombia. La app de compradores (celular, 390 px de ancho) tiene 31 pantallas, C1 a C31, en tres flujos. Esta fase es **especificar**: cada pantalla queda descrita al detalle en Markdown para que después se construya en HTML con el sistema de diseño compartido (que hace otra sesión, todavía no existe). No escribas HTML ni CSS ahora.

## Ajuste de alcance: app móvil nativa (iOS y Android a la vez)

Esta sesión diseña la **app móvil nativa** de compradores (React Native). La web responsive la diseña otra sesión, que **copiará nuestros textos tal cual**: cuida cada título, botón y mensaje.

- Marco de **390 × 844** con barra de estado (arriba) y zona segura inferior (indicador de inicio, 34 px). Nada de barra de navegador ni URL.
- Barra de pestañas nativa (Descubrir, Rifas, Boletos, Mensajes, Perfil) por encima de la zona segura.
- Acciones y selecciones en **hojas inferiores** (filtros, compartir, medios de pago, reportar, menú de conversación), no en menús desplegables de web.
- Gestos: deslizar hacia arriba/abajo en Descubrir para cambiar de video, deslizar desde el borde para volver, arrastrar para actualizar en listas.
- Permisos del sistema donde tocan: **cámara** (C13, escanear QR en C15 si se usa desde la app, foto en C21/C27), **notificaciones** (C24 o tras la primera compra), con una pantalla previa propia que explica para qué, antes del diálogo del sistema.
- Un solo diseño para ambas plataformas. En **Decisiones y dudas** anota lo que cambiaría en Android (botón atrás del sistema, estilo de diálogos, compartir nativo, etc.).
- C15 Verificador público: sigue siendo para personas sin cuenta; en la app es una pantalla accesible sin iniciar sesión (desde la bienvenida o al escanear un QR con la cámara del teléfono).

## Reglas que no se discuten (resumen; manda `encargo/LEEME.md`)

- Español de Colombia, tuteando. Frases cortas. Nada de «gana seguro», «últimos boletos» (si no es verdad), «tu suerte va a cambiar». Celebrar con mesura, sin exceso de signos ni emojis.
- Se dice **boleto**, **rifa**, **sorteo**, **rifador**.
- Fecha del sorteo, precio del boleto y cantidad de boletos siempre a la vista donde se vende.
- Toda pantalla donde se compra (o se empuja a comprar: C17, C1, C2, C4, C5, C6, C31 y cualquier variante) lleva la línea exacta: **«Juega con responsabilidad · +18 · Aplican condiciones»**.
- Colores: blanco, negro y Verde Trébol `#00B86B` (≤ 10 % de la pantalla; solo progreso, éxito, destacados, «ganador» y el **botón de compra**). Texto verde sobre blanco = Verde Texto `#00804A`. Sobre verde, texto negro. Grises para superficies, bordes y texto secundario. Rojo `#C62828` solo para errores de formulario.
- Botón principal negro en píldora (≥ 48 px). Botón de compra verde con texto negro. Solo un botón verde por pantalla.
- Geist 400/600; Geist Mono 500 para precios, fechas, números de boleto, conteos y códigos, sin abreviar (`$ 32.000.000`, no `$ 32 M`).
- Esquina ganadora en tarjetas, boletos, etiquetas y contenedores de íconos: `16px 0 16px 16px`.
- Íconos oficiales: boleto, balota, sorteo, premio, fecha, ganador, verificado, compartir. Los demás (buscar, filtro, guardar, seguir, preguntar, cerrar, atrás, enviar, más, cámara, candado, alerta, reportar, bloquear…) se dibujarán con la misma lógica: línea 2 px, retícula 24.
- Negro para entrar (bienvenida, carga), blanco para elegir. El video de C17 es la excepción natural: es contenido a pantalla completa.
- Fotos de premios: marcadores de imagen sobrios (gris con ícono de premio), nunca fotos de terceros.

## Vocabulario de componentes (usa estos nombres exactos)

Barra de estado · Encabezado (con atrás, título y hasta dos acciones) · Barra de pestañas (Descubrir, Rifas, Boletos, Mensajes, Perfil) · Botón principal · Botón de compra · Botón secundario (contorno negro) · Botón de texto · Botón de ícono · Tarjeta de rifa · Tarjeta de rifa compacta (fila) · Sello de garantías (variantes: completo, compacto, sobre video) · Barra de progreso · Etiqueta de estado · Chip de filtro · Campo de texto · Campo de código (OTP) · Casilla · Interruptor · Lista de ajustes · Hoja inferior · Diálogo de confirmación · Aviso (información, éxito, error) · Cuenta regresiva · Línea de tiempo · Pasos con avance · Boleto (pág. 23 del manual) · Boleto compacto · Cuadrícula de números · Celda de número · Marcador de imagen · Video vertical · Avatar · Insignia de verificado · Burbuja de mensaje · Barra de escritura · Aviso de bloqueo en chat · Tarjeta de rifa en chat · Fila de conversación · Estado vacío · Esqueleto (cargando) · Estado de error · Línea de juego responsable · Banda de ensayo · Código QR (marcador) · Temporizador de reserva · Formulario de la pasarela.

Si necesitas otro, nómbralo con claridad y márcalo **(nuevo)** para que yo lo lleve a `comp/FALTAN.md`.

## Textos fijos compartidos (no los cambies)

- Estados de boleto: **En venta**, **Sorteo pendiente**, **Ganador**, **No ganador**.
- Estados de número: **Disponible**, **Reservado**, **Vendido**, **Tuyo** (seleccionado por ti).
- Sellos de garantías, en este orden: **Rifador verificado**, **Premio verificado**, **Autorizada · Res. 0000 de 2026**, **Póliza vigente**, **Derechos pagados**.
- Línea de juego responsable: «Juega con responsabilidad · +18 · Aplican condiciones».
- Banda de ensayo: «Entorno de ensayo · Ninguna compra es real».
- El asistente se llama **Asistente de Clover** y siempre lleva la etiqueta **Inteligencia artificial**.
- Pasarela: se nombra genéricamente «pasarela de pagos»; nunca una marca real. Medios: PSE, Tarjeta débito o crédito, Nequi, Daviplata.
- Sorteo: «El ganador sale de las últimas cifras del premio mayor de la Lotería de …».
- Acciones principales: usa el verbo del listado aprobado (entre corchetes en `encargo/pantallas.md`).

## Datos de ejemplo (una sola historia; hoy es 30/11/2026)

**Compradora:** Laura Restrepo, alias «laura.r», Medellín. Correo `laura@ejemplo.com`, celular `300 000 0000`, C.C. terminada en `4821`. Intereses: Motos, Tecnología, Hogar. Sigue a Motos del Valle S.A.S.

**Formato de número de boleto:** siempre cuatro cifras en Geist Mono (`0427`, `0058`). Rifa de 100 boletos: `0000` a `0099`, ganan las 2 últimas cifras. Rifa de 1.000: `0000` a `0999`, ganan las 3 últimas. Rifa de 10.000: `0000` a `9999`, ganan las 4.

**Rifas:**

| Rifa | Rifador | Boletos | Precio | Lotería y sorteo | Estado | Boleto de Laura |
| --- | --- | --- | --- | --- | --- | --- |
| Moto Yamaha MT-03 2027 · premio $ 32.000.000 | Motos del Valle S.A.S. | 1.000 | $ 80.000 | Lotería de Medellín · 15/01/2027 · 23:00 | En venta · 640 vendidos (64 %), 18 reservados, 342 disponibles | `0427` (comprado el 30/11/2026, $ 80.000) |
| iPhone 17 Pro · premio $ 7.500.000 | Celulares del Eje S.A.S. | 100 | $ 150.000 | Lotería de Manizales · 02/12/2026 · 23:00 | Sorteo pendiente · ventas cerradas, 100 vendidos | `0037` |
| Nevera Samsung 400 L · premio $ 3.200.000 | Electro Hogar Cali S.A.S. | 100 | $ 60.000 | Lotería de Bogotá · 26/11/2026 · 23:00 | Ganador · premio mayor 4058, serie 117 → gana `0058` | `0058` → **Ganadora** |
| Televisor 55 pulgadas 4K · premio $ 2.600.000 | Electro Hogar Cali S.A.S. | 100 | $ 40.000 | Lotería de Boyacá · 21/11/2026 · 23:00 | No ganador · premio mayor 9276 → gana `0076` | `0012` → No ganador |
| Portátil 14 pulgadas · premio $ 4.200.000 | Celulares del Eje S.A.S. | 100 | $ 50.000 | Lotería de Manizales · 23/12/2026 · 23:00 | En venta · 41 vendidos (41 %), 59 disponibles | — |
| Lavadora 20 kg · premio $ 2.400.000 | Electro Hogar Cali S.A.S. | 100 | $ 45.000 | Lotería de Bogotá · 07/01/2027 · 23:00 | En venta · 23 vendidos (23 %), 77 disponibles | — |

Autorización de todas: «Res. 0000 de 2026» (marcador). Póliza: «Póliza N.º 000000» de la aseguradora aliada (sin nombre real). Derechos: «Comprobante N.º 000000».

**Rifador principal:** Motos del Valle S.A.S., Cali, verificado, 12 rifas realizadas, 12 premios entregados, 3.400 seguidores, en Clover desde 03/2025.

**Código de verificación del boleto 0427:** `CLV-0427-7KQ2`. Del 0058: `CLV-0058-3MZ8`.

**Reserva:** dura 10:00 minutos; en C6 se muestra con `07:42` restantes.

## Acuerdos de la unificación (después de f1, f2 y f3)

- **Cierre de ventas:** a las 18:00 del día del sorteo (Moto: 15/01/2027 · 18:00).
- **Celda «Tuyo»:** negra con visto bueno, nunca verde, en todas las pantallas.
- **Titular en el boleto (C7, C10, C31):** «Laura R.» (nombre e inicial, como el «Nombre A.» del manual). Nombre completo y C.C. terminada en 4821 solo en listas de datos fuera del boleto. En C15, siempre «Laura R.».
- **Datos del cuerpo del boleto:** cuadrícula 2 × 2: «SORTEO» «15/01/2027 · 23:00» · «LOTERÍA» «Medellín» · «VALOR» «$ 80.000» · «TITULAR» «Laura R.». Boleto vertical a 358 px.
- **Permiso previo:** un solo componente con tres formas (hoja inferior, pantalla, tarjeta en lista). Botón para notificaciones: «Activar notificaciones». Botón para cámara: «Continuar». Siempre «Ahora no» como salida. Variante negada: «Abrir ajustes del teléfono».
- **Notificaciones:** se piden primero tras la primera compra (C7). Si dijo «Ahora no» o nunca compró, aparece la tarjeta en C24. El estado se ve en C16.
- **C4 sin barra de pestañas**, como C5 a C8.
- **Insignia de verificado, interruptores, casillas y opciones en Tinta**, no en verde.
- **Grises:** solo los de los tokens (50, 100, 200, 400, 600, 800, 900).
- Cambios de texto posteriores a esta unificación: en `comp/CAMBIOS.md`.

## Navegación

- Descubrir: C17. Rifas: C1, C2, C3 (C4 a C8 son pasos de compra sin barra de pestañas). Boletos: C9 a C14. Mensajes: C24 a C31 (C29 se abre desde cualquier lado). Perfil: C21, C23, C16. C19, C20 y C22 se abren desde videos, fichas o chats.
- C15 vive fuera de la cuenta (web pública, sin barra de pestañas). C18 aparece al primer ingreso (sin barra) y se edita desde Perfil.

## Formato de tu archivo

Para cada pantalla, en el orden del listado:

```
## C4 · Selector de números
**Propósito.** Una frase.
**Llega desde / sale hacia.** …
**Pestaña activa.** …
### Zonas (de arriba a abajo)
1. Barra de estado.
2. Encabezado: atrás · «Elige tus números» · …
3. …  (cada zona con: componentes, texto exacto entre «», datos, medidas o proporciones cuando importen)
### Estados
- Normal · Cargando · Vacío · Error · variantes (cada uno: qué cambia y texto exacto)
### Componentes
Lista con los nombres del vocabulario; (nuevo) si no está.
### Notas de diseño
Verde usado y dónde (para justificar ≤ 10 %), accesibilidad, decisiones.
```

Al final de tu archivo, una sección **Decisiones y dudas** con lo que elegiste por tu cuenta y una sección **Componentes nuevos** con cada (nuevo) y para qué sirve.
