/**
 * Insignia de rifador verificado: sello de borde ondulado en Verde Trébol con el chulo en tinta.
 *
 * Reemplaza al escudo («verificado») del manual por decisión del usuario del 01/12/2026
 * (opción B, «el sello»). Es el único ícono del sistema relleno y a dos colores fijos:
 * no hereda currentColor y se ve igual sobre papel, gris y negativo. Nunca chulo blanco sobre verde.
 *
 * Geometría (retícula de 24): ocho lóbulos de radio r con centro a distancia R de (12,12), unidos en
 * un solo trazo de arcos entre los valles. Base: R 7,4 y r 3,2 (valle a 8,33, pico a 10,6), igual al
 * dibujo aprobado. A 16 px: R 7,5 y r 2,9 (valle a 7,34, ondas de 2 px reales) para que se vean
 * como ondas y no como un círculo sucio. El chulo va a 45° sobre medios píxeles.
 * El cálculo está en herramientas/sello.py.
 */
import { color } from "./index";

export interface DibujoInsignia {
  viewBox: string;
  /** Silueta del sello: un solo trazo de ocho ondas, relleno. */
  silueta: string;
  /** Chulo: trazo sin relleno, extremos y uniones redondeados. */
  chulo: string;
  /** Grosor del chulo en unidades de la retícula de 24. */
  grosorChulo: number;
}

/** Dibujo base, para 18, 20, 24 y 40. */
export const insigniaVerificado: DibujoInsignia = {
  viewBox: "0 0 24 24",
  silueta:
    "M8.81 4.31A3.2 3.2 0 0 1 15.19 4.31A3.2 3.2 0 0 1 19.69 8.81A3.2 3.2 0 0 1 19.69 15.19A3.2 3.2 0 0 1 15.19 19.69A3.2 3.2 0 0 1 8.81 19.69A3.2 3.2 0 0 1 4.31 15.19A3.2 3.2 0 0 1 4.31 8.81A3.2 3.2 0 0 1 8.81 4.31Z",
  chulo: "M7.5 12.5L10.5 15.5L16.5 9.5",
  grosorChulo: 2,
};

/** Variante afinada para 16: ondas más hondas y chulo más grueso (1,7 px reales). */
export const insigniaVerificado16: DibujoInsignia = {
  viewBox: "0 0 24 24",
  silueta:
    "M9.19 5.21A2.9 2.9 0 1 1 14.81 5.21A2.9 2.9 0 1 1 18.79 9.19A2.9 2.9 0 1 1 18.79 14.81A2.9 2.9 0 1 1 14.81 18.79A2.9 2.9 0 1 1 9.19 18.79A2.9 2.9 0 1 1 5.21 14.81A2.9 2.9 0 1 1 5.21 9.19A2.9 2.9 0 1 1 9.19 5.21Z",
  chulo: "M7.4 12.5L10.4 15.5L16.6 9.3",
  grosorChulo: 2.6,
};

export const coloresInsignia = {
  /** Silueta: Verde Trébol, también en negativo. */
  silueta: color.protagonista,
  /** Chulo: tinta, siempre (8,07:1 sobre Verde Trébol). */
  chulo: color.sobreProtagonista,
} as const;

export type TamanoInsignia = 16 | 18 | 20 | 24 | 40;
export const tamanosInsignia: readonly TamanoInsignia[] = [16, 18, 20, 24, 40];

/** Nombre accesible cuando la insignia va sola. */
export const ETIQUETA_INSIGNIA = "Rifador verificado";

/** El dibujo que corresponde a cada tamaño. */
export const dibujoInsignia = (tamano: TamanoInsignia): DibujoInsignia =>
  tamano === 16 ? insigniaVerificado16 : insigniaVerificado;

/** SVG completo como texto (para favicons, correos o `<img>`). */
export const svgInsignia = (tamano: TamanoInsignia = 24): string => {
  const d = dibujoInsignia(tamano);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${d.viewBox}" width="${tamano}" height="${tamano}">` +
    `<path fill="${coloresInsignia.silueta}" d="${d.silueta}"/>` +
    `<path fill="none" stroke="${coloresInsignia.chulo}" stroke-width="${d.grosorChulo}" stroke-linecap="round" stroke-linejoin="round" d="${d.chulo}"/>` +
    `</svg>`
  );
};
