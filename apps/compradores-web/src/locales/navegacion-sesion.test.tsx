// Aparte de navegacion.test.tsx: el repositorio de ejemplo es uno por archivo y nace con la sesión puesta o sin ella.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, configure, fireEvent, render, screen } from '@testing-library/react';

const ruta = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: ruta.push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/rifas',
  useSearchParams: () => new URLSearchParams(),
}));

import { ProveedorDatos } from '@/datos/proveedor';
import { NavSuperior } from './navegacion';

configure({ asyncUtilTimeout: 10_000 });

async function conProveedor(nodo: React.ReactNode) {
  const r = render(<ProveedorDatos>{nodo}</ProveedorDatos>);
  await act(async () => {});
  return r;
}
afterEach(cleanup);

describe('con sesión', () => {
  beforeEach(() => window.localStorage.setItem('clover-compradores-sesion', 'si'));

  it('el menú de perfil lleva a todo lo de la cuenta y cierra la sesión', async () => {
    await conProveedor(<NavSuperior />);
    fireEvent.click(await screen.findByRole('button', { name: /^Perfil de / }));
    const href = (n: string | RegExp) => screen.getByRole('link', { name: n }).getAttribute('href');
    expect(['Mi perfil', 'Tus regalos', 'Lo que te gusta', 'Privacidad', /^Idioma y país/, 'Cuenta y soporte'].map(href)).toEqual([
      '/perfil',
      '/perfil/regalos',
      '/perfil/intereses',
      '/perfil/privacidad',
      '/perfil/idioma',
      '/perfil/cuenta',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await vi.waitFor(() => expect(ruta.push).toHaveBeenCalledWith('/descubrir'));
    expect(screen.queryByRole('link', { name: 'Mi perfil' })).toBeNull();
  });
});
