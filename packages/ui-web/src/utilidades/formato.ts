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

/** Porcentaje entero de vendidos, sin redondear hacia arriba, como en las apps: 999 de 1.000 es 99 %, nunca 100 %. */
export const porcentaje = (vendidos: number, total: number): number =>
  total > 0 ? Math.max(0, Math.min(100, Math.floor((vendidos * 100) / total))) : 0;

/** «64 %». Con ventas que no llegan al 1 %, «Menos del 1 %»: nunca «0 %» si ya se vendió algo. */
export const textoPorcentaje = (vendidos: number, total: number): string => {
  const p = porcentaje(vendidos, total);
  return p === 0 && vendidos > 0 && total > 0 ? "Menos del 1 %" : `${p} %`;
};

/** Ancho de la barra, en porcentaje: lo vendido, pero desde la primera venta se alcanza a ver. */
export const anchoAvance = (vendidos: number, total: number): number =>
  vendidos > 0 && total > 0 ? Math.max(2, porcentaje(vendidos, total)) : 0;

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
