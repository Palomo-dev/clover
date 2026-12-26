# Sistema de diseño 2026 de Clover

Cómo usar en código lo que decide [DIRECCION-2026.md](DIRECCION-2026.md). Si algo se contradice, mandan los lienzos aprobados.
Las firmas de los componentes siguen en [CONTRATO.md](CONTRATO.md); aquí está lo que cambió.

**Estado:** Base lista para las apps (24/12/2026). Compradores móvil ya está pasada y aprobada; rifadores móvil está en curso. Se migra una app a la vez, en este orden: compradores móvil, rifadores móvil,
panel, web de compradores y web de rifadores.

## 1. Arranque

**Web.** Una sola importación en `app/layout.tsx`, y la clase `cl-app` en el contenedor raíz:

```ts
import "@clover/ui-web/estilos.css"; // fuentes, tokens y componentes
```

**Móvil.** Envuelve la app en `ProveedorClover`: carga las fuentes y entrega los papeles de color.

```tsx
<ProveedorClover mientrasCarga={<Cargando />}>{children}</ProveedorClover>
```

## 2. Migrar una app

1. **Web de compradores y de rifadores:** hoy importan su copia de 2025, `src/estilos/clover.css`, y no la hoja del sistema.
   Esa copia redefine todos los tokens y anula los nuevos. Cambia las dos importaciones (`fuentes.css` y `clover.css`) por
   `@clover/ui-web/estilos.css` y borra la copia. Lo propio de la app (`web.css`, `app.css`, `f1.css`…) se queda.
2. **Panel:** ya importa la hoja del sistema. Revisa `locales/estilos/panel.css` y `codigo.css`: lo que duplique al sistema sobra.
3. **Móviles:** `app/_layout.tsx` registra a mano las fuentes viejas. Cámbialo por `ProveedorClover` o `useFuentesClover()`.
   Las rutas `@clover/tokens/fuentes/Geist*.ttf` siguen resolviendo para no romper la compilación, pero ya entregan un solo
   peso de las fuentes nuevas: mientras no cambies el arranque, las negritas no se ven.
4. **Móviles, texto en iOS:** SF Pro no tiene nombre de familia. Pide el estilo con `<Texto>`, `estiloTexto(nivel)` o
   `estiloFamilia(peso, "texto")`. Con `familiaPara()` o `familiaMovil.sans*` iOS seguirá mostrando Inter.
5. Reemplaza los nombres viejos con la tabla. Funcionan todos, pero se retiran cuando terminen las cinco apps.
6. Los módulos nativos nuevos (`expo-glass-effect`, `expo-blur`, `expo-haptics`) piden volver a compilar el cliente de desarrollo.

### Nombres viejos y nuevos

| Viejo (CSS) | Nuevo (CSS) | En TypeScript | Ojo |
| --- | --- | --- | --- |
| `--cl-fondo` | `--cl-lienzo` | `tema.fondo` | |
| `--cl-superficie-2` | `--cl-superficie-hundida` | `tema.superficieHundida` | |
| `--cl-linea` | `--cl-borde` | `tema.borde` | Ahora es translúcido. No sirve como fondo sólido |
| `--cl-linea-control` | `--cl-borde-control` | `tema.bordeControl` | Solo casillas y opciones |
| `--cl-texto-2` | `--cl-texto-terciario` o `--cl-texto-secundario` | `tema.textoTerciario`, `tema.textoSecundario` | El alias va al gris. Subtítulos, enlaces y datos piden el Pino |
| `--cl-texto-3` | `--cl-texto-deshabilitado` | `tema.textoDeshabilitado` | Ahora se lee (AA) |
| `--cl-texto-verde` | `--cl-texto-secundario` | `tema.textoSecundario` | Pino; Menta sobre oscuro |
| `--cl-error` | `--cl-alerta-texto` | `tema.alertaTexto` | Relleno, borde e ícono: `--cl-alerta` |
| `--cl-color-marca-verde-trebol` | `--cl-protagonista` | `color.protagonista` | |
| `--cl-color-marca-tinta` | `--cl-texto`, `--cl-estructura` o `--cl-accion` | `color.estructura` | Según el papel |
| `--cl-color-marca-papel` | `--cl-lienzo` | `color.lienzo` | |
| `--cl-color-neutro-*` | superficie, superficie hundida o borde | igual | Los grises ya no se piden por número |
| `--cl-tipografia-familia-sans` | `--cl-familia-texto` | `estiloFamilia(p, "texto")` | |
| `--cl-tipografia-familia-mono` | `--cl-familia-marca` | `estiloFamilia(p, "marca")` | Huellas largas: `--cl-familia-tecnica`, `<Texto nivel="tecnico">` |
| escala `display` | escala `monumental` | `tipo.monumental` | De 64 a 56 (72 en escritorio) |
| escala `h3` | escala `h2` | `tipo.h2` | |
| escala `pie` | escala `metadato`, `compacto` o `legal` | igual | Las ayudas de más de una línea van en `compacto` |
| `--cl-forma-esquina-s` | `--cl-esquina-celda` | `esquina.celda` | De 8 a 12 |
| `--cl-forma-esquina-m` | `--cl-esquina-tarjeta` | `esquina.tarjeta` | De 16 a 20. Para 16, `chica` |
| `--cl-forma-esquina-l` | `--cl-esquina-bloque` | `esquina.bloque` | |
| `--cl-forma-radio-s`, `-m`, `-l` | `--cl-radio-celda`, `-chica`, `-bloque` | `radio.*` | |
| `--cl-sombra-1`, `-2` | `--cl-elevacion-tarjeta`, `-flotante` | `sombra.*` | En móvil ahora es `boxShadow` |
| `--cl-movimiento-giro-*` | `--cl-mov-*` | `movimiento.*` | |

En web, los tamaños de letra pasaron de px a rem: crecen con el ajuste del navegador. El margen móvil subió de 16 a 20.

## 3. Fundamentos en código

- **Color por papel.** Pide el papel (`--cl-texto-secundario`), no el color. Dentro de un `Bloque`, de `Negativo` o de
  `Vidrio` los papeles se resuelven solos: no vuelvas a poner colores a mano.
- **`Bloque tono="trebol|negro|pino|menta"`:** el protagonista de la pantalla. Uno por pantalla.
- **`CifraMonumental`:** la cifra enorme. Se ajusta sola al ancho; nunca se parte ni se abrevia. `tono="verde"` la pone en Pino sobre Menta.
- **`PatronGiro`:** textura de bloques, marcadores sin foto y vacíos. Nunca detrás de texto.
- **`Vidrio modo="oscuro|claro"`:** solo navegación y controles que flotan. Dentro van controles, no precios ni texto legal.
- **`haptica`** (móvil): `seleccion()`, `impacto()`, `confirmacion()`.

### Cifras tabulares

Comprobado en los archivos: Plus Jakarta Sans e Inter **sí traen `tnum`**. Sin activarlo, en Jakarta 800 el «1» mide 413 y
el «0», 700; activado, las diez miden 600 en todos los pesos. La web lo activa en la raíz y móvil en `estiloTexto()`. Una
prueba lee la tabla de funciones de cada archivo, para que un cambio de fuente no lo pierda.

### Vidrio por plataforma

| Dónde | Qué se usa | Por qué |
| --- | --- | --- |
| iOS 26 o posterior | `expo-glass-effect` (`GlassView`): vidrio nativo | Es la vía que documenta Expo 58, y ya venía con `expo-router`. No hubo que subir ninguna versión |
| iOS anterior | `expo-blur` | Desenfoque del sistema, barato en iOS |
| Android | Velo translúcido sobre video; sólido elevado en lo demás | El desenfoque de Android obliga a envolver cada pantalla en un `BlurTargetView` y rinde mal antes de Android 12. La dirección pide no imitar iOS |
| Web | `backdrop-filter` con `@supports` | Sin soporte, sólido |

- «Reducir transparencia» y «aumentar contraste» lo vuelven sólido con borde en todas las plataformas.
- El vidrio oscuro lleva un **velo que el manual no trae**: sin él, el texto blanco sobre una foto blanca da 2,76:1; con él, 5,41:1.
- No animes la opacidad de un contenedor con vidrio: Apple lo desaconseja y el efecto deja de pintarse. Anima el recorrido.
- Se necesita Xcode 26 o posterior para que el vidrio nativo exista en el binario.
- Pestañas nativas (`expo-router/native-tabs`): no se usan. No dejan medir la altura de la barra, no traen la cápsula negra
  y en web son solo un respaldo. `BarraPestanas` da la forma de la marca sobre el mismo vidrio nativo.

## 4. Cómo se ve cada componente

Aplica igual en web y móvil. Los valores salen de los tokens; no hay colores ni medidas a mano. Lo que sigue describe los
lienzos aprobados el 23 y 24/12/2026: **si una pantalla vieja o DIRECCION-2026 dice otra cosa, mandan los lienzos.**

**Reglas para todos:** página `pagina` (#F3F6F4) y tarjetas blancas con el aro de 1 px de `elevacion-tarjeta`. Sin contornos
negros. Etiquetas pequeñas en frase normal, nunca en mayúsculas sostenidas. Cifras en la familia de marca. Área táctil de 48.
Foco de 2 px separado 2. Pulsación al 97 %. Nada depende solo del color. Sombra solo en lo que flota o se compra.

### Acciones
- **Boton:** píldora de 56 en móvil y 48 en web (compacto, 44 y 40), Jakarta 700. `compra` en Trébol con luz, sombra suave y
  texto negro: uno por pantalla. `principal` negro, `secundario` blanco con aro, `texto` subrayado en Pino, `destructivo` rojo.
- **BotonIcono:** círculo de 48. `relleno` blanco con aro, `tinta` negro, `compra` Trébol (enviar), `sobre-video` de vidrio oscuro.
- **DockAccion:** vidrio claro que flota, con el botón de compra sólido y el precio dentro del botón.

### Formularios
- **Entrada, AreaTexto, Selector:** 56 de alto, radio 16, fondo blanco, borde `borde-campo` de 1. Al escribir, borde negro de 2.
  Con error, borde de alerta de 2 e ícono con palabras.
- **Buscador:** píldora de 48 y, al lado, el botón redondo de filtros con su cuenta. Es el único buscador: ninguna app hace otro.
- **CodigoVerificacion:** celdas de 60 con Esquina Ganadora. **Casilla:** negra con chulo Trébol. **Opcion:** aro negro de 7.
- **GrupoOpciones:** cada opción es una tarjeta; la elegida, en Menta con borde Pino. **Interruptor:** Trébol con chulo en la perilla.
- **CargaArchivo:** área hundida con borde discontinuo sutil, ícono en caja Menta y botón blanco.

### Navegación
- **BarraPestanas:** píldora de vidrio que flota. La activa, cápsula negra con texto blanco; sobre video, texto Trébol sin
  cápsula. Íconos de 22. «Crear» es un cuadro Trébol de 50 con Esquina Ganadora, sin nombre a la vista. Aviso de mensajes en Trébol con cifra negra.
- **Chips:** 40, blancos con aro; el activo, negro. **Segmentado:** riel blanco con la elegida negra.
- **Pestanas:** la activa en negro con subrayado Trébol. **Pasos:** hecho en Menta, actual en negro, observación en alerta suave.
- **MenuLateral** (web): el menú de escritorio, que se encoge y se expande. Es el único: panel y rifadores usan este.

### Rifa
- **TarjetaRifa vertical:** la del catálogo. Foto arriba con la fecha y el alcance en cápsulas de vidrio, y el sello en blanco;
  abajo, título, rifador, precio de 36, «Elegir» y avance. Si no cabe todo, cede la lotería, nunca el rifador ni la fecha.
- **TarjetaRifa en fila:** foto de 112 a la izquierda. **Destacada:** el cuerpo en Trébol.
- **Numero:** Esquina Ganadora con canto; elegido negro, reservado amarillo con reloj, vendido tachado, tuyo Pino, ganador Trébol.
- **CantidadBoletos y NumerosElegidos:** el selector de cantidad y los números puestos, con el mínimo de la rifa si lo hay.
- **BloqueCombo y ListaPremios:** «Una persona gana los 3» y los premios con su valor.
- **Boleto:** número de 104, bloque de color con luz, troquel y talón blanco con QR de 112. Negro si gana, gris si vence.
- **Video:** quién, qué, cuándo, alcance y la barra de compra con el precio. Nada más encima.

**El sello dice el nivel, no una cuenta.** `SelloGarantias nivel="verificada"` escribe «Verificada por Clover»;
`nivel="cinco"` escribe «5 garantías» y, si existe, el número de la autorización. Nunca «5/5», «2 de 5» ni «Res. 0000» como
dato real. En el nivel verificada no se dice «legal», «autorizada», «oficial» ni «Coljuegos», y las filas que faltan dicen
«Todavía no. Aquí saldrá el número cuando exista.» y «Todavía no. Se pagan al autorizar la rifa.»

### Conversación y perfil
- **Burbuja:** propia en Trébol con texto negro, recta abajo a la derecha; ajena blanca, recta abajo a la izquierda. El asistente
  lleva cabecera Menta y dice «IA». **Redactar:** píldora de vidrio que flota, con enviar en Trébol.
- **Avatar:** persona en círculo Menta; rifador con Esquina Ganadora en Pino. Sobre fondo oscuro, los dos en Menta.

### Estados y capas
- **Aviso:** tarjeta blanca de radio 20, ícono en caja de 32. Éxito en Menta, alerta en alerta suave con texto negro.
- **EstadoVacio y EstadoError:** ícono en caja de 72 sobre el patrón. El error va en caja blanca con ícono negro, nunca en rojo.
- **Cuenta:** amarillo Reserva, el único del sistema. **HojaInferior:** radio 32 y velo al 58 %. **Dialogo:** Esquina Ganadora de 28.

### Avanzados
- **Calendario:** disponible en Menta; elegida en Trébol con aro negro de 2. **Gráficas:** gris #C2D0C9 y Trébol para lo resaltado.
- **MarcoCamara:** degradado oscuro. **Pasarela:** nunca pide datos de tarjeta. **Simulador:** usa `Campo` y `Entrada`.

## 5. Estado de los componentes

| Familia | Web | Móvil |
| --- | --- | --- |
| Tokens, fuentes, vidrio, bloque, cifra, patrón, botones, texto | Listo | Listo |
| Formularios | Listo | Listo |
| Navegación y dock | Listo | Listo |
| Estados, listas y capas | Listo | Listo |
| Rifa, números, boleto, garantías, video, compra mínima, combos | Listo | Listo |
| Conversación y perfil | Listo | Listo |
| Panel | Listo | No aplica |
| Avanzados (mapa de números, gráficas, calendario, cámara, pasarela, simulador) | Listo | Listo |

«Listo» quiere decir: con el diseño aprobado, con pruebas y revisado en la galería. En móvil se revisó en la galería abierta en el
navegador; el vidrio nativo de iOS y Android falta verlo en un teléfono.

### Un solo componente para las cinco apps

`packages/ui-web/src/contrato.test.ts` compara los dos paquetes: si un componente o una prop de contenido queda en un solo lado, la
prueba falla. Cada app, al migrar, borra sus copias propias y usa las del sistema:

| App | Copia que se borra |
| --- | --- |
| compradores-movil | `SelloGarantias` en `src/locales/bloques.tsx` |
| compradores-web | hoja `src/estilos/clover.css`; redactor de `src/locales/f3/chat.tsx` |
| rifadores-movil | `src/flujos/f5/Calendario.tsx`, `src/flujos/f6/mapa.tsx` |
| rifadores-web | hoja `src/estilos/clover.css`; `MenuLateral` de `src/locales/marcos.tsx`; `src/locales/f5/calendario.tsx` |
| panel | `src/locales/MenuLateral.tsx` |

## 6. Contraste

Los pares del sistema se miden en `packages/tokens/src/tokens.test.ts` y se ven en la página de fundamentos de la galería.
Los más justos: blanco sobre Alerta 4,70; Pino sobre Trébol 4,73; vendido 4,82; terciario sobre hundida 5,01; blanco sobre
vidrio oscuro en el peor caso 5,41. `alerta` como texto sobre superficies tintadas no pasa (4,16 a 4,40): por eso existe `alerta-texto`.
