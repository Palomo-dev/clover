import { describe, expect, it } from 'vitest';
import { hashBoleto, jsonCanonico, sha256Hex } from './hash';
import { franjaApi, franjaEnPalabras, parametrosNorma, textoCierreVentas } from './parametros';
import { cierreVentasNorma, diaHabilAnterior } from './reserva';
import { nombrePropio } from '../api/mapeo';

describe('SHA-256 (A-09)', () => {
  it('coincide con los vectores conocidos, también con tildes (UTF-8)', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
    expect(sha256Hex('Medellín')).toBe('3c382074b2c177d5d4e959445f3a5e2d3c0b5d74b91a09640a6bd9fac457907e');
  });

  it('JSON canónico con claves ordenadas: el mismo boleto da el mismo hash', () => {
    expect(jsonCanonico({ b: 1, a: { d: [2, 'x'], c: null } })).toBe('{"a":{"c":null,"d":[2,"x"]},"b":1}');
    const boleto = { rifaId: 'RF-1', numero: '0427', titular: 'Laura R.', compradoEn: '2026-11-30T10:20:00-05:00', valor: 80000 };
    expect(hashBoleto(boleto)).toBe(hashBoleto({ ...boleto }));
    expect(hashBoleto(boleto)).not.toBe(hashBoleto({ ...boleto, numero: '0428' }));
  });
});

describe('parámetros y cierre de la norma', () => {
  it('cierre un día hábil antes (A-01): un sábado cierra el viernes; un lunes después de festivo, el viernes', () => {
    expect(diaHabilAnterior('2026-12-12')).toBe('2026-12-11');
    expect(diaHabilAnterior('2026-12-14')).toBe('2026-12-11');
    expect(diaHabilAnterior('2027-01-12', ['2027-01-11'])).toBe('2027-01-08');
    expect(cierreVentasNorma('2026-12-12T22:30:00-05:00')).toBe('2026-12-11T22:30:00-05:00');
    expect(cierreVentasNorma('2026-12-12T22:30:00-05:00', { hora: '18:00' })).toBe('2026-12-11T18:00:00-05:00');
  });

  it('textos y franjas', () => {
    expect(parametrosNorma().textos).toEqual({
      reserva: '10 minutos',
      plazoReclamo: 'un año',
      cierreVentas: 'un día hábil antes del sorteo',
      actualizacionJugador: '12 meses',
      derechosExplotacion: '14 %',
      premioMinimo: '40 %',
      retencionIdentidad: '6 meses',
    });
    expect(textoCierreVentas({ regla: 'horas_antes', horasAntes: 1 })).toBe('1 hora antes del sorteo');
    expect(franjaEnPalabras('09:00-12:00')).toBe('Entre 09:00 y 12:00');
    expect(franjaApi('Entre 9:00 y 12:00')).toBe('09:00-12:00');
    expect(franjaApi('09:00-12:00')).toBe('09:00-12:00');
  });

  it('nombres del DANE en nombre propio', () => {
    expect(nombrePropio('SAN JOSÉ DE CÚCUTA')).toBe('San José de Cúcuta');
    expect(nombrePropio('BOGOTÁ, D.C.')).toBe('Bogotá, D.C.');
    expect(nombrePropio('EL CARMEN DE VIBORAL')).toBe('El Carmen de Viboral');
    expect(nombrePropio('ARCHIPIÉLAGO DE SAN ANDRÉS, PROVIDENCIA Y SANTA CATALINA')).toBe(
      'Archipiélago de San Andrés, Providencia y Santa Catalina',
    );
  });
});
