import { describe, expect, it } from 'vitest';
import { avisoBloqueo, boletoPrincipal, filtrarMensaje, pareceEnlace, pareceTarjeta, pareceTelefono, textoTusBoletos, trozos } from './chat';

describe('filtrarMensaje', () => {
  it('oculta un teléfono', () => {
    const r = filtrarMensaje('Escríbeme al 310 123 4567');
    expect(r.texto).toBe('Escríbeme al [teléfono oculto]');
    expect(r.ocultos).toEqual(['telefono']);
  });

  it('oculta un enlace de pago', () => {
    const r = filtrarMensaje('Paga aquí: https://pago.ejemplo.co/x');
    expect(r.texto).toBe('Paga aquí: [enlace de pago oculto]');
    expect(r.ocultos).toEqual(['enlace_pago']);
  });

  it('deja igual un mensaje sin datos de contacto', () => {
    const r = filtrarMensaje('¿La moto se entrega matriculada?');
    expect(r.texto).toBe('¿La moto se entrega matriculada?');
    expect(r.ocultos).toEqual([]);
  });

  it('detecta mientras se escribe', () => {
    expect(pareceTelefono('310 123 4567')).toBe(true);
    expect(pareceEnlace('https://pago.ejemplo.co/x')).toBe(true);
    expect(pareceTelefono('Compré el 0427')).toBe(false);
  });
});

describe('trozos', () => {
  it('separa el dato oculto para pintarlo aparte', () => {
    expect(trozos('Escríbeme al [teléfono oculto]')).toEqual([
      { texto: 'Escríbeme al ', oculto: false },
      { texto: 'teléfono oculto', oculto: true },
    ]);
    expect(trozos('Claro, te paso el enlace para pagar: [enlace de pago oculto] ya')).toEqual([
      { texto: 'Claro, te paso el enlace para pagar: ', oculto: false },
      { texto: 'enlace de pago oculto', oculto: true },
      { texto: ' ya', oculto: false },
    ]);
  });
});

describe('aviso y tarjetas', () => {
  it('explica la regla sin juzgar', () => {
    expect(avisoBloqueo('telefono')).toContain('Ocultamos un número de teléfono.');
    expect(avisoBloqueo('enlace_pago')).toContain('Ocultamos un enlace de pago.');
  });

  it('reconoce un número de tarjeta, no un celular', () => {
    expect(pareceTarjeta('4111 1111 1111 1111')).toBe(true);
    expect(pareceTarjeta('310 123 4567')).toBe(false);
  });
});

describe('textoTusBoletos', () => {
  it('nombra todos los boletos de la rifa, no solo el primero', () => {
    expect(textoTusBoletos([])).toBe('');
    expect(textoTusBoletos(['0427'])).toBe('Tu boleto 0427');
    expect(textoTusBoletos(['0427', '0688'])).toBe('Tus boletos 0427 y 0688');
    expect(textoTusBoletos(['01', '02', '03'])).toBe('Tus boletos 01, 02 y 03');
    expect(textoTusBoletos(['01', '02', '03', '04'])).toBe('Tienes 4 boletos');
  });

  it('abre el ganador cuando hay varios', () => {
    const b = (estado: string) => ({ boleto: { estado } });
    expect(boletoPrincipal([b('confirmado'), b('ganador')])?.boleto.estado).toBe('ganador');
    expect(boletoPrincipal([])).toBeNull();
  });
});
