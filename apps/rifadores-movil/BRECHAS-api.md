# Brechas con la API · app móvil de rifadores

Fecha: 26/12/2026. Solo lo vigente. Cubre toda la app, recorrida contra el servidor real.

Con `EXPO_PUBLIC_DATOS=api` una pantalla nunca muestra datos del ejemplo: si falta el dato, la fila no sale.

## Decidido el 26/12/2026

- **Un solo plazo de entrega.** Los 30 días (90 en vivienda) corren desde que Clover verifica a quien ganó. Lo dicen igual el compromiso, el reglamento y las apps. El texto legal sigue siendo borrador: falta el abogado.
- **IMEI.** Se revisan las 15 cifras y la de control (422 `IMEI_INVALIDO`). El número de serie de otros premios es libre: cada marca usa el suyo.
- **Documento de quien entrega.** Sale en el acta cuando entrega el mismo rifador. Si entrega otra persona, Clover no tiene su documento y lo dice.

## No hay ruta

- Avisar cuando se pueda sortear con número aleatorio.
- Avisar cuando Clover llegue a otro país.
- Renovar un documento ya aceptado, y bajar la póliza, la resolución o los documentos de la empresa.
- Sugerir la respuesta de una pregunta pública.
- Poner subtítulos a un video (la app deja copiarlos) y marcar qué premios de un combo salen en él.

## La ruta no trae el dato

| Qué falta | Dónde | Qué hace la app |
| --- | --- | --- |
| Cuántas compras, ventas por departamento y qué premio atrae más | Resumen de ventas | No muestra esas cifras |
| Foto del premio | Rifa propia | Muestra el dibujo de la categoría |
| Alias de quien compró un número | Número vendido | Dice «Vendido», sin alias |
| Cuáles son las dos fuentes del resultado y cuál ya está | Resultado | Dice «Primera fuente» y «Segunda fuente» |
| Si quien ganó ya confirmó su boleto | Sorteo | No muestra ese paso |
| En qué etapa va la revisión de un video | Subir video | Dice «En revisión», sin los tres pasos |
| Quién preguntó | Registro de respuestas automáticas | Muestra la pregunta sin alias |
| Que hay un bloqueo | `GET /conversaciones/{id}` | Lo deduce del 404 `PERFIL_NO_DISPONIBLE` de la ficha |
| Entregas a tiempo y reclamos resueltos | Perfil público | No muestra esas cifras |

## Conviene saberlo

- `rifas_activas` del inicio trae rifas que ya no están en venta: la app las separa por estado.
- Una rifa aprobada con la póliza todavía en revisión sale en Inicio como «Publica tu rifa»; al abrirla se ve qué falta.
- El acta se abre el día de la cita (409 `ACTA_ANTES_DE_TIEMPO`). El código de quien ganó sirve una vez para todo el combo y no se pide al corregir.
- Quien ganó puede proponer otra fecha y otra hora, pero no otro lugar.
- La nota «El porcentaje es de ejemplo…», «Res. 0000» y «NIT 900.000.000-0» vienen del servidor y su semilla.
- Es normal ver 404 `ENTREGA_NO_ENCONTRADA`, `LIQUIDACION_NO_ENCONTRADA` y `DESEMBOLSO_NO_ENCONTRADO`, y 409 `RESPALDO_NO_APLICA`: la pantalla pregunta antes de que exista.

## Fallos vistos en cuenta y comunidad

- `POST /asistente/conversaciones/{id}/mensajes`: el guion de una rifa sin fecha dice «El sorteo es el la fecha del sorteo»; la descripción sugerida puede terminar en doble punto («S.A.S..»).
- El asistente dice «Es una regla legal» al hablar del mínimo del premio. Conviene que lo revise el abogado.
- La revisión de un texto pide que vaya entre comillas y, si dice «quedan pocos», no revisa si promete ganar.
- Las respuestas automáticas apartan un mensaje por «pago por fuera de Clover» aunque solo traiga un enlace.
- Un video con solo `portada_segundo` queda sin portada: hay que mandar la imagen.
- `POST /grupos` responde 403 `MAYOR_DE_EDAD_REQUERIDO` a quien se acaba de registrar. Con las cuentas sembradas funciona.
- `GET /rifador/historial` sale vacío aunque el perfil cuente 12 rifas realizadas.
- `GET /rifador/regalos/{codigo}` trae `programado_en`, pero el paquete todavía no lo pasa.

## Conviene saberlo en cuenta y comunidad

- Los avisos nombran la conversación por su `id` y el resto de rutas por su `codigo`. La app acepta los dos; la web de rifadores todavía no.
- La respuesta de Soporte no llega por `/mensajes/eventos`: se ve en Avisos y al abrir el caso.
- El número al azar de un regalo puede tardar cerca de minuto y medio.
- «Lectura simulada» en la factura y los subtítulos de ejemplo son del proveedor local del asistente.
