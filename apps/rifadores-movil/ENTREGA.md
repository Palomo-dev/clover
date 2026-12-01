# Clover · Rifadores · App móvil (código) — entrega

Fecha: 01/12/2026. Carpeta: `C:\Users\USUARIO\clover\apps\rifadores-movil`. Expo SDK 58, React Native 0.88.1, React 19.3.0, expo-router 58, TypeScript 6.0 estricto. Diseño de origen: `diseno/rifa/` (f4.md … f7.md, COMUN.md y las mesas `p/R01.html` … `R28.html`).

## Qué quedó

- **28 de 28 pantallas (R1 a R28)** más las raíces de pestaña «Mis rifas» y «Perfil», con **351 estados** recorribles: cada estado se abre con su ruta y `?variante=` (lista completa en `src/flujos/f4…f7/recorrido.ts`). En ensayo, **Perfil → «Recorrido de pantallas»** (`/recorrido`) los muestra todos con buscador.
- **Navegación nativa:** pila raíz, pestañas Inicio · Mis rifas · Crear · Mensajes (insignia 8) · Perfil; Crear abre la hoja «¿Qué quieres crear?» (con «Tienes una rifa sin terminar» y el aviso de cupo); pantallas de pasos sin pestañas; deslizar para volver; arrastrar para actualizar en R6, R14, R21, R22; filas deslizables en R22 y R25; hojas inferiores con asa.
- **Alta (R1–R6):** reglas legales con cifras desde los parámetros, registro, código, verificación de identidad con cámara real (`CameraView`), estados de la verificación, datos bancarios e inicio.
- **Crear rifa (R7–R13):** asistente de 6 pasos con borrador que se guarda solo; simulador en vivo con `simular()` del paquete (adelanto $ 18.240.000; si vendes todo te quedan $ 59.440.000; si vendes el 60 %, $ 35.408.000; aviso del 40 % con «Siguiente» deshabilitado); calendario que solo habilita fechas válidas; evidencias, póliza, pago con pasarela simulada y línea de tiempo de la revisión.
- **Vender y cerrar (R14–R18):** panel en vivo, mapa de números por niveles con buscador, sorteo y ganador, entrega con fotos y firma con el dedo, liquidación ($ 71.672.000) e historial.
- **Videos, mensajes y asistente (R19–R28):** perfil público, subir video (cámara, galería y vista previa con expo-video), mis videos, bandeja, chat con teléfonos y enlaces de pago ocultos y su aviso, sugerencias de la IA marcadas, canal, grupos, preguntas, asistente y respuestas automáticas siempre marcados.
- **Permisos del sistema** con sus tres momentos (pantalla previa propia → diálogo del sistema → concedido o negado con «Abrir Ajustes»): cámara (R3, R10, R16, R20), micrófono (R20), fotos (R7, R19, R20), notificaciones (R4, R22). En web el diálogo del sistema se simula.
- **Datos:** todo pasa por `RepositorioRifadores` de `@clover/datos-rifadores`; `EXPO_PUBLIC_DATOS=ejemplo|api` elige la implementación (`src/datos/repositorio.tsx`). Con `api` usa `crearRepositorioApi` del paquete contra `EXPO_PUBLIC_API_URL` (token en `localStorage` en web, en memoria en el teléfono; `EXPO_PUBLIC_CORREO_ENSAYO` opcional para entrar solo en ensayo). Por defecto (`.env`), `ejemplo`.
- **Banda de ensayo** «Entorno de ensayo · Ninguna compra es real» cuando `EXPO_PUBLIC_ENTORNO` no es `produccion`.

## Cambio de regla respecto a mi diseño: tamaños de rifa

Pedido por el usuario después del diseño. El tamaño ya no es la lista fija de los diseños: sale del catálogo `reglas.tamanos` del paquete de datos (cantidad, cifras, regla de sorteo, «habilitado» o «por validar»).
- **R8:** el selector de cantidad se arma con el catálogo; 100.000 aparece solo en ensayo con la nota «Tamaño en validación con el operador. Por ahora solo en ensayo.»
- **R14:** el mapa no pinta 100.000 celdas: va por niveles (bloques de 10.000 → 1.000 → 100 → cuadrícula) con conteo de vendidos y un buscador de número. Con 1.000 boletos se ve como en la mesa.
- **R15:** el resultado muestra número y serie del premio mayor y cómo sale el número ganador (`explicarGanador`; p. ej. N.º 35427 en la rifa de ejemplo `RF-00150`).
- Ningún texto enumera tamaños fijos.

## Cómo se comprobó

Salida real del 01/12/2026, en `apps/rifadores-movil`:
- **Tipos:** `npx tsc --noEmit` → sin errores.
- **Lint:** `npx eslint app src __tests__` → sin errores ni avisos.
- **Pruebas:** `npx jest --runInBand` → 9 de 9 suites y 75 de 75 pruebas pasan (45 s en la última corrida, después de los arreglos del recorrido en vivo). En paralelo Jest se cae por tiempo en este equipo cargado: córrelo con `--runInBand`. Cubren las cifras del simulador (adelanto $ 18.240.000, te quedan $ 59.440.000 y $ 35.408.000, mínimo de $ 36.000.000 con $ 90.000), el calendario de fechas válidas, el desglose de la liquidación, el mapa por niveles con 100.000 boletos, el ocultamiento de teléfonos y enlaces de pago con su aviso, los textos de las reglas legales y los chips de ley y supuesto.
- **Expo para web, puerto 8102, a 390 × 844:** los **347 estados** del recorrido capturados con Chrome sin ventana (`puppeteer-core` con viewport exacto de 390 × 844) junto con las **139 mesas** del diseño, en `capturas/web/` (`index.html` pone cada mesa al lado de los estados de su pantalla). Resultado: 0 páginas con desborde horizontal, 0 que no cargaran, 2 con aviso de consola (el navegador bloquea `navigator.vibrate` en el error de la cédula porque nadie tocó la página; inofensivo). Revisé a ojo contra su mesa R1, R2, R5, R6, R8 (normal, 40 %, «Cómo se calcula»), R9, R14 (1.000 y 100.000 boletos), R15, R16, R17, R20, R22, R23, R27 y R28, además de lo que cada constructor comparó por su lado. Corregí lo que salió: título de la cabecera a la izquierda, título grande de R22, botón Crear de la barra en cuadro de 40 × 28, chips de ley y supuesto como en el diseño, asa de 36 × 5 y la hoja inferior que no llegaba al borde en web.
- **Arranque en un navegador limpio (8102):** ya no se queda en «Cargando…». Antes la app esperaba a que bajaran Geist y Geist Mono antes de pintar nada; ahora en web pinta enseguida con una fuente de respaldo y Geist entra al llegar (en el teléfono espera la fuente como mucho 3 s). Medido con un perfil de Chrome limpio: la primera pantalla sale **1 s después de que llega el paquete**; con Metro caliente, **2,6 s** en total. Con Metro recién arrancado el primer paquete de desarrollo tarda 25 a 60 s en este equipo cargado: eso es Metro en modo desarrollo, no la app.
- **En vivo contra la API (8000), en Expo para web:** recorrí con una cuenta propia (persona jurídica «Motos del Valle Pruebas Móvil S.A.S.», correo de prueba en el buzón de ensayo):
  - **Alta:** R1 con las reglas leídas de `/parametros` → R2 con certificado y las tres declaraciones → R2.1 con el código del buzón → R3 cédula por ambas caras (cámara simulada en el navegador sin cámara), autorización biométrica y selfie → R4 **Aprobada** → R5 cuenta bancaria con certificación → R6 con el día real (martes 01/12/2026) y «Te quedan 2 rifas en diciembre». Comprobé en la API el perfil, la verificación aprobada y la cuenta confirmada.
  - **Rifa de 1.000 boletos (RF-00208):** moto de $ 32.000.000, 1.000 × $ 80.000, Lotería de Medellín el 15/01/2027 (el calendario ofrece desde el 01/01/2027, a más de 30 días de hoy), factura, chasis, motor y prueba de propiedad, póliza aliada ($ 640.000), **pago previo $ 18.240.000** con la pasarela simulada → «Tu rifa está en revisión», comprobante DER-H7N79SKM54 → R13 «En revisión».
  - **Rifa de 100.000 boletos (RF-00207):** carro de $ 200.000.000, 100.000 × $ 5.000 (numeración N.º 00000 a N.º 99999, regla de número y serie, nota «Tamaño en validación con el operador. Por ahora solo en ensayo.»), Lotería de Bogotá el 21/01/2027, póliza $ 4.000.000, **pago previo $ 114.000.000** → en revisión, comprobante DER-AYWUXSRJDK.
  - Después, R6, la hoja Crear y Mis rifas muestran el cupo agotado: «Ya creaste 2 rifas en diciembre. Podrás crear otra desde el 01/01/2027.» y «Preparar un borrador».
  - Capturas en `capturas/vivo/` (01 a 30).
  - **Lo que se rompió y corregí en la app:** el registro no mandaba razón social, NIT, representante, certificado ni declaraciones; R4 mostraba fechas fijas del diseño en vez de las de la API; el borrador creaba una rifa nueva en la API con cada guardado (dejó RF-00204, RF-00205 y RF-00206 sobrantes en la base de ensayo; no se borraron) y ahora los guardados van en fila y adoptan el código RF-…; el asistente usaba el «hoy» del diseño (10/11/2026) para el cupo del mes y el calendario, y ahora con la API usa la fecha real de Bogotá; el serial de R10 no viajaba con la evidencia (la API respondía «Escribe el número de serie del premio.» y la pantalla se caía con un error sin capturar): ahora va en `datos` y un rechazo al guardar se muestra en la línea «Sin guardar: …» sin tumbar la pantalla; la pantalla de éxito de R12 mostraba el comprobante marcador en vez del real.
  - Lo que falta del lado del paquete o del backend está en `BRECHAS-api.md` con la ruta y el ejemplo.
- **Emulador de Android** (`emulator-5554`, Android 15, Expo Go, Metro en 8202): en la primera tanda la app cargó y se vio como en web (Geist, banda de ensayo, cabecera y barra de acción); capturas en `capturas/android/`: R1, R2, R2.1, R3 y la pantalla previa del permiso de cámara. **No pude recorrer más allá de R3:** la primera vez se pausó por falta de disco; la segunda (con 89 GB libres) el emulador estaba colgado: `am start` respondía «Too early to start activity» y luego «Failure calling service activity: Broken pipe (32)», con carga media de 6,7. Mi sesión no tiene permiso para cerrar el emulador (`adb emu kill` quedó bloqueado) y la sesión de compradores, dueña del emulador, no lo reinicia en mi nombre; queda en manos del usuario. Dejé Metro en el 8202 listo, apuntando a la API en `http://10.0.2.2:8000` y con entrada automática de ensayo (`EXPO_PUBLIC_CORREO_ENSAYO`, solo en ensayo). En la app nativa no aplica CORS, así que no hace falta agregar ese origen al backend.
- **iOS:** no se puede probar en Windows. No se probó.

## Componentes locales

`@clover/ui-movil` existe pero, según `docs-ui/SISTEMA-codigo.md`, todos sus componentes siguen «pendiente». Por eso la app usa sus propios componentes, con los tokens de `@clover/tokens`; cuando el paquete los publique, se cambian y se borran los locales.
- **Base común (`src/locales/`):** `Texto`, `Cifra`, `Fuerte`, `Icono` (sprites de `diseno/clover/iconos.svg` y de rifa, generados en `iconos-datos.ts`), `Logo` (archivos de marca tal cual), `Boton`, `BotonIcono`, `Campo`, `Casilla`, `Interruptor`, `Chip`, `Segmentado`, `Tarjeta`, `Seccion`, `Separador`, `Fila`, `Lista`, `Insignia`, `Etiqueta`, `ChipOrigen`, `Aviso`, `Progreso`, `Resumen`, `Avatar`, `Pantalla`, `Cabecera`, `BarraAccion`, `Hoja`, `BandaEnsayo`, `BarraPasos`, `Cargando`, `ErrorCarga`, `Vacio`, `PermisoPrevio`, `PermisoNegado`. Además `src/permisos.tsx` (`usePermiso` y diálogo del sistema simulado en web) y `src/navegacion/HojaCrear.tsx`.
- **Por flujo:** `src/flujos/f4/` (reglas, cámara de cédula y selfie, código de verificación, carga de archivos, línea de tiempo), `f5/` (calendario, simulador, cámara de documentos, marco del asistente), `f6/` (mapa de números por niveles, firma, piezas para compartir, tarjeta del ganador, toast), `f7/` (burbujas, compositor, sugerencias de la IA, fila deslizable, reglas de contenido, tarjeta de video, bloques del asistente, diálogo para web).
- Fuentes: Geist y Geist Mono variables de `@clover/tokens/fuentes`, registradas con `expo-font`.

## Dependencias

Todas las de `docs-ui/VERSIONES.md` con su versión exacta. Además, módulos de Expo que esa tabla no lista y que las pantallas necesitan, con la versión de la tabla de compatibilidad de Expo 58 (`expo/bundledNativeModules.json`): `expo-image-picker ~58.0.10`, `expo-document-picker ~58.0.5`, `expo-notifications ~58.1.10`, `expo-video ~58.0.14`, `expo-clipboard ~58.0.4`, `expo-linking ~58.0.17`, `expo-constants ~58.0.16`, `react-native-screens ~4.30.1`. Instalados desde la raíz con el candado `.instalando`. No se instaló nada global; `puppeteer-core` (para las capturas) quedó fuera del monorepo, en una carpeta temporal.

## Lo que le pediría a `@clover/ui-movil`

Lo que los constructores echaron en falta y resolvieron local: hoja inferior sin X y con asa de 36 × 5; cabecera con título a la izquierda, título grande, subtítulo en mono, texto de «atrás» y avatar; `ChipOrigen` sobre fondo negro; campo con ícono al inicio y contador; aviso breve global (toast); diálogo con aspecto nativo que funcione en web (`Alert` no muestra botones ahí); diálogo del sistema de fotos con tres botones; `Pantalla` que exponga la referencia del ScrollView; avatar gris.

## Brechas con la API

En `BRECHAS-api.md`. En corto: el alta y crear rifa ya corren contra la API de punta a punta; falta que el borrador guarde fotos, video y archivos (al recargar se pierden en la pantalla), poder borrar un borrador, elegir entre varios borradores y el comprobante descargable. Mensajes, canal, grupos, preguntas, videos, asistente, respuestas automáticas, entrega, historial y soporte siguen con datos de ejemplo porque la API aún no los tiene.

## Lo que difiere del diseño o quedó débil

- Las rutas R13 a R17 están fuera de las pestañas, así que no muestran la barra inferior (en el diseño, R14 la muestra).
- Fecha y hora de la entrega (R16) son campos de texto: no hay selector nativo de fecha instalado.
- Compartir (R14) manda solo el texto de la pieza, no la imagen.
- R3.4 no sube el brillo de la pantalla (no hay módulo de brillo instalado).
- Los documentos legales (Términos, Política, Cómo cuidamos tus datos) abren una hoja que dice que aún no están publicados.
- El diálogo del sistema simulado en web tiene dos botones; el de fotos de iOS tiene tres.
- No hay aviso breve global («Guardamos tu borrador…» al salir del asistente).
- El reordenar fotos de R7 es «mantener y tocar el destino» (con acciones accesibles «Mover antes/después»), no arrastrar.
- Varios textos y cifras del diseño no están en el repositorio de ejemplo (historial, compradores recientes, conversaciones, videos, grupos); mandó el diseño y quedaron fijos por flujo.

## Lo que no se pudo comprobar sin un dispositivo real

- **Cámara real:** en web y en el emulador no hay cámara física. Se comprobó que se piden los permisos y que el marco de captura se dibuja (en web, con un fondo simulado), pero no la foto de la cédula, la selfie con prueba de vida, la foto de documentos, el acta de entrega ni la grabación de video con una cámara de verdad.
- **Diálogos del sistema reales:** en web el diálogo de permisos es simulado. En el emulador no llegué a abrir los diálogos reales de Android antes de la pausa.
- **Notificaciones:** solo el flujo de permiso. Expo Go en Android no admite notificaciones remotas desde SDK 53 (aviso de `expo-notifications`); hace falta una compilación de desarrollo, que no se hizo por el disco.
- **Video:** elegir y reproducir con `expo-video` no se probó con un archivo real.
- **Gestos:** deslizar para volver, arrastrar para actualizar, las filas deslizables de R22 y R25 y la firma con el dedo se probaron solo con el ratón en web (la firma sí se dibujó y guardó). Faltan con el dedo en un teléfono.
- **Teclado nativo:** el ajuste de la vista encima del teclado (R2.1, R8, R23, R24, R26) solo se vio en web; en un teléfono puede variar.
- **Rendimiento:** la recarga sola cada 30 s de R14 y el mapa de 100.000 boletos no se midieron en un teléfono.
- **Enlaces profundos en Android:** abrir la misma pantalla con otro `?variante=` no siempre vuelve a montar la pantalla (R1 con `variante=reglas` no se desplazó). No afecta el uso normal; afecta la revisión por variantes en el teléfono.

## Cómo correrla

```powershell
cd C:\Users\USUARIO\clover\apps\rifadores-movil
npx expo start --web --port 8102        # Expo para web
npx expo start --port 8202              # Metro para el emulador (Expo Go: exp://10.0.2.2:8202)
npx tsc --noEmit; npx eslint app src __tests__; npx jest --runInBand
```

Contra la API (PowerShell):

```powershell
$env:EXPO_PUBLIC_DATOS = "api"; $env:EXPO_PUBLIC_API_URL = "http://localhost:8000"; npx expo start --web --port 8102
```

En el emulador la API se alcanza en `http://10.0.2.2:8000`. Si Metro recarga la página mientras otra sesión edita `packages/`, arráncalo con `$env:CI = "1"` (sin vigilar archivos).
