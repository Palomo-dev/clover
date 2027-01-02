/** Cómo se maneja el video de Descubrir con los dedos. Las mismas reglas en la app y en la web en celular. */

export type VelocidadVideo = 1 | 1.5 | 2;

/** Lo que salta cada doble toque: atrás en la izquierda, adelante en la derecha. */
export const SEGUNDOS_SALTO = 5;
/** Cuánto espera un toque en un costado por si viene el segundo. */
export const DOBLE_TOQUE_MS = 280;
/** Después de saltar, cada toque en el mismo lado dentro de este tiempo suma otros cinco segundos. */
export const SEGUIR_SALTANDO_MS = 600;
/** Mientras se mantiene presionada la izquierda. */
export const VELOCIDAD_LENTA = 0.5;
/** Mientras se mantiene presionada la derecha. */
export const VELOCIDAD_DOBLE = 2;
/** Cuánto dura a la vista «5 s atrás» o «5 s adelante». */
export const SENAL_TOQUE_MS = 700;

/** Cada vez que se cambia en «Más»: 1,5×, 2× y otra vez normal. */
export const siguienteVelocidad = (v: VelocidadVideo): VelocidadVideo => (v === 1 ? 1.5 : v === 1.5 ? 2 : 1);

/** «1,5×» */
export const textoVelocidad = (v: number): string => `${String(v).replace('.', ',')}×`;

/** «Velocidad normal. Cambiar a 1,5×», para la fila de «Más». */
export const etiquetaVelocidad = (v: VelocidadVideo): string => {
  const sigue = siguienteVelocidad(v);
  return `Velocidad ${v === 1 ? 'normal' : textoVelocidad(v)}. ${sigue === 1 ? 'Volver a velocidad normal' : `Cambiar a ${textoVelocidad(sigue)}`}`;
};

export type ZonaToque = 'izquierda' | 'centro' | 'derecha';

interface AccionesToque {
  /** Un toque: pausa o sigue. */
  pausar: () => void;
  /** Dos o más toques en un costado: `suma` es lo de este toque (negativo, atrás) y `total`, los segundos que van en la seguidilla. */
  saltar: (suma: number, total: number) => void;
}

/**
 * Distingue un toque de dos. En el centro un toque pausa al instante; en un costado espera por si viene el segundo.
 * Tocar otra zona cumple el que esperaba y empieza aparte.
 */
export function contadorDeToques(acciones: AccionesToque = { pausar: () => undefined, saltar: () => undefined }) {
  let hacer = acciones;
  let espera: { zona: ZonaToque; total: number } | null = null;
  /** Venía saltando y el video cambió: los toques de costado que le sobraron no son para el nuevo. */
  let sobran = false;
  let reloj: ReturnType<typeof setTimeout> | undefined;

  /** Se acabó la espera. Un toque que se quedó solo es una pausa; una seguidilla ya saltó y no debe nada. */
  const cumplir = () => {
    clearTimeout(reloj);
    const solo = espera?.total === 0;
    espera = null;
    sobran = false;
    if (solo) hacer.pausar();
  };
  const esperar = (ms: number) => {
    clearTimeout(reloj);
    reloj = setTimeout(cumplir, ms);
  };

  return {
    /** Lo que hace cada toque desde ahora: la pantalla lo cambia cada vez que se pinta. */
    usar(nuevas: AccionesToque) {
      hacer = nuevas;
    },
    /** El dedo acaba de bajar: la espera no se vence mientras se sabe si es otro toque, mantener o deslizar. */
    bajar() {
      if (espera || sobran) esperar(SEGUIR_SALTANDO_MS);
    },
    /** Un toque corto y completo en esa zona. */
    tocar(zona: ZonaToque) {
      if (espera && espera.zona !== zona) cumplir();
      if (zona === 'centro') return hacer.pausar();
      if (sobran) return esperar(SEGUIR_SALTANDO_MS);
      if (!espera) {
        espera = { zona, total: 0 };
        return esperar(DOBLE_TOQUE_MS);
      }
      espera.total += SEGUNDOS_SALTO;
      esperar(SEGUIR_SALTANDO_MS);
      hacer.saltar(zona === 'izquierda' ? -SEGUNDOS_SALTO : SEGUNDOS_SALTO, espera.total);
    },
    /** Era otra cosa (mantener, arrastrar, pasar de video): lo que esperaba ya no cuenta. */
    cancelar() {
      clearTimeout(reloj);
      espera = null;
      sobran = false;
    },
    /** Se ve otro video: el toque que esperaba ya no cuenta, ni los que sigan si venía saltando. */
    cambiarVideo() {
      sobran = sobran || (espera?.total ?? 0) > 0;
      espera = null;
      if (sobran) esperar(SEGUIR_SALTANDO_MS);
      else clearTimeout(reloj);
    },
  };
}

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
