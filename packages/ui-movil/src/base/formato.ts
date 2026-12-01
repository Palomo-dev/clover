/** Miles con punto, como se escriben en Colombia: 1000 → "1.000". Solo para cifras que llegan como número. */
export const formatoMiles = (n: number): string =>
  Math.trunc(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Porcentaje entero, sin redondear hacia arriba: 999 de 1.000 es 99 %, nunca 100 %. */
export const porcentaje = (parte: number, total: number): number =>
  total > 0 ? Math.max(0, Math.min(100, Math.floor((parte / total) * 100))) : 0;
