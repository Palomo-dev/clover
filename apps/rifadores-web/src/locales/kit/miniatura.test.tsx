/** La portada del premio: la foto que subió el rifador; el dibujo de la categoría solo si no hay. */
import { cleanup, render, waitFor } from '@testing-library/react';
import { crearRepositorioEjemplo, type RepositorioRifadores } from '@clover/datos-rifadores';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { olvidarFotos } from '@/datos/fotos';
import { ProveedorDatos } from '@/datos/proveedor';
import { MiniaturaPremio, PortadaPremio } from './miniatura';

const MOTO = { categoria: 'Motos', fotosRef: ['ARC-1', 'ARC-2'] };
function montar(leerFotoPremio: RepositorioRifadores['leerFotoPremio'], premio: { categoria: string; fotosRef?: string[] } = MOTO) {
  const repo = { ...crearRepositorioEjemplo(), leerFotoPremio } as RepositorioRifadores;
  return render(
    <ProveedorDatos repo={repo}>
      <MiniaturaPremio premio={premio} />
      <MiniaturaPremio premio={premio} />
      <PortadaPremio premio={premio} />
    </ProveedorDatos>,
  ).container;
}

beforeEach(() => {
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:foto-${++n}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  olvidarFotos();
});

describe('la foto del premio', () => {
  it('se ve en chico y en grande, y cada tamaño se pide una sola vez', async () => {
    const leer = vi.fn(() => Promise.resolve(new Blob(['x'])));
    const caja = montar(leer);
    expect(caja.querySelectorAll('svg')).toHaveLength(0);
    await waitFor(() => expect(caja.querySelectorAll('img')).toHaveLength(3));
    expect(leer.mock.calls).toEqual([
      ['ARC-1', 320],
      ['ARC-1', 800],
    ]);
  });

  it('sin fotos, o si no llegan, queda el dibujo', async () => {
    const leer = vi.fn(() => Promise.reject(new Error('sin red')));
    const sin = montar(leer, { categoria: 'Motos' });
    expect(leer).not.toHaveBeenCalled();
    expect(sin.querySelectorAll('.rw-mini svg')).toHaveLength(2);
    cleanup();
    const falla = montar(leer);
    await waitFor(() => expect(falla.querySelectorAll('.rw-mini svg')).toHaveLength(2));
    expect(falla.querySelector('img')).toBeNull();
  });

  it('al cerrar sesión no queda ninguna en la página', async () => {
    const caja = montar(() => Promise.resolve(new Blob(['x'])));
    await waitFor(() => expect(caja.querySelectorAll('img')).toHaveLength(3));
    olvidarFotos();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
  });
});
