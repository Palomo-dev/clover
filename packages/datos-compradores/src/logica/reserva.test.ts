import { describe, expect, it } from 'vitest';
import {
  DURACION_RESERVA_MS,
  alAzar,
  cifrasQueCuentan,
  explicarGanador,
  numeroGanador,
  reglaSorteo,
  reservaPorVencer,
  reservaVencida,
  segundosRestantes,
  temporizador,
  temporizadorHablado,
  venceReserva,
} from './reserva';

describe('temporizador', () => {
  it('muestra minutos y segundos', () => {
    expect(temporizador(462)).toBe('07:42');
    expect(temporizador(600)).toBe('10:00');
    expect(temporizador(-5)).toBe('00:00');
    expect(temporizadorHablado(462)).toBe('7 minutos y 42 segundos');
    expect(reservaPorVencer(59)).toBe(true);
    expect(reservaPorVencer(61)).toBe(false);
  });
});

describe('vencimiento de la reserva', () => {
  it('vence a los 10 minutos', () => {
    const creada = '2026-11-30T10:00:00-05:00';
    const vence = venceReserva(creada);
    expect(vence.getTime() - Date.parse(creada)).toBe(DURACION_RESERVA_MS);
    expect(vence.toISOString()).toBe('2026-11-30T15:10:00.000Z');
    const a2min18 = new Date(Date.parse(creada) + (2 * 60 + 18) * 1000);
    expect(temporizador(segundosRestantes(vence, a2min18))).toBe('07:42');
    expect(reservaVencida(vence, new Date(vence.getTime() + 1))).toBe(true);
    expect(reservaVencida(vence, a2min18)).toBe(false);
  });
});

describe('número ganador', () => {
  it('toma las últimas cifras del premio mayor', () => {
    expect(numeroGanador('4058', undefined, cifrasQueCuentan(100))).toBe('0058');
    expect(numeroGanador('4058', '117', cifrasQueCuentan(100))).toBe('0058');
    expect(numeroGanador('5427', undefined, cifrasQueCuentan(1000))).toBe('0427');
    expect(numeroGanador('9276', undefined, 4)).toBe('9276');
  });

  it('usa la serie cuando cuentan más cifras que las del premio mayor', () => {
    expect(numeroGanador('4058', '117', cifrasQueCuentan(100000), 5)).toBe('74058');
    expect(() => numeroGanador('4058', undefined, 5, 5)).toThrow();
  });

  it('cuenta las cifras de (cantidad − 1)', () => {
    expect(cifrasQueCuentan(100)).toBe(2);
    expect(cifrasQueCuentan(1000)).toBe(3);
    expect(cifrasQueCuentan(10000)).toBe(4);
    expect(cifrasQueCuentan(100000)).toBe(5);
    expect(cifrasQueCuentan(150)).toBe(3);
  });

  it('explica cómo sale el número', () => {
    expect(explicarGanador('4058', '117', 5, 5)).toBe(
      'Premio mayor 4058, serie 117. Cuentan la última cifra de la serie (7) y las 4 cifras del premio mayor (4058). Gana el 74058.',
    );
    expect(explicarGanador('4058', '117', 2)).toBe(
      'Premio mayor 4058, serie 117. Cuentan las 2 últimas cifras del premio mayor (58). La serie no cuenta. Gana el 0058.',
    );
  });
});

describe('regla del sorteo', () => {
  it('describe la regla sin nombrar tamaños fijos', () => {
    const r1000 = reglaSorteo(1000);
    expect(r1000).toEqual({
      cifrasQueCuentan: 3,
      usaSerie: false,
      descripcion: 'Cuentan las 3 últimas cifras del premio mayor. La serie no cuenta.',
    });
    const r100000 = reglaSorteo(100000);
    expect(r100000.cifrasQueCuentan).toBe(5);
    expect(r100000.usaSerie).toBe(true);
    expect(r100000.descripcion).toBe(
      'Se escriben juntos la serie y el premio mayor, en ese orden, y cuentan las 5 últimas cifras: la última cifra de la serie y las 4 cifras del premio mayor.',
    );
    for (const regla of [reglaSorteo(100), r1000, reglaSorteo(10000), r100000]) {
      expect(regla.descripcion).not.toMatch(/\b(100|1\.000|10\.000)\b/);
    }
  });
});

describe('alAzar', () => {
  it('elige sin repetir y es repetible con la misma fuente', () => {
    const fuente = () => {
      let i = 0;
      return () => [0.1, 0.5, 0.9][i++ % 3] ?? 0;
    };
    const a = alAzar(['0001', '0002', '0003', '0004'], 3, fuente());
    expect(new Set(a).size).toBe(3);
    expect(alAzar(['0001', '0002', '0003', '0004'], 3, fuente())).toEqual(a);
    expect(alAzar(['0001'], 3)).toEqual(['0001']);
  });
});
