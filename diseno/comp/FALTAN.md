# Compradores · componentes que quizá no traiga la base

Sale de `f1.md`, `f2.md` y `f3.md`, sin duplicados. Cuando exista `clover/SISTEMA.md` se cruza con lo que trae la base; lo que siga faltando se construye en `comp/extra.css` con los tokens de la marca. Nadie edita `clover/clover.css`.

Estos se repiten en las otras dos apps (rifadores y panel). Si la base los quiere tomar, aquí están:

## Generales (sirven en varias pantallas o apps)

| Componente | Para qué | Dónde |
| --- | --- | --- |
| Permiso previo | Explicación propia antes del diálogo de permisos del sistema. Lleva ícono en contenedor, título, para qué se usa, botón principal («Activar notificaciones» o «Continuar») y «Ahora no». Tiene una variante negada con «Abrir ajustes del teléfono» y tres formas: hoja inferior, pantalla y tarjeta en lista | C7, C13, C14, C15, C16, C21, C24, C25, C26, C27 |
| Ícono en contenedor | Ícono de 24 px en una caja de 40 px con esquina ganadora. Gris o, para éxito y ganador, verde | C2, C3, C7, C8, C11, C29 |
| Lista de datos | Pares de etiqueta y valor que no navegan (el valor en Geist o Geist Mono) | C10 a C16, C31 |
| Campo de selección | Campo que abre una hoja inferior con opciones de selección única | C5, C16 |
| Control segmentado | Dos o tres modos excluyentes («Celular» / «Correo») | C5 |
| Botón de opción | Selección única (radio) en Tinta | C23, C29, C30, C31 |
| Campo de texto, variante multilínea | Área de texto con contador en Geist Mono | C16, C20, C29 |
| Carga de archivo | Zona para subir un documento, con los estados vacío, subiendo, subido y error | C14, C16 |
| Carga de imagen | Casilla de 80 px para adjuntar capturas | C29 |
| Estado de éxito | Confirmación a pantalla completa con ícono en contenedor verde, título, dato en Mono y botón | C29 y otras confirmaciones |
| Pestañas de sección | Pestañas de texto dentro de una pantalla (no la barra de pestañas), subrayado Tinta de 2 px | C19, C26 |
| Indicador en vivo | Punto verde que pulsa, más texto, para datos en tiempo real | C2, C4 |
| Lista desplegable | Filas que se abren (reglas) | C2 |
| Contador de no leídos | Círculo Tinta con número blanco en Mono | C24, barra de pestañas |
| Selector de fecha y franja | Calendario con solo las fechas válidas, más franjas horarias | C14 |
| Recorte de foto | Pantalla negra con máscara circular, «Usar foto» y «Repetir» | C21, C27 |

## Rifas y compra

| Componente | Para qué | Dónde |
| --- | --- | --- |
| Datos clave de la rifa | Trío de rótulo y valor: «Boleto», «Sorteo» y «Boletos». Versión blanca y versión negra | C17, C1 |
| Resumen de rifa | Franja con el nombre y los datos legales en una línea | C4 |
| Barra de compra fija | Precio, botón de compra y línea de juego responsable, fija abajo | C2 |
| Galería de medios | Carrusel de fotos y video del premio con contador | C2 |
| Fila de garantía | Sello con descripción, dato del comprobante y enlace | C3 |
| Visor de comprobante | Vista previa paginada de un documento, con zoom | C3, C11 |
| Tira de rangos | Chips de bloques de 100 números con conteo de libres | C4 |
| Leyenda de estados | Muestras de Disponible, Reservado, Vendido y Tuyo | C4 |
| Chip de número | Número elegido en Mono, con × o de solo lectura | C4, C6 |
| Resumen de compra | Rifa, sorteo, números, precio, cantidad, total y titular. Tiene una variante en chat con «Sí, reservar» / «Cambiar número» | C6, C31 |
| Fila de medio de pago | Medio elegido con «Cambiar», o una opción dentro de la hoja | C6, C31 |
| Tarjeta de interés | Opción grande de dos columnas con visto bueno | C18 |

## Video (C17)

| Componente | Para qué |
| --- | --- |
| Pestañas superiores sobre video | «Para ti» / «Siguiendo», en texto blanco sin fondo |
| Columna de acciones sobre video | Seguir, guardar, compartir y preguntar, en círculos negros al 40 % con rótulo |
| Pista de deslizar | Píldora temporal que enseña el gesto |
| Indicador de avance del video | Línea blanca de 2 px |
| Botón secundario en negativo | Contorno y texto blancos sobre negro |

## Boletos y premio

| Componente | Para qué | Dónde |
| --- | --- | --- |
| Boleto, variante vertical | El boleto de la pág. 23 apilado a 358 px: cuerpo negro arriba, perforación con muescas y talón blanco abajo | C7, C10, C31 |
| Grupo de boletos por rifa | Tarjeta que agrupa los boletos de una rifa, con estado y cuenta regresiva | C9 |
| Número ganador destacado | El número en Mono 64/64 y el premio mayor con las cifras que cuentan resaltadas | C11 |
| Bloque de evidencia | Marcador de la publicación oficial, datos del sorteo y hora de confirmación | C11 |
| Tarjeta de captura | Documento o foto por capturar, con los estados por hacer, listo y repetir | C13 |
| Visor de cámara | Cámara a pantalla completa con marco de esquina ganadora. Variantes de documento, rostro (con anillo de prueba de vida) y QR | C13, C15 |
| Botón de captura | Obturador circular blanco de 72 px | C13 |
| Encabezado público | Barra negra con la firma en negativo, para usar sin sesión | C15 |
| Etiqueta de estado, variante «Anulado» | Solo en el verificador público | C15 |
| Fila de reclamo | Código en Mono, asunto, estado y fecha | C16 |

## Mensajes y asistente

| Componente | Para qué | Dónde |
| --- | --- | --- |
| Pregunta con respuesta | Pregunta pública con la respuesta sangrada y la etiqueta «Rifador» o «Respuesta automática» | C20 (y R26) |
| Separador de fecha | «Hoy · 30/11/2026» entre mensajes | C25, C26, C30, C31 |
| Dato oculto en mensaje | «[teléfono oculto]» o «[enlace de pago oculto]» en Mono sobre gris 200 | C25, C26 |
| Mensaje de sistema | Texto centrado 12/17 para eventos del grupo | C26 |
| Chip de sugerencia | Chip que envía una pregunta lista; no filtra | C25, C30, C31 |
| Publicación de canal | Tarjeta de novedad. Si la publica Clover, lleva «Dato de Clover» | C28 (y R24) |
| Burbuja del asistente | Burbuja que puede contener tarjetas, sellos y boletos, con copiar y reportar | C30, C31 |
| Indicador de pensando | Tres puntos con «Pensando…» y el botón de enviar convertido en «Detener» | C30 |

La hoja de compartir y los diálogos de permisos son del sistema operativo: no se dibujan como componentes de Clover, solo se muestran como referencia.
