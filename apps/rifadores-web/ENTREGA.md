# Rifadores web · entrega

Fecha: 01/12/2026 (actualizada con la **segunda ronda de la API**). App: `apps/rifadores-web` (Next.js 16.4.6, React 19.3.0, TypeScript 6). Paquete de dominio: `packages/datos-rifadores`. Puerto de desarrollo **3102**.

## De la entrega al pago, con el servidor real (25/12/2026)

**Con clics en la web**, contra la API en una base propia: resultado con alias, identidad verificada, cita (propuesta, contrapropuesta y aceptada), acta con fotos, firmas y código, corrección pedida por Clover, vuelta a la lista del combo, liquidación, pago devuelto por el banco y reenviado, comprobante, extracto y descargas. Se hizo con una rifa sencilla, un combo de dos premios, una entrega atrasada y una rifa en «Ganador no vendido».

**Por la API:** lo que hacen el panel, el banco y quien compra o gana. El reloj de ensayo se adelantó y volvió a la hora real.

**Qué cambió**

- Pagos lee `GET /rifador/extracto`: «Vendido», «Te transferimos», «Ventas guardadas» y «Te queda después de comisión y pasarela». «Guardado en Clover» ya no aparece.
- «Ganador no vendido» es un estado propio en el paquete, la web y la app móvil. El panel vuelve a leer la rifa cuando cambia de estado.
- La fecha límite de la entrega es la del servidor y el último día todavía sirve. Con el plazo vencido se puede proponer y se avisa qué puede pasar.
- Al aceptar la cita de quien ganó se pide dónde y quién entrega. El acta se descarga del servidor.
- Las 117 capturas de `rediseno/despues/` se compararon con sus tableros. Salieron dos ajustes: el caso de Soporte más reciente va primero y el canal tiene «Compartir» mientras la rifa está en venta.

**Pruebas:** web 291 de 291; paquete 174 pasan y 13 solo corren con la API en vivo; móvil 156 de 156. `tsc` sin errores en los tres. `eslint` sin errores en la web (1 aviso anterior en `sesion-reemplazada.tsx`) y en el paquete.

Lo que falta está en `BRECHAS-api.md`, «Por retomar».

## ⚠ Para la app móvil de rifadores: cambios en la interfaz del paquete (segunda ronda)

El paquete `@clover/datos-rifadores` cambió de forma **aditiva**, salvo tres tipos que ahora aceptan `null` o son más amplios. Son incompatibles para quien los lea como número:

| Tipo | Antes | Ahora | Por qué | Dónde rompe en `apps/rifadores-movil` |
| --- | --- | --- | --- | --- |
| `ResumenInicio.mensajesSinLeer` | `number` | `number \| null` | La API lo manda en `null` mientras no exista el módulo de mensajes; se muestra «—», no 0 | `app/(pestanas)/inicio.tsx:195` (`> 0` con posible `null`) y `app/(pestanas)/_layout.tsx:25` (la insignia espera número) |
| `Rifador.seguidores` | `number` | `number \| null` | `GET /rifador/perfil-publico` da `seguidores: null` (la capa social llega en otra ronda) | `app/cuenta/grupos.tsx:45` |
| `CategoriaPremio` | unión de 7 nombres | `string` (nombre de la lista única de `GET /categorias/catalogo`) | La lista de categorías es una sola y sale de la API (11) | Compila igual (`o.valor as CategoriaPremio` sigue valiendo), pero la lista propia de categorías de la app móvil queda desactualizada: usar `obtenerCategorias()` |

Nuevo en la interfaz `RepositorioRifadores` (lo implementan las dos fuentes del paquete): `obtenerCategorias()`, `subirArchivo(proposito, archivo, nombre?)` (`archivo` = `Blob` o `{ uri, name, type }` de React Native). `actualizarPerfil` acepta además `fotoRef`. `DatosPersona.certificadoArchivo` sube el certificado de Cámara al abrir la sesión. `ErrorRepositorio` suma `codigoApi`, el código estable de `docs/api/ERRORES.md`.

Campos nuevos, todos opcionales: `Premio.fotosRef`/`videoRef`, `Poliza.documentoRef`, `Rifa.puedeDescartar`, `Verificacion.respuestaEstimada`/`puedeReintentar`, `ResultadoSorteo.ganadorEntrega`/`ventasCerradas`/`resultadoPublicado`/`lineaGanador`, `Liquidacion.cuentaDestino`/`textoDobleAprobacion`/`estadoTexto` y `linea[].actual`, `ResumenInicio.preguntasSinResponder`, `RifaPasada.cifras`/`boletosTexto`/`sorteoTexto`/`ganadorTexto` (`boletoGanador` vale −1 sin ganador vendido), `Documento.tipo`/`grupo`/`estado`/`detalle`/`vence`/`rifaId`, `Rifador.fotoRef`. Exportados nuevos: `validarArchivo` y `LIMITES_ARCHIVO`, con los mismos mensajes que `POST /archivos`.

**Coljuegos 2025 (01/12/2026), también aditivo:**
- **Campos opcionales nuevos en `ReglasRifa`:** `cierreVentas`, `diasRevisionEsperados`, `reservaMinutos`, `plazoReclamoPremio`, `plazoEntregaDias`, `plazoDeclaracionDiasHabiles`, `verificacion*` y `edadMinima`.
- **Opcionales en los porcentajes:** `gastosAdministracion` y `timbre`.
- **En la rifa y el borrador:** `Rifa.cierreVentas` y `BorradorRifa.cierreVentas`.
- **En el simulador:** `Adelanto.gastosAdministracion`/`timbre` y `Escenario.cargosAjustados`/`devolucionCargos`.
- **Propósitos nuevos:** `acta_entrega`, `foto_entrega` y `declaracion_jurada`.
- **Nuevas funciones y constantes:** `textoArchivosPermitidos`, la opción `alSesionReemplazada` de `crearRepositorioApi` y `SESION_REEMPLAZADA`.

**Cambia el comportamiento** (no la forma):
- `validarArchivo` acepta **solo PDF** en evidencia, póliza, certificados, acta y declaración (A-13).
- Ante `401 SESION_REEMPLAZADA`, la fuente API **ya no vuelve a entrar sola**: borra el token y llama a `alSesionReemplazada` (A-06). La app móvil debe pasar esa opción y mostrar el aviso.
- `horasCierreAntesDelSorteo` y `horaCierreVentas` siguen pero quedan obsoletos: el cierre se lee de `cierreVentas`.

Cambios de comportamiento de la fuente API:
- Las fechas se leen tal como vienen (`-05:00`), sin convertir.
- El correo y el celular del rifador salen de `GET /usuarios/yo`. Antes salían los del ejemplo para cualquier cuenta.
- La descripción y los seguidores salen del perfil público.
- `ventasDeHoy` queda marcada como obsoleta.

## Cómo correrla

```powershell
npm run dev -w @clover/rifadores-web
```

- Por defecto usa los **datos de ejemplo** (la historia de Motos del Valle S.A.S. y la Moto Yamaha MT-03 2027).
- Con la API: `NEXT_PUBLIC_CLOVER_DATOS=api`. La web llama por el proxy `/api-clover/*` → `CLOVER_API_INTERNA` (por defecto `http://127.0.0.1:8000`). En ensayo entra sola como el rifador sembrado (`NEXT_PUBLIC_CLOVER_CORREO_ENSAYO`, por defecto `andres.gomez@ejemplo.com`) con el código del buzón simulado.
- `NEXT_PUBLIC_CLOVER_ENSAYO=1` muestra la banda «Entorno de ensayo · Ninguna compra es real» con los datos de ejemplo (y lista la rifa de 100.000 boletos `RF-00150`).
- Cada mesa del diseño se revisa con su ruta y `?estado=<sufijo de la mesa>`; la tabla está en `PLAN.md`. Capturas lado a lado: `python apps/rifadores-web/herramientas/captura.py R14-1440-compartir="rifas/RF-00142?estado=compartir"` → `capturas/<MESA>-par.png`.

## Qué quedó

| Flujo | Pantallas | Mesas con ruta y comparadas | Pruebas |
| --- | --- | --- | --- |
| 4 · Alta e inicio | R1–R6 y Mis rifas | 30 | 21 |
| 5 · Crear rifa | R7–R13 | 17 (+ `borrador` y `sin-cupo` de la entrada) | 25 |
| 6 · Vender y cerrar | R14–R18 | 16 (+ `cerradas`, `lectura`, `aprobado`, `devuelto`…) | 21 |
| 7 · Perfil, videos, asistente | R19–R21, R27, R28 y el panel del asistente | 22 | 13 |
| 7 · Mensajes | R22–R26 y el chat de grupo | 20 | 8 |
| Marco común | Menú lateral, franja, panel de menú, barra de pestañas, cabeceras, invitación a la app, diálogo y panel accesibles | — | 9 |

Las **105 mesas** del diseño tienen su ruta o su `?estado=` y cada una se comparó con su foto (`diseno/rweb/fotos/`) mirando la captura lado a lado: disposición, textos, tamaños y verde coinciden (verde máximo 0,5 %). Lo que difiere son datos que el repositorio da distinto a la foto (abajo).

Recorridos reales, no solo pantallas: alta R1 → R2 (código; `000000` da error) → R3 (archivos locales, cámara tras clic) → R4 → R5 → R6; crear rifa R7 → R12 con borrador guardado en cada paso, simulador en vivo, pasarela simulada y envío → R13 → publicar; R14 → R15 → R16 (registrar entrega) → R17; R21 → R20 → enviado → R21; bandeja → conversación (eco local con teléfonos y enlaces ocultos) → canal → grupos → preguntas (respuesta pública bloqueada si lleva contacto).

### Paquete `@clover/datos-rifadores`

- Tipos del dominio, interfaz `RepositorioRifadores` y dos fuentes: **ejemplo** (en memoria) y **API** (`src/api/`, tipos generados del contrato con `npm run contrato`).
- Lógica pura: simulador (porcentajes siempre como parámetro, marcados «ley» o «supuesto»), catálogo de tamaños, fechas de sorteo válidas, ganador por regla del tamaño, cupo mensual, formatos y validaciones, ocultar teléfonos y enlaces de pago.
- **Prueba de las cuentas:** pago previo $ 18.240.000; si vende todo le quedan $ 59.440.000; si vende el 60 %, $ 35.408.000; desembolso al cierre con 900 vendidos $ 71.672.000; 100.000 boletos a $ 2.000 → $ 45.800.000. El simulador local da **lo mismo al peso** que `POST /simulaciones`, con respuestas grabadas y contra la API en vivo.

## Diferencias con el diseño

1. **Tamaños por catálogo (regla nueva del usuario, posterior al diseño).** Los tamaños salen del catálogo de parámetros, no de una lista fija. R8 arma el selector con el catálogo; el tamaño de 100.000 boletos («por validar») solo aparece en ensayo, con la nota «Tamaño en validación con el operador. Por ahora solo en ensayo.» R14 muestra el mapa por bloques con su conteo, abre tramos y deja buscar un número (para 100.000 no pinta 100.000 celdas). R15 muestra número y serie del premio mayor y cómo sale de ahí el ganador («Las últimas tres cifras del número 5427: 0427.»; con 100.000: «La última cifra de la serie 123 y las cuatro cifras del número 5427: 3 y 5427 → 35427.»). Ningún texto dice «100, 1.000 o 10.000». Los boletos llevan ceros a la izquierda según el tamaño (mínimo cuatro cifras).
2. **Datos del repositorio en lugar de los de la foto** (manda el repositorio): compradores recientes de R14, conteos por bloque, enlace `clover.co/r/moto-mt03`, el mapa al cierre de R15 (el repositorio no guarda uno), filas de R18 (4 rifas pasadas, no 12), hilos de chat más cortos, títulos y métricas de videos, «Banco de ejemplo», tipo de cuenta «Corriente».
3. **Estados por parámetro:** la mesa principal de R19 y R28 muestra una edición sin guardar; la ruta sin parámetro carga el estado real y la mesa se ve con `?estado=editando` / `?estado=cambios`. La tarjeta de notificaciones de R22 se ve con `?estado=notificaciones`.
4. **Permisos del navegador:** no se dibuja el diálogo falso del navegador; el real lo pone `getUserMedia` / `Notification.requestPermission()` tras un clic, y el estado negado sí está dibujado.
5. **Campana** en la cabecera de R20 y R27, que la mesa no tiene. «Publicado» de R21 va en Verde Texto sin fondo, como pide `rifa/CAMBIOS.md`.
6. **Navegación en todos los anchos (regla nueva, posterior al diseño; el diseño no traía 768–1279).** Nunca hay un ancho sin navegación:
   - **≥ 1200:** menú lateral abierto con texto. Arriba, junto al logo, el botón «Cerrar menú» lo contrae a la franja de íconos; en la franja, «Abrir menú» lo vuelve a abrir. La elección se recuerda entre visitas (`localStorage`, llave `clover-rifadores-menu-contraido`).
   - **768–1199:** franja de 72 con íconos; cada ícono tiene nombre accesible y su texto aparece al pasar el cursor o al enfocarlo con el teclado. Arriba de la franja, el botón visible «Abrir menú» abre el menú completo como panel superpuesto; se cierra con Escape, con «Cerrar menú», al tocar fuera o al elegir una opción, y el foco vuelve al botón.
   - **< 768:** cabecera de celular con «Abrir menú» (el mismo panel) y **barra inferior de cinco pestañas** (Inicio, Mis rifas, Crear, Mensajes, Perfil), con el conteo de mensajes sin leer. El diseño de web en celular no traía barra; ahora la trae y el contenido, las barras de acción y los avisos quedan por encima de ella.
   - Los botones son botones reales: `aria-label` «Abrir menú»/«Cerrar menú», `aria-expanded` y `aria-controls`.
   - Crear rifa (pantalla de enfoque) mantiene la franja en todos los anchos de escritorio, como en el diseño, con el mismo botón de menú.
   - Es un componente local (`src/locales/marcos.tsx`), no de `@clover/ui-web`: queda para que la sesión del sistema de diseño lo absorba.
   - Capturas de `/inicio` en `capturas/navegacion/`: `nav-768-cerrado.png`, `nav-768-abierto.png`, `nav-1024-cerrado.png`, `nav-1024-abierto.png`, `nav-1440-abierto.png`, `nav-1440-cerrado.png` y `nav-390-pestanas.png`.
7. **El contenido ocupa el área al lado del menú (regla del 01/12/2026; el diseño se dibujó a 1440 con el menú abierto).** Antes, desde 1600 px el contenido se quedaba en 1104 px pegado a la izquierda (`.w-contenido > * { max-width: 1104px }` sin centrar), y varias pantallas tenían columnas de ancho fijo (Mis rifas en 8 de 12 columnas, Perfil 608 + 448, Videos, Preguntas, Automáticas, el alta). Con el menú contraído o en pantallas anchas quedaba una banda en blanco de 400 a 800 px. Ahora:
   - **Margen lateral único**, en `src/estilos/app.css`: `max(32px, (ancho del área − 1600) / 2)`. Se aplica a la cabecera, el contenido, la franja de datos de la rifa y las vistas f6/f7.
     - El contenido crece hasta 1600 px y, por encima, se centra con márgenes iguales.
     - La cabecera queda alineada con el contenido.
     - Crear rifa, el chat y el asistente, que tienen columnas a todo lo alto, no tienen margen hasta que el área pasa de 1600.
   - **Tableros** (Inicio, Mis videos): columna principal flexible y lateral de 360 a 440 px. Desde unos 1464 px de contenido, Inicio pone ventas y cupo al lado de pendientes, en dos columnas, en lugar de estirar la tarjeta de la rifa.
   - **Listados** (Mis rifas): las tarjetas usan todo el ancho, en una rejilla que pasa de 1 a 3 columnas.
   - **Formularios con vista previa:**
     - Perfil público: formulario hasta 720 px y la vista previa de 390 al lado, todo centrado.
     - Nuevo video: reglas, formulario hasta 720 y vista previa.
     - Respuestas automáticas: formulario hasta 760 y el registro ocupa el resto.
     - Preguntas: lista flexible y panel de 400 a 520.
   - **Formularios de un campo por fila:** ancho de lectura, centrados en su área. Por ejemplo el paso de crear rifa (hasta 760, centrado en su columna), «Datos bancarios» desde el menú y el estado de la verificación.
   - **Alta:** las columnas de 364 + 364 se reparten el ancho; a 1280 se salían del área.
   - **Capturas** en `capturas/anchos/`: `inicio-`, `rifas-` y `perfil-` × `1600`/`1920` × `abierto`/`contraido` (12).
   - **Para la sesión del sistema de diseño:** el fallo no viene de `packages/ui-web`, porque la app no usa ninguno de sus contenedores. Viene de `src/estilos/web.css`, la copia de la hoja de las mesas, que trae `.w-mesa { width: 1440px }`, columnas en px (`.w7-r19 { 608px 448px }`, `.w4-zonas { 280px 448px }`, `.w5-*` con anchos fijos) y la regla de 1104 px. Lo resolví en `app.css` sin tocar `web.css`. Si el sistema publica una rejilla de página, conviene que traiga este margen lateral y el tope de 1600.
8. **Insignia de rifador verificado (cambio de marca del 01/12/2026, aprobado por el usuario).** El escudo ya no marca al rifador verificado: ahora va `InsigniaVerificado` de `@clover/ui-web`, un sello ondulado en Verde Trébol con el chulo en tinta y colores fijos que no heredan el del texto. Es el primer componente de `ui-web` que usa la app.
   - **Dónde quedó:**
     - menú, junto al nombre (16, decorativa al lado de «Rifador verificado»);
     - perfil público: la fila «Insignia de rifador verificado» (24) y la vista previa (16);
     - historial y cuenta (16);
     - sello de garantías del panel de la rifa (24) y su vista previa en R13 (20);
     - pieza «historia» para compartir (16);
     - canal: va sola junto al nombre, así que tiene nombre accesible «Rifador verificado»;
     - R4 aprobada: la insignia (40) y la fila «Tu perfil muestra la insignia…» (20).
   - **Sin cambios:** el escudo sigue donde significa otra cosa. Son los documentos y evidencias revisados (R10), «Póliza vigente» (R11), «Cumple la regla del 40 %», «Autorizada», la entrega validada y el ganador verificado (R15, R16). Los demás íconos del sello tampoco cambian.
   - **Comprobado:**
     - a 16 px se ven las ondas y el chulo, en verde con el chulo negro, igual sobre texto verde (menú) y negro (vista previa);
     - pruebas nuevas: en el menú, insignia decorativa de 16, dos trazos con color propio y ningún escudo; en el canal, `role="img"` con nombre «Rifador verificado».
   - **Capturas** en `capturas/insignia/`: `perfil-1440`, `panel-rifa-1440`, `r4-aprobada-1440`.
   - **Pendiente para quien instale:** `@clover/ui-web` se resuelve por el enlace del espacio de trabajo y ya estaba en `transpilePackages`, pero no lo agregué a `dependencies` de la app para no dejar `package-lock.json` desalineado (no instalé nada). Conviene agregarlo con el próximo `npm install`. La regla `.cl-insignia-verificado` está copiada en `app.css` porque la app no carga la hoja de `ui-web`.

## Coljuegos 2025 · cambios de la norma (bloque a, 01/12/2026)

Especificación: `docs/coljuegos/PLAN.md`, bloque (a), en las líneas «Apps» que nombran a rif-web; también `RESUMEN.md`. Al hacerlo, la API del 8000 no respondía y el contrato aún no trae casi nada de este bloque. Por eso la web lee cada dato si llega y no lo inventa si no llega. El estado de cada cambio frente al backend está en `BRECHAS-api.md`, sección «Coljuegos 2025».

| Cambio | Qué quedó |
| --- | --- |
| **A-01** Cierre un día hábil antes | R9, R12, R13, R14 y R15 ya no calculan ni dicen «3 horas». Leen el cierre de la rifa o del borrador (`cierreVentas`, de `sorteo.cierre_ventas_en`) y dicen la regla según `cierre_ventas_regla`. Con la API de hoy, que sigue en 3 horas, se lee lo que la API da. En la fuente de ejemplo la moto cierra el 14/01/2027 a las 23:00. Elegir la fecha en R9 ahora guarda el borrador, para traer su cierre |
| **A-16** 30 días desde la solicitud | R9 dice «al menos N días después de radicar la solicitud de autorización» y que la fecha puede cambiar si la radicación se demora. El primer día del calendario suma los días de revisión esperados, cuando el parámetro exista |
| **A-21** Gastos de administración y timbre | R8 (simulador y «Cómo se calcula») y R12 suman las líneas solo cuando `GET /parametros` las publica. Hoy no las publica y la pantalla queda igual. El simulador local sigue igual al de `POST /simulaciones`, y la prueba que los compara sigue pasando con los parámetros de hoy. R17 espera los campos de la liquidación |
| **A-13** Solo PDF | Evidencias (R10), póliza propia (R11), acta y declaración (R16), certificado de Cámara (R2) y certificación bancaria (R5): selector `application/pdf`, «Solo PDF, hasta 10 MB.» antes de subir, y el mensaje de la API si se elige otro tipo |
| **A-10** Estados de la norma | R14 y R15, ya cerradas las ventas, dicen Vendido, No vendido y Ganador (el ganador en verde). Se traduce en la pantalla mientras llega `estado_coljuegos`. «Boleto» no cambia |
| **A-20** Ganador no vendido | R15 dice «Próximo a reprogramar»: el sorteo se reprograma con el operador y Clover avisa la nueva fecha. R9 y R12 explican lo mismo; antes decían «se sortea de nuevo la semana siguiente» |
| **A-02, A-17, A-19** Premio y entrega | El plazo para reclamar sale de `plazoReclamoPremio`: 12 meses en el ejemplo, por la norma; la API de hoy da 30 días. El plazo de entrega sale de `plazoEntregaDias`. R16 dice «5 días hábiles después del acta para subir la declaración jurada en PDF» desde `plazoDeclaracionDiasHabiles`. **Pendiente del backend:** estados pendiente por reclamar, prescrito y entregado; código del ganador (A-18); cuenta regresiva de la declaración con festivos. Además, R16 aún no usa las rutas de entrega del módulo dinero |
| **A-06** Sesión única | Con `401 SESION_REEMPLAZADA`, el diálogo «Abriste Clover en otro dispositivo», que no se cierra solo, lleva a «Ingresar de nuevo». La fuente API no vuelve a entrar sola, para no pelearse con el otro dispositivo. No se probó en vivo porque la API no respondía |
| **A-14** Pausa general | No hecho: la API aún no publica `ventas_suspendidas` |
| **A-11, A-26** Datos de la rifa y plan de premios | No hecho: sin las columnas en la API, pedir las fechas de venta y el lugar no se guardaría |
| Plazos y porcentajes | Se quitaron de R2 a R16 los que son parámetros: edad mínima, verificación, videollamada, reserva, días mínimos, 40 %, cierre, reclamo, entrega y declaración. Siguen escritos a mano los que no tienen parámetro: certificado expedido hace menos de 30 días, revisión de la entrega en 5 días hábiles, vigencia de la póliza en 4 meses (una sola constante), video de 60 s, código que vence en 10 minutos y la línea legal «+18» de las piezas |

Capturas en `capturas/coljuegos/`, con la fuente de ejemplo a 1440: `R9-sorteo`, `R10-evidencias`, `R14-panel`, `R15-sorteo`, `R16-entrega`.

Comprobaciones (salida real, 01/12/2026):
- **Paquete:** tipos y lint en 0 y 86 pruebas pasan. Hay una prueba nueva, `src/coljuegos.test.ts`, que cubre:
  - A-21 con y sin parámetros (sin ellos, el adelanto sigue en $ 18.240.000);
  - lectura de `/parametros`;
  - cierre de ejemplo un día hábil antes, también después de un lunes festivo;
  - solo PDF;
  - `SESION_REEMPLAZADA` sin volver a entrar.
- **App:** tipos y lint en 0 y 107 pruebas pasan: marco 10, sesión única 1, alta e inicio 21, crear rifa 33, vender y cerrar 30, perfil/videos 13, mensajes 9. Una de Inicio se pasó del tiempo con la compilación corriendo al lado; sola y en su grupo pasa.
- **`next build` en modo API:** compila.
- **Pruebas en vivo:** no se corrieron, porque la API del 8000 no respondía.

## Transparencia del sorteo · TR1, TR2 y TR3 (diseño aprobado, 01/12/2026)

Diseño: `diseno/sorteo/` (`ENTREGA.md`, mesas en `ver/`, HTML en `p/`); plan: `docs/coljuegos/PLAN-transparencia.md`. Las mesas del rifador se dibujaron a 390; en la web también van a escritorio con las reglas de anchos.

**Decisiones del usuario aplicadas:**
- El número aleatorio acompaña a la lotería. La lotería sigue para rifas de hasta 10.000 boletos, y las de 100.000 van solo con número aleatorio.
- Rige la variante A: transmite Clover.
- El sello usa un solo registro público por ahora.
- El costo del sorteo con número aleatorio no está decidido: la fila está preparada y oculta, y solo se ve si `reglas.sorteoAleatorio.costo` trae un número.

| Pantalla | Dónde | Qué quedó |
| --- | --- | --- |
| **TR1** Tipo de sorteo (amplía R9) | `/crear/sorteo`; variantes `?estado=aleatorio` (TR1b) y `?estado=aleatorio-no-disponible` (TR1c) | «¿Cómo se elige al ganador?» con lotería tradicional y número aleatorio en vivo, como grupo de radio, con lo que implica cada uno dicho en simple. Con 100.000 boletos la lotería está apagada y dice por qué. Con número aleatorio se eligen fecha y hora dentro de la ventana del parámetro, y se ve «Lo que implica»: transmisión en las redes de los parámetros, enlace único y nueva fecha si el número cae sin vender. Sin `sorteoAleatorio` (hoy con la API) la opción se ve apagada con «Pronto» y «Avisarme cuando esté». R12 dice «Número aleatorio en vivo · fecha · hora» |
| **TR2** Día del sorteo (amplía R15) | `/rifas/RF-00231/sorteo` (rifa de ejemplo del diseño: Yamaha Tracer 9 GT 2027, 100.000 boletos); variantes `?estado=en-vivo`, `?estado=ganador` y `?estado=sin-vender` | Antes: «Hoy a las 20:00» y cuenta regresiva, «Todo listo» en cinco pasos, enlace con Copiar y Compartir, «Ver la transmisión» deshabilitado con su porqué. En vivo: audiencia por canal y paso a paso. Hay ganador: 31508 vendido y «Ir a la entrega del premio». Sin vender: 86203 «próximo a reprogramar» y la solicitud con fecha y hora editables, que llama a `pedirReprogramacion`. Nunca hay un botón para pedir otro número. Las rifas con lotería siguen con R15 igual. No se hizo TR2b |
| **TR3** Sello de los boletos (amplía R14) | `/rifas/RF-00142/sello` (ruta nueva) con acceso desde R14 («Sello de tus boletos · 634 de 640 sellados»); variante `?estado=demorados` | Barra 634 de 640 con `progressbar`, cifras, «Compartir el verificador» (copia el enlace), «Descargar el reporte de sellos (CSV)» y la lista de demorados con «Intento 3 de 6 · El próximo a las 02:10» |

- **Paquete** (aditivo, para la app móvil):
  - Tipos `TipoSorteo`, `SorteoAleatorio`, `DiaSorteo` y `SelloBoletos`, y la función `tiposPermitidos`.
  - Campos opcionales: `ReglasRifa.sorteoAleatorio`, `Rifa.tipoSorteo`, `BorradorRifa.tipoSorteo` y `BorradorRifa.horaSorteo`.
  - Métodos `obtenerDiaSorteo`, `pedirReprogramacion`, `obtenerSello`, `reporteSellos` y `avisarSorteoAleatorio`.
  - En `@clover/datos-rifadores/ejemplo`: `RIFA_TRACER`, `DIA_SORTEO_*`, `SELLO_MOTO` y `SELLO_MOTO_DEMORADOS`.
  - Con la API, el módulo del backend aún no existe: el día del sorteo y el sello salen del ejemplo solo para el rifador sembrado. Se conectan cuando aparezcan en `docs/api/CAMBIOS.md`.
- **Comparación con las mesas:** `capturas/transparencia/<mesa>-par.png`, con la captura a 390 al lado de la mesa, más `<mesa>-1440.png` (9 mesas). Diferencias a propósito:
  - TR1b elige la fecha en el calendario de R9, no en un campo de texto;
  - «la ganadora» dice «quien ganó», porque los datos no traen el género;
  - no se dibujan los recuadros «Variante»;
  - «Ver la transmisión» va deshabilitado hasta que empiece;
  - en celular se agregó «Volver a la rifa».
- **De paso:** crear rifa no tenía versión de celular. A 375 px la página se desbordaba hasta 589 px por el formulario de 640 a 696 px y las acciones de la cabecera. Ahora es fluida en los siete pasos (`app.css`, «Crear rifa en celular»).

## Componentes locales (no hay `@clover/ui-web` listo)

`docs-ui/SISTEMA-codigo.md` marca todos los componentes de `@clover/ui-web` como «pendiente». La app usa el marcado `cl-*` del sistema (copia de `diseno/clover/clover.css` en `src/estilos/clover.css`) y la hoja web del diseño (`src/estilos/web.css`, clases `w-` y `w4-`–`w7-`), y estos componentes propios en `src/locales/`:

- Comunes: `marcos.tsx` (`MarcoEscritorio`, `MenuLateral`, `Riel`, `CabeceraMovil`, `InvitacionApp`, `MarcoEntrada`), `dialogo.tsx` (`Dialogo`, `PanelDerecho`, foco atrapado y Escape), `icono.tsx`, `estados.tsx` (`Cargando`, `ErrorCarga`, `Vacio`), `variante.ts`, `panel-asistente.tsx`.
- Flujo 4 (`f4/`): marca y pasos del alta, carga de archivos local, cuenta regresiva, una pantalla por archivo.
- Flujo 5 (`f5/`): plantilla de pasos con simulador, `Simulador` y `PanelCalculo`, `Calendario` navegable con teclado, línea de tiempo de R13.
- Flujo 6 (`f6/`): `MapaNumeros` por bloques y tramos con buscador, piezas para compartir.
- Flujo 7 (`f7/`, `f7m/`): conversación del asistente, diálogos antes/después, bandeja, compositor, burbujas con fragmentos ocultos, canal, grupos, preguntas.

Cuando `@clover/ui-web` esté listo, los candidatos a reemplazar son `Icono`, `Boton`, `Dialogo`, `Progreso`, `Burbuja`, `AvisoBloqueo`, `Calendario`, `Simulador` y `MapaNumeros`.

## Brechas con la API

En `BRECHAS-api.md`, con lo resuelto tachado. **Van a la API 31 operaciones.** Siguen con datos de ejemplo, solo para el rifador sembrado:
- videos;
- mensajes, grupos y preguntas;
- asistente y respuestas automáticas;
- entrega del premio (R16);
- casos de soporte.

Faltan además en el contrato:
- la entrega del premio;
- el panel del comprador;
- el soporte;
- la lista de bancos;
- la selfie desde el celular;
- confirmar que la verificación de identidad acepta referencias `ARC-…`.

## Segunda ronda de la API (01/12/2026)

Leí `docs/api/CAMBIOS.md` («Transversales» y «Rifador (R2–R19)») y `docs/api/ERRORES.md`, y regeneré los tipos (`npm run contrato`: 226 esquemas, 128 operaciones).

| Qué | Cómo quedó |
| --- | --- |
| Categorías | Una sola lista desde `GET /categorias/catalogo`; R7 quitó la suya y muestra las 11 («Viajes · por validar») |
| Archivos | Fotos y video (R7), evidencias (R10), póliza propia (R11), certificado de Cámara (R2) y certificación bancaria (R5) se suben con `POST /archivos` y se envían por su referencia. Antes de subir se revisan en el navegador con los mismos mensajes de la API; los rechazos de la API (415, 413, 422) se muestran con su mensaje bajo el campo |
| Descartar | «Empezar otra rifa» hace `DELETE /rifador/rifas/{codigo}`; si la API no deja, se ve su mensaje y el borrador sigue |
| R14 | Ventas de hoy por rifa, compradores distintos, 7 días, ventas recientes reales (con estado vacío) y `enlace`; las horas «Actualizado» usan el reloj real |
| R15 | Nombre completo y ciudad del ganador («Ciudad por confirmar» si no viene), «Verificando identidad» con «Coordinar la entrega» deshabilitado, hora de publicación, cierre de ventas y línea del ganador desde la API |
| R17 | Línea del desembolso (el paso actual «en curso», sin fecha), texto de doble aprobación y cuenta de destino («Banco Ejemplo · Ahorros terminada en 0112 · titular») |
| R18 | Historial (`ganadorTexto`, boletos de 5 cifras, nunca «N.º -1») y documentos con estado, detalle, vencimiento y grupo |
| R19 | Perfil público: descripción y ciudad por `PATCH`, el nombre es de solo lectura, seguidores «—», rechazo de teléfonos bajo el campo |
| Fechas | El paquete ya no convierte a Bogotá: lee `-05:00` tal cual. R4 muestra la fecha límite de la API (`respuesta_estimada`) en lugar de sumar días |
| Contadores en `null` | Mensajes y preguntas en el menú, la franja y la barra de pestañas se ven «—» (con nombre accesible «Mensajes sin leer: sin dato»); R6 no muestra la tarea |

**Recorrido en vivo de lo nuevo.** La web corrió en modo API en el puerto 3112, con el token de cada cuenta de prueba. Capturas en `capturas/vivo2/` (14):
- `R6-1440-contadores`: «—» en mensajes y preguntas.
- `R6-390-pestanas`.
- `R14-1440-ventas`: 645 vendidos, 5 hoy, recientes y enlace.
- `R7-1440-categorias`: las 11.
- `R15-1440-ganador`: Compradora De Prueba, «Ciudad por confirmar», «Verificando identidad», 08/01/2027 · 23:40.
- `R17-1440-linea`: $ 44.010.514, cuenta terminada en 0112, doble aprobación.
- `R18-1440-historial` y `R18-1440-semilla`.
- `R19-1440-perfil` y `R19-1440-semilla`.
- `R5-1440-archivo-rechazado`: un `.pdf` que no es PDF pasa la revisión del navegador y la API lo rechaza con «Este archivo no es JPG, PDF o PNG. Sube un archivo JPG, PDF o PNG.».
- `R7-1440-descartar-dialogo` y `R7-1440-descartar`: el borrador RF-00249 desaparece de la API.
- `R4-1440-plazo-api`: cuenta nueva en revisión manual, enviada el martes 01/12 → «03/12/2026 · 18:00».

Lo que no respondió como dice `CAMBIOS.md` está al final de `BRECHAS-api.md`:
- la cuenta sembrada tiene `rifas_realizadas: 12` y su historial vacío;
- `puede_reintentar: false` durante la revisión manual.

Lo demás responde como dice el documento.

## Recorrido en vivo contra la API (01/12/2026)

Con la API de ensayo en `127.0.0.1:8000` (código final del backend, 74 de 74 operaciones) y la web en modo API (`NEXT_PUBLIC_CLOVER_DATOS=api`, puerto 3112), con datos propios —sin vaciar ni resembrar la base—. Capturas en `capturas/vivo/` (25, a 1440 y a 390).

| Paso | Cómo | Resultado |
| --- | --- | --- |
| R2 Registro | En la web, cuenta nueva `rifador.rweb.0112@ejemplo.com`, persona natural «Paula Andrea Prueba Web»; código leído de `/ensayo/buzon` | Sesión y `POST /rifador/registro` con los datos de la persona |
| R3–R4 Verificación | En la web, `?verificacion=rechazada`, luego corrección con `revision_manual`, luego aprobación desde el panel (`POST /admin/verificaciones/{id}/decision`) | Las tres salidas de R4 con los textos de la API (rechazada con su motivo, en revisión manual con plazo, aprobada) |
| R5 Banco | En la web | Cuenta guardada; termina en 0112 en R17 |
| R6 Inicio | En la web, a 1440 y 390 | Saludo, ventas de hoy, cupo «Te quedan 2 rifas en diciembre» y luego «Ya creaste 2…» desde la API |
| R7–R12 Crear rifa | En la web: RF-00202 (Moto Honda XR190L 2027, 1.000 × $ 80.000, sorteo 08/01/2027) y RF-00203 (Carro Renault Duster 2027, **100.000** × $ 2.000, «por validar», sorteo 15/01/2027) | Premio, números, sorteo, tres evidencias, póliza aliada, pago previo con la pasarela simulada (comprobantes DER-…) y envío a revisión |
| Simulador | R8 en pantalla contra `POST /simulaciones` | Igual al peso en los dos tamaños (ver `BRECHAS-api.md`) |
| A4–A5 | Panel por API (`ensayo_api.py aprobar`) | Aprobadas y radicadas (Res. 0000 de 2026), también la de 100.000 |
| R13 | En la web | En revisión → Autorizada → «Publicar rifa» |
| R14 Panel | En la web, a 1440 y 390; compras de una compradora de prueba por API (25 boletos en RF-00202, 7 en RF-00203) | Conteos, recaudo, mapa por bloques; en 100.000, bloques de 1.000, tramos y búsqueda («N.º 35427 · Vendido») |
| A6 Sorteo | Panel por API (`ensayo_api.py sortear`): cierre, captura en dos fuentes, confirmación; el reloj de ensayo se adelantó y se devolvió a la hora real al terminar | RF-00202: premio mayor 5427 → N.º 0427. RF-00203: número 5427, serie 123 → N.º 35427 (la misma regla del paquete) |
| R15 | En la web, a 1440 y 390 | Premio mayor, serie, cómo sale el ganador y el ganador en verde |
| R17 | En la web, a 1440 y 390 | Desembolsos $ 19.102.000 y $ 44.010.514, iguales a `calcularEscenario` del paquete |

Lo que se rompió en el recorrido y quedó corregido (app y paquete): el registro no mandaba los datos de la persona; R3 no tenía cómo elegir la salida del proveedor simulado ni terminar la selfie sin cámara (en ensayo se simula el celular y se dice en pantalla); R5 no tenía bancos para elegir; R6 y el menú mostraban mensajes, preguntas y videos de Motos del Valle a otra cuenta (ahora el ejemplo solo se muestra al rifador sembrado); R9 calculaba las fechas desde el 10/11/2026 de la escena (ahora desde el «hoy» del servidor); R10 no enviaba las evidencias ni el serial (`vin`, `numero_motor`); R13 leía el hito `en_revision` como una corrección; R7, R10 y R12 decían «Motos del Valle S.A.S.» fijo; R12 desbordaba con números de 5 cifras; R14 atribuía a cada rifa las ventas de hoy de todas; R15 mostraba la cédula y las horas de la escena; R17 no mostraba la cuenta y marcaba la entrega como hecha; R15 y R17 se rompían a 390.

## Comprobaciones (salida real, 01/12/2026)

| Qué | Resultado |
| --- | --- |
| Tipos de la app (`tsc --noEmit`) | 0 errores |
| Lint de la app (`eslint .`) | 0 problemas (las carpetas de compilación `.next-*` quedan fuera) |
| Pruebas de la app (Vitest + Testing Library, por flujo) | 97 de 97 pasan: alta e inicio 21, crear rifa 25, vender y cerrar 21, perfil/videos/asistente 13, mensajes 8, marco 9. Las nuevas cubren: categorías desde el repositorio, subidas con referencia y rechazos con el mensaje de la API, descartar con error, R15 con `ganadorEntrega`, R17 con cuenta de destino y paso actual, historial sin «N.º -1», documentos con estado, R19 con seguidores «—», plazo de R4 de la API y contadores «—» |
| Navegación por anchos (`npm run prueba:navegacion`, con la app en 3102) | `/inicio`, `/crear/numeros` y `/rifas/RF-00142` a 360, 600, 768, 820, 1024, 1280 y 1440: «Navegación visible y utilizable en 21 combinaciones.» Falla si en algún ancho no hay al menos 4 enlaces visibles y sin nada encima, si el botón de menú no abre/cierra, si Escape no devuelve el foco, si no recuerda el menú contraído o si el contenido queda debajo de la barra de pestañas |
| Anchos (`npm run prueba:anchos`, con la app en 3102) | 30 vistas de las 28 pantallas a 1280, 1440, 1600 y 1920, con el menú abierto y contraído (el alta, sin menú). Mide el contenido dentro del área al lado del menú y falla si queda una banda vacía a la derecha mayor que el margen izquierdo (contenido pegado a la izquierda) salvo que esté centrado, si el contenido pasa de 1600 px o si se sale del área. Primera pasada: **88 fallas**. Al cerrar: «El contenido ocupa su área en todas las combinaciones.» (220 de 220). Con el cambio, `prueba:navegacion` sigue en 21 de 21 y `prueba:cabeceras` en 100 de 100 |
| Cabeceras y barras de acción (`npm run prueba:cabeceras`) | 25 pantallas a 768, 820, 1024 y 1280: «Sin problemas en 100 combinaciones.» (la primera pasada encontró 10 desbordes a lo ancho en las pantallas del flujo 6; la franja de cifras ahora baja de línea) |
| Paquete `datos-rifadores`: tipos, lint y pruebas | 0 errores · 0 problemas · 75 pasan (12 más solo corren con la API en vivo) |
| Paquete contra la API en vivo (`CLOVER_API_VIVA=http://127.0.0.1:8000`, `src/api`) | 42 de 42 pasan. Incluye las cuatro comparaciones del simulador y 8 de la segunda ronda: toda fecha `-05:00` y `charset=utf-8` en 12 rutas; categorías; ventas, recientes y enlace; ganador y línea del desembolso; historial, documentos y perfil público con contadores `null`; editar el perfil y rechazo de teléfonos; subir un PNG (y borrarlo), rechazo por tipo y por tamaño; crear y descartar un borrador |
| Compilación de producción (`next build`, modo API) | Compila (TypeScript en 39,7 s, 26 páginas estáticas) |
| Recorrido en vivo | Ver la sección anterior; 25 capturas en `capturas/vivo/` |
| Capturas contra el diseño | Cada agente comparó sus mesas; al cerrar repetí una muestra de 12 (las cinco de 390 y siete de 1440): disposición igual, verde máximo 0,4 % |

Pruebas que piden el encargo: las cuentas del simulador en pantalla (R8 muestra $ 18.240.000, $ 59.440.000 y $ 35.408.000; a $ 90.000 sale el aviso del 40 % y «Siguiente» queda deshabilitado), el ocultamiento en el chat («Llámame al 3001234567» queda «••••» con su aviso) y la liquidación (R17 muestra $ 71.672.000, igual a la cuenta del paquete).

## Lo que falta o no pude comprobar

- **R14 por día:** `ultimosDias` llega de la API, pero el diseño de R14 no tiene gráfico por día; no se dibuja.
- **Subidas sin porcentaje:** `POST /archivos` responde al final; se ve «Subiendo…» sin avance (pesa en videos de hasta 100 MB).
- **Identidad (R3):** las fotos de la cédula y la selfie siguen yendo como nombres de archivo; `CAMBIOS.md` no dice que la verificación valide referencias `ARC-…`.
- **Póliza propia:** el selector sigue pidiendo PDF (como el diseño) aunque la API acepta también JPG y PNG; aseguradora y vigencia no se guardan en el borrador.
- **Videos, mensajes, grupos, preguntas, asistente y respuestas automáticas** no se recorrieron en vivo: no están en esta entrega del backend y siguen con datos de ejemplo (solo para el rifador sembrado; una cuenta nueva los ve vacíos).
- **Componentes de `@clover/ui-web`:** no hay ninguno listo; todo es marcado `cl-*` y componentes locales (lista arriba).
- **Datos que el repositorio no tiene** y que las pantallas toman del diseño o dejan sin mostrar: mapa al cierre (R15), lecturas por novedad y miembros del grupo (R24, R25), texto y hora de envío de un video (R21), foto y nombre en revisión del perfil (R19), «pasadas a ti» de las respuestas automáticas (R28), ids de reporte, relación caso–rifa (R18), horas de la escena (09:41 y las de R15–R17).
- **Botones sin destino** (deshabilitados o sin archivo): «Ver perfil» del comprador, adjuntar en el chat, descargas de piezas, PDF y acta, «Cancelar envío» de un video, «Elegir entre tus seguidores».
- **Cámara y notificaciones:** el flujo de permiso está hecho (pedido tras un clic y estado negado dibujado), pero el panel del navegador de esta sesión bloquea la cámara: solo se vio el estado negado.
- **Anchos intermedios y anchos** (768–1279 y desde 1600): sin mesa del diseño para comparar. Se revisan con `herramientas/cabeceras.mjs` (desbordes y cortes), `herramientas/navegacion.mjs` y `herramientas/anchos.mjs` (uso del área). La composición del contenido a esos anchos no se comparó contra una referencia. `anchos.mjs` no ve un formulario pegado a la izquierda dentro de una columna del medio si a la derecha hay otra columna (crear rifa); eso lo revisé en capturas.
- **Hora de «Guardado» en crear rifa:** ahora usa el reloj real; la fecha sigue siendo la del ejemplo (30/11/2026).

## Decisiones propias

1. El repositorio vive en el navegador (un proveedor de React) para que el chat, el borrador y las subidas tengan eco local; la API se llama por un proxy de Next (`/api-clover`) para no depender de CORS.
2. La fuente de API está en el paquete, no en la app, porque la app móvil de rifadores la usa igual (`crearRepositorioApi({ baseUrl })`).
3. En ensayo la app entra sola como el rifador sembrado para poder recorrerla contra la API; fuera de ensayo no lo hace.
4. Cada mesa se ve con `?estado=<sufijo>`; sin parámetro, la ruta muestra el estado real del repositorio.
5. El tamaño «por validar» no se muestra fuera de ensayo (lo más sobrio); en ensayo aparece con su nota.
7. `herramientas/ensayo_api.py` hace por API lo que la web del rifador no tiene (panel y compradora de prueba): `codigo`, `verificar`, `aprobar`, `comprar`, `sortear` (mueve el reloj de ensayo compartido y lo devuelve a la hora real al terminar, pase lo que pase) y `simular`. Usa las cuentas de administración de la semilla.
6. `herramientas/captura.py` + `cdp.mjs` capturan con Edge por CDP al tamaño exacto de la mesa y esperan a que React hidrate; dejan `capturas/<MESA>-par.png` (diseño a la izquierda, app a la derecha). `capturas/` y `.next-api/` no van al repositorio.
