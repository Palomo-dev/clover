# Clover · Compradores · App móvil · entrega

**Artefacto (Design):** https://claude.ai/artifact/QVXdMf2TQwHTxLLApScZAM
Es privado hasta que el usuario lo comparta desde el menú Compartir.

## Qué hay

- Las **31 pantallas (C1 a C31)** en **111 mesas de trabajo** de 390 px, más una portada. Las mesas son la pantalla principal de cada una y sus estados clave. Cada mesa lleva en el lienzo su código, nombre y estado (por ejemplo «C4 · Selector de números · Normal»).
- **Agrupadas por flujo**, con un título por fila y en el orden de `encargo/pantallas.md`:
  - Flujo 1 · Descubrir y comprar (C17, C18, C1 a C8): 31 mesas
  - Flujo 2 · Seguir y ganar (C9 a C16): 41 mesas
  - Flujo 3 · Perfiles, mensajes y asistente (C19 a C31): 39 mesas
- Las pantallas largas (ficha completa, detalle de boleto, asistente, compra guiada…) van en mesas de alto libre, para que se vea todo el contenido.
- **Construcción:** con `clover/clover.css` y los componentes de la base, más `comp/extra.css` y `comp/x1.css`, `x2.css` y `x3.css` para lo que la base no trae. Por ejemplo, el visor de cámara y el escáner de QR (`c2-camara`), el formulario de la pasarela en el chat (`c3-pasarela`), la cuadrícula de 1.000 números (`c1-…`) y el indicador de inicio (`cx-inicio`). Nadie editó `clover/`.
- **Especificación:** `comp/f1.md`, `f2.md` y `f3.md`. Los datos y acuerdos comunes están en `comp/CONTEXTO.md`, y los cambios de texto para la web en `comp/CAMBIOS.md`.

## Cómo se revisó

- Cada mesa se miró renderizada en Chrome a 390 px con las fuentes reales (`python comp/armar.py ver …`, capturas en `comp/ver/`). Se corrigieron texto cortado, desbordes, contraste y alineación.
- **Verde:** ninguna mesa pasa del 10 %. El máximo es 5,24 % (C6, por el botón «Pagar $ 80.000»), seguido de C17 con 5,09 %. La medición se hace por píxeles sobre cada captura.
- **Juego responsable:** la línea «Juega con responsabilidad · +18 · Aplican condiciones» va en todas las pantallas donde se compra o se llega a comprar: C17, C1, C2, C3, C4, C5, C6, C7, C8, C19, C26, C28, C30 y C31.
- **Pantallas críticas:**
  - **C17:** la mitad superior del video queda libre. Premio, precio, porcentaje vendido, sello de garantías, rifador y autorización van abajo sobre un degradado.
  - **C2:** versión completa de alto libre y versión con la barra de compra fija.
  - **C4:** bloques de 100 números en celdas de 64 × 48, con tira de rangos, buscador, botón al azar y leyenda. «Tuyo» va en negro y los estados se distinguen sin color.
  - **C7, C10 y C31:** el mismo boleto vertical de la página 23 del manual.
  - **C30 y C31:** el asistente se identifica como inteligencia artificial y la pasarela va en un contenedor aparte, rotulado «Pasarela de pagos» y sin esquina ganadora.
- **Límite de la revisión:** el lienzo publicado no se pudo mirar en vivo, porque el navegador integrado pide iniciar sesión en claude.ai. Lo que se revisó son las vistas locales, hechas con los mismos archivos de estilos. Para el lienzo, los íconos del sprite se incrustan en cada mesa, así no dependen de referencias externas.

## Qué cambiaría en Android

El diseño es uno solo; esto lo maneja el sistema o el desarrollo, sin textos nuevos:

- **Botón o gesto atrás del sistema (desde cualquiera de los dos bordes):** cierra primero lo que esté encima (teclado, hoja inferior, diálogo) y después vuelve. Tiene equivalencias por pantalla:
  - C17: va al primer video y luego sale de la app.
  - C18 en el primer ingreso: equivale a «Omitir».
  - C5: retrocede un paso.
  - C6 con la pasarela abierta: pregunta «¿Cancelar el pago?».
  - C7 y C8: cierra.
  - C13 mientras envía las fotos: no hace nada.
  - C15 abierto desde un QR: sale de la app.
  - C27 y C29 con datos escritos: pregunta «¿Descartar…?».
  - C31 con el pago en proceso: no hace nada y muestra «No cierres esta pantalla.».
- **Zona segura inferior:** unos 24 px con navegación por gestos y 48 px con los tres botones clásicos. La barra de pestañas y los pies fijos se apoyan siempre sobre ella.
- **Permisos:**
  - Notificaciones: el diálogo solo existe desde Android 13. En versiones anteriores se omiten el Permiso previo y la tarjeta de C24, y los avisos quedan activos (se apagan en C16).
  - Cámara: ofrece «Solo esta vez». Tras dos negativas se pasa directo al estado negado con «Abrir ajustes del teléfono».
- **Fotos y compartir:**
  - El selector de fotos del sistema no pide permiso de galería.
  - Guardar el boleto en fotos no pide permiso desde Android 10.
  - La hoja de compartir es la de Android; el contenido compartido es el mismo.
- **Código por SMS:** se lee con la API de recuperación de SMS, sin permiso de mensajes. En iOS sale como sugerencia sobre el teclado.
- **Diálogos:** los de Clover se ven igual en ambas plataformas; solo los de permisos son del sistema.
- **Barra de estado:** se pinta del color de la pantalla (negra en C17, C15 y los visores de cámara).
- **Otros ajustes:**
  - «Arrastrar para actualizar» usa el indicador circular de Android.
  - Los enlaces del QR usan App Links en Android y enlaces universales en iOS.
  - Nequi y Daviplata pueden abrir su app y volver por enlace profundo.

## Lo que quedó débil o falta

- **Estados que solo están en la especificación, sin mesa propia:**
  - C17: hoja «Más», pista de deslizar, «Siguiendo» vacío.
  - C2 y C3: cargando y error.
  - C4: cargando, sin conexión y diálogo «Tomado justo al reservar».
  - C5: hoja «Tipo de documento».
  - C7: varios boletos y ensayo.
  - C8: número ya tomado.
  - C9 y C10: sin conexión y QR a pantalla completa.
  - C13: enviando y aprobada.
  - C15: anulado.
  - C16: detalle de reclamo y cerrar sesión.
  - C30: pensando y sin conexión.
  - C31: pago rechazado y reserva vencida.
- **Chats de 844 px** (C26, C31-a, C31-b, C30-b): quedan anclados al último mensaje, así que el principio del hilo se corta arriba, como en la app real.
- **Burbujas del asistente:** los botones de copiar y reportar miden 40 px (área táctil menor a 48), y las burbujas que llevan tarjetas quedan con borde doble.
- **Maquetas en CSS:** la escena de cámara de C13 y C15 y el teclado de C20 son maquetas simples.
- **Línea de juego responsable:** con `cl-responsable` (mono 12) ocupa dos líneas en 358 px.
- **Banda de ensayo:** usa el marcado de la base, «ENSAYO · Ninguna compra es real.», y no el texto acordado «Entorno de ensayo · Ninguna compra es real».
- **No hay pantalla de bienvenida** en el listado. El botón «Verificar un boleto» que lleva a C15 sin cuenta debe ir allí.

## Decisiones propias

- **Datos de ejemplo añadidos** (están en `CONTEXTO.md` y en las notas compartidas):
  - Rifadores del iPhone (Celulares del Eje S.A.S.) y de la Nevera y el Televisor (Electro Hogar Cali S.A.S.).
  - Resultado de la Nevera, que gana Laura con el 0058, y del Televisor, que no gana (su boleto era el 0012; ganó el 0076).
  - Dos rifas más en venta: «Portátil 14 pulgadas» y «Lavadora 20 kg».
  - Cierre de ventas a las 18:00 del día del sorteo.
  - Reserva de 10 minutos, plazo de 30 días para reclamar y códigos `CLV-0427-7KQ2` / `CLV-0058-3MZ8`.
- **Números de boleto:** siempre de cuatro cifras. En el boleto, el titular va como «Laura R.», como el «Nombre A.» del manual.
- **C4:** máximo 10 números por compra. La reserva empieza al tocar «Reservar», antes de iniciar sesión.
- **C17:** «Elegir números» lleva directo a C4. La barra de pestañas va en negativo y opaca.
- **C11 cuando Laura gana:** la acción principal es «Reclamar mi premio» y «Ver la evidencia» pasa a secundaria.
- **Permisos:** las notificaciones se piden primero después de la primera compra (C7) y, si no, en C24. Un solo componente, «Permiso previo», con tres formas.
- **Medidas de la base:** se usaron su barra de pestañas (64 + 20 px) y su escala tipográfica, aunque la especificación decía otra cosa.
- **Asistente:** no tiene «Bloquear», solo «Reportar una respuesta». Falta confirmarlo con producto.
- **Pendiente de legal:** impuesto sobre el premio, número ganador no vendido, premio no reclamado y si hay que publicar el nombre de quien gana.
