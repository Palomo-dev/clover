# Clover · Compradores · app móvil · entrega

React Native con Expo SDK 58 y TypeScript, para iOS y Android, con Expo Router. Las versiones son las de `docs-ui/VERSIONES.md`. Las 31 pantallas (C1 a C31) están construidas con sus estados, a partir de los diseños aprobados (`diseno/comp/`). Toda la app se puede recorrer con los datos de ejemplo de `@clover/datos-compradores`.

## Cómo correrla

Desde `apps/compradores-movil`:

```powershell
npx expo start --web --port 8101          # Expo para web
npx expo start --port 8201                 # Metro para el emulador o un teléfono con Expo Go
npx tsc --noEmit
npx eslint app src pruebas
npx jest --runInBand
node herramientas/capturas.mjs             # capturas web a 390 × 844 en capturas/web/
bash herramientas/capturas-android.sh      # capturas del emulador en capturas/android/
```

- **Emulador:** cómo se arranca y se comparte con rifadores está en `EMULADOR.md`.
- **Variables (`.env`):**
  - `EXPO_PUBLIC_DATOS=ejemplo|api`: qué implementación del repositorio se usa.
  - `EXPO_PUBLIC_ENTORNO=ensayo|produccion`: en ensayo se ve la banda.
  - `EXPO_PUBLIC_API_URL`: dirección de la API.

## Qué quedó

- **Navegación:**
  - Cinco pestañas: Descubrir · Rifas · Boletos · Mensajes · Perfil, cada una con su pila. Las fichas, boletos y perfiles se apilan en la pestaña actual (grupos en arreglo de Expo Router: `app/(pestanas)/(descubrir,rifas,boletos,mensajes,perfil)/`).
  - Sin barra de pestañas: compra (C4 a C8), verificación con cámara (C13), verificador público (C15), chats (C25 a C31) e intereses al primer ingreso (C18).
  - Modales: C5, C27, C29 y «Abrir un reclamo».
  - La tabla completa de rutas está en `PLAN.md`.
- **Flujo 1 (C17, C18, C1 a C8):**
  - Feed de videos vertical con paginado y un solo video reproduciendo.
  - Catálogo con filtros y orden, ficha y garantías con comprobante.
  - Selector de números. Ingreso con código, resumen y pago con la pasarela simulada, boleto de la página 23 (guardar en fotos y compartir), pago fallido y reserva vencida.
- **Flujo 2 (C9 a C16):**
  - Boletos con cuenta regresiva, detalle con QR y línea de tiempo, resultado (con el giro de 12° que se apaga con «reducir movimiento»).
  - Ganaste con sus tres pasos. Verificación con cámara real para la cédula y la selfie, entrega del premio con propuesta de fecha y carga de la declaración.
  - Verificador público sin cuenta, por código, por QR (escáner con `expo-camera`) y por enlace profundo `clover://verificar/<código>`.
  - Cuenta y soporte, con reclamos.
- **Flujo 3 (C19 a C31):**
  - Perfil del rifador, preguntas, mi perfil y su edición, perfil de otro comprador, privacidad con bloqueo y desbloqueo.
  - Mensajes con el asistente fijado arriba. Conversación y grupo con eco local y ocultamiento de teléfonos y enlaces de pago; crear grupo, canal de solo lectura y reportar.
  - Asistente (siempre «Asistente de Clover · IA») con compra guiada: «Sí, reservar» y «Confirmar y pagar» son dos confirmaciones separadas, y el formulario va dentro de «Pasarela de pagos».
- **Permisos del sistema:** siempre van en este orden: Permiso previo propio, luego el diálogo del sistema y, si se niega, el estado negado con «Abrir ajustes del teléfono».
  - Cámara (C13, C15 y la foto de perfil), con `expo-camera`.
  - Fotos (C14, C16, C21, C27 y C29), con `expo-image-picker`.
  - Guardar el boleto en fotos (C7 y C10), con `expo-media-library` y `react-native-view-shot`.
  - Notificaciones (C7 tras la primera compra, C16 y C24), con `expo-notifications` y avisos locales.
- **Atrás de Android:**
  - C5 retrocede un paso.
  - C6 con la pasarela abierta pregunta «¿Cancelar el pago?».
  - Queda bloqueado en C13 mientras envía las fotos y en C31 con el pago en proceso («No cierres esta pantalla.»).
  - C21, C27 y C29 preguntan si descartar lo escrito.
- **Reglas:**
  - Línea de juego responsable en todo punto de compra (C17, C1 a C8, C19, C26, C28, C30 y C31).
  - Banda de ensayo arriba en todas las pantallas.
  - Se dice «boleto».
  - Verde solo en compra, progreso, ganador y paso hecho. «Tuyo» y la pestaña activa van en negro.
  - Accesibilidad: todo control lleva rol, nombre y estado para el lector de pantalla, con objetivos táctiles de 48 px.

## Diferencias con el diseño

- **Tamaño de la rifa (regla nueva):** ya no es una lista fija de tamaños; hay rifas de 100.000 boletos (00000 a 99999).
  - Los números se escriben con `numeroBoleto(n, rifa.cifras)`: mínimo cuatro cifras y cinco en las de 100.000.
  - En **C4**, hasta 1.000 números se usa la cuadrícula completa. Con más, primero se elige un bloque de 1.000 y luego sus números, con el buscador y «Al azar» siempre visibles. La disponibilidad se pide por bloques (`repo.bloques` y `repo.numeros(rango)`), nunca la rifa entera.
  - En **C10 y C11**, el número va con todas sus cifras. C11 muestra el número y la serie del premio mayor y cómo sale de ahí el ganador (`reglaSorteo`).
  - En **C1**, el filtro de tamaño muestra los tamaños que hay en el catálogo. Ningún texto dice «100, 1.000 o 10.000».
- **Pasarela:** el formulario de C6 y C31 trae los campos de la especificación (tarjeta con cuotas, PSE, Nequi y Daviplata). Es un formulario de muestra: los campos no se leen y el resultado lo decide `repo.pagar`.
- **Banda de ensayo:** dice «ENSAYO · Ninguna compra es real», y el lector de pantalla lee el texto acordado «Entorno de ensayo · Ninguna compra es real».
- **Textos que no estaban en la especificación:** los agregaron los tres flujos para estados que el diseño no cubría; están en «Textos nuevos», abajo.
- **Motivo de anulación en C15:** se muestra el que trae el repositorio compartido («La pasarela de pagos revirtió el pago…»), no el de f2.md.

### Textos nuevos

- **C4:** «El 0427 ya es tuyo.», «Elige un bloque para ver sus números.», «Ya no quedan números disponibles en esta rifa.».
- **C5:** «Ensayo: usa el código 123456.» (solo en ensayo).
- **C7:** «No pudimos guardar el boleto. Inténtalo de nuevo.» y «Para guardar tu boleto, permite el acceso a tus fotos en los ajustes del teléfono.».
- **C11:** «El sorteo aún no se juega».
- **C12:** «Propuesta enviada».
- **C13:** «Te verificarás en persona el día de la entrega.».
- **C14:** «Marca la casilla para confirmar.».
- **C21:** «¿Descartar los cambios?».
- **C25:** el aviso de enlace oculto («No enviamos el enlace…»).
- **Avisos cortos:** «Copiamos el mensaje.», «Enviamos las invitaciones.», «Silenciaste esta conversación.».

## Componentes locales (`src/locales/`, mientras no exista `@clover/ui-movil`)

- **Texto e íconos:**
  - `Texto` (escala del manual) y `ProveedorTema`/`useTema` (claro y negativo).
  - `Icono` (los 88 de `@clover/tokens/iconos`, dibujados con `react-native-svg`) y `Logo` (SVG original).
- **Controles:** `Boton` (principal, compra, secundario, texto), `BotonIcono`, `Chip`, `FilaChips`, `Campo`, `Casilla`, `Interruptor`, `Segmentado`.
- **Marco:** `Pantalla` (zona segura y banda de ensayo), `Desplazable`, `Cabecera`, `CabeceraGrande`, `PieFijo`, `LineaResponsable`, `Hoja` (hoja inferior con arrastre), `Dialogo`, `AvisoEmergente`, `useAtrasAndroid`.
- **Bloques:** `Tarjeta`, `FotoMarcador`, `Rotulo`, `Etiqueta`, `SelloGarantias`, `Verificado`, `Progreso`, `BarraPasos`, `Pasos`, `Fila`, `Resumen`, `Datos`, `Avatar`, `Qr`, `Boleto` (vertical), `Seccion`, `Separador`, `CajaIcono`.
- **Estados:** `Cargando`, `Esqueleto`, `Estado`, `ErrorCarga`, `Aviso`.
- **Navegación:** `src/navegacion/BarraPestanas.tsx`, la barra de la base (64 px más la zona segura), en negativo sobre el feed de videos.
- **Piezas propias de cada flujo** (`src/pantallas/fN/comun/`), candidatas a subir a la base: lista de datos, pasos con avance, visor de cámara, carga de archivo, temporizador, burbuja de chat, barra de escritura, menú en hoja, pestañas de sección, chip de sugerencia y tarjetas de rifa en chat.

Cuando aparezca cada componente en `@clover/ui-movil` se cambia la importación y se borra la versión local.

## Módulos agregados

`docs-ui/VERSIONES.md` no los tenía. Usé las versiones de `expo/bundledNativeModules.json` de `expo@58.1.0`, el mismo criterio de esa tabla, e instalé desde la raíz con el candado:

- `expo-video ~58.0.14`
- `expo-notifications ~58.1.10`
- `expo-image-picker ~58.0.10`
- `expo-media-library ~58.0.14`
- `expo-sharing ~58.0.24`
- `expo-linking ~58.0.17`
- `expo-constants ~58.0.16`
- `react-native-screens ~4.30.1`
- `react-native-view-shot 6.1.1`

Quedaron sin agregar, por el disco lleno: `expo-clipboard` (copiar solo funciona en web), `expo-haptics` (la vibración usa `Vibration`), `expo-brightness` (brillo del QR), `expo-document-picker` (se usa el selector de fotos), `expo-print` (PDF del boleto) y `expo-secure-store` (token de sesión).

## Brechas con la API

Están en `BRECHAS-api.md`. En corto:

- Con `EXPO_PUBLIC_DATOS=api` se usa el repositorio de API con el de ejemplo como respaldo para lo que el contrato no ofrece: lo social, el premio C12–C14 y Descubrir.
- Faltan la disponibilidad en vivo, el chat en tiempo real, guardar el perfil, el asistente real, el registro del token de push y un almacén seguro para la sesión.
- No pude probar contra la API real: su base de datos dejó de aceptar conexiones cuando se llenó el disco.

## Comprobación

- **Tipos, lint y pruebas:** ver «Salida real» al final.
- **Expo para web (8101):** capturé las 37 rutas que se abren por dirección a 390 × 844 con un teléfono emulado (`herramientas/capturas.mjs`, en `capturas/web/`) y las comparé con `diseno/comp/ver/`. Corregí lo que vi:
  - Los chips horizontales se aplastaban en web.
  - El pulgar de los interruptores salía verde azulado (color por defecto de react-native-web).
  - Las publicaciones del canal C28 salían de cabeza (lista invertida con `RefreshControl` en web).
  - La pasarela tenía el rótulo duplicado y el botón equivocado en C31.
  - La barra de pestañas fallaba al tocarla (cambio de API de Expo Router 58).
- **Recorridos interactivos en web:** la compra completa C4 → C5 → C6 → C7 y la compra guiada C30 → C31 las recorrieron los subagentes de cada flujo.
- **Emulador de Android** (`Medium_Phone_API_35`, Android 15, Expo Go, Metro en el 8201): ver «Android» abajo.
- **iOS:** no se puede probar en Windows. No hay simulador de iOS ni Mac.

### Android

- **Lo que sí funciona:**
  - El paquete nativo se construye sin errores (`Android Bundled … 1.653 módulos`) y la app abre en Expo Go.
  - En el emulador se vieron bien, con Geist, la banda de ensayo, la barra de pestañas y los mismos datos que en web: C18 Intereses, C17 Descubrir (barra en negativo), C1 Rifas, C2 Ficha, C3 Garantías, C4 (cuadrícula de 1.000 con celdas de cuatro cifras), C4 con la rifa de 100.000 (lista de bloques «00000-00999» con sus disponibles), C5 Ingreso, C9 Boletos, C13 «Identidad verificada» y C24 Mensajes (asistente fijado arriba y Permiso previo de notificaciones).
  - En `capturas/android/` quedaron cuatro capturas con el aviso del sistema encima; `capturas/android/LEEME.md` explica cuáles se vieron limpias en pasadas anteriores.
- **Error encontrado y corregido:** «The action 'GO_BACK' was not handled». Aparecía al volver desde una pantalla abierta por enlace profundo o al primer ingreso. Ahora todas las pantallas usan `volverAtras()` (`src/navegacion/volver.ts`), que va a Descubrir cuando no hay pantalla anterior.
- **Lo que no se pudo completar:** el recorrido de las 31 pantallas en el emulador.
  - El equipo estuvo saturado durante toda la comprobación: seis sesiones, más de 60 procesos de Node, menos de 2 GB de RAM libres y el disco C: entre 250 MB y 2 GB libres.
  - Con eso, Expo Go tardaba de 20 a 45 s en cada navegación y terminaba en «Expo Go isn't responding», incluso abriendo en frío. Al final el propio sistema Android del emulador quedó sin responder.
  - Es un bloqueo del hilo de interfaz del emulador, no un error en pantalla de la app: no salió ninguna pantalla roja de Metro con el código final.
  - Para repetirlo con el equipo descargado: `bash herramientas/recorrido-android.sh "tab-C17=descubrir" "C2=rifa/moto-yamaha-mt03" …`, que espera a que la pantalla cambie antes de capturar.
- **Emulador:** lo dejé abierto, como pide el reparto con rifadores.

### Lo que no se pudo comprobar sin un teléfono real

- **Cámara:** lectura de QR, cédula y selfie. En web y en el emulador sin cámara se ve el estado sin cámara. Los diálogos de permiso del sistema solo se vieron en el emulador.
- **Notificaciones:** su llegada real, incluidos los avisos locales con la app cerrada. No hay servidor de push.
- **Video:** no hay muestras de video. Se ve el marcador; `expo-video` está conectado pero sin probar con un archivo.
- **Gestos finos:** deslizar el feed con el dedo, arrastrar la hoja, el gesto atrás desde el borde.
- **Guardar en fotos:** se probó en web (no aplica) y en las pruebas simuladas.
- **Lector de pantalla:** TalkBack y VoiceOver no se recorrieron. Las etiquetas están revisadas en código y en las pruebas.

## Pendientes

- **Estados que dependen de datos que el repositorio no da:**
  - Sin conexión en C9, C10, C24, C25, C26 y C30.
  - «Resultado nuevo sin ver».
  - Rifador suspendido.
  - «Ya reportado».
  - Grupo en revisión.
- **Interacción:**
  - Deslizar una fila en C24.
  - Brillo al máximo con el QR a pantalla completa.
  - Guía en vivo y captura automática en el visor de la cédula.
  - Visor de PDF y navegador integrado para documentos y PSE.
- **Navegación:** al abrir una ruta compartida por dirección en web, se queda en la pestaña Boletos. Dentro de la app se apila en la pestaña actual.
- **Disco:** durante el trabajo el disco C: se llenó (llegó a 250 MB libres). No borré nada fuera de esta carpeta.

## Salida real de las comprobaciones

Desde `apps/compradores-movil`, con el código final (`capturas/salida-comprobaciones.txt`):

```
tsc salida: 0
eslint salida: 0
Test Suites: 12 passed, 12 total
Tests:       82 passed, 82 total
Time:        67.532 s
```

Las suites cubren la base (banda de ensayo, línea responsable y boleto con cinco cifras) y las 31 pantallas, repartidas por flujo:

- **Flujo 1:** descubrir, intereses, catálogo y compra. Incluye que ninguna consulta de C4 pase de 1.000 números.
- **Flujo 2:** boletos, premio y verificador con cuenta. Incluye el boleto anulado y la rifa de 100.000.
- **Flujo 3:** perfiles, mensajes y asistente. Incluye las dos confirmaciones de C31, el pago rechazado y que no se envíen números de tarjeta.
