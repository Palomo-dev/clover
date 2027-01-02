/** Quien escogió mostrar la cédula en persona: nada dice que ya esté verificada y puede hacerlo aquí mismo. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Reclamo, RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({ repo: null as unknown as RepositorioCompradores, id: '', consulta: '', celular: true }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ boleto: h.id }),
  useSearchParams: () => new URLSearchParams(h.consulta),
  usePathname: () => '/boletos',
}));
vi.mock('next/link', () => ({ default: ({ href, children, ...resto }: { href: string; children: ReactNode }) => <a href={href} {...resto}>{children}</a> }));
vi.mock('@/datos/proveedor', () => ({
  obtenerRepositorio: () => h.repo,
  useRepositorio: () => h.repo,
  useSesion: () => ({ comprador: { id: 'c', nombre: 'Laura', apellido: 'Restrepo', correo: 'laura@ejemplo.com', documentoTerminaEn: '4821' }, cargando: false, refrescar: async () => {}, salir: async () => {}, marcarIngreso: async () => {} }),
  useHidratado: () => true,
  ensayo: false,
  ProveedorDatos: ({ children }: { children: ReactNode }) => children,
}));

import PaginaPremio from '@/app/boletos/[boleto]/premio/page';
import PaginaEntrega from '@/app/boletos/[boleto]/premio/entrega/page';
import PaginaIdentidad from '@/app/boletos/[boleto]/premio/identidad/page';

async function preparar(cambios: Partial<Reclamo> = {}) {
  const base = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
  h.id = 'b-0058';
  const r = await base.reclamo(h.id);
  const enPersona: Reclamo = { ...r, modalidadIdentidad: 'en_persona', identidadVista: false, enLaApp: 'disponible', ...cambios };
  h.repo = new Proxy(base, { get: (o, k, x) => (k === 'reclamo' ? async () => enPersona : Reflect.get(o, k, x)) });
}
const ENLACE = '/boletos/b-0058/premio/identidad?cambiar=1';

beforeEach(() => {
  h.consulta = '';
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: h.celular && q.includes('max-width'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('en celular, la entrega no da por verificada la identidad y lleva a hacerlo aquí', async () => {
  h.celular = true;
  await preparar();
  render(<PaginaEntrega />);
  expect(await screen.findByText('Muestras tu cédula al recibir')).toBeTruthy();
  expect(screen.queryByText('Identidad verificada')).toBeNull();
  expect(screen.getByText('Verificarme aquí mismo').closest('a')?.getAttribute('href')).toBe(ENLACE);
});

it('en computador, los pasos del premio tampoco', async () => {
  h.celular = false;
  await preparar();
  render(<PaginaPremio />);
  expect((await screen.findByText('Verificarme aquí mismo')).closest('a')?.getAttribute('href')).toBe(ENLACE);
  expect(screen.queryByText(/Verificamos tu identidad/)).toBeNull();
});

it.each([true, false])('con «cambiar» abre las fotos de una vez (celular: %s)', async (celular) => {
  h.celular = celular;
  h.consulta = 'cambiar=1';
  await preparar();
  render(<PaginaIdentidad />);
  expect((await screen.findAllByText(/[Vv]erificarme en persona/)).length).toBeGreaterThan(0);
  expect(screen.queryByText('Te verificas en persona')).toBeNull();
});

it.each([true, false])('sin él, se puede cambiar desde «Te verificas en persona» (celular: %s)', async (celular) => {
  h.celular = celular;
  await preparar();
  render(<PaginaIdentidad />);
  expect(await screen.findByText('Te verificas en persona')).toBeTruthy();
  fireEvent.click(screen.getByText('Verificarme aquí mismo'));
  expect(screen.queryByText('Te verificas en persona')).toBeNull();
});

it('con las fotos en revisión lo dice y no las vuelve a pedir', async () => {
  h.celular = true;
  h.consulta = 'cambiar=1';
  await preparar({ enLaApp: 'en_revision' });
  render(<PaginaIdentidad />);
  expect(await screen.findByText('Recibimos tus fotos')).toBeTruthy();
});
