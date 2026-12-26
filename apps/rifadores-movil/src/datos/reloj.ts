/** La hora de Bogotá del celular. Lo que dependa de un plazo se decide con lo que diga el servidor. */
import type { InstanteISO } from "@clover/datos-rifadores";

export const ahoraBogota = (ms: number = Date.now()): InstanteISO => `${new Date(ms - 5 * 3_600_000).toISOString().slice(0, 19)}-05:00`;
export const horaBogota = (ms?: number): string => ahoraBogota(ms).slice(11, 16);
