# Rediseño 2026 · marco común de la web de compradores

Lo escribe la sesión de compradores web. Vale para los tres flujos de `REDISENO.md`. Manda `docs-ui/DIRECCION-2026.md`; esto solo decide lo que ella deja abierto para esta app.

## 1. Tres zonas por pantalla

1. **Cabecera de vidrio.** Dice dónde estás y cómo volver. Sin contenido debajo es transparente; al desplazar se vuelve vidrio claro (oscuro sobre video).
2. **Contenido.** Sobre lienzo blanco o superficie `#F6F8F7`, sin vidrio. Aquí vive el bloque protagonista, uno o ninguno.
3. **Flotante inferior.** Una sola pieza de vidrio por pantalla. Nunca dos barras apiladas.

## 2. El flotante, por ancho

| Ancho | Navegación | Acción principal |
| --- | --- | --- |
| < 768 | Cápsula de vidrio con las cinco pestañas | Si hay acción, va **dentro de la misma pieza**, encima de las pestañas: dato a la izquierda, botón sólido a la derecha |
| 768 a 1023 | Cabecera completa | Dock de vidrio abajo, centrado, de hasta 640 px |
| ≥ 1024 | Cabecera completa | Columna fija a la derecha, sólida y sin vidrio. No hay dock |

- Hoy, a 390, las barras de compra, legal y pestañas se comen unos 210 de 844 px en C4. La meta es no pasar de 150.
- Al bajar, las pestañas se contraen a íconos sin texto (con nombre accesible); al subir, vuelven. La acción no se esconde nunca.
- La línea legal no va sobre vidrio (manual, página 11). Va en el contenido, justo encima del final o pegada al resumen. En la compra se ve sin desplazar en la primera vista.
- Siguen vigentes las reglas de navegación completa entre 360 y 1440 (`npm run prueba:anchos`) y de contenido hasta 1600 (`npm run prueba:anchas`).

## 3. Bloque protagonista por tipo de pantalla

| Tipo | Bloque | Pantallas |
| --- | --- | --- |
| Decidir una rifa | Trébol: premio, precio, fecha | C2 |
| Boleto | Trébol en venta y por sortear; Negro ganador; Superficie hundida si no ganó | C7, C9 (el próximo sorteo), C10 |
| Resultado | Trébol si ganó. Si no ganó, sin bloque de color: número monumental sobre blanco | C11 |
| Confianza | Pino: qué se comprobó | C3, C15, TC2, TC3 |
| Dinero por pagar | Negro: total | C6 |
| Sorteo en vivo | Negro; pasa a Trébol cuando sale el número | TC4, TC5 |
| Tarea o formulario | Ninguno. Manda el titular | C5, registro, C13, C14, C16, C18, C20, C23, C27, C29 |
| Lista o conversación | Ninguno | C1, C24 a C28, C30 |

El auditor puede proponer otra cosa si la pantalla lo pide, y dice por qué. Regla de desempate: si el botón Trébol y un bloque Trébol coinciden en la misma vista, el botón pasa a Negro o el bloque cambia de color.

## 4. Lo que se deja de hacer en toda la app

- Tarjeta con borde para agrupar cualquier cosa: si basta el espacio y el titular, no hay caja.
- Filas «etiqueta gris a la izquierda, dato mono a la derecha» como respuesta a todo. El dato importante sube a cifra grande; el resto va en una lista compacta o detrás de «Ver detalles».
- Textos subrayados como botón. La acción secundaria es un botón de píldora en Superficie hundida, o un enlace Pino dentro de un texto.
- Repetir el mismo dato dos veces en la primera vista.
- Avisos grises con ícono de información para lo que debería decir el propio diseño.

## 5. Formato de la auditoría (cada pantalla, en el orden de `encargo/pantallas.md`)

```
### C4 · Selector de números
Ruta: … · Capturas: `antes/<ancho>/C4-*.jpg` · Código: …

**Qué hace hoy (no se pierde nada)**
- [ ] función o estado, verificable, una por línea (incluye textos legales, accesibilidad y teclado)

**Qué la hace genérica o poco amigable**
- concreto y sin diplomacia, con el dato que lo prueba

**Cómo queda**
- Titular: …
- Bloque protagonista: … (o ninguno, y por qué)
- Orden de lectura: 1 … 2 … 3 …
- Flotante o columna: …
- Vidrio: dónde sí / dónde no
- 390 · 768 · 1440: qué cambia
- Estados: vacío, error, carga y variantes, uno por uno
- Me aparto del manual o de la dirección en: … porque … (si aplica)

**Con qué se construye**
| Parte | Componente del sistema | Hoy (local) | Qué pasa con lo local |
```

- Cada función sale de leer el código, no de la captura.
- Los componentes del sistema se nombran con `docs-ui/CONTRATO.md`. Si falta uno o le falta una prop, se anota en «Pedidos al sistema».
- Nada de cambiar textos porque sí. Si un texto estorba, se propone el nuevo y se marca `[texto nuevo]`.
- Se respetan los puntos de la sección 9 de la dirección: no se agrega el tope de 10 números como regla nueva, ni dominios, ni medios de pago fijos, ni las cinco garantías del manual.

## 6. Dos niveles de garantías (dirección, sección 8 bis)

Regla: **ninguna pantalla afirma una garantía que esa rifa no tiene.** El nivel sale siempre de los datos de la rifa, nunca de un texto fijo ni de la app. Las cinco conservan su contenido de hoy.

### Qué se muestra

| Lugar | Cinco garantías | Verificada por Clover (rifador y premio) |
| --- | --- | --- |
| Sello compacto (C1, C2, C7, C9, C10, C15, C17, C19, C28, C30, C31) | «5 garantías» y el número de autorización | «Verificada por Clover». Sin número, sin cuenta y sin «2 de 5» |
| Franja fija del video (C17) | Número de autorización · +18 · Juega con responsabilidad | Verificada por Clover · +18 · Juega con responsabilidad |
| Resumen de la ficha (C2) | Las cinco, con enlace a C3 | Las dos cumplidas y, a la vista, «Esta rifa no tiene todavía autorización de operador», con enlace a C3 |
| Detalle (C3, C30) | Cinco con comprobante | Las mismas cinco filas: dos con comprobante y tres con su estado en palabras, sin ícono de alerta, sin rojo y sin amarillo |
| Resumen antes de pagar (C6, C31) | Sello compacto | Sello compacto y la misma frase sobre la autorización, antes del botón. Quien paga lo sabe sin haber abierto C3 |
| Fila «Autorización» (C10, C15, TC5) | Número | La fila dice «Todavía no tiene»; nunca un número de relleno ni un hueco |

Frases para lo que falta `[texto nuevo]`: «Esta rifa no tiene todavía autorización de operador», «Esta rifa no tiene todavía póliza», «Esta rifa no tiene todavía derechos pagados».

### Qué se deja de escribir

- En el nivel «Verificada por Clover» no aparecen «legal», «autorizada», «oficial» ni «Coljuegos». La única mención permitida de la autorización es para decir que no la tiene.
- Los textos que no pertenecen a una rifa (título y descripción del sitio, pie, vacíos, sugerencias del asistente, compartir) valen para los dos niveles, así que tampoco usan esas palabras. Hoy fallan, por ejemplo, «Rifas legales» en `src/app/layout.tsx:13` y «¿Cómo sé que una rifa es legal?» en `src/locales/f3/asistente.tsx:57`.
- «Resultado oficial», «Publicación oficial» y «dos fuentes oficiales» hablan de la lotería, no de la rifa, pero se leen como un aval. Pasan a nombrar la fuente: «Resultado de la Lotería de Medellín», «confirmado en dos fuentes» `[texto nuevo]`.
- No cuentan como afirmación de la rifa: la autorización de tratamiento de datos, «representante legal» y los términos.
- Si alguien le pregunta al asistente si una rifa es legal, responde con las garantías que esa rifa tiene y las que no. No dice que sí ni lo insinúa.

### Datos y pruebas

- Un dato que falta o que no se entiende cuenta como **no cumplida**. Nunca se rellena.
- Cada pantalla con sello, número o lista se dibuja, se captura y se prueba en los dos niveles. En los datos de ejemplo conviven rifas de los dos.
- En la lista «Qué hace hoy», los textos fijos que hoy afirman las cinco se marcan **«corregir»**, no «conservar».
