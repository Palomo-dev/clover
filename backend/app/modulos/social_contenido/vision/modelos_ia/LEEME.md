# Modelo que reconoce productos en los videos

Corre en el procesador del servidor. No sale a internet, no cobra y no se descarga nada al arrancar.

| Archivo | Para qué | De dónde | Licencia | sha256 (comienzo) |
| --- | --- | --- | --- | --- |
| `siglip2_base_patch16_224_q4.onnx` | Convertir una foto en números que se comparan con frases | [SigLIP 2 de Google](https://huggingface.co/google/siglip2-base-patch16-224), en ONNX por [onnx-community](https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX) (`onnx/vision_model_q4.onnx`, versión `dedd1e35`) | Apache-2.0 | `03e61be280fb2411` |
| `frases.npz` | Las frases de `../catalogo.py` ya convertidas | `python -m scripts.armar_frases_vision` | Propio | cambia con el catálogo |
| `capa.npz` | La capa entrenada por Clover: de esos números al producto | `python -m scripts.entrenar_capa_vision` | Propio | cambia al entrenar |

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
- **Tiempo:** unos 10 segundos por video, en segundo plano. La capa casi no suma.

Faltan los videos reales de rifadores: hay que repetir la medida con ellos antes de abrir al público. El tipo de contenido (`FORMATOS`) no está
medido con videos reales; con menos de 85 % no se usa.

## Qué no distingue

Un carro o una moto eléctricos se ven como los demás: solo cuentan si el rifador lo escribió. Dos productos iguales en el mismo combo tampoco se
separan: en qué segundos sale cada uno lo dice una persona.
