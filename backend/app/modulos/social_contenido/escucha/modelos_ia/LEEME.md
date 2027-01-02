# Modelos que oyen los videos

Corren en el procesador del servidor. No salen a internet, no cobran y no descargan nada al arrancar. No reconocen de quién es la voz.

| Archivo | Para qué | De dónde | Licencia | sha256 (comienzo) |
| --- | --- | --- | --- | --- |
| `fastconformer_es_q4.onnx` y `vocab.txt` | Pasar la voz a texto, con el segundo de cada palabra | [stt_es_fastconformer_hybrid_large_pc](https://huggingface.co/nvidia/stt_es_fastconformer_hybrid_large_pc) de NVIDIA, en ONNX por [OpenVoiceOS](https://huggingface.co/OpenVoiceOS), con los pesos a 4 bits por Clover | CC BY 4.0: hay que nombrar a NVIDIA | `77d6b9cdb337` |
| `e5_small_es_q4.onnx` y `piezas.txt` | Convertir una frase en números que dicen qué significa | [multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small), con el vocabulario del español y los pesos a 4 bits | MIT | `8655e83034c1` |
| `sentido.npz` | La capa de Clover: si la frase promete ganar, apura a comprar o saca el trato de la aplicación | `python -m scripts.entrenar_capa_frases` | Propio | cambia al entrenar |
| `temas.npz` | La capa de Clover: para qué sirve el premio (trabajar, la casa, jugar, viajar, regalar) | `python -m scripts.entrenar_capa_temas` | Propio | cambia al entrenar |

Se encogieron con `python -m scripts.encoger_modelos_escucha`. El de voz que ya venía encogido por otros repetía sílabas y se equivocaba casi el
doble; por eso se hizo de nuevo desde el original.

## Cómo encuentra lo que no se puede decir

1. **Reglas** (`../dicho.py`): palabras cercanas («ganas» y «seguro»), teléfonos dichos en palabras, amenazas e insultos. Marcan justo las palabras.
2. **Sentido** (`../sentido.py`): en las frases donde las reglas no vieron nada. Compara la frase con 922 de ejemplo y marca la frase entera.

Los ejemplos están en `scripts/frases_rifa.txt`. Los escribió Clover con ayuda de un modelo de lenguaje: no son de nadie. Otras 310 (con `*`) son el
examen y nunca se estudian.

## Cuánto acierta

Medido el 2026-12-30.

**Pasar a texto.** Grabaciones de colombianos leyendo ([OpenSLR 72](https://www.openslr.org/72/), CC BY-SA 4.0), que no se guardan aquí:

| Sonido | Palabras mal |
| --- | --- |
| Limpio | 4,9 % en 100 grabaciones; 6,6 % en las 200 |
| Con música a 10 dB por debajo de la voz | 10,1 % |
| Con música casi tan fuerte como la voz (3 dB) | 16,8 % |
| Con gente hablando detrás (8 dB) | 38,4 % |
| Con gente hablando casi igual de fuerte (2 dB) | 78,2 % |

Con pausas de silencio total entre frases, como en un video editado, se equivoca en 5,5 % con voces reales y 8,8 % con voces sintéticas (casi
900 palabras). Ahí el modelo a veces escribe un pedazo de palabra que nadie dijo («CIPIÓN»); `voz.py` lo quita. Se probó acortar las pausas, sumar
un ruido mínimo y oír cada frase aparte: con voces reales los tres se equivocan más.

La seguridad que da el modelo se tradujo a cuántas palabras quedan bien (`voz.ESCALA`), con 803 de esas grabaciones. Con menos de 85 % el semáforo
pide que lo oiga una persona.

**Encontrar frases**, escritas, con el examen de 310:

| | Promete ganar (74) | Apura a comprar (39) | Contacto por fuera (34) | Marca de más (163 normales) |
| --- | --- | --- | --- | --- |
| Solo reglas | 19 % | 23 % | 68 % | 2 % |
| Reglas y sentido | 85 % | 90 % | 94 % | 4 % |

**De la voz al aviso.** 140 frases del examen, dichas por cinco voces sintéticas en español:

| Sonido | Promete (45) | Apura (20) | Contacto (20) | De más (55) |
| --- | --- | --- | --- | --- |
| Limpio | 87 % | 70 % | 85 % | 5 % |
| Música 6 dB por debajo | 78 % | 65 % | 75 % | 5 % |
| Música igual de fuerte | 71 % | 60 % | 70 % | 5 % |

## El segundo oyente

`../segundo.py`. Otro modelo abierto, más grande: [parakeet-tdt-0.6b-v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) de NVIDIA (CC BY 4.0), en
ONNX a 8 bits por [istupakov](https://huggingface.co/istupakov/parakeet-tdt-0.6b-v3-onnx). Pesa 670 MB y no viene con el código: se usa si
`CLOVER_OIDO_CARPETA` dice dónde están sus tres archivos (`encoder-model.int8.onnx`, `decoder_joint-model.int8.onnx` y `vocab.txt`).

Medido el 2027-01-01 con 27 grabaciones de Colombia (244 palabras) en cada sonido. Palabras mal:

| Sonido | El primero | El segundo | Si los dos oyeron lo mismo |
| --- | --- | --- | --- |
| Limpio | 7,4 % | 4,1 % | 0 % (16 grabaciones) |
| Música 3 dB por debajo de la voz | 19,7 % | 7,0 % | 0 % (7) |
| Música 3 dB por encima | 41,8 % | 11,1 % | 6,1 % (6) |
| Gente hablando, 8 dB por debajo | 29,1 % | 36,9 % | 0 % (4) |

- Vale lo del segundo. Si se queda callado y el primero no, vale lo del primero y lo mira una persona.
- Cuánto coinciden los dos dice qué tan bien se entendió (`voz.COINCIDEN`), mejor que la seguridad que da cada uno.
- **Con gente hablando detrás no mejora.** Ahí coinciden poco, y el semáforo pide que lo oiga una persona.
- Cuesta: de 0,05 a 0,31 segundos por segundo de sonido, y 1,2 GB más de memoria. En Amazon la tarea de trabajos tendría que pasar de 2 a 4 GB.

## Para qué sirve el premio

`../temas.py`. Solo lo usa Descubrir, con cinco temas cerrados: nada de salud, religión, política, plata ni de cómo es la persona. Primero busca las
palabras de siempre y, en lo demás, compara la frase con 754 de ejemplo (`scripts/frases_temas.txt`). El examen son 120 frases que escribió aparte
quien no conocía ni las reglas ni los ejemplos:

| | Encuentra el tema (75) | Cuando dice uno, acierta |
| --- | --- | --- |
| Solo reglas | 40 % | 94 % |
| Solo el sentido | 75 % | 93 % |
| Los dos | 79 % | 94 % |

De 45 frases sin tema no marcó ninguna. Son frases escritas: falta medirlo con videos reales.

## Subtítulos

`../subtitulos.py` parte lo oído en renglones cortos con su segundo. Los usa el asistente del rifador (`asistente/herramientas.py`), que oye hasta 3
minutos mientras la persona espera: 17 segundos de video toman cerca de 2.

## Lo que no hace

- Una de cada siete promesas se le pasa, sobre todo las muy indirectas («ese anillo ya le está quedando en el dedo»). Por eso no reemplaza los
  reportes ni a la persona que aprueba cada rifa.
- Las marcas de aplicaciones las oye mal a veces («Nequi» sale «nek i»). Las reglas conocen las formas más comunes.
- Falta medir con videos reales de rifadores. Hay que hacerlo antes de abrir al público, y sumar esas frases a los ejemplos.
