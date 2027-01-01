# Sala y mezcla propias del en vivo

Etapa 1 de `docs/en-vivo-propio.md`: la cámara del rifador entra a una sala de Clover, la mezcla la convierte en una sola
señal y se la entrega a Mux. Si la sala o la mezcla fallan, la API pasa la transmisión a la de repuesto (LiveKit Cloud,
si tiene llaves) sin cambiar la señal de Mux.

## Levantarla

```
python video/sala.py subir     # crea video/.env con llaves al azar y prende todo
python video/sala.py bajar
```

Solo escucha en este computador. Para entrar desde un celular de la misma Wi-Fi, borra `video/.env` y usa
`python video/sala.py subir 192.168.X.X` (la dirección de este computador).

Para que la API la use, pásale en su ambiente las líneas `CLOVER_SALA_` de `video/.env`,
más `CLOVER_VIV_ESTUDIO=propio`. Las de Mux son las de siempre.

| Variable | Qué es |
|---|---|
| `CLOVER_SALA_URL` | Por dónde entra la cámara (`wss://` en internet) |
| `CLOVER_SALA_URL_INTERNA` | Por dónde le habla la API. Es la única dirección `http` que la API acepta |
| `CLOVER_SALA_LLAVE`, `CLOVER_SALA_SECRETO` | Las llaves de la sala. Secretas |
| `CLOVER_SALA_IP` | Solo de `compose.yaml`: en qué dirección de este computador escucha |
| `CLOVER_VIDEO_NUCLEOS` | Solo de `compose.yaml`: qué núcleos puede usar todo junto (`0-3`) |

## Puertos

7880 (entrada), 7881 (video por TCP) y 7882/udp (video). Redis y la mezcla no abren ninguno.

## Medir

Desde `backend/`, con su Python: `python ../video/pruebas/medir.py normal`. Los demás ensayos son `sala` y `mezcla`
(se apagan en plena transmisión), `dos` (dos destinos a la vez) y `directa` (mezcla sin Chrome). Usa Mux con la señal
gratis y Chrome sin tarjeta gráfica; cierra todo al terminar.
