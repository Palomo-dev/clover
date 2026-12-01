# Compradores web · cómo construir una pantalla

Lee también `PLAN.md`, con las rutas, la navegación y los datos por pantalla.

## Fuente de verdad

- **Diseño web (manda en la disposición):**
  - `diseno/cweb/fN/*.html`, una mesa por estado, con la lista en `fN/indice.txt`.
  - `diseno/cweb/fN.md`, la especificación.
  - `diseno/cweb/base.md`, el armazón.
- **Textos:** `diseno/comp/fN.md` y `diseno/comp/CAMBIOS.md`. Se copian tal cual; los textos solo web están en `base.md` §9.
- **Celular en pantallas que no se dibujaron a 390:** sigue la app (`diseno/comp/p/*.html`) dentro del encabezado web.
- No modifiques nada en `diseno/`.

## Reglas de código

- Next.js 16 (App Router) con TypeScript estricto (`noUncheckedIndexedAccess`). Las páginas son componentes de cliente (`'use client'`).
- **Datos:** solo con `useConsulta((repo) => repo.algo(), [deps])` y `useRepositorio()` de `@/datos/…`, y la sesión con `useSesion()`. Nunca importes los datos de ejemplo directamente en una pantalla.
- **Lógica pura:** de `@clover/datos-compradores`, que trae `pesos`, `fecha`, `fechaHora`, `numeroBoleto`, `textoVendidos`, `temporizador`, `filtrarMensaje`, validaciones, etc. No la dupliques.
- **Marco de página:** `Marco` o `MarcoCompra` de `@/locales`, con la pestaña activa correcta y `pie` donde lo pide `PLAN.md`.
- **Piezas ya hechas en `@/locales`:**
  - `Icono` (nombres del sprite `public/iconos.svg`, sin el prefijo `cl-i-`), `Firma`, `Responsable`, `Progreso`, `Migas` y `Pagina`.
  - `Dialogo`: 588 px en escritorio, hoja inferior en celular.
  - `Vacio`, `ErrorCarga`, `Esqueleto` y `Cargando`.
  - `Temporizador`.
- **Componentes:** `@clover/ui-web` todavía no existe. Las piezas propias de tu flujo van en `src/locales/fN/`, con el marcado y las clases del diseño (`cl-`, de `src/estilos/clover.css`; `cw-` y `cw-fN-`, de `src/estilos/web.css`). Esos dos CSS son copias del diseño y no se editan. Los ajustes de producción y de celular de tu flujo van en `src/estilos/fN.css`, con selectores bajo tus clases.
- **Estados:**
  - Cargando y error salen de `useConsulta`. Se fuerzan con `?demo=cargando` y `?demo=error`.
  - El vacío lo decides tú, y se fuerza con `?demo=vacio` (lee `useDemo()`).
  - Las variantes de una mesa (diálogos abiertos, pasos) deben poder alcanzarse con la interfaz. Cuando haga falta para revisar, también con un parámetro (`?dialogo=bloquear`).
- **Accesibilidad:**
  - Todo se usa con teclado: foco visible, orden lógico, Escape cierra diálogos y las flechas mueven la cuadrícula de C4.
  - Nombres accesibles en botones de ícono, `aria-current` en navegación, `role="alert"` o `status` en avisos, etiquetas en todos los campos y errores asociados con `aria-describedby`.
- **Marca:**
  - Verde Trébol ≤ 10 % y un solo botón verde por pantalla, el de compra.
  - Texto verde: `#00804A`.
  - La línea «Juega con responsabilidad · +18 · Aplican condiciones» va en toda pantalla de compra: C17, C1, C2, C4, C5, C6, C7, C8, C31 y sus variantes.
  - Se dice «boleto».
- **Simulados, y dicho en pantalla:**
  - Video: marcador con póster.
  - Pasarela: formulario simulado de «pasarela de pagos». La app nunca recibe datos de tarjeta, solo el resultado.
  - Chat: eco local del repositorio.
  - Asistente: guion del repositorio, siempre con la etiqueta «Inteligencia artificial».
  - Cámara y notificaciones: permisos del navegador con su explicación previa.
- **Pruebas:** al menos una prueba de comportamiento por flujo en `src/app/**/*.test.tsx` o `src/locales/fN/*.test.tsx`, con Vitest, jsdom y Testing Library.

## Cómo comparar con el diseño

La app corre en `http://localhost:3101`, en un servidor que ya está arrancado y que no debes arrancar ni parar.

```sh
cd C:\Users\USUARIO\clover\apps\compradores-web
python herramientas/foto.py diseno:f1/C2-1440.html 1440 1600   # la mesa
python herramientas/foto.py /rifas/moto-yamaha-mt03 1440 1600   # tu pantalla
node herramientas/foto-celular.mjs /rifas/moto-yamaha-mt03 390 844              # celular (emula el dispositivo)
node herramientas/foto-celular.mjs /rifas/moto-yamaha-mt03 390 844 --completa   # página entera
```

- **A 390 usa `foto-celular.mjs`.** `foto.py` no baja de unos 500 px, porque es el mínimo de Chrome sin ventana. `foto-celular.mjs` también avisa si hay desborde horizontal.
- **Desde Git Bash**, antepón `MSYS_NO_PATHCONV=1` a los comandos que reciben una ruta como `/rifas/...`. Si no lo haces, Bash la convierte en `C:/Program Files/Git/rifas/...`. Desde PowerShell no hace falta.

- Las capturas quedan en `.capturas/`. Ábrelas con la herramienta de lectura de imágenes y compáralas lado a lado.
- Corrige textos, orden, espaciado, tamaños, colores y estados. El navegador dibujado de las mesas de 390 no se construye.
- Revisa también el ancho de tableta (1024) y que nada se desborde.

Para revisar tipos y lint:

```sh
cd C:\Users\USUARIO\clover\apps\compradores-web
npx tsc --noEmit -p tsconfig.json
npx eslint src/app/<tus rutas> src/locales/fN
```
