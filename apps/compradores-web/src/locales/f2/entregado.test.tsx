/** Un premio que ya le entregaron no se vuelve a reclamar: lista, boleto, resultado y ficha de la rifa. */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Reclamo, RepositorioCompradores } from '@clover/datos-compradores';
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

import PaginaBoletos from '@/app/boletos/page';
import PaginaBoleto from '@/app/boletos/[boleto]/page';
import PaginaResultado from '@/app/boletos/[boleto]/resultado/page';

async function preparar() {
  const base = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
  const ganado = (await base.boletos()).find((b) => b.boleto.estado === 'ganador');
  if (!ganado) throw new Error('El ejemplo ya no trae un boleto ganador.');
  h.id = ganado.boleto.id;
  const r = await base.reclamo(h.id);
  const entregado = { ...r, entrega: { ...r.entrega, actaFirmada: true, recibido: true } } as Reclamo;
  h.repo = new Proxy(base, { get: (o, k, x) => (k === 'reclamo' ? async () => entregado : Reflect.get(o, k, x)) });
}

afterEach(cleanup);

it.each([
  ['la lista', () => <PaginaBoletos />, /Ganaste con el/],
  ['el boleto', () => <PaginaBoleto />, 'Ver tu premio'],
  ['el resultado', () => <PaginaResultado />, 'Ver tu premio'],
])('%s no pide reclamarlo otra vez', async (_, pagina, espera) => {
  await preparar();
  render(pagina());
  expect(await screen.findByText(espera)).toBeTruthy();
  expect(screen.queryByText(/Reclamar mi premio|Reclama antes/)).toBeNull();
});
