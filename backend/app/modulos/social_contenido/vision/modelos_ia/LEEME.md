# Modelos que ven los videos y las fotos

Corre en el procesador del servidor. No sale a internet, no cobra y no se descarga nada al arrancar.

| Archivo | Para qué | De dónde | Licencia | sha256 (comienzo) |
| --- | --- | --- | --- | --- |
| `siglip2_base_patch16_224_q4.onnx` | Convertir una foto en números que se comparan con frases | [SigLIP 2 de Google](https://huggingface.co/google/siglip2-base-patch16-224), en ONNX por [onnx-community](https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX) (`onnx/vision_model_q4.onnx`, versión `dedd1e35`) | Apache-2.0 | `03e61be280fb2411` |
| `frases.npz` | Las frases de `../catalogo.py` ya convertidas | `python -m scripts.armar_frases_vision` | Propio | cambia con el catálogo |
| `capa.npz` | La capa entrenada por Clover: de esos números al producto | `python -m scripts.entrenar_capa_vision` | Propio | cambia al entrenar |
| `examen.npz` | El examen fijo que tiene que pasar lo aprendido del panel | 2.228 fotos de Open Images y Commons que la capa no estudió, ya en números: las fotos no están | CC BY 2.0 y otras libres | cambia con el catálogo |
| `marqo_nsfw_384.onnx` | Si en la foto hay un desnudo | [nsfw-image-detection-384 de Marqo](https://huggingface.co/Marqo/nsfw-image-detection-384), pasado a ONNX por Clover (da lo mismo, con diferencias de 0,0000005) | Apache-2.0 | `3f9f5566c741` |
| `cuidado.npz` | Si parece que sale un menor o un arma | `python -m scripts.entrenar_capa_cuidado` | Propio | cambia al entrenar |

Las marcas escritas las lee RapidOCR y las caras las cuenta YuNet: los dos ya estaban en `identidad/`. De una cara solo se usa que hay una; no
se compara con nadie ni se guarda.

## Cómo aprendió la capa

El modelo abierto no se tocó. Encima va una red pequeña (una parte directa y 128 neuronas ocultas) que aprendió con fotos libres, solo con el
procesador. Se le enseñaron 12.307 imágenes: fotos y copias dañadas a propósito, torcidas, movidas, oscuras o con letreros, para que se parezcan
a las de un celular. La lista del banco, 9.733 fotos con autor y licencia
antes de limpiar, está en `scripts/fotos_capa_vision.csv.gz`; las fotos no se guardan aquí.

- **Fuentes:** Open Images V7 (partes de entrenamiento, CC BY 2.0) y Wikimedia Commons (varias licencias libres).
- **Limpieza:** salen las fotos casi iguales a las del examen, las que no muestran lo que dice su rótulo y las que contradice una capa que no las
  estudió. Las de consolas y controles se separaron a ojo.
- **Hay que volver a entrenar** si cambian los productos o las frases del catálogo. Hay una prueba que avisa.

## Cuánto acierta

Medido el 2026-12-29 con fotos que no estudió, sabiendo la categoría (como pasa siempre: la declara el rifador). «Segura» es 85 % o más; por debajo
de eso confirma una persona.

| Examen | | Antes, solo con frases | Con la capa |
| --- | --- | --- | --- |
| **1.732 fotos** de Open Images, con el rótulo revisado a ojo | Acierta | 96,5 % | 98,8 % |
| | Está segura | 78,3 % | 93,4 % |
| | Acierta cuando está segura | 99,6 % | 99,8 % |
| **Las mismas, dañadas** como las de un celular | Acierta | 94,6 % | 97,7 % |
| | Está segura | 64,4 % | 89,2 % |
| | Acierta cuando está segura | 99,2 % | 99,4 % |
| **270 fotos sin ningún producto** | No inventa | 89,3 % | 91,1 % |
| | No inventa, dañadas | 93,3 % | 91,1 % |
| **496 fotos de modelos que no estudió** (Hilux, Pulsar, iPhone 14…) | Acierta | 86,9 % | 95,8 % |
| | Está segura | 64,1 % | 90,1 % |
| | Acierta cuando está segura | 97,5 % | 99,8 % |
| **162 fotos viejas** de Commons, difíciles y sin revisar | Acierta | 86,4 % | 85,8 % |
| | Está segura | 58,0 % | 74,7 % |
| | Acierta cuando está segura | 97,9 % | 95,0 % |
| **35 videos** armados con las fotos viejas | Está segura | 27 | 30 |
| | Acierta cuando está segura | 26 | 30 |

- La fila de los modelos que no estudió se midió con una capa entrenada sin ellos. La que se entrega sí los estudió.
- El primer examen también sirvió para ajustar qué tan segura se dice la capa y para decidir cómo limpiar: sus números pueden salir algo optimistas.
- En las 162 viejas se equivoca más cuando está segura. De cinco de esas fotos, dos tenían mal el rótulo (una consola puesta como accesorio y una
  tableta puesta como portátil). No se corrigieron.
- **Cuando el premio sale pequeño** (desde el 2027-01-01): si en una foto entera no se ve ninguno, se mira otra vez en cinco pedazos, en seis fotos
  como mucho. Cuenta solo si el mismo producto sale en dos fotos. Medido con 70 productos y 60 fotos sin ninguno, exigiendo 90 %: lo encuentra el
  91 % de las veces a tamaño normal (antes 83 %), el 74 % a la mitad (antes 37 %) y el 50 % a la tercera parte (antes 11 %). En una foto sola,
  inventar pasa de 0,3 a 0,6 %. Suma entre 15 y 35 segundos, y solo a los videos donde no se veía claro.
- **Tiempo:** unos 10 segundos por video solo para el producto, en segundo plano. La capa casi no suma.

Faltan los videos reales de rifadores: hay que repetir la medida con ellos antes de abrir al público. El tipo de contenido (`FORMATOS`) no está
medido con videos reales; con menos de 85 % no se usa.

## Lo que aprende de las correcciones del panel

`../../correcciones.py`. Cuando una persona confirma o corrige el producto de un video, eso enseña. Una vez por noche se calcula un ajuste pequeño
encima de la capa, que no se toca. **Apagado de fábrica:** aprende y se califica, pero no se usa hasta encender `soc_revisor_usa_correcciones` en
Configuración. Encendido, solo se usa si pasa dos exámenes: los videos de rifadores con los que no aprendió, donde la mejora no puede ser
suerte (1 de cada 100), y las fotos de `examen.npz`, donde no puede bajar. Pide 60 videos de 15 rifadores o más. Si una noche no pasa, se apaga.

Medido el 2027-01-01 con correcciones **simuladas**, sin videos reales:

| Correcciones | Antes | Con lo aprendido | Examen fijo | Se usa |
| --- | --- | --- | --- | --- |
| 1.732 fotos dañadas como las de un celular | 95,3 % | 98,4 % | de 97,4 a 99,2 % | Sí |
| 162 fotos viejas y difíciles | 80,9 % | 89,5 % | de 97,4 a 98,2 % | Sí |
| 400 fotos como de otra cámara | 95,5 % | 98,0 % | no baja | Sí |
| 60 a 150 fotos como de otra cámara | | | | No: todavía puede ser suerte |
| Un panel que responde al azar | | | baja a 77 % | No |

- Las fotos dañadas de la primera fila son las mismas del examen fijo: ahí el examen sale mejor de lo que debería. La que vale es la segunda.
- Solo enseñan las rifas de un premio: en un combo no se sabe qué foto es de cuál.

## Comparar con las fotos aprobadas del premio

`../fotos_premio.py`. Cuando una persona ya aprobó las fotos de un premio, el video se compara con ellas. Sirve para cualquier premio, también los que
no están en el catálogo. Medido el 2027-01-01 con 4.676 fotos libres de 163 modelos y 8.000 videos simulados (12 fotos, el premio en 3 a 8):

| Parecido | El premio de verdad pasa | Otro producto pasa |
| --- | --- | --- |
| 0,64 o más | 95 % | 12,5 % |
| 0,70 o más | 87 % | 2,6 % |
| 0,73 o más | 80 % | 1,1 % |
| 0,76 o más | 70 % | 0,28 % |

- **No distingue el modelo:** entre dos del mismo producto (dos motos, dos iPhone) acierta cuál es 62 % de las veces. Por eso confirma que se ve el
  premio y no dice cuál modelo es. El modelo lo cruza `../../cruce.py` con lo que se dice y lo que está escrito.
- Se probó enseñarle a separar modelos con la mitad de ellos y medir con la otra mitad: no mejoró (separa 0,845 contra 0,857). No se usa.
- La seguridad nunca pasa de 98 %. Falta medirlo con videos reales.

**Apagado de fábrica.** Mientras `soc_revisor_usa_fotos_aprobadas` esté apagado, el parecido solo se le cuenta a quien revisa («Se parece a sus fotos
aprobadas.»). Encendido, ayuda a dar por seguro el premio, con cuatro frenos:

- Si el reconocedor ve otro producto de la categoría (50 % o más), manda él y decide una persona.
- El premio tiene que salir en la tercera parte de las fotos del video y en la mitad de las que muestran algún producto de su clase.
- Cada vez que se dobla el número de fotos aprobadas se pide 0,018 más de parecido: con seis es más fácil que otra cosa se parezca a alguna.
- Mirar de cerca, por pedazos, nunca da por seguro nada: solo sugiere.

Cuántas veces otro producto de la **misma categoría** queda seguro (90 %), con las 2.228 fotos del examen fijo y 1.000 a 1.500 videos simulados:

| | 1 foto aprobada | 6 fotos aprobadas | El premio de verdad |
| --- | --- | --- | --- |
| El reconocedor solo, como antes | 7,2 % | 7,5 % | 96 a 97 % |
| La nota más alta de los dos (se quitó) | 21,7 % | 46,9 % | 98 a 99 % |
| Ahora, apagado | 0,0 % | 0,0 % | 96 a 97 % |
| Ahora, encendido | 0,0 % | 0,0 % | 97 % |

**Cuánto se ve.** El premio tiene que verse claro (0,95) en tres de las doce fotos, no todas seguidas en un instante, o al menos 2 segundos seguidos; si
no, lo mira una persona. Los segundos se miden con las 36 fotos que ya se convirtieron para cuidar a las personas y, si no alcanza, con 6 más alrededor
de donde salió. Nunca sube la nota: solo evita bajarla. Al comparar con las fotos aprobadas se piden dos momentos (parecido de 0,69). Medido con 400 a
500 videos simulados por casilla, apagado. De los premios, cuántos siguen seguros de los que el reconocedor ya daba; de los carteles, cuántos quedan
seguros de todos:

| Se ve | Video de 15 s | De 30 s | De 60 s |
| --- | --- | --- | --- |
| Cartel, 1 segundo | 0,8 % | 1,2 % | 0,2 % |
| Premio, 3 segundos | 97,3 % | 95,6 % | 74,5 % |
| Premio, 5 segundos | 99,2 % | 99,1 % | 97,8 % |
| Premio, 8 segundos | 99,6 % | 99,6 % | 99,3 % |

Las 6 fotos de más tardan 3,6 segundos en un video vertical de 720 y 4,3 en uno de 1080 (dos hilos), y solo se miran si hay duda.

Esas fotos también ajustaron la capa: con videos de celular va a salir menos bien. Es para premios con su producto declarado. Sin declararlo, encendido
pasan 2,4 % con una foto y 0,0 % con seis.

**La foto más nítida** (`../cuadros.py`, `soc_revisor_foto_nitida`, apagado de fábrica): de cada momento mira tres y se queda con la más nítida. Con la
mano en movimiento ayuda, pero prefiere los carteles: uno de 0,3 segundos cae en las fotos del producto 25 % de las veces en vez de 12 % (60 videos
dibujados). Apagado, mira siempre la del medio.

## Letreros, códigos QR y videos copiados

Medido el 2026-12-30, sin videos reales de rifadores:

- **Letreros:** se busca uno cada 2 segundos (antes, 6 veces en todo el video) y se salta la foto que no cambió. Un letrero de 2 segundos lo veía
  en 2 a 3 de cada 10 videos de un minuto; ahora cae siempre en una foto leída. La marca y el tipo de video siguen saliendo de las mismas 6 fotos
  con que se midieron. Si el rifador dice la marca, cuenta como haberla leído una vez más.
- **Códigos QR** (`../qr.py`): leyó 18 de 24 pequeños y mal comprimidos y no inventó ninguno. Los de Clover no se marcan. No se guarda lo que dicen.
- **Copiado** (`../copias.py`): solo con los números del modelo notó 92 % de las copias, pero acusó mal a 15 % de los videos del mismo modelo.
  Con la segunda mirada, por foto: nota 97 % y se equivoca en 2,1 %; además tienen que coincidir 3 fotos. Se compara con los 20.000 videos más
  nuevos de otros rifadores. Un video de fábrica que usen dos rifadores también sale: por eso decide una persona.

## Lo que le gusta a cada persona, por cómo se ve

El promedio de cada video queda guardado en 768 números. Con 3 rifas que le gustaron, `../../orden.py` sube las que se parecen. Con 3.983 fotos de
119 modelos y personas simuladas, entre los 8 primeros acierta 38 % en vez de 26 % (al azar, 17 %). Falta medirlo con gente de verdad.

## Lo que se aprende de todos juntos

`../../red_gustos.py`. Cada noche aprende cuánto valen seis pistas (la categoría, la imagen y para qué sirve el premio, de siempre y de este rato) y se
examina con lo que cada persona vio el último día, contra el orden de hoy de verdad: las mismas cuentas de `../../orden.py` (categoría, producto, marca,
tipo de video, tema y parecido), con lo que se sabía de esa persona a esa hora. Medido el 2027-01-02 con 900 personas **simuladas** y 400 videos, con
fotos y frases de verdad, tres veces: de cada pareja de un video que vio entero y uno que no, cuántas veces puso primero el que vio. Lo máximo
posible es 86,8 %.

| | El orden de hoy | Aprendió de 50 personas | De 150 | De 300 | De 800 |
| --- | --- | --- | --- | --- | --- |
| Sin lo que se dice en los videos (de fábrica) | 66,9 % | 70,9 % | 71,1 % | 71,0 % | 71,1 % |
| Con lo que se dice | 67,2 % | 71,5 % | 71,7 % | 71,6 % | 71,7 % |

- Mejora 4 puntos, con un margen de 2,5. Con más gente casi no sube: son seis números y con 50 personas ya se aprenden. Oír el video suma menos de
  un punto.
- Hasta el 2027-01-01 el examen comparaba contra una copia que no contaba producto, marca, tipo de video ni tema. Donde eso pesa, la vara quedaba
  3 puntos más baja: 67 % en vez de 70 % con la gente de `test_red_gustos.py`. Con la de esta tabla casi no cambiaba.
- Leer tarda un minuto y las cuentas, 10 segundos, con 58.000 vistas. Las cuentas van sin transacción abierta. Si falla, lo intenta tres veces en
  la noche, cada media hora, y queda anotado en `soc_aprendizajes_noche`.
- **Se probó una red de dos lados con capas ocultas y no sumó nada**, con el examen de antes; sola perdía contra la forma de hoy. Tampoco sumó
  pasar la voz a números (`sentido.numeros`). La gente simulada no tiene gustos que se contagien entre productos; la de verdad quizá sí. Hay que
  repetir la comparación cuando haya unas semanas de uso real.
- Lo que se dice cuenta solo para quien alcanzó a oírlo: irse antes no dice nada de ese tema.
- Son personas inventadas: dicen que funciona, no cuánto va a mejorar. Por eso está apagada hasta que una prueba con 5 de cada 100 lo muestre. Esa
  prueba usa lo aprendido al empezar hasta el final, y cuenta solo a quien ya vio cinco videos: a los demás no les cambia el orden.

**Lo que se dice y los estrenos se encienden juntos** (`soc_feed_temas_y_estrenos`, apagado de fábrica). Los estrenos son uno de cada diez puestos para
el video nuevo que menos gente ha visto. Ensayo con 60 videos nuevos entre 400, y cada persona bajando 10:

| Personas en el día | Nuevos que vio alguien | Cuántas personas vieron el que menos | «Le gusta», de 35 |
| --- | --- | --- | --- |
| 30 | 56 de 60; encendido, 60 | 0; encendido, 1 | 14,3; encendido, 14,1 |
| 100 | 59 de 60; encendido, 60 | 0; encendido, 9 | 17,2; encendido, 16,7 |
| 300 | 60 de 60; encendido, 60 | 1; encendido, 27 | 16,9; encendido, 16,3 |

Si entran más videos nuevos que uno de cada diez puestos de la gente que abre, alguno se puede quedar sin verse.

**Si lo aprendido gana la prueba, falta cómo dárselo a todos.** No está hecho:

1. Un interruptor apagado, `soc_feed_aprendido_de_todos`, que lea `orden.pesos_para`: hoy la red solo ordena dentro de una prueba.
2. `POST /admin/descubrir/aprendido/todos`, con motivo y aprobado por otra persona. Solo si la última prueba con lo aprendido terminó con alguna medida
   mejor y ninguna peor (`PruebaOrden.resultado`); si no, 409 `APRENDIDO_SIN_GANAR`.
3. `POST /admin/descubrir/aprendido/todos/fin`: lo apaga una sola persona, de inmediato.
4. Decidir qué pasa si una noche pierde el examen. Propuesta: seguir con la última que ganó y volver al orden de siempre si pierde tres seguidas.
5. Diseño, antes de programar: la tarjeta «Lo aprendido de todos» con tres estados más (ganó y se puede dar a todos, esperando la aprobación, encendido
   para todos con su botón de apagar) y la confirmación.

## Qué no distingue

Un carro o una moto eléctricos se ven como los demás: solo cuentan si el rifador lo escribió. Dos productos iguales en el mismo combo tampoco se
separan: en qué segundos sale cada uno lo dice una persona.

## Menores, desnudos y armas

`../cuidado.py` mira 36 fotos de cada video y hasta 24 caras. No rechaza nada: si algo le parece raro, el semáforo se lo muestra a una persona con
el segundo exacto. Avisa si lo ve en dos fotos, o en una sola si es muy claro. De una cara solo se pregunta si parece de un menor: no se reconoce
a nadie, no se calcula la edad y no se guarda.

Medido el 2026-12-30 con fotos que no estudió. «Avisa» es por foto, contando como duda lo que en un video necesita dos:

| Pregunta | La nota | Avisa de más |
| --- | --- | --- |
| Cara de un niño de 0 a 2 años (57) | 96 % | |
| Cara de 3 a 9 años (230) | 92 % | |
| Cara de 10 a 19 años, que incluye adultos de 18 y 19 (427) | 46 % | |
| Cara de 20 a 29 años (432) | | 6 % |
| Cara de 30 años o más (203) | | 2 % |
| Foto entera donde sale un menor (229) | 65 % | 16 % si sale un adulto parecido (234); 3 % en otras |
| Arma de fuego o blanca (312) | 86 % | 11 % en objetos que se parecen (208); 1 % en lo demás (260) |
| Desnudo, en 4.884 fotos normales | sin medir | 2,5 % en una foto; 0,5 % muy claro |
| Desnudo mirado tres veces, en 400 fotos normales en vertical | sin medir | 1,2 % en una foto; 0 % muy claro (antes 0,25 %) |

- **En las fotos del chat, los adolescentes se le pasan más de la mitad de las veces.** No reemplaza a quien revisa ni a los reportes.
- **En los videos solo pasa quien es claramente adulto** (`cara_video`, desde el 2027-01-01). Por cara, los manda a una persona así: 91 % de 10 a 19
  años, 100 % de los menores de 10, 57 % de 20 a 29, 26 % de 30 a 39 y 8 % de 40 o más. Es el precio de no dejar pasar adolescentes: con este modelo
  no se separan mejor. No acusa a nadie: dice «no es claro» y muestra el segundo.
- **Cuántos desnudos nota no lo midió Clover**: habría que juntar esas fotos. Sus autores dicen que acierta el 98,6 % en su propio examen.
- **Lo que parece un desnudo se mira tres veces** (aplastado, completo y el centro) y cuenta el promedio: un sofá o una mano cerca de la cámara,
  aplastados, parecían piel. Solo lo muy claro frena el video; una duda sale en amarillo con el segundo, para que una persona lo mire.
- **De dónde salieron:** 5.400 caras de [FairFace](https://github.com/joojs/fairface) (CC BY 4.0), la mitad dañadas como las de un celular, y 4.884
  fotos de Open Images V7 (CC BY 2.0), con su lista en `scripts/fotos_capa_cuidado.csv.gz`. Ninguna se guarda aquí.
- **Tiempo:** entre 25 y 31 segundos por video, contando el producto y la voz, y cerca de 1 GB de memoria, con el procesador de un computador de
  escritorio.
- Falta medir con videos reales de rifadores.
