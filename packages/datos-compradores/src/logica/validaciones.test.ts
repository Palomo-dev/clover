import { describe, expect, it } from 'vitest';
import {
  CODIGO_BOLETO,
  edad,
  formatoCelular,
  validarCelular,
  validarCodigo,
  validarCodigoBoleto,
  validarContacto,
  validarCorreo,
  validarNumeroBuscado,
} from './validaciones';

describe('correo', () => {
  it('acepta un correo válido y explica el error', () => {
    expect(validarCorreo('laura@ejemplo.com')).toBeNull();
    expect(validarCorreo('')).toBe('Escribe tu correo.');
    expect(validarCorreo('laura@ejemplo')).toBe('Revisa el correo. Debe verse como nombre@correo.com.');
  });
});

describe('celular', () => {
  it('acepta 10 cifras que empiezan por 3, con o sin espacios o indicativo', () => {
    expect(validarCelular('300 000 0000')).toBeNull();
    expect(validarCelular('3000000000')).toBeNull();
    expect(validarCelular('+57 300 000 0000')).toBeNull();
    expect(validarCelular('200 000 0000')).toBe('Revisa el celular. Son 10 cifras y empieza por 3.');
    expect(formatoCelular('3000000000')).toBe('300 000 0000');
  });

  it('distingue correo y celular en un solo campo', () => {
    expect(validarContacto('laura@ejemplo.com')).toBeNull();
    expect(validarContacto('300 000 0000')).toBeNull();
    expect(validarContacto('')).toBe('Escribe tu correo o tu celular.');
  });
});

describe('código de verificación', () => {
  it('pide 6 cifras', () => {
    expect(validarCodigo('123456')).toBeNull();
    expect(validarCodigo('12345')).toBe('El código tiene 6 cifras.');
    expect(validarCodigo('1234567')).toBe('El código tiene 6 cifras.');
  });
});

describe('código de boleto', () => {
  it('acepta CLV-0427-7KQ2, también en minúsculas o con espacios', () => {
    expect(validarCodigoBoleto('CLV-0427-7KQ2')).toBeNull();
    expect(validarCodigoBoleto(' clv-0427-7kq2 ')).toBeNull();
  });

  it('acepta números de más de cuatro cifras', () => {
    expect(CODIGO_BOLETO.test('CLV-00427-7KQ2')).toBe(true);
  });

  it('rechaza formatos incompletos', () => {
    expect(validarCodigoBoleto('CLV-427-7KQ2')).toBe('Revisa el código. Se ve así: CLV-0427-7KQ2.');
    expect(validarCodigoBoleto('CLV-0427-7KQ')).toBe('Revisa el código. Se ve así: CLV-0427-7KQ2.');
    expect(validarCodigoBoleto('')).toBe('Escribe el código del boleto.');
  });
});

describe('número buscado', () => {
  it('se queda dentro del rango de la rifa', () => {
    expect(validarNumeroBuscado('0427', 1000)).toBeNull();
    expect(validarNumeroBuscado('1000', 1000)).toBe('Esta rifa va del 0000 al 0999.');
    expect(validarNumeroBuscado('100000', 100000)).toBe('Esta rifa va del 00000 al 99999.');
    expect(validarNumeroBuscado('', 100)).toBe('Escribe un número.');
  });
});

describe('edad', () => {
  it('cuenta los años cumplidos', () => {
    expect(edad('2008-12-01', new Date('2026-11-30T12:00:00Z'))).toBe(17);
    expect(edad('2008-11-30', new Date('2026-11-30T12:00:00Z'))).toBe(18);
  });
});
