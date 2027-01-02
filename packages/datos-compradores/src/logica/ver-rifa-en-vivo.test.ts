import { describe, expect, it } from 'vitest';
import { repartoDeLoSuyo, verRifaEnVivo } from './ver-rifa-en-vivo';

describe('si se le muestra la rifa a quien mira un en vivo', () => {
  const [libre, pausa, excluida] = (['libre', 'pausa', 'autoexclusion'] as const).map((estado) => ({ estado }));

  it('sin cuenta, sí; con cuenta, solo cuando se sabe que no se autoexcluyó', () => {
    expect(verRifaEnVivo(false, undefined, null)).toBe('si');
    expect(verRifaEnVivo(true, undefined, null)).toBe('esperando');
    expect([libre!, pausa!, excluida!].map((c) => verRifaEnVivo(true, undefined, c))).toEqual(['si', 'si', 'no']);
  });

  it('lo que dice la rifa manda: quien ya tiene boletos la ve', () => {
    expect(verRifaEnVivo(true, { oculta: false }, excluida!)).toBe('si');
    expect(verRifaEnVivo(true, { oculta: true }, null)).toBe('no');
  });

  it('solo espera minutos lo que no decide nada', () => {
    expect([repartoDeLoSuyo(null, false), repartoDeLoSuyo(libre!, false), repartoDeLoSuyo(libre!, true)]).toEqual(['pagina', 'pagina', 'pagina']);
    expect([repartoDeLoSuyo(null, true), repartoDeLoSuyo(excluida!, false)]).toEqual(['toque', 'toque']);
  });
});
