/** Cómo se maneja el video de Descubrir con los dedos. Las mismas reglas en la app y en la web en celular. */

export type VelocidadVideo = 1 | 1.5 | 2;

/** Lo que devuelve un toque en la izquierda. */
export const SEGUNDOS_ATRAS = 5;
/** Mientras se mantiene presionada la izquierda. */
export const VELOCIDAD_LENTA = 0.5;
/** Mientras se mantiene presionada la derecha. */
export const VELOCIDAD_DOBLE = 2;
/** Cuánto dura a la vista «5 s atrás» o «1,5×». */
export const SENAL_TOQUE_MS = 700;

/** Cada toque en la derecha: 1,5×, 2× y otra vez normal. */
export const siguienteVelocidad = (v: VelocidadVideo): VelocidadVideo => (v === 1 ? 1.5 : v === 1.5 ? 2 : 1);

/** «1,5×» */
export const textoVelocidad = (v: number): string => `${String(v).replace('.', ',')}×`;

/** «Velocidad normal. Cambiar a 1,5×», para la fila de «Más». */
export const etiquetaVelocidad = (v: VelocidadVideo): string => {
  const sigue = siguienteVelocidad(v);
  return `Velocidad ${v === 1 ? 'normal' : textoVelocidad(v)}. ${sigue === 1 ? 'Volver a velocidad normal' : `Cambiar a ${textoVelocidad(sigue)}`}`;
};

/** Por dónde va la barra con el dedo en `x`, de 0 a 1. `margen` es lo que la barra deja a cada lado. */
export function fraccionEnBarra(x: number, ancho: number, margen: number): number {
  const largo = ancho - 2 * margen;
  return largo > 0 ? Math.min(1, Math.max(0, (x - margen) / largo)) : 0;
}

/** Adónde mover el video: a una parte (de 0 a 1), a un segundo, o unos segundos adelante o atrás. */
export type SaltoVideo = { fraccion: number } | { segundo: number } | { suma: number };

/** Nunca queda justo en el final: ahí el video se acabaría y pasaría al siguiente sin que nadie lo pidiera. */
const ANTES_DEL_FINAL = 0.1;

export function destinoDelSalto(salto: SaltoVideo, va: number, duracion: number): number {
  const a = 'fraccion' in salto ? salto.fraccion * duracion : 'segundo' in salto ? salto.segundo : va + salto.suma;
  return Math.max(0, duracion > 0 ? Math.min(a, duracion - ANTES_DEL_FINAL) : a);
}
