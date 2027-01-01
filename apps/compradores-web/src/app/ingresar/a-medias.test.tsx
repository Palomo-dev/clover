/** Quien confirmó su código y salió sin dar sus datos todavía no tiene cuenta: ni avatar ni perfil «Sin nombre». */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Comprador, RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const ruta = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), params: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ruta,
  usePathname: () => '/ingresar',
  useSearchParams: () => new URLSearchParams(ruta.params),
}));

import { ponerRepositorio, ProveedorDatos } from '@/datos/proveedor';
import { CabeceraCelular, NavSuperior } from '@/locales/navegacion';
import PaginaPerfil from '../perfil/page';
import PaginaIngresar from './page';

const A_MEDIAS: Comprador = {
  id: 'c-1', nombre: '', apellido: '', alias: 'Sin nombre', ciudad: '', correo: '', celular: '300 555 0101', documentoTerminaEn: '',
  intereses: [], siguiendo: [], mayorDeEdad: false, porCompletar: true,
};
let actual: Comprador | null;
let registrar: ReturnType<typeof vi.fn<RepositorioCompradores['registrar']>>;

async function abrir(nodo: React.ReactNode) {
  const r = render(<ProveedorDatos>{nodo}</ProveedorDatos>);
  await act(async () => {});
  return r;
}

beforeEach(() => {
  actual = A_MEDIAS;
  ruta.params = 'volver=%2Fperfil';
  ruta.replace.mockClear();
  registrar = vi.fn<RepositorioCompradores['registrar']>(async (d) => (actual = { ...A_MEDIAS, nombre: d.nombre, apellido: d.apellido, alias: 'Ana P.', porCompletar: undefined } as Comprador));
  ponerRepositorio({ ...crearRepositorioEjemplo({ sesionIniciada: false }), sesion: async () => actual, registrar });
});
afterEach(() => {
  cleanup();
  ponerRepositorio(null);
});

describe('registro a medias', () => {
  it('la cabecera ofrece ingresar, sin avatar ni campana', async () => {
    await abrir(<><CabeceraCelular /><NavSuperior /></>);
    expect(screen.getAllByRole('link', { name: 'Ingresar' })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Perfil de / })).toBeNull();
    expect(screen.queryByText('Sin nombre')).toBeNull();
  });

  it('«Perfil» lleva a ingresar', async () => {
    await abrir(<PaginaPerfil />);
    await waitFor(() => expect(ruta.replace).toHaveBeenCalledWith(expect.stringContaining('/ingresar?volver=%2Fperfil')));
    expect(screen.queryByText('Sin nombre')).toBeNull();
  });

  it('retoma en sus datos con el celular que ya confirmó, crea la cuenta y sigue', async () => {
    await abrir(<PaginaIngresar />);
    expect(await screen.findByRole('heading', { name: 'Crea tu cuenta' })).toBeTruthy();
    expect(screen.getByText(/300 555 0101/)).toBeTruthy();
    expect(ruta.replace).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Nombres'), { target: { value: 'Ana' } });
    fireEvent.change(screen.getByLabelText('Apellidos'), { target: { value: 'Prueba' } });
    fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '1000000001' } });
    for (const c of screen.getAllByRole('checkbox')) fireEvent.click(c);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ contacto: '3005550101', nombre: 'Ana' })));
    await waitFor(() => expect(ruta.replace).toHaveBeenCalled());
  });

  it('lee los textos legales sin tener cuenta y sin perder el formulario', async () => {
    const descargar = vi.fn(async () => Promise.reject(new Error('sin red')));
    ponerRepositorio({ ...crearRepositorioEjemplo({ sesionIniciada: false }), modo: 'api', sesion: async () => actual, descargar });
    await abrir(<PaginaIngresar />);
    const terminos = await screen.findByRole('link', { name: 'Términos y condiciones' });
    // `/perfil/cuenta` pide cuenta y devolvía a este mismo formulario.
    expect(terminos.getAttribute('href')).toBe('/perfil/cuenta/terminos');
    expect(terminos.getAttribute('target')).toBe('_blank');
    fireEvent.click(screen.getByRole('link', { name: 'Política de datos' }));
    await waitFor(() => expect(descargar).toHaveBeenCalledWith('/legales/politica-datos.pdf'));
    for (const c of screen.getAllByRole('checkbox')) expect((c as HTMLInputElement).checked).toBe(false);
  });

  it('puede entrar con otro número', async () => {
    await abrir(<PaginaIngresar />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar número' }));
    expect(screen.getByRole('heading', { name: 'Ingresa o crea tu cuenta' })).toBeTruthy();
  });
});
