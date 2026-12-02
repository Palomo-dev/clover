# Sistema de diseño de Clover en código

Base compartida de las cinco apps: `apps/compradores-web`, `apps/compradores-movil`, `apps/rifadores-web`, `apps/rifadores-movil` y `apps/panel`. Es para el código lo que `diseno/clover/SISTEMA.md` fue para el diseño.

- Versiones fijadas: [`VERSIONES.md`](VERSIONES.md).
- Diseño de referencia: `diseno/clover/componentes.html` (clases `cl-*`) y el artefacto «Clover»: https://claude.ai/artifact/4qhGvRBJJnFGUg3vdRwx8Y
- Estado (01/12/2026): **todo listo**. Si a tu app le falta algo, créalo local, anótalo en tu `ENTREGA.md` y se absorberá aquí después.
- Galerías para comparar: web en http://localhost:3100 (`npm run dev -w @clover/galeria-web`; rutas `/panel` y `/avanzados`) y Expo para web en http://localhost:8100 (`npm run web -w @clover/galeria-movil`). Capturas en [`capturas/`](capturas/).

## Paquetes

| Paquete | Para qué | Estado |
| --- | --- | --- |
| `@clover/config` | `tsconfig` base (estricta, Next.js, Expo) y ESLint plano compartido | listo |
| `@clover/tokens` | colores, temas claro y negativo, tipografía, espacios, radios, esquina ganadora, medidas, sombras, movimiento, contraste; datos de los 88 íconos y de los 30 logos; `tokens.css` y `fuentes.css` | listo |
| `@clover/ui-web` | componentes de React para Next.js (marcado `cl-*` idéntico al diseño) | listo |
| `@clover/ui-movil` | componentes de React Native para Expo (mismas props que la web) | listo |

## Cómo instalar y usar (app nueva)

1. En el `package.json` de tu app agrega, en `dependencies`, `"@clover/tokens": "0.1.0"` y `"@clover/ui-web": "0.1.0"` (web) o `"@clover/ui-movil": "0.1.0"` (móvil); en `devDependencies`, `"@clover/config": "0.1.0"`. Usa las versiones de [`VERSIONES.md`](VERSIONES.md) para todo lo demás.
2. Instala desde la raíz con el candado (ver `VERSIONES.md`).
3. `tsconfig.json`: `{ "extends": "@clover/config/tsconfig.nextjs.json" }` (Next.js) o `"@clover/config/tsconfig.expo.json"` (Expo).
4. `eslint.config.mjs`: `export { default } from "@clover/config/eslint";`
5. Web (Next.js): en `next.config.ts`, `transpilePackages: ["@clover/tokens", "@clover/ui-web"]`; en `app/layout.tsx`, `import "@clover/ui-web/estilos.css";` (trae tokens, fuentes y componentes).
6. Móvil (Expo): agrega también `expo-font`, `react-native-svg`, `react-native-web`, `react-dom` y `@expo/metro-runtime` (versiones de `VERSIONES.md`) y envuelve la app en `<ProveedorClover>` de `@clover/ui-movil`, que carga Geist y Geist Mono y entrega el tema. Pasa `useSafeAreaInsets().bottom` a `margenInferior` donde el componente lo ofrece (barra de pestañas, hoja inferior).
7. Pruebas: web con Vitest (`environment: "jsdom"`, `pool: "threads"`; mira `packages/ui-web/vitest.config.ts`); móvil con `jest-expo` (mira el bloque `jest` del `package.json` y `jest.setup.js` de `packages/ui-movil`).

### Ejemplo mínimo

Web (Next.js, `app/page.tsx`):

```tsx
import { Cabecera, TarjetaRifa, Boton, LineaResponsable } from "@clover/ui-web";

export default function Inicio() {
  return (
    <main>
      <Cabecera variante="logo" />
      <TarjetaRifa titulo="Moto Yamaha MT-03 2027" precio="$ 80.000" fechaSorteo="15/01/2027"
        boletos="1.000 boletos" vendidos={640} total={1000} href="/rifas/moto" />
      <Boton variante="compra" bloque>Pagar $ 160.000</Boton>
      <LineaResponsable />
    </main>
  );
}
```

Móvil (Expo, `App.tsx`):

```tsx
import { ProveedorClover, Cabecera, TarjetaRifa, Boton, LineaResponsable } from "@clover/ui-movil";

export default function App() {
  return (
    <ProveedorClover>
      <Cabecera variante="logo" />
      <TarjetaRifa titulo="Moto Yamaha MT-03 2027" precio="$ 80.000" fechaSorteo="15/01/2027"
        boletos="1.000 boletos" vendidos={640} total={1000} onPress={() => {}} />
      <Boton variante="compra" bloque onPress={() => {}}>Pagar $ 160.000</Boton>
      <LineaResponsable />
    </ProveedorClover>
  );
}
```

Las props exactas de cada componente, con su ejemplo web y móvil, están en las fichas de `componentes/`.

### Tokens desde TypeScript (listo)

```ts
import { color, temas, tipo, espacio, esquina, esquinaCss, medida, movimiento, contraste, cssVar } from "@clover/tokens";
import { iconos, nombresIcono, type NombreIcono } from "@clover/tokens/iconos";
import { logos, logoDataUri, ALT_LOGO } from "@clover/tokens/logos";

// Web (estilo en línea, respeta .cl-negativo):
<div style={{ color: cssVar("texto-2"), borderRadius: esquinaCss.m }} />

// React Native:
<View style={{ ...esquina.m, padding: espacio[4], backgroundColor: temas.claro.superficie }} />
<Text style={{ fontSize: tipo.cuerpo.tamano, lineHeight: tipo.cuerpo.alturaLinea }} />
```

- `color`: papel, tinta, verdeTrebol, textoVerde (#00804A, el único verde para texto sobre blanco), sobreVerde (tinta), error (solo formularios), neutro 50–900.
- `temas.claro` / `temas.negativo`: fondo, superficie, superficie2, linea, lineaControl, texto, texto2, texto3, textoVerde, accion, sobreAccion, error, foco.
- `tipo.<display|h1|h2|h3|cuerpo|pie|dato>`: tamano, alturaLinea (px), espaciadoLetras (px), peso, mono.
- `esquina.s|m|l` (objetos RN) y `esquinaCss.s|m|l` ("16px 0 16px 16px").
- `medida`: controlAlto 48, chipAlto 40, areaTactil 48, cabeceraAlto 56, tabbarAlto 64, mesas, menú lateral 272, detalle 432, margen móvil 16.
- `@clover/tokens/css/tokens.css`: variables `--cl-*` de `:root` y de `.cl-negativo`. Se regeneran con `npm run generar -w @clover/tokens` desde `diseno/`.

## Componentes

Mismo nombre y mismas props en web y móvil, salvo donde se indica: las firmas están en [`CONTRATO.md`](CONTRATO.md). La columna «Clase» es la equivalencia con el diseño. La ficha de cada componente (props, ejemplo, accesibilidad) está en [`componentes/web.md`](componentes/web.md), [`componentes/web-panel-avanzados.md`](componentes/web-panel-avanzados.md), [`componentes/movil.md`](componentes/movil.md) y [`componentes/movil-avanzados.md`](componentes/movil-avanzados.md).

Además: en móvil, `ProveedorClover`, `useTema()`, `useFuentesClover()`, `useReducirMovimiento()` y `Giro`; en web, `useCampo`, `useCapaModal` y formatos (`formatearEntero`, `formatoPesos`, `formatoNumero`, `formatoPorcentaje`, `formatoBoleto`). Añadidos que el diseño dibuja: `Cuenta`, `LeyendaNumeros`, `QrMarcador`, `Chat`, `DiaChat`, `Redactar`; en el panel, `AreaPanel`, `ColaPanel` y `Paginacion`.

| Componente | Clase `cl-*` | Web | Móvil | Uso |
| --- | --- | --- | --- | --- |
| `Icono` | `cl-icono` | listo | listo | `<Icono nombre="boleto" />`; decorativo por defecto, `etiqueta` lo vuelve imagen accesible |
| `Logo` | `cl-cabecera__logo` | listo | listo | `<Logo variante="horizontal_positivo" alto={28} />` (archivo original, nunca redibujado) |
| `Texto` | `cl-display` … `cl-dato`, `cl-mono`, `cl-rotulo` | listo | listo | `<Texto nivel="h2" mono>` |
| `Negativo` | `cl-negativo` | listo | listo | contenedor que invierte a blanco sobre negro |
| `Boton` | `cl-btn`, `--compra`, `--secundario`, `--texto`, `--bloque` | listo | listo | `<Boton variante="compra" bloque>Pagar $ 160.000</Boton>` |
| `BotonIcono` | `cl-btn-icono` | listo | listo | `<BotonIcono icono="cerrar" etiqueta="Cerrar" />` |
| `Campo`, `Entrada` | `cl-campo`, `cl-entrada` | listo | listo | etiqueta, ayuda y error enlazados |
| `CodigoVerificacion` | `cl-codigo` | listo | listo | seis cifras |
| `Casilla`, `Opcion`, `Interruptor` | `cl-casilla`, `cl-interruptor` | listo | listo | |
| `CargaArchivo` | `cl-archivo` | listo | listo | cédula, factura, póliza |
| `Cabecera` | `cl-cabecera` | listo | listo | con logo, con título y atrás, grande |
| `BarraPestanas` | `cl-tabbar` | listo | listo | `conjunto="compradores" \| "rifadores"` |
| `TarjetaRifa` | `cl-rifa`, `cl-rifa--destacada` | listo | listo | |
| `Etiqueta` | `cl-etiqueta--*` | listo | listo | activa, ganador, exito, pendiente, neutra, alerta, dato |
| `InsigniaVerificado` | nuevo (reemplaza al escudo en `cl-verificado`) | listo | listo | `<InsigniaVerificado tamano={16} />`; tamaños 16, 18, 20, 24 y 40; «Rifador verificado» sola, `decorativo` junto al texto |
| `Verificado` | `cl-verificado` | listo | listo | insignia + «Verificado» / «Rifador verificado»; `soloIcono` junto a un nombre |
| `SelloGarantias`, `Garantias` | `cl-sello`, `cl-garantias` | listo | listo | compacto y completo |
| `BandaEnsayo` | `cl-banda-ensayo` | listo | listo | «Ninguna compra es real» |
| `LineaResponsable` | `cl-responsable` | listo | listo | «Juega con responsabilidad · +18 · Aplican condiciones» |
| `Boleto` | `cl-boleto`, `--horizontal` | listo | listo | vertical y horizontal |
| `CuadriculaNumeros`, `Numero` | `cl-numeros`, `cl-numero` | listo | listo | estados reservado, vendido, seleccionado, mío, ganador |
| `Progreso` | `cl-progreso` | listo | listo | |
| `Chips`, `Chip`, `Segmentado`, `Pestanas` | `cl-chip`, `cl-segmentado`, `cl-pestanas` | listo | listo | |
| `Pasos`, `BarraPasos` | `cl-pasos`, `cl-pasos-barra` | listo | listo | |
| `Video` | `cl-video` | listo | listo | |
| `Burbuja`, `AvisoBloqueo`, `ContextoChat`, `DatoOculto` | `cl-burbuja--*`, `cl-chat__*`, `cl-dato-oculto` | listo | listo | |
| `Perfil`, `Avatar` | `cl-perfil`, `cl-avatar` | listo | listo | |
| `EstadoVacio`, `EstadoError`, `Cargando`, `Esqueleto` | `cl-estado`, `cl-cargando`, `cl-giro`, `cl-esqueleto` | listo | listo | |
| `Aviso`, `Notificacion` | `cl-aviso`, `cl-toast` | listo | listo | |
| `Dialogo`, `HojaInferior` | `cl-hoja`, `cl-velo` | listo | listo | foco atrapado y Escape en web |
| `Lista`, `Resumen` | `cl-lista`, `cl-resumen` | listo | listo | |
| `FotoPremio` | `cl-foto` | listo | listo | marcador gris; nunca fotos de terceros |
| Panel: `MesaPanel`, `MenuLateral`, `Tabla`, `Detalle`, `Datos`, `Documentos`, `Acciones`, `Cifra` | `cl-mesa-panel`, `cl-menu-lateral`, `cl-tabla`, … | listo | no aplica | solo web |
| `Calendario` | nuevo | listo | listo | elegir fecha y hora del sorteo |
| `GraficaBarras`, `GraficaLinea` | nuevo | listo | listo | ventas por día, avance |
| `Simulador` | nuevo | listo | listo | ingresos de una rifa |
| `MarcoCamara` | nuevo | listo | listo | escáner de QR y foto de documento |
| `MapaNumeros` | nuevo | listo | listo | mapa mini de números vendidos |
| `Pasarela` | nuevo | listo | listo | resumen y medio de pago dentro del chat |

## Cambio de marca: insignia de rifador verificado (01/12/2026)

**Este ícono reemplaza al oficial del manual por decisión del usuario del 01/12/2026** (eligió la opción B, «el sello»). El manual de marca y `diseno/` no se tocaron: hay que actualizarlos después.

- Antes: el escudo con chulo (`verificado`, uno de los 8 oficiales), en línea y del color del texto.
- Ahora: `InsigniaVerificado`, un sello de borde ondulado (ocho ondas, un solo trazo) en Verde Trébol con el chulo en tinta. Es el **único ícono relleno y a dos colores fijos** del sistema: no hereda `currentColor` y se ve igual sobre papel, gris y negativo. Nunca chulo blanco sobre verde (tinta sobre verde: 8,07:1).
- Dibujo en `@clover/tokens/insignia` (`insigniaVerificado`, `insigniaVerificado16`, `svgInsignia()`); geometría en `packages/tokens/herramientas/sello.py`. A 16 px usa una variante afinada (ondas más hondas, chulo de 2,6) para que se vean ondas y no un círculo.
- Tamaños: 16 junto a un nombre, 18–24 en listas, cabeceras y garantías, 40 en el perfil.
- Accesibilidad: sola dice «Rifador verificado»; `decorativo` cuando el texto al lado ya lo dice.
- Dónde aparece ya: `Verificado` (tarjeta de rifa, ficha, perfil, video), la fila con clave `"rifador"` de `Garantias`, y las props nuevas `verificado` de `Cabecera` (chat) y de `ElementoLista` (lista de mensajes). Para la fila «Insignia de rifador verificado» del perfil público, usa `<InsigniaVerificado tamano={24} decorativo />` junto al texto.
- Sin cambios: «Premio verificado», «Póliza vigente», «Derechos pagados» y «Autorización» conservan sus íconos de línea; el `SelloGarantias` compacto y el código de verificación del boleto también.
- El ícono `verificado` (escudo) sigue en el sprite por si el manual lo usa en otro sentido, pero ya no marca al rifador verificado.

## Decisiones

Tomadas sin preguntar, por ser lo más sobrio; cada una se puede revertir.

1. **El CSS del diseño es la fuente de los estilos web.** `ui-web` copia `diseno/clover/clover.css` (secciones 2 a 22) a `src/estilos/componentes.css` con `npm run estilos -w @clover/ui-web`, y los componentes producen el mismo marcado `cl-*`. Así la web es idéntica a `componentes.html`. Lo que el código necesita y el diseño no trae va aparte, con su porqué, en `codigo.css` y `avanzados.css`.
2. **Los tokens se generan, no se copian a mano.** `npm run generar -w @clover/tokens` lee `diseno/marca/tokens/clover-tokens.json` y `clover.css`, falla si no coinciden y escribe `src/generado.ts` y `css/tokens.css`. Los íconos salen del sprite como datos (un solo origen para web y móvil) y los logos se guardan byte a byte.
3. **Paquetes como fuente TypeScript**, sin compilación propia: Next.js los transpila (`transpilePackages`) y Metro los lee directo.
4. **Fuentes en móvil desde `@expo-google-fonts/geist` y `geist-mono`** (la misma Geist, licencia OFL), porque React Native no elige pesos de una fuente variable en Android. En web se usan los archivos variables de `diseno/marca/fonts`.
5. **TypeScript 6.0 y ESLint 9**, no las últimas (7 y 10): typescript-eslint y los complementos de `eslint-config-next` aún no las admiten. Detalle en `VERSIONES.md`.
6. **Lint estricto** (`typescript-eslint` strict): por ejemplo, sin aserciones no nulas (`!`).
7. **Los datos llegan ya formateados como texto** y nunca se parten (`cl-sin-partir` en web; una sola línea o espacios duros en móvil).
8. **El rojo solo en formularios.** `EstadoError`, el simulador con pérdida y los permisos negados de la cámara se dicen en negro, con ícono y palabra.
9. **`Pasarela` no pide datos de tarjeta**: elige el medio y lleva a la página del proveedor («Pago procesado por …»). Contradice a propósito el dibujo de C31, que mostraba número, vencimiento y CVV dentro del chat.
10. **`MarcoCamara` en modo rostro usa un óvalo**, no esquinas: una cara no es un documento. Las guías de QR y documento sí llevan la esquina ganadora.
11. **Calendario**: la fecha elegida va en tinta, no en verde (elegir no es ganar); la semana empieza el lunes; la hora es HH:MM de 24 horas.
12. **Gráficas en SVG propio**, sin librerías: barras grises (3,9:1) y solo la resaltada en Verde Trébol con borde de tinta; cada gráfica trae su tabla o lista equivalente accesible.
13. **CuadriculaNumeros** usa `aria-disabled` en vendidos y reservados para que se puedan recorrer con flechas.
14. **En móvil, `Selector` abre una `HojaInferior`** con opciones, porque no hay un selector común a iOS, Android y web; `CodigoVerificacion` es un solo campo invisible con `one-time-code`.

## Archivos copiados desde `diseno/marca/` (el usuario decide si se suben a un repositorio)

El manual es borrador de uso interno. Estas copias viven dentro de `packages/` y se regeneran desde `diseno/`:

- `packages/tokens/fuentes/`: `Geist-VariableFont_wght.ttf`, `GeistMono-VariableFont_wght.ttf`, `OFL_Geist.txt` y `OFL_GeistMono.txt`.
- `packages/tokens/logos/`: los 30 SVG de `diseno/marca/logo/`, sin cambios; el mismo contenido va como texto en `packages/tokens/src/logos.generado.ts`.
- `packages/tokens/src/iconos.generado.ts`: los 88 íconos de `diseno/clover/iconos.svg` (8 oficiales del manual y 80 del sistema) como datos.
- `packages/tokens/src/generado.ts` y `css/tokens.css`: los valores de `diseno/marca/tokens/clover-tokens.json`.
- `packages/ui-web/src/estilos/componentes.css`: copia de `diseno/clover/clover.css`.

## Lo que falta o no se comprobó

- Dispositivos reales iOS y Android, simuladores, TalkBack y VoiceOver: solo se comprobó en Expo para web y con Testing Library.
- Márgenes seguros reales (las apps deben pasar `useSafeAreaInsets().bottom`).
- Sombra del boleto en Android (`elevation` sin fondo).
- En Expo para web, `Dialogo` y `HojaInferior` quedan con dos `role="dialog"` anidados (el de `Modal` de react-native-web y el propio); Escape funciona.
- `TarjetaRifa` dentro de una burbuja del chat no tiene la variante compacta de 64 px del diseño.
