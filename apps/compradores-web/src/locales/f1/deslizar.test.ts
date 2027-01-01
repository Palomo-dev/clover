import { describe, expect, it } from 'vitest';
import { pasoAlSoltar } from './deslizar';

describe('pasoAlSoltar', () => {
  it('pasa con un recorrido largo, hacia el lado del dedo', () => {
    expect(pasoAlSoltar(-200, 900, 844)).toBe(1);
    expect(pasoAlSoltar(200, 900, 844)).toBe(-1);
  });

  it('pasa con un gesto corto y rápido', () => {
    expect(pasoAlSoltar(-60, 100, 844)).toBe(1);
  });

  it('vuelve a su lugar si fue corto y lento, o apenas un temblor', () => {
    expect(pasoAlSoltar(-60, 600, 844)).toBe(0);
    expect(pasoAlSoltar(-20, 10, 844)).toBe(0);
  });
});
