import { describe, expect, it } from 'vitest';
import { DATO_QUE_RECHAZA, rechazaEnPrueba } from './pago-prueba';

describe('datos de prueba de la pasarela', () => {
  it('rechaza solo con el dato de cada medio, escrito como sea', () => {
    expect(rechazaEnPrueba('nequi', '3992222222')).toBe(true);
    expect(rechazaEnPrueba('nequi', '+57 399 222 2222')).toBe(true);
    expect(rechazaEnPrueba('daviplata', DATO_QUE_RECHAZA.daviplata)).toBe(true);
    expect(rechazaEnPrueba('tarjeta', '4111-1111-1111-1111')).toBe(true);
    expect(rechazaEnPrueba('pse', ' banco que RECHAZA ')).toBe(true);
  });

  it('cualquier otro dato, o ninguno, aprueba', () => {
    expect(rechazaEnPrueba('nequi', '399 111 1111')).toBe(false);
    expect(rechazaEnPrueba('nequi', '')).toBe(false);
    expect(rechazaEnPrueba('tarjeta', '4242 4242 4242 4242')).toBe(false);
    expect(rechazaEnPrueba('tarjeta', '399 222 2222')).toBe(false);
    expect(rechazaEnPrueba('pse', 'Banco que aprueba')).toBe(false);
  });
});
