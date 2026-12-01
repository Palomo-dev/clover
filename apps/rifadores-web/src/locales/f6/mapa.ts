/**
 * Flujo 6 · cuentas puras del mapa de números (R14 y R15).
 * Los bloques llegan contados del repositorio (`obtenerBloques`) y los números de un tramo con
 * `obtenerMapa(rifaId, { desde, hasta })`: así una rifa de 100.000 boletos no pinta 100.000 celdas.
 */
import { formatearCantidad, numeroBoleto, type BloqueNumeros, type EstadoNumero } from '@clover/datos-rifadores';

/** Números que se pintan a la vez: un tramo de 100 (10 × 10 celdas). */
export const TAMANO_TRAMO = 100;

/** Conteo de vendidos, reservados y disponibles de una lista de estados (un tramo). */
export function contarEstados(estados: readonly EstadoNumero[]) {
  return {
    vendidos: estados.filter((e) => e === 'Vendido').length,
    reservados: estados.filter((e) => e === 'Reservado').length,
    disponibles: estados.filter((e) => e === 'Disponible').length,
  };
}

/** Números de un bloque o tramo. */
export function tamanoDeBloque(b: Pick<BloqueNumeros, 'desde' | 'hasta'>): number {
  return b.hasta - b.desde + 1;
}

/** «0400–0499» (o «30000–39999» con cinco cifras). */
export function rangoBloque(b: Pick<BloqueNumeros, 'desde' | 'hasta'>, cifras = 4): string {
  return `${numeroBoleto(b.desde, cifras)}–${numeroBoleto(b.hasta, cifras)}`;
}

/** «0400 a 0499». */
export function rangoEnTexto(b: Pick<BloqueNumeros, 'desde' | 'hasta'>, cifras = 4): string {
  return `${numeroBoleto(b.desde, cifras)} a ${numeroBoleto(b.hasta, cifras)}`;
}

/** Índice del bloque que contiene un número. */
export function bloqueDe(numero: number, bloques: readonly Pick<BloqueNumeros, 'desde' | 'hasta'>[]): number {
  const i = bloques.findIndex((b) => numero >= b.desde && numero <= b.hasta);
  return i < 0 ? 0 : i;
}

/** Primer número del tramo de 100 que contiene un número. */
export function tramoDe(numero: number): number {
  return Math.floor(numero / TAMANO_TRAMO) * TAMANO_TRAMO;
}

/** Etiqueta accesible de una fila de bloque: «Números 0400 a 0499: 64 vendidos, 2 reservados, 34 disponibles». */
export function etiquetaBloque(b: BloqueNumeros, cifras = 4): string {
  return `Números ${rangoEnTexto(b, cifras)}: ${formatearCantidad(b.vendidos)} vendidos, ${formatearCantidad(b.reservados)} reservados, ${formatearCantidad(b.disponibles)} disponibles`;
}

/** «64 vendidos · 2 reservados · 34 disponibles». */
export function resumenConteo(c: { vendidos: number; reservados: number; disponibles: number }): string {
  return `${formatearCantidad(c.vendidos)} vendidos · ${formatearCantidad(c.reservados)} reservados · ${formatearCantidad(c.disponibles)} disponibles`;
}

/**
 * Lee lo que escribió el rifador en el buscador. Devuelve el número o `null` si no es válido
 * (solo cifras, hasta `cifras` dígitos, dentro de los boletos de la rifa).
 */
export function leerNumeroBuscado(texto: string, total: number, cifras = 4): number | null {
  const limpio = texto.trim();
  if (!new RegExp(`^\\d{1,${cifras}}$`).test(limpio)) return null;
  const n = Number(limpio);
  return n >= 0 && n < total ? n : null;
}

/** «Escribe un número entre 0000 y 0999.» */
export function errorBuscador(total: number, cifras = 4): string {
  return `Escribe un número entre ${numeroBoleto(0, cifras)} y ${numeroBoleto(total - 1, cifras)}.`;
}
