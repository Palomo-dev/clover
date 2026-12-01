# Clover · Rifadores · Web — entrega

**Artefacto (Design):** https://claude.ai/artifact/HPQgsCpoG69G54TzUi1SGa  · «Clover · Rifadores · Web» · versión 5 del 30/11/2026. Es privado: solo lo abre su dueño hasta que se comparta desde el menú Compartir.

## Qué hay

105 mesas, más una portada, agrupadas por flujo en el orden de `encargo/pantallas.md`. Cada pantalla es una columna: la mesa principal de 1440 arriba, sus estados debajo en el orden de la historia, y las de 390 a la derecha.

- **Las 28 pantallas a 1440:** de R1 a R28.
- **Las 5 pantallas a 390:** R1, R2, R6, R13 y R14.
- **67 estados a 1440:** todos los que tienen mesa propia en `f4.md` a `f7.md`. Entre ellos los errores, vacíos, diálogos de confirmación, permisos del navegador y variantes de R2 a R28.
- **5 estados a 390:** R1 desplazada, R2.1 con el código y con el código incorrecto, R13 autorizada y R14 con el bloque abierto.
- **Verde:** el máximo medido fue 0,5 % de la pantalla.
- **Alto máximo:** 1600 a 1440 y 1800 a 390, cumplido en todas.
- **Revisión:** se miró cada mesa renderizada, buscando texto cortado, desbordes, contraste y alineación.
- **Cifras:** cuadran al peso con `rifa/COMUN.md` vigente. Por adelantado se pagan $ 18.240.000, el desembolso es de $ 71.672.000, y la comisión (8 %), la póliza (2 %) y la pasarela (2,9 %) llevan la marca «Supuesto».

## Archivos

| Ruta | Qué es |
| --- | --- |
| `base.md` | Armazón web: menú lateral, retícula, puntos de quiebre, plantillas, invitación a la app |
| `f4.md` … `f7.md` | Especificación de cada flujo (disposición a 1440 y 390, textos, estados) |
| `construir.md` | Reglas para construir las mesas |
| `src/*.html` | Fuente de cada mesa (solo el contenido) |
| `project/*.dc.html`, `project/canvas.json` | Lo publicado en el artefacto |
| `extra.css` (copia en `project/extra.css`) | Lo que `clover.css` no cubre: marco web (`w-`) y una sección por flujo (`w4-` a `w7-`). `clover/clover.css` no se tocó. |
| `extra-base.css` | Parte común de `extra.css`, antes de fundir los flujos |
| `armar.py`, `ensamblar.py` | Arman las mesas, toman las fotos y escriben el lienzo |
| `fotos/*.png` | Captura de cada mesa |

## Faltan o quedaron débiles

- **Estados sin mesa:** solo los que la especificación deja «sin mesa» a propósito. Son variantes que no cambian la pantalla lo suficiente: cargando, sin conexión, solo lectura, pago devuelto y acta con observaciones en R14 a R17, y la cédula con cámara web en R3.
- **Corregido en esta vuelta:**
  - R6 a 1440 se rehízo sin blanco sobrante, con rifas activas, ventas de hoy, cupo y pendientes.
  - R14 a 390 bajó de 2040 a 1800.
  - R16 Validada ganó aire abajo.
  - R14 a 1440 lleva la línea de juego responsable en «Comparte tu rifa».
  - En R17, «Transferido» va en Verde Texto, con la nota de doble aprobación.
  - En R12 se añadió el chip «Regla legal».
  - En R2, la cuenta regresiva del código incorrecto quedó en 00:32.
  - La burbuja de respuesta automática es blanca con borde continuo.
  - Los tres últimos cambios siguen a `rifa/CAMBIOS.md`.
- **Alto libre:** varias mesas usan alto libre para que no se corte nada. En el navegador esas columnas se desplazan.
- **Textos cortados a propósito:** en la vista previa de R19, la última pestaña queda cortada (en el celular esas pestañas se desplazan de lado). En la bandeja, los nombres largos terminan en puntos suspensivos.
- **El símbolo %:** en Geist Mono, el espacio de «14 %» se ve ancho.
- **Textos que siguen ⟨pendiente rifa/⟩ porque `rifa/` aún no los trae:**
  - R14: la columna «Números»; en el panel del comprador, «Boletos», «Comprado», «Total» y «Escribirle a laura.r».
  - R15: «Mapa al cierre».
  - R16: «Disponible cuando acuerden la entrega».
  - R18: siete rifas anteriores inventadas.
  - R23: «Sus boletos en esta rifa».
  - R24: «Quiénes la reciben».
  - R25: hilo, contexto y descripción del grupo, y «Buscar miembros».
  - R27: los títulos «Sugerencias» y «Para tu video».
- **Textos propuestos por la web en esta vuelta:**
  - R6: la nota «Foto del premio».
  - R3: «Cámara web» dentro del óvalo de la selfie.
  - R10: «Pesa más de 10 MB», «Por corregir» y «Lista · Sin cambios».
  - R18: los encabezados de la tabla de casos (Caso, Estado, Fecha).
  - Ejemplos de error y de vacío: «Motos del Valle Cali» y la descripción con teléfono en R19, `pagos.ejemplo.co/mt03` en R23, la novedad con teléfono en R24, la respuesta con promesa en R26, el contador «Respondidas 27» en R26, y «Guion» y «Subtítulos» en R27.
- **No se pudo ver el lienzo en vivo:** el navegador integrado pide iniciar sesión. Las mesas se revisaron con el mismo HTML renderizado en Edge. Los íconos van incrustados en cada mesa, sin sprite, y los estilos se enlazan como archivos del artefacto. Si algo se ve distinto en el lienzo, ese es el primer lugar que hay que mirar.

## Decisiones propias

1. **Menú lateral:** mide 272 px, el mismo `--cl-menu-lateral` del panel. Lleva arriba el botón «Crear rifa» (la pestaña Crear de la app convertida en acción). Los grupos Contenido, Herramientas y Cuenta exponen Videos, Preguntas, Asistente, Respuestas automáticas, Historial y Datos bancarios. El ítem activo nunca es verde.
2. **Crear rifa en modo enfoque:** el menú se reduce a un riel de 72 px y quedan tres columnas: pasos (248 px), formulario y simulador (376 px) siempre visible.
3. **Alta (R1 a R5):** columna negra de 560 px con el avance vertical y columna blanca de trabajo («negro para entrar, blanco para elegir»).
4. **Las hojas inferiores de la app:** pasan a diálogos centrados o a paneles laterales derechos. Los gestos de deslizar pasan a acciones al pasar el cursor o a menús.
5. **Cámara:** R3 y R20 ofrecen la cámara web y, como alternativa, «Continúa en tu celular» con QR. El permiso del navegador se dibuja como paso propio. El dominio `clover.co` es un marcador, el mismo que usa la app en sus enlaces.
6. **Web en celular:** cabecera web con logo, campana y menú, sin barra de pestañas nativa ni barra de estado. La invitación a la app es una banda gris descartable: «Sigue tus rifas desde la app de Clover.» con el botón «Abrir la app». En R1 y R2 es solo un enlace al pie.
7. **Mapa de 1.000 números:** diez bloques de 100 con el bloque abierto al lado. Los vendidos van en negro, nunca en verde; el ganador de R15 sí va en verde.
8. **El asistente:** tiene página propia (R27) y además se abre como panel de 400 px sobre cualquier pantalla. En crear rifa reemplaza al simulador.
9. **Cifras:** siguen el `rifa/COMUN.md` vigente, con comisión del 8 % y pasarela del 2,9 %, iguales a las del panel, y no el 5 % y 3,5 % iniciales.
10. **Cierre de ventas:** a las 20:00 del 15/01/2027, como en la app. `comp/f2.md` dice 18:00, y hay que unificarlo.
