/**
 * Muestras aprobadas de los PDF y Excel con la marca (docs/documentos.md), para los datos de ejemplo.
 * Las dibuja el servidor; aquí solo se copian. Están en `src/datos/ejemplo/archivos/`, fuera de `public`:
 * se leen en el servidor y salen por los route handlers, con sesión y permiso.
 * Son siempre las mismas (llevan «Datos de ejemplo» al pie): no cambian con el rango ni con la rifa.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export type Muestra =
  | `${"bitacora" | "reporte-rifas" | "reporte-ventas" | "reporte-resultados" | "reporte-derechos" | "reporte-sorteos-y-pruebas" | "reporte-boletos-sellados" | "reporte-transmisiones"}.${"pdf" | "xlsx"}`
  | `${"ficha" | "derechos" | "reporte-previo-autoridad" | "acta-resultado" | "acta-entrega" | "declaracion"}.pdf`;

export async function leerMuestra(nombre: Muestra): Promise<Uint8Array<ArrayBuffer>> {
  const raiz = process.env.CLOVER_PANEL_RAIZ ?? process.cwd();
  return new Uint8Array(await readFile(join(raiz, "src", "datos", "ejemplo", "archivos", nombre)));
}
