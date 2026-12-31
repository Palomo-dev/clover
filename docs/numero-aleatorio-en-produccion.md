# Número al azar: el propio de Clover y qué falta para usarlo en producción

**Hoy (31/12/2026).** Clover tiene su propio número al azar, hecho en Python (`CLOVER_TRN_GENERADOR=propio`). Quien dirige
Clover pidió prenderlo en producción: `Generador=propio` en `infra/aws/plantillas/40-tarea-api.yaml`. El rifador escoge
entre la lotería y el número al azar. Los pagos de producción siguen siendo simulados.

## Cómo funciona

```
número = SHA-256( clover-azar-1 | rifa | intento | huella de la lista sellada | ronda | valor del faro )
```

1. Al cierre de ventas se sella la lista de boletos vendidos. Su huella ya no cambia.
2. Cuando dos personas arman el sorteo queda fija la ronda del **faro público**: la primera que sale después de la hora
   del sorteo. La da la hora; nadie la escoge.
3. A esa hora el faro publica un valor firmado. Es [drand](https://docs.drand.love), una red de organizaciones
   independientes que publica un valor cada 3 segundos. Clover les pregunta a cuatro servidores y comprueba la firma.
4. El número sale de juntar las dos cosas. Las últimas cifras son el boleto.

| Quién podría hacer trampa | Por qué no puede |
| --- | --- |
| Clover, escogiendo el número | La lista y la ronda quedan fijas antes de que exista el valor del faro |
| Clover, callando un número que no le gusta | No hay ningún secreto de Clover en la cuenta: cualquiera calcula el número a la misma hora |
| Clover, pidiendo otro | La misma rifa, el mismo intento y la misma ronda dan siempre el mismo número |
| Un servidor del faro, mintiendo | La firma no coincide y su respuesta se descarta |
| Las organizaciones del faro | Tendrían que ponerse de acuerdo la mayoría de ellas. Es la única confianza que queda |

Si el faro no responde, no hay número. A los 10 minutos se abre el procedimiento de falla, y cuando vuelva sale el mismo
número que iba a salir.

**Comprobarlo sin Clover:** `node backend/scripts/comprobar_sorteo.mjs prueba.json`, con la respuesta de
`GET /rifas/{codigo}/prueba-sorteo`. Le pregunta al faro directamente y repite la cuenta en otro lenguaje.

## El examen

`python -m scripts.calificar_azar`, desde `backend/`. Son 10 criterios: oportunidad igual, independencia, reparto y
entropía (chi-cuadrado, Kolmogorov-Smirnov, entropía), efecto de un cambio mínimo, que nadie lo sepa antes, que
cambiarlo se note, que el faro sea el de verdad, fallas, repetición en otro lenguaje y el sorteo completo. El mismo
examen debe reprobar a cuatro generadores malos a propósito; si alguno pasa, no hay nota.

**Es un examen nuestro: no es una certificación.**

## Qué falta antes de usarlo en una rifa autorizada, con dinero real

1. **Coljuegos y el abogado.** La norma dice que el generador «será implementado mediante contrato inteligente usando
   Chainlink VRF» (§8.1). El propio no usa ni lo uno ni lo otro. En una rifa autorizada hace falta su visto bueno por
   escrito, o usar Chainlink. También hay que aclarar la red, porque ninguna con Chainlink VRF declara las 80.000
   transacciones por segundo que pide (`docs/coljuegos/DUDAS.md`, D-05 y D-07).
2. **Laboratorio** (§17): la certificación que la norma pide cada año y con cada cambio, si aplica.
3. **Transmisión en vivo**, obligatoria con número al azar.

El servidor necesita salir a internet por https. No hay llaves que guardar ni costo por sorteo. Para apagarlo:
`Generador=simulado`; en `produccion`, el sorteo con número al azar queda «no disponible».

## Si Coljuegos exige Chainlink

El adaptador está declarado y vacío (`backend/app/modulos/transparencia/adaptadores/azar_chainlink.py`). Sería
Chainlink VRF v2.5 en Polygon PoS, que está en su
[lista de redes admitidas](https://docs.chain.link/vrf/v2-5/supported-networks), y pide:

- una billetera de la empresa con sus llaves en custodia y dos personas para moverla;
- una [suscripción](https://docs.chain.link/vrf/v2-5/overview/subscription) con saldo en LINK o en POL;
- un proveedor de acceso a la red (nodo RPC), con respaldo;
- escribir y auditar el contrato, y probarlo en la red de pruebas.

Costos por cotizar: cada sorteo (precio de la red más la prima de Chainlink, publicada en 84 % en POL y 70 % en LINK el
25/12/2026), la auditoría, el laboratorio y la custodia. Habría que decidir si los paga Clover o el rifador.
