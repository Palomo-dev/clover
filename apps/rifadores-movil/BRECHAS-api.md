# Brechas con la API · app móvil de rifadores

Fecha: 26/12/2026. Solo lo vigente. Cubre crear, vender y cobrar, recorrido contra el servidor real. Lo de cuenta y comunidad (regalos, avisos, idioma, mensajes, videos, asistente) está en `apps/rifadores-web/BRECHAS-api.md`, que vale para las dos apps: usan el mismo paquete.

Con `EXPO_PUBLIC_DATOS=api` una pantalla nunca muestra datos del ejemplo: si falta el dato, la fila no sale.

## Para decidir

1. **Dos plazos distintos para la misma entrega.** El compromiso del respaldo que firma quien rifa dice «en máximo 30 días después del sorteo» (`backend/app/modulos/respaldo/comun.py`). La entrega cuenta los 30 días desde que se verifica la identidad de quien ganó: en un combo sorteado el 29/01/2027 y verificado el 31/01/2027, `GET …/entrega` dio como límite el 02/03/2027. La app muestra cada uno como lo da el servidor. Hay que escoger uno.
2. **IMEI y serial sin validar.** `POST /rifador/rifas/{codigo}/evidencias` aceptó `12345` como IMEI.
3. **Documento de quien entrega.** El PDF del acta dice «Documento: sin registrar» cuando rifa una persona natural.

## No hay ruta

- Bajar o quitar la compra mínima con la rifa en venta. La fila del panel solo se lee.
- Lista de bancos: la app usa una de ejemplo (`Banco Ejemplo`…). Hace falta antes de producción.
- Avisar cuando se pueda sortear con número aleatorio.

## La ruta no trae el dato

| Qué falta | Dónde | Qué hace la app |
| --- | --- | --- |
| Cuántas compras, ventas por departamento y qué premio atrae más | Resumen de ventas | No muestra esas cifras |
| Foto del premio | Rifa propia | Muestra el dibujo de la categoría |
| Alias de quien compró un número | Número vendido | Dice «Vendido», sin alias |
| Cuáles son las dos fuentes del resultado y cuál ya está | Resultado | Dice «Primera fuente» y «Segunda fuente» |
| Si quien ganó ya confirmó su boleto | Sorteo | No muestra ese paso |

## Conviene saberlo

- `rifas_activas` del inicio trae rifas que ya no están en venta: la app las separa por estado.
- Una rifa aprobada con la póliza todavía en revisión sale en Inicio como «Publica tu rifa»; al abrirla se ve qué falta.
- El acta se abre el día de la cita (409 `ACTA_ANTES_DE_TIEMPO`). El código de quien ganó sirve una vez para todo el combo y no se pide al corregir.
- Quien ganó puede proponer otra fecha y otra hora, pero no otro lugar.
- La nota «El porcentaje es de ejemplo…», «Res. 0000» y «NIT 900.000.000-0» vienen del servidor y su semilla.
- Es normal ver 404 `ENTREGA_NO_ENCONTRADA`, `LIQUIDACION_NO_ENCONTRADA` y `DESEMBOLSO_NO_ENCONTRADO`, y 409 `RESPALDO_NO_APLICA`: la pantalla pregunta antes de que exista.
