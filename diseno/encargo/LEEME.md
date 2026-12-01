# Clover: encargo común para las sesiones de diseño

Lee este archivo entero antes de empezar. Vale para todas las sesiones.

## Qué es el producto

Clover es una plataforma web de rifas legales en Colombia. Tiene tres aplicaciones sobre un mismo backend:

- **Compradores** (celular, 390 px): descubren rifas en videos cortos, compran boletos, siguen el sorteo y reclaman el premio.
- **Rifadores** (celular, 390 px): se verifican una sola vez, crean rifas, publican videos, venden y entregan el premio.
- **Panel de administración** (escritorio, 1440 px): el equipo revisa perfiles, rifas, videos, sorteos, dinero y reportes. La autoridad entra con un rol de solo lectura.

Todo el texto de las pantallas va en español de Colombia, tuteando.

## Qué se entrega

Pantallas diseñadas en HTML y CSS, publicadas como artefactos de tipo **Design** (lienzo con una mesa de trabajo por pantalla). No es código de producción: es el diseño visual, con datos de ejemplo realistas.

- Antes de publicar, llama `Artifact` con `action: "quickstart"` e `intent: "design"` y sigue lo que indique. El tipo Design es `https://claude.ai/artifact/QKN21svewxgyPb6SYRqWnd`.
- El sistema de diseño de Clover lo crea la sesión de base y deja su enlace en `clover/SISTEMA.md`. Las sesiones de pantallas lo usan; no inventan estilos propios.
- El usuario tiene otro sistema de diseño llamado "Design System" que **no** es de Clover: no lo uses ni lo modifiques.
- Figma no está disponible por ahora (el conector rechaza crear archivos). No lo intentes.
- Mira cada pantalla renderizada antes de darla por terminada: texto cortado, desbordes, contraste, alineación.

## Archivos de la carpeta

| Ruta | Qué es |
| --- | --- |
| `marca/manual_texto.txt` | Texto completo del manual de marca (28 páginas) |
| `marca/paginas/p01.png` … `p28.png` | Cada página del manual como imagen. Mira al menos la 4, 14, 15, 17, 18, 19, 22 y 23 |
| `marca/logo/` | Logos maestros en SVG. Úsalos tal cual; el manual prohíbe redibujarlos |
| `marca/grafica/`, `marca/iconos/` | Módulo, patrón y los ocho íconos oficiales |
| `marca/tokens/clover-tokens.css` y `.json` | Tokens oficiales de color, tipografía, radios, espacios y movimiento |
| `marca/fonts/` | Geist y Geist Mono (licencia OFL) |
| `encargo/pantallas.md` | Las 75 pantallas aprobadas, con lo que muestra cada una |
| `clover/` | Lo que produce la sesión de base: `clover.css`, `componentes.html`, `SISTEMA.md` |

Las rutas de esta carpeta son largas: usa nombres de archivo cortos y no anides más de dos niveles.

## Reglas de marca que no se rompen

Salen del manual; ante la duda, manda el manual.

- **Tres colores.** Papel `#FFFFFF`, Tinta `#000000`, Verde Trébol `#00B86B`. El verde ocupa como máximo el 10 % de cualquier pantalla.
- **Verde con significado.** Solo para progreso, éxito, destacados, estado «ganador» y el botón de compra. Sobre verde, el texto va en negro; nunca blanco sobre verde.
- **Texto verde.** Para texto o enlaces verdes sobre blanco se usa Verde Texto `#00804A`, nunca Verde Trébol.
- **Grises 50 a 900** solo para superficies, bordes y texto secundario (`#5E5E5E` sobre blanco). Rojo funcional `#C62828` solo para errores de formulario.
- **Tipografía.** Geist 400 y 600 (máximo dos pesos por pantalla); Geist Mono 500 para precios, fechas, números de boleto, conteos y códigos, siempre sin abreviar. Escala: 64/64, 40/43, 28/32, 20/25, 16/24, 12/17 y dato 14/18.
- **Esquina ganadora.** Tarjetas, boletos, etiquetas y contenedores de íconos: tres esquinas redondeadas y la superior derecha recta (`border-radius: 16px 0 16px 16px`).
- **Botones** en píldora, mínimo 48 px de alto. La acción principal en negro; el botón de compra en verde con texto negro.
- **Íconos** de línea, retícula 24, trazo 2 px, extremos redondeados. Usa los oficiales y dibuja los que falten con la misma lógica.
- **Negro para entrar, blanco para elegir.** Bienvenida y carga en negativo; dentro, interfaz blanca.
- **Logo.** Firma horizontal por defecto; solo el símbolo si no cabe. Nunca deformar, rotar, sombrear ni recolorear.
- **Fotografía.** Premios reales sobre fondo limpio, adultos, sin fajos de billetes ni lujo ostentoso. Usa marcadores de imagen sobrios, no fotos de terceros.
- **Movimiento.** El símbolo gira 12° en 600 ms al cargar o al revelar un ganador.

## Voz

- Frases cortas. Fecha del sorteo, precio del boleto y cantidad de boletos siempre a la vista.
- Nunca promesas: nada de «gana seguro», «últimos boletos» si no es verdad, ni «tu suerte va a cambiar».
- Toda pantalla donde se compra lleva la línea «Juega con responsabilidad · +18 · Aplican condiciones».
- Se dice **boleto**, no boleta, y **rifa**, **sorteo**, **rifador**.

## Reglas del producto que se ven en las pantallas

- **Sello de garantías**, el mismo componente en tarjeta, ficha y boleto: rifador verificado, premio verificado, autorización (con número de resolución), póliza vigente y derechos pagados.
- **Datos legales de cada rifa:** fecha y lotería del sorteo, valor del boleto, cantidad de boletos y número de autorización.
- **Reglas que el rifador ve al crear una rifa:** paga por adelantado el 14 % del total de boletos emitidos; el premio debe valer al menos el 40 % de ese total; máximo 2 rifas al mes; premio nuevo con factura a su nombre, nunca dinero ni bienes usados; fecha de sorteo a más de 30 días; póliza por el valor del premio.
- **Sorteo** por las últimas cifras del premio mayor de una lotería tradicional (Medellín, Manizales, Bogotá, Boyacá). Las rifas tienen 100, 1.000 o 10.000 boletos (últimas 2, 3 o 4 cifras del número). Actualización del 30/11/2026: el tamaño ya no es una lista fija; sale de un catálogo configurable de tamaños con su regla de sorteo, que incluye 100.000 boletos (las 4 cifras del número más la última cifra de la serie) como «por validar», disponible solo en ensayo hasta que el operador y el abogado lo aprueben.
- **Boleto** nominativo, a nombre del comprador, con código QR.
- **Videos** verticales a pantalla completa, cada uno ligado a una rifa en venta, con el número de autorización visible.
- **Chat con rifadores:** se bloquean teléfonos y enlaces de pago, y cada conversación tiene reportar y bloquear.
- **Asistente de inteligencia artificial:** siempre se identifica como tal; no ve los datos de la tarjeta (el formulario es de la pasarela); recomienda por gusto y presupuesto, nunca por suerte; reservar y pagar piden confirmación explícita.
- **Entorno de ensayo:** existe una variante con una banda fija arriba que avisa que ninguna compra es real.
- **Navegación.** Compradores: Descubrir, Rifas, Boletos, Mensajes, Perfil. Rifadores: Inicio, Mis rifas, Crear, Mensajes, Perfil. Panel: menú lateral.

## Datos de ejemplo

Usa siempre los mismos, para que las tres aplicaciones cuenten una sola historia. Son inventados.

- Rifa principal: «Moto Yamaha MT-03 2027», premio de $ 32.000.000, 1.000 boletos a $ 80.000, sorteo con la Lotería de Medellín el 15/01/2027 a las 23:00, 640 vendidos (64 %), autorización «Res. 0000 de 2026» (marcador).
- Otras rifas: «iPhone 17 Pro» (100 boletos a $ 150.000, Lotería de Manizales) y «Nevera Samsung 400 L» (100 boletos a $ 60.000, Lotería de Bogotá).
- Rifador: «Motos del Valle S.A.S.», verificado, 12 rifas realizadas, 12 premios entregados.
- Comprador: Laura Restrepo, alias «laura.r». Boleto N.º 0427.
- Pesos colombianos con punto de miles: `$ 80.000`. Fechas `DD/MM/AAAA`.

## Qué significa terminado

- Cada pantalla de tu lista existe como mesa de trabajo, con su código (C1, R7, A3) y su nombre visibles en el lienzo.
- Las pantallas se agrupan por flujo, en el orden de `encargo/pantallas.md`.
- Los estados clave también: vacío, cargando y error donde el listado lo pide o donde cambie la pantalla.
- El artefacto está publicado y su enlace queda en `clover/ENTREGAS.md`, junto con lo que no alcanzaste o lo que dudas.
- Tu informe final dice el enlace, cuántas pantallas hiciste, cuáles faltan y qué decisiones tomaste por tu cuenta.

Si dos reglas chocan o falta un dato, elige lo más sobrio, anótalo en `clover/ENTREGAS.md` y sigue. No pares a preguntar por detalles.
