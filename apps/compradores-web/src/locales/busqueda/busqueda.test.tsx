import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ErrorDatos, type RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const ruta = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), params: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: ruta.push, replace: ruta.replace, back: vi.fn() }),
  usePathname: () => '/rifas',
  useSearchParams: () => new URLSearchParams(ruta.params),
}));

import { ProveedorDatos, ponerRepositorio } from '@/datos/proveedor';
import PaginaRifas from '@/app/rifas/page';
import { BuscadorVivo } from './buscador';

configure({ asyncUtilTimeout: 10_000 });

const RECIENTES = 'clover-compradores-busquedas';
let repo: RepositorioCompradores;
const alBuscar = vi.fn();
const alBorrar = vi.fn();

const montar = async (q = '') => {
  const r = render(
    <ProveedorDatos>
      <BuscadorVivo q={q} alBuscar={alBuscar} alBorrar={alBorrar} />
      <a href="/otra">Otra cosa</a>
    </ProveedorDatos>,
  );
  await act(async () => {});
  return r;
};
const caja = () => screen.getByRole<HTMLInputElement>('searchbox');
const escribir = (q: string) => {
  act(() => caja().focus());
  fireEvent.change(caja(), { target: { value: q } });
};
const panel = () => screen.queryByRole('region', { name: 'Resultados' });

beforeEach(() => {
  [ruta.push, ruta.replace, alBuscar, alBorrar].forEach((f) => f.mockClear());
  ruta.params = '';
  window.localStorage.clear();
  window.localStorage.setItem('clover-compradores-sesion', 'no');
  repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false });
  ponerRepositorio(repo);
});
afterEach(() => {
  cleanup();
  ponerRepositorio(null);
});

describe('la caja del buscador', () => {
  it('al tocarla dice qué se puede buscar y, si ya buscó, lo recuerda solo en este navegador', async () => {
    window.localStorage.setItem(RECIENTES, JSON.stringify(['lavadora', 'iphone']));
    await montar();
    expect(panel()).toBeNull();
    act(() => caja().focus());
    expect(screen.getByText('Lotería de Medellín')).toBeTruthy();
    expect(screen.getByText('Lo que buscas se guarda solo en este navegador.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar lavadora' }));
    expect(window.localStorage.getItem(RECIENTES)).toBe('["iphone"]');
    fireEvent.click(screen.getByRole('button', { name: 'Borrar todo' }));
    expect(screen.queryByText('Lo que buscaste')).toBeNull();
    expect(panel()).toBeTruthy();
  });

  it('mientras se escribe pide una sola vez y muestra rifadores y rifas con lo buscado resaltado', async () => {
    const buscar = vi.spyOn(repo, 'buscar');
    ponerRepositorio(repo);
    await montar();
    escribir('mo');
    escribir('mot');
    escribir('motos');
    await screen.findByRole('link', { name: /Ver todo lo de «motos»/ });
    const rifas = screen.getByRole('heading', { name: 'Rifas' }).closest('section') as HTMLElement;
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: 'Rifadores' })).toBeTruthy();
    expect(document.querySelectorAll('mark').length).toBeGreaterThan(0);
    const enlace = within(rifas).getAllByRole('link')[0] as HTMLElement;
    expect(enlace.getAttribute('href')).toMatch(/^\/rifas\//);
    expect(screen.getByRole('link', { name: /Ver todo lo de «motos»/ }).getAttribute('href')).toBe('/rifas?q=motos');
    fireEvent.click(enlace);
    expect(window.localStorage.getItem(RECIENTES)).toBe('["motos"]');
    expect(panel()).toBeNull();
  });

  it('con Enter va a los resultados, lo recuerda y se cierra', async () => {
    await montar();
    escribir(' yamaha ');
    fireEvent.submit(caja());
    expect(alBuscar).toHaveBeenCalledWith('yamaha');
    expect(window.localStorage.getItem(RECIENTES)).toBe('["yamaha"]');
    expect(panel()).toBeNull();
  });

  it('se maneja con el teclado: flechas para bajar, Escape cierra y deja lo escrito', async () => {
    await montar();
    escribir('motos');
    await screen.findByRole('link', { name: /Ver todo lo de/ });
    fireEvent.keyDown(caja(), { key: 'ArrowDown' });
    expect(panel()?.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(caja());
    fireEvent.keyDown(caja(), { key: 'Escape' });
    expect(panel()).toBeNull();
    expect(caja().value).toBe('motos');
    fireEvent.click(caja());
    expect(panel()).toBeTruthy();
    act(() => screen.getByText('Otra cosa').focus());
    expect(panel()).toBeNull();
  });

  it('la «×» borra también con el panel cerrado: quedan las sugerencias, no lo de antes', async () => {
    const buscar = vi.spyOn(repo, 'buscar');
    ponerRepositorio(repo);
    await montar('motos');
    fireEvent.click(screen.getByRole('button', { name: 'Borrar la búsqueda' }));
    expect(alBorrar).toHaveBeenCalledTimes(1);
    expect(screen.getByText('También puedes buscar por')).toBeTruthy();
    await act(() => new Promise((r) => setTimeout(r, 400)));
    expect(buscar).not.toHaveBeenCalled();
    expect(screen.getByText('También puedes buscar por')).toBeTruthy();
  });

  it('con una letra mal muestra lo corregido y deja buscar tal como está', async () => {
    const buscar = vi.spyOn(repo, 'buscar');
    ponerRepositorio(repo);
    await montar();
    escribir('yamaja');
    expect(await screen.findByText('yamaha', { selector: 'b' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Buscar «yamaja» tal como está' }));
    expect(await screen.findByRole('heading', { name: 'No encontramos «yamaja»' })).toBeTruthy();
    expect(buscar.mock.lastCall?.[1]).toMatchObject({ exacto: true });
  });

  it('sin conexión busca en lo último que cargó y lo dice; si falla, se puede repetir', async () => {
    vi.spyOn(repo, 'buscar').mockRejectedValueOnce(new ErrorDatos('sin_conexion')).mockRejectedValueOnce(new Error('500'));
    ponerRepositorio(repo);
    await montar();
    escribir('yamaha');
    expect(await screen.findByText('Sin conexión.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Yamaha/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Volver a intentar' }));
    expect(await screen.findByRole('heading', { name: 'No pudimos buscar' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Volver a intentar' }));
    expect(await screen.findByRole('link', { name: /Ver todo lo de «yamaha»/ })).toBeTruthy();
  });
});

describe('la página de resultados', () => {
  const abrir = async (params: string) => {
    ruta.params = params;
    render(
      <ProveedorDatos>
        <PaginaRifas />
      </ProveedorDatos>,
    );
    await act(async () => {});
  };

  it('muestra los rifadores hallados, para seguirlos, y las rifas', async () => {
    const seguir = vi.spyOn(repo, 'seguir');
    ponerRepositorio(repo);
    await abrir('q=motos');
    expect(await screen.findByRole('heading', { level: 2, name: 'Rifadores' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Rifas' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: '«motos»' })).toBeTruthy();
    const boton = screen.getAllByRole('button', { name: /^Seguir, / })[0] as HTMLElement;
    fireEvent.click(boton);
    await waitFor(() => expect(boton.getAttribute('aria-pressed')).toBe('true'));
    expect(seguir).toHaveBeenCalledTimes(1);
  });

  it('si no se guarda lo de seguir, vuelve como estaba y lo dice', async () => {
    vi.spyOn(repo, 'seguir').mockRejectedValue(new Error('500'));
    ponerRepositorio(repo);
    await abrir('q=motos');
    const boton = (await screen.findAllByRole('button', { name: /^Seguir, / }))[0] as HTMLElement;
    fireEvent.click(boton);
    expect(await screen.findByText('No pudimos guardar el cambio. Inténtalo de nuevo.')).toBeTruthy();
    expect(boton.getAttribute('aria-pressed')).toBe('false');
  });

  it('con una letra mal busca lo corregido y ofrece buscar tal como está', async () => {
    await abrir('q=yamaja');
    expect(await screen.findByRole('heading', { level: 1, name: '«yamaha»' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Buscar «yamaja» tal como está' }).getAttribute('href')).toBe('/rifas?q=yamaja&tal=1');
    expect(screen.getByRole('link', { name: /Moto Yamaha/ })).toBeTruthy();
  });

  it('con filtros puestos quedan solo las rifas', async () => {
    await abrir('q=motos&precio=50-100');
    await screen.findByRole('link', { name: /Moto Yamaha/ });
    expect(screen.queryByRole('heading', { level: 2, name: 'Rifadores' })).toBeNull();
  });

  it('sin conexión muestra lo último que cargó', async () => {
    vi.spyOn(repo, 'rifas').mockRejectedValue(new ErrorDatos('sin_conexion'));
    ponerRepositorio(repo);
    await abrir('q=yamaha');
    expect(await screen.findByText('Sin conexión.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Yamaha/ })).toBeTruthy();
  });
});
