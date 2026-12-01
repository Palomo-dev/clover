# Clover · Panel · entrega

**Artefacto (tipo Design):** https://claude.ai/artifact/77SGxuJ2prrju49xoBRSCp
Privado hasta que el usuario lo comparta desde el menú Compartir.

## Qué hay

Están las 16 pantallas (A1 a A16) en **48 mesas de trabajo de 1440 × 900**, en el orden del listado y en tres filas de grupo con su título:

- **Operación · A1 a A6**
- **Dinero y control · A7 a A12**
- **Moderación e inteligencia artificial · A13 a A16**

Cada pantalla tiene una fila propia: la mesa principal y sus estados clave a la derecha. El nombre de cada mesa lleva el código y el nombre de la pantalla.

| Pantalla | Mesas |
| --- | --- |
| A1 Ingreso | Principal · Paso 2, código · Cuenta bloqueada |
| A2 Tablero | Principal · Descartar alerta con motivo · Cargando |
| A3 Perfiles | Principal · Rechazar con motivo · Comparar lado a lado |
| A4 Revisión de rifas | Principal · Devolver con motivo · Reabrir con doble aprobación |
| A5 Autorizaciones | Principal · Radicar (modo Aliado) · Ensayo, modo Simulado |
| A6 Sorteos | Principal · Fuentes que no coinciden · Corrección con doble aprobación |
| A7 Finanzas | Principal · Conciliación con diferencia · Quien pide no aprueba |
| A8 Entregas | Principal · Entrega vencida · Cerrar entrega |
| A9 Reclamos y fraude | Principal · Alerta de fraude · Bloqueo en chat |
| A10 Bitácora | Principal · Exportar · Detalle de un registro |
| A11 Configuración | Principal · Aprobar cambio pendiente · Guardar cambios |
| A12 Fiscalización | Principal · Exportar un reporte · Ver un comprobante |
| A13 Moderación de videos | Principal · Rechazar con motivo · Cola vacía |
| A14 Reportes | Principal · Sancionar · Reporte de grupo |
| A15 Sanciones | Principal · Segunda aprobación de expulsión · Suspendidos |
| A16 Calidad del asistente | Principal · Consumo por usuario · Respuesta automática reportada |

## Reglas del panel y dónde se ven

- **Menú lateral idéntico** en A2 a A16, con los pendientes de cada cola (23, 14, 9, 3, 18, 6, 11, 37, 21, 5, 12; total 159, igual que el tablero). Lo genera un solo armador, así que no puede variar entre mesas. A12 muestra el menú del rol de la autoridad con «Solo lectura».
- **La inteligencia artificial solo sugiere:** el bloque «Sugerencia del asistente» lleva motivo, confianza en Mono y el pie «Es una sugerencia. Decide una persona.», y los botones de decidir van aparte. Aparece en A2, A3, A4, A5, A7, A8, A9, A13, A14, A15 y A16.
- **Doble aprobación con motivo:**
  - reabrir una rifa (A4-2);
  - corregir un resultado (A6-2);
  - desembolso de más de $ 20.000.000 (A7);
  - cambio de porcentajes (A11, A11-1);
  - expulsión (A15-1).
- **Separación de funciones:**
  - A6: Andrea Gómez aprobó la rifa, así que «Confirmar el resultado» queda bloqueado con su razón y confirma Daniel Cárdenas.
  - A7-2: quien pide un desembolso no lo aprueba.
- **A6:** el resultado se captura de dos fuentes independientes (publicación oficial y grabación de la transmisión), cada una con quién la capturó y a qué hora. Si no coinciden, la confirmación se bloquea (A6-1).
- **A5:** cada trámite muestra su modo del operador (Simulado, Aliado o Propio). La banda de ensayo aparece solo en A5-2.
- **A12 es de solo lectura:** no tiene barra de acciones ni botones que cambien datos; solo se puede consultar, filtrar, ver comprobantes y exportar.
- **Verde:** lo medí en cada captura y el máximo fue 0,14 % de la mesa (A8, por la etiqueta «Ganador»). En las demás mesas, el único verde es la hoja del logo.

## Cómo se revisó

Cada mesa se armó con `panel/armar.py` y se fotografió en Chrome sin interfaz a 1440 × 900 (`panel/vista/`). Los constructores corrigieron texto cortado, desbordes, filas dobladas, contraste y alineación. Después revisé el conjunto en hojas de contactos y algunas mesas de cerca. Las capturas salen de los mismos archivos que se publicaron.

**No lo vi en vivo dentro del artefacto:** el navegador integrado pide iniciar sesión en claude.ai. Si alguna mesa sale sin estilos o en blanco en el lienzo, lo más probable es que el tipo Design no esté cargando las hojas `clover.css`, `clover-fuentes.css` y `extra.css` por ruta relativa. En ese caso hay que subirlas como recursos y cambiar los enlaces.

## Qué quedó débil

- **Alto fijo de 900 px:** en varios detalles de 432 px (A4, A5, A7, A8) y en A11, lo secundario queda debajo del pliegue, dentro de su zona con desplazamiento. En A11, la matriz de permisos completa casi no se ve.
- **Faltan pestañas de A7:** Derechos, Comisiones, Devoluciones y Contracargos no tienen mesa propia. La doble aprobación de una devolución de dinero está especificada en `g2.md`, pero no se dibujó; la regla se ve en el desembolso.
- **A14:** el diálogo de sanción se dibujó solo con «Suspensión» elegida; la variante «Expulsión» no tiene mesa.
- **A2:** en la tarjeta de alertas se ven unas 1,5 de las 5 alertas; el resto se desplaza.
- **Nombres largos** de rifas y rifadores se cortan con «…» en las colas.
- **A3-2:** no hay ícono de girar en la base, así que el botón va solo con texto.

## Decisiones propias

- **Retícula de la base:** menú de 272 px, cola de 736 y detalle de 432, ampliado a 640 en A3, A6, A13 y A16. Sin barra superior: el buscador va en cada cola y las alertas viven en el tablero.
- **El momento de la historia** es el viernes 04/12/2026 a las 10:42. Anoche jugó la Lotería de Bogotá (la Nevera Samsung 400 L está «Sorteo por confirmar») y hoy juega la de Medellín.
- **Comisión de Clover** del 8 %, **pasarela** del 2,9 % (en A11 hay un cambio pendiente a 3,1 %) y **pago al rifador** solo con la entrega cerrada.
- **Modo del operador:** Propio para la Lotería de Medellín, Aliado para Manizales, Bogotá y Boyacá, y Simulado solo en el entorno de ensayo.
- **Cada sorteo lo manejan tres personas** (fuente 1, fuente 2 y confirmación), y ninguna aprobó la rifa.
- **Ícono de la sugerencia:** el `asistente` de la base, no una chispa, para no confundirlo con la estrella de «ganador».
- **Etiquetas:** «Autorizada», «Conciliado» y «Premio entregado» van en Verde Texto sin fondo, como dice la base. El fondo verde es solo para «Ganador». Los riesgos van en tinta, nunca en rojo.
- **Registro único** de rifas, usuarios y equipo en `panel/COMUN.md` §11. g1 añadió además RF-00137, RF-00140 y RF-00160 para la pestaña de rechazadas de A4.

## Archivos

- **Especificación:** `panel/COMUN.md` (manda la §11), `panel/g1.md`, `panel/g2.md`, `panel/g3.md`, `panel/FALTAN.md`.
- **Construcción:** `panel/CONSTRUIR.md`, `panel/armar.py`, `panel/fuente/*.html` (fragmentos), `panel/estilos/*.css`. Se unen en `panel/project/extra.css`.
- **Lo publicado:** `panel/project/` (índice `canvas.json`, 48 `.dc.html`, estilos y logos).
- **Capturas:** `panel/vista/*.png`.

Para cambiar una mesa: edita su fragmento en `panel/fuente/` y corre `python panel/armar.py A04 --foto`. Después vuelve a publicar los `.dc.html` que cambiaron.
