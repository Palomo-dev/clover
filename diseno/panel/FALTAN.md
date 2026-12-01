# Panel · componentes que la base no trae (revisado contra `clover/clover.css` del 30/11/2026 19:03)

Lo que está en esta lista se construye en `panel/extra.css` con prefijo `px-` (panel extra), usando solo tokens `--cl-*`. Si la base lo agrega después, se borra de `extra.css` y se usa el de la base. Nadie edita `clover/clover.css`.

Ya existen en la base y **no** se rehacen: menú lateral (`.cl-menu-lateral`), mesa 1440 (`.cl-mesa-panel`), cola + detalle (`.cl-panel-area`, `.cl-panel-cola`, `.cl-detalle`, `.cl-acciones`), tabla (`.cl-tabla`), datos (`.cl-datos`), documentos (`.cl-documentos`), cifra del tablero (`.cl-cifra`), solo lectura (`.cl-solo-lectura`), banda de ensayo (`.cl-banda-ensayo`), aviso (`.cl-toast`), burbuja del asistente, etiquetas, botones, campos, código de 6 cifras, estados vacío/carga/error, y los íconos candado, descargar, ojo, notificaciones, filtro, documento, ordenar, cerrar, video, reportar, mensajes, usuarios, perfil, reproducir, volumen, check, alerta, historial, bitácora, auditar, asistente, autorización, póliza, factura, finanzas, entregas, tablero, ajustes.

| Componente | Para qué | Pantallas | Prioridad |
| --- | --- | --- | --- |
| Barra superior del panel, 64 px | Buscador global con tecla `/` y campana con número | A2–A16 | Alta |
| Diálogo modal de escritorio 480 / 560 px con velo | Confirmaciones con texto, motivo, casillas y dos botones | Todas | Alta |
| Campo de motivo | Lista predefinida + texto libre obligatorio + contador; error en rojo funcional | A3–A9, A11, A13–A15 | Alta |
| Bloque «Sugerencia del asistente» | Gris 50, ícono `asistente`, acción sugerida, motivo, confianza en Mono, pie «Es una sugerencia. Decide una persona.» | A2–A4, A7–A9, A13–A16 | Alta |
| Bloque de doble aprobación | «Aprobación 1 de 2 · persona · fecha hora · Falta la segunda aprobación» | A4, A6, A7, A11, A15 | Alta |
| Botón deshabilitado con razón | Botón gris + candado + frase con persona y porqué (separación de funciones) | A4–A7 | Alta |
| Lista de chequeos de reglas | Regla · dato · Cumple / No cumple / No aplica · confianza | A4, A13, A16 | Alta |
| Comparador de dos fuentes / lado a lado | Resultado del sorteo (A6), Clover frente a pasarela (A7), respuesta original frente a corregida (A16) | A6, A7, A16 | Alta |
| Historial compacto | Fecha hora · persona · acción + «Ver todo en la bitácora» | A3–A9, A13–A15 | Media |
| Ingreso de escritorio en negativo | Pantalla partida, campo y código en negativo con error | A1 | Media |
| Medidor de puntaje con umbral | Barra negra 96 × 4 con marca de umbral | A3 | Media |
| Visor de documento y selfie | Ampliar, girar, comparar | A3, A8, A12 | Media |
| Calendario mensual compacto | Sorteos por día, hoy, por confirmar | A6 | Media |
| Plazo en días hábiles | «11 de 15 días hábiles» con barra negra | A5 | Media |
| Desglose contable y fila de totales | Líneas con monto a la derecha, total con regla negra | A7, A12 | Media |
| Selector de rango de fechas y filtro múltiple | Bitácora y fiscalización | A10, A12 | Media |
| Panel lateral superpuesto 480 px | Detalle sobre tablas a todo el ancho | A10, A12 | Media |
| Matriz de permisos y fila de configuración | Roles × permisos; valor con sufijo y cambio pendiente | A11 | Media |
| Barra de cambios sin guardar | Fija abajo con conteo | A11 | Media |
| Huella de integridad | Mono 64 caracteres con candado | A10 | Baja |
| Vista previa de video vertical de escritorio | Marcador 9:16 de 252 × 448 con controles y marcas de hallazgo; tira de fotogramas | A13, A14 | Alta |
| Transcripción con marcas de tiempo | Tiempo en Mono + texto con hallazgo subrayado | A13, A14 | Media |
| Hilo de chat del panel con mensaje resaltado | Burbujas neutras, autor y hora, resaltado con borde negro 2 px | A9, A14–A16 | Alta |
| Dato enmascarado | Mono con candado 16 px: «[teléfono bloqueado]», «300 *** **45» | A9, A14–A16 | Media |
| Selector de sanción | Advertencia / Suspensión / Expulsión, duración y fecha de fin | A14, A15 | Media |
| Cita de apelación o queja | Barra negra 3 px, gris 50, autor y fecha | A15, A16 | Baja |
| Ficha de usuario y de grupo | Iniciales, alias, id, tipo, estado | A3, A9, A14–A16 | Media |
| Barra de uso de límite | Negra sobre gris 100, % en Mono, sin verde | A16 | Baja |
| Aviso «otra persona lo está revisando» | Gris 50 bajo la cabecera | A13 (sirve en todas las colas) | Baja |

Ícono que falta y que **no** se dibuja: la «chispa». El ganador oficial es una estrella de cuatro puntas, así que una chispa para la inteligencia artificial confundiría «sugerencia» con «ganador». Se usa el ícono `asistente` de la base.
