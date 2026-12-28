# Rifadores web · brechas con la API

Fecha: 25/12/2026, **tercera ronda**. Contrato leído: `docs/api/openapi.json` (593 operaciones, 450 esquemas). Reemplaza la revisión del 01/12/2026: casi todo lo que faltaba entonces ya existe. Vale también para la app móvil, que usa el mismo paquete.

## Cómo está conectado

- Todo vive en `packages/datos-rifadores/src/api/`: `repositorio-api.ts` (rifas y cuenta), `premios.ts` (combos y respaldo), `cierre.ts` (sorteo, entrega, desembolso y descargas), `servicios.ts` (la segunda tanda) y `social.ts` (mensajes, canal, grupos, preguntas, asistente, soporte y videos). Los tipos salen del contrato con `npm run contrato -w @clover/datos-rifadores`.
- `repo.origen` dice de dónde salen los datos. En `api`, una pantalla nunca muestra datos del ejemplo: si no hay ruta, queda vacía o dice que no está disponible.
- El envío depende de `nivel_garantias`: `verificada` usa `POST …/envio` (sin pago) y `cinco_garantias` usa `POST …/pago-previo`. El nivel llega a las pantallas en `rifa.nivelGarantias` y `reglas.nivelGarantias`.
- Pruebas en vivo: `CLOVER_API_VIVA=http://127.0.0.1:<puerto>` y, para las que necesitan una rifa liquidada, `CLOVER_API_VIVA_CUENTA=correo,RF-…`.

## Ya está en la web y falta en el móvil

La web ofrece y tiene conectados: el código para guardar la cuenta bancaria (R5), la firma del respaldo con póliza propia o un tope mayor (R12, R13 y `/rifas/…/respaldo`), la compra mínima (R8, R12 y panel), el lugar de venta (`/crear/donde`), los combos (de R7 a R17) y la revisión del registro (`POST /rifador/registro/validacion`, R2). Los métodos son del paquete, así que el móvil solo tiene que usarlos. En el móvil **siguen bloqueando** el alta (sin código, 422 `CODIGO_REQUERIDO`) y la publicación de una «Verificada por Clover» (sin firma, 409 `RESPALDO_SIN_FIRMAR`).

## Conectado en la segunda tanda (25/12/2026): cuenta, regalos, mensajes y asistente

Los contratos viven en `packages/datos-rifadores/src/servicios/`, con una versión en `api/` y otra en `ejemplo/`. Son del paquete: el móvil solo tiene que usarlos.

| Qué | Dónde se ve en la web |
| --- | --- |
| Avisos y sus preferencias (`avisos.ts`) | La campana y Perfil → Notificaciones |
| Regalos y su comprobación pública (`regalos.ts`) | `/rifas/…/regalos` y el verificador |
| Respaldo después de publicar (`respaldo.ts`) | `/rifas/…/respaldo` |
| Idioma, país y textos legales (`internacional.ts`) | Perfil → Idioma y país; los textos pendientes se piden al publicar y al registrar la cuenta |
| Videollamada, ficha del comprador, silenciar, archivar, borrar una novedad, grupos, ocultar una pregunta y casos de Soporte (`atencion.ts`) | R3, R4, R18 y R22 a R26 |
| Conversaciones, acciones propuestas, deshacer y pausa del asistente (`asistente.ts`) | `/asistente` y su panel |
| Revisión previa de un video (`videos.ts`) | R20 |
| Registro de todas las rifas y reportar una respuesta (`automaticas.ts`) | R28 |
| Mensajes al instante (`en-vivo.ts`): `/mensajes/eventos` y, si algo retiene el flujo, `/mensajes/novedades` cada 10 s | R22, R23 y el chat de un grupo |

Probado **en vivo** el 25/12/2026, con clics en el navegador contra una API y una base propias: regalo completo, respaldo, pagos y extracto, cambio de cuenta, idioma y textos legales, mensajes, novedades, preguntas, grupo con solicitud, Soporte, asistente, video y respuestas automáticas. Sin probar en vivo: la videollamada de R3 y lo que dependa de una pasarela o de un correo de verdad.

- `/api-clover/mensajes/eventos` tiene su propia ruta en la web (`src/app/api-clover/mensajes/eventos/route.ts`): el proxy de Next comprime la respuesta y retenía los eventos.
- Los casos de Soporte no llegan por `/mensajes/eventos`: con el caso abierto se vuelve a leer cada 20 s. Lo mismo hace un regalo cada 30 s mientras se espera a quien ganó.
- De un cuadro del video elegido como portada, la web manda la imagen (`portada_ref`): con solo `portada_segundo` el servidor no guarda portada (`url_portada: null`).

Lo que se dejó por fuera a propósito:

- `/mensajes/solicitudes…` es de la app de compradores: no hay tablero para quien rifa.
- `/rifador/videos/reglas`: los límites los valida el servidor al enviar; las reglas que se leen en la web son las del diseño.
- `/asistente/mensajes/{id}/valoracion` y `/reporte`: sin tablero.
- **Pagos** (`/pagos`) se arma con la liquidación de cada rifa. Una ruta que ya la sume (`GET /rifador/pagos`) evitaría una consulta por rifa.
- Los subtítulos de un video se copian: no hay ruta para ponerlos.
- El respaldo «En uso» no trae fecha límite.

## No hay ruta, o la ruta no recibe el dato

- Entregas a tiempo y reclamos resueltos del rifador (R18 muestra «sin dato»).
- `avisarSorteoAleatorio`: avisar cuando el sorteo con número aleatorio esté disponible.
- Respuesta sugerida por el asistente para una pregunta pública.
- PDF del acta de entrega para el rifador.
- Ciudad del comprador en `ventas/recientes`.
- Selfie desde el celular con código QR (R3).
- **Compra mínima con la rifa en venta:** no hay ruta para bajarla o quitarla. Con la API, la fila del panel solo la muestra.
- **Panel (R14):** qué premio del combo atrae más. Las compras y las ventas por departamento ya llegan (28/12/2026); un departamento solo se nombra desde 3 compradores, para no delatar dónde está nadie.
- **Video de un combo (R20):** qué premios se ven en el video y marcarlos a mano. Con la API, el video se envía sin ese paso.
- **«Avísame cuando se pueda»** vender en otros países: con la API el botón no sale.
- **Entrega atrasada de un combo:** no dice si quien ganó ya pidió que responda la aseguradora, ni las fechas de ese proceso.
- **Papeles de la vivienda ya subidos:** no hay enlace para verlos; la pantalla ofrece «Cambiar» y no «Ver».
- **Desembolso con dos aprobaciones:** la hora de la primera solo se conoce si viene en la nota de la línea.
- **R11, tercera opción:** el servidor ya acepta `modo: "respaldo"` en `PUT …/poliza` y en `/simulaciones`; el dominio del paquete todavía no la tiene.

## Lo que la API responde distinto de lo esperado (probado el 25/12/2026)

1. **Identidad de quien ganó.** `GET …/sorteo` siempre da `verificacion_identidad: "pendiente"`, aun con la entrega validada (`sorteos/servicio.py`, `_ganador_entrega`). El paquete lo cruza con `GET …/entrega`, que solo da `nombre_completo` cuando ya se verificó.
2. **`POST /grupos`** responde 403 `MAYOR_DE_EDAD_REQUERIDO` a un rifador recién registrado que ya declaró la mayoría de edad en `POST /rifador/registro`. Con las cuentas de la semilla sí crea el grupo (201).
3. **`PUT …/modo-premio`** devuelve `nombre: "Combo: combo"` y `suma_texto: "1 premios por $ 2.600.000"`.
4. **El asistente** contesta «No tengo ese dato…» a «¿Cuánto debe valer el premio?».
5. **La bandeja** no dice qué conversación está bloqueada: el paquete lo cruza con `GET /cuenta/bloqueos`.
6. **Mensajes sin leer.** Resuelto: `GET /rifador/inicio` ya trae `mensajes_sin_leer`.
7. **Registro de automáticas.** Resuelto: el registro trae `conversacion_codigo` y el paquete lo usa sin cruzar la bandeja.
8. **Fecha de un regalo programado.** `GET /rifador/regalos/{codigo}` no dice cuándo se creó: «Se programó» sale sin fecha. Y `PUT /rifador/regalos/{codigo}/fecha` cambia la fecha pero no el nombre por defecto («Regalo del 05/01» para el 07/01).
9. **Código errado al cambiar la cuenta.** `PUT /rifador/cuenta-bancaria` con un código equivocado → 400 `{"error":{"codigo":"CODIGO_INCORRECTO",…,"detalles":{"intentos_restantes":1}}}` y dice «Te quedan 1 intento.»: falta el singular.
10. **`GET /mensajes/eventos`** debería responder `Cache-Control: no-cache, no-transform`, para que ningún proxy lo comprima.
11. **Extracto y Pagos.** Resuelto: la web lee `GET /rifador/extracto` y muestra los mismos nombres y cifras que el PDF y el Excel.
12. **Plazo de un caso de Soporte.** Para `SP-0002`, `GET /admin/casos` da `vence_en: 2026-12-29` y `GET /rifador/soporte/SP-0002` da el 19/01/2027 en `respuesta_antes_de`. El equipo y el rifador ven plazos distintos.

## Descargas

Con la API, los PDF y las hojas de cálculo son los del servidor. Con el ejemplo, los arma el navegador. En el móvil no hay librería para guardar archivos: la app dice que se descargan desde el navegador.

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

## Por retomar

**Recorrido de entrega a pago (25/12/2026, base `clover_con_rif`):** hecho con clics, a 1440, 768 y 390. El detalle está en `ENTREGA.md`. Falta:

- **Segundo sorteo** de una rifa en «Ganador no vendido»: la pantalla dice que se sortea de nuevo; no se jugó el segundo intento.
- **Liquidación de una entrega atrasada:** se recorrió hasta «Clover validó el acta».
- **Sin ver en vivo, solo con pruebas:** el panel que se actualiza solo cuando la rifa se sortea, el botón «Compartir» de la cabecera del canal y el mensaje del servidor cuando la fecha propuesta no sirve.
- **Tanda de cuenta y mensajes:** guion de video, pausa del asistente, retirar un video ya publicado, grabar con la cámara y la videollamada de R3.
- Lo que dependa de una pasarela, un banco o un correo de verdad.
- **Idiomas:** de los textos nuevos de entrega y pagos solo «Ganador no vendido» está en inglés y portugués.

### Fallos y faltantes del servidor

Resueltos el 25/12/2026 (ver `docs/api/CAMBIOS.md`): cuenta con pago devuelto, mensaje de la fecha tardía, siguiente sorteo, acta de una persona natural, nombre del extracto y textos en género neutro. En producción las conexiones inactivas ya quedan abiertas (`piloto/arranque.py`); en local, correr uvicorn con `--timeout-keep-alive 75`.

Queda:

1. **Contacto de quien ganó.** `GET …/sorteo` y `GET …/entrega` no traen su conversación, teléfono ni correo, y `ciudad` llega en `null`. La web busca el chat por el número del boleto y dice «Ciudad por confirmar».
