import { describe, expect, it } from 'vitest';
import { textoGuardados } from './compra-celular';
import { conY } from './fallido-celular';
import { FORMATO } from './pago-celular';

describe('comprar en celular', () => {
  it('dice qué números se guardaron', () => {
    expect(textoGuardados([])).toBe('Guardamos tu reserva');
    expect(textoGuardados(['0427'])).toBe('Guardamos el 0427');
    expect(textoGuardados(['0003', '0007', '0012'])).toBe('Guardamos los 0003, 0007 y 0012');
  });

  it('une los números que ya no están', () => {
    expect(conY(['0003'])).toBe('0003');
    expect(conY(['0003', '0007'])).toBe('0003 y 0007');
  });

  it('da forma a lo que se escribe en la pasarela', () => {
    expect(FORMATO.tarjeta('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(FORMATO.vence('1228')).toBe('12/28');
    expect(FORMATO.cvv('12a34567')).toBe('1234');
    expect(FORMATO.celular('3001234567')).toBe('300 123 4567');
  });
});
