/** Compra mínima: cuántos boletos se pueden pedir por compra. Manda el menor de los dos topes de las reglas. */
import { formatearCantidad, formatearPesos } from './formato';
import type { ReglasRifa } from './tipos';

export const TOPES_MINIMA = { topeBoletos: 100, topePesos: 100_000 } as const;
export const MINIMO_SUGERIDO = 5;

export const topesMinima = (reglas: Pick<ReglasRifa, 'compraMinima'> | null | undefined) => reglas?.compraMinima ?? TOPES_MINIMA;

export const cuantosBoletos = (n: number) => `${formatearCantidad(n)} ${n === 1 ? 'boleto' : 'boletos'}`;
export const porCompra = (n: number, precio: number) => `${formatearPesos(n * precio)} por compra`;

/** El mínimo más alto que se puede poner con ese precio. Menos de 2: no aplica. */
export function maximoMinimo(precio: number | undefined, topes: { topeBoletos: number; topePesos: number }): number {
  if (!precio || precio <= 0) return 0;
  return Math.min(topes.topeBoletos, Math.floor(topes.topePesos / precio));
}

/** Hasta qué precio de boleto se puede poner un mínimo (de 2). */
export const precioTopeMinima = (topes: { topePesos: number }) => Math.floor(topes.topePesos / 2);

export const opcionesMinimo = (maximo: number): number[] => [5, 10, 20].filter((n) => n <= maximo);

/** Por qué no sirve esa cantidad, o `null`. */
export function errorMinimo(n: number | undefined, precio: number, topes: { topeBoletos: number; topePesos: number }): string | null {
  const maximo = maximoMinimo(precio, topes);
  if (!n || n < 2) return maximo === 2 ? 'Para este boleto solo puede ser 2.' : `Escribe un número de 2 a ${formatearCantidad(maximo)}.`;
  if (n * precio > topes.topePesos) return `${cuantosBoletos(n)} son ${formatearPesos(n * precio)}. Nadie puede quedar obligado a pagar más de ${formatearPesos(topes.topePesos)}.`;
  if (n > topes.topeBoletos) return `El mínimo puede ser de hasta ${cuantosBoletos(topes.topeBoletos)}.`;
  return null;
}

/** «Boleto de $ 5.000 · Hasta 20», para explicar por qué ese boleto no lo necesita. */
export function tablaMinimos(topes: { topeBoletos: number; topePesos: number }): { precio: number; hasta: number }[] {
  return [2_000, 5_000, 10_000, precioTopeMinima(topes)].map((precio) => ({ precio, hasta: maximoMinimo(precio, topes) })).filter((f) => f.hasta >= 2);
}
