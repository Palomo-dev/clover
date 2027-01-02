import { describe, expect, it } from 'vitest';
import {
  anchoAvance,
  cantidad,
  cuentaRegresiva,
  cifrasDe,
  fecha,
  fechaHora,
  hora,
  miles,
  numeroBoleto,
  pesos,
  porcentaje,
  rangoBoletos,
  textoPorcentaje,
  textoVendidos,
} from './formato';

describe('pesos', () => {
  it('escribe el valor completo con punto de miles', () => {
    expect(pesos(80000)).toBe('$ 80.000');
    expect(pesos(32000000)).toBe('$ 32.000.000');
    expect(pesos(0)).toBe('$ 0');
    expect(miles(1000)).toBe('1.000');
  });

  it('la moneda de otro país se dice por su nombre; «$» son solo pesos colombianos', () => {
    expect(pesos(80000, 'COP')).toBe('$ 80.000');
    expect(pesos(1500, 'MXN')).toBe('MXN 1.500');
  });
});

describe('fechas en hora de Colombia', () => {
  it('lee la fecha y la hora de un ISO con zona de Colombia', () => {
    expect(fecha('2027-01-15T23:00:00-05:00')).toBe('15/01/2027');
    expect(hora('2027-01-15T23:00:00-05:00')).toBe('23:00');
    expect(fechaHora('2027-01-15T23:00:00-05:00')).toBe('15/01/2027 · 23:00');
  });

  it('convierte a Colombia aunque el ISO venga en UTC', () => {
    // 04:00 UTC del 16 es 23:00 del 15 en Colombia.
    expect(fecha('2027-01-16T04:00:00Z')).toBe('15/01/2027');
    expect(hora('2027-01-16T04:00:00Z')).toBe('23:00');
  });
});

describe('porcentaje y vendidos', () => {
  it('redondea hacia abajo', () => {
    expect(porcentaje(640, 1000)).toBe(64);
    expect(porcentaje(999, 1000)).toBe(99);
    expect(porcentaje(1, 0)).toBe(0);
    expect(textoVendidos(640, 1000)).toBe('640 de 1.000 vendidos · 64 %');
  });

  it('con la primera venta ya no dice «0 %» y la barra se alcanza a ver', () => {
    expect(porcentaje(57, 100)).toBe(57);
    expect([0, 4, 10, 640].map((n) => textoPorcentaje(n, 1000))).toEqual(['0 %', 'Menos del 1 %', '1 %', '64 %']);
    expect([0, 4, 10, 640].map((n) => anchoAvance(n, 1000))).toEqual([0, 2, 2, 64]);
    expect(textoVendidos(4, 1000)).toBe('4 de 1.000 vendidos · Menos del 1 %');
  });

  it('pone el plural', () => {
    expect(cantidad(1, 'boleto')).toBe('1 boleto');
    expect(cantidad(4, 'boleto')).toBe('4 boletos');
  });
});

describe('numeroBoleto', () => {
  it('usa cuatro cifras por defecto', () => {
    expect(numeroBoleto(427)).toBe('0427');
    expect(numeroBoleto('58')).toBe('0058');
    expect(numeroBoleto('0427')).toBe('0427');
    expect(numeroBoleto(0)).toBe('0000');
  });

  it('usa las cifras de la rifa', () => {
    expect(numeroBoleto(427, 5)).toBe('00427');
    expect(numeroBoleto('0427', 5)).toBe('00427');
    expect(numeroBoleto(99999, 5)).toBe('99999');
  });

  it('nunca recorta un número largo', () => {
    expect(numeroBoleto(12345)).toBe('12345');
  });
});

describe('cifras de una rifa', () => {
  it('son las de (cantidad − 1), nunca menos de cuatro', () => {
    expect(cifrasDe(100)).toBe(4);
    expect(cifrasDe(1000)).toBe(4);
    expect(cifrasDe(10000)).toBe(4);
    expect(cifrasDe(100000)).toBe(5);
    expect(cifrasDe(250)).toBe(4);
  });

  it('escribe el rango de la rifa', () => {
    expect(rangoBoletos(100)).toBe('0000 a 0099');
    expect(rangoBoletos(1000)).toBe('0000 a 0999');
    expect(rangoBoletos(100000)).toBe('00000 a 99999');
  });
});

describe('cuentaRegresiva', () => {
  const desde = '2026-11-30T23:00:00-05:00';
  it('dice cuánto falta, en singular o plural', () => {
    expect(cuentaRegresiva(desde, '2027-01-14T23:00:00-05:00')).toBe('Faltan 45 días');
    expect(cuentaRegresiva(desde, '2026-12-02T01:00:00-05:00')).toBe('Falta 1 día');
    expect(cuentaRegresiva(desde, '2026-12-01T02:30:00-05:00')).toBe('Faltan 3 horas');
    expect(cuentaRegresiva(desde, '2026-11-30T23:40:00-05:00')).toBe('Falta menos de una hora');
  });
});
