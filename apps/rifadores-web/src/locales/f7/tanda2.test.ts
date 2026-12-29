/** Asistente (compra mínima) y video (qué premios salen) de la segunda tanda. */
import { describe, expect, it } from 'vitest';
import { listaDeBoletos } from '../f7m/conversacion';
import { minimoSugerido, preguntaPorMinimo, textoMinimo } from './asistente-minimo';
import { agregarFrase } from './logica';
import { reloj, repartir } from './video-premios';

const TOPES = { topeBoletos: 100, topePesos: 100_000 };

describe('Asistente · compra mínima', () => {
  it('reconoce la pregunta y no la confunde con el valor mínimo del premio', () => {
    expect(preguntaPorMinimo('¿Me conviene poner un mínimo?')).toBe(true);
    expect(preguntaPorMinimo('compra mínima por persona')).toBe(true);
    expect(preguntaPorMinimo('¿Cuál es el valor mínimo del premio?')).toBe(false);
    expect(preguntaPorMinimo('¿Cómo publico?')).toBe(false);
  });
  it('sugiere según el precio y nunca pasa el tope', () => {
    expect(minimoSugerido(2_000, TOPES)).toBe(5);
    expect(minimoSugerido(40_000, TOPES)).toBe(2);
    expect(minimoSugerido(80_000, TOPES)).toBe(0);
    expect(textoMinimo(80_000, TOPES)).toContain('no se puede');
    expect(textoMinimo(2_000, TOPES)).toContain('sí te puede servir');
    expect(textoMinimo(undefined, TOPES)).toContain('Depende del precio');
  });
});

describe('Video · qué premios salen', () => {
  it('reparte el video completo, sin huecos', () => {
    const t = repartir(['a', 'b', 'c'], 30);
    expect(t.a).toMatchObject({ desde: 0 });
    expect(t.c).toMatchObject({ hasta: 30 });
    expect((t.a as { hasta: number }).hasta).toBe((t.b as { desde: number }).desde);
  });
  it('el que no sale queda sin tramo', () => {
    expect(repartir(['a', 'b'], 20, ['b'])).toMatchObject({ a: { desde: 0, hasta: 20 }, b: null });
    expect(reloj(65)).toBe('1:05');
  });
});

describe('Textos que se arman con datos del servidor', () => {
  it('une la frase con punto, sin duplicarlo', () => {
    expect(agregarFrase('Mira la moto', 'Boleto: $ 80.000.')).toBe('Mira la moto. Boleto: $ 80.000.');
    expect(agregarFrase('¿La viste? ', 'Boleto.')).toBe('¿La viste? Boleto.');
    expect(agregarFrase('  ', 'Boleto.')).toBe('Boleto.');
  });
  it('con muchos boletos escribe los primeros y cuenta el resto', () => {
    expect(listaDeBoletos([427], 4)).toBe('N.º 0427');
    expect(listaDeBoletos([1, 2, 3], 3)).toBe('N.º 001, N.º 002 y N.º 003');
    const t = listaDeBoletos(Array.from({ length: 100 }, (_, i) => i), 5, 1500);
    expect(t.match(/N\.º/g)).toHaveLength(12);
    expect(t).toMatch(/ y 1\.488 más$/);
  });
});
