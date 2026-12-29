/** A-22 · Reporte de boletería al cierre, en CSV (una fila por número, con su grupo). */
import { csv, type Celda } from "@/datos/archivos";
import type { ReporteBoleteria } from "@/datos/tipos/operacion";

export function csvBoleteria(id: string, r: ReporteBoleteria): string {
  const filas: Celda[][] = [
    ...r.vendidas.map((n) => [id, n, "vendida"]),
    ...r.noVendidas.map((n) => [id, n, "no_vendida"]),
    ...r.anuladas.map((n) => [id, n, "anulada"]),
  ];
  return csv({ claves: ["rifa", "numero", "grupo"], filas });
}
