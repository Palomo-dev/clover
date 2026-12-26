/**
 * Textos de R4 y R6 que salen de datos (fecha del saludo, plazo y cupo del mes), aparte para probarlos.
 */
import { capitalizar, formatearFecha, formatearHora, nombreDia, nombreMes, type InstanteISO } from "@clover/datos-rifadores";

/** «Lunes 30/11/2026». */
export function fechaSaludo(hoy: string): string {
  return `${capitalizar(nombreDia(hoy))} ${formatearFecha(hoy)}`;
}

/** «5 mar, 18:00»: el plazo de una respuesta, en grande. */
export function plazoCorto(instante: InstanteISO): string {
  const [dia, mes] = formatearFecha(instante).split("/");
  return `${Number(dia)} ${nombreMes(Number(mes)).slice(0, 3)}, ${formatearHora(instante)}`;
}

/** Cuántas rifas quedan este mes, y qué hacer si ya no quedan (f4.md · R6). */
export function textoCupo(usadas: number, maximo: number, mes: string, proxima?: string): { titulo: string; detalle: string } {
  const quedan = Math.max(0, maximo - usadas);
  if (quedan === 0) return { titulo: `Ya creaste ${maximo} rifas en ${mes}`, detalle: proxima ? `Podrás crear otra desde el ${formatearFecha(proxima)}.` : "Podrás crear otra el mes que viene." };
  const detalle = "Cuentan por el mes en que las envías a revisión.";
  if (usadas === 0) return { titulo: `Tienes ${maximo} rifas en ${mes}`, detalle };
  return { titulo: quedan === 1 ? `Te queda 1 rifa en ${mes}` : `Te quedan ${quedan} rifas en ${mes}`, detalle };
}
