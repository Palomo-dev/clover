import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ProveedorDatos } from '@/datos/proveedor';
import { Asistente } from './asistente';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/mensajes/asistente',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

afterEach(cleanup);

const espera = { timeout: 5000 };

describe('C31 · Compra guiada en el chat', () => {
  it('reservar pide confirmación explícita y el pago sale solo del formulario de la pasarela', async () => {
    render(
      <ProveedorDatos>
        <Asistente />
      </ProveedorDatos>,
    );
    // El asistente siempre se identifica como inteligencia artificial.
    expect(screen.getAllByText('Inteligencia artificial').length).toBeGreaterThan(0);
    await screen.findByText('El asistente es una inteligencia artificial y puede equivocarse.');

    const campo = await screen.findByLabelText('Pregúntale al asistente', undefined, espera);
    fireEvent.change(campo, { target: { value: 'Quiero uno al azar' } });
    fireEvent.keyDown(campo, { key: 'Enter' });

    // Propone, pero no reserva solo.
    const reservar = await screen.findByRole('button', { name: 'Sí, reservar' }, espera);
    expect(screen.queryByRole('form', { name: 'Formulario de la pasarela de pagos' })).toBeNull();

    fireEvent.click(reservar);
    await screen.findByRole('form', { name: 'Formulario de la pasarela de pagos' }, espera);
    // En el hilo y en el panel «Tu compra».
    expect(screen.getAllByText(/Tu reserva vence en/).length).toBe(2);
    for (const t of screen.getAllByRole('timer')) expect((t.querySelector('b')?.textContent ?? '') <= '10:00').toBe(true);

    // Sin datos de tarjeta no paga: muestra el error del campo.
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y pagar' }));
    expect(screen.getByText('Revisa el número de la tarjeta.')).toBeTruthy();
    expect(screen.getAllByText('Juega con responsabilidad · +18 · Aplican condiciones').length).toBeGreaterThan(0);
  }, 30000);

  it('no envía al chat un número de tarjeta', async () => {
    render(
      <ProveedorDatos>
        <Asistente />
      </ProveedorDatos>,
    );
    const campo = await screen.findByLabelText('Pregúntale al asistente', undefined, espera);
    fireEvent.change(campo, { target: { value: 'Mi tarjeta es 4111 1111 1111 1111' } });
    fireEvent.keyDown(campo, { key: 'Enter' });
    expect(screen.getByRole('note').textContent).toMatch(/tarjeta/);
    expect((campo as HTMLTextAreaElement).value).toBe('Mi tarjeta es 4111 1111 1111 1111');
  }, 30000);
});
