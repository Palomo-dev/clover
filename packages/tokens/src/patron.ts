/**
 * Patrón Giro (manual, página 13): la hoja del símbolo repetida a baja densidad. Cada hoja gira dos
 * veces el ángulo del Giro (24°) respecto a la anterior y una sola va en Verde Trébol.
 * Es textura de bloques, marcadores sin foto y estados vacíos. Nunca va detrás de texto.
 */

/** Hoja centrada en (0,0): un círculo de radio 10 con la esquina superior derecha recta. */
export const HOJA_GIRO = "M0 -10H10V0A10 10 0 1 1 0 -10Z";

export interface HojaPatron {
  x: number;
  y: number;
  giro: number;
  acento: boolean;
}

export interface OpcionesPatron {
  ancho: number;
  alto: number;
  /** Distancia entre hojas. Por defecto 48. */
  paso?: number;
}

/** Posiciones de las hojas para un área. La hoja verde queda en la primera fila, a la derecha. */
export const hojasPatron = ({ ancho, alto, paso = 48 }: OpcionesPatron): HojaPatron[] => {
  const columnas = Math.max(1, Math.floor(ancho / paso));
  const filas = Math.max(1, Math.floor(alto / paso));
  const margenX = (ancho - (columnas - 1) * paso) / 2;
  const margenY = (alto - (filas - 1) * paso) / 2;
  const hojas: HojaPatron[] = [];
  for (let f = 0; f < filas; f += 1) {
    for (let c = 0; c < columnas; c += 1) {
      hojas.push({
        x: Math.round((margenX + c * paso) * 100) / 100,
        y: Math.round((margenY + f * paso) * 100) / 100,
        giro: ((c + f * columnas) * 24 + 270) % 360,
        acento: f === 0 && c === columnas - 1,
      });
    }
  }
  return hojas;
};
