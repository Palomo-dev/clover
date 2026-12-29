# Modelos del rostro

Todos corren en el procesador del servidor. Ninguno sale a internet.

| Archivo | Para qué | De dónde | Licencia | sha256 (comienzo) |
| --- | --- | --- | --- | --- |
| `face_detection_yunet_2026may.onnx` | Encontrar rostros y sus cinco puntos | [OpenCV Zoo · YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) | MIT | `ebafce4e3c118d65` |
| `face_recognition_sface_2021dec_int8.onnx` | Comparar dos rostros | [OpenCV Zoo · SFace](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface) | Apache-2.0 | `2b0e941e6f16cc04` |
| `MiniFASNetV2.onnx` | Desconfiar de una pantalla o un papel (recorte 2,7) | [face-anti-spoofing](https://github.com/yakhyo/face-anti-spoofing), de [Silent-Face](https://github.com/minivision-ai/Silent-Face-Anti-Spoofing) | Apache-2.0 | `b32929adc2d9c34b` |
| `MiniFASNetV1SE.onnx` | Lo mismo con un recorte más abierto (4,0) | [face-anti-spoofing](https://github.com/yakhyo/face-anti-spoofing), de [Silent-Face](https://github.com/minivision-ai/Silent-Face-Anti-Spoofing) | Apache-2.0 | `ebab7f90c7833fbc` |

El texto lo lee RapidOCR (Apache-2.0), que trae sus modelos PP-OCR dentro del paquete de Python; el código de barras, zxing-cpp (Apache-2.0).

## Qué no hacen

No están certificados y no consultan la Registraduría. El corte de parecido que publica OpenCV para SFace es 0,363; aquí se aprueba solo desde
0,40, se rechaza por debajo de 0,22 y lo del medio lo mira una persona. Antes de abrir al público hay que medirlo con cédulas y rostros reales de
personas que lo autoricen.
