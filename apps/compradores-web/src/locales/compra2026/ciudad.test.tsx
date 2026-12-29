/** Al entrar no se pregunta nada: el idioma es el del navegador y la ciudad se busca sola. */
import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Municipio } from '@clover/datos-compradores';

const h = vi.hoisted(() => ({ repo: {} as Record<string, unknown>, comprador: null as unknown, replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: h.replace }), usePathname: () => '/' }));
vi.mock('@/datos/proveedor', () => ({
  obtenerRepositorio: () => h.repo,
  useRepositorio: () => h.repo,
  useSesion: () => ({ comprador: h.comprador, cargando: false }),
}));

import Inicio from '@/app/page';
import { idiomaActual } from '@/idiomas';
import { ciudadDe, olvidarCiudad, useLugar } from './ciudad';

const CALI: Municipio = { codigoDane: '76001', nombre: 'Santiago de Cali', departamento: 'Valle del Cauca' };
const PASTO: Municipio = { codigoDane: '52001', nombre: 'Pasto', departamento: 'Nariño' };
const pedir = vi.fn();

function navegador(permiso: string) {
  Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query: async () => ({ state: permiso }) } });
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: pedir } });
}

beforeEach(() => {
  window.localStorage.clear();
  olvidarCiudad();
  pedir.mockReset().mockImplementation((ok: (p: unknown) => void) => ok({ coords: { latitude: 1.2, longitude: -77.2, accuracy: 20 } }));
  h.comprador = null;
  h.repo = { municipioCercano: vi.fn(async () => CALI), municipioPorUbicacion: vi.fn(async () => PASTO), lugarCatalogo: vi.fn(async () => ({ lugar: {} })) };
});
afterEach(cleanup);

describe('la entrada', () => {
  it('va derecho a Descubrir, también la primera vez', () => {
    render(<Inicio />);
    expect(h.replace).toHaveBeenCalledWith('/descubrir');
  });

  it('habla el idioma del navegador y respeta el que se elija', () => {
    const idiomas = vi.spyOn(navigator, 'languages', 'get');
    expect([['pt-BR'], ['en-US', 'es'], ['fr-FR', 'es-CO'], ['fr-FR']].map((x) => (idiomas.mockReturnValue(x), idiomaActual()))).toEqual(['pt', 'en', 'es', 'es']);
    idiomas.mockRestore();
  });
});

describe('la ciudad se busca sola', () => {
  it('sin permiso usa la de la conexión y el navegador no pregunta', async () => {
    navegador('prompt');
    const { result } = renderHook(() => useLugar());
    expect(result.current.listo).toBe(false);
    await waitFor(() => expect(result.current.ciudad?.nombre).toBe('Cali'));
    expect([result.current.listo, result.current.ciudad?.origen, result.current.paraBuscar?.municipio]).toEqual([true, 'conexion', '76001']);
    expect(pedir).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('clover-lugar')).toBeNull();
  });

  it('con el permiso ya dado usa la ubicación de verdad', async () => {
    navegador('granted');
    const { result } = renderHook(() => useLugar());
    await waitFor(() => expect(result.current.ciudad).toMatchObject({ nombre: 'Pasto', origen: 'dispositivo' }));
    expect(h.repo.municipioCercano).not.toHaveBeenCalled();
  });

  it('si no se sabe, queda lista sin ciudad', async () => {
    navegador('denied');
    h.repo.municipioCercano = vi.fn(async () => Promise.reject(new Error('sin conexión')));
    const { result } = renderHook(() => useLugar());
    await waitFor(() => expect(result.current.listo).toBe(true));
    expect([result.current.ciudad, result.current.paraBuscar]).toEqual([null, null]);
  });

  it('manda la elegida; confirmar la aproximada la vuelve suya', async () => {
    navegador('prompt');
    const { result } = renderHook(() => useLugar());
    await waitFor(() => expect(result.current.ciudad?.nombre).toBe('Cali'));
    act(() => result.current.elegir(ciudadDe(CALI)));
    expect([result.current.ciudad?.origen, result.current.cambio]).toEqual(['elegida', null]);
    act(() => result.current.elegir(ciudadDe(PASTO)));
    expect(result.current.paraBuscar?.nombre).toBe('Pasto');
  });

  it('con ciudad en el registro no busca nada y el servidor ya la sabe', async () => {
    navegador('granted');
    h.comprador = { id: 'u-1' };
    h.repo.lugarCatalogo = vi.fn(async () => ({ lugar: { municipio: '76001', municipioNombre: 'Cali', departamentoNombre: 'Valle del Cauca' } }));
    const { result } = renderHook(() => useLugar());
    await waitFor(() => expect(result.current.ciudad?.origen).toBe('registro'));
    expect(result.current.paraBuscar).toBeNull();
    expect(pedir).not.toHaveBeenCalled();
  });
});
