import { describe, expect, it } from 'vitest';
import { destinoDelSalto, etiquetaVelocidad, fraccionEnBarra, siguienteVelocidad, textoVelocidad } from './reproductor';

describe('los toques del video', () => {
  it('cada toque en la derecha pasa a 1,5×, a 2× y vuelve a normal', () => {
    expect(siguienteVelocidad(1)).toBe(1.5);
    expect(siguienteVelocidad(1.5)).toBe(2);
    expect(siguienteVelocidad(2)).toBe(1);
    expect(textoVelocidad(1.5)).toBe('1,5×');
    expect(etiquetaVelocidad(1)).toBe('Velocidad normal. Cambiar a 1,5×');
    expect(etiquetaVelocidad(1.5)).toBe('Velocidad 1,5×. Cambiar a 2×');
    expect(etiquetaVelocidad(2)).toBe('Velocidad 2×. Volver a velocidad normal');
  });

  it('el dedo en la barra dice por dónde va, sin salirse', () => {
    expect(fraccionEnBarra(195, 390, 20)).toBe(0.5);
    expect(fraccionEnBarra(5, 390, 20)).toBe(0);
    expect(fraccionEnBarra(389, 390, 20)).toBe(1);
    expect(fraccionEnBarra(10, 0, 20)).toBe(0);
  });

  it('atrás no pasa del comienzo y adelante no llega al final', () => {
    expect(destinoDelSalto({ suma: -5 }, 16, 38)).toBe(11);
    expect(destinoDelSalto({ suma: -5 }, 3, 38)).toBe(0);
    expect(destinoDelSalto({ fraccion: 0.5 }, 0, 38)).toBe(19);
    expect(destinoDelSalto({ fraccion: 1 }, 0, 38)).toBeCloseTo(37.9);
    expect(destinoDelSalto({ segundo: 12 }, 0, 38)).toBe(12);
  });
});
