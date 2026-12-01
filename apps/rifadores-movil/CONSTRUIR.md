# Guía para construir las pantallas (un constructor por flujo)

App: `C:\Users\USUARIO\clover\apps\rifadores-movil` (Expo 58, React Native 0.88, expo-router, TypeScript estricto).
Fuente de verdad: tus especificaciones `C:\Users\USUARIO\clover\diseno\rifa\f4.md … f7.md`, `diseno/rifa/COMUN.md` y las mesas HTML `diseno/rifa/p/R01.html … R28.html` (una sección `data-mesa` por estado). **No modifiques nada en `diseno/`.** Textos y cifras exactos del diseño; si algo no cuadra con el paquete de datos, manda el diseño y lo anotas.

## Qué archivos son tuyos

| Flujo | Rutas (app/) | Carpeta propia |
| --- | --- | --- |
| 4 · Alta (R1–R6) | `alta/**`, `(pestanas)/inicio.tsx`, `cuenta/datos-bancarios.tsx` | `src/flujos/f4/` |
| 5 · Crear rifa (R7–R13) | `crear-rifa/*.tsx` (no `_layout.tsx`), `rifa/[id]/revision.tsx` | `src/flujos/f5/` |
| 6 · Vender y cerrar (R14–R18) | `rifa/[id]/panel.tsx`, `sorteo.tsx`, `entrega.tsx`, `liquidacion.tsx`, `cuenta/historial.tsx`, `(pestanas)/mis-rifas.tsx` | `src/flujos/f6/` |
| 7 · Videos, mensajes y asistente (R19–R28) | `cuenta/perfil-publico.tsx`, `grupos.tsx`, `respuestas-automaticas.tsx`, `notificaciones.tsx`, `videos/**`, `mensajes/**`, `(pestanas)/mensajes.tsx`, `(pestanas)/perfil.tsx` | `src/flujos/f7/` |

Pruebas en `__tests__/fN-*.test.tsx`. **Todo lo demás es compartido y no se edita** (`src/locales`, `src/tema.ts`, `src/datos`, `src/estado`, `src/permisos.tsx`, `src/navegacion`, `app/_layout.tsx`, `app/(pestanas)/_layout.tsx`, `app/crear-rifa/_layout.tsx`, `package.json`, configs). Si un componente compartido no te sirve, haz una variante en tu carpeta y dilo en tu informe. Puedes crear rutas nuevas solo dentro de tus carpetas de rutas. **No instales nada, no hagas commits.**

## Piezas que ya existen

- `@/tema`: `color`, `claro` (fondo, superficie, superficie2, linea, lineaControl, texto, texto2, texto3, textoVerde, error), `negativo`, `espacio[1..8]` (4,8,12,16,24,32,48,64), `radio`, `esquina.s|m|l` (esquina ganadora), `medida` (controlAlto 48, cabeceraAlto 56, tabbarAlto 64), `sombra`, `estilosTexto`, `mono`, `margen` (16).
- `@/locales` (componentes locales; `@clover/ui-movil` aún está pendiente):
  - `Texto` (`nivel` display|h1|h2|h3|cuerpo|cuerpoFuerte|pie|rotulo|dato, `tono` primario|secundario|verde|error|deshabilitado|sobreTinta|sobreTinta2, `mono`, `centrado`), `Cifra` y `Fuerte` en línea.
  - `Icono` (`nombre`: los de `src/locales/iconos-datos.ts`, incluidos los de rifa: camara-no, linterna, firma, trazo, microfono, voltear, archivar, sin-notificaciones, circulo), `Logo`.
  - `Boton` (`variante` primario|compra|secundario|texto|sobreTinta|secundarioSobreTinta, `icono`, `iconoFinal`, `dato`, `bloque`, `deshabilitado`, `cargando`), `BotonIcono`, `Campo` (etiqueta, ayuda, error, prefijo, sufijo, mono, accesorio; props de TextInput), `Casilla`, `Interruptor`, `Chip` (`sugerido` = borde discontinuo de la IA), `Segmentado`.
  - `Tarjeta` (borde|gris|tinta), `Seccion`, `Separador`, `Fila`, `Lista`, `Insignia`, `Etiqueta` (activa|exito|pendiente|neutra|alerta|ganador|dato), `ChipOrigen` (ley/supuesto), `Aviso` (info|exito|alerta|tinta|error), `Progreso`, `Resumen` (filas con `origen`), `Avatar`.
  - `Pantalla` (cabecera `{titulo, atras, cerrar, acciones, sobreTinta, linea, subtitulo}` o `false`, `accion` = barra fija abajo, `onActualizar`/`actualizando` = arrastrar para actualizar, `sobreTinta`, `fija`, `conPestanas` en las raíces de pestaña), `Cabecera`, `BarraAccion`, `Hoja` (hoja inferior con asa: `visible`, `onCerrar`, `titulo`, `accion`, `alta`), `BarraPasos`, `BandaEnsayo` (ya la pinta `Pantalla`).
  - `Cargando`, `ErrorCarga`, `Vacio`, `PermisoPrevio`, `PermisoNegado`.
- Datos: `useCarga((repo) => repo.obtenerX(...), [deps])` → `{ estado: "cargando"|"listo"|"error", datos, error, recargar, actualizando, reintentar, fijar }`; `useRepositorio()` para escribir. Interfaz en `packages/datos-rifadores/src/repositorio.ts`; lógica pura (simulador, fechas de sorteo, formatos, validaciones, `ocultarContactos`, `AVISOS_CHAT`) en `@clover/datos-rifadores`. Formatea siempre con `formatearPesos`, `formatearFecha`, `formatearBoleto`, etc. Nunca escribas porcentajes fijos: salen de `repo.obtenerReglas()` con su `origen`.
- `@/estado/app`: `useApp()` → `altaHecha`, `setAltaHecha`, `abrirHojaCrear`. `@/estado/borrador`: `useBorrador()` (solo flujo 5) → `borrador`, `reglas`, `hoy`, `cambiar`, `guardar`, `descartar`.
- `@/permisos`: `usePermiso("camara"|"microfono"|"fotos"|"notificaciones")` → `{ estado: "sin-pedir"|"concedido"|"negado", pedir, dialogo }`. Monta `{dialogo}` en la pantalla (en web simula el diálogo del sistema). Flujo: pantalla previa propia → `pedir()` → si `negado`, `PermisoNegado` con «Abrir Ajustes». Cámara real con `CameraView` de `expo-camera`; fotos con `expo-image-picker`; archivos con `expo-document-picker`; video con `expo-video`; portapapeles con `expo-clipboard`; compartir con `Share` de react-native.

## Reglas

- **Tamaños de rifa (cambio del usuario, manda sobre f5/f6):** salen del catálogo `reglas.tamanos` (habilitado / por validar, hasta 100.000 boletos). Ningún texto dice «100, 1.000 o 10.000». Boletos con `formatearBoleto(n, tamano.cifras)`. R8: selector desde el catálogo; «por validar» solo en ensayo con la nota «Tamaño en validación con el operador. Por ahora solo en ensayo.» R14: mapa por bloques con conteo y buscador de número. R15: número y serie del premio mayor con `explicarGanador`.

- Estados de cada pantalla como en las mesas. Para poder revisarlos, cada pantalla acepta `?variante=` (con `useLocalSearchParams`) que fuerza el estado dibujado (p. ej. `/alta/estado?variante=rechazada`, `/inicio?variante=vacio`). Por defecto, el estado que sale de los datos de ejemplo.
- Exporta en `src/flujos/fN/recorrido.ts` una lista `export const RECORRIDO_FN: { codigo: string; nombre: string; ruta: string }[]` con cada estado y su ruta (la usa la pantalla «Recorrido de pantallas»).
- Navegación real entre pantallas (botones, filas, pasos). Pantallas de pasos sin pestañas (ya están fuera de `(pestanas)`); las raíces de pestaña usan `conPestanas` y `cabecera={{ atras: false, … }}`.
- Marca: verde ≤ 10 % (botón `compra` una vez por pantalla como máximo; Autorizada/Pagado/Verificado en Verde Texto sin fondo); rojo solo en formularios; cifras en mono y sin abreviar; esquina ganadora; «boleto», nunca «ticket»; español de Colombia tuteando.
- Accesibilidad: todo lo tocable con `accessibilityRole` y etiqueta, 48 px de área táctil, títulos con rol de encabezado (Texto ya lo hace), estados que no dependen solo del color, `accessibilityLiveRegion` en avisos que aparecen.
- Servicios simulados y dicho en pantalla donde toca: verificación de identidad, pasarela (la app nunca ve datos de tarjeta), póliza, chat con eco local, asistente y respuestas automáticas guionizados y siempre marcados «Asistente de Clover · Inteligencia artificial» / «Respuesta automática».

## Revisar

- Tipos: `npx tsc --noEmit` (desde la carpeta de la app). Lint: `npx eslint app src`. Corrige solo lo de tus archivos; otros constructores trabajan a la vez.
- Pruebas: `npx jest __tests__/fN` (Testing Library 14: `await render(...)`, `await fireEvent.press(...)`, `await screen.findBy…`; copia el mock de `react-native-safe-area-context` de `__tests__/base.test.tsx`). Prueba al menos la lógica que pinta cifras y estados.
- Visual: Expo para web ya corre en **http://localhost:8102** (recarga sola). Los diseños se ven en **http://127.0.0.1:8766/rifa/p/R07.html** (todas las mesas de la pantalla apiladas). Abre **tu propia pestaña** del navegador integrado (`tabs_create`, luego `resize_window` 390 × 844 en esa pestaña), compara cada estado con su mesa y ciérrala al terminar. No reinicies ni detengas el servidor de Expo.
