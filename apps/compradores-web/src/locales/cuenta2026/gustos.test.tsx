/** «Lo que te gusta»: los detalles de cada categoría y los tipos de video que más ve se quitan de a uno. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, configure, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/perfil/intereses',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

import type { Gustos } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import { ProveedorDatos, obtenerRepositorio, ponerRepositorio } from '@/datos/proveedor';
import { LoQueTeGusta } from './gustos';

configure({ asyncUtilTimeout: 10_000 });

beforeEach(() => {
  window.localStorage.setItem('clover-compradores-sesion', 'si');
  ponerRepositorio(crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true, rifasNuevas: true }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  ponerRepositorio(null);
});

async function abrir() {
  render(
    <ProveedorDatos>
      <LoQueTeGusta />
    </ProveedorDatos>,
  );
  await act(async () => {});
  await screen.findByRole('group', { name: 'Tus gustos' });
}

describe('detalles de lo que te gusta', () => {
  it('salen debajo de su categoría y se quitan de a uno', async () => {
    await abrir();
    const motos = screen.getByRole('list', { name: 'Lo que más ves de Motos' });
    expect(within(motos).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Quitar Moto deportiva', 'Quitar Yamaha']);
    const quitar = vi.spyOn(obtenerRepositorio(), 'quitarDetalleGusto');
    fireEvent.click(within(motos).getByRole('button', { name: 'Quitar Yamaha' }));
    expect(await screen.findByText('Listo. Quitamos Yamaha.')).toBeTruthy();
    expect(quitar).toHaveBeenCalledWith('marca', 'yamaha');
    expect(screen.queryByRole('button', { name: 'Quitar Yamaha' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Quitar Moto deportiva' })).toBeTruthy();
  });

  it('«Videos que más ves» se quita igual y la sección se va con el último', async () => {
    await abrir();
    const seccion = screen.getByRole('region', { name: 'Videos que más ves' });
    fireEvent.click(within(seccion).getByRole('button', { name: 'Quitar Una persona explica' }));
    await screen.findByText('Listo. Quitamos Una persona explica.');
    expect(screen.queryByRole('region', { name: 'Videos que más ves' })).toBeNull();
  });

  it('«Para qué te gustan» dice de dónde sale y se quita de a uno', async () => {
    await abrir();
    const seccion = screen.getByRole('region', { name: 'Para qué te gustan' });
    expect(within(seccion).getByText(/Por lo que se dice en los videos/)).toBeTruthy();
    const quitar = vi.spyOn(obtenerRepositorio(), 'quitarDetalleGusto');
    fireEvent.click(within(seccion).getByRole('button', { name: 'Quitar Para la casa' }));
    await screen.findByText('Listo. Quitamos Para la casa.');
    expect(quitar).toHaveBeenCalledWith('tema', 'casa');
    expect(within(seccion).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Quitar Para trabajar', 'Quitar Para viajar y pasear']);
  });

  it('sin detalles no aparece nada nuevo', async () => {
    const repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
    const g = await repo.gustos();
    const sin: Gustos = { ...g, contenidos: [], temas: [], categorias: g.categorias.map((c) => ({ ...c, detalles: [] })) };
    ponerRepositorio({ ...repo, gustos: async () => sin });
    await abrir();
    expect(screen.queryByRole('list', { name: /^Lo que más ves de/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Videos que más ves' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Para qué te gustan' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Quitar / })).toBeNull();
  });
});
