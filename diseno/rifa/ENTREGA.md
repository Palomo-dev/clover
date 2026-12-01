# Clover · Rifadores · App móvil — entrega

**Artefacto (lienzo Design):** https://claude.ai/artifact/55UJB4FL97Neyzm2a38ALd
Privado hasta que el usuario lo comparta desde el menú Compartir del artefacto.

## Qué hay

- **28 de 28 pantallas** (R1 a R28) en **139 mesas** de 390 × 844 (algunas más altas para mostrar el contenido completo), más una portada con el índice.
- Una página por flujo, en el orden del listado: Índice · Flujo 4 · Alta (30 mesas) · Flujo 5 · Crear rifa (24) · Flujo 6 · Vender y cerrar (33) · Flujo 7 · Videos, mensajes y asistente (52). En cada página, una columna por pantalla y sus estados hacia abajo. Cada mesa lleva su código, su nombre y su estado en el lienzo («R8 · Números y precio · Incumple el 40 %»).
- App nativa (iOS y Android, un solo diseño): barra de estado, indicador de inicio, barra de pestañas nativa (Inicio, Mis rifas, Crear, Mensajes, Perfil), hojas inferiores, teclados, pantallas previas de permiso con el diálogo del sistema (cámara R3, fotos R7, cámara y micrófono R20, notificaciones R4 y R22).

## Cómo se revisó

- Cada mesa se miró renderizada en local (mismo `clover.css`, `clover-fuentes.css` y `extra.css` que el lienzo) con captura y con `rifa/p/_base.js` → `revisar()`, que mide el verde y busca desbordes y texto cortado.
- **Verde máximo: 2,4 %** (R4 Aprobada). Todas las demás mesas por debajo de 1,2 %.
- Los avisos que quedan son intencionales: filas que se deslizan (chips, sugerencias, carrusel de piezas) que asoman a propósito, vistas previas truncadas con «…» y la fila deslizada de R22.
- Las 140 mesas del lienzo pasan `rifa/validar.py` (marcado cerrado, sin `{{`, sin scripts).
- **No pude ver el lienzo publicado**: el navegador integrado pide iniciar sesión en claude.ai. El lienzo usa los mismos archivos que la revisión local; conviene abrirlo una vez y confirmar que cargan Geist, los íconos y los logos.

## Lo que más cuida el encargo

- **R1:** abre en negativo y sube una hoja blanca con las seis reglas legales, cada una con su porqué en tono de protección, y un ejemplo con números ($ 80.000.000 emitidos, $ 11.200.000 de derechos, premio mínimo $ 32.000.000).
- **R8, simulador:** pagas por adelantado $ 18.240.000 (derechos $ 11.200.000 + comisión $ 6.400.000 + póliza $ 640.000); si vendes todo te quedan $ 59.440.000 (ganancia estimada $ 27.440.000); si vendes el 60 %, $ 35.408.000 (ganancia estimada $ 3.408.000). Chips «Regla legal» (14 % y 40 %) y «Supuesto» (comisión 8 %, póliza 2 %, pasarela 2,9 %). Variante que incumple el 40 % con $ 90.000.
- **R9:** calendario que solo habilita los viernes de la Lotería de Medellín a más de 30 días (11, 18 y 25/12/2026; 01, 08, 15, 22 y 29/01/2027).
- **R13:** línea de tiempo con el paso actual marcado sin depender del color (nodo relleno, «Ahora», detalle).
- **R20:** reglas de contenido a la vista en todos los estados (tarjeta completa y luego franja compacta).
- **R23:** sugerencias de la IA en chips de borde discontinuo con «Sugerida por el asistente · Inteligencia artificial», que solo llenan el compositor; avisos fijos cuando se oculta un teléfono o un enlace de pago; respuestas automáticas marcadas.

## Decisiones propias

1. **Porcentajes:** comisión 8 % y pasarela 2,9 % (los del panel), póliza 2 % del premio; todos supuestos. La comisión se adelanta sobre el total emitido y se ajusta a lo vendido, igual que los derechos del 14 %, para que R12 cobre derechos y comisión.
2. **Numeración:** boletos siempre con cuatro cifras; cuentan las 2, 3 o 4 últimas cifras del premio mayor según la rifa tenga 100, 1.000 o 10.000 boletos. Premio mayor 5427 → gana el N.º 0427 (Laura Restrepo).
3. **Ganador no vendido (supuesto):** se sortea de nuevo entre los vendidos con el siguiente sorteo de la misma lotería.
4. **Cierre:** 900 boletos vendidos; desembolso $ 71.672.000, neto $ 53.432.000, después del premio $ 21.432.000; transferido el 27/01/2027 tras doble aprobación.
5. **Navegación:** «Crear» abre una hoja «¿Qué quieres crear?» (una rifa o un video); la raíz de Perfil lista perfil público, videos, historial, datos bancarios, grupos y respuestas automáticas.
6. **Mandan la base y SISTEMA.md** sobre las medidas de las especificaciones: márgenes 16 px, cabecera 56 px, «Autorizada», «Verificado», «Pagado», «Publicado» y «Transferido» en Verde Texto sin fondo; paso actual en verde y hechos en negro.
7. **Burbuja automática** a la derecha, blanca y con borde continuo; el borde discontinuo queda reservado a lo que sugiere la IA.
8. **Mesas altas** en el Flujo 5 (R7a, R8a, R9a, R10a, R12a pasan de 1.700 px) para que el desglose se lea completo; en los demás flujos, mesas de 844 «desplazadas».
9. Lo que la base no traía quedó en `rifa/extra.css` (común) y `e4.css` … `e7.css` (por flujo): marco de cámara (R3), simulador (R8), calendario (R9), mapa de 1.000 números por bloques con cuadrícula mini (R14), firma (R16), teclados, diálogo del sistema y pantallas de permiso. Nadie editó `clover/clover.css`.

## Qué cambiaría en Android

- Botón atrás del sistema en lugar del gesto o el chevrón; cierra hojas y diálogos.
- Barra de navegación del sistema bajo la barra de pestañas o la barra de acción, en blanco con íconos negros.
- Diálogos de permiso, selectores de fecha y hojas inferiores con el estilo Material del sistema; Gboard con tecla de confirmar en lugar de «Listo».
- Compartir con la hoja de Android; documentos y términos en una pestaña personalizada del navegador (Custom Tab).
- Notificaciones: el permiso solo se pide desde Android 13; antes viene concedido.

## Lo que falta o quedó débil

- Estados no dibujados: cargando, sin conexión y error en la mayoría de pantallas; «Calculando» en R8; borrador y sin cupo en el Flujo 5; pago rechazado en R12; propuesta de entrega enviada o confirmada en R16; pago devuelto en R17; vacío de R18; visor de cámara de R20 y permisos negados en R7 y R20.
- Las piezas para compartir de R14 son miniaturas reducidas: su texto no se lee a ese tamaño.
- Cifras en Geist Mono dentro de texto de 12 px dejan un espacio ancho antes del «%».
- Pendiente del equipo legal: la redacción de las seis reglas de R1, la declaración jurada y la petición de tarjeta de propiedad de R16.
- Sin decidir: si el teléfono de la ganadora se muestra en R16 o la entrega se coordina solo por Mensajes.

## Archivos

- Especificaciones: `rifa/f4.md` … `rifa/f7.md`; datos comunes: `rifa/COMUN.md`; cambios para la web: `rifa/CAMBIOS.md`; componentes faltantes: `rifa/FALTAN.md`.
- Pantallas locales: `rifa/p/R01.html` … `rifa/p/R28.html` y `rifa/p/Portada.html`; estilos `rifa/extra.css`, `rifa/e4.css` … `rifa/e7.css`; íconos `rifa/i4.svg`, `i6.svg`, `i7.svg`.
- Para volver a publicar: `python rifa/armar.py <carpeta>` → `python rifa/validar.py <carpeta>` → `python rifa/lienzo.py <carpeta>` y publicar `project/` en el mismo enlace.
