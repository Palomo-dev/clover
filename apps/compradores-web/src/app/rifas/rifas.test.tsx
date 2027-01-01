import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const ruta = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), params: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: ruta.push, replace: ruta.replace, back: vi.fn() }),
  usePathname: () => '/rifas',
  useSearchParams: () => new URLSearchParams(ruta.params),
}));

import { NADA_HALLADO } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import { ProveedorDatos, ponerRepositorio } from '@/datos/proveedor';
import PaginaRifas from './page';

// Todo el catálogo se pinta de una vez: con el computador ocupado, la primera carga pasa del segundo por defecto.
configure({ asyncUtilTimeout: 10_000 });

const abrir = async (params = '') => {
  ruta.params = params;
  render(
    <ProveedorDatos>
      <PaginaRifas />
    </ProveedorDatos>,
  );
};
const filtros = () => within(screen.getByRole('complementary', { name: 'Filtros' }));

beforeEach(() => {
  ruta.push.mockClear();
  ruta.replace.mockClear();
  window.localStorage.setItem('clover-compradores-sesion', 'no');
});
afterEach(cleanup);

describe('C1 · Rifas', () => {
  it('muestra las rifas y cada filtro va a la dirección', async () => {
    await abrir();
    await screen.findAllByRole('link', { name: /Moto Yamaha/ });
    fireEvent.click(filtros().getByRole('checkbox', { name: '$ 50.000 a $ 100.000' }));
    expect(ruta.replace).toHaveBeenLastCalledWith('/rifas?precio=50-100', { scroll: false });
    fireEvent.click(await filtros().findByRole('button', { name: 'Motos' }));
    expect(ruta.replace.mock.lastCall?.[0]).toMatch(/^\/rifas\?grupo=/);
  });

  it('un filtro puesto se ve marcado y se quita sin perder los demás', async () => {
    await abrir('precio=50-100&fecha=3-meses&q=yamaha');
    await screen.findByRole('link', { name: /Moto Yamaha/ });
    expect(filtros().getByRole<HTMLInputElement>('checkbox', { name: 'Próximos 3 meses' }).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar $ 50.000 a $ 100.000' }));
    expect(ruta.replace).toHaveBeenLastCalledWith('/rifas?fecha=3-meses&q=yamaha', { scroll: false });
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    expect(ruta.replace).toHaveBeenLastCalledWith('/rifas?q=yamaha', { scroll: false });
  });

  it('sin cuenta, guardar queda en este navegador y sigue ahí al volver', async () => {
    window.localStorage.removeItem('clover-compradores-invitado');
    await abrir();
    fireEvent.click(await screen.findByRole('button', { name: /^Guardar Moto Yamaha/ }));
    expect(await screen.findByRole('button', { name: /Moto Yamaha/, pressed: true })).toBeTruthy();
    expect(ruta.push).not.toHaveBeenCalled();
    await waitFor(() => expect(window.localStorage.getItem('clover-compradores-invitado')).toContain('moto-yamaha-mt03'));
    cleanup();
    await abrir();
    expect(await screen.findByRole('button', { name: /Moto Yamaha/, pressed: true })).toBeTruthy();
    window.localStorage.removeItem('clover-compradores-invitado');
  });

  it('una búsqueda sin nada igual dice que no lo hay, muestra otras y ofrece el Asistente', async () => {
    await abrir('q=helicoptero');
    expect(await screen.findByText('No encontramos ese premio. Mientras tanto, mira lo que se está rifando.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: '«helicoptero»' })).toBeTruthy();
    const otras = screen.getByRole('heading', { level: 2, name: 'Otras rifas' }).nextElementSibling as HTMLElement;
    expect(within(otras).getAllByRole('listitem').length).toBe(3);
    expect(screen.getByRole('link', { name: 'Preguntarle' }).getAttribute('href')).toContain('asistente');
  });

  it('si no hay ni una rifa para mostrar, ofrece ver todas y el Asistente', async () => {
    const repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false });
    vi.spyOn(repo, 'rifas').mockResolvedValue([]);
    vi.spyOn(repo, 'buscar').mockResolvedValue(NADA_HALLADO);
    ponerRepositorio(repo);
    await abrir('q=helicoptero');
    expect(await screen.findByRole('heading', { level: 1, name: 'Nada con ese nombre' })).toBeTruthy();
    ponerRepositorio(null);
    fireEvent.click(screen.getByRole('button', { name: 'Ver todas las rifas' }));
    expect(ruta.push).toHaveBeenCalledWith('/rifas');
  });
});
