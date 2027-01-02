/** Miles con punto, como se escriben en Colombia: 1000 → "1.000". Solo para cifras que llegan como número. */
export const formatoMiles = (n: number): string =>
  Math.trunc(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Porcentaje entero, sin redondear hacia arriba: 999 de 1.000 es 99 %, nunca 100 %. */
export const porcentaje = (parte: number, total: number): number =>
  total > 0 ? Math.max(0, Math.min(100, Math.floor((parte * 100) / total))) : 0;

/** «64 %». Con ventas que no llegan al 1 %, «Menos del 1 %»: nunca «0 %» si ya se vendió algo. */
export const textoPorcentaje = (parte: number, total: number): string => {
  const p = porcentaje(parte, total);
  return p === 0 && parte > 0 && total > 0 ? "Menos del 1 %" : `${p} %`;
};

/** Ancho de la barra, en porcentaje: lo vendido, pero desde la primera venta se alcanza a ver. */
export const anchoAvance = (parte: number, total: number): number => (parte > 0 && total > 0 ? Math.max(2, porcentaje(parte, total)) : 0);
