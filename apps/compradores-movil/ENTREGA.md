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
  - `EXPO_PUBLIC_API_URL`: dirección de la API, según dónde corre la app:
    - **Web (8101):** `http://localhost:8000`.
    - **Emulador de Android:** `http://localhost:8000` también sirve, porque la app cambia sola `localhost` por `10.0.2.2` en Android (`src/datos/repositorio.tsx`). También se puede escribir `http://10.0.2.2:8000`.
    - **Celular físico en la misma red:** la IP del equipo, por ejemplo `http://192.168.1.20:8000`. Ni `localhost` ni `10.0.2.2` llegan al equipo desde un celular. El origen debe estar en `CLOVER_CORS_ORIGENES` del backend solo para web: las apps nativas no pasan por CORS.
- **Metro debe vigilar archivos.** Si arranca con `CI=1` o con «Failed to start watch mode», ve los cambios en archivos que ya conocía pero no los archivos nuevos, y la app termina en pantalla roja con «Unable to resolve module». Hay que reiniciarlo sin `CI=1`.

## Segunda tanda · comprar y recibir (25/12/2026)

Combos, compra mínima, venta por lugar, registro de jugador, respaldo, código de entrega y sorteo.

### Recorrido con el servidor real

Web de Expo a 390 de ancho, base propia y API en ensayo.

- **Con clics:** ingreso y cuenta nueva; registro de jugador (cédula leída, ilegible y de un menor); compra sencilla, con mínimo y de un combo; número que se fue mientras se elegía; lugares donde no se puede comprar; boleto y QR; ganar un premio y un combo; identidad; fecha propuesta por quien ganó y por el rifador; código de entrega; declaración en foto, en PDF y dañada; confirmar el recibo; pedir el respaldo, aceptar el equivalente y ver el cierre; sesión vencida y sesión abierta en otro dispositivo; sorteo con número al azar en sus momentos antes, jugándose y sin vender.
- **Por API:** lo que hacen el rifador (proponer, aceptar, registrar el acta) y el panel (resultado de la lotería, cierre, caso de respaldo, armar el sorteo al azar), y el reloj de ensayo.

### Lo que se corrigió

- Sin cuenta, Boletos, Perfil y Mensajes decían «Revisa tu conexión» y no dejaban ingresar.
- La app no se enteraba de que el servidor había cerrado la sesión.
- La foto de la declaración no subía desde la web de Expo (422). El arreglo está en `@clover/datos-compradores`.
- Desde el respaldo, «Subirla» llevaba a una pantalla sin salida. Ahora sube ahí mismo.
- El registro trataba la cédula de un menor como una foto ilegible y dejaba seguir a mano.
- Las rifas con número al azar decían «Lotería de » sin nombre, y su resultado abría la pantalla de lotería.
- Los mensajes sin leer seguían contados después de salir de la cuenta.
- El respaldo público no mostraba la fecha del sorteo.
- El paso de datos decía «Continuar al pago» aunque no hubiera compra.

### Diferencias con el tablero que se dejan

- «›» en vez de «→», y la X de las hojas sin círculo: así son los componentes compartidos.
- «Escribirle al rifador» en vez de «Cambiar la propuesta»: el servidor no recibe otra hasta que respondan.
- Sorteo con número al azar: sin video, sin grabación y sin «Ver la prueba completa».
- Con el QR en grande no dice «Subimos el brillo»: la app no lo sube.

## Segunda tanda · cuenta y comunidad (25/12/2026)

Con los mismos métodos, reglas y textos de la web. Las pantallas están en `src/pantallas/cuenta/`; las rutas, en `app/`.

| Parte | Rutas |
| --- | --- |
| Regalos | `/regalos`, `/regalos/[id]`, `/regalos/[id]/datos`, `/regalos/[id]/prueba`; el aviso sobre Boletos y los regalos de una rifa salen solo a quien compró |
| Gustos | `/gustos`, `/para-ti`; «Por qué veo esto» y «No me interesa» están en «Más» de Descubrir, también para combos |
| Avisos | `/avisos`, con la campana en Rifas y en Perfil |
| Idioma y país | `/idioma-pais`, `/pais/[pais]`, y la bienvenida la primera vez |
| Comunidad | `/comunidad`, `/tu-gente`, `/solicitudes`, `/g/[codigo]`; el perfil de otra persona y la solicitud de mensaje siguen en `/comprador/[id]` y `/chat/[id]` |

- **Enlaces de la web.** `app/+native-intent.tsx` lleva `/g/<código>`, `/perfil/regalos/<id>` y `/avisos` a su pantalla. Tocar una notificación abre lo mismo que tocar ese aviso en la bandeja (`src/permisos/notificaciones.tsx`).
- **Idiomas.** Español, inglés y portugués en `src/idiomas/`. Está traducido Rifas, la ficha y lo de idioma y país; el resto sigue en español y la app lo dice al cambiar. Para ampliar, se agregan frases a `en.ts`, `pt.ts` o `comunes.ts` y se envuelve la pantalla en `<Traducida>`.
- **Preferencias del teléfono** (`src/datos/preferencias.ts`): idioma, país y avisos ya vistos. Ahí nunca va el token ni datos personales.

### Recorrido con el servidor real

Web de Expo a 390 de ancho, con clics. Lo del rifador, el panel y las otras personas, por API.

- **Regalos:** los de una rifa, ganar, datos (llave, cuenta, bono y producto), espera, comprobante, confirmar, «no me llegó», revisión, atrasado, tomado por Clover, último aviso, vencido, cancelado, no salir y la lista vacía.
- **Gustos:** elegir, ajustar, pausar, borrar, por qué veo esto y no me interesa.
- **Idioma y país:** inglés, portugués, país cerrado, avisarme y quitar el aviso.
- **Comunidad:** seguir, amigos, perfiles, solicitudes de amistad y de mensaje, grupos (crear, invitar, enlace directo y con aprobación, salir), foto en revisión y rifa compartida.
- **Avisos:** la bandeja y 13 tipos de aviso, cada uno a su pantalla.
- **Cuenta:** editar perfil y ciudad, cambiar el correo con código, eliminar la cuenta, privacidad, asistente y reclamos completos.
- **Comprar y recibir:** formato de la declaración sin acta, respaldo de principio a fin con «Ya lo recibí» antes del cierre, y número sin vender con el aviso de la nueva fecha.

### Lo que se corrigió

- Con lotería, si salía un número sin vender, el resultado decía «Esta vez no ganaste» y que el rifador coordinaba la entrega. Ahora dice que no hubo ganador y que el boleto sigue.
- «Ver la evidencia» mostraba un espacio de muestra y un enlace que no abría. El enlace a la lotería solo sale si el servidor lo trae.
- Eliminar la cuenta no la eliminaba en el servidor.
- Con muchos boletos en una rifa, el sorteo los ponía todos en una línea. Ahora muestra 12 y el paso a la lista.
- Los reclamos no tenían dirección propia y un aviso no podía abrirlos.

### Diferencias con el tablero que se dejan

- Regalo atrasado: no dice el día en que lo toma Clover, porque el servidor no lo manda.
- Regalo vencido: dice «a tiempo» en vez de la fecha, por lo mismo.
- «Ya no me avisen» en el aviso de un país: no está en el tablero, pero hacía falta para quitarlo.
- Lotería con número sin vender: usa la pantalla del resultado, con el mismo título y botón del tablero, porque no hay video.

### Solo se puede probar en un teléfono

- Cámara: cédula, selfie, código QR y foto de perfil.
- GPS y permiso de ubicación.
- Sesión guardada en `expo-secure-store`, y que siga al cerrar la app.
- Notificaciones con la app cerrada, y que al tocarlas abran su pantalla.
- Enlaces `/g/…`, regalos y avisos abiertos desde otra app.
- Elegir fotos y archivos, y guardar o compartir los PDF y el boleto.
- Gestos, atrás de Android, vibración y teclado sobre los formularios.
- TalkBack y VoiceOver.
- Video real en Descubrir.

## Cambios del 01/12/2026 (pedidos del usuario)

### Descubrir (C17): reproductor

Pedido: «los videos se le acaba el tiempo y no bajan solos… el título y toda la información debería desaparecer a los segundos… pausar el video o reproducir más rápido al darle un click sostenido en un costado».

- **Avance automático.** Al terminar un video pasa solo al siguiente; después del último, «Viste todos los videos por ahora». No avanza en pausa, mientras se mantiene presionado, con la hoja «Más» abierta, mientras se comparte ni con lector de pantalla o «reducir movimiento». Al ir a «Preguntar» o «Elegir números», la pantalla pierde el foco y el video se detiene.
- **La información se oculta a los 4 s.** Se desvanecen el rifador, el premio, los datos, las ventas, el sello, los botones laterales y la barra superior (pestañas, pausa, velocidad, sonido y «Más»). Un toque la muestra y otro la oculta; cualquier interacción reinicia la cuenta. En pausa no se oculta.
- **Lo que nunca se oculta:**
  - La banda de ensayo.
  - Una franja con la autorización y «+18 · Juega con responsabilidad», completa, en dos líneas si no cabe.
  - La barra fina de avance y la barra de pestañas.
  - «Elegir números», en versión compacta a la derecha.
- **Pausar y 2×.** Mantener presionado el centro pausa mientras dure. Un costado (tercio izquierdo o derecho) reproduce a 2× con la pastilla «2×» y una vibración leve en Android. Con la información visible hay botones de pausar y reproducir, y de «1×»/«2×», con nombre accesible. El toque ya no pausa: ahora muestra u oculta la información.
- **Accesibilidad.** Con lector de pantalla o «reducir movimiento», la información no se oculta y no hay avance automático. La superficie del video tiene acciones accesibles (pausar, siguiente, anterior). En web, react-native-web dice siempre que hay lector de pantalla, así que ahí solo cuenta «reducir movimiento».
- **Gestos.** Los primeros 24 px del borde izquierdo no reaccionan, para no pelear con el gesto de volver de iOS. Si la persona empieza a deslizar mientras mantiene presionado, se suelta.
- **Video.** `src/adaptadores/video.tsx` maneja igual el video real (`expo-video`: velocidad, fin y avance) y el marcador con temporizador de la duración.
- **Reglas** en `src/pantallas/f1/comun/piezas.tsx` (al final). Pruebas en `pruebas/f1/reproductor.test.tsx`:
  - Las reglas puras.
  - Ocultar a los 4 s con la franja legal, el avance y «Elegir números» presentes.
  - El toque que muestra y oculta.
  - Mantener el centro y un costado.
  - El avance automático.
  - Sin ocultar en pausa ni con lector de pantalla.
- **Capturas:**
  - Web: `capturas/descubrir/` (información visible, oculta, al tocar, a 2× y en pausa).
  - Emulador: `capturas/android/C17-info-oculta.png` y `C17-avanzo-solo-info-visible.png`. Es el mismo feed: al terminar el primer video (0:24) pasó solo al segundo (0:30), con la información visible otra vez.

### Insignia de rifador verificado

Diferencia con el diseño: el escudo de «rifador verificado» ahora es la `InsigniaVerificado` de `@clover/ui-movil`, un sello ondulado verde con el chulo en tinta. Tiene colores fijos, no hereda el color del texto y lleva la variante afinada de 16 px.

- **Dónde va:**
  - Sobre el video de C17 y en las tarjetas de C1.
  - En la ficha C2 (nombre del rifador y fila «Rifador verificado» de las garantías) y en la fila «Rifador verificado» de C3.
  - En el componente `Verificado` (C14 y el verificador).
  - En la `Insignia` del flujo 3 (perfil del rifador, cabecera del chat y lista de mensajes) y en el sello completo del asistente.
- **Accesibilidad:** sola dice «Rifador verificado». Va como `decorativo` cuando el texto o la etiqueta del botón ya lo dicen.
- **Sin cambios:** el sello compacto de garantías, el código de verificación del boleto, «Boleto válido» (C15), la identidad verificada del ganador (C13) y los demás íconos de las garantías.

### Recorrido en vivo contra la API (web, 8101)

Con `EXPO_PUBLIC_DATOS=api` y la API de ensayo del 8000, recorrí de punta a punta con un guion que toca y escribe como una persona (`herramientas/recorrido-api.mjs`). Las capturas están en `capturas/api/`.

- **Compra completa:** catálogo con las rifas reales de la API, ficha RF-00142, C4 eligiendo un número libre y reserva sin sesión. Luego C5 con correo y el código del buzón de ensayo (`GET /ensayo/buzon`), y los datos de la cuenta nueva. Siguen C6 con el medio de pago y la pasarela simulada, y C7 con el boleto `CLV-0641-E6JF`. Al final, mis boletos (C9) y el verificador público (C15), con el titular «Prueba M.».
- **Rifa de 100.000:** RF-00201, «Carro eléctrico compacto 2027 (prueba móvil)», creada solo por la API con `herramientas/crear-rifa-100k.py`. Usé un rifador nuevo y la aprobó Andrea Gómez, de la semilla. No se tocó la base ni el reloj de ensayo. C4 navega por bloques de cinco cifras y busca el 74058.
- **Arreglado en la app durante el recorrido:**
  - C5 mandaba el nombre del tipo de documento en vez de su código (`CC`).
  - C5 no pasaba a la cuenta la reserva hecha sin sesión; ahora llama a `asociarReserva`.
  - C5 mostraba «Revisa tu conexión» para cualquier error; ahora muestra el mensaje de la API.
  - En web, la sesión se guarda en `localStorage`.
- **CORS:** el backend ya permite `http://localhost:8101`. Las apps nativas no necesitan CORS.

### Avisos de Metro que se limpiaron

- `unstable_settings.initialRouteName` pasó a `anchor`, y las pestañas usan `backBehavior="initialRoute"`.
- `intereses` ya no es `fullScreenModal` siendo la primera pantalla; ahora entra con fundido.
- C23 ya no llama `router.canGoBack()` durante el render.
- `expo-notifications` se carga solo al usarse. En web no se carga, en Expo Go para Android no se configura su manejador, y todo va protegido para que la app nunca falle por él.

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
- Faltan la disponibilidad en vivo, el chat en tiempo real, guardar el perfil, el asistente real y el registro del token de push.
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

25/12/2026, con las dos mitades terminadas:

| Dónde | Pruebas | Tipos y eslint |
| --- | --- | --- |
| `apps/compradores-movil` | 243 pasan (22 archivos) | en verde |
| `packages/datos-compradores` | 382 pasan. De las 17 que piden una API encendida: 12 pasan, 4 no se corrieron porque piden datos preparados y 1 falla porque la base ya tenía un regalo atrasado (`REGALO_ATRASADO`); pide una base recién sembrada | en verde |
| `packages/ui-movil` | 234 pasan | en verde |
| `apps/compradores-web` | 183 pasan | tipos en verde; eslint sin correr |
| `apps/rifadores-movil` | 156 pasan | tipos en verde; eslint sin correr |

Lo que sigue es la salida del 01/12/2026.

Desde `apps/compradores-movil`, con el código final del 01/12/2026 (`capturas/salida-comprobaciones.txt`):

```
tsc salida: 0
eslint salida: 0
Test Suites: 13 passed, 13 total
Tests:       94 passed, 94 total
```

Las suites cubren la base (banda de ensayo, línea responsable y boleto con cinco cifras) y las 31 pantallas por flujo, más el reproductor de C17:

- **Flujo 1:** descubrir y el reproductor, intereses, catálogo y compra. Incluye que ninguna consulta de C4 pase de 1.000 números.
- **Flujo 2:** boletos, premio y verificador con cuenta. Incluye el boleto anulado y la rifa de 100.000.
- **Flujo 3:** perfiles, mensajes y asistente. Incluye las dos confirmaciones de C31, el pago rechazado y que no se envíen números de tarjeta.
