/** Cuenta, control, privacidad, gustos, idioma y avisos en celular (menos de 768): las pantallas de la app con los mismos datos. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({ repo: null as unknown as RepositorioCompradores, push: vi.fn(), ruta: '/perfil', consulta: '', parametros: {} as Record<string, string> }));
const LAURA = vi.hoisted(() => ({ id: 'u-laura', nombre: 'Laura', alias: 'laura.r', celular: '3000000000', correo: 'laura@ejemplo.com', intereses: ['Motos'] }));

vi.mock('next/navigation', () => {
  const router = { push: h.push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() };
  return { useRouter: () => router, useParams: () => h.parametros, useSearchParams: () => new URLSearchParams(h.consulta), usePathname: () => h.ruta };
});
vi.mock('next/link', () => ({
  default: ({ href, children, ...resto }: { href: string; children: ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/datos/proveedor', () => {
  const sesion = { comprador: LAURA, cargando: false, refrescar: async () => {}, salir: async () => {}, marcarIngreso: async () => {} };
  return {
    obtenerRepositorio: () => h.repo,
    useRepositorio: () => h.repo,
    useSesion: () => sesion,
    useHidratado: () => true,
    useExigirSesion: () => sesion,
    ensayo: false,
    ProveedorDatos: ({ children }: { children: ReactNode }) => children,
  };
});

import PaginaAvisos from '@/app/avisos/page';
import PaginaPrivacidad from '@/app/perfil/privacidad/page';
import { ProveedorControl } from '@/datos/control';
import { TuControlPagina } from '../control/control';
import { LoQueTeGusta } from '../cuenta2026/gustos';
import { PaginaIdiomaPais, PaginaPais } from '../cuenta2026/region';
import { enOrden } from '../f3/intereses';
import { motivoParaNoEliminar } from './cuenta';
import { iconoDeFrase } from './gustos';

configure({ asyncUtilTimeout: 10_000 });

beforeEach(() => {
  window.localStorage.clear();
  h.push.mockClear();
  h.ruta = '/perfil';
  h.consulta = '';
  h.parametros = {};
  h.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true, rifasNuevas: true });
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: media === '(max-width: 767px)', addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Privacidad', () => {
  it('tiene «Grupos» y «Rifas en las que voy», y los guarda', async () => {
    const guardar = vi.spyOn(h.repo, 'guardarPrivacidad');
    render(<PaginaPrivacidad />);
    const boton = await screen.findByRole('button', { name: 'Guardar' });
    expect(boton).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('switch', { name: 'Grupos' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Rifas en las que voy' }));
    fireEvent.click(boton);
    await waitFor(() => expect(guardar).toHaveBeenCalledWith(expect.objectContaining({ mostrarGrupos: true, mostrarRifas: true })));
  });

  it('con cambios, volver pregunta antes de salir', async () => {
    render(<PaginaPrivacidad />);
    fireEvent.click(await screen.findByRole('radio', { name: /^Nadie/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Salir sin guardar?' });
    expect(h.push).not.toHaveBeenCalled();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Salir sin guardar' }));
    await waitFor(() => expect(h.push).toHaveBeenCalledWith('/perfil'));
  });
});

describe('Lo que te gusta', () => {
  it('«Agregar otra» abre la rejilla y solo guarda con cambios', async () => {
    const { unmount } = render(<LoQueTeGusta />);
    expect((await screen.findByRole('link', { name: 'Agregar otra' })).getAttribute('href')).toBe('/perfil/intereses?elegir=si');
    unmount();
    h.consulta = 'elegir=si';
    const guardar = vi.spyOn(h.repo, 'guardarIntereses');
    render(<LoQueTeGusta />);
    const boton = screen.getByRole('button', { name: 'Guardar' });
    expect(boton).toHaveProperty('disabled', true);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Viajes' }));
    expect(screen.getByText('2 elegidos')).toBeTruthy();
    fireEvent.click(boton);
    await waitFor(() => expect(guardar).toHaveBeenCalledWith(['Motos', 'Viajes']));
  });

  it('las losas van en el orden de la app y lo nuevo al final', () => {
    expect(enOrden([{ nombre: 'Algo nuevo' }, { nombre: 'Viajes' }, { nombre: 'Motos' }]).map((g) => g.nombre)).toEqual(['Motos', 'Viajes', 'Algo nuevo']);
  });

  it('el ícono sale de lo que dice la frase', () => {
    expect([iconoDeFrase('Tus mensajes privados'), iconoDeFrase('Lo que guardas y compartes'), iconoDeFrase('Otra cosa')]).toEqual(['mensajes', 'guardar', 'info']);
  });
});

describe('Avisos', () => {
  it('marcar todos quita los puntos', async () => {
    render(<PaginaAvisos />);
    const boton = await screen.findByRole('button', { name: 'Marcar todos como leídos' });
    expect(screen.getAllByText('Sin leer').length).toBeGreaterThan(1);
    fireEvent.click(boton);
    // Queda solo el filtro.
    await waitFor(() => expect(screen.getAllByText('Sin leer')).toHaveLength(1));
  });
});

describe('Idioma y país', () => {
  it('un país sin abrir lleva a su página, y allá se pide el aviso', async () => {
    h.ruta = '/perfil/idioma';
    h.consulta = 'cambiar=pais';
    const { unmount } = render(<PaginaIdiomaPais />);
    fireEvent.click(await within(screen.getByRole('dialog')).findByRole('button', { name: /^México/ }));
    expect(h.push).toHaveBeenCalledWith('/pais/MX');
    unmount();
    h.ruta = '/pais/MX';
    h.consulta = '';
    h.parametros = { pais: 'MX' };
    const pedir = vi.spyOn(h.repo, 'avisarmeDePais');
    render(<PaginaPais />);
    fireEvent.click(await screen.findByRole('button', { name: 'Avísame cuando abran' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Listo, te avisamos' })).toBeTruthy();
    expect(pedir).toHaveBeenCalledWith('MX');
  });
});

describe('Cuenta y control', () => {
  it('sin límite se ve lo gastado y el botón de ponerlo, con un solo título de página', async () => {
    h.ruta = '/perfil/control';
    h.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true, control: 'gasto' });
    render(
      <ProveedorControl>
        <TuControlPagina />
      </ProveedorControl>,
    );
    expect(await screen.findByRole('link', { name: 'Poner un límite' })).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('no deja eliminar la cuenta con boletos en juego', () => {
    const motivo = (boletos: string[]) => motivoParaNoEliminar({ boletos: boletos.map((estado) => ({ boleto: { estado } })), premios: [] } as unknown as Parameters<typeof motivoParaNoEliminar>[0]);
    expect(motivo(['no_ganador'])).toBeNull();
    expect(motivo(['en_venta', 'sorteo_pendiente'])).toMatch(/^Tienes 2 boletos con sorteo pendiente\./);
  });
});
