# En vivo propio: diseño para 100.000 personas

**Decidido (2026-12-31): todo propio, por etapas y con Mux de respaldo mientras pasa las pruebas.**

1. Sala y mezcla propias, entregando a Mux.
2. Empaque y reparto propios. Hay una mezcla por destino, una para Mux y otra para el empaque, y cada una se reinicia
   sola. Lo que no se negocia: Mux sigue vivo aunque lo propio se caiga.
3. Lo propio queda de principal cuando pase las pruebas de «Para salir con público». Mux queda de respaldo.

Las pantallas no cambian: son las 29 láminas aprobadas. Cambia lo que hay detrás.

## La idea

Lo propio es todo lo que decide y procesa: la sala, la mezcla, las calidades, la grabación, los comentarios y el conteo.
Lo único que se alquila es la red que reparte los archivos: 100.000 personas a 1,5 Mbps son 150 Gbps, y eso no sale de
ningún servidor. Como lo que se reparte son archivos iguales para todos, el servidor trabaja lo mismo con 10 que con
100.000 personas.

```
 cámara ──WebRTC──► sala ──► mezcla ──RTMP──► empaque ──archivos──► almacén ──► red ──► quien mira
 (web o app)       LiveKit   egress          MediaMTX + ffmpeg      S3 o R2    caché     hls.js, Safari, expo-video
                   abierto  └─RTMP──► Mux    720/480/360/audio                  ▲
 comentarios, me gusta, «sigo aquí» ──► API ──► base ──► pulso.json (uno cada 2 s) ┘
```

| Pieza | Qué es | Versión fijada |
|---|---|---|
| Sala | `livekit/livekit-server` (Apache 2.0) | v1.14.1 |
| Mezcla | `livekit/egress` (Apache 2.0) | v1.16.0 |
| Entrada de la señal | `bluenviron/mediamtx` con ffmpeg (MIT) | v1.23.0 |
| Empaque | nuestro, en `video/empaque` (Python) | — |
| Almacén | el que hable S3: R2 en internet, disco en local | — |

## Reglas

1. **Nada que cambie por persona se pide en masa.** Abrir la página, el pulso, la lista y los trozos de video salen de
   la red. Lo personal (si ya dio me gusta, si sigue) se pide aparte, repartido en el tiempo o al tocar el botón.
2. **Comprar va primero.** Si no alcanza, se frenan los comentarios y el conteo, nunca la compra ni el pago.
3. **Los trozos no cambian nunca, pero en vivo duran 5 minutos en la red** para poder cortar; la lista y el pulso duran
   1 y 2 segundos. Cortar borra los archivos y también los purga de la red. La grabación terminada sí dura un año.
4. **Un archivo se escribe máximo una vez por segundo** (límite de R2 por llave; con más responde 429). Con trozos de un
   segundo se está justo en el borde: las listas cuentan el segundo desde que terminó la escritura anterior, y los trozos
   pares se anotan en un archivo y los impares en otro.
5. **Si el rifador se cae**, la lista sigue viva y se pega con `EXT-X-DISCONTINUITY` al volver, hasta 120 s.
6. **Nadie de afuera llega a la entrada de la señal**: solo la mezcla, con una clave al azar de un solo uso.
7. **Ni la sala ni los archivos llevan datos de personas ni de la rifa**: solo códigos al azar.
8. **El conteo es una muestra.** El pulso dice «avise 1 de cada N»; el total es avisos × N. N crece con la gente, para
   que nunca lleguen más de unos 100 avisos por segundo.

## Calidades (vertical; en horizontal se voltea)

| | Tamaño | Video | Audio |
|---|---|---|---|
| Alta | 720×1280 | 2.200 kbps | 96 |
| Media | 480×854 | 900 kbps | 96 |
| Baja | 360×640 | 400 kbps | 64 |
| Solo audio | — | — | 64 |

H.264, 30 cuadros, cuadro clave cada 1 s y alineado entre calidades; trozos fMP4 de 1 s. La mezcla de Mux sigue con uno
cada 2 s. Si al empaque le llega una señal con cuadro clave cada 2 s, los trozos salen de 2. Meta de demora: 5 a 7 s.

**Más cerca del momento (2027-01-02, sin medir todavía).** Con trozos de 2 s lo propio iba 9,0 s detrás de la cámara en
Amazon (de 7,6 a 10,3). Calculado con trozos de 1 s: la mezcla 1,2 s, el trozo 1 s, guardarlo y que la lista llegue
1 s, y el reproductor 3,5 s: entre 6,5 y 7. Menos de 3,5 s en el reproductor se trabaría más que hoy. Para 5 o 6 s falta
LL-HLS (pedazos de menos de un segundo), que es otro trabajo. Orden para publicarlo: la web, el empaque y de último la
API, sin transmisiones al aire; con el empaque anterior no se vuelve atrás en plena transmisión.

## Archivos

```
v/<codigo>/lista.m3u8            la que se abre: calidades
v/<codigo>/<calidad>/lista.m3u8  los últimos 20 trozos mientras está en vivo
v/<codigo>/<calidad>/t<n>.m4s
v/<codigo>/pulso.json            en vivo, estado, conectados, me gusta, vendidos, comentarios
v/<codigo>/grabacion.m3u8        completa, al terminar
```

## Contrato entre la API y el empaque

El empaque escucha solo en la red interna. Todo va con `Authorization: Bearer <CLOVER_VIDEO_LLAVE>`.

| | |
|---|---|
| `POST /senales` `{minutos, grabar, llave}` | `201 {id, codigo, entrada, ver}`: `entrada` es la dirección RTMP con su clave, `ver` la pública. Repetirlo con la misma `llave` (16 a 64 letras o números) entrega la misma señal mientras siga abierta, con otra clave |
| `GET /senales/{id}` | `{estado: esperando·activa·cortada·cerrada, desde, ultimo_trozo_en, calidades, atraso_ms, espera}`. `espera`: todavía no sale video, pero va bien. Acaba de volver de un apagón (15 s) o ya le llega y arma el primer trozo (30 s): esa mezcla no se para |
| `POST /senales/{id}/entrada` | `201 {entrada}`: otra clave para la misma señal; saca a la mezcla anterior. `409` si ya se cerró |
| `PUT /senales/{id}/pulso` | `204`: deja el cuerpo como `pulso.json`, máximo uno por segundo. Con `armado_ms` bota el que se armó antes que el último que llegó |
| `POST /senales/{id}/cerrar` | cierra la lista y arma la grabación; repetirlo no daña |
| `GET /senales/{id}/grabacion` | `null` mientras se arma; `{}` si no quedó; `{ver, duracion_segundos, bytes}`. `404` también es que no quedó; que no conteste, no |
| `DELETE /senales/{id}` | cortar: deja de servirla y borra sus archivos. Si el empaque se apaga a la mitad, al volver termina de borrar |
| `GET /salud` | `{ok, activas, cupo, libre_mb}`: `libre_mb` es `null` con `s3` |

Si no hay cupo, `POST /senales` responde `503 {error: SIN_CUPO}`; con el disco casi lleno, `SIN_ESPACIO`. Se sale al aire
solo por Mux y se vuelve a pedir.

En la API: `CLOVER_VIV_ESTUDIO=propio` → `EstudioPropio` con los mismos métodos que `EstudioLiveKit`
(`abrir, permiso, volver, salir, cuidar, cerrar, cortar, video, caminos, pulso, grabacion, borrar`). Los otros dos se
conservan. `cuidar` mira cada destino por separado y vuelve a empezar solo la mezcla del que no está recibiendo; de sala
se cambia cuando a ninguno de los dos le llega. Entre todo no se demora más de 22 s, y la marca de quién lo está haciendo
dura 40: dos procesos no arreglan lo mismo a la vez. Cortar hace todo al tiempo y responde en 8 s; lo que falte, lo
insiste `vigilar_en_vivos`, que tiene carril propio.

**Mezclas sin dueño:** si la API se apaga mientras sale al aire, la mezcla que pidió queda prendida y sin anotar. Antes
de salir, la API para las mezclas activas de esa misma sala que no conoce y espera hasta 5 s a que suelten el lugar. Así
el reintento queda en la sala propia, haya o no LiveKit Cloud.

**Mux va primero también entre varios en vivos:** si no hay mezcla libre para el Mux de uno, se para la mezcla propia de
otro que también esté saliendo por Mux. A quien solo le quede lo propio no se le quita.

La API entrega `video` y `video_respaldo` en el pulso, en la página y en el panel. En el pulso y en la página, además,
`video_camino` y `video_respaldo_camino` (`propio`, `mux` o `null`) y `video_llega` y `video_respaldo_llega`.

**Las direcciones no se mueven.** `video` es el camino con el que se salió al aire (`CLOVER_VIDEO_PRINCIPAL`: `mux` hasta
la etapa 3, después `propio`) y `video_respaldo` el otro, le llegue o no: no se cambian entre sí ni se quitan, porque cada
cambio le corta la imagen a quien ve bien. Solo pasan dos cosas: un `video_respaldo` que era `null` aparece, si lo propio
entró tarde; y la dirección propia cambia, si su señal se cerró después de dos minutos sin recibir nada. Quién recibe lo
dicen los `…_llega`; el reproductor los usa para escoger al abrir o cuando ya se le congeló, nunca para mover a quien ve
bien.

## La grabación

**Cuál se publica.** `video` es un solo enlace, porque las apps instaladas abren uno: la parte más larga que haya quedado.
Si la de Mux y la propia son parecidas, la de Mux; la propia gana si dura más de 15 s más, o más del doble. `partes` trae
todas las de la fuente más completa, en orden. Las partes de Mux no se unen: Mux no lo hace, y una lista propia con sus
trozos dependería de enlaces que vencen.

**No contestó no es «no hay».** Si el empaque o Mux no responden, se publica lo que haya, se anotan los archivos y se
vuelve a preguntar cada 10 minutos el primer día y después cada hora, hasta que venza. `sin_grabacion` es solo cuando
todos contestaron que no quedó nada.

**Al vencer** (`vivo_dias_grabacion`, 90 días) la API deja de entregarla ese mismo día. Queda `vencida` en la base, y para
las apps `borrada`, hasta que Mux y el empaque confirmen que borraron todo; si el empaque está apagado, se insiste cada
hora. Lo propio nunca se le pide a Mux.

**Regla de vencimiento en R2, por si el empaque no vuelve:** borrar a los **92 días** lo que empiece por `v/` en el balde
público. Con 90 se borraría antes de tiempo: se entrega hasta el final del día 90 en Bogotá, que son hasta 91 días y 5
horas desde que terminó. Si se sube `vivo_dias_grabacion`, primero se sube la regla, a los días nuevos más 2. La regla
borra del balde, no de la caché de Cloudflare, donde la grabación puede durar un año (regla 3).

## Metas que se califican

1. De la cámara a la pantalla: 10 s o menos. 2. Primer cuadro: 2 s o menos con buena red. 3. Con mala red baja de
calidad, no se congela. 4. Si se cae la cámara, la red, el empaque o la API, vuelve solo y lo ya grabado no se pierde.
5. Con 100.000 personas la API recibe menos de 300 pedidos por segundo del en vivo. 6. Comprar sigue respondiendo en
menos de 500 ms. 7. Varias transmisiones a la vez, con el cupo medido y un «no» claro al llenarse. 8. Cortar desde el
panel apaga el video en menos de 10 s. 9. Seguridad: nadie transmite, corta ni borra sin permiso. 10. Costo medido y
escrito.

## Medidas (2026-12-31, computador de desarrollo)

- Sala propia v1.14.1 + mezcla propia v1.16.0 (RoomComposite, 720×1280 a 30 cuadros) → Mux: Mux la recibió a los 26 s de
  pedirla. Mezcla: unos 2 núcleos y 0,7 GB; sala: 0,06 núcleos y 50 MB (muestras de `docker stats`).
- Tres a la vez no cupieron en este computador (12 hilos, con otros programas): Mux no las recibió a tiempo.
- Con las restricciones de Fargate (sin `SYS_ADMIN`, 4 núcleos, 8 GB) la mezcla arrancó y Mux la recibió a los 36 s, pero
  ocupó los 4 núcleos completos con el computador cargado. Hay que medirla en Amazon antes de fijar 4 u 8.
- Cuenta de Amazon: tope de 12 vCPU de Fargate a la vez (sin Spot), contando la API. Con 4 por mezcla caben 2
  transmisiones a la vez; con el empaque propio, 1. Subirlo se pide y no cuesta. La sala entra
  por CloudFront (WebSocket) y el video por la dirección pública de la tarea. Está escrito y apagado en
  `infra/aws/plantillas/60-video.yaml`, sin probar en Amazon; pasos y costos, en `infra/aws/LEEME.md`.

Etapa 1 con `video/pruebas/medir.py`: cámara inventada → sala → mezcla → Mux gratis → pantalla, 720×1280 a 30 cuadros,
todo en 4 núcleos y con el computador al 100 % por otros programas. Son cifras de un equipo saturado, no de Amazon.

| | Resultado |
|---|---|
| Mux empieza a recibir | 30 s de mediana (21 a 51, 12 corridas); la da por activa a los 42 s (35 a 63) |
| Cámara a pantalla | 19 s de mediana (16 a 24, 12 corridas). **No cumple los 10 s** |
| Lo mismo a 10 cuadros | 10,3 s (una corrida): con menos trabajo, la mezcla se atrasa menos |
| Mux sola, sin sala ni mezcla | 7,2 s. El resto lo ponen la sala y la mezcla |
| Primer cuadro al abrir | 1,7 a 5,8 s |
| Mezcla | 2,8 a 3,4 núcleos (picos de 4) y 0,9 GB. Sin Chrome: 3,0 núcleos y 0,7 GB, pero no aguanta un corte |
| Sala | 0,1 núcleos y 60 MB |
| Dos destinos en la misma mezcla | Mux recibió los dos; gastó lo mismo (3,35 núcleos). Ver abajo: no son independientes |
| El rifador sin internet 20 s | Vuelve solo, con la misma señal y una sola grabación; la gente se pierde unos 25 s |
| Se apaga la mezcla | La gente vuelve a ver a los 51 y 60 s (2 de 2), con la misma grabación |
| Se apaga la sala | Pasa a la de repuesto y la gente vuelve a ver a los 64, 71 y 95 s (3 de 3) |

- **Sin resolver:** en una de esas tres, la imagen se volvió a congelar después de volver y no se recuperó. La mezcla de
  repuesto iba atrasada (perdía audio y mandaba tiempos hacia atrás) y Mux seguía diciendo que le llegaba, así que la API
  no lo notó. La de repuesto corría en los mismos 4 núcleos; falta repetirlo con ella en otra máquina.
- **Causa probable (etapa 2):** si a la mezcla le falta procesador, el video sale segundos detrás del audio y el
  empaquetador FLV cambia la hora o bota cuadros. En una corrida con Chrome: 2.253 avisos y 1.546 cuadros botados; Mux
  siguió diciendo que le llegaba. Falta repetir la caída de la sala con los arreglos de abajo.
- **Mux recibe una sola mezcla por clave.** Si la sala se cae y su mezcla sigue, la nueva queda por fuera; por eso la API
  cambia la clave. El enlace es el mismo, pero la grabación queda en dos partes.
- Que a Mux le llega se sabe por `connected`, no por `status`: este sigue `active` hasta 120 s después del corte.
- Falta medir: LiveKit Cloud de repuesto, celular real, la web de rifadores real, Amazon y un equipo desocupado.

Etapa 2, los dos caminos a la vez (2027-01-01). Mismo computador, entre 69 y 88 % ocupado al medir; los
contenedores en 4 hilos y las pantallas en 2. **Medidas sin terminar:** pocas corridas, y faltan las de la lista final.

| | Resultado |
|---|---|
| Mezcla sin Chrome (`enable_template_sdk`) | 1,5 y 1,6 núcleos y 0,4 GB, sin botar cuadros (2 corridas). Con Chrome: 3,3 núcleos |
| Empaque y sala | 1,1 y 1,2 núcleos y 125 MB; 0,1 núcleos y 60 MB (2 corridas) |
| Empieza | Lo propio a los 13 a 16 s de pedirlo; Mux activa a los 18 a 19 s (4 corridas) |
| Cámara a pantalla, con el reproductor como está hoy | Propio 12,3 y 18,2 s; Mux 18,8 y 19,5 s (2 corridas). **No cumple** |
| Lo mismo, abriendo más cerca del vivo | Propio 6,9, 7,4, 7,8 y 11,5 s; Mux 9,8 a 11,4 s (4 corridas). **No siempre cumple** |
| Por dónde se va lo propio | Sala 0,1 s; mezcla 1,1 s; empaque 2,5 s (2 son el trozo); reproductor 10 s (1 corrida) |
| Después de una pausa de 10 s | Como hoy, a los 48 s iba más atrás que al volver (de 16,2 a 19,5 s). Con permiso de acelerar a 1,2 bajó de 13,3 a 2,1 s, pero el empaque venía 11,7 s atrasado: hay que repetirlo (1 corrida) |
| Primer cuadro | Propio 1,9 a 7,2 s; Mux 4,2 a 5,3 s (4 corridas). **Lo propio no siempre cumple** |
| Cortar | Lo propio deja de abrir a los 2,8 s y Mux a los 5,8 s (1 corrida) |
| Apagar el empaque | Nada de lo escrito se pierde, pero **la gente no volvió a ver por ninguno de los dos** (1 corrida) |

- **La mayor parte de la demora la pone el reproductor:** si se atrasa, no se pone al día. Se propone
  `liveSyncDurationCount` en 2 para lo propio y `maxLiveSyncPlaybackRate`; este último falta confirmarlo.
- Sin procesador suficiente, el empaque se atrasa (hasta 11,7 s en una corrida) pero no pierde video.
- **Dos destinos en la misma mezcla no son independientes.** Al apagar el empaque, la mezcla también dejó de mandarle a
  Mux y a los 37 s se rindió. Causa probable, sin comprobar: al reponer una salida se detiene el empaquetador FLV que
  comparten. Por eso ahora hay una mezcla por destino, cada una en su contenedor; sin Chrome, las dos gastarían unos
  3 núcleos, lo mismo que antes una. **Está programado y probado con dobles; falta medirlo.**
- Falta: mala red, caída de la sala, de la mezcla y del internet del rifador con la mezcla sin Chrome, dos cámaras a la
  vez en la imagen, R2 de verdad, un celular y Amazon.

La API con 100.000 personas (2027-01-01, `backend/scripts/carga_en_vivo.py`). Mismo computador, con otros programas: la
API y la base usaron entre 16 y 21 % del equipo, que estuvo entre 61 y 100 %. Cada copia de la API con 1 núcleo; una
corrida de 60 s por fila. Son **del código anterior** a los últimos arreglos y hay que repetirlas con el equipo libre; las
hechas después de las 17:13 no valen. En todas: 0 números vendidos dos veces y 0 pagos sin boleto.

| Copias | Compras/s | Comprar p50 / p95 | Salieron | Pedidos/s a la API | 429 de presencia | Contó de 100.000 |
|---|---|---|---|---|---|---|
| 1, sin gente (mediana de 3) | 1 | 0,21 / 0,88 s | 60 de 60 | 3 | | |
| 2 para todo | 1 | 1,9 / 3,5 s | 60 de 60 | 156 | 53 % | 73.500 |
| 1 de compras + 1 del en vivo | 1 | 0,65 / 1,7 s | 60 de 60 | 156 | 66 % | 15.785 |
| 2 para todo (2 corridas) | 2 | 13,5 y 22,1 / 30,0 y 34,0 s | 113 y 99 de 120 | 159 | 95 y 90 % | 7.686 y 13.482 |
| 1 de compras + 1 del en vivo, equipo al 82 a 100 % | 2 | 47,9 / 53,4 s | 65 de 120 | 158 | 62 % | 15.618 |

- **Cumple:** menos de 300 pedidos por segundo. **No cumple:** comprar en menos de 0,5 s (p95), menos de 1 % de 429 y contar
  con menos de 5 % de error. Con 1.000 personas y 2 compras/s: 1,9 s de p95, sin 429 y contó 1.000 de 1.000.
- Separar las copias ayudó con 1 compra/s (una corrida contra una). Con 2 no se sabe: el equipo estaba más cargado. Una
  sola copia no alcanza para la audiencia: llegó al 100 % de su núcleo. Está listo en `infra/aws`, apagado.
- Sin gente, lo que pasa de 0,5 s es el disco mecánico: sin esperar a que escriba, el p95 fue 0,37 s (mediana de 3, solo
  para buscar la causa). En Amazon no se ha medido nada de esto.

### Con el código final (2027-01-01, noche)

100.000 personas, una corrida de 60 s por fila, equipo entre 50 y 80 %. Se descartaron tres: dos porque el guion no alcanzó
a mandar a tiempo (una se repitió, y es la última fila) y la de sin gente, con el equipo al 97 %. En todas: 0 números vendidos
dos veces y 0 pagos sin boleto.

| Copias | Compras/s | Reservar / pagar / confirmar, p95 | Las dos juntas, p95 | Pedidos/s | 429 de presencia | Contó |
|---|---|---|---|---|---|---|
| 1 de compras + 1 del en vivo | 1 | 0,27 / 0,47 / 0,47 s | 0,66 s | 156 | 34 % | 87.738 |
| 1 de compras + 1 del en vivo | 2 | 0,20 / 0,26 / 0,36 s | 0,45 s | 141 | 29 % | 94.140 |
| 1 de compras + 2 del en vivo | 2 | 0,56 / 0,55 / 0,88 s | 1,1 s | 159 | 6 % | 98.826 |

- Con 2 copias del en vivo cuenta bien (1,2 % de error). La compra pasó de 0,5 s en esa corrida: casi todo es esperar el turno
  de la bitácora, que se suelta cuando el disco mecánico termina de escribir. Falta medirla en Amazon.

Video, una corrida por caso. **No vale como demora:** las dos mezclas, el empaque y la sala pedían más que los 4 hilos que
comparten, y el empaque llegó a ir 30 s atrasado. En Amazon cada pieza tiene los suyos.

| Caso | Resultado |
|---|---|
| Cámara a pantalla antes de atrasarse | Propio 7,3 a 10,5 s; Mux 7,6 a 16,8 s (7 corridas; en otra, lo propio empezó atrasado y dio 19 s) |
| Cortar | El enlace propio deja de abrir a los 1,5 s y el de Mux a los 5,9 s. **Cumple** |
| Apagar una mezcla | El otro camino ni se entera (quieto 0,2 s). El caído vuelve a los 29 s (Mux) y 35 s (propio) |
| Apagar el empaque | Mux sigue igual; lo propio vuelve a los 45 s (meta 30); 0 trozos perdidos de 27. Unos 5 s eran nuestros: la API paraba la mezcla que ya se había vuelto a conectar. Corregido, falta medirlo otra vez |
| 20 s sin internet | Vuelve solo, 16 s después de recuperarlo; la gente pierde 17 s de cámara |
| Apagar la sala | Pasa a la de repuesto, pero la gente tardó 134 s: la de repuesto corría en los mismos 4 hilos y no contestaba |
| Mala red | Baja de calidad, pero se quedó quieta 6 y 8 de cada 30 s (meta 3), con el empaque atrasado |

Cloudflare, con R2 de verdad y el plan gratis: los trozos salen de la caché, la lista de 1 segundo también y se revisa al
vencer, y un archivo que no existe no se guarda.

## Para salir con público (condiciones, no metas)

- **Respaldo automático:** la página entrega `video` y `video_respaldo`. Si lo propio se congela, el reproductor cambia
  solo. Prueba: apagar lo propio 10 veces en pleno en vivo; las 10, la gente vuelve a ver en menos de 15 s sin tocar nada.
- **El sorteo sale por Mux** hasta que lo propio pase todas las pruebas.
- **Caída de la sala o de la mezcla:** el respaldo del video no la cubre. Al perder la sala, el equipo del rifador pide
  otro permiso y la API le da una sala sana; la de repuesto es LiveKit Cloud.
- **Caché:** menos del 1 % de los pedidos llega al almacén; la lista nunca pasa de 4 s de vieja; menos del 1 % de la
  gente sufre pausas, con 10.000 simulados durante 30 minutos desde varias redes. Después, 100.000.
- **Empaque:** apagarlo 10 veces; vuelve las 10 en menos de 30 s sin perder lo grabado.
- **Cortar:** 20 cortes; apaga los dos caminos y el enlace directo deja de abrir en 10 s.
- **Grabación:** vale la más completa; si son parecidas, la de Mux hasta la etapa 3 y después la propia.
- **Dinero y permisos:** alerta de gasto en Mux, más cupo de Fargate, y confirmación escrita de Cloudflare y de Mux.
