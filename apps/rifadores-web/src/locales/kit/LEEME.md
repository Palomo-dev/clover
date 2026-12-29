# Kit de la web de rifadores

Solo lo que `@clover/ui-web` no trae y usan varios flujos. Primero busca en ui-web (`docs-ui/componentes/web.md`). Estilos en `src/estilos/kit.css` y `marco.css`, prefijo `rw-`.

- `pagina`: `Encabezado` (el h1 de la página, con apoyo y acciones), `Migas`, `Columnas` (contenido y lateral de 320, 380, 400, 424 o 560), `Tarjeta`, `Seccion`.
- `cabecera-rifa`: `CabeceraRifa` (miniatura, título, estado, pestañas de la rifa y menú) y `rutasDeRifa(rifa)` con sus direcciones. En celular solo queda la barra de arriba.
- `menu`: `MenuEmergente` (240, 288, 336 o 420), `FilaMenu`, `OpcionMenu`, `CerrarMenu`. Teclado, Escape y foco ya resueltos.
- `dialogo`: `Dialogo` de los tableros (440 a 900; en celular sube desde abajo). El de `../dialogo.tsx` es el anterior.
- `estado`: `EstadoCentrado`, `EstadoErrorCarga`, `EstadoSinConexion`, `useSinRed`.
- `cargando` y `esqueletos`: carga de la página.
- `miniatura`: `MiniaturaPremio` (el premio en chico, con el dibujo de su categoría) y `dibujoCategoria`.
- `ultimos`: `useUltimos`, `AvisoSinRed` y `horaAhora`, para seguir mostrando lo último cargado cuando se cae la red.
- `flotantes`: `AvisoFlotante` (aviso breve) y `BarraAccion` (vidrio fijo abajo en tableta y celular; úsala con `sinBarra` en `Marco`).

Los marcos (`Marco`, `MarcoPasos`, `MarcoSolo`) y los diálogos legales salen de `../marcos.tsx`.

Si te falta algo de un solo flujo, ponlo en la carpeta de ese flujo. Si le sirve a otro, agrégalo aquí sin cambiar lo que ya hay.
