/** C10 y C11 · Lotería con un número que nadie compró: nadie ganó y el boleto sigue en juego. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({ repo: null as unknown as RepositorioCompradores, id: '' }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ boleto: h.id }),
  useSearchParams: () => new URLSearchParams(''),
  usePathname: () => '/boletos',
}));
vi.mock('next/link', () => ({ default: ({ href, children, ...resto }: { href: string; children: ReactNode }) => <a href={href} {...resto}>{children}</a> }));
vi.mock('@/datos/proveedor', () => ({
  obtenerRepositorio: () => h.repo,
  useRepositorio: () => h.repo,
  useSesion: () => ({ comprador: { id: 'c', nombre: 'Laura', apellido: 'Restrepo', documentoTerminaEn: '4821' }, cargando: false, refrescar: async () => {}, salir: async () => {}, marcarIngreso: async () => {} }),
  useHidratado: () => true,
  ensayo: false,
  ProveedorDatos: ({ children }: { children: ReactNode }) => children,
}));

import PaginaBoleto from '@/app/boletos/[boleto]/page';
import PaginaResultado from '@/app/boletos/[boleto]/resultado/page';

const recordar = vi.fn(async (rifaId: string, activar: boolean) => ({ rifaId, activo: activar }));

async function preparar(nuevaFecha?: string) {
  const base = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
  const todos = await base.boletos();
  const perdido = todos.find((b) => b.boleto.estado === 'no_ganador' && b.rifa.resultado);
  if (!perdido?.rifa.resultado) throw new Error('El ejemplo ya no trae un boleto sorteado.');
  const { resultado, ...rifa } = perdido.rifa;
  const actual = { ...perdido, rifa: { ...rifa, estado: 'sorteo_pendiente' as const }, boleto: { ...perdido.boleto, estado: 'sorteo_pendiente' as const } };
  h.id = actual.boleto.id;
  const falsos: Record<string, unknown> = {
    boleto: async () => actual,
    boletos: async () => [actual],
    resultado: async () => ({ ...resultado, sinVender: nuevaFecha ? { nuevaFecha } : {} }),
    recordarSorteo: recordar,
  };
  h.repo = new Proxy(base, { get: (o, k, r) => (typeof k === 'string' && k in falsos ? falsos[k] : Reflect.get(o, k, r)) });
}

beforeEach(() => recordar.mockClear());
afterEach(cleanup);

it('el resultado no dice que perdiste y deja pedir el aviso de la nueva fecha', async () => {
  await preparar();
  render(<PaginaResultado />);
  expect(await screen.findByRole('heading', { name: 'No hubo ganador en este intento' })).toBeTruthy();
  expect(screen.queryByText('Esta vez no ganaste')).toBeNull();
  expect(screen.queryByText(/gana el boleto/)).toBeNull();
  expect(screen.getByRole('heading', { name: 'Número sorteado' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Avisarme la nueva fecha' }));
  await waitFor(() => expect(recordar).toHaveBeenCalledWith(expect.any(String), true));
  expect(await screen.findByRole('button', { name: 'Te avisamos', pressed: true })).toBeTruthy();
});

it('el boleto dice que sigue en juego y cuándo se sortea de nuevo', async () => {
  await preparar('2099-01-15T23:00:00-05:00');
  render(<PaginaBoleto />);
  expect(await screen.findByText('No hubo ganador en este intento')).toBeTruthy();
  expect(screen.getByText(/Tu boleto sigue participando\. Se sortea de nuevo el 15\/01\/2099/)).toBeTruthy();
  expect(screen.queryByText('Confirmando el resultado')).toBeNull();
});
