/**
 * Punto único de acceso a los datos (solo en el servidor). Variables de entorno:
 * - CLOVER_DATOS=ejemplo|api        por omisión «ejemplo»
 * - CLOVER_API_URL=http://…         solo con «api»
 * - CLOVER_ENTORNO=ensayo|produccion por omisión «ensayo»: muestra la banda de ensayo
 */
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Repositorio } from "./repositorio";
import type { ClavePersona } from "./tipos/comun";
import { crearRepositorioEjemplo } from "./ejemplo";
import { crearRepositorioApi } from "./api";

// El repositorio vive en globalThis para no perder las sesiones en cada recarga en
// caliente. En desarrollo, si cambia algún archivo de src/datos, se vuelve a crear
// (si no, serviría métodos viejos). No se compara la función: Next carga copias
// distintas del módulo en rutas y páginas.
const g = globalThis as unknown as { __cloverPanelRepo?: Repositorio; __cloverPanelVersion?: number };
let revisado = 0;
let version = 0;

function versionDatos(): number {
  if (process.env.NODE_ENV !== "development") return 0;
  const ahora = Date.now();
  if (ahora - revisado < 2000) return version;
  revisado = ahora;
  const recorrer = (dir: string): number => {
    let max = 0;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const ruta = join(dir, e.name);
      max = Math.max(max, e.isDirectory() ? recorrer(ruta) : statSync(ruta).mtimeMs);
    }
    return max;
  };
  try {
    version = recorrer(join(process.env.CLOVER_PANEL_RAIZ ?? process.cwd(), "src", "datos"));
  } catch {
    // Sin acceso a los archivos (otro directorio de trabajo): se queda con la versión anterior.
  }
  return version;
}

export function entorno(): "ensayo" | "produccion" {
  return process.env.CLOVER_ENTORNO === "produccion" ? "produccion" : "ensayo";
}

export function fuenteDeDatos(): "ejemplo" | "api" {
  return process.env.CLOVER_DATOS === "api" ? "api" : "ejemplo";
}

/** Vuelve los datos a la semilla en la próxima lectura (conserva las sesiones). */
export function reiniciarRepositorio(): void {
  g.__cloverPanelVersion = -1;
}

export function obtenerRepositorio(): Repositorio {
  const v = versionDatos();
  if (!g.__cloverPanelRepo || g.__cloverPanelVersion !== v) {
    // «api»: lo que el contrato tiene listo va al backend; lo demás, al ejemplo (ver datos/api/).
    const previo = g.__cloverPanelRepo as { ctx?: { sesiones: Map<string, ClavePersona> } } | undefined;
    const nuevo = fuenteDeDatos() === "api" ? crearRepositorioApi(entorno()) : crearRepositorioEjemplo(entorno());
    // Las sesiones abiertas sobreviven a la recreación (los demás datos vuelven a la semilla).
    const sesiones = (nuevo as { ctx?: { sesiones: Map<string, ClavePersona> } }).ctx?.sesiones;
    for (const [token, clave] of previo?.ctx?.sesiones ?? []) sesiones?.set(token, clave);
    g.__cloverPanelRepo = nuevo;
    g.__cloverPanelVersion = v;
  }
  return g.__cloverPanelRepo;
}

export type { Repositorio } from "./repositorio";
