# Compradores web · entrega

01/12/2026 · sesión de la web de compradores. Next.js 16.4.6 con TypeScript, en el puerto **3101**. Sin commits ni despliegues.

## Para la app móvil (cambios del paquete en la segunda ronda)

La interfaz de `@clover/datos-compradores` solo creció: métodos nuevos, campos opcionales y uniones ampliadas. La app móvil compila sin tocarla (`tsc` sin errores y jest 82 de 82, medido después de los cambios). Hay comportamientos que conviene que conozca:

- **Correo y celular:** `actualizarCuenta` ya no los cambia; responde `ErrorDatos` con `detalle.usar = 'pedirCambioContacto'`. Para cambiarlos se usa `pedirCambioContacto(nuevo)` y luego `confirmarCambioContacto(nuevo, codigo)`.
- **Id del rifador:** ahora es el `US-…` de la API (antes `motos-del-valle-s-a-s`). Las rutas del perfil del rifador lo reciben así.
- **Código del boleto:** para mostrarlo y validarlo, usar `Boleto.codigoCorto` (sin `ENSAYO-`).
- **Métodos nuevos:**
  - `catalogoCategorias()`, cuyos grupos son los chips de C1.
  - `conteos(rifaId)` y `suscribirConteos(rifaId, alCambiar, alError?)`: SSE que, si falla, pasa a `/conteos` con ETag cada 15 s. En Node 22 hace falta `--experimental-eventsource`; en React Native, `EventSource` es opcional y sin él se usa el sondeo.
  - `alAzar(rifaId, cantidad, excluir?)`.
  - `pedirCambioContacto` y `confirmarCambioContacto`.
- **`perfilComprador(id)` con el id propio:** en modo API sale de `GET /usuarios/yo/cuenta`, de modo que C21 ya no falla. El perfil de otra persona sigue en los datos de ejemplo.
- **En ejemplo, como en la API:** Laura no puede cambiar su nombre (`datos_nominativos`) ni eliminar su cuenta (`cuenta_con_boletos`).

## Qué quedó

- **App `apps/compradores-web`:**
  - Las 31 pantallas, C1 a C31, con sus estados, en 32 páginas.
  - Rutas, navegación y datos de cada pantalla: en `PLAN.md`. Cómo se construye y cómo se compara con el diseño: en `CONSTRUIR.md`.
  - Se recorre completa con datos de ejemplo (`npm run dev -w @clover/compradores-web`).
  - Compra de punta a punta:
    - Camino normal: C2 → C4, que reserva sin sesión → C5, con código `123456` → C6 → pasarela simulada → C7.
    - Pago rechazado: «Simular pago rechazado» lleva a C8, con los números liberados.
    - Reserva vencida: también lleva a C8.
  - Estados forzables para revisar: `?demo=cargando`, `?demo=error` y `?demo=vacio`, más los diálogos y pasos de cada pantalla (listados al pie).
- **Paquete `packages/datos-compradores`** (también lo usa la app móvil):
  - Tipos del dominio, la interfaz `RepositorioCompradores` con dos implementaciones (de ejemplo y de API), datos de ejemplo con la historia de Laura y lógica pura: pesos, fechas en hora de Colombia, validaciones, reserva y temporizador, número ganador y filtro del chat.
  - El de API está escrito contra `docs/api/openapi.json`, con tipos generados (`npm run contrato -w @clover/datos-compradores`).
  - Lo que el contrato no ofrece se delega al de ejemplo (`faltantes`).
- **Fuente de datos:**
  - Por defecto, `ejemplo`. Hoy el servidor de desarrollo corre en modo API, por `.env.development.local`; si se borra ese archivo, vuelve a ejemplo.
  - Con API: `NEXT_PUBLIC_CLOVER_DATOS=api` y `NEXT_PUBLIC_CLOVER_API_URL=http://127.0.0.1:8000`.
  - Banda de ensayo: `NEXT_PUBLIC_CLOVER_ENSAYO=1`.
- **Brechas con la API:** en `BRECHAS-api.md`, para la sesión del backend.

## Comprobaciones (salida real, 01/12/2026)

| Qué | Resultado |
| --- | --- |
| App · `tsc --noEmit` | 0 errores |
| App · `eslint .` | 0 problemas. Quedan nueve excepciones explícitas: una de `react-hooks/exhaustive-deps` en `useConsulta`, porque las dependencias van derivadas en una clave, y ocho de `@next/next/no-img-element`, para logos SVG maestros y vistas previas de archivos locales |
| App · `next build` (producción) | Compila: 33 rutas, TypeScript sin errores |
| App · `vitest run` | 8 archivos, 35 de 35 pruebas, con las de C16 y de conteos en vivo con un repositorio falso. Incluye la cabecera: las cinco secciones del visitante, la barra de pestañas para visitantes y los menús «Más» y buscar con `aria-expanded`, Escape y foco devuelto. También: básicos, compra C4 y validaciones C5, verificador C15 (válido, inexistente, mal formado, anulado, código con `ENSAYO-`), chat (teléfono oculto, Mayús+Enter), asistente (confirmación explícita antes de reservar y de pagar) y código visible del boleto |
| Paquete · `tipos`, `lint`, `test` | 0 · 0 · 125 pruebas, más 3 omitidas (las de en vivo, que se activan con `CLOVER_API_EN_VIVO=1`; en Node 22 también hace falta `NODE_OPTIONS=--experimental-eventsource`) |
| Paquete · en vivo contra la API (`CLOVER_API_EN_VIVO=1`) | 3 de 3. Recorre lecturas, acceso, boletos y una reserva cancelada. De la segunda ronda prueba el catálogo y el filtro por grupo, conteos con ETag (200 → 304), un evento SSE, azar sin reservar, la cuenta y sus preferencias, el cambio de correo y la eliminación de una cuenta nueva |
| Pantallas anchas (`npm run prueba:anchas`) | 20 de 20: el contenido crece y queda centrado |
| Errores de consola con datos de ejemplo (`consola.mjs --todas`) | 30 de 30 rutas limpias a 1440 y 30 de 30 a 390, sin errores de hidratación |
| Errores de consola en modo API (`consola.mjs --todas-api`, con la sesión de Laura) | 31 de 31 rutas limpias a 1440 y 31 de 31 a 390. Fuera de esa lista quedan dos 404 correctos del contrato que el navegador anota (`BRECHAS-api.md` §7) |
| Desborde horizontal a 390 (`herramientas/foto-celular.mjs`) | ninguno en las rutas revisadas |
| Navegación por ancho (`npm run prueba:anchos`, `herramientas/anchos.mjs`) | 56 de 56 combinaciones: Descubrir, Rifas, la ficha y C4, en 360, 600, 768, 820, 1024, 1280 y 1440, como visitante y con sesión. Revisa en cada una las cinco secciones alcanzables (visibles, dentro de la ventana y sin taparse), que nada de la cabecera ni de las pestañas quede cortado, que no haya desborde y que esté la línea de juego responsable. Falla con código 1 si algo no cumple |
| Errores de consola en modo API a 768 y 1024 | 31 de 31 rutas limpias en cada ancho |
| Comparación con el diseño | Las mesas de `diseno/cweb/f1`, `f2` y `f3` a 1440 y las de 390 (C2–C8 y C15), más una pasada a 1024, con capturas lado a lado. Cada flujo la hizo y yo repetí C2 a 1440 y C15 a 390: coinciden en disposición, textos y colores. El verde en el pliegue de C2 es 1,8 % |

## Diferencias con el diseño (a propósito)

- **Tamaño de rifa sin lista fija.** Es una regla nueva, posterior al diseño:
  - Una rifa puede tener 100.000 boletos o más (rifa de prueba: «Carro eléctrico compacto 2027», números de 00000 a 99999).
  - **C4** navega por bloques: decenas de miles → miles → centenas, con migas de bloque. El buscador y «Al azar» siempre están a mano. Funciona con teclado: flechas, Re Pág/Av Pág e Inicio/Fin.
  - **C2, C7, C10, C11 y C15** muestran el número con todas sus cifras.
  - **C11** arma «cómo se eligió» desde la regla de la rifa, con la serie cuando cuentan más de 4 cifras.
  - **C1:** el filtro de tamaño pasa a «Hasta 100 · Hasta 1.000 · Hasta 10.000 · Más de 10.000».
  - Ningún texto dice «100, 1.000 o 10.000».
- **Fechas y datos vivos:** las cuentas regresivas usan el reloj real («Faltan 45 días» en vez de los 46 de la mesa) y el contador de Mensajes sale de los datos (4). En C20 las preguntas van de la más nueva a la más vieja.
- **Pantallas anchas.** Es otra regla del 01/12/2026, posterior al diseño, que solo dibujó 1440.
  - **Contenedor:** crece con la pantalla hasta 1600 px y por encima se centra. El margen lateral es el 8,33 % del ancho, entre 32 y 160 px. Eso da 1067 px a 1280, los 1200 del diseño a 1440, 1333 a 1600 y 1600 desde 1920. La cabecera, el pie y la banda de ensayo se alinean con él.
  - **Listados:** C1 usa una rejilla que suma columnas (tres a 1440 y cuatro a 1920) y las rejillas de perfiles hacen lo mismo. El texto corrido conserva un ancho de lectura de 72 caracteres.
  - **Ficha (C2):** reparte el ancho entre la galería (7 columnas) y el panel de compra (5).
  - **Descubrir:** el video no puede crecer (es 9:16 y lo limita el alto), así que desde 1600 el ancho extra va al panel de la rifa, de 384 a 480 px.
  - **Prueba automática:** `npm run prueba:anchas` (`herramientas/pantallas-anchas.mjs`) mide el contenido de Descubrir, Rifas, la ficha, Boletos y Perfil en 1280, 1440, 1600 y 1920. Falla si una banda vacía de un lado supera a la del otro en más que el margen, o si el contenedor no crece. Resultado: 20 de 20.
  - **Capturas** (`capturas/anchas-1600-1920/`):
    - Rifas: `rifas-1600.png`, `rifas-1920.png`.
    - Ficha: `rifas-RF-00151-1600.png`, `rifas-RF-00151-1920.png`.
    - Descubrir: `descubrir-1600.png`, `descubrir-1920.png`.
    - Boletos: `boletos-1600.png`, `boletos-1920.png`.
    - Perfil: `perfil-1920.png`.
- **Navegación completa en todo ancho.** Es una regla del 01/12/2026, posterior al diseño, que solo dibujó 1440 y 390. Las cinco secciones (Descubrir, Rifas, Boletos, Mensajes y Perfil) son alcanzables en cualquier ancho entre 360 y 1440, con sesión y sin ella.
  - **Menos de 768:** barra de 5 pestañas abajo, también para el visitante. Las mesas de 390 la dibujaban sin pestañas. Al visitante, Boletos, Mensajes y Perfil lo llevan a ingresar (`/ingresar?volver=…`) y lo devuelven a la sección.
  - **C4 y C7 en celular:** ahora llevan las pestañas. La barra de compra se apoya encima.
  - **768 a 1279:** cabecera con las cuatro secciones en texto, más Perfil como avatar, o «Ingresar» para el visitante. El buscador se vuelve un botón con ícono que abre el campo bajo la cabecera. Lo secundario del visitante («Verificar un boleto» y «Ayuda») pasa al menú «Más».
  - **768 a 1023:** además, la campana pasa al menú de Perfil («Notificaciones») y Descubrir apila el video y el panel de la rifa, que a 820 se tapaban.
  - **1280 o más:** igual a la mesa de 1440. El visitante ve «Verificar un boleto» como quinta pestaña, junto a Boletos y Mensajes.
  - **Menús:** el de Perfil, «Más» y el buscador son botones de verdad, con nombre accesible y `aria-expanded`. Se usan con teclado, Escape los cierra y el foco vuelve al botón.
  - **C2 a 360:** en la barra fija, «por boleto» baja de línea para que el botón no lo tape.
  - **Excepciones a propósito, sin pestañas en celular**, porque son tareas de foco con su botón de atrás o cerrar visible: el pago (C5, C6 y C8), una conversación abierta y `/ingresar`. La cabecera de escritorio de la compra es la reducida del diseño.
  - **Capturas** (`capturas/anchos/`):
    - 768: `visitante-rifas-768.png`, `sesion-rifas-768.png`, `visitante-descubrir-768.png`.
    - 1024: `sesion-rifas-RF-00151-1024.png` (ficha), `visitante-rifas-RF-00151-numeros-1024.png` (C4), `sesion-descubrir-1024.png`.
    - 1440: `visitante-rifas-1440.png`, `sesion-rifas-1440.png`.
    - Celular: `visitante-rifas-RF-00151-360.png` (ficha) y `sesion-rifas-RF-00151-numeros-600.png` (C4).
- **El navegador dibujado** de las mesas de 390 no se construye.
- **C13:** la detección de la cédula y la prueba de vida son simuladas, y la pantalla lo dice.

## Componentes locales

La cabecera adaptable es local (`src/locales/navegacion.tsx` y `src/estilos/adaptable.css`): `@clover/ui-web` no tiene todavía una navegación superior, así que no hubo nada que corregir allá. Si la sesión del sistema crea una, conviene que absorba estas reglas de ancho.


Ninguno está en los paquetes compartidos.

- **Por qué son locales.** `@clover/ui-web` estaba «en construcción»: solo `Icono` y `Logo` figuraban como listos en `docs-ui/SISTEMA-codigo.md`.
- **Cómo se construyeron.** Todo usa el marcado `cl-` del diseño, sobre una copia local de `diseno/clover/clover.css` y de `diseno/cweb/extra.css` (`src/estilos/clover.css` y `web.css`). Cuando `ui-web` tenga sus componentes listos se cambian sin tocar el marcado.
- **Compartidos de la app** (`src/locales/`):
  - Piezas: `Icono`, `Firma`, `Responsable`, `BandaEnsayo`, `Progreso`, `Migas` y `Pagina`.
  - Diálogos y estados: `Dialogo` (588 px en escritorio, hoja inferior en celular, con el foco atrapado), `Vacio`, `ErrorCarga`, `Esqueleto` y `Cargando`.
  - Marco y navegación: `Marco` (navegación superior, encabezado de celular, barra de pestañas, pie e invitación a la app), `useSalirCompra` y el diálogo C29 montado en el marco.
- **Flujo 1** (`src/locales/f1/`): navegación de compra con pasos y temporizador, selector por bloques, pasarela simulada, boleto vertical y horizontal (y su PNG para guardar), formulario de ingreso, garantías, Descubrir y capas (modal, menú, compartir).
- **Flujo 2** (`src/locales/f2/`): boleto grande y compacto, línea de tiempo, columna del proceso del ganador, visor de cámara (`getUserMedia`), carga de archivos, verificador y cuenta y soporte.
- **Flujo 3** (`src/locales/f3/`): bandeja, chat (hilo, burbuja, barra de escritura y contexto), grupo, canal, asistente, su pasarela, perfil público, seguidos y reportar.

## Segunda ronda de la API (01/12/2026)

Contrato de 128 de 128 rutas, con `docs/api/CAMBIOS.md` y `ERRORES.md`.

- **C1:**
  - Los chips son los **grupos** de `GET /categorias/catalogo`: «Todas» primero, luego los intereses y el resto en el orden del catálogo. Se quitó la lista propia.
  - Grupo, categorías, tramos de cantidad, precio, fecha, lotería y orden los filtra el servidor; la app ya no filtra en el cliente.
  - El rifador de cada tarjeta sale de la propia rifa.
- **Sin peticiones de más.** Medido con CDP en desarrollo, donde el modo estricto de React duplica las lecturas al montar:

  | Pantalla | Antes | Ahora |
  | --- | --- | --- |
  | C1 | 21 | 8 |
  | C9 | 9 | 5 |
  | C10 | 18 | 7 |
  | C16 | 12 | 6 |

  C9 todavía pide una ficha por rifa distinta (`BRECHAS-api.md` §3.4).
- **Disponibilidad en vivo en C2 y C4:**
  - `suscribirConteos` reemplaza el sondeo propio. Una reserva hecha desde otra sesión cambió C2 de «0 en reserva · 354 disponibles» a «2 en reserva · 352» sin ninguna petición, y C4 releyó solo el bloque visible.
  - Sin `EventSource`, pasa a `/conteos` con ETag (200 → 304) y el cambio se vio a los 12,8 s.
  - Con la API caída 32 s, se quedó con el último dato, sin avisos ni errores de consola.
  - «Al azar» usa `/numeros/azar` (no reserva) con los ya elegidos excluidos.
- **C16:**
  - Datos sueltos con `PATCH /usuarios/yo`; el nombre no cambia si hay boletos emitidos (`datos_nominativos`).
  - Cambio de correo o celular con código, con sus errores `destino_en_uso` y `codigo_invalido`.
  - Preferencias con `PUT /usuarios/yo/notificaciones`; «resultados» queda siempre activa.
  - Eliminar la cuenta respeta `cuenta_con_boletos` y `cuenta_con_rifas`. Si se puede, cierra la sesión y vuelve a Descubrir con «Tu cuenta fue eliminada.».
  - Los reclamos de soporte siguen con datos de ejemplo.
- **Fechas:** todas llegan con `-05:00`. Se quitaron las conversiones del mapeo y el «−5 h» manual del selector de fecha de C14.
- **Los tres datos de la historia:**
  - **Siguen sin cuadrar:** el cierre de la moto (20:00 en la API frente a 18:00 en la historia) y el iPhone (`en_venta`, cuando la historia lo tiene con las ventas cerradas).
  - **Resuelto:** el prefijo `ENSAYO-`, gracias a `codigo_corto`. Pero el código del iPhone de la historia y el del boleto anulado no existen en la API.
  - Detalle en `BRECHAS-api.md` §2.
- **Textos nuevos `[pendiente de comp/]`:** los avisos de C16 (nombre no editable, correo o celular en uso, código enviado, no se pudo guardar, no se puede eliminar con boletos o con rifas, no se pudo eliminar) y «No pudimos cargar las categorías» de C18.
- **Capturas** en `.capturas/en-vivo-2/` (39, a 1440 y a 390): C1 con grupo y tramo, C2 en vivo antes y después, C4 con azar y conteos, y C16 completo.
- **Datos creados en ensayo:** cuentas `prueba.web.1255…`, `.1318…`, `.1321…` y `prueba.paquete.*@ejemplo.com`. Algunas se eliminaron al probar «Eliminar mi cuenta». También quedaron dos boletos nuevos (RF-00142 y RF-00183) y reservas que vencieron solas.

## Prueba en vivo contra la API (01/12/2026)

La API corrió en `http://127.0.0.1:8000`, con la base principal de ensayo. No se reinició ni se vació nada; los datos son propios. Las capturas están en `.capturas/en-vivo/` (74, cada una a 1440 y a 390).

**Lo recorrido en 1440 y en 390:**
- **Compra con cuenta nueva:** C1 → C2 → C4, que reserva sin sesión → C5, con el código leído del buzón de ensayo → C6 → pasarela simulada. Los tres finales:
  - aprobado → C7 → C9 → C10;
  - rechazado → C8, con la referencia real `PG-…`;
  - reserva vencida → C8, con la espera real de 10 minutos, sin tocar el reloj.
- **Laura:** C9 con sus dos boletos y C10 de cada uno. C11 del iPhone dice «El sorteo todavía no se juega», porque aún no tiene resultado.
- **C15 sin sesión:** con el código propio, `ENSAYO-CLV-0427-7KQ2`, `CLV-0427-7KQ2`, uno inexistente y uno mal formado.
- **C4 con 100.000 boletos:** la rifa RF-00200, «Carro eléctrico compacto 2027», la creó por la API un rifador nuevo y la publicó un administrador, sin brechas del contrato. Se probaron tres niveles de bloques (70000–79999 → 75000–75999 → 75400–75499), la búsqueda (98765 disponible; 100000 da «Esta rifa va del 00000 al 99999.»), «Al azar» y reservar con cinco cifras.

**Datos creados en la base de ensayo:**
- Cuentas `prueba.web.081531@`, `prueba.web.082329@`, `prueba.web.100404@` y `prueba.web.100526@ejemplo.com`.
- Boletos 0640, 0677, 0656 y 0645 de la moto (RF-00142), más pagos rechazados y reservas vencidas.
- El rifador `rifador.web.0809@ejemplo.com` y su rifa RF-00200.

**Lo que se rompió en vivo y se corrigió en la app o el paquete:**
- **C7:** el código salía como `ENSAYO-ENSAYO-CLV-…`.
- **Liberar reserva:** daba un 409 cuando la reserva ya no estaba vigente.
- **C10 y C1:** la línea de tiempo y el rifador se pedían a los datos de ejemplo, que no conocen los ids `RF-…`. Ahora se arman con la ficha y el catálogo de la API.
- **C15:** cortaba los códigos con `ENSAYO-`, y la API respondía 422.
- **C8:** mostraba la referencia «000000». Ahora `ResultadoPago` trae `referencia`.
- **Asistente:** con ids de ejemplo hacía la consulta a la API.
- **C11:** antes del sorteo decía «Estamos confirmando…». Ahora dice «El sorteo todavía no se juega»; texto nuevo, pendiente de revisión en comp/.

**Lo que es del backend:** quedó en `BRECHAS-api.md` §6 y §7, con la ruta y el ejemplo exacto. Lo principal:
- Cierre de ventas a las 20:00 frente a las 18:00 acordadas.
- El iPhone figura «en_venta» con las ventas cerradas.
- El prefijo `ENSAYO-` en el código.
- La línea de tiempo sin fecha de entrega.
- El rifador sin ruta pública ni id.
- Un pago rechazado deja la reserva en `cancelada`, estado que el contrato no declara.
- C4 abre en un bloque agotado.

## Qué falta

- **Lo que el contrato no ofrece.** Siguen con datos de ejemplo (detalle en `BRECHAS-api.md`): lo social (C17, C21 a C31), preguntas (C20), el premio (C12 a C14), preferencias, permiso y reclamos de C16, seguir en C19, y eliminar o editar la cuenta. En modo API ninguna queda rota: muestran los datos de ejemplo, o un estado de error con «Reintentar». Además:
  - La tarjeta de C1 y la lista de C9 obligan a pedir la ficha de cada rifa (N+1).
  - El contrato no trae el id del rifador.
  - El verificador no trae los datos de la rifa.
- **Operaciones que el repositorio aún no tiene.** Hoy se guardan solo en el navegador:
  - Guardar perfil (alias, ciudad, foto).
  - Seguir compradores.
  - Abrir una conversación nueva.
  - Salir de un grupo, invitar o quitar a alguien.
  - Silenciar y archivar conversaciones.
  - Agregar información o cerrar un reclamo.
  - Paginación de preguntas.
- **No comprobado:**
  - Lector de pantalla real. Sí se revisaron los atributos ARIA, el teclado, el foco y Escape.
  - Cámara real y permisos reales del navegador (cámara y notificaciones).
  - `navigator.share`.
  - La confirmación «Sí, lo recibí» de C14 con la fecha real; antes del 05/12/2026 se simula con `?dialogo=recibiste`.
  - Algunas mesas solo se revisaron con pruebas y no con captura: C27 creado, C29 enviado y las tres de C31.
- **Tableta (768 a 1279):** se construyó con las reglas de `base.md` y se revisó a 1024; no había mesas dibujadas.
- **Textos inventados que comp/ debería revisar.** Los cubiertos por `[pendiente de comp/]` en `diseno/cweb/` siguen igual. Son nuevos de la construcción:
  - «Cambiar correo».
  - Las instrucciones de PSE, Nequi y Daviplata en la pasarela.
  - «X está reservado. Cercanos disponibles:».
  - Los bancos «Banco de ejemplo 1–4».
  - Algunos errores de bloquear y de copiar.
  - El mensaje de C15 «CLV, cuatro cifras…», que no contempla los códigos de 5 cifras.

## Incidente del disco

Las herramientas de captura creaban un perfil de Chrome en `%TEMP%` por cada foto y no lo borraban, y el disco C: llegó a 0 MB libres.

- **Lo mío:** borré solo mis perfiles, 516 en total, y las herramientas ya los borran al terminar.
- **Lo de otras sesiones:** en `%TEMP%` quedan unos 15 GB, sobre todo de otras sesiones (`HeadlessChrome*`, `clover-capturas-*`, `cdp-*`, `jest`). No los toqué. Está anotado en `disco-lleno.md`, en la carpeta de notas.
- **Espacio libre al cerrar:** unos 83 GB. Docker se limpió y compactó durante la pausa, y yo borré mis últimos perfiles.

## Herramientas (`herramientas/`)

| Archivo | Qué hace |
| --- | --- |
| `foto.py` | Captura a 1440 o 1024, o una mesa del diseño (`diseno:f1/C2-1440.html`), con el % de verde del pliegue |
| `foto-celular.mjs` | Captura a 390 emulando el dispositivo por DevTools; avisa de desbordes y dice qué elemento se sale |
| `consola.mjs` | Recorre rutas y reporta errores de consola e hidratación (`--todas`, `--todas-api`, `--ancho=390`, `--token=`) |
| `pantallas-anchas.mjs` | La prueba de pantallas anchas (`npm run prueba:anchas -w @clover/compradores-web`). `--fotos` guarda las capturas en `.capturas/anchas/` |
| `anchos.mjs` | La prueba de navegación por ancho (`npm run prueba:anchos -w @clover/compradores-web`, con el servidor en 3101). `--fotos` guarda las capturas en `.capturas/anchos/` |
| `pdf-ejemplo.py` | Genera los PDF de ejemplo de `public/ejemplo/` |

Desde Git Bash, antepón `MSYS_NO_PATHCONV=1` a los comandos que reciben una ruta como `/rifas/...`.

## Parámetros para revisar estados

| Dónde | Parámetro |
| --- | --- |
| Toda pantalla | `?demo=cargando\|error\|vacio` |
| C4 | `?demo=tomado`, `?desde=`, `?numeros=` |
| C5 | `?paso=codigo\|datos` |
| C6 | `?demo=ensayo`, `?pasarela=1`, `?medio=` |
| C8 | `?motivo=pago\|vencida` |
| C11 | `?dialogo=evidencia` |
| C12 a C14 | `?reclamo=inicial\|revision\|rechazado\|propuesta\|declaracion\|subida\|completo\|vencido` |
| C13 | `?celular=frente\|conectado\|vencido`, `?dialogo=camara\|persona` |
| C14 | `?dialogo=recibiste\|fecha` |
| C16 | `?permiso=sin_pedir\|negado`, `?dialogo=cerrar\|eliminar`, `/perfil/cuenta/reclamo?tipo=entrega&boleto=b-0058` |
| C24 | `?notificaciones=1` |
| C25 y C26 | `?dialogo=bloquear\|salir` |
| C27 | `?creado=1&enlace=1` |
| C29, desde cualquier pantalla | `?reportar=<objeto>:<id>` |
