# Rifadores · componentes que la base quizá no traiga

Revisado contra `clover/clover.css`, `clover/componentes.html` y `clover/iconos.svg` del 30/11/2026, 19:03 (sin `SISTEMA.md` todavía). Lo que la base ya trae (hoja, segmentado, código, cuenta regresiva, pasos, burbujas propia/ajena/asistente/automática, sugerencias, dato oculto, carga de archivo, interruptor, toast, sello, cuadrícula de números, barra de pestañas, estado del sistema, mesa móvil) **no** se repite aquí. Si la base no los incorpora, se construyen en `rifa/extra.css` con sus tokens.

## Marco nativo
1. **Zona segura inferior** (indicador de inicio, 34 px) y **teclado nativo** de maqueta (alfanumérico y numérico), con la vista ajustada encima. R2.1, R8, R23, R24, R26.
2. **Barra de resultado sobre el teclado** (cifra clave mientras se escribe el precio). R8.
3. **Pantalla previa de permiso** (ícono, para qué, «Continuar», «Ahora no»), **diálogo del sistema** de maqueta y **estado de permiso negado** con «Abrir Ajustes». R3, R7, R10, R16, R20, R22.
4. **Acciones al deslizar** en filas (Silenciar, Archivar, Marcar como leído) e **indicador de arrastrar para actualizar**. R6, R14, R22, R25.
5. **Banda sin conexión** con la hora de los últimos datos. R6, R14.

## Datos y dinero
6. **Fila de desglose** con base en segunda línea, chip y cifra Mono a la derecha (signos − y +), y **fila de total** con separador. R1, R8, R12, R17.
7. **Chips de naturaleza del dato:** «Regla legal» (borde negro) y «Supuesto» (gris 100), con versión sobre tarjeta negra. R8, R12, R17.
8. **Tarjeta inversa de cifra clave** («Pagas por adelantado») y **tarjeta de escenario** (dos cifras, en pareja). R8.
9. **Indicador de cupo mensual** (segmentos usados y libres). R6.
10. **Cifra de hecho** (Mono 28/32 con etiqueta, en cuadrícula 2 × 2) y **fila de métricas** de tres columnas. R6, R18, R21.

## Rifa y sorteo
11. **Calendario de fechas válidas:** mes con días habilitados, elegido y deshabilitados (con motivo accesible) y leyenda. R9.
12. **Línea de tiempo** con hecho, actual («Ahora», nodo negro relleno), pendiente (conector punteado) y desvío pasado. R13, R16, R17.
13. **Mapa de números por bloques:** fila de rango de 100 con barra apilada de tres patrones (sólido, rayado, vacío) y conteos; cuadrícula 10 × 10 en hoja inferior con estados por relleno, rayado y borde. R14.
14. **Resultado oficial** (número del premio mayor con las cifras que cuentan subrayadas) y **tarjeta del ganador** negra con chip «Ganador» y giro de 12°. R15.
15. **Pieza para compartir** (historia 1080 × 1920 y publicación 1080 × 1350) con la línea de juego responsable fija. R14.
16. **Firma** (área con línea base, «Borrar», «Guardar la firma») y **bloque de declaración** desplazable con casilla. R16.
17. **Rejilla de fotos** de 8 espacios con portada y progreso por foto. R7.
18. **Hoja de la pasarela** (cabecera de Clover y cuerpo ajeno). R12.

## Identidad
19. **Captura de documento con guía** (máscara, esquinas, captura automática, linterna) y **captura facial** con óvalo y anillo de progreso. R3.
20. **Casilla de consentimiento destacada** (tarjeta con borde) para datos biométricos. R3.3.
21. **Tarjeta de opción con radio** grande (título y descripción). R2, R9, R11, R12.

## Videos, mensajes y asistente
22. **Tarjeta de reglas de contenido** («Debe tener» / «No puede tener» / «Lo ponemos nosotros») con versión compacta de una línea. R20.
23. **Vista de cámara vertical** (cronómetro, voltear) y **tira de cuadros para portada**. R20.
24. **Lista de chequeo con estado** («Cumple» / «Revisar», ícono + palabra). R20, R27.
25. **Tarjeta de video** con etiqueta de cuatro estados distinguibles sin color. R21.
26. **Hoja de confirmación con antes y después** para toda acción del asistente. R20, R24, R26, R27.
27. **Fila fijada del asistente**, **banda de acceso con contador** e **indicador de no leídos** (círculo negro, número Mono). R22, R25.
28. **Tarjeta de rifa en chat, variante fija** con barra de progreso. R23, R24.
29. **Separador de fecha** en conversaciones. R23, R27.
30. **Tarjeta de novedad** del canal (autor, fecha, foto opcional, lecturas). R24.
31. **Etiqueta de rol** («Creado por ti» / «Administras»). R25.
32. **Tarjeta de pregunta** con «Responder» y «Sugerir respuesta». R26.
33. **Tarjetas estructuradas del asistente:** cálculo, sugerencia, datos detectados (con «Coincide»), lista de pendientes, guion y subtítulos. R27.
34. **Fila de registro automático** (hora, alias, pregunta, respuesta, tema o «Pasada a ti»). R28.

## Íconos que no están en `clover/iconos.svg`
micrófono, voltear cámara, linterna, firma, archivar (caja) y sin conexión. Se dibujan con la misma lógica: retícula 24, trazo 2 px, extremos redondeados.
