# Rifadores web · brechas con la API

Fecha: 01/12/2026, **segunda ronda**. Contrato leído: `docs/api/openapi.json` (128 operaciones, 226 esquemas), `docs/api/CAMBIOS.md` («Transversales» y «Rifador (R2–R19)») y `docs/api/ERRORES.md`. Para la sesión del backend: aquí está lo que las pantallas del rifador (R1 a R28) todavía necesitan y el contrato no ofrece, y lo que se probó en vivo contra la API de `127.0.0.1:8000`.

## Cómo está conectado

- La implementación vive en `packages/datos-rifadores/src/api/` (la usan esta web y la app móvil de rifadores). Los tipos salen del contrato con `npm run contrato -w @clover/datos-rifadores` → `src/api/contrato.ts` (generado el 01/12/2026, 226 esquemas y 128 operaciones; no se edita a mano).
- La web llama a la API por un proxy del mismo origen (`/api-clover/*` → `CLOVER_API_INTERNA`, por defecto `http://127.0.0.1:8000`). Se activa con `NEXT_PUBLIC_CLOVER_DATOS=api`.
- En ensayo, si no hay sesión, entra sola como el rifador sembrado (`andres.gomez@ejemplo.com`, configurable con `NEXT_PUBLIC_CLOVER_CORREO_ENSAYO`) leyendo el código de `GET /ensayo/buzon`.
- **Van a la API (31 operaciones):** las 24 de la primera ronda más `obtenerCategorias` (`GET /categorias/catalogo`), `subirArchivo` (`POST /archivos`), `descartarBorrador` (`DELETE /rifador/rifas/{codigo}`), `listarHistorial` (`GET /rifador/historial`), `listarDocumentos` (`GET /rifador/documentos`) y `actualizarPerfil` (`PATCH /rifador/perfil-publico`); y `obtenerVentas` / `listarVentasRecientes` pasaron a `GET /rifador/rifas/{codigo}/ventas` y `…/ventas/recientes`.
- **Siguen con datos de ejemplo**, solo para el rifador sembrado (a otra cuenta se le muestran vacíos): videos (R20, R21), mensajes, canal y grupos (R22–R25), preguntas (R26), asistente (R27), respuestas automáticas (R28), entrega del premio (R16) y casos de soporte (R18).
- Pruebas: `packages/datos-rifadores/src/api/repositorio-api.test.ts`, con respuestas grabadas (`__fixtures__/`, las de la segunda ronda del 01/12/2026) y, con `CLOVER_API_VIVA=http://127.0.0.1:8000`, contra la API en vivo (12 de la segunda ronda; ver ENTREGA.md).

## Lo que la segunda ronda resolvió

| Pantallas | Necesidad | Cómo quedó |
| --- | --- | --- |
| ~~R14~~ | ~~Ventas de hoy por rifa, compradores distintos y boletos por día~~ | `GET …/ventas`: hoy, total, `compradores_distintos`, `por_dia[7]`, reservados. La app ya no reparte las ventas de hoy de todas las rifas |
| ~~R14~~ | ~~Ventas recientes~~ | `GET …/ventas/recientes` (alias, nombre público, números, total, medio, hora). Falta el panel del comprador (ver abajo) |
| ~~R14~~ | ~~Enlace para compartir~~ | `RifaDetalle.enlace` |
| ~~R15~~ | ~~Datos del ganador para coordinar la entrega~~ | `ganador_entrega`: nombre completo, ciudad, verificación de identidad con su texto, línea del ganador, `resultado_publicado_en`, `ventas_cerradas_en` |
| ~~R17~~ | ~~Línea del desembolso, doble aprobación y cuenta de destino~~ | `linea_desembolso[]`, `doble_aprobacion {requerida, umbral, texto}`, `cuenta_destino`. El estado `espera_entrega` se ve como el paso actual «Entrega registrada», sin fecha |
| ~~R17~~ | ~~Umbral de doble aprobación~~ | Parámetro `umbral_doble_aprobacion` y `doble_aprobacion.umbral` |
| ~~R18~~ | ~~Historial y documentos~~ | `GET /rifador/historial` y `GET /rifador/documentos` (con estado, detalle y vencimiento). Falta soporte (abajo) |
| ~~R19~~ | ~~Perfil público y editarlo~~ | `GET`/`PATCH /rifador/perfil-publico` (descripción, ciudad, foto); rechaza teléfonos. `seguidores` llega en `null` y se muestra «—» |
| ~~R7–R12~~ | ~~Descartar un borrador~~ | `DELETE /rifador/rifas/{codigo}`; los 409 llegan con su mensaje |
| ~~R7, R10, R11, R2, R5~~ | ~~Subir archivos~~ | `POST /archivos`: fotos, video, evidencias, póliza propia, certificado de Cámara y certificación bancaria van por su referencia `ARC-…`. Los errores de tipo (415) y tamaño (413) se muestran con el mensaje de la API |
| ~~R6, R22~~ | ~~Contadores de mensajes y preguntas~~ | `mensajes_sin_leer` y `preguntas_sin_responder` en `GET /rifador/inicio`, hoy en `null`: el menú y la barra de pestañas muestran «—» |
| ~~R10~~ | ~~`datos` del serial sin documentar~~ | `EvidenciaEntrada` documenta `datos` por tipo. La web manda `vin` y `numero_motor` |
| ~~R4~~ | ~~Fecha límite de la revisión manual~~ | `respuesta_estimada` con días hábiles y festivos: se muestra tal cual (la web ya no suma días) |
| ~~R7~~ | ~~Lista de categorías~~ | Lista única `GET /categorias/catalogo` (11). La web quitó la suya |
| ~~Todas~~ | ~~Fechas en UTC en algunas respuestas~~ | Todas con `-05:00`: el paquete ya no convierte, las lee tal cual |
| ~~Todas~~ | ~~`Ãºltimas` en `regla_texto`~~ | Corregido (`charset=utf-8`); `GET /tamanos-rifa` da «las 3 últimas cifras…» |

## Lo que todavía falta en el contrato

| Pantallas | Necesidad | Hoy | Propuesta |
| --- | --- | --- | --- |
| R16 | Entrega del premio: datos, acta, declaración juramentada y su validación | No existe | `GET/POST /rifador/rifas/{codigo}/entrega` (con archivos por `POST /archivos`) |
| R14 | Panel del comprador (sus números y compras en esta rifa) | No existe | `GET …/compradores/{alias}` |
| R15 | Hora del aviso al ganador y de la identidad verificada | `notificado_en` e `identidad_verificada_en` llegan en `null` («otra ronda») | Llenarlos cuando exista el aviso y la verificación del ganador |
| R18 | Casos de soporte | No existe | `GET /rifador/soporte` |
| R19 | Seguidores y grupos | `seguidores: null` | Capa social |
| R5 | Lista de bancos para elegir | No existe; `banco` es texto libre | `GET /bancos` (hoy la app ofrece tres marcadores de ejemplo) |
| R3 | Selfie desde el celular (QR «Continúa en tu celular») | No hay ruta para que el celular termine la prueba de vida | Sesión de verificación con código y consulta de estado. En ensayo la web simula que el celular terminó |
| R3 | Fotos de la cédula y selfie por `POST /archivos` | El propósito `identidad` existe, pero `CAMBIOS.md` no dice que `POST /rifador/verificacion` valide referencias `ARC-…`; la web sigue mandando nombres de archivo | Confirmar que la verificación acepta y valida referencias de `identidad` |
| R7 | Progreso de una subida | `POST /archivos` responde al final; la web solo muestra «Subiendo…» | Nada obligatorio; con videos de 100 MB ayudaría un porcentaje (subida por partes) |
| R20, R21 | Videos: subir, listar con métricas, retirar | No está | `/rifador/videos…` |
| R22–R25 | Conversaciones, mensajes con teléfonos y enlaces de pago ocultos, reportar, bloquear, canal, grupos | No está | `/conversaciones…`, `/grupos…` |
| R26 | Preguntas públicas y responderlas | No está | `/rifador/preguntas…` |
| R27, R28 | Asistente y respuestas automáticas | No está | `/asistente…`, `/rifador/rifas/{codigo}/respuestas-automaticas` |
| R7–R12 | Guardar el borrador en una llamada | Cada «Siguiente» hace varias llamadas en serie (premio, números, sorteo, póliza, detalle) | `PATCH` del borrador completo |

## Lo que no responde como dice `CAMBIOS.md` (o no lo dice)

1. **Historial de la cuenta sembrada vacío.** `GET /rifador/historial` de Motos del Valle S.A.S. (`andres.gomez@ejemplo.com`) da `total: 0`, pero su perfil (`GET /rifador/perfil-publico`) dice `rifas_realizadas: 12` y `premios_entregados: 12`. La semilla tiene las cifras sin las rifas. R18 se ve vacío con «12 rifas realizadas» en la ficha. Con la cuenta del recorrido (dos rifas sorteadas) el historial sí responde bien.
2. **`puede_reintentar: false` en revisión manual.** Una verificación recién enviada a revisión manual (`escenario: revision_manual`) responde `puede_reintentar: false`. Tiene sentido mientras se revisa, pero `CAMBIOS.md` lo describe solo para los motivos que bloquean un nuevo intento. La web no lo usa en ese estado.
3. **El resto responde como dice `CAMBIOS.md`:** fechas `-05:00` en las 12 rutas del rifador revisadas (más de 20 fechas, ninguna en `Z`), `charset=utf-8`, categorías (11, Viajes «por validar»), ventas y recientes, `enlace`, `ganador_entrega`, liquidación con línea, doble aprobación y cuenta, historial y documentos, perfil público (rechaza teléfonos), `DELETE` del borrador, `POST /archivos` (201 con referencia; 415 `TIPO_NO_PERMITIDO`, 413 `ARCHIVO_DEMASIADO_GRANDE`, 422 `ARCHIVO_VACIO` y `PROPOSITO_INVALIDO`, con el mensaje de `ERRORES.md`), y la fecha límite de R4 (enviada el martes 01/12 → «03/12/2026 · 18:00», dos días hábiles a la hora límite del parámetro).

## Coljuegos 2025 · lo que la web espera del backend (01/12/2026)

Bloque (a) de `docs/coljuegos/PLAN.md`. La web ya está lista para cada cambio: lee el dato si llega y, mientras no llega, no lo inventa. Al revisar, la API del 8000 no respondía, así que estas filas salen del contrato publicado y de `CAMBIOS.md`.

| Cambio | Qué hace ya la web | Qué falta en la API |
| --- | --- | --- |
| A-01 Cierre un día hábil antes | Lee `sorteo.cierre_ventas_en` de la rifa y del borrador en R9, R12, R13, R14 y R15. La regla se dice con `cierre_ventas_regla`; si no llega, con `cierre_ventas_horas_antes`. Ningún «3 horas» escrito a mano | `cierre_ventas_regla` (y `cierre_ventas_hora`) en `GET /parametros` y el cálculo nuevo de `cierre_ventas_en`. La API de hoy sigue con 3 horas |
| A-06 Sesión única | Con `401 SESION_REEMPLAZADA`, el paquete borra el token, no vuelve a entrar solo y la web muestra «Abriste Clover en otro dispositivo» con «Ingresar de nuevo» | Nada: ya está en `CAMBIOS.md`. No se probó en vivo (la API no respondía) |
| A-13 Solo PDF | Evidencias (R10), póliza propia (R11), certificado de Cámara (R2), certificación bancaria (R5), acta y declaración (R16) aceptan solo PDF y lo dicen antes de subir | `archivos/tipos.py`: hoy la API todavía acepta JPG y PNG en esos propósitos (la web es más estricta) |
| A-16 30 días desde la solicitud | R9 lo dice y suma `diasRevisionEsperados` al primer día del calendario | El parámetro de «tiempo de revisión esperado» (A-16 no le da nombre) y la validación al enviar y al radicar |
| A-21 Gastos de administración y timbre | El simulador (R8) y el resumen (R12) suman las líneas cuando `GET /parametros` trae `gastos_administracion_pb`, y `timbre_pb` con `timbre_umbral_uvt` y `uvt_valor`. Supuesto: siguen a los derechos (se ajustan a lo vendido al cerrar) | Los parámetros, el cálculo en `POST /simulaciones` (para volver a comparar al peso) y los campos en la liquidación (R17) |
| A-10 Estados de la norma | R14 y R15 dicen «No vendido» y «Ganador» después del cierre, traducidos en pantalla | `estado_coljuegos` (A, D, R, V, N, G) en las vistas de números |
| A-20 Ganador no vendido | R15 dice «Próximo a reprogramar» | El trámite `solicitar_reprogramacion` y su estado |
| A-02, A-17, A-18, A-19 Premio y entrega | Plazos de `plazo_reclamo_premio_meses` o `…_dias`, `plazo_entrega_dias` y el de la declaración, sin escribirlos a mano | `plazo_reclamo_premio_meses` (hoy son 30 días), los estados «pendiente por reclamar / prescrito / entregado», el código del ganador y el plazo de 5 días hábiles de la declaración (módulo dinero). Además R16 aún no usa las rutas de entrega del módulo dinero (`/rifador/rifas/{codigo}/entrega…`) |
| A-11, A-26 Datos de la rifa y plan de premios | Nada todavía: pedir fechas de venta y lugar sin poder guardarlos confundiría | Columnas `fecha_inicio_venta`, `fecha_fin_venta`, `lugar_sorteo`, acto administrativo, alcance y `premios_rifa` |
| A-14 Pausa general de ventas | Nada todavía | `ventas_suspendidas` (parámetro o campo de la rifa) y `423 VENTAS_SUSPENDIDAS` |

## Transparencia del sorteo (TR1–TR3) · lo que la web espera del backend

| Necesidad | Hoy | Propuesta |
| --- | --- | --- |
| Tipo de sorteo de la rifa y del borrador (TR1) | No existe (`tipo_sorteo` de A-11, «hoy siempre `loteria`») | `tipo_sorteo` y la hora elegida en el borrador y en `RifaDetalle`; `sorteo_aleatorio {disponible, hora_desde, hora_hasta, redes, costo?}` en `GET /parametros` (sin `costo` mientras no se decida quién paga). «Avisarme cuando esté»: una suscripción |
| Día del sorteo con número aleatorio (TR2) | No existe | `GET /rifador/rifas/{codigo}/dia-sorteo` con la preparación, el enlace público, las redes, la audiencia, los pasos y el resultado (número, número al azar, prueba, ganador); `POST …/reprogramacion {fecha, hora}` (D-22) |
| Sello de los boletos (TR3) | No existe | `GET /rifador/rifas/{codigo}/sello` (sellados, sellando, demorados con su intento y su próximo reintento, último sello, enlace del verificador) y `GET …/sello.csv` |

## Simulador: local contra `POST /simulaciones`

Dan **lo mismo al peso** en los cuatro casos probados (grabados y en vivo) y en el recorrido de la primera ronda. Casos: la moto (pago previo $ 18.240.000; si vende todo te quedan $ 59.440.000; si vende el 60 %, $ 35.408.000), la moto con póliza propia ($ 17.600.000), 100.000 boletos a $ 2.000 con premio de $ 90.000.000 (pago previo $ 45.800.000) y la moto a $ 90.000 (incumple el 40 %, mismo mensaje).

Una diferencia de forma, no de cifras: cuando no se cumple el 40 %, la API devuelve `escenarios: []` y `cuentas_ocultas`; el paquete sí calcula los escenarios. R8 sigue el diseño; si debe ocultarlos como la API, es una decisión de producto pendiente.

## Formas distintas que la app traduce

- **Catálogo de tamaños:** en la API `cifras` son las del número ganador y `ancho_numero` las del boleto; en el paquete `TamanoRifa.cifras` es el ancho del boleto. La regla `{"partes": […]}` se traduce a «últimas cifras» o «serie y número».
- **Estados:** códigos en minúscula (`en_venta`, `aprobada`, `revision_manual`) → los nombres comunes.
- **Línea del desembolso:** la API trae además el paso «Liquidación calculada», que no está en la línea del diseño de R17 (entrega registrada → en revisión → aprobado → transferido); la web no lo muestra.
- **Medio de pago de una venta:** `tarjeta` → «Tarjeta débito o crédito».

## Otros hallazgos

- **CORS:** la web usa el proxy; la app móvil en web (8101/8102) necesitará esos orígenes en `CLOVER_CORS_ORIGENES`.
- **Lentitud (primera ronda):** publicar una rifa de 100.000 boletos tardó más de 20 s; cada «Siguiente» de crear rifa, 5 a 9 s.
