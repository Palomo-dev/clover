# Clover · Compradores · app móvil · plan

React Native con Expo y TypeScript, para iOS y Android. Navegación con **Expo Router** (rutas por archivos, sobre React Navigation). Web de Expo en el puerto **8101**, solo para revisar.

Fuente de verdad: `diseno/comp/f1.md`, `f2.md`, `f3.md` (textos y estados), `diseno/comp/p/*.html` (las 111 mesas) y `diseno/comp/CONTEXTO.md` (datos y acuerdos). Los textos se copian tal cual, con los cambios de `diseno/comp/CAMBIOS.md`.

## Estructura

```
apps/compradores-movil/
  app/                      rutas (Expo Router)
  src/pantallas/f1|f2|f3/   una carpeta por pantalla; la ruta solo la monta
  src/locales/              componentes que faltan en packages/ui-movil
  src/datos-local/          lo que le falte a packages/datos-compradores
  src/adaptadores/          video, pasarela, chat, asistente (simulados)
  src/permisos/             cámara, fotos y notificaciones con su Permiso previo
  src/estado/               sesión, reserva en curso, intereses (contexto de React)
  pruebas/                  Jest + Testing Library de React Native
```

## Navegación

Pestañas (`app/(pestanas)/_layout.tsx`), en este orden: **Descubrir · Rifas · Boletos · Mensajes · Perfil**. Cada pestaña tiene su propia pila. La barra va en negativo y opaca sobre C17, en blanco en las demás; la pestaña activa en negro.

| Pantalla | Ruta | Cómo se presenta |
|---|---|---|
| C17 Descubrir | `/(pestanas)/descubrir` | raíz de la pestaña, pantalla completa negra |
| C18 Intereses | `/intereses` (primer ingreso, modal a pantalla completa) y `/(pestanas)/perfil/intereses` (editable) | modal / pila |
| C1 Rifas | `/(pestanas)/rifas` | raíz; hojas «Filtros» y «Ordenar» |
| C2 Ficha | `/rifa/[id]` | pila global (se abre desde Descubrir, Rifas, perfiles y el asistente) |
| C3 Garantías | `/rifa/[id]/garantias` y `/rifa/[id]/garantias/[sello]` | pila |
| C4 Selector | `/rifa/[id]/numeros` | pila, **sin barra de pestañas** |
| C5 Registro o ingreso | `/ingreso` (pasos 1–3 en la misma ruta, `?paso=`) | modal |
| C6 Resumen y pago | `/compra/[reserva]` | pila sin pestañas; hoja «Elige cómo pagar» |
| C7 Boleto | `/compra/[reserva]/boleto` | reemplaza la compra (no se vuelve al pago) |
| C8 Pago fallido / reserva vencida | `/compra/[reserva]/fallo?motivo=pago|vencida` | reemplaza |
| C9 Boletos | `/(pestanas)/boletos` | raíz |
| C10 Detalle de boleto | `/boleto/[id]` | pila |
| C11 Resultado | `/rifa/[id]/resultado` | pila |
| C12 Ganaste | `/premio/[id]` | pila |
| C13 Verificación | `/premio/[id]/verificacion` (+ `/camara?lado=frente|reverso`, `/selfie`) | pila; cámara a pantalla completa |
| C14 Entrega | `/premio/[id]/entrega` | pila; hojas de fecha y confirmación |
| C15 Verificador público | `/verificar` y `/verificar/escaner` | sin cuenta; también por enlace profundo `clover://verificar/[codigo]` |
| C16 Cuenta y soporte | `/(pestanas)/perfil/cuenta`, `/reclamo` (lista), `/reclamo/[id]`, `/reclamo/nuevo` | pila dentro de Perfil; los reclamos, pila global |
| C19 Perfil del rifador | `/rifador/[id]` | pila global |
| C20 Preguntas | `/rifa/[id]/preguntas` | pila; hoja «Preguntar» |
| C21 Mi perfil | `/(pestanas)/perfil` y `/(pestanas)/perfil/editar` | raíz |
| C22 Perfil de otro comprador | `/comprador/[alias]` | pila |
| C23 Privacidad | `/(pestanas)/perfil/privacidad` | pila |
| C24 Mensajes | `/(pestanas)/mensajes` | raíz; asistente fijado arriba |
| C25 Conversación | `/chat/[id]` | pila sin pestañas |
| C26 Grupo | `/grupo/[id]` (+ `/miembros`, `/rifas`) | pila; el chat no lleva pestañas, la cabecera abre miembros y rifas |
| C27 Crear grupo | `/grupo/nuevo` | modal |
| C28 Canal de la rifa | `/canal/[id]` | pila |
| C29 Reportar | `/reportar?tipo=&id=` | modal |
| C30 Asistente | `/asistente` | pila sin pestañas |
| C31 Compra guiada | dentro de `/asistente` (tarjetas y hoja de la pasarela en el mismo hilo) | — |

Bienvenida: no está en el listado. El acceso a C15 sin cuenta queda en C5 (enlace «Verificar un boleto») y por enlace profundo; se anota en la entrega.

## Gestos

- **C17:** `FlatList` vertical con `pagingEnabled` y `snapToInterval` del alto de la pantalla; un video por página; solo reproduce el visible (`onViewableItemsChanged`). Tocar pausa; doble toque guarda. Al final, la tarjeta «Ya viste todo».
- **C4:** desplazamiento por bloques de 100 con la tira de rangos; celdas de 64 × 48; tocar selecciona, tocar de nuevo suelta.
- **Hojas inferiores:** arrastrar hacia abajo cierra; atrás del sistema cierra primero la hoja (Android).
- **Arrastrar para actualizar** en C1, C9 y C24 (`RefreshControl`).
- **Atrás de Android:** con `BackHandler` en C5 (paso anterior), C6 con pasarela abierta (pregunta), C13 enviando (bloquea), C27 y C29 con datos (pregunta descartar), C31 con pago en proceso (bloquea).

## Permisos del sistema

Siempre primero el **Permiso previo** propio (tres formas: cámara, fotos, notificaciones) y luego el diálogo del sistema. Si quedó negado, el estado negado con «Abrir ajustes del teléfono» (`Linking.openSettings()`).

| Permiso | Módulo | Dónde |
|---|---|---|
| Cámara | `expo-camera` (lectura de QR con `CameraView` y `barcodeScannerSettings`) | C13 (cédula y selfie), C15 (escáner), C21 (foto de perfil) |
| Fotos | `expo-image-picker` (selector del sistema) y `expo-media-library` (guardar boleto) | C7/C10 «Guardar», C14 declaración, C21, C27, C29 |
| Notificaciones | `expo-notifications` (permiso y avisos locales; sin servidor de push) | C7 tras la primera compra, C24, C16 |

Compartir: `expo-sharing` / `Share` de React Native. Captura del boleto: `react-native-view-shot`, si `docs-ui/VERSIONES.md` lo admite; si no, solo compartir el enlace.

## Adaptadores simulados

- **Video (C17, C2, C19):** `expo-video` con una muestra local o, si no hay muestra, el marcador sobrio de la base. Una interfaz `FuenteVideo` para cambiarla después.
- **Pasarela (C6, C31):** formulario simulado dentro de un contenedor rotulado «Pasarela de pagos». La app nunca guarda ni envía datos de tarjeta: el adaptador solo devuelve `aprobado | rechazado | pendiente`. En ensayo se puede forzar el resultado.
- **Chat (C25, C26, C28):** conversación de ejemplo con eco local; detecta teléfono o enlace de pago y los oculta («teléfono oculto», «enlace de pago oculto»).
- **Asistente (C30, C31):** respuestas guionizadas por palabras clave, siempre firmadas «Asistente de Clover · IA», con tarjetas de rifas, garantías y boletos.

## Datos por pantalla

Las pantallas leen del repositorio de `@clover/datos-compradores` (implementación de ejemplo o API, elegida con `EXPO_PUBLIC_DATOS=ejemplo|api`). Nombres tentativos; se ajustan al paquete cuando exista.

| Pantalla | Necesita |
|---|---|
| C17 | feed de videos de rifas en venta (premio, precio, % vendido, sellos, rifador, autorización), seguir, guardar |
| C18 | categorías; intereses del usuario (leer y guardar) |
| C1 | rifas en venta con filtros (categoría, rango de precio, fecha) y orden |
| C2 | detalle de rifa, disponibles en vivo, reglas, rifador |
| C3 | sellos de garantía y su comprobante |
| C4 | estado de los 1.000 números (disponible, reservado, vendido, tuyo), reservar (máx. 10), al azar |
| C5 | pedir código, verificar código, crear cuenta (nombre, documento, +18) |
| C6 | reserva con vencimiento, medios de pago, pagar (pasarela) |
| C7 | boleto con QR y código `CLV-…` |
| C8 | motivo del fallo; números liberados |
| C9 | boletos del usuario agrupados por rifa, con estado y cuenta regresiva |
| C10 | detalle de boleto y línea de tiempo |
| C11 | resultado: número ganador, evidencia, hora, si ganó |
| C12–C14 | proceso de premio: pasos, verificación (envío de fotos), propuesta y acuerdo de entrega, acta, declaración |
| C15 | verificar por código o QR (válido, no válido, anulado) e historial de la rifa |
| C16 | datos de cuenta, preferencias de notificación, reclamos (lista y nuevo), eliminar cuenta |
| C19 | perfil de rifador: videos, rifas activas y pasadas, entregas con evidencia |
| C20 | preguntas y respuestas; preguntar |
| C21–C23 | mi perfil, editar, perfil de otro comprador, privacidad, bloquear y desbloquear |
| C24–C29 | bandeja, conversaciones, grupos, miembros, canal, crear grupo, reportar |
| C30–C31 | (local) guion del asistente; reservar y pagar reutilizan C4 y C6 |

Lo que falte en el paquete va en `src/datos-local/` y en `BRECHAS-api.md`.

## Reglas que se comprueban

- Línea «Juega con responsabilidad · +18 · Aplican condiciones» en C17, C1–C8, C19, C26, C28, C30 y C31.
- Banda de ensayo cuando `EXPO_PUBLIC_ENTORNO=ensayo` (texto acordado: «Entorno de ensayo · Ninguna compra es real»).
- Se dice «boleto»; español de Colombia, tuteando.
- Objetivos táctiles ≥ 48 px (`hitSlop` donde el dibujo es menor), `accessibilityRole`, `accessibilityLabel` y `accessibilityState` en todo control; la cuadrícula de C4 anuncia «Número 0427, disponible».
- Verde ≤ 10 % por pantalla; «Tuyo» en negro.

## Reparto en subagentes

Uno por flujo, cada uno en su carpeta: `src/pantallas/f1` (C17, C18, C1–C8), `f2` (C9–C16), `f3` (C19–C31). Yo hago antes la base compartida (navegación, adaptadores, permisos, estado, banda de ensayo, línea responsable) y al final integro, reviso tipos, lint, pruebas y capturas.

## Comprobación

- `npx expo start --web --port 8101` y capturas a 390 × 844 de cada pantalla y estado, comparadas con `diseno/comp/ver/*.png`.
- Emulador de Android: este equipo tiene el SDK en `%LOCALAPPDATA%\Android\Sdk` (adb 1.0.41, fuera del PATH) y el dispositivo virtual `Medium_Phone_API_35`. Se prueba ahí con Expo Go o una compilación de desarrollo local, sin servicios de Expo.
- Sin dispositivo real no se comprueban: cámara y lectura de QR, diálogos de permisos del sistema, notificaciones, reproducción de video y gestos táctiles finos.

## Segunda tanda · Persona A

Comprar y recibir (combos, compra mínima, lugar, registro de jugador, respaldo, código de entrega y sorteo). **Terminada el 25/12/2026.** Código en `src/pantallas/compra2026/` y en C1–C7, C9–C12, C14–C17 y C30. Sin commits.

**Hecho**

- Comparadas con su tablero todas las pantallas del reparto, más Registro, RegistroRevisar, RegistroMenor, SorteoResultado y SorteoSinVender. Las diferencias que se dejan están en `ENTREGA.md`.
- Recorridas con clics en la web de Expo a 390 de ancho, contra el servidor real. El detalle está en `ENTREGA.md`.
- Pruebas en `pruebas/compra2026/` (comprar, recibir, registro, sesión, asistente, token).

**Falta**

- Probar en un teléfono: cámara, GPS, `expo-secure-store`, elegir archivos y descargar PDF.
- Hecho el 28/12/2026: sorteo con número al azar recorrido con el servidor real (antes, en vivo, señal caída, con ganador, sin vender y la prueba). En el celular falta verlo con video de verdad.
- SorteoVivo, SorteoCaida, la grabación y PruebaSorteo están construidos (`compra2026/Sorteo.tsx`, `SorteoPrueba.tsx`, `sorteo-piezas.tsx`). La grabación y las redes solo se abren si el servidor da un enlace https.
- Decidir si en la web de Expo la sesión sigue en `localStorage`, como en la web de compradores. En iOS y Android el token solo va en `expo-secure-store`.

**Para quien siga (Persona B)**

- Perfil, Mensajes, chat, Cuenta, Editar perfil y Privacidad ya piden cuenta con `conSesion(Pantalla, texto, raiz)` de `src/pantallas/cuenta/piezas.tsx`, puesto en su archivo de ruta. Antes, sin cuenta, decían «Revisa tu conexión». `ConSesion` ya no exige `ruta`.
- Si el servidor cierra la sesión, `src/datos/sesion-perdida.ts` avisa y la app la quita. No hay que manejar ese caso en cada pantalla.

## Segunda tanda · Persona B

Cuenta y comunidad (regalos, gustos, idioma y país, comunidad, avisos, perfil, mensajes, grupos, cuenta y reclamos). **Terminada el 25/12/2026.** Código en `src/pantallas/cuenta/`, `src/pantallas/f3/` y C16. Sin commits.

**Hecho**

- Comparadas con su tablero todas las pantallas del reparto, incluidas las que estaban a medias.
- Recorridas con clics en la web de Expo a 390 de ancho, contra el servidor real. El detalle está en `ENTREGA.md`.
- Cerrados los pendientes de «comprar y recibir»: formato de la declaración, fechas y premio aceptado del respaldo, cierre en el verificador, aviso de la nueva fecha, «Ya lo recibí» y «Cerrar» del QR.

**Falta**

- Probar en un teléfono. La lista está en `ENTREGA.md`, «Solo se puede probar en un teléfono».
- Lo que depende del servidor está en `BRECHAS-api.md`.
