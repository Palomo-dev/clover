/**
 * Las fotos públicas salen del servidor en tres anchos (WebP): se pide el que se va a ver, no la original.
 *
 *   fotoEnAncho(url, 96)      // …?ancho=320
 *   fotoEnAncho('blob:…', 96) // lo que no es del servidor queda igual
 */
export const ANCHOS_FOTO = [320, 800, 1600] as const;
export type AnchoFoto = (typeof ANCHOS_FOTO)[number];

const DEL_SERVIDOR =
  /(\/rifas\/[^/?#]+\/(portada|fotos\/\d+|premios\/\d+\/fotos\/\d+|video\/portada)|\/videos\/[^/?#]+\/portada|\/(perfiles|grupos)\/[^/?#]+\/foto)(\?[^#]*)?$/;

export const esFotoDelServidor = (url: string): boolean => DEL_SERVIDOR.test(url);

/** La foto en el menor de los tres anchos que alcanza para esos puntos de pantalla (ya con la densidad). */
export function fotoEnAncho(url: string, puntos: number): string {
  if (!esFotoDelServidor(url) || /[?&]ancho=/.test(url)) return url;
  const ancho = ANCHOS_FOTO.find((a) => a >= puntos) ?? 1600;
  return `${url}${url.includes('?') ? '&' : '?'}ancho=${ancho}`;
}

/** Las tres, para el `srcset` de la web: el navegador elige. Nada si la foto no es del servidor. */
export function opcionesDeFoto(url: string): string | undefined {
  if (!esFotoDelServidor(url)) return undefined;
  return ANCHOS_FOTO.map((a) => `${fotoEnAncho(url, a)} ${a}w`).join(', ');
}
