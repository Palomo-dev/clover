import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { Inicio } from './r6-inicio';

vi.mock('next/navigation', () => ({
  usePathname: () => '/inicio',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const pedir = vi.fn(async () => 'granted' as const);
beforeEach(() => {
  window.localStorage.clear();
  pedir.mockClear();
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width: 767px'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: pedir });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const montar = () =>
  render(
    <ProveedorDatos repo={crearRepositorioEjemplo()}>
      <Inicio />
    </ProveedorDatos>,
  );

it('en celular va como la app: sin «Faltan…», el cupo sin título y los mensajes en una línea', async () => {
  montar();
  const rifas = await screen.findByRole('region', { name: 'Rifas activas' });
  expect(within(rifas).queryByText(/Faltan/)).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Tu cupo' })).toBeNull();
  expect(screen.getByRole('link', { name: '8 mensajes sin leer' })).toBeTruthy();
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
});

it('ofrece los avisos una sola vez: «Ahora no» la quita y se recuerda', async () => {
  montar();
  await screen.findByText('Entérate de cada venta');
  fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
  expect(screen.queryByText('Entérate de cada venta')).toBeNull();
  expect(pedir).not.toHaveBeenCalled();
  cleanup();
  montar();
  await screen.findByRole('region', { name: 'Rifas activas' });
  expect(screen.queryByText('Entérate de cada venta')).toBeNull();
});

it('«Activar» explica y el navegador solo pregunta al tocar «Continuar»', async () => {
  montar();
  fireEvent.click(await screen.findByRole('button', { name: 'Activar las notificaciones' }));
  const hoja = await screen.findByRole('dialog');
  expect(pedir).not.toHaveBeenCalled();
  fireEvent.click(within(hoja).getByRole('button', { name: 'Continuar' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(pedir).toHaveBeenCalledTimes(1);
});
