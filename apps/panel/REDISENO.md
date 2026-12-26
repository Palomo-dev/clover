# Panel Clover · plan de rediseño 2026 (fase A)

Fase A: auditoría y plan, sin tocar código de la app. Manda `docs-ui/DIRECCION-2026.md`; este documento la aplica a las
pantallas del panel. La función manda sobre todo lo demás: la lista «Qué no se puede perder» de cada pantalla es la lista de
comprobación de la fase B.

- **Antes:** `rediseno/antes/<estado>-<1024|1440|1920>.png`, y `<estado>-completa.png` cuando hay contenido bajo el
  desplazamiento. Salen de una copia del último commit (`94deb86`), porque la sesión del sistema ya estaba cambiando estilos.
- **Inventario:** `rediseno/inventario.json`, los estados y diálogos que encontró `rediseno/descubrir.mjs` recorriendo los
  enlaces con las siete cuentas de ejemplo.
- **Para repetirlas:** `rediseno/capturar.mts antes|despues [prefijo]` con los estados de `rediseno/estados.mts`.

## 1. Diagnóstico general

Lo que hoy hace al panel genérico, pesado o lento, en orden de daño:

1. **Todo pesa igual.** Cuatro tarjetas idénticas en el tablero, subtítulos que encadenan cinco datos con puntos
   («14 por revisar · 3 con riesgo alto · 3 vencen hoy · plazo de 72 horas») y negrita en casi todo. Nada dice «empieza aquí».
2. **La monoespaciada está en todas partes:** cifras, fechas, subtítulos, rótulos y hasta números sueltos dentro de una
   frase. Rompe el ritmo de lectura y, por ser más ancha, parte en dos renglones subtítulos y celdas que cabrían en uno.
3. **El gris hace todos los oficios:** menú, fila elegida, sugerencia del asistente, etiquetas, botón deshabilitado y regla
   que no cumple. Si todo es gris, el estado se lee, no se ve.
4. **Contornos negros para lo importante** (riesgo alto, doble aprobación, buscador). Compiten entre sí y con el botón.
5. **La sugerencia del asistente va antes que la evidencia** y ocupa el primer pantallazo del detalle. Quien revisa lee la
   conclusión de una máquina antes que los hechos.
6. **El detalle no tiene cifra.** En casi todas las colas el dato que decide (38,3 % contra un mínimo de 40 %) está en un
   renglón pequeño del chequeo.
7. **El menú se desborda a 900 px de alto:** el pie con la persona y su rol queda cortado.
8. **La vista de la autoridad es la misma pantalla con menos botones.** Solo una banda gris la distingue.
9. **Tres grupos construyeron tres paneles.** Del sistema solo se importan dos componentes (`Verificado` e `Icono`); el resto es
   marcado `cl-*` escrito a mano y 1.173 líneas de CSS propio. La misma pieza existe varias veces: 9 etiquetas de estado, 7
   juegos de pestañas, 7 pies con paginación, 5 cabeceras de cola, 5 historiales, 5 estados de carga, 5 de error, 4 diálogos
   base y 3 buscadores. Por eso cada cola se siente de otra app, y por eso el rediseño empieza por unificar.

## 2. Las reglas del panel

### 2.1 Un solo bloque de color, y es el menú

- **Equipo:** el menú va en Verde Pino pleno, de arriba abajo. Es la identidad de «Panel Clover» y el único bloque fuerte de
  la vista. El contenido no lleva otro bloque de color pleno: su jerarquía la hacen la tipografía y el blanco.
- Excepción medida: la cabina del sorteo (TA1) y la transmisión (TA2) tienen un escenario negro, porque ahí se mira un video
  o un número oficial. En esas pantallas el menú arranca contraído para que no compitan.
- **Autoridad: el marco se invierte.** Menú blanco con texto Verde Pino y una **franja Verde Pino fija arriba**, a todo el
  ancho: ícono de ojo, «Vista de la autoridad · Solo lectura», y que las consultas y exportaciones quedan en la bitácora. El
  equipo tiene el color a la izquierda; la autoridad lo tiene arriba. Se distinguen a dos metros y en una captura.
- Cuando el equipo entra a Fiscalización conserva su menú Pino y ve la franja en Menta, con «Solo lectura».

### 2.2 Superficies

- Fondo de la zona de trabajo `#F6F8F7`. La cola y el detalle son dos hojas blancas, radio 20 con Esquina Ganadora, 12 px
  entre ellas y sin línea divisoria negra. Dentro de cada hoja no hay más tarjetas: grupos separados por espacio (24) y, si
  hace falta, un borde sutil.
- Un bloque hundido (`#EEF2F0`) significa siempre «no es el dato, es una ayuda»: sugerencia del asistente, nota, campo.

### 2.3 Tipografía y cifras

- Títulos de pantalla y de detalle, y **la cifra que decide**, en Plus Jakarta Sans. Todo lo demás en Inter 14/20.
- **Las cifras van en Jakarta con cifras tabulares, también en las tablas** (dirección, 3.2): 600 de 14/20, a la derecha y con la
  misma cantidad de decimales. El nombre de la fila va en Inter 600; lo que distingue a la cifra protagonista es el tamaño, no la familia.
- La monoespaciada del sistema queda solo para huellas, transacciones, contratos y raíces (TA1, TA3, TA4 y el detalle de la
  bitácora). Los identificadores cortos (`RF-00170`, `MV-004812`) van en Jakarta tabular de 12, en texto terciario.
- Los rótulos de columna dejan las mayúsculas: Inter 600 de 12, en Verde Pino. Un rótulo es una palabra, no un grito.
- Mínimo 12 px. Los campos siguen en 16.

### 2.4 Color por significado

| Significado | Tratamiento | Ejemplos |
| --- | --- | --- |
| Actúa ya | Chip negro, texto blanco, ícono de alerta | Riesgo alto, Vencido, Falla |
| Espera a una persona | Chip blanco con borde sutil, texto negro | Por revisar, Aprobación 1 de 2, Riesgo medio |
| Bien, verificado, hecho | Chip Menta, texto Verde Pino, ícono de chulo | Cumple, Conciliado, Premio entregado, Pagado |
| Sin nada que hacer | Chip hundido, texto terciario | Riesgo bajo, Cerrado, Simulado |
| Error o rechazo | Texto e ícono Rojo Alerta sobre blanco | No cumple, Los resultados no coinciden, Negada |

- El chip siempre dice su nombre. El riesgo se reconoce además por el ícono, no solo por el color.
- Amarillo no aparece en el panel, salvo el número en estado Reservado.
- El rojo se gasta poco: una regla que no se cumple o fuentes que no coinciden **son** errores; un riesgo alto no lo es.

### 2.5 Botones

- **Verde Trébol, uno por vista:** la decisión afirmativa que hace avanzar la rifa o el dinero (Aprobar, Radicar, Confirmar
  ganador, Firmar acta, Aprobar desembolso). Quien trabaja ocho horas aprende un solo reflejo: verde es «sí, avanza».
- **Negro:** el principal neutro cuando no hay decisión afirmativa (Guardar cambios, Exportar, Registrar respuesta).
- **Blanco con borde:** Devolver, Retener, Pasar a otra persona. **Rechazar, Expulsar, Bloquear y Suspender ventas** van en
  blanco con texto rojo; el rojo pleno solo aparece en el diálogo que confirma.
- Un botón que no se puede usar sigue visible, con candado y la razón escrita debajo, como hoy.
- Alto 40 en las barras de decisión, 32 dentro de tablas. Nunca menos de 24 de objetivo y 8 de separación.

### 2.6 La cola

- Cabecera: título, **una cifra que manda** (lo que vence hoy) y el resto en una línea de 14. Donde ya existe el filtro, el
  conteo es un enlace a ese filtro. El plazo de la norma se mueve a la ayuda de la columna «Vence».
- Pestañas en píldora con su conteo; debajo, una sola fila con buscador y filtros. Los filtros puestos se ven como chips
  que se quitan.
- Fila de 56 con dos líneas (nombre arriba, identificador y rifador abajo) o de 40 con una (bitácora, informes). Encabezado
  pegajoso. Separador sutil, sin cebra.
- **«Vence» manda a la derecha:** «hoy 11:05» o «en 2 días» en 600, con la fecha completa debajo. Vencido, en chip negro.
- **Fila elegida en Menta**, con barra de 3 px Verde Pino a la izquierda y `aria-current`. Al pasar el cursor, `#F6F8F7`.
- Toda la fila sigue siendo un enlace y la cola sigue funcionando sin JavaScript y con teclado.

### 2.7 El detalle, siempre en el mismo orden

1. **Identidad:** título, referencia, chips de estado, y cuándo vence.
2. **La cifra que decide**, en grande, con su límite al lado: «38,3 % · mínimo 40 %», «$ 22.275.000», «7341 y 7314».
3. **Lo que impide o permite decidir:** reglas, chequeos, doble aprobación. Primero lo que falla; lo que cumple se resume en una
   línea que se abre («4 reglas cumplen»).
4. **Evidencia:** documentos, comparación, datos.
5. **Sugerencia del asistente**, hundida, con su confianza y «Decide una persona». Pasa de primera a quinta: primero los
   hechos. Conserva todo su texto y sus señales.
6. **Historial** y enlace a la bitácora.
7. **Barra de decisión**, fija al pie y **sólida**: responsable, motivo, botones y la razón del bloqueo.

### 2.8 Vidrio

- **Sí:** la cabecera fija de la cola y de las páginas largas, cuando ya hay filas pasando por debajo (en reposo es blanca);
  y la barra «cambios sin guardar» de A11, que es lo más parecido que tiene hoy el panel a una barra en lote.
- **No:** menú, tablas, detalle, barra de decisión (lleva campos y motivos), diálogos, escenario del sorteo, franja de la autoridad.
- **Hoy el panel no tiene acciones en lote.** La dirección menciona esa barra; no la invento, porque aprobar varias cosas a la
  vez choca con el motivo por elemento y la doble aprobación. Si se quiere, es una función nueva y la decide el usuario.

### 2.9 Diálogos

- Un solo componente para todos. Título que dice la consecuencia («Rechazar el perfil de Andrés Muñoz»), qué pasa después,
  **motivo** (obligatorio, con su lista y su nota), quién aprobó antes si son dos, y los botones a la derecha.
- Velo `rgba(6,61,39,.40)`, sin desenfoque. Foco atrapado, Escape cierra, y lo escrito no se pierde al fallar el envío.

### 2.10 Vacíos, cargas y errores

- **Vacío bueno** (cola al día): se celebra en calma. Patrón Giro a baja densidad en Menta, «Quedaste al día», y qué cola sigue.
- **Vacío por filtros:** dice qué filtro lo causa y ofrece quitarlo.
- **Carga:** esqueleto con la forma exacta de la pantalla (hoy el de A4 no se parece a A4), sin saltos al llegar los datos.
- **Error:** qué no cargó, «Tus cambios no se perdieron» cuando aplica, Reintentar y el código. El menú sigue usable.

### 2.11 Marco y anchos

- Menú de 256 px abierto y 72 contraído, filas de 36, y zona de enlaces con su propio desplazamiento: **la persona y Salir
  quedan siempre a la vista**. Activo: píldora Menta con texto Verde Pino. Contador en Menta; sobre el activo, en Verde Pino.
- Logo oficial blanco de una tinta y, al lado, el chip Menta «Panel». La palabra «Clover» no se escribe con texto suelto.
- Se conservan: 1.920 de tope centrado, contraído por debajo de 1.440, aviso único por debajo de 1.280 y desplazamiento
  horizontal del contenido a 1.024.
- La banda «ENSAYO» conserva su texto y su sitio. Se retiran las rayas; queda una franja negra plana de 28 px.

### 2.12 Nivel de garantías de cada rifa

- Cada rifa muestra su nivel junto a su identidad, en la cola y en el detalle: **«Verificada por Clover»** o **«5 garantías»**
  con su autorización (dirección, 8 bis). Nunca «2 de 5» ni una autorización de relleno.
- Las rifas «Verificada por Clover» no entran a Autorizaciones, y sus pantallas no hablan de póliza, derechos ni operador
  como si faltaran: no aplican todavía. Hoy el panel supone las cinco en todas partes; cada pantalla dice abajo dónde.
- El nivel es un dato de la rifa que debe entregar la API. Mientras no exista, no se simula.

