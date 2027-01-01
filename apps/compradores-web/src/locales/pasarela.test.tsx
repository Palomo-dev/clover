/** Datos de prueba de la pasarela simulada: el que rechaza, rechaza; los demás aprueban. */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { crearRepositorio, type Rifa } from '@clover/datos-compradores';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pasarela } from './f1/pasarela';
import { Pasarela as PasarelaChat } from './f3/pasarela';

afterEach(cleanup);

let rifa: Rifa;
beforeAll(async () => {
  rifa = (await crearRepositorio().rifa('moto-yamaha-mt03')).rifa;
});

describe('pasarela de la compra', () => {
  it.each([
    ['399 222 2222', 'rechazar'],
    ['300 123 4567', 'aprobar'],
  ])('Nequi %s → %s', async (celular, esperado) => {
    const alResultado = vi.fn();
    render(<Pasarela abierto medio="nequi" total={80_000} concepto="Boleto 0427" alResultado={alResultado} alCancelar={() => undefined} />);
    await userEvent.type(screen.getByLabelText(/Celular Nequi/), celular);
    await userEvent.click(screen.getByRole('button', { name: /^Pagar/ }));
    expect(alResultado).toHaveBeenCalledExactlyOnceWith(esperado);
  });

  it('PSE aprueba con cualquier banco, y nada en pantalla habla de pruebas', async () => {
    const alResultado = vi.fn();
    render(<Pasarela abierto medio="pse" total={80_000} concepto="Boleto 0427" alResultado={alResultado} alCancelar={() => undefined} />);
    await userEvent.selectOptions(screen.getByLabelText('Banco', { selector: 'select' }), 'Bancolombia');
    expect(screen.queryByText(/simulad|de prueba|de ejemplo|no se cobra|rechaza/i)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^Pagar/ }));
    expect(alResultado).toHaveBeenCalledExactlyOnceWith('aprobar');
  });
});

describe('pasarela del Asistente', () => {
  it.each([
    ['4111111111111111', true],
    ['4242424242424242', false],
  ])('tarjeta %s → rechaza: %s', async (tarjeta, rechaza) => {
    const alConfirmar = vi.fn();
    render(<PasarelaChat reservaId="RS-1" rifa={rifa} numero="0427" total={80_000} procesando={false} sinConexion={false} paso={null} alDejarCodigo={vi.fn()} alConfirmar={alConfirmar} />);
    await userEvent.type(await screen.findByLabelText('Número de la tarjeta'), tarjeta);
    await userEvent.type(screen.getByLabelText('Vence'), '1230');
    await userEvent.type(screen.getByLabelText('CVV'), '123');
    await userEvent.type(screen.getByLabelText('Nombre como aparece en la tarjeta'), 'LAURA PRUEBA');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar y pagar' }));
    expect(alConfirmar).toHaveBeenCalledExactlyOnceWith('tarjeta', { rechaza });
  });
});
