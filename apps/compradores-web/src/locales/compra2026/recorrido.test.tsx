/** Lo que el recorrido con el servidor real dejó corregido, para que no vuelva a dañarse. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { CasoRespaldo, Regalo, RepositorioCompradores, RespaldoPremio } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({
  repo: null as unknown as RepositorioCompradores,
  comprador: null as unknown,
  params: {} as Record<string, string>,
  push: null as unknown as (r: string) => void,
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: (r: string) => h.push(r), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => h.params,
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}));
vi.mock('@/datos/proveedor', () => ({
  obtenerRepositorio: () => h.repo,
  useRepositorio: () => h.repo,
  useSesion: () => ({ comprador: h.comprador, cargando: false, refrescar: async () => {}, salir: async () => {}, marcarIngreso: async () => {} }),
  useHidratado: () => true,
  ensayo: false,
  ProveedorDatos: ({ children }: { children: ReactNode }) => children,
}));

import PaginaNuevoGrupo from '@/app/mensajes/nuevo-grupo/page';
import PaginaRifas from '@/app/rifas/page';
import { PaginaPais } from '../cuenta2026/region';
import { PaginaRegalo } from '../cuenta2026/regalo';
import type { DatosPremio } from '../f2/proceso';
import { RespaldoDelPremio } from './respaldo-premio';

configure({ asyncUtilTimeout: 10_000 });

async function preparar(cambios: Partial<Record<keyof RepositorioCompradores, unknown>>) {
  const base = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true, rifasNuevas: true });
  h.comprador = (await base.cuenta()).comprador;
  h.repo = new Proxy(base, {
    get: (objetivo, clave, receptor) => (typeof clave === 'string' && clave in cambios ? cambios[clave as keyof RepositorioCompradores] : Reflect.get(objetivo, clave, receptor)),
  });
  return base;
}
beforeEach(() => {
  h.params = {};
  h.push = vi.fn();
  window.localStorage.clear();
});
afterEach(cleanup);

describe('respaldo de un premio', () => {
  const abrir = async (respaldo: (base: RespaldoPremio) => RespaldoPremio, cambios: Partial<Record<keyof RepositorioCompradores, unknown>> = {}) => {
    const base = await preparar({});
    const deEjemplo = await base.respaldoPremio('b-0058-propuesta');
    await preparar({ respaldoPremio: vi.fn(async () => respaldo(deEjemplo)), ...cambios });
    const actual = await h.repo.boleto('b-0058-propuesta');
    const reclamo = await h.repo.reclamo('b-0058-propuesta');
    render(<RespaldoDelPremio datos={{ actual, reclamo } as DatosPremio} />);
  };
  const conValor = (valor: number) => (r: RespaldoPremio) => ({ ...r, caso: { ...(r.caso as CasoRespaldo), propuesta: { descripcion: 'Otra nevera', valor } } });

  it('solo dice «igual o mejor» si vale lo mismo o más', async () => {
    await abrir(conValor(3_300_000));
    expect(await screen.findByRole('heading', { name: 'Encontramos una igual o mejor' })).toBeTruthy();
    expect(screen.getByText('La tuya valía').parentElement?.textContent).toContain('$ 3.200.000');
    cleanup();
    await abrir(conValor(2_900_000));
    expect(await screen.findByRole('heading', { name: 'Encontramos una parecida' })).toBeTruthy();
  });

  it('la declaración que falta se sube ahí mismo', async () => {
    const subirDeclaracion = vi.fn(async () => ({}));
    let falta = true;
    await abrir((r) => ({ ...r, puedeResponder: false, puedeConfirmar: true, caso: { ...(r.caso as CasoRespaldo), estado: 'compra_aprobada', cita: { fecha: '2027-03-03', franja: 'Entre 08:00 y 12:00' }, faltaDeclaracion: falta } }), {
      subirDeclaracion: async () => {
        falta = false;
        return subirDeclaracion();
      },
    });
    expect(await screen.findByText(/Entre las 8:00 y las 12:00/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Subirla' }));
    const entrada = (await screen.findByRole('dialog')).querySelector('input[type=file]') as HTMLInputElement;
    fireEvent.change(entrada, { target: { files: [new File(['%PDF-1.4'], 'firmada.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(await within(screen.getByRole('dialog')).findByRole('button', { name: /^Subir/ }));
    await waitFor(() => expect(subirDeclaracion).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByText(/Falta tu declaración/)).toBeNull());
  });
});

describe('crear un grupo', () => {
  it('manda el enlace apagado cuando se apaga', async () => {
    const crearGrupo = vi.fn(async () => ({ id: 'CV-9' }));
    await preparar({ crearGrupo, seguidos: async () => [] });
    render(<PaginaNuevoGrupo />);
    fireEvent.change(await screen.findByLabelText('Nombre'), { target: { value: 'Moteros' } });
    fireEvent.click(screen.getByRole('switch', { name: /enlace de invitación/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Crear grupo' }));
    await waitFor(() => expect(h.push).toHaveBeenCalledWith('/mensajes/CV-9?creado=1'));
    expect(crearGrupo).toHaveBeenCalledWith('Moteros', [], expect.objectContaining({ enlace: false }));
  });
});

describe('aviso de un país', () => {
  it('se pide y se quita', async () => {
    h.params = { pais: 'MX' };
    const quitarAvisoDePais = vi.fn(async () => {});
    await preparar({ avisosDePaises: async () => [], avisarmeDePais: async () => {}, quitarAvisoDePais });
    render(<PaginaPais />);
    fireEvent.click(await screen.findByRole('button', { name: /^Avísame/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ya no me avisen' }));
    await waitFor(() => expect(quitarAvisoDePais).toHaveBeenCalledWith('MX'));
    expect(await screen.findByRole('button', { name: /^Avísame/ })).toBeTruthy();
  });
});

describe('regalo en manos de Clover', () => {
  it('no dice que se venció un plazo que sigue corriendo', async () => {
    const base = await preparar({});
    const regalo = (await base.regalos()).find((r) => r.mio) as Regalo;
    const abrir = async (arreglar: string) => {
      h.params = { regalo: regalo.id };
      await preparar({
        regalo: async () => ({
          ...regalo,
          mio: { ...regalo.mio, estado: 'en_revision', loVeClover: true, reclamo: { motivo: 'no_llego', cuando: '2026-12-01T10:00:00-05:00', arreglarHasta: arreglar }, arreglarHasta: arreglar },
        }),
      });
      render(<PaginaRegalo />);
      await screen.findByRole('heading', { name: 'Lo tomamos nosotros' });
    };
    await abrir('2099-01-01T10:00:00-05:00');
    expect(screen.queryByText(/no lo resolvió a tiempo/)).toBeNull();
    cleanup();
    await abrir('2020-01-01T10:00:00-05:00');
    expect(screen.getAllByText(/no lo resolvió a tiempo/).length).toBeGreaterThan(0);
  });
});

describe('sin rifas en venta', () => {
  it('no le echa la culpa a unos filtros que nadie puso', async () => {
    await preparar({ rifas: async () => [] });
    render(<PaginaRifas />);
    expect(await screen.findByRole('heading', { name: 'No hay rifas en venta por ahora' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quitar filtros' })).toBeNull();
  });
});
