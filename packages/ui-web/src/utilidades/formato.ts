/**
 * Formatos de dato para los componentes que reciben números (vendidos, total).
 * Los demás datos llegan ya formateados como texto, según el contrato.
 */

/** Entero con punto de miles, como en Colombia: 1000 → «1.000». Nunca abrevia. */
export const formatearEntero = (n: number): string => {
  const signo = n < 0 ? "-" : "";
  const cifras = String(Math.trunc(Math.abs(n)));
  return signo + cifras.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};

/**
 * Porcentaje entero de vendidos. Solo muestra 100 cuando de verdad se vendió todo
 * (999 de 1.000 es 99 %, no 100 %).
 */
export const porcentaje = (vendidos: number, total: number): number => {
  if (total <= 0) return 0;
  const valor = Math.round((Math.max(0, vendidos) / total) * 100);
  if (valor >= 100 && vendidos < total) return 99;
  return Math.min(100, valor);
};

/** Iniciales para el avatar: primeras letras de las dos primeras palabras con mayúscula («Motos del Valle S.A.S.» → «MV»). */
export const iniciales = (nombre: string): string => {
  const palabras = nombre
    .split(/\s+/)
    .filter((p) => p.length > 0 && !p.includes(".") && /^\p{Lu}/u.test(p));
  const base = palabras.length > 0 ? palabras : nombre.split(/\s+/).filter(Boolean);
  return base
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");
};
