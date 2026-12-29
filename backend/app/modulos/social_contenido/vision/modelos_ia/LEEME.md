# Modelo que reconoce productos en los videos

Corre en el procesador del servidor. No sale a internet, no cobra y no se descarga nada al arrancar.

| Archivo | Para qué | De dónde | Licencia | sha256 (comienzo) |
| --- | --- | --- | --- | --- |
| `siglip2_base_patch16_224_q4.onnx` | Convertir una foto en números que se comparan con frases | [SigLIP 2 de Google](https://huggingface.co/google/siglip2-base-patch16-224), en ONNX por [onnx-community](https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX) (`onnx/vision_model_q4.onnx`, versión `dedd1e35`) | Apache-2.0 | `03e61be280fb2411` |
| `frases.npz` | Las frases de `../catalogo.py` ya convertidas | `python -m scripts.armar_frases_vision` | Propio | cambia con el catálogo |

Las marcas escritas las lee RapidOCR y las caras las cuenta YuNet: los dos ya estaban en `identidad/`. De una cara solo se usa que hay una; no
se compara con nadie ni se guarda.

## Cuánto acierta

Medido el 2026-12-28 con fotos libres de Wikimedia Commons, que no se guardan aquí:

- **162 fotos de 35 productos**, sabiendo la categoría (como pasa siempre: la declara el rifador). Con 85 % de seguridad o más contesta en 94 y
  acierta en 92 (98 %). Entre 50 % y 85 % acierta en 30 de 39: por eso esas las confirma una persona.
- **37 videos armados con esas fotos** (y dos combos): con 85 % o más acierta en 29 de 30; el que falló fue una camioneta de platón con el
  platón cubierto, que se ve como una SUV. En los dos combos dijo bien en qué segundos sale cada premio.
- **Tiempo:** unos 10 segundos por video, en segundo plano.

Son fotos de Commons y videos armados con ellas, no videos de rifadores: hay que repetir la medida con videos reales antes de abrir al público.
El tipo de contenido (`FORMATOS`) no está medido con videos reales; con menos de 85 % no se usa.

## Qué no distingue

Un carro o una moto eléctricos se ven como los demás: solo cuentan si el rifador lo escribió. Dos productos iguales en el mismo combo tampoco se
separan: en qué segundos sale cada uno lo dice una persona.
