/**
 * Disponibilidad en vivo (C2 y C4) con un repositorio falso: la suscripción a los conteos actualiza la pantalla
 * sola, se cancela al salir, conserva el último dato si la conexión falla y, en C4, cada cambio vuelve a leer la
 * cuadrícula. «Al azar» pide un número al servidor sin repetir los que ya elegiste.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { ConteosRifa, RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({
  repo: null as unknown as RepositorioCompradores,
  ruta: '/rifas/moto-yamaha-mt03',
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ rifa: 'moto-yamaha-mt03' }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => h.ruta,
}));
vi.mock('next/link', () => ({
  // `scroll` es de next/link: no llega al enlace.
  default: ({ href, children, scroll: _scroll, ...resto }: { href: string; children: ReactNode; scroll?: boolean }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));
vi.mock('@/datos/proveedor', () => ({
  obtenerRepositorio: () => h.repo,
  useRepositorio: () => h.repo,
  useSesion: () => ({ comprador: null, cargando: false, refrescar: async () => {}, salir: async () => {}, marcarIngreso: async () => {} }),
  useHidratado: () => true,
  ensayo: false,
  ProveedorDatos: ({ children }: { children: ReactNode }) => children,
}));

import PaginaFicha from '@/app/rifas/[rifa]/page';
import PaginaNumeros from '@/app/rifas/[rifa]/numeros/page';

/** Repositorio falso: el de ejemplo (sin latencia) con la suscripción a los conteos en manos de la prueba. */
function repositorioFalso() {
  const base = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false });
  const suscripcion = {
    rifaId: null as string | null,
    alCambiar: null as ((c: ConteosRifa) => void) | null,
    alError: null as ((e: unknown) => void) | null,
    cancelar: vi.fn(),
  };
  const suscribirConteos = vi.fn((rifaId: string, alCambiar: (c: ConteosRifa) => void, alError?: (e: unknown) => void) => {
    suscripcion.rifaId = rifaId;
    suscripcion.alCambiar = alCambiar;
    suscripcion.alError = alError ?? null;
    return suscripcion.cancelar;
  });
  const numeros = vi.fn(base.numeros.bind(base));
  const alAzar = vi.fn(async (_rifa: string, _cantidad: number, excluir: string[] = []) => [excluir.includes('0500') ? '0501' : '0500']);
  const repo = new Proxy(base, {
    get(objetivo, clave, receptor) {
      if (clave === 'suscribirConteos') return suscribirConteos;
      if (clave === 'numeros') return numeros;
      if (clave === 'alAzar') return alAzar;
      return Reflect.get(objetivo, clave, receptor);
    },
  });
  return { repo, suscripcion, suscribirConteos, numeros, alAzar };
}

const conteos = (cambios: Partial<ConteosRifa>): ConteosRifa => ({
  rifaId: 'moto-yamaha-mt03',
  estado: 'en_venta',
  ventasAbiertas: true,
  emitidos: 1000,
  disponibles: 342,
  reservados: 18,
  vendidos: 640,
  porcentajeVendido: 64,
  version: 1,
  actualizadoEn: '2026-12-01T10:00:00-05:00',
  ...cambios,
});

let errores: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  window.sessionStorage.clear();
  errores = vi.spyOn(console, 'error');
});
afterEach(() => {
  cleanup();
  errores.mockRestore();
});

describe('C2 · disponibilidad en vivo', () => {
  it('se suscribe, se actualiza sola, conserva lo último si falla y cancela al salir', async () => {
    const f = repositorioFalso();
    h.repo = f.repo;
    h.ruta = '/rifas/moto-yamaha-mt03';
    const { unmount } = render(<PaginaFicha />);
    await screen.findAllByRole('heading', { name: 'Moto Yamaha MT-03 2027' }, { timeout: 5000 });
    await waitFor(() => expect(f.suscribirConteos).toHaveBeenCalledTimes(1));
    expect(f.suscripcion.rifaId).toBe('moto-yamaha-mt03');

    act(() => f.suscripcion.alCambiar?.(conteos({ reservados: 12, vendidos: 640, version: 2 })));
    expect(screen.getAllByText('640 vendidos · 12 en reserva').length).toBeGreaterThan(0);
    expect(screen.getAllByText('348 disponibles').length).toBeGreaterThan(0);

    // Otra persona reserva: llega otra versión y la ficha cambia sin recargar.
    act(() => f.suscripcion.alCambiar?.(conteos({ reservados: 15, vendidos: 641, version: 3 })));
    expect(screen.getAllByText('641 vendidos · 15 en reserva').length).toBeGreaterThan(0);
    expect(screen.getAllByText('344 disponibles').length).toBeGreaterThan(0);

    // La conexión falla: se queda el último dato, sin avisos ni errores de consola.
    act(() => f.suscripcion.alError?.(new Error('sin red')));
    expect(screen.getAllByText('344 disponibles').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Reconectando/)).toBeNull();
    expect(errores).not.toHaveBeenCalled();

    unmount();
    expect(f.suscripcion.cancelar).toHaveBeenCalledTimes(1);
  });
});

describe('C4 · conteos en vivo y al azar', () => {
  it('cada cambio vuelve a leer la cuadrícula y «Al azar» no repite lo elegido', async () => {
    const f = repositorioFalso();
    h.repo = f.repo;
    h.ruta = '/rifas/moto-yamaha-mt03/numeros';
    const { unmount } = render(<PaginaNumeros />);
    await screen.findByRole('grid', { name: /Números del 0000 al 0099/ }, { timeout: 5000 });
    await waitFor(() => expect(f.suscribirConteos).toHaveBeenCalledTimes(1));

    // El primer aviso no vuelve a leer; uno con otra versión sí.
    act(() => f.suscripcion.alCambiar?.(conteos({ version: 1 })));
    const lecturas = f.numeros.mock.calls.length;
    act(() => f.suscripcion.alCambiar?.(conteos({ reservados: 20, version: 2 })));
    await waitFor(() => expect(f.numeros.mock.calls.length).toBe(lecturas + 1));
    expect(screen.getAllByText(/ de 340 en toda la rifa$/).length).toBeGreaterThan(0);

    // «Al azar» se habilita cuando la cuadrícula del bloque ya cargó.
    const azar = async () => {
      await waitFor(() => expect(screen.getAllByRole('button', { name: /Al azar/ })[0]).toHaveProperty('disabled', false));
      fireEvent.click(screen.getAllByRole('button', { name: /Al azar/ })[0]!);
    };
    await azar();
    await screen.findAllByRole('button', { name: 'Quitar 0500' });
    await azar();
    await screen.findAllByRole('button', { name: 'Quitar 0501' });
    expect(f.alAzar).toHaveBeenNthCalledWith(1, 'moto-yamaha-mt03', 1, []);
    expect(f.alAzar).toHaveBeenNthCalledWith(2, 'moto-yamaha-mt03', 1, ['0500']);

    unmount();
    expect(f.suscripcion.cancelar).toHaveBeenCalledTimes(1);
  });
});
