# Número aleatorio en producción: qué falta

**Hoy.** El sorteo con número aleatorio funciona completo en ensayo, con un generador simulado. En producción sale «no
disponible»: el rifador ve que falta conectar el generador y puede sortear con una lotería. No se construye nada real
hasta decidir lo de abajo.

**Recomendación.** Chainlink VRF v2.5 en Polygon PoS. VRF es un servicio que entrega el número con una prueba que
cualquiera puede comprobar. Es el producto que nombra la norma (§8.1 y §8.2), Polygon está en su
[lista de redes admitidas](https://docs.chain.link/vrf/v2-5/supported-networks) y el diseño y el código ya siguen ese
modelo. El costo de cada sorteo depende sobre todo del precio de la red, que en Polygon suele ser mucho menor que en
Ethereum. Hay que confirmarlo con una cotización.

**Cuentas que se necesitan** (a nombre de la empresa, no de una persona)

- Una billetera dueña de la suscripción y del contrato, con sus llaves guardadas en un servicio de custodia y dos
  personas para moverla.
- Una [suscripción de Chainlink VRF](https://docs.chain.link/vrf/v2-5/overview/subscription) con saldo en LINK o en POL,
  la moneda de la red.
- Un proveedor de acceso a la red (nodo RPC), con uno de respaldo.

**Costos por cotizar**

| Costo | Cuándo se paga | De qué depende |
| --- | --- | --- |
| Cada sorteo | Por solicitud | Precio de la red en ese momento más la prima de Chainlink (publicada: 84 % en POL, 70 % en LINK, consultada el 25/12/2026) |
| Saldo de la suscripción | Antes de cada sorteo | El mínimo que exige Chainlink; si no alcanza, la solicitud espera hasta 24 horas y vence |
| Auditoría del contrato | Una vez y con cada cambio | Alcance; las firmas cotizan caso por caso |
| Laboratorio y certificación (§17) | Cada año y con cada cambio | Tarifa del laboratorio |
| Desarrollo, publicación del contrato, nodo RPC y custodia | Al montar y cada mes | Proveedor elegido |

**Qué falta, en orden**

1. Que Coljuegos diga por escrito qué red acepta. La norma pide más de 80.000 transacciones por segundo y ninguna red
   con Chainlink VRF las declara (`docs/coljuegos/DUDAS.md`, D-07). Hay que preguntarle también al abogado.
2. Decidir quién paga cada sorteo: Clover o el rifador.
3. Cotizar la auditoría, el laboratorio y la custodia, y abrir las cuentas.
4. Escribir y auditar el contrato, y conectar `backend/app/modulos/transparencia/adaptadores/azar_chainlink.py`, que hoy
   está declarado y vacío.
5. Probarlo en la red de pruebas de Polygon con sorteos de ensayo, incluida la falta de respuesta y la falta de saldo.
6. En producción, poner `CLOVER_TRN_GENERADOR=chainlink_vrf` y prender el parámetro `gna_disponible`.
