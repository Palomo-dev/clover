# Clover · Panel de administración · plan del código

App Next.js 16 (App Router) con TypeScript, escritorio a 1440 px, puerto **3103**. Paquete `@clover/panel`.
Fuente de verdad: `C:\Users\USUARIO\clover\diseno\panel\` (no se modifica). Manda `COMUN.md` §11 y `CONSTRUIR.md`; el detalle de cada pantalla está en `g1.md` (A1–A6), `g2.md` (A7–A12) y `g3.md` (A13–A16), y el marcado aprobado en `fuente/*.html` (capturas en `vista/*.png`).

## 1. Pantallas y rutas

| Pantalla | Ruta | Quién la ve | Estados aparte del diseño |
| --- | --- | --- | --- |
| A1 Ingreso | `/ingreso` | todos, sin sesión | paso 2 con código · cuenta bloqueada |
| A2 Tablero | `/tablero` | equipo | descartar alerta con motivo · cargando |
| A3 Perfiles | `/perfiles` | equipo | rechazar con motivo · comparar lado a lado |
| A4 Revisión de rifas | `/rifas` | equipo | devolver con motivo · reabrir con doble aprobación |
| A5 Autorizaciones | `/autorizaciones` | equipo | radicar (modo Aliado) · ensayo, modo Simulado |
| A6 Sorteos | `/sorteos` | equipo | fuentes que no coinciden · corrección con doble aprobación |
| A7 Finanzas | `/finanzas` | equipo | conciliación con diferencia · quien pide no aprueba |
| A8 Entregas | `/entregas` | equipo | entrega vencida · cerrar entrega |
| A9 Reclamos y fraude | `/reclamos` | equipo | alerta de fraude · bloqueo en chat |
| A10 Bitácora | `/bitacora` | equipo | exportar · detalle de un registro |
| A11 Configuración | `/configuracion` | equipo (edita el superadministrador) | aprobar cambio pendiente · guardar cambios |
| A12 Fiscalización | `/fiscalizacion/[pestana]` (`rifas`, `ventas`, `resultados`, `derechos`, `bitacora`) | solo el rol de fiscalización | exportar un reporte · ver un comprobante |
| A13 Moderación de videos | `/videos` | equipo | rechazar con motivo · cola vacía |
| A14 Reportes | `/reportes` | equipo | sancionar · reporte de grupo |
| A15 Sanciones | `/sanciones` | equipo | segunda aprobación de expulsión · suspendidos |
| A16 Calidad del asistente | `/asistente` | equipo | consumo por usuario · respuesta automática reportada |

- `/` lleva a `/tablero` (equipo) o a `/fiscalizacion/rifas` (fiscalización); sin sesión, a `/ingreso`.
- **Parámetros de URL comunes** (para enlazar y para comparar con el diseño):
  - `?id=…` elige el elemento de la cola (RF-00170, US-100745…). Sin `id`, se elige el primero.
  - `?pestana=…` la pestaña de estado de la cola.
  - `?q=…` la búsqueda; `?pagina=…` la página.
  - `?accion=…` abre el diálogo de esa acción sobre el elemento elegido (`rechazar`, `devolver`, `reabrir`, `sancionar`…). Así cada estado del diseño tiene su URL.
- El rol de fiscalización que pide una ruta del equipo va a `/fiscalizacion/rifas`; el equipo que pide `/fiscalizacion/*` ve un 403 sobrio.

## 2. Menú lateral (igual en A2–A16)

Componente local `MenuLateral` (en `src/locales/`), que reemplaza al marcador `<!--MENU …-->` de los diseños. Mismo orden, íconos y conteos que `diseno/panel/armar.py`:

| Grupo | Elemento | Ruta | Ícono | Pendientes |
| --- | --- | --- | --- | --- |
| — | Tablero | `/tablero` | `tablero` | — |
| Operación | Perfiles | `/perfiles` | `usuarios` | A3 |
| Operación | Revisión de rifas | `/rifas` | `rifas` | A4 |
| Operación | Autorizaciones | `/autorizaciones` | `autorizacion` | A5 |
| Operación | Sorteos | `/sorteos` | `sorteo` | A6 |
| Dinero | Finanzas | `/finanzas` | `finanzas` | A7 |
| Dinero | Entregas | `/entregas` | `entregas` | A8 |
| Dinero | Reclamos y fraude | `/reclamos` | `alerta` | A9 |
| Moderación | Videos | `/videos` | `video-revisado` | A13 |
| Moderación | Reportes | `/reportes` | `reportar` | A14 |
| Moderación | Sanciones | `/sanciones` | `bloquear` | A15 |
| Moderación | Calidad del asistente | `/asistente` | `asistente` | A16 |
| Control | Bitácora | `/bitacora` | `bitacora` | — |
| Control | Configuración | `/configuracion` | `ajustes` | — |
| Control | Fiscalización | `/fiscalizacion/rifas` | `auditar` | — |

- Los conteos salen de `repositorio.pendientes()` y no se escriben a mano. Con los datos de ejemplo dan 23, 14, 9, 3, 18, 6, 11, 37, 21, 5 y 12 (total 159), como en el diseño.
- El rol de fiscalización ve «Solo lectura» y solo sus cinco pestañas (Rifas, Ventas, Resultados, Derechos, Bitácora).
- Al pie, la persona con la sesión (iniciales, nombre, rol) y «Salir».
- El elemento activo lleva `aria-current="page"`. El menú es un `<nav aria-label="Panel">`.
- Con `CLOVER_ENTORNO=ensayo` (por omisión) va la banda de ensayo fija arriba: «Entorno de ensayo · Nada de lo que hagas aquí mueve dinero ni tiene efecto legal».

## 3. Estructura del código

```
apps/panel/
  PLAN.md  ENTREGA.md  BRECHAS-api.md
  plan/g1.md g2.md g3.md          ← detalle por pantalla (datos de cola y detalle, operaciones)
  src/
    app/                          ← rutas (App Router)
      ingreso/                    A1
      (panel)/layout.tsx          menú lateral + banda de ensayo + control de sesión
      (panel)/tablero/ … /asistente/
      (panel)/fiscalizacion/[pestana]/
    acciones/                     ← acciones del servidor ("use server"), una por grupo
    datos/
      tipos/comun.ts              tipos comunes (sesión, rifa, usuario, sugerencia, motivo, doble aprobación…)
      tipos/operacion.ts          A1–A6 + RepositorioOperacion
      tipos/dinero.ts             A7–A12 + RepositorioDinero
      tipos/moderacion.ts         A13–A16 + RepositorioModeracion
      repositorio.ts              interfaz Repositorio = común + tres grupos
      ejemplo/                    implementación en memoria (historia del 04/12/2026 10:42)
      api/                        implementación contra el backend (paso 3)
      index.ts                    obtenerRepositorio(): elige por CLOVER_DATOS
    reglas/                       lógica pura: motivo, doble aprobación, separación de funciones, permisos
    locales/                      componentes propios del panel y formatos (no van a los paquetes compartidos)
```

- **Datos:** las pantallas son componentes de servidor que leen de `obtenerRepositorio()`. Las acciones (aprobar, rechazar…) son acciones del servidor que llaman al repositorio y revalidan la ruta. Ninguna pantalla importa `datos/ejemplo` directamente.
- **Sesión:** cookie `clover_panel_sesion` (httpOnly, SameSite=Lax) con el token que devuelve `verificarCodigo`. El `layout` de `(panel)` pide `repositorio.sesion(token)`; sin sesión, redirige a `/ingreso`.
- **Variables de entorno:** `CLOVER_DATOS=ejemplo|api` (por omisión `ejemplo`), `CLOVER_API_URL`, `CLOVER_ENTORNO=ensayo|produccion` (por omisión `ensayo`).
- **Ingreso de ejemplo:** usuarios `agomez`, `jtorres`, `crios`, `smejia`, `vortiz`, `dcardenas` y `fiscal.01`; contraseña y código del adaptador simulado en `src/datos/ejemplo/equipo.ts`. Cinco intentos fallidos bloquean la cuenta.

## 4. Reglas de control en el código

Están en `src/reglas/` (con pruebas) y las usan **las dos capas**: la interfaz, para no ofrecer lo que no se puede hacer, y el repositorio, para rechazarlo igual si llega.

| Regla | Dónde se ve | Función |
| --- | --- | --- |
| Toda decisión negativa pide motivo de una lista + texto libre (≥ 10 caracteres) | A3–A9, A11, A13–A16 | `validarMotivo` |
| Doble aprobación, nunca la misma persona | devolver dinero, reabrir rifa, corregir resultado, desembolso > $ 20.000.000, cambiar porcentajes o loterías, expulsar | `puedeSegundaAprobacion` |
| Quien aprobó la rifa no captura ni confirma su sorteo; tres personas distintas por sorteo | A6 | `bloqueoSorteo` |
| Quien pide un desembolso no lo aprueba | A7 | `bloqueoDesembolso` |
| La inteligencia artificial solo sugiere | A2–A5, A7–A9, A13–A16 | tipo `Sugerencia` (no hay ninguna operación que la aplique sola) |
| La bitácora solo se lee | A10, A12 | el repositorio no tiene operaciones que la cambien |
| Fiscalización solo lee y exporta | A12 | permisos `fiscalizacion.ver` y `fiscalizacion.exportar`; cualquier escritura devuelve `solo_lectura` |
| Lo que el rol no puede hacer no se muestra como acción | todas | `tienePermiso` |

## 5. Componentes locales previstos (`src/locales/`)

Menú lateral, banda de ensayo, cola con detalle al lado (`cl-mesa-panel`, `cl-panel-area`, `cl-panel-cola`, `cl-detalle`, `cl-acciones`), tabla densa, paginación, diálogo modal (480 y 560 px, con foco atrapado y Escape), campo de motivo, bloque «Sugerencia del asistente», bloque de doble aprobación, botón bloqueado con su razón, lista de chequeos, historial compacto, comparador de dos fuentes, medidor con umbral, desglose contable, hilo de chat con mensaje resaltado, dato enmascarado, selector de sanción, vista previa de video vertical, calendario compacto, plazo en días hábiles, matriz de permisos, cifra del tablero y gráficas sobrias de A2 y A7. Se usan los de `@clover/ui-web` cuando estén listos (ver `docs-ui/SISTEMA-codigo.md`); lo demás queda aquí y se lista en `ENTREGA.md`.

## 6. Detalle por pantalla

Ver `plan/g1.md` (A1–A6), `plan/g2.md` (A7–A12) y `plan/g3.md` (A13–A16): para cada pantalla, las columnas y filtros de la cola, los datos del detalle, las acciones con sus reglas, los métodos del repositorio y las operaciones que se le piden a la API.

## 7. Cambios posteriores al diseño (van también en `ENTREGA.md`)

**Tamaño de la rifa (30/11/2026, pedido del usuario por la sesión directora).** El tamaño ya no es una lista fija; puede haber rifas más grandes, por ejemplo de 100.000 boletos.

- Tipos y regla en lo común: `TamanoRifa`, `EstadoTamano`, `PremioMayor` (`tipos/comun.ts`), `CantidadBoletos = number`, y `src/reglas/tamano.ts` (`TAMANOS_EJEMPLO`, `cifrasDe`, `cifrasVisibles`, `tamanoPorValidar`, `validarPremioMayor`, `numeroGanador`), con pruebas.
- **A11:** nueva sección «Tamaños de rifa»: cantidad de boletos, cifras, regla de sorteo, estado («Habilitado» o «Por validar») y fuente. Ejemplo: 100, 1.000 y 10.000 habilitados; 100.000 por validar (las 4 cifras del número más la última cifra de la serie). Pasar un tamaño a «Habilitado» pide motivo y segunda aprobación (`habilitar_tamano`).
- **A6:** la captura de cada fuente pide número de 4 cifras y serie de 3; la pantalla muestra el número ganador calculado con la regla del tamaño de esa rifa. Decisión propia: en 100.000, la cifra de la serie va adelante (serie 117, número 4058 → 74058).
- **A4:** si la rifa usa un tamaño «por validar», es un punto de riesgo en el chequeo de reglas.
- **A12 y todo número de boleto:** con todas sus cifras y ceros a la izquierda, nunca menos de cuatro (`boleto(n, totalBoletos)`: 0427, 07431).
- Ningún texto dice «100, 1.000 o 10.000».

## 8. Registro de ids añadidos en el código (además de COMUN §11.2 y §11.3)

| Ids | Grupo | Qué son |
| --- | --- | --- |
| RF-00301 a RF-00313 | g1 | Rifas que faltaban para llenar las colas de A4 (por revisar y devueltas) y A5. RF-00306 es la de 100.000 boletos (tamaño «por validar») |
| US-418021 a US-418560 | g1 | Perfiles de relleno de A3 (riesgo bajo, no vencen hoy) |
| RF-00231 a RF-00234 | g1 | Sorteos con número aleatorio (transparencia TA1 y TA2), 100.000 boletos, aprobados por Daniel: RF-00231 por armar (20:00), RF-00232 resultado y acta (10:00), RF-00233 esperando el número (10:41), RF-00234 falla sin respuesta (10:20) |
| RF-00154, RF-00155 | g2 | Sorteos con número aleatorio ya cumplidos (noviembre de 2026) para la vista de la autoridad (TA4): RF-00155 Honda CB 190R, ganó el 04471 vendido; RF-00154 Kia Picanto 2027, ganó el 86203 sin vender (reprogramar) |
| RF-00314 | g1 | Parlante Bose, Lotería de Manizales 02/12/2026: ganó el 07, que no se vendió; ejemplo de «Próximo a reprogramar» (Coljuegos A-20) |
| US-105001 a US-105999 | g2 | Usuarios nuevos de A7–A12, si hacen falta |
| US-106001 a US-106999 | g3 | Usuarios nuevos de A13–A16, si hacen falta |

- Andrés Muñoz (US-100745) es de **Cali**, como en el diseño de A3.
- Quien no es del equipo y actúa (proveedor de identidad, pasarela, operador aliado, la autoridad) es `Actor { tipo: "externo", nombre }`.
