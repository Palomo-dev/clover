/**
 * Textos de R6 que salen de datos (fecha del saludo y cupo del mes), aparte para probarlos.
 */
import { capitalizar, formatearFecha, nombreDia } from "@clover/datos-rifadores";

/** «Lunes 30/11/2026». */
export function fechaSaludo(hoy: string): string {
  return `${capitalizar(nombreDia(hoy))} ${formatearFecha(hoy)}`;
}

/** Texto del cupo del mes (f4.md · R6). */
export function textoCupo(usadas: number, maximo: number, mes: string, proxima?: string): string {
  const quedan = Math.max(0, maximo - usadas);
  if (quedan === 0) return `Ya creaste ${maximo} rifas en ${mes}. Podrás crear otra desde el ${proxima ? formatearFecha(proxima) : ""}.`;
  return quedan === 1 ? `Te queda 1 rifa en ${mes}` : `Te quedan ${quedan} rifas en ${mes}`;
}
