/**
 * Flujo 6 · cuentas puras del mapa de números (R14 y R15).
 * Los bloques llegan contados del repositorio (`obtenerBloques`) y los números de un tramo con
 * `obtenerMapa(rifaId, { desde, hasta })`: así una rifa de 100.000 boletos no pinta 100.000 celdas.
 */
import { formatearCantidad, numeroBoleto, type BloqueNumeros, type EstadoNumero, type EstadoRifa } from '@clover/datos-rifadores';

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

/**
 * Etiqueta accesible de una fila de bloque: «Números 0400 a 0499: 64 vendidos, 2 reservados, 34 disponibles».
 * Con las ventas cerradas (A-10): «Números 0400 a 0499: 64 vendidos, 36 no vendidos».
 */
export function etiquetaBloque(b: BloqueNumeros, cifras = 4, cerrada = false): string {
  if (cerrada) return `Números ${rangoEnTexto(b, cifras)}: ${formatearCantidad(b.vendidos)} vendidos, ${formatearCantidad(b.reservados + b.disponibles)} no vendidos`;
  return `Números ${rangoEnTexto(b, cifras)}: ${formatearCantidad(b.vendidos)} vendidos, ${formatearCantidad(b.reservados)} reservados, ${formatearCantidad(b.disponibles)} disponibles`;
}

/** «64 vendidos · 2 reservados · 34 disponibles»; con las ventas cerradas, «64 vendidos · 36 no vendidos». */
export function resumenConteo(c: { vendidos: number; reservados: number; disponibles: number }, cerrada = false): string {
  if (cerrada) return `${formatearCantidad(c.vendidos)} vendidos · ${formatearCantidad(c.reservados + c.disponibles)} no vendidos`;
  return `${formatearCantidad(c.vendidos)} vendidos · ${formatearCantidad(c.reservados)} reservados · ${formatearCantidad(c.disponibles)} disponibles`;
}

// ---------------------------------------------------------------- estados de la norma (Coljuegos 2025, A-10)

/**
 * Estados de un número con el vocabulario de la norma: Disponible, Reservado y Vendido mientras hay venta;
 * al cerrar, lo disponible y lo reservado pasa a No vendido, y el boleto ganador es Ganador.
 * La API aún no publica `estado_coljuegos`: la pantalla lo traduce de `EstadoNumero`, del estado de la rifa
 * y del boleto ganador del resultado.
 */
export type EstadoNorma = EstadoNumero | 'No vendido' | 'Ganador';

/** Estados de la rifa en los que las ventas ya cerraron. */
const CERRADAS: readonly EstadoRifa[] = ['Ventas cerradas', 'Sorteada', 'Ganador no vendido', 'Premio entregado', 'Liquidada'];

export function ventasYaCerradas(estado: EstadoRifa): boolean {
  return CERRADAS.includes(estado);
}

/** Traduce el estado de un número al de la norma. `ganador` solo cuenta si el boleto ganador se vendió. */
export function estadoNorma(estado: EstadoNumero, numero: number, cierre: { cerrada: boolean; ganador: number | null }): EstadoNorma {
  if (!cierre.cerrada) return estado;
  if (estado !== 'Vendido') return 'No vendido';
  return numero === cierre.ganador ? 'Ganador' : 'Vendido';
}

/** Clase de la celda de cada estado: vendido en negro, reservado rayado, ganador en verde, el resto en blanco. */
export const CLASE_ESTADO: Record<EstadoNorma, string> = { Vendido: 'v', Reservado: 'r', Disponible: '', 'No vendido': 'n', Ganador: 'g' };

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
