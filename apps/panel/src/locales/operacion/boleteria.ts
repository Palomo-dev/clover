/** A-22 · Reporte de boletería al cierre, en CSV (una fila por número, con su grupo). */
import type { ReporteBoleteria } from "@/datos/tipos/operacion";

export function csvBoleteria(id: string, r: ReporteBoleteria): string {
  const filas = [
    "rifa,numero,grupo",
    ...r.vendidas.map((n) => `${id},${n},vendida`),
    ...r.noVendidas.map((n) => `${id},${n},no_vendida`),
    ...r.anuladas.map((n) => `${id},${n},anulada`),
  ];
  return `${filas.join("\n")}\n`;
}
