# Rifadores web · reglas para construir las pantallas

Léelo entero antes de escribir código. Vale para los cuatro flujos.

## Fuente de verdad

- **Diseño de cada mesa:** `C:\Users\USUARIO\clover\diseno\rweb\src\<MESA>.html` (marcado con clases `cl-*`, `w-*` y `w4-`–`w7-`) y su foto `diseno\rweb\fotos\<MESA>.png`. La especificación del flujo: `diseno\rweb\f4.md`–`f7.md`; el armazón: `diseno\rweb\base.md`.
- **Textos y comportamiento de la app:** `diseno\rifa\f4.md`–`f7.md`, `COMUN.md` y `CAMBIOS.md`. Los textos se copian **tal cual**: cambia la disposición, no las palabras.
- No modifiques nada en `diseno\`.

## Qué puedes escribir

- Tus rutas en `apps\rifadores-web\src\app\...` (ver tu encargo).
- Tus componentes en `apps\rifadores-web\src\locales\fN\` (N = tu flujo).
- Tu hoja `apps\rifadores-web\src\estilos\fN.css` (ya importada en el layout raíz; clases con prefijo `rN-`).
- Tus pruebas `*.test.tsx` junto a tus archivos.
- **No edites** `src/locales/*.tsx` comunes, `src/datos/`, `src/estilos/{clover,web,app}.css`, `src/app/layout.tsx`, `packages/` ni rutas de otro flujo. Si necesitas un cambio ahí (un dato que el repositorio no da, una prop del marco), resuélvelo en tus archivos y dilo en tu informe.

## Cómo se arma una pantalla

1. Página: `src/app/(app)/<ruta>/page.tsx` (con menú) o `src/app/(alta)/<ruta>/page.tsx` (alta), con `'use client'` y un componente por defecto. En Next.js 16 los parámetros de ruta se leen con `useParams()` de `next/navigation` en componentes cliente.
2. Marco: `MarcoEscritorio` (menú, cabecera, contenido; `enfoque` para crear rifa; `sinContenido` para chat y crear rifa; `capas` para diálogos; `sinCabeceraEnMovil` si la mesa de 390 trae su propio título) o `MarcoEntrada` (alta) de `@/locales/marcos`.
3. Marcado: **porta el HTML de la mesa a JSX** con las mismas clases (`class`→`className`, `style` en objeto, `for`→`htmlFor`, `<svg><use href="#cl-i-x">` → `<Icono nombre="x" tamano={20} />` de `@/locales/icono`). Los logos están en `/marca/<archivo>.svg` y el QR en `/marca/qr-marcador.svg`.
4. Datos: **siempre** desde el repositorio con `useDatos((r) => r.obtenerX(...), [deps])` o `useRepositorio()` de `@/datos/proveedor`; la lógica (simulador, fechas, formatos `formatearPesos`, `formatearFecha`, `formatearBoleto`, validaciones, `ocultarContactos`) de `@clover/datos-rifadores`. Ninguna cifra que el repositorio ya da se escribe a mano. Textos fijos de la pantalla (títulos, ayudas, botones), sí: tal cual el diseño.
5. Estados: la mesa principal sin parámetro; cada mesa de estado con `?estado=<sufijo>` (`useVariante()` de `@/locales/variante`), además del estado real al interactuar (enviar un formulario lleva al estado «enviado», un error de validación muestra el error). Cargando: `Cargando`; error de red: `ErrorCarga` con `recargar`; vacío: `Vacio` (de `@/locales/estados`) o el vacío propio que dibuja la mesa.
6. Diálogos y paneles: `Dialogo` y `PanelDerecho` de `@/locales/dialogo` (foco atrapado y Escape) con el marcado interno de la mesa.
7. Componentes de `@clover/ui-web`: hoy `docs-ui\SISTEMA-codigo.md` los marca todos «pendiente», así que se usa el marcado `cl-*` directo (idéntico al que tendrán). Si al empezar alguno ya figura «listo», úsalo.

## Reglas que no se rompen

- Verde ≤ 10 % por pantalla; nunca texto blanco sobre verde; texto verde sobre blanco en `cl-texto-verde` (#00804A). Rojo solo en errores de campos.
- Se dice **boleto**. Números en Geist Mono sin abreviar.
- Servicios simulados y dichos en pantalla donde aplique: identidad, pasarela (la app nunca ve la tarjeta), póliza, subida de video y evidencias (archivo local con `<input type="file">`, sin subir a ningún lado), chat (eco local), asistente y respuestas automáticas (guionizados, siempre «Inteligencia artificial»), cámara y notificaciones (con su permiso: `navigator.mediaDevices`/`Notification` solo tras un clic y con el estado negado dibujado).
- Accesible: botones reales, `<label>` en cada campo, `aria-label` en botones de ícono, errores con `aria-describedby` y `aria-invalid`, avisos en `aria-live`, foco visible, todo alcanzable con teclado.
- Nada de servicios externos, ni `npm install`, ni commits.

## Cómo comprobar

- El servidor de desarrollo ya corre en `http://localhost:3102` (no lo arranques ni lo detengas).
- Captura y compara con la mesa: `python C:\Users\USUARIO\clover\apps\rifadores-web\herramientas\captura.py R6-1440=inicio R6-390=inicio "R14-1440-compartir=rifas/RF-00142?estado=compartir"` (rutas sin `/` inicial). Mira cada `capturas\<MESA>-par.png` con la herramienta Read (diseño a la izquierda, app a la derecha) y corrige hasta que coincidan: disposición, textos, cifras, tamaños, espacios, verde. Repite.
- Tipos: `cd C:\Users\USUARIO\clover\apps\rifadores-web; ..\..\node_modules\.bin\tsc --noEmit -p tsconfig.json`
- Lint de tus archivos: `..\..\node_modules\.bin\eslint src/app/... src/locales/fN`
- Pruebas: `..\..\node_modules\.bin\vitest run src/locales/fN` (Vitest + Testing Library + jsdom; envuelve en `<ProveedorDatos>`; usa `crearRepositorioEjemplo()` sin latencia: `<ProveedorDatos repo={crearRepositorioEjemplo()}>`). Para componentes que usan `useRouter`/`useSearchParams`/`usePathname`, simula `next/navigation` con `vi.mock`.
