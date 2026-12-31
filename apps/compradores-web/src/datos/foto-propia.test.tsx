// La foto propia: si no la muestra a otros, el servidor solo la entrega con su sesión. Nunca va directa en un <img>.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';

const RUTA = '/perfiles/US-200005/foto?v=0a1b2c3d';
const repo = vi.hoisted(() => ({ descargar: vi.fn(), perfilComprador: vi.fn() }));
vi.mock('./proveedor', () => ({ useRepositorio: () => repo, obtenerRepositorio: () => repo, useSesion: () => ({ comprador: { id: 'US-200005' } }) }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({}), usePathname: () => '/perfil' }));

import { Av } from '@/locales/f3/comunes';
import { useMiFoto } from './foto-propia';

Object.assign(URL, { createObjectURL: () => 'blob:mi-foto', revokeObjectURL: () => undefined });
repo.descargar.mockResolvedValue({ nombre: 'foto', tipo: 'image/jpeg', contenido: new Blob(['x']) });
repo.perfilComprador.mockResolvedValue({ id: 'US-200005', alias: 'laura.r', iniciales: 'LR', foto: RUTA });
afterEach(() => {
  cleanup();
  repo.descargar.mockClear();
});

const fotos = () => [...document.querySelectorAll('img')].map((i) => i.getAttribute('src'));
const Barra = () => <output>{useMiFoto() ?? 'sin foto'}</output>;

describe('foto propia', () => {
  it('en su perfil se baja con la sesión y nunca se pide sin ella', async () => {
    render(<Av nombre="laura.r" tam={120} imagen={RUTA} />);
    expect(fotos()).toEqual([]);
    await waitFor(() => expect(fotos()).toEqual(['blob:mi-foto']));
    expect(repo.descargar).toHaveBeenCalledTimes(1);
    expect(repo.descargar.mock.calls[0]?.[0]).toMatch(/^\/perfiles\/US-200005\/foto\?/);
  });

  it('en la barra de arriba también', async () => {
    render(<Barra />);
    expect(await screen.findByText('blob:mi-foto')).toBeTruthy();
  });

  it('la de otra persona sigue siendo su dirección', () => {
    render(<Av nombre="uno.a" tam={40} imagen="https://api.example/perfiles/US-200039/foto?v=1" />);
    expect(fotos()[0]).toContain('https://api.example/perfiles/US-200039/foto');
    expect(repo.descargar).not.toHaveBeenCalled();
  });
});
