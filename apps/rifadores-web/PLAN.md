# Rifadores web · plan

Web responsive del rifador de Clover, en Next.js 16 (App Router) y TypeScript. Puerto de desarrollo **3102**.

Fuente de verdad: los diseños aprobados en `diseno/rweb/` (armazón `base.md`, especificaciones `f4.md`–`f7.md` y una fuente HTML por mesa en `src/`) y los textos de la app en `diseno/rifa/` (`COMUN.md`, `f4.md`–`f7.md`, `CAMBIOS.md`). Los textos se copian tal cual; cambia la disposición, no las palabras.

## Anchos

| Ancho | Qué se ve |
| --- | --- |
| ≥ 1280 | Escritorio dibujado a 1440: menú lateral de 272, cabecera de 72 y contenido de 1168 con 12 columnas |
| 1024–1279 | Riel de 72 en lugar del menú; simulador de 320; paneles de detalle de 400 |
| 768–1023 | Menú en cajón; dos columnas como máximo; simulador en barra fija inferior; chat a un panel |
| < 768 | Web en celular, dibujada a 390 para R1, R2, R6, R13 y R14, con la banda «Sigue tus rifas desde la app de Clover.» (en R1 y R2, enlace al pie). El resto usa una columna con la misma banda |

## Plantillas (diseno/rweb/base.md §5)

- **Entrada** (R1 a R5 en el alta): columna negra de 560 con los pasos «Cuenta · Identidad · Estado · Banco» y columna blanca de trabajo. Sin menú.
- **Tablero** (R6, R14, R17, R18): fila de cifras y cuerpo 8 + 4.
- **Asistente por pasos** (R7 a R12): riel de 72, pasos de 248, formulario, simulador de 376 siempre visible y barra de acciones de 80.
- **Formulario con archivos** (R3, R10, R11, R20): lista de lo pedido y zona de carga (arrastrar y soltar, vista previa).
- **Chat** (R22 a R26): bandeja de 360, conversación y contexto de 320.
- **Panel del asistente** (400) sobre cualquier pantalla, desde el botón de la cabecera.
- **Tabla con detalle** y **Estado con línea de tiempo** (R13, R15 a R17).

## Rutas

Los estados (cargando, vacío, error, variantes) son estados de la ruta. Para revisarlos contra las mesas, cada ruta acepta `?estado=<variante>` con el mismo sufijo de la mesa (por ejemplo `/rifas/RF-00142?estado=compartir` ↔ `R14-1440-compartir`).

| Pantalla | Ruta | Plantilla | Menú activo |
| --- | --- | --- | --- |
| — | `/` → `/inicio` con sesión, `/bienvenida` sin sesión | — | — |
| R1 Bienvenida y requisitos | `/bienvenida` | Entrada (toda en negativo) | — |
| R2 Registro | `/registro` (paso de código en `?paso=codigo`) | Entrada | — |
| R3 Verificación de identidad | `/identidad` | Entrada + archivos | — |
| R4 Estado de la verificación | `/identidad/estado` | Entrada | — |
| R5 Datos bancarios | `/banco` en el alta · `/cuenta/banco` con menú | Entrada / Formulario | — / Datos bancarios |
| R6 Inicio | `/inicio` | Tablero | Inicio |
| Mis rifas (raíz sin código) | `/rifas` | Lista por estado | Mis rifas |
| R7 Premio | `/crear/premio` | Asistente por pasos | Crear rifa |
| R8 Números y precio | `/crear/numeros` | Asistente por pasos | Crear rifa |
| R9 Sorteo | `/crear/sorteo` | Asistente por pasos | Crear rifa |
| R10 Evidencias | `/crear/evidencias` | Asistente + archivos | Crear rifa |
| R11 Póliza | `/crear/poliza` | Asistente por pasos | Crear rifa |
| R12 Resumen y pagos | `/crear/resumen` | Asistente por pasos | Crear rifa |
| R13 Estado de la revisión | `/rifas/[id]/revision` | Estado con línea de tiempo | Mis rifas |
| R14 Panel de la rifa | `/rifas/[id]` | Tablero | Mis rifas |
| R15 Sorteo y resultado | `/rifas/[id]/sorteo` | Estado | Mis rifas |
| R16 Entrega del premio | `/rifas/[id]/entrega` | Formulario con archivos | Mis rifas |
| R17 Liquidación | `/rifas/[id]/liquidacion` | Tablero | Mis rifas |
| R18 Historial y cuenta | `/historial` (`?seccion=documentos\|soporte`) | Tablero | Historial y cuenta |
| R19 Perfil público | `/perfil` | Formulario + vista previa | Perfil |
| R20 Subir video | `/videos/nuevo` | Formulario con archivos | Videos |
| R21 Mis videos | `/videos` | Lista | Videos |
| R22 Mensajes | `/mensajes` | Chat | Mensajes |
| R23 Conversación con comprador | `/mensajes/[id]` cuando es de comprador | Chat | Mensajes |
| R24 Canal de la rifa | `/mensajes/[id]` cuando es canal | Chat | Mensajes |
| R25 Grupos | `/mensajes/grupos` | Chat | Mensajes |
| R26 Preguntas de sus rifas | `/preguntas` | Chat (lista + respuesta) | Preguntas |
| R27 Asistente del rifador | `/asistente` y panel de 400 en cualquier pantalla | Chat del asistente | Asistente de Clover |
| R28 Respuestas automáticas | `/respuestas-automaticas` | Formulario + registro | Respuestas automáticas |

## Navegación

- Menú lateral (base.md §3.1): «Crear rifa» · Inicio · Mis rifas · Mensajes (contador) · Perfil · Contenido: Videos, Preguntas (contador) · Herramientas: Asistente de Clover (Inteligencia artificial), Respuestas automáticas · Cuenta: Historial y cuenta, Datos bancarios · pie con el cupo del mes y la ficha del rifador.
- «Crear rifa» abre `/crear/premio`; si hay borrador, el diálogo «Tienes una rifa sin terminar»; sin cupo, el aviso de cupo con «Preparar un borrador».
- Mis rifas abre cada rifa según su estado: En revisión / Con observaciones / Radicada / Autorizada → R13; En venta → R14; Ventas cerradas / Sorteada → R15; Premio entregado → R16; Liquidada → R17.
- Hojas inferiores de la app → diálogo centrado (confirmaciones) o panel lateral derecho (detalles). Gestos de deslizar → acciones al pasar el cursor o menú.
- Accesible con teclado: enlace «Saltar al contenido», foco visible, diálogos con foco atrapado y Escape, `aria-current` en el menú, `aria-live` en avisos y en el simulador.

## Datos que necesita cada pantalla (repositorio `@clover/datos-rifadores`)

| Pantalla | Lee | Escribe |
| --- | --- | --- |
| R1 | `obtenerReglas` (14 %, 40 %, 2 al mes) | — |
| R2 | — | `registrar`, `verificarCodigo`, `reenviarCodigo` |
| R3 | — | `enviarIdentidad` (simulado) |
| R4 | `obtenerVerificacion` | — |
| R5 | `obtenerRifador` | `guardarCuentaBancaria` |
| R6 | `obtenerInicio`, `obtenerSesion` | — |
| Mis rifas | `listarRifas` | — |
| R7–R11 | `obtenerBorrador`, `obtenerReglas`, `sugerenciasAsistente('crear-rifa')` | `guardarBorrador` |
| R8 | lógica pura `simular` con `obtenerReglas().porcentajes` | — |
| R9 | lógica pura `fechasSorteoValidas` | — |
| R12 | `obtenerBorrador`, `obtenerReglas` | `pagarYEnviar` (pasarela simulada) |
| R13 | `obtenerRifa` | `corregirRifa`, `publicarRifa` |
| R14 | `obtenerRifa`, `obtenerVentas`, `listarVentasRecientes`, `obtenerMapa` | — |
| R15 | `obtenerRifa`, `obtenerResultado` | — |
| R16 | `obtenerResultado`, `obtenerEntrega` | `registrarEntrega` |
| R17 | `obtenerLiquidacion` | — |
| R18 | `listarHistorial`, `obtenerRifador`, `listarDocumentos`, `listarCasosSoporte` | — |
| R19 | `obtenerRifador` | `actualizarPerfil` |
| R20 | `listarRifas` | `subirVideo` (archivo local) |
| R21 | `listarVideos` | `retirarVideo` |
| R22 | `listarConversaciones`, `listarPreguntas` | — |
| R23 | `listarMensajes`, `obtenerRifa`, `sugerenciasAsistente('chat')` | `enviarMensaje` (oculta teléfonos y enlaces), `reportarConversacion`, `bloquearConversacion` |
| R24 | `listarMensajes`, `obtenerVentas` | `enviarMensaje` |
| R25 | `listarGrupos` | `crearGrupo` |
| R26 | `listarPreguntas`, `sugerenciasAsistente('pregunta')` | `responderPregunta` |
| R27 | `sugerenciasAsistente`, `preguntarAsistente` | — |
| R28 | `obtenerAutomaticas`, `listarRegistroAutomatico` | `guardarAutomaticas` |

## Operaciones que se le piden a la API

Las mismas del repositorio: sesión y reglas (porcentajes con su origen «ley» o «supuesto»); registro y código; identidad y estado; cuenta bancaria; inicio; rifas, borrador, pago y envío, corrección y publicación; ventas, ventas recientes, mapa de números; resultado, entrega y liquidación; historial, documentos y soporte; perfil; videos (subir, listar, retirar); conversaciones, mensajes, reportar y bloquear; grupos; preguntas y respuestas; asistente y respuestas automáticas. Lo que el contrato no ofrezca va a `BRECHAS-api.md`.

## Implementación

- `NEXT_PUBLIC_CLOVER_DATOS=ejemplo|api` elige el repositorio (por defecto `ejemplo`); `NEXT_PUBLIC_CLOVER_API` es la URL de la API (por defecto `http://localhost:8000`); `NEXT_PUBLIC_CLOVER_ENSAYO=1` muestra la banda «Entorno de ensayo · Ninguna compra es real».
- El repositorio vive en el navegador (un proveedor de React) para que el chat, el borrador y las subidas tengan eco local.
- Componentes de `@clover/ui-web` donde estén listos según `docs-ui/SISTEMA-codigo.md`; lo que falte, en `src/locales/`.
- Estilos: tokens de `@clover/tokens`, `clover.css` del sistema y la hoja web de los diseños (`diseno/rweb/extra.css`, clases `w-` y `w4-`–`w7-`), copiadas a `src/estilos/`.
- Servicios simulados y dichos en pantalla: identidad, pasarela (formulario simulado, la app nunca ve la tarjeta), póliza, subida de video y evidencias (archivo local), chat (eco local), asistente y respuestas automáticas (guionizados, siempre «Inteligencia artificial»), cámara y notificaciones (con sus permisos).
- Pruebas: Vitest + Testing Library (cuentas del simulador en pantalla, ocultamiento en el chat, navegación del menú) y capturas a 1440 y 390 contra `diseno/rweb/fotos/`.
