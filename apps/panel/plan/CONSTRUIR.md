# Panel · cómo se construyen las pantallas en código (paso 2)

Vale para los tres grupos. Manda sobre lo que choque en `diseno/panel/CONSTRUIR.md` (que sigue valiendo para el aspecto).

## 1. Qué escribes y dónde

| Qué | Dónde |
| --- | --- |
| Páginas | `src/app/(panel)/<ruta>/page.tsx` (A1: `src/app/ingreso/page.tsx`, fuera del grupo `(panel)`) |
| Componentes propios de tu grupo | `src/locales/<grupo>/` (`operacion`, `dinero`, `moderacion`) |
| Acciones del servidor | `src/acciones/<grupo>.ts` con `"use server"` |
| Estilos nuevos | al final de `src/locales/estilos/panel.css`, en una sección `/* Código · <grupo> */` con prefijo `px-` (solo variables `--cl-*`). Antes, busca si ya existe: `panel.css` ya trae todo el `extra.css` del diseño (`px-…`, `px-g2-…`, `px-g3-…`) |
| Pruebas de componentes | `*.test.tsx` junto al componente, con `// @vitest-environment jsdom` en la primera línea y `@testing-library/react` |

No toques lo común sin pedirlo: `src/locales/*.tsx` de la raíz de `locales/`, `src/locales/estilos/codigo.css`, `src/app/layout.tsx`, `src/app/(panel)/layout.tsx`, `src/datos/repositorio.ts`, `tipos/comun.ts`, `ejemplo/index.ts`, `ejemplo/contexto.ts`, `reglas/`. Si te falta algo ahí, anótalo en «Pedidos a la sesión» de tu `plan/gN.md` y dilo.

## 2. Lo que ya existe (úsalo)

- **Marco:** `(panel)/layout.tsx` pone la banda de ensayo, el menú lateral con los pendientes (de `repositorio.pendientes()`), el aviso de éxito y `<main id="contenido" class="px-cuerpo-pantalla">`. Tu página empieza directamente con `<div className="cl-panel-area">` (o la cuadrícula propia de A2, o la tabla a todo el ancho de A10/A12).
- **Sesión:** `const { token, sesion } = await exigirPantalla("A3")` (`@/locales/sesion`) al comienzo de cada página. Permisos: `tienePermiso(sesion, "perfiles.decidir")` de `@/reglas/permisos`: **lo que el rol no puede hacer no se muestra** (o se muestra bloqueado con su razón, si el diseño lo dibuja así).
- **Datos:** `obtenerRepositorio()` de `@/datos`. Nunca importes `datos/ejemplo`.
- **Cola** (`@/locales/cola`): `param`, `urlCon`, `CabeceraCola`, `Pestanas`, `Buscador`, `EnlaceFila`, `Paginacion`.
- **Bloques** (`@/locales/bloques`): `Etiqueta`, `Sugerencia`, `BloqueDobleAprobacion`, `Razon`, `BotonBloqueado`, `Historial`, `ColaVacia`, `ErrorCarga`, `FilasEsqueleto`, `nombreActor`.
- **Diálogos** (`@/locales/Dialogo`, cliente): `Dialogo` (sobre `<dialog>` nativo: foco atrapado, Escape, `ancho` = 560 px) y `BotonCancelar`.
- **Motivo** (`@/locales/CampoMotivo`): lista + texto libre, con `minimo` y `detalleOpcional` donde el diseño lo pida.
- **Íconos** (`@/locales/Icono`): `<Icono nombre="asistente" />`, que usa el `Icono` de `@clover/ui-web` (los 88 nombres, tipados como `NombreIcono`). Logos en `/marca/…svg`.
- **Estilos de la base:** `@clover/ui-web/estilos.css` (tokens, fuentes y todas las clases `cl-*` del diseño). De `@clover/ui-web` hoy solo están listos `Icono` y `Logo`; mira `C:\Users\USUARIO\clover\docs-ui\SISTEMA-codigo.md` antes de crear algo que ya exista.
- **Formatos** (`@/locales/formato`): `pesos`, `numero`, `porcentaje`, `fecha`, `hora`, `fechaHora`, `diaSemana`, `boleto`, `NOMBRE_LOTERIA`, `NOMBRE_MODO`. Todo número, monto, fecha, hora, id y código va en Mono (`cl-mono`, `cl-dato`, `cl-tabla__dato`).
- **Acciones** (`@/acciones/comun`, solo servidor): `leerMotivo(fd)`, `aEstado(resultado)`, `avisar(texto)`. En componentes cliente, `EstadoAccion` y `ESTADO_INICIAL` se importan de `@/acciones/estado` (sin `next/headers`).

## 3. Patrón de una cola con detalle

```tsx
// src/app/(panel)/perfiles/page.tsx  (componente de servidor)
export const metadata = { title: "Perfiles" };
export default async function Perfiles({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A3");
  const repo = obtenerRepositorio();
  const cola = await repo.colaPerfiles(token, { pestana: param(p, "pestana"), busqueda: param(p, "q"), pagina: Number(param(p, "pagina") ?? 1) });
  const id = param(p, "id") ?? cola.elementos[0]?.id;
  const detalle = id ? await repo.detallePerfil(token, id) : null;
  const accion = param(p, "accion");
  const volver = urlCon("/perfiles", p, { accion: undefined });
  return (
    <div className="cl-panel-area" style={{ "--cl-detalle-ancho": "640px" } as React.CSSProperties}>
      <section className="cl-panel-cola" aria-label="Cola de perfiles">… tabla con <tr aria-selected> y <EnlaceFila href={urlCon("/perfiles", p, { id: f.id, accion: undefined })}> …</section>
      <aside className="cl-detalle" aria-label="Detalle">…cabeza, cuerpo con Sugerencia/Historial…
        <div className="cl-acciones">…enlaces a ?accion=aprobar / ?accion=rechazar (o botones que abren el diálogo)…</div>
      </aside>
      <DialogoRechazarPerfil abierto={accion === "rechazar"} hrefCerrar={volver} … />   {/* componente cliente de tu grupo */}
    </div>
  );
}
```

- **Fila elegida:** `aria-selected="true"` en el `<tr>` y el enlace de la fila en la primera celda con `EnlaceFila` (toda la fila queda clicable y se llega con Tab).
- **Diálogo de una acción:** componente cliente en `src/locales/<grupo>/` con `useActionState(accionDelServidor, ESTADO_INICIAL)`, `<form action={…}>`, campos ocultos con el id, `CampoMotivo` si aplica, errores del estado (`estado.campos?.motivo_detalle`, `estado.mensaje`) y `BotonCancelar`. La acción del servidor valida, llama al repositorio, y si sale bien: `await avisar("Perfil rechazado. Queda en la bitácora.")`, `revalidatePath("/", "layout")` (para los conteos del menú) y `redirect(volver)`.
- **Estados por URL:** cada mesa del diseño tiene su URL (`/rifas?id=RF-00170&accion=devolver`). Anótala en tu `plan/gN.md`. «Cargando»: `loading.tsx` en la carpeta de la ruta, con `FilasEsqueleto`. «Error»: `error.tsx` (cliente) con `ErrorCarga`. «Cola vacía»: `ColaVacia` cuando la cola no trae elementos.

## 4. Reglas que se ven en el código

- Toda decisión negativa pide motivo (`CampoMotivo` + `validarMotivo` en el repositorio). Doble aprobación con `BloqueDobleAprobacion`; la persona que dio la primera ve la segunda bloqueada con su razón. Separación de funciones: botón bloqueado con candado y la razón escrita (`BotonBloqueado`), sacada del detalle que da el repositorio.
- La inteligencia artificial solo sugiere: `Sugerencia` siempre aparte de los botones de decidir.
- A12 (rol de fiscalización): sin `cl-acciones`, con `cl-solo-lectura`; ningún botón que cambie datos. La bitácora no tiene acciones de escritura.
- Verde Trébol solo en «Ganador», barras de progreso de ventas, paso hecho y el ícono del aviso de éxito. Ningún botón verde. Rojo solo en errores de formulario.
- Tipografía solo con las clases de la base (`cl-h2`, `cl-h3`, `cl-cuerpo`, `cl-cuerpo-fuerte`, `cl-pie`, `cl-dato`, `cl-rotulo`, `cl-mono`).

## 5. Accesibilidad (teclado y lector de pantalla)

- Un `<h1>` por página (el título de la cola: `CabeceraCola` ya lo pone). El detalle usa `<h2>`/`<h3>`.
- Tablas con `<th scope="col">` y un `<caption className="cl-oculto">`. Íconos siempre `aria-hidden`; los botones de solo ícono llevan `aria-label`.
- Diálogos con título (`Dialogo` lo enlaza con `aria-labelledby`). Errores de formulario con `role="alert"` y `aria-describedby`.
- Todo se puede hacer con Tab, Enter, Espacio y Escape. Nada depende solo del color.

## 6. Cómo comprobar (desde `C:\Users\USUARIO\clover\apps\panel`)

- Tipos: `node ../../node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`
- Lint: `node ../../node_modules/eslint/bin/eslint.js src`
- Pruebas: `node ../../node_modules/vitest/vitest.mjs run`
- La app: la sesión del panel levanta `next dev` en el puerto **3103**. Para mirar tus pantallas sin interfaz, toma capturas con Chrome sin interfaz y compáralas con `diseno/panel/vista/<mesa>.png` (mismo tamaño, 1440 × 900):
  `"C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --disable-gpu --hide-scrollbars --window-size=1440,900 --screenshot=<salida.png> "http://localhost:3103/<ruta>"`.
  La sesión se guarda en una cookie: para capturas con sesión usa el script `plan/foto.mjs` (lo deja la sesión del panel).
- **No instales nada.** Si necesitas una dependencia, pídela.
