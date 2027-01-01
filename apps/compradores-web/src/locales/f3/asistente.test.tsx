import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import type { RepositorioCompradores } from '@clover/datos-compradores';
import { ProveedorDatos, ponerRepositorio } from '@/datos/proveedor';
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
    await screen.findByText('Es una inteligencia artificial y puede equivocarse');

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

    await screen.findByLabelText('Número de la tarjeta', {}, espera);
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

  it('al reservar y al pagar manda la ubicación si el permiso ya está dado (A-08)', async () => {
    const base = crearRepositorioEjemplo({ latenciaMs: 0 });
    const reservar = vi.fn(base.reservar.bind(base));
    const pagar = vi.fn(base.pagar.bind(base));
    ponerRepositorio(
      new Proxy(base, {
        get: (o, c, r) => (c === 'reservar' ? reservar : c === 'pagar' ? pagar : Reflect.get(o, c, r)),
      }) as RepositorioCompradores,
    );
    Object.defineProperty(navigator, 'permissions', { value: { query: async () => ({ state: 'granted' }) }, configurable: true });
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 6.2442, longitude: -75.5812, accuracy: 30 } } as GeolocationPosition) },
      configurable: true,
    });
    try {
      render(
        <ProveedorDatos>
          <Asistente />
        </ProveedorDatos>,
      );
      const campo = await screen.findByLabelText('Pregúntale al asistente', undefined, espera);
      fireEvent.change(campo, { target: { value: 'Quiero uno al azar' } });
      fireEvent.keyDown(campo, { key: 'Enter' });
      fireEvent.click(await screen.findByRole('button', { name: 'Sí, reservar' }, espera));
      await screen.findByRole('form', { name: 'Formulario de la pasarela de pagos' }, espera);
      const ubicacion = { latitud: 6.2442, longitud: -75.5812, precision: 30 };
      expect(reservar).toHaveBeenCalledWith(expect.any(String), expect.any(Array), { ubicacion });

      fireEvent.change(await screen.findByLabelText('Número de la tarjeta', {}, espera), { target: { value: '4242 4242 4242 4242' } });
      fireEvent.change(screen.getByLabelText('Vence'), { target: { value: '12/30' } });
      fireEvent.change(screen.getByLabelText('CVV'), { target: { value: '123' } });
      fireEvent.change(screen.getByLabelText('Nombre como aparece en la tarjeta'), { target: { value: 'Laura Restrepo' } });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar y pagar' }));
      });
      await waitFor(() => expect(pagar).toHaveBeenCalledWith(expect.any(String), 'tarjeta', { ubicacion }), espera);
    } finally {
      ponerRepositorio(null);
      Reflect.deleteProperty(navigator, 'permissions');
      Reflect.deleteProperty(navigator, 'geolocation');
    }
  }, 30000);
});
