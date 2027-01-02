import { describe, expect, it, vi } from 'vitest';
import { buscarBanco, COBRO_VACIO, codigoDeTarjeta, revisarCobro, type CamposCobro, type FormularioCobro } from './cobro';

const HOY = new Date(2027, 0, 1);
const TARJETA: CamposCobro = { ...COBRO_VACIO, numero: '4242 4242 4242 4242', vence: '12/29', cvv: '123', nombre: 'Laura Restrepo', acepta: true };
const WOMPI: FormularioCobro = { pasarela: 'wompi', terminosUrl: 'https://w.test/t', datosUrl: 'https://w.test/d', llavePublica: 'pub_test_x', tarjetasUrl: 'https://sandbox.wompi.co/v1/tokens/cards', bancos: [] };
const MERCADO_PAGO: FormularioCobro = { ...WOMPI, pasarela: 'mercadopago', llavePublica: 'TEST-x', tarjetasUrl: 'https://api.mercadopago.com/v1/card_tokens' };
const responde = (estado: number, cuerpo: unknown) => vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: estado })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

describe('revisarCobro', () => {
  it('deja pagar cuando todo está bien', () => {
    expect(revisarCobro('tarjeta', TARJETA, HOY)).toEqual({});
    expect(revisarCobro('nequi', { ...COBRO_VACIO, celular: '300 123 4567', acepta: true }, HOY)).toEqual({});
    expect(revisarCobro('pse', { ...COBRO_VACIO, banco: '1007', acepta: true }, HOY)).toEqual({});
  });

  it.each([
    ['numero', { numero: '4242 4242 4242 4241' }, 'Revisa el número de la tarjeta.'],
    ['vence', { vence: '13/29' }, 'Escribe el mes y el año.'],
    ['vence', { vence: '12/26' }, 'Esta tarjeta ya venció.'],
    ['cvv', { cvv: '12' }, 'Son 3 o 4 números.'],
    ['nombre', { nombre: '' }, 'Escribe el nombre completo.'],
    ['acepta', { acepta: false }, 'Acéptalos para pagar.'],
  ])('dice qué falta: %s', (campo, cambio, texto) => {
    expect(revisarCobro('tarjeta', { ...TARJETA, ...cambio }, HOY)).toEqual({ [campo]: texto });
  });

  it('sirve todo el mes en que vence', () => {
    expect(revisarCobro('tarjeta', { ...TARJETA, vence: '01/27' }, new Date(2027, 0, 31))).toEqual({});
  });
});

it('encuentra el banco sin tildes', () => {
  const bancos = [
    { codigo: '1', nombre: 'BANCO DE BOGOTÁ' },
    { codigo: '2', nombre: 'BANCOLOMBIA' },
  ];
  expect(buscarBanco(bancos, 'bogota')).toEqual([bancos[0]]);
  expect(buscarBanco(bancos, 'banco')).toHaveLength(2);
});

describe('codigoDeTarjeta', () => {
  it('manda la tarjeta solo a la pasarela y devuelve el código', async () => {
    const pedir = responde(201, { data: { id: 'tok_test_1' } });
    expect(await codigoDeTarjeta(WOMPI, TARJETA, pedir)).toBe('tok_test_1');
    const [url, opciones] = pedir.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(WOMPI.tarjetasUrl);
    expect(JSON.parse(String(opciones.body))).toEqual({ number: '4242424242424242', cvc: '123', exp_month: '12', exp_year: '29', card_holder: 'LAURA RESTREPO' });
    expect(opciones.headers).toMatchObject({ Authorization: 'Bearer pub_test_x' });
  });

  it('a Mercado Pago le manda la llave en la dirección y la tarjeta con sus nombres', async () => {
    const pedir = responde(201, { id: 'd6b0a1c2e3f4', first_six_digits: '424242' });
    expect(await codigoDeTarjeta(MERCADO_PAGO, TARJETA, pedir)).toBe('d6b0a1c2e3f4');
    const [url, opciones] = pedir.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.mercadopago.com/v1/card_tokens?public_key=TEST-x');
    expect(opciones.headers).not.toHaveProperty('Authorization');
    expect(JSON.parse(String(opciones.body))).toEqual({
      card_number: '4242424242424242',
      security_code: '123',
      expiration_month: 12,
      expiration_year: 2029,
      cardholder: { name: 'LAURA RESTREPO' },
    });
  });

  it('no la manda a otra dirección', async () => {
    const pedir = responde(201, {});
    for (const tarjetasUrl of ['https://api.mercadopago.com.otro.test/v1/card_tokens', 'https://api.mercadopago.com/v1/card_tokens?x=1', WOMPI.tarjetasUrl]) {
      await expect(codigoDeTarjeta({ ...MERCADO_PAGO, tarjetasUrl }, TARJETA, pedir)).rejects.toMatchObject({ codigo: 'no_implementado' });
    }
    await expect(codigoDeTarjeta({ ...WOMPI, tarjetasUrl: 'https://sandbox.wompi.co.otro.test/v1' }, TARJETA, pedir)).rejects.toMatchObject({ codigo: 'no_implementado' });
    expect(pedir).not.toHaveBeenCalled();
  });

  it('dice si fueron los datos o la pasarela', async () => {
    await expect(codigoDeTarjeta(WOMPI, TARJETA, responde(422, { error: {} }))).rejects.toMatchObject({ codigo: 'datos_invalidos' });
    await expect(codigoDeTarjeta(WOMPI, TARJETA, responde(503, {}))).rejects.toMatchObject({ codigo: 'desconocido' });
    const sinRed = vi.fn(async () => {
      throw new TypeError('red');
    }) as unknown as typeof fetch;
    await expect(codigoDeTarjeta(WOMPI, TARJETA, sinRed)).rejects.toMatchObject({ codigo: 'sin_conexion' });
  });
});
