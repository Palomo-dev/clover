# En vivo propio: diseño para 100.000 personas

**Decidido (2026-12-31): todo propio, por etapas y con Mux de respaldo mientras pasa las pruebas.**

1. Sala y mezcla propias, entregando a Mux.
2. Empaque y reparto propios. La mezcla manda la misma señal a los dos sitios (dos direcciones RTMP en el mismo egress).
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
                   abierto                   720/480/360/audio                  ▲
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
4. **Un archivo se escribe máximo una vez por segundo** (límite de R2 por llave).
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

H.264, 30 cuadros, cuadro clave cada 2 s y alineado entre calidades; trozos fMP4 de 2 s. Meta de demora: 6 a 10 s.

## Archivos

```
v/<codigo>/lista.m3u8            la que se abre: calidades
v/<codigo>/<calidad>/lista.m3u8  los últimos 6 trozos o más mientras está en vivo
v/<codigo>/<calidad>/t<n>.m4s
v/<codigo>/pulso.json            en vivo, estado, conectados, me gusta, vendidos, comentarios
v/<codigo>/grabacion.m3u8        completa, al terminar
```

## Contrato entre la API y el empaque

El empaque escucha solo en la red interna. Todo va con `Authorization: Bearer <CLOVER_VIDEO_LLAVE>`.

| | |
|---|---|
| `POST /senales` `{minutos, grabar}` | `201 {id, codigo, entrada, ver}`: `entrada` es la dirección RTMP con su clave, `ver` la pública |
| `GET /senales/{id}` | `{estado: esperando·activa·cortada·cerrada, desde, ultimo_trozo_en, calidades, atraso_ms}` |
| `POST /senales/{id}/cerrar` | cierra la lista y arma la grabación; repetirlo no daña |
| `GET /senales/{id}/grabacion` | `null` mientras se arma; `{}` si no quedó; `{ver, duracion_segundos, bytes}` |
| `DELETE /senales/{id}` | borra sus archivos |
| `GET /salud` | `{ok, activas, cupo}` |

En la API: `CLOVER_VIV_ESTUDIO=propio` → `EstudioPropio` con los mismos métodos que `EstudioLiveKit`
(`abrir, permiso, salir, cuidar, cerrar, video, grabacion, borrar`). Los otros dos se conservan.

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
  transmisiones a la vez; con el empaque propio, 1. Subirlo se pide y no cuesta. El balanceador es interno: la sala
  entraría por CloudFront (WebSocket) y el video por la dirección pública de la tarea.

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
| Dos destinos a la vez | Mux recibió los dos; la mezcla gastó lo mismo (3,35 núcleos) |
| El rifador sin internet 20 s | Vuelve solo, con la misma señal y una sola grabación; la gente se pierde unos 25 s |
| Se apaga la mezcla | La gente vuelve a ver a los 51 y 60 s (2 de 2), con la misma grabación |
| Se apaga la sala | Pasa a la de repuesto y la gente vuelve a ver a los 64, 71 y 95 s (3 de 3) |

- **Sin resolver:** en una de esas tres, la imagen se volvió a congelar después de volver y no se recuperó. La mezcla de
  repuesto iba atrasada (perdía audio y mandaba tiempos hacia atrás) y Mux seguía diciendo que le llegaba, así que la API
  no lo notó. La de repuesto corría en los mismos 4 núcleos; falta repetirlo con ella en otra máquina.
- **Mux recibe una sola mezcla por clave.** Si la sala se cae y su mezcla sigue, la nueva queda por fuera; por eso la API
  cambia la clave. El enlace es el mismo, pero la grabación queda en dos partes.
- Que a Mux le llega se sabe por `connected`, no por `status`: este sigue `active` hasta 120 s después del corte.
- Falta medir: LiveKit Cloud de repuesto, celular real, la web de rifadores real, Amazon y un equipo desocupado.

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
- **Grabación:** vale la de Mux hasta la etapa 3; después, la propia.
- **Dinero y permisos:** alerta de gasto en Mux, más cupo de Fargate, y confirmación escrita de Cloudflare y de Mux.
