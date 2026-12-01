# Compradores web · plan

Web responsive de compradores de Clover, en Next.js (App Router) y TypeScript. Puerto de desarrollo **3101**.
La fuente de verdad son los diseños aprobados: `diseno/cweb/` (armazón web, especificaciones y una página HTML por mesa) y `diseno/comp/` (textos de la app). Los textos se copian tal cual.

## Anchos y puntos de quiebre

Son los mismos de `diseno/cweb/base.md` §3:

| Ancho | Qué se ve |
| --- | --- |
| ≥ 1280 | Escritorio, dibujado a 1440. Contenedor de 1200 px con 12 columnas de 78 px y medianil de 24 px. Navegación superior de 72 px |
| 768 a 1279 | Tableta. Es el mismo armazón con márgenes de 32 px. La ficha y la compra pasan de dos columnas a una con el resumen arriba. No se dibujó: se construye siguiendo la regla de `base.md` |
| < 768 | Celular, dibujado a 390. Encabezado web de celular, barra de compra fija y, solo en C2, C3, C15 y C7, invitación sobria a la app |

El navegador que aparece dibujado en las mesas de 390 no se construye, porque es el navegador real. En celular, las pantallas que no se dibujaron a 390 (C1, C9 a C14, C16 a C31) usan la misma adaptación de una columna. Ya vienen así de la app y se apoyan en el diseño nativo de `comp/`.

## Rutas

Cada pantalla tiene una ruta. Los estados (cargando, vacío y error) son estados de la ruta, no rutas aparte.

| Pantalla | Ruta | Sesión | Navegación activa |
| --- | --- | --- | --- |
| C17 Descubrir | `/descubrir` (`?v=<video>`) | No hace falta | Descubrir |
| C18 Intereses | `/intereses` (primer ingreso) y `/perfil/intereses` (editar) | Sí | Ninguna / Perfil |
| C1 Rifas | `/rifas` (`?grupo=&q=&precio=&fecha=&boletos=&loteria=&orden=`; `?categoria=<nombre del grupo>` sigue sirviendo) | No | Rifas |
| C2 Ficha de la rifa | `/rifas/[rifa]` | No | Rifas |
| C3 Garantías | `/rifas/[rifa]/garantias` | No | Rifas |
| C20 Preguntas de la rifa | `/rifas/[rifa]/preguntas` | Para preguntar | Rifas |
| C4 Selector de números | `/rifas/[rifa]/numeros` | No; reservar pide sesión en C5 | Compra reducida |
| C5 Registro o ingreso | `/compra/[reserva]/ingreso` | No | Compra reducida |
| C6 Resumen y pago | `/compra/[reserva]/pago` | Sí | Compra reducida |
| C7 Boleto | `/compra/[reserva]/boleto` | Sí | Boletos |
| C8 Pago fallido o reserva vencida | `/compra/[reserva]/fallido?motivo=pago\|vencida` | Sí | Compra reducida |
| C9 Boletos | `/boletos` | Sí | Boletos |
| C10 Detalle de boleto | `/boletos/[boleto]` | Sí | Boletos |
| C11 Resultado del sorteo | `/boletos/[boleto]/resultado` | Sí | Boletos |
| C12 Ganaste | `/boletos/[boleto]/premio` | Sí | Boletos |
| C13 Verificación del ganador | `/boletos/[boleto]/premio/identidad` | Sí | Boletos |
| C14 Entrega del premio | `/boletos/[boleto]/premio/entrega` | Sí | Boletos |
| C15 Verificador público | `/verificar` (`?codigo=`) | No; navegación de visitante | — |
| C16 Cuenta y soporte | `/perfil/cuenta` y `/perfil/cuenta/reclamo` | Sí | Perfil |
| C19 Perfil del rifador | `/rifadores/[rifador]` | No | La de origen (Rifas por defecto) |
| C21 Mi perfil | `/perfil` (`?editar=1`) | Sí | Perfil |
| C22 Perfil de otro comprador | `/compradores/[alias]` | Sí | Mensajes |
| C23 Privacidad | `/perfil/privacidad` | Sí | Perfil |
| C24 Mensajes | `/mensajes` | Sí | Mensajes |
| C25 Conversación | `/mensajes/[conversacion]`, para rifadores y compradores | Sí | Mensajes |
| C26 Grupo | `/mensajes/[conversacion]`, cuando es grupo | Sí | Mensajes |
| C27 Crear grupo | `/mensajes/nuevo-grupo` | Sí | Mensajes |
| C28 Canal de la rifa | `/mensajes/[conversacion]`, cuando es canal | Sí | Mensajes |
| C29 Reportar | Diálogo de 588 px sobre la página (`?reportar=<objeto>:<id>`) | Sí | La de origen |
| C30 Asistente | `/mensajes/asistente` | Sí | Mensajes |
| C31 Compra guiada en el chat | Estado del hilo de `/mensajes/asistente` | Sí | Mensajes |

- `/` lleva a `/descubrir`.
- Cuando falta sesión en una ruta que la pide, se va a `/ingresar?volver=<ruta>`, que reutiliza el formulario de C5 sin los pasos de compra.
- `/mensajes/*` comparte un diseño de tres paneles (bandeja de 360, conversación flexible y contexto de 360). En celular se ve un panel a la vez.

## Navegación

Sale de `base.md` §4.

- **Navegación superior de escritorio (72 px):**
  - Firma de Clover · Descubrir · Rifas · Boletos · Mensajes (con contador de no leídos) · buscador.
  - Perfil es el avatar con la palabra «Perfil» y abre un menú: Mi perfil, Intereses, Privacidad, Cuenta y soporte, Salir.
  - La pestaña activa va en negro, con peso y subrayado, nunca en verde.
- **Visitante:** Descubrir · Rifas · Verificar un boleto, más «Ingresar».
- **Compra reducida (C4 a C6 y C8):** firma, pasos «Números · Tus datos · Pago», temporizador de la reserva y «Salir de la compra», que pide confirmación y libera los números.
- **Celular:**
  - Encabezado web con la firma, más «Ingresar» (visitante) o el avatar (con sesión).
  - Las pantallas internas usan un encabezado de paso, con atrás y título.
  - Barra de pestañas de 5 abajo, como en la app, para todos (regla del 01/12/2026: nunca hay un ancho sin navegación completa). Al visitante, Boletos, Mensajes y Perfil lo llevan a ingresar. No la llevan el pago (C5, C6 y C8), una conversación abierta ni `/ingresar`.
  - De 768 a 1279, la cabecera mantiene las cinco secciones. El buscador se contrae a un ícono y lo secundario pasa a un menú (detalle en `ENTREGA.md`).
  - La barra de compra fija aparece en C2, C4, C5 y C6.
- **Pie web** en las páginas públicas y de consulta: C1, C2, C3, C9, C15, C16, C19, C20, C21, C22 y C23. Lleva la línea de juego responsable.
- **Banda de ensayo** fija arriba cuando `NEXT_PUBLIC_CLOVER_ENSAYO=1`: «Entorno de ensayo · Ninguna compra es real».

## Datos

- Las pantallas leen solo del repositorio de `@clover/datos-compradores`, a través de un proveedor de React (`src/datos/`).
- La implementación se elige con `NEXT_PUBLIC_CLOVER_DATOS=ejemplo|api`. El valor por defecto es `ejemplo`; con `api` se usa además `NEXT_PUBLIC_CLOVER_API_URL`.
- Con datos de ejemplo hay una latencia simulada de 300 ms, para que se vean los esqueletos.
- Las páginas son componentes de cliente, porque el repositorio de ejemplo vive en memoria y la sesión vive en el navegador. Las rutas con metadatos (título por pantalla) los declaran en el `layout` o con `generateMetadata` estático.
- **Simulados y dicho en pantalla donde aplica:**

  | Qué | Cómo se simula |
  | --- | --- |
  | Video | Marcador con póster y reproducción simulada |
  | Pasarela | Formulario simulado de «pasarela de pagos» en un marco propio. La app nunca recibe datos de tarjeta, solo el resultado |
  | Chat | Eco local |
  | Asistente | Respuestas guionizadas, siempre con la etiqueta «Inteligencia artificial» |
  | Cámara (C13) | Permiso del navegador (`getUserMedia`) con su explicación previa. Por defecto «Continuar en el celular» con QR; la cámara del computador es opción |
  | Notificaciones | Permiso del navegador con su pantalla previa (C24, C7 y C16) |

### Qué necesita cada pantalla (operaciones del repositorio)

| Pantalla | Lee | Escribe |
| --- | --- | --- |
| C17 | `descubrir` | `seguir`, `guardarRifa` |
| C18 | `cuenta`, `catalogoCategorias` (grupos) | `guardarIntereses` |
| C1 | `catalogoCategorias` (chips por grupo), `rifas(filtro)` (el servidor filtra y ordena; la tarjeta trae el rifador) | — |
| C2 | `rifa`, `suscribirConteos` (disponibles y «En vivo»), `boletos` (solo con las ventas cerradas) | `guardarRifa`, `seguir` |
| C3 | `rifa`, `comprobantes` | — |
| C4 | `rifa`, `bloques`, `numeros`, `buscarNumero`, `alAzar` (sin reservar), `suscribirConteos` | `reservar` |
| C5 | `reserva` | `enviarCodigo`, `verificarCodigo`, `registrar` |
| C6 | `reserva`, `rifa`, `sesion` | `pagar`, `liberarReserva` |
| C7 | `boletos` (los de la reserva) | — |
| C8 | `reserva`, `rifa` | — |
| C9 | `boletos` | — |
| C10 | `boleto` (con su línea de tiempo), `boletos` (tus números en la rifa) | — |
| C11 | `boleto`, `resultado` | — |
| C12 | `boleto`, `reclamo` | — |
| C13 | `reclamo` | `enviarVerificacion` |
| C14 | `reclamo` | `aceptarEntrega`, `proponerEntrega`, `subirDeclaracion`, `confirmarRecibido` |
| C15 | — | `verificarBoleto` |
| C16 | `cuenta`, `boletos` | `actualizarCuenta`, `pedirCambioContacto`, `confirmarCambioContacto`, `guardarNotificaciones`, `eliminarCuenta`, `abrirReclamo`, `cerrarSesion` |
| C19 | `rifador`, `rifasDeRifador`, `videosDeRifador` | `seguir` |
| C20 | `rifa`, `preguntas` | `preguntar` |
| C21 | `sesion`, `cuenta`, `privacidad` | `guardarIntereses` |
| C22 | `perfilComprador` | `bloquear` |
| C23 | `privacidad` | `guardarPrivacidad`, `desbloquear` |
| C24 | `conversaciones` | — |
| C25, C26, C28 | `conversacion`, `mensajes`, `grupo`, `rifa` | `enviarMensaje`, `bloquear` |
| C27 | `sesion` (seguidos) | `crearGrupo` |
| C29 | — | `reportar` |
| C30, C31 | `mensajes` | `preguntarAsistente`, `reservar`, `pagar` |

Lo que el contrato de la API no ofrezca queda en `BRECHAS-api.md`, cuando exista `docs/api/openapi.json`.

## Cómo se construye

1. Paquete `packages/datos-compradores`: tipos, interfaz del repositorio, datos de ejemplo, lógica pura y pruebas.
2. Armazón de la app: `layout`, navegación, pie, banda de ensayo, proveedor de datos y estilos.
   - Se usan los componentes de `packages/ui-web` que `docs-ui/SISTEMA-codigo.md` marque como listos.
   - La capa web propia (`cweb/extra.css`, clases `cw-`) se trae a `src/estilos/`.
   - Lo que falte va a `src/locales/`.
3. Un subagente por flujo, en paralelo, cada uno en sus rutas:
   - Flujo 1: C17, C18 y C1 a C8.
   - Flujo 2: C9 a C16.
   - Flujo 3: C19 a C31.

   Cada uno compara su pantalla con la mesa de `cweb/fN/*.html` por captura, a 1440 y a 390.
4. Revisión cruzada de todo:
   - Recorrido completo.
   - Tipos, lint y pruebas.
   - Capturas contra el diseño.
   - Teclado y lector de pantalla.
5. Conexión a la API cuando exista el contrato.
