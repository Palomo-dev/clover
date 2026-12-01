# Compradores móvil · cómo se construyen las pantallas

Para los tres subagentes (uno por flujo). Lo escribe la sesión de compradores, que integra.

## Qué haces

Conviertes en React Native (Expo, TypeScript) las pantallas de tu flujo, fieles a los diseños aprobados. Cada pantalla con sus estados, navegable, leyendo y escribiendo solo por el repositorio de datos.

Fuente de verdad, en este orden (rutas absolutas):
1. Tu especificación `C:\Users\USUARIO\clover\diseno\comp\fN.md`: textos exactos, zonas, estados, comportamiento. Copia los textos tal cual, con los cambios de `diseno\comp\CAMBIOS.md`.
2. Las mesas dibujadas `C:\Users\USUARIO\clover\diseno\comp\p\<pantalla>*.html` y sus capturas `diseno\comp\ver\<pantalla>*.png` (ábrelas con Read y míralas). Son el diseño aprobado.
3. `diseno\comp\CONTEXTO.md` (datos y acuerdos) y `diseno\clover\clover.css` cuando necesites una medida exacta.
4. El plan `apps\compradores-movil\PLAN.md` (rutas, gestos, permisos).

**No modifiques nada en `diseno\`, `packages\` ni fuera de `apps\compradores-movil\`.**

## Dónde escribes

- Solo los módulos de tu flujo en `apps\compradores-movil\src\pantallas\fN\` (ya existen como provisionales; reemplázalos). Puedes crear subcomponentes en tu carpeta (`src\pantallas\fN\comun\…`).
- Pruebas de tu flujo en `apps\compradores-movil\pruebas\fN\*.test.tsx`.
- **No edites** `app\` (rutas), `src\locales\`, `src\datos\`, `src\estado\`, `src\permisos\`, `src\adaptadores\`, `src\tema.ts`, `src\config.ts`, `package.json` ni las carpetas de otro flujo. Si te falta algo ahí (un componente, una ruta, un parámetro), hazlo dentro de tu carpeta y dilo en tu informe; yo lo subo a la base si conviene.
- Nada de instalar paquetes.

## La base que ya existe (úsala; no la dupliques)

- `@/locales` — componentes locales (hasta que exista `@clover/ui-movil`):
  - `Texto` (niveles `display h1 h2 h3 cuerpo cuerpoFuerte pie pieFuerte rotulo dato datoPie`; `tono="2"` secundario, `"verde"`, `"error"`), `useTema`, `ProveedorTema`.
  - `Icono` (88 íconos de `@clover/tokens/iconos`, por nombre: `boleto`, `azar`, `buscar`, `filtro`…), `Logo`.
  - `Boton` (`principal | compra | secundario | texto`, `dato="$ 80.000"` en mono, `bloque`, `cargando`), `BotonIcono` (48 px, siempre `etiqueta`), `Chip`, `FilaChips`, `Campo`, `Casilla`, `Interruptor`, `Segmentado`.
  - `Pantalla` (zona segura, barra de estado, banda de ensayo; `negativa` para video y cámara; `sinZonaInferior` si la pantalla tiene pie fijo o barra de pestañas), `Desplazable`, `Cabecera`, `CabeceraGrande`, `PieFijo`, `LineaResponsable`, `Hoja` (hoja inferior con arrastre), `Dialogo`, `useAtrasAndroid`.
  - `Tarjeta`, `FotoMarcador`, `Rotulo`, `Etiqueta`, `SelloGarantias`, `Verificado`, `Progreso`, `BarraPasos`, `Pasos`, `Fila`, `Resumen`, `Datos`, `Avatar`, `Qr`, `Boleto` (vertical, pág. 23), `Seccion`, `Separador`, `CajaIcono`.
  - `Cargando`, `Esqueleto`, `Estado` (vacío / error / resultado), `ErrorCarga`, `Aviso`.
- `@/datos/repositorio` — `useRepositorio()` y `useCarga(repo => repo.algo(), [deps])` → `{ estado, datos, error, actualizando, recargar, reintentar, actualizar }`.
- `@clover/datos-compradores` — tipos, `RepositorioCompradores`, `ErrorDatos` y la lógica pura: formato (`pesos`, `fecha`, `hora`, `fechaHora`, `numeroBoleto`, `cifrasDe`, `rangoBoletos`, `textoVendidos`, `faltan`…), reserva (`MAXIMO_NUMEROS`, `temporizador`, `reglaSorteo`, `numeroGanador`…), validaciones y chat (`trozos`, `filtrarMensaje`…). Lee `C:\Users\USUARIO\clover\packages\datos-compradores\src\repositorio.ts` y `tipos.ts` antes de empezar. Los datos de ejemplo están en `src\ejemplo\` (la historia de Laura).
- `@/estado/app` — `useApp()`: `sesion`, `setSesion`, `primerIngreso`, `terminarPrimerIngreso`, `despuesDeIngresar`, `setDespuesDeIngresar`, `notificacionesPreguntadas`, `marcarNotificacionesPreguntadas`, `avisar(texto)` (aviso emergente).
- `@/permisos/permisos` — `usePermiso("camara" | "fotos" | "guardarFotos" | "notificaciones")` → `{ estado: "desconocido" | "sin_preguntar" | "concedido" | "negado" | "bloqueado", solicitar, refrescar }`, `PermisoPrevio`, `PermisoNegado` (con «Abrir ajustes del teléfono»), `avisoLocal`.
- `@/adaptadores/video` — `VideoRifa` (expo-video o marcador). `@/adaptadores/pasarela` — `FormularioPasarela` (simulada, rotulada «Pasarela de pagos», sin esquina ganadora).
- `@/tema` — `color`, `espacio`, `esquina` (ganadora), `radio`, `medida`, `margen` (16), `estilosTexto`, `fuente`, `mono`, `sombra`.
- `@/config` — `configuracion.ensayo`, `TEXTOS.responsable`, `TEXTOS.asistente`.

Rutas (Expo Router, `router.push(...)`): mira `apps\compradores-movil\app\` y la tabla de `PLAN.md`. Las de dentro de `app\(pestanas)\(descubrir,rifas,boletos,mensajes,perfil)\` se apilan en la pestaña actual y conservan la barra de pestañas; las de `app\` raíz van sin barra. Parámetros con `useLocalSearchParams<{ id: string }>()`.

## Reglas que no se negocian

- **Textos** exactos de la especificación, español de Colombia, tuteando. Se dice «boleto».
- **Números de boleto** con `numeroBoleto(n, rifa.cifras)`: con todas sus cifras (4 o 5). Nada asume 4 cifras como máximo ni ningún texto dice «100, 1.000 o 10.000».
- **Línea de juego responsable** (`<LineaResponsable />`) en toda pantalla donde se compra o se llega a comprar: C17, C1–C8, C19, C26, C28, C30, C31.
- **Verde** solo donde la base lo pone (botón de compra, progreso, ganador, paso hecho, seleccionado). Nunca texto blanco sobre verde. «Tuyo» y la pestaña activa en negro. Verde ≤ 10 % de la pantalla.
- **Accesibilidad:** todo control con `accessibilityRole` y `accessibilityLabel` (los de la base ya lo traen); objetivos táctiles ≥ 48 px (usa `hitSlop` si el dibujo es menor); estados con `accessibilityState`; cambios importantes con `accessibilityLiveRegion="polite"`; nada que dependa solo del color.
- **Estados:** cada pantalla maneja cargando, error (con `ErrorCarga` y reintento) y vacío cuando aplique, más los estados de tu especificación.
- **Sin servicios reales:** video, pasarela, chat y asistente usan los adaptadores y el repositorio de ejemplo. Cámara, fotos y notificaciones usan los módulos de Expo con Permiso previo y estado negado.
- Sin `any`, sin `console.log`, sin estilos con colores sueltos (usa `useTema()` o `color` de los tokens).

## Cómo compruebas

Desde `C:\Users\USUARIO\clover\apps\compradores-movil`:

```
npx tsc --noEmit
npx eslint src/pantallas/fN pruebas/fN
npx jest pruebas/fN
```

Los tres tienen que pasar limpios para tu flujo. Las pruebas: al menos una por pantalla (que se pinta con los datos de ejemplo y que su acción principal hace lo que dice), con `@testing-library/react-native`. Envuelve con el `ProveedorDePrueba` de `pruebas/utilidades.tsx` y usa `await render(...)` (Testing Library 14: `render` es asíncrono); mira `pruebas/base.test.tsx`. Para la navegación, simula `expo-router` con `jest.mock("expo-router", ...)` y comprueba `router.push`.

Para mirar cómo se ve, la app corre en Expo para web (te digo el puerto); captura con el navegador si tienes herramientas, si no, yo comparo las capturas al integrar.

## Tu informe final (corto)

Archivos creados, rutas y parámetros que usas, textos que cambiaste respecto a la especificación y por qué, qué estados quedaron y cuáles no, lo que necesitaste y no estaba en la base, y la salida real de tsc, eslint y jest de tu flujo.
