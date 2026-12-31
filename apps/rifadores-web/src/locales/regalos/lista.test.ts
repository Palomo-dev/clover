import type { RondaRegalo } from '@clover/datos-rifadores';
import { describe, expect, it } from 'vitest';
import { separar } from './lista';

const ronda = (codigo: string, estado: string, elegirEn: string) => ({ codigo, estado, elegirEn }) as RondaRegalo;

describe('las rondas de una rifa', () => {
  it('un regalo programado nunca sale entre los anteriores', () => {
    const [proximo, siguen, anteriores] = separar([
      ronda('RG-5', 'programado', '2027-01-09T10:00:00-05:00'),
      ronda('RG-4', 'cancelado', '2027-01-08T10:00:00-05:00'),
      ronda('RG-3', 'programado', '2027-01-07T10:00:00-05:00'),
      ronda('RG-2', 'solicitado', '2027-01-06T10:00:00-05:00'),
      ronda('RG-1', 'cumplido', '2027-01-05T10:00:00-05:00'),
    ]);
    expect(proximo?.codigo).toBe('RG-2');
    expect(siguen.map((r) => r.codigo)).toEqual(['RG-3', 'RG-5']);
    expect(anteriores.map((r) => r.codigo)).toEqual(['RG-4', 'RG-1']);
  });

  it('sin ninguno por venir, todos son anteriores', () => {
    expect(separar([ronda('RG-1', 'entregando', '2027-01-05T10:00:00-05:00')])).toEqual([null, [], [expect.objectContaining({ codigo: 'RG-1' })]]);
  });
});
