/// <reference types="node" />
/**
 * iOS cancela el selector que se pide mientras una hoja se cierra y ya no deja abrir otro. `@/datos/selector` espera:
 * nadie más puede abrir la cámara, la galería ni los archivos.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const DIRECTO = /\b(getDocumentAsync|launchCameraAsync|launchImageLibraryAsync)\s*\(/;
function archivos(carpeta: string): string[] {
  return readdirSync(carpeta).flatMap((n) => {
    const ruta = join(carpeta, n);
    return statSync(ruta).isDirectory() ? archivos(ruta) : /\.tsx?$/.test(ruta) ? [ruta] : [];
  });
}

it.each(["compradores-movil", "rifadores-movil"])("en %s los selectores del teléfono se abren desde @/datos/selector", (app) => {
  const base = resolve(__dirname, "../..", app);
  const sueltos = ["app", "src"]
    .flatMap((c) => archivos(join(base, c)))
    .map((r) => [r.slice(base.length + 1).replace(/\\/g, "/"), readFileSync(r, "utf8")] as const)
    .filter(([ruta, texto]) => ruta !== "src/datos/selector.ts" && DIRECTO.test(texto))
    .map(([ruta]) => ruta);
  expect(sueltos).toEqual([]);
});
