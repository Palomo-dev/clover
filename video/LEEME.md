# Sala, mezcla y empaque propios del en vivo

Etapas 1 y 2 de `docs/en-vivo-propio.md`. La cámara del rifador entra a una sala de Clover, la mezcla la convierte en una
sola señal. Hay dos mezclas, una por destino: el empaque propio (`empaque/`) y Mux.

- Si la sala o la mezcla fallan, la API pasa la transmisión a la de repuesto (LiveKit Cloud, si tiene llaves). A esa solo
  le llega Mux: a la entrada del empaque no entra nadie de afuera.
- Si hay más en vivos que mezclas, Mux va primero: se para la mezcla propia de otro que también salga por Mux.
- Si uno de los dos caminos falla, la API vuelve a empezar la mezcla de ese, sin tocar el otro.

## Levantarlo

```
python video/sala.py subir     # crea en video/.env las llaves que falten y prende todo
python video/sala.py bajar     # apaga; las grabaciones quedan en el volumen `clover-video_video`
```

Solo escucha en este computador. Para entrar o ver desde un celular de la misma Wi-Fi, borra `video/.env` y usa
`python video/sala.py subir 192.168.X.X` (la dirección de este computador).

Para que la API lo use, pásale en su ambiente las líneas `CLOVER_SALA_` y `CLOVER_VIDEO_` de `video/.env`,
más `CLOVER_VIV_ESTUDIO=propio`. Sin las dos `CLOVER_VIDEO_`, todo sale solo por Mux. El primero que se abre es el de Mux;
`CLOVER_VIDEO_PRINCIPAL=propio` lo voltea. Las de Mux son las de siempre.

| Variable de la API | Qué es |
|---|---|
| `CLOVER_SALA_URL` | Por dónde entra la cámara (`wss://` en internet) |
| `CLOVER_SALA_URL_INTERNA`, `CLOVER_VIDEO_URL` | Por dónde la API le habla a la sala y al empaque. Son las únicas direcciones `http` que acepta |
| `CLOVER_SALA_LLAVE`, `CLOVER_SALA_SECRETO`, `CLOVER_VIDEO_LLAVE` | Secretas |

| Solo de `compose.yaml` | |
|---|---|
| `CLOVER_SALA_IP` | En qué dirección de este computador escuchan la sala y los archivos |
| `CLOVER_VIDEO_NUCLEOS` | Qué núcleos puede usar todo junto (`0-3`) |
| `CLOVER_MEZCLA_RED`, `CLOVER_MEZCLA_AUDIO`, `CLOVER_MEZCLA_TODO` | Lo que la mezcla guarda antes de soltar |
| `CLOVER_MEZCLA_SIN_CHROME` | `true` si no se dice otra cosa: arma la imagen sin Chrome y gasta la mitad. `false` vuelve a Chrome, y las dos mezclas ya no caben en 4 núcleos |
| `CLOVER_MEZCLA_MEMORIA`, `CLOVER_MEZCLA_REGISTRO` | Memoria de cada mezcla (`1500m`) y qué tanto anota (`info`, `debug`) |

## El empaque

MediaMTX recibe la señal, un ffmpeg por transmisión hace las calidades y Python corta, guarda y escribe las listas. La
calidad alta es la misma que manda la mezcla, sin rehacerla. Todo lo que necesita para seguir está en el almacén: si se
apaga, al volver continúa en el trozo que sigue.

| Variable del empaque | Por defecto | |
|---|---|---|
| `CLOVER_VIDEO_LLAVE` | — | La misma de la API |
| `CLOVER_VIDEO_PUBLICA` | `http://127.0.0.1:8091` | Con qué dirección se ven los archivos |
| `CLOVER_VIDEO_ENTRADA` | `rtmp://empaque:1935` | Por dónde le llega la mezcla. Nunca se publica |
| `CLOVER_VIDEO_CUPO` | `1` | Transmisiones a la vez. Al llenarse responde 503 `SIN_CUPO` |
| `CLOVER_VIDEO_ESPERA` | `120` | Segundos que espera una señal que se fue |
| `CLOVER_VIDEO_ESPACIO_MB` | `4000` | Con menos libre en el disco no empieza otra: responde 503 `SIN_ESPACIO`. Una hora ocupa unos 1.700 |
| `CLOVER_VIDEO_ALMACEN` | `disco` | `disco` o `s3` |
| `CLOVER_VIDEO_S3_URL`, `_S3_REGION`, `_S3_LLAVE`, `_S3_SECRETO` | | El de R2, con región `auto` |
| `CLOVER_VIDEO_S3_BALDE`, `_S3_BALDE_ESTADO` | | Uno público, con la red adelante, y otro **privado** |
| `CLOVER_VIDEO_CF_ZONA`, `_CF_LLAVE` | | Para purgar la red al cortar. La llave, solo con permiso de purga |

El contrato con la API está en `docs/en-vivo-propio.md`.

`archivos` (puerto 8091) hace de red en local. En internet no existe: eso lo hacen R2 y su red.

## Puertos

7880 (entrada), 7881 (video por TCP), 7882/udp (video), 8090 (empaque, solo para la API) y 8091 (lo que se ve). Redis, la
mezcla y la entrada de la señal no abren ninguno.

## Probar y medir

Desde `backend/`, con su Python:

```
python -m pytest ../video/pruebas/test_empaque.py     # con dobles, sin Docker
python ../video/pruebas/medir.py normal               # con todo de verdad
```

Los demás ensayos están al comienzo de `medir.py`; con un número al final, lo repite y dice cuántas veces cumplió. Usa Mux
con la señal gratis y Chrome sin tarjeta gráfica; cierra todo al terminar.

### En internet

Cuando esté montado y encendido en Amazon (`infra/aws/LEEME.md`), `medir_internet.py` saca las mismas cifras con las mismas
metas. La cámara inventada y las pantallas corren en este computador; lo demás es lo de verdad, pedido por la API. Aquí no
hace falta ninguna llave de la sala, del empaque ni de Mux.

Antes: un rifador de prueba con la identidad verificada y una rifa suya en venta. Mientras se mide, el en vivo se ve en
Clover como cualquier otro.

```powershell
$env:CLOVER_RIFA = "RF-00000"
$env:CLOVER_SESION_RIFADOR = "$env:LOCALAPPDATA\clover-ensayo\rifador.sesion"
$env:CLOVER_SESION_PANEL = "$env:LOCALAPPDATA\clover-ensayo\panel.sesion"       # solo para cortar
$env:CLOVER_SESION_REVISOR = "$env:LOCALAPPDATA\clover-ensayo\revisor.sesion"   # otra persona: levanta el corte
python video/pruebas/medir_internet.py sesion rifador   # se abre una ventana, ingresas y se guarda sola
python video/pruebas/medir_internet.py normal 10
python video/pruebas/medir_internet.py caida mezcla
python video/pruebas/medir_internet.py sesion cerrar    # al terminar
```

- Con las mismas palabras `sesion panel` y `sesion revisor`. Ingresar otra vez como el rifador en otro equipo cierra la
  sesión guardada; la del panel se vence a los 15 minutos sin usarla.
- `caida` avisa cuándo parar **una** tarea (ECS → servicio → *Tasks* → *Stop*) y espera hasta 15 minutos a que aparezca la
  hora en el archivo que dice, tal como la muestra Amazon en `executionStoppedAt`. La mezcla puede demorarse hasta 2 minutos
  en parar después de la orden: vale la hora en que paró, no la de la orden.
- La pantalla abre otra vez cuando se congela, como la web, pero siempre por el mismo camino: así se sabe cuánto tarda cada
  uno. La gente de verdad se pasa al otro.
- Una sola persona mirando no dice qué proporción llega al almacén con mucha gente: eso se mide con la carga. Aquí se
  comprueba que lo ya pedido salga de la red y que la lista no pase de 4 segundos.
- Mux y Amazon se cobran mientras se mide. El programa cierra el en vivo, pero no apaga Amazon.

Con dobles, sin internet ni Chrome: `python -m pytest ../video/pruebas/test_medir_internet.py`, desde `backend/`.
