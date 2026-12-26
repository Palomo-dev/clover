# Clover · Rifadores · App móvil (código) — entrega

## Segunda tanda · persona B · 26/12/2026

Quien rifa maneja su cuenta y su comunidad desde el teléfono, contra el servidor real: regalos, avisos, idioma, textos legales, perfil, historial, soporte, videos, mensajes, canal, grupos, preguntas, asistente y respuestas automáticas. El inventario está en `PLAN.md`; lo que falta en el servidor, en `BRECHAS-api.md`.

- **Mensajes nuevos:** una sola conexión para toda la app (`src/datos/enVivo.ts`), que se corta en segundo plano. El `fetch` de React Native no entrega el flujo por partes, así que en el celular pregunta cada 10 s.
- **Datos ocultos:** las marcas del servidor (`[teléfono oculto]`) salen como píldora, también en las vistas previas (`src/flujos/f7/ocultos.ts`).
- **Asistente:** nada cambia hasta confirmar viendo el antes y el después. Al aplicar o deshacer, el borrador se vuelve a leer (`src/estado/cambioDeBorrador.ts`).
- **Idiomas:** el español es la clave (`src/idiomas/`); se traduce lo que va dentro de `<Traducida>`. Lo que escribió una persona no se traduce.
- **Portada de video:** en web se saca un cuadro; en el celular se elige una imagen. Sacar el cuadro pide `expo-video-thumbnails`, que no se instaló.
- **Paquete `datos-rifadores`, solo agregado:** `leerFotoPerfil`, `listarBloqueados`, `desbloquearPersona`, `Mensaje.alias` y `leido`, `Conversacion.idAviso` y `proposito` en `enviarAlAsistente`.
- **Librerías nuevas:** ninguna.

**Comprobado.** Recorrido en Expo para web a 390 de ancho contra una API y una base propias, con el equipo del panel y los compradores actuando por la API. `tsc`, eslint y pruebas en verde en la app, en `datos-rifadores` y en la web de rifadores.

**Solo se comprueba en un celular:** permisos y notificaciones reales, tomar foto y grabar video, la llegada de mensajes cada 10 s y al volver a la app, reproducir y guardar un video, compartir, deslizar las filas, el teclado sobre el chat, el lector de pantalla, la letra grande y el movimiento reducido.

---

## Segunda tanda · persona A · 26/12/2026

Quien rifa puede hacer todo el camino desde esta app contra el servidor: registro con código, verificación, cuenta con código, rifa sencilla o combo, firma del respaldo, publicación, ventas, sorteo, entrega con acta firmada y liquidación. El inventario por tablero está en `PLAN.md` y lo que falta en el servidor, en `BRECHAS-api.md`. Donde esta sección y lo que sigue no coincidan, manda esta.

- **Sesión cifrada:** `src/datos/token.ts` guarda el token con `expo-secure-store` (solo con el teléfono desbloqueado y sin pasar a otro equipo). Si el almacén falla, la sesión dura mientras la app esté abierta. En web sigue en `localStorage`. Cerrar sesión avisa al servidor, borra el token y los borradores de actas.
- **Cuenta bancaria:** `POST /rifador/cuenta-bancaria/codigo` y después se guarda; el código solo sirve para esa cuenta.
- **Respaldo:** publicar sin firmar lleva al compromiso. Se firma con código y recién ahí se publica.
- **Acta:** permisos, fotos, firmas y declaraciones. La firma dibujada se convierte en PNG en `src/flujos/f6/firmaPng.ts`, sin otra librería. El borrador queda en archivos privados de la app, sin el código de quien ganó.
- **Documentos:** `src/datos/documentos.ts` baja el archivo con la sesión y abre la hoja de compartir (`expo-file-system`, `expo-sharing`).
- **Librerías nuevas:** `expo-secure-store`, `expo-file-system` y `expo-sharing`, con `npx expo install`.
- **Paquetes:** en `datos-rifadores`, `faltaEnEntrega`, lugar, combo, compra mínima, revisión y `cerrarSesion`; en `ui-movil`, `Qr` y `modulosQr`. Solo se agregó.

**Comprobado.** Recorrido en Expo para web a 390 de ancho contra una API y una base propias: una rifa sencilla y un combo de punta a punta, incluidos un código errado, una rifa devuelta, un acta devuelta y un pago devuelto por el banco. `tsc`, eslint y pruebas en verde.

**Solo se comprueba en un celular:** el almacén cifrado, la cámara, el borrador del acta después de cerrar la app, la hoja de compartir, los permisos del sistema, la firma con el dedo, el lector de pantalla y la letra grande. Tampoco se leyó el QR con una cámara.

---

## Primera entrega

Fecha: 01/12/2026. Carpeta: `C:\Users\USUARIO\clover\apps\rifadores-movil`. Expo SDK 58, React Native 0.88.1, React 19.3.0, expo-router 58, TypeScript 6.0 estricto. Diseño de origen: `diseno/rifa/` (f4.md … f7.md, COMUN.md y las mesas `p/R01.html` … `R28.html`).

## Qué quedó

- **28 de 28 pantallas (R1 a R28)** más las raíces de pestaña «Mis rifas» y «Perfil», con **351 estados** recorribles: cada estado se abre con su ruta y `?variante=` (lista completa en `src/flujos/f4…f7/recorrido.ts`). En ensayo, **Perfil → «Recorrido de pantallas»** (`/recorrido`) los muestra todos con buscador.
- **Navegación nativa:** pila raíz, pestañas Inicio · Mis rifas · Crear · Mensajes (insignia 8) · Perfil; Crear abre la hoja «¿Qué quieres crear?» (con «Tienes una rifa sin terminar» y el aviso de cupo); pantallas de pasos sin pestañas; deslizar para volver; arrastrar para actualizar en R6, R14, R21, R22; filas deslizables en R22 y R25; hojas inferiores con asa.
- **Alta (R1–R6):** reglas legales con cifras desde los parámetros, registro, código, verificación de identidad con cámara real (`CameraView`), estados de la verificación, datos bancarios e inicio.
- **Crear rifa (R7–R13):** asistente de 6 pasos con borrador que se guarda solo; simulador en vivo con `simular()` del paquete (adelanto $ 18.240.000; si vendes todo te quedan $ 59.440.000; si vendes el 60 %, $ 35.408.000; aviso del 40 % con «Siguiente» deshabilitado); calendario que solo habilita fechas válidas; evidencias, póliza, pago con pasarela simulada y línea de tiempo de la revisión.
- **Vender y cerrar (R14–R18):** panel en vivo, mapa de números por niveles con buscador, sorteo y ganador, entrega con fotos y firma con el dedo, liquidación ($ 71.672.000) e historial.
- **Videos, mensajes y asistente (R19–R28):** perfil público, subir video (cámara, galería y vista previa con expo-video), mis videos, bandeja, chat con teléfonos y enlaces de pago ocultos y su aviso, sugerencias de la IA marcadas, canal, grupos, preguntas, asistente y respuestas automáticas siempre marcados.
- **Permisos del sistema** con sus tres momentos (pantalla previa propia → diálogo del sistema → concedido o negado con «Abrir Ajustes»): cámara (R3, R10, R16, R20), micrófono (R20), fotos (R7, R19, R20), notificaciones (R4, R22). En web el diálogo del sistema se simula.
- **Datos:** todo pasa por `RepositorioRifadores` de `@clover/datos-rifadores`; `EXPO_PUBLIC_DATOS=ejemplo|api` elige la implementación (`src/datos/repositorio.tsx`). Con `api` usa `crearRepositorioApi` del paquete contra `EXPO_PUBLIC_API_URL` (token cifrado en el teléfono y en `localStorage` en web; `EXPO_PUBLIC_CORREO_ENSAYO` opcional para entrar solo en ensayo). Por defecto (`.env`), `ejemplo`.
- **Banda de ensayo** «Entorno de ensayo · Ninguna compra es real» cuando `EXPO_PUBLIC_ENTORNO` no es `produccion`.

## Cambio de regla respecto a mi diseño: tamaños de rifa

Pedido por el usuario después del diseño. El tamaño ya no es la lista fija de los diseños: sale del catálogo `reglas.tamanos` del paquete de datos (cantidad, cifras, regla de sorteo, «habilitado» o «por validar»).
- **R8:** el selector de cantidad se arma con el catálogo; 100.000 aparece solo en ensayo con la nota «Tamaño en validación con el operador. Por ahora solo en ensayo.»
- **R14:** el mapa no pinta 100.000 celdas: va por niveles (bloques de 10.000 → 1.000 → 100 → cuadrícula) con conteo de vendidos y un buscador de número. Con 1.000 boletos se ve como en la mesa.
- **R15:** el resultado muestra número y serie del premio mayor y cómo sale el número ganador (`explicarGanador`; p. ej. N.º 35427 en la rifa de ejemplo `RF-00150`).
- Ningún texto enumera tamaños fijos.

## Cómo se comprobó

Salida real del 01/12/2026, en `apps/rifadores-movil`:
- **Tipos:** `npx tsc --noEmit` → sin errores. El error que venía del paquete (`repositorio-api.ts`: `FormData.append` con tres argumentos en la subida de archivos) es de tipos, no de código: React Native declara `append` con dos argumentos y el navegador acepta el nombre del archivo como tercero. Se resolvió en la app, sin tocar el paquete, ampliando la declaración en `src/recursos.d.ts`; si la sesión web prefiere cambiarlo en el paquete, esa declaración se borra.
- **Lint:** `npx eslint app src __tests__` → sin errores ni avisos.
- **Pruebas:** `npx jest --runInBand` → **12 suites y 124 pruebas pasan** (última corrida, después de la transparencia del sorteo). En paralelo Jest se cae por tiempo en este equipo cargado: córrelo con `--runInBand`. Cubren las cifras del simulador (adelanto $ 18.240.000, te quedan $ 59.440.000 y $ 35.408.000, mínimo de $ 36.000.000 con $ 90.000), el calendario de fechas válidas, el desglose de la liquidación, el mapa por niveles con 100.000 boletos, el ocultamiento de teléfonos y enlaces de pago con su aviso, los textos de las reglas legales y los chips de ley y supuesto.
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
- **Emulador de Android** (`emulator-5554`, Android 15, Expo Go, Metro en 8202, datos de ejemplo), 01/12/2026 23:40, después de los cambios de Coljuegos: recorrí **39 pantallas** por enlace profundo, las **cinco pestañas** (Inicio, Mis rifas, Mensajes, Perfil y la hoja de Crear desde la barra) y los **cuatro flujos** (alta R1–R5, crear rifa R7–R13, vender y cerrar R14–R18, videos, mensajes y asistente R19–R28, más el recorrido). **Ninguna pantalla roja** (revisado por color en las 39 capturas y a ojo). Capturas en `capturas/android/` (01 a 39). Antes no se pudo pasar de R3: primero por falta de disco y luego porque el emulador estaba colgado; el usuario lo reinició. Turnos coordinados con la sesión de compradores. En la app nativa no aplica CORS: dentro del emulador la API se alcanza en `http://10.0.2.2:8000`, sin tocar el backend.
- **iOS:** no se puede probar en Windows. No se probó.

## Componentes locales

Al construir la app, `@clover/ui-movil` tenía todos sus componentes «pendiente», así que la app hizo los suyos con los tokens de `@clover/tokens`. Hoy (`docs-ui/SISTEMA-codigo.md`) el paquete los marca todos como «listo»: la app ya usa `InsigniaVerificado`; **cambiar el resto de los componentes locales por los del paquete y borrar las copias queda pendiente** (es un cambio grande que toca las 28 pantallas).
- **Base común (`src/locales/`):** `Texto`, `Cifra`, `Fuerte`, `Icono` (sprites de `diseno/clover/iconos.svg` y de rifa, generados en `iconos-datos.ts`), `Logo` (archivos de marca tal cual), `Boton`, `BotonIcono`, `Campo`, `Casilla`, `Interruptor`, `Chip`, `Segmentado`, `Tarjeta`, `Seccion`, `Separador`, `Fila`, `Lista`, `Insignia`, `Etiqueta`, `ChipOrigen`, `Aviso`, `Progreso`, `Resumen`, `Avatar`, `Pantalla`, `Cabecera`, `BarraAccion`, `Hoja`, `BandaEnsayo`, `BarraPasos`, `Cargando`, `ErrorCarga`, `Vacio`, `PermisoPrevio`, `PermisoNegado`. Además `src/permisos.tsx` (`usePermiso` y diálogo del sistema simulado en web) y `src/navegacion/HojaCrear.tsx`.
- **Por flujo:** `src/flujos/f4/` (reglas, cámara de cédula y selfie, código de verificación, carga de archivos, línea de tiempo), `f5/` (calendario, simulador, cámara de documentos, marco del asistente), `f6/` (mapa de números por niveles, firma, piezas para compartir, tarjeta del ganador, toast), `f7/` (burbujas, compositor, sugerencias de la IA, fila deslizable, reglas de contenido, tarjeta de video, bloques del asistente, diálogo para web).
- Fuentes: Geist y Geist Mono variables de `@clover/tokens/fuentes`, registradas con `expo-font`.

## Dependencias

Todas las de `docs-ui/VERSIONES.md` con su versión exacta. Además, módulos de Expo que esa tabla no lista y que las pantallas necesitan, con la versión de la tabla de compatibilidad de Expo 58 (`expo/bundledNativeModules.json`): `expo-image-picker ~58.0.10`, `expo-document-picker ~58.0.5`, `expo-notifications ~58.1.10`, `expo-video ~58.0.14`, `expo-clipboard ~58.0.4`, `expo-linking ~58.0.17`, `expo-constants ~58.0.16`, `react-native-screens ~4.30.1`. Instalados desde la raíz con el candado `.instalando`. No se instaló nada global; `puppeteer-core` (para las capturas) quedó fuera del monorepo, en una carpeta temporal.

## Lo que le pediría a `@clover/ui-movil`

Lo que los constructores echaron en falta y resolvieron local: hoja inferior sin X y con asa de 36 × 5; cabecera con título a la izquierda, título grande, subtítulo en mono, texto de «atrás» y avatar; `ChipOrigen` sobre fondo negro; campo con ícono al inicio y contador; aviso breve global (toast); diálogo con aspecto nativo que funcione en web (`Alert` no muestra botones ahí); diálogo del sistema de fotos con tres botones; `Pantalla` que exponga la referencia del ScrollView; avatar gris.

## Brechas con la API

En `BRECHAS-api.md`, reescrito el 26/12/2026 con lo que sigue vigente.

## Transparencia del sorteo (diseño aprobado `diseno/sorteo/`, plan `docs/coljuegos/PLAN-transparencia.md`)

Aprobado por el usuario el 01/12/2026. Tipos, métodos y datos de ejemplo vienen de `@clover/datos-rifadores` (`transparencia.ts`). Capturas a 390 × 844 en `capturas/transparencia/` (mismo nombre que la mesa; las altas en `completas/`) y en el emulador en `capturas/android-transparencia/`.

| Pantalla | Qué quedó | Ruta |
| --- | --- | --- |
| **TR1 · Tipo de sorteo** (amplía R9) | «¿Cómo se elige al ganador?»: lotería tradicional o número aleatorio en vivo. Lo elegible sale de `tiposPermitidos(boletos)` y `reglas.sorteoAleatorio`: con 100.000 boletos la lotería se ve apagada y se pide día y hora (dentro de la ventana permitida y a más de los días mínimos) con «Lo que implica»; si el aleatorio no está disponible, se ve apagado con «Pronto» y «Avisarme cuando esté». La elección queda en el borrador y R12 la muestra. | `/crear-rifa/sorteo?variante=tipo-loteria` · `tipo-aleatorio` · `aleatorio-no-disponible`; R12 `?variante=aleatorio` |
| **TR2 · Día del sorteo** (amplía R15) | Solo la **variante A** (transmite Clover). Para rifas con número aleatorio: preparación (lista, enlace para copiar y compartir, «Ver la transmisión»), en vivo (audiencia por canal y paso a paso, se actualiza sola), con ganador (número, prueba, «No tienes que registrar nada», «Ir a la entrega del premio») y sin vender («Próximo a reprogramar», «Pide una nueva fecha» → `pedirReprogramacion`). Las rifas con lotería siguen con el R15 de siempre. Entrada desde R14 y Mis rifas. | `/rifa/RF-00231/sorteo?variante=preparacion` · `en-vivo` · `ganador` · `sin-vender` |
| **TR3 · Sello de los boletos** (amplía R14) | Ruta nueva: vendidos con huella, barra de sellados, sellados/sellando/demorados, último sello, «Compartir el verificador» y «Descargar el reporte de sellos (CSV)»; con demorados, aviso arriba y lista con intento y próximo. Un solo registro público. Entrada desde una tarjeta en R14. | `/rifa/RF-00142/sello` · `?variante=demorados` |

**Diferencias con las mesas:**
- **No se muestra costo** del sorteo con número aleatorio (la mesa dice «[por cotizar]»): quién lo paga no está decidido; la fila aparece solo si `sorteoAleatorio.costo` llega.
- No se dibujan las anotaciones del diseño («Variante A/B», «Variante · alianza», «Por confirmar»), ni la variante B de TR2.
- Los tamaños no se enumeran fijos («Rifas de 100, 1.000 o 10.000 boletos» de la mesa sale del catálogo).
- TR1b dice la regla del cierre («el día hábil anterior al sorteo») sin fecha, porque el repositorio de ejemplo no calcula el cierre de una rifa sin lotería y la app no lo calcula (A-01); R12 muestra «—» en ese caso.
- TR2d dice «Quién ganó» y «Clover verifica a quien ganó» (los datos no dicen el género).
- TR1c conserva «Lotería y fecha» debajo (hace falta para seguir) y TR3b conserva «Para tus compradores» y el CSV.
- TR3 está fuera de las pestañas, como R14.
- Se quitó «se sortea de nuevo» de R9 y R12: contradice A-20 y el aviso de TR1.

**Comprobado:** en Expo para web, cada estado comparado contra su mesa (`diseno/sorteo/ver/TR*.png`): estructura y textos coinciden salvo lo de arriba. En el **emulador de Android** (01/12/2026, Expo Go, Metro en 8202) cargaron las diez vistas (TR1a–c, TR2a/c/d/e, TR3a/b y R12 con número aleatorio) sin pantallas rojas; capturas en `capturas/android-transparencia/`. Allí apareció un error que la web no mostraba: una R9 que quedaba debajo en la pila (por ejemplo con «aleatorio no disponible») devolvía el borrador a lotería y R12 salía con el sorteo vacío. Ahora ese ajuste de R9 solo corre con R9 en primer plano (`useIsFocused`), y R12 muestra «Número aleatorio en vivo» con la fecha.

**Lo que falta en el paquete o la API** (detalle en `BRECHAS-api.md`): el cierre con número aleatorio en el borrador de ejemplo; `pagarYEnviar` de ejemplo ignora el tipo y la hora; la API no mapea aún tipo de sorteo, día del sorteo, reprogramación, sello ni «Avisarme cuando esté».

## Cambios de la norma de Coljuegos (abril de 2025) · bloque (a) de `docs/coljuegos/PLAN.md`

Aprobados por el usuario el 01/12/2026. Los tipos, parámetros y la lógica vienen de `@clover/datos-rifadores` (los agregó la sesión web); la app los usa y no escribe a mano ningún plazo ni porcentaje. «Boleto» no cambió. Capturas a 390 × 844 en `capturas/coljuegos/`.

| Ítem | Qué quedó en la app | Pantallas |
| --- | --- | --- |
| **A-01** cierre un día hábil antes | Ya no hay «tres horas antes» en ningún texto ni cálculo. El cierre se lee de la rifa (`Rifa.cierreVentas`) o del borrador (`BorradorRifa.cierreVentas`, que el borrador ahora adopta al guardar); la regla se dice con su chip «Regla legal»: «Las ventas cierran el día hábil anterior al sorteo: el 14/01/2027 a las 23:00». Solo con la regla vieja `horas_antes` de una API antigua se calcula por horas. | R9, R12, R13, R14 (cuenta regresiva y variante cerrada), R15 (reporte previo contado desde el cierre) |
| **A-16** 30 días desde la solicitud | El calendario ofrece desde hoy + `diasMinimosSorteo` + `diasRevisionEsperados`, y los textos dicen que los días se cuentan desde la solicitud de autorización (radicación). | R9, R12 |
| **A-21** gastos de administración y timbre | El simulador, «Cómo se calcula», el desglose de R12 y la liquidación de R17 suman esas líneas con su chip **solo cuando** `GET /parametros` las publica (`cargosSobreDerechos`). Con los datos de ejemplo no existen y todo cuadra igual que antes ($ 18.240.000; desembolso $ 71.672.000); las pruebas cubren los dos casos. | R8, R12, R17 |
| **A-13** documentos solo en PDF | Los selectores leen `LIMITES_ARCHIVO` y dicen antes de subir «Solo PDF, hasta 10 MB.» (`textoArchivosPermitidos`); si el propósito solo admite PDF se abre directo el selector de archivos, sin «Tomar foto» ni «Elegir de la galería», y se valida con `validarArchivo`. **Decisión:** la foto del chasis o serial sigue como imagen (las fotos no cambian). | R2 (certificado), R5 (certificación), R10, R11, R16 (declaración jurada y acta) |
| **A-02** un año para reclamar | «El ganador tiene 12 meses desde el sorteo para reclamar el premio», de `plazoReclamoPremio`, con su chip. | R15 |
| **A-19** 5 días hábiles para la declaración | El plazo sale de `plazoDeclaracionDiasHabiles`. | R16 |
| **A-20** «Próximo a reprogramar» | Con el ganador sin vender, el chip dice «Próximo a reprogramar» y el texto dice que Clover pide al operador una nueva fecha; ya no promete que «se sortea de nuevo» solo. Es cambio de texto: la API aún no tiene el estado ni la nueva fecha. | R15 |
| **A-06** sesión única | Con `401 SESION_REEMPLAZADA` el repositorio de API borra el token (`alSesionReemplazada` del paquete) y la app muestra la hoja «Abriste Clover en otro dispositivo» con «Ingresar de nuevo», que lleva a R1. Pruebas en `__tests__/sesion.test.ts`. | toda la app |
| De paso | El plazo de entrega de R18 («a tiempo si ocurre en los N días») sale de `plazoEntregaDias`; los 10 minutos de la reserva en R14, de `reservaMinutos`. | R14, R18 |

**Lo que espera a la API** (no se dibujó con datos inventados; el campo que falta está en `BRECHAS-api.md`): A-10 (estados de los números con el vocabulario de la norma), A-11 y A-26 (lugar y fechas de venta, acto administrativo y plan de premios en R8, R9 y R12), A-14 (ventas en pausa en R14), A-17 (pendiente por reclamar, prescrito, entregado), A-18 (código de verificación del ganador en R16) y el estado y la nueva fecha de A-20.

## Cambio de marca respecto a mi diseño: insignia de rifador verificado

Aprobado por el usuario el 01/12/2026. El escudo de mis mesas ya no marca al rifador verificado: ahora es `InsigniaVerificado` de `@clover/ui-movil` (sello ondulado en Verde Trébol con el chulo en tinta, colores fijos). La app ya depende de `@clover/ui-movil` para este componente.
- **Dónde cambió:** junto al nombre en la raíz de Perfil (20 px), en Historial (16 px), en la vista previa del perfil público (20 px) y en su fila «Insignia de rifador verificado» de R19 (24 px), en el canal de la rifa junto al nombre del rifador (16 px), en la pieza para compartir de R14 (16 px), en R4 «Aprobada» (40 px, sin la caja verde, y 24 px en «Qué sigue»), y en la fila «Rifador verificado» del sello de garantías de R13 (20 px) y R14 (24 px).
- **Lo que no cambió:** las demás filas del sello conservan su ícono de línea (premio, autorización, póliza, derechos pagados; antes la app ponía el escudo en todas, ahora coincide con la mesa). Siguen con el escudo los usos que no hablan del rifador: «Para qué» en la autorización biométrica, «Clover validó la entrega» (R16) y «Clover verificó la identidad del ganador» (R15).
- **Comprobado en Expo para web (8102):** en el DOM cada insignia es un `<svg>` con `fill="#00B86B"` y el chulo con `stroke="#000000"`: no hereda el color del texto (en Historial va junto a texto Verde Texto y el chulo sigue en tinta). Junto a «Rifador verificado» va `aria-hidden` (decorativa); sola, en el canal, lleva `role="img"` y `aria-label="Rifador verificado"`. A 16 px se ven las ondas y el chulo (ampliación ×6 en `capturas/insignia/16px-ampliada.png`). Capturas en `capturas/insignia/`. No comprobado en el emulador (ver abajo).
- **De paso:** el canal mostraba «Motos del Valle S.A.S.» fijo; ahora usa el nombre del rifador del repositorio y la insignia solo si está verificado.

## Lo que difiere del diseño o quedó débil

- Las rutas R13 a R17 están fuera de las pestañas, así que no muestran la barra inferior (en el diseño, R14 la muestra).
- Compartir (R14) manda solo el texto de la pieza, no la imagen.
- R3.4 no sube el brillo de la pantalla (no hay módulo de brillo instalado).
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
