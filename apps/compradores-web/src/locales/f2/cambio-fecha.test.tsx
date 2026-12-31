/** C10 · La lotería corrió el sorteo: el boleto dice el día nuevo, por qué y que sigue valiendo. */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import { crearTraductor } from '@clover/ui-web';
import { EN } from '@/idiomas/en';
import { PT } from '@/idiomas/pt';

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
  useSesion: () => ({ comprador: { id: 'c', nombre: 'Laura', apellido: 'Restrepo', documentoTerminaEn: '4821' }, cargando: false, refrescar: async () => {}, salir: async () => {}, version: 0 }),
  useHidratado: () => true,
  ensayo: false,
  ProveedorDatos: ({ children }: { children: ReactNode }) => children,
}));

import PaginaBoleto from '@/app/boletos/[boleto]/page';

const MOTIVO = 'El viernes 1 es festivo y la Lotería de Medellín juega el sábado';

async function preparar(cambia: boolean) {
  const base = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
  const uno = (await base.boletos()).find((b) => b.boleto.estado === 'en_venta');
  if (!uno) throw new Error('El ejemplo ya no trae un boleto por sortear.');
  const actual = cambia
    ? { ...uno, rifa: { ...uno.rifa, fechaSorteo: '2027-01-02T23:00:00-05:00', cambioFecha: { antes: '2027-01-01T23:00:00-05:00', motivo: MOTIVO } } }
    : uno;
  h.id = actual.boleto.id;
  const falsos: Record<string, unknown> = { boleto: async () => actual, boletos: async () => [actual] };
  h.repo = new Proxy(base, { get: (o, k, r) => (typeof k === 'string' && k in falsos ? falsos[k] : Reflect.get(o, k, r)) });
}
afterEach(cleanup);

it('dice el día nuevo, el motivo y tacha la fecha de antes', async () => {
  await preparar(true);
  render(<PaginaBoleto />);
  expect(await screen.findByRole('heading', { name: 'Tu sorteo pasa al sábado 2 de enero' })).toBeTruthy();
  expect(screen.getByText(`${MOTIVO}. Tu boleto sigue valiendo.`)).toBeTruthy();
  expect(document.querySelector('.cl-boleto__datos s')?.textContent).toBe('Antes: 01/01/2027');
});

it('si la fecha no cambió no dice nada', async () => {
  await preparar(false);
  render(<PaginaBoleto />);
  expect((await screen.findAllByText(/Se sortea|Sorteo/)).length).toBeGreaterThan(0);
  expect(screen.queryByText(/sorteo pasa al/)).toBeNull();
  expect(document.querySelector('.cl-boleto__datos s')).toBeNull();
});

it('el aviso se lee en inglés y en portugués', () => {
  const [en, pt] = [crearTraductor('en', EN), crearTraductor('pt', PT)];
  expect(en('Tu sorteo pasa al sábado 2 de enero')).toBe('Your draw moves to Saturday, January 2');
  expect(en(`${MOTIVO}. Tu boleto sigue valiendo.`)).toBe('Friday 1 is a public holiday and the Medellín Lottery draws on Saturday. Your ticket is still valid.');
  expect(pt('El sorteo pasa al sábado 2 de enero')).toBe('O sorteio passa para sábado, 2 de janeiro');
});
