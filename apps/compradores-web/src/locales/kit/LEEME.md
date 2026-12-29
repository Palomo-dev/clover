# Kit de la web de compradores

Lo que se repite en los tableros y no está en `@clover/ui-web`. Primero busca en ui-web; si no está, aquí; si tampoco, escríbelo en tu pantalla. Cada pieza trae su ejemplo en el comentario.

```tsx
import { Marco, Migas, Pagina, Icono } from '@/locales';
import { Encabezado, Columnas, Tarjeta, Seccion } from '@/locales/kit';

<Marco activa="boletos" pie celular={{ titulo: 'Tu boleto', atras: '/boletos' }}>
  <Pagina>
    <Migas pasos={…} />
    <Encabezado titulo="Tu boleto" apoyo="Faltan 23 días" acciones={…} />
    <Columnas ancho={380} etiquetaLateral="Resumen" lateral={<Tarjeta>…</Tarjeta>}>…</Columnas>
  </Pagina>
</Marco>
```

| Pieza | Para qué |
|---|---|
| `Encabezado` | El único h1, apoyo y acciones. `soloEscritorio` si en celular el título va en la cabecera |
| `Columnas` | Contenido y lateral fijo: 232, 320, 380 o 424; a la izquierda con `lado` |
| `Tarjeta`, `Seccion` | Tarjeta blanca; una línea separa las secciones |
| `MenuEmergente`, `FilaMenu`, `OpcionMenu` | El `pop` de los tableros: acciones o elegir una opción |
| `Dialogo` | 520 o 680 (`ancho`) desde 768; hoja en celular, con la misma llamada. En `pie`, la principal de última |
| `EstadoCentrado`, `EstadoErrorCarga`, `EstadoSinConexion` | Vacío, error y éxito. `nivel={2}` si la página ya tiene h1 |
| `AvisoFlotante` | «Listo» y fallos de una acción. Se va a los 5 s |
| `BarraAccion` | Barra de vidrio fija abajo, en tableta y celular |
| `Cargando` con `EsqueletoEncabezado`, `EsqueletoTarjetas`, `EsqueletoLista` | Carga |
| `TarjetaDeRifa`, `FotoRifa`, `textoFaltan` | La tarjeta del catálogo (vertical en celular), dentro de `ul.cw-rejilla` |

## Marco

- `activa`: la sección. `oscuro`: solo Descubrir. `pie`: juego responsable y enlaces.
- Compra: `MarcoCompraF1` (`locales/f1/compra.tsx`), sin menú, con pasos, reloj y «¿Salir de la compra?».
- Lo que se quede fijo arriba usa `top: var(--cw-cabeza)`; lo fijo abajo, `bottom: var(--cw-abajo)`. Márgenes: `--cw-margen`.
- El menú ocupa 240 u 80: a 1440 la página mide 1120, no 1200. Nada de anchos fijos.
- Solo por ancho: `cw-solo-celular` (menos de 768), `cw-solo-escritorio` (768 o más), `cw-desde-1024`, `cw-hasta-1023`.

## Estilos

Cada flujo escribe en su propia hoja de `src/estilos/`, con prefijo `cw-` y tokens `var(--cl-…)`. `rifas.css` y `app/rifas/page.tsx` son la referencia. Lo común a todas vive en `general.css`. El boleto viejo se llama `cw-boleto`: el nuevo es `Boleto`, de ui-web.

## Capturas

```bash
node rediseno/capturar.mjs despues C1- --puerto=9410 --ancho=1440
python rediseno/lamina.py C:/ruta/rifas.jpg 3 0.45 1440/C1-normal 768/C1-normal 390/C1-normal
```

- El filtro es el comienzo del `id` en `rediseno/estados.json`. Agrega ahí tus estados. La carpeta 768 se captura a 820×1180.
- Usa un puerto por persona (9410, 9420, 9430) y un solo Chrome a la vez.
- `FALLA` quiere decir que la app no compilaba después de tres reintentos: esa foto no se guardó.
- En la lámina, `antes:1440/C1-normal` trae la de antes, y una ruta completa trae cualquier imagen, como el tablero.
- Antes de entregar: `npm run tipos`, `lint`, `test`, `prueba:anchos`, `prueba:anchas` y `node herramientas/consola.mjs --todas`.
