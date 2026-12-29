import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, configure, fireEvent, render, screen, within } from '@testing-library/react';

const ruta = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: ruta.push, replace: ruta.replace, back: vi.fn() }),
  usePathname: () => '/comunidad',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

import { ErrorDatos } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import { obtenerRepositorio, ponerRepositorio, ProveedorDatos } from '@/datos/proveedor';
import { ChatUnoAUno } from '../f3/uno-a-uno';
import { Avisos } from '../f3/comunes';
import { PaginaComunidad, PaginaEnlaceGrupo, TuGente } from './comunidad';
import { FilaSolicitudes, QuierenEntrar } from './solicitudes';

configure({ asyncUtilTimeout: 10_000 });

async function abrir(nodo: React.ReactNode) {
  render(<ProveedorDatos>{nodo}</ProveedorDatos>);
  await act(async () => {});
}
beforeEach(() => {
  window.localStorage.setItem('clover-compradores-sesion', 'si');
  ruta.push.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('tu gente', () => {
  it('amigos son los dos que se siguen; a quien te sigue lo puedes seguir también', async () => {
    await abrir(<TuGente vista="amigos" />);
    expect(await screen.findByRole('button', { name: 'Escribirle a caro.g' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Seguir también a dani.rz' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Rifadores/ }));
    fireEvent.click((await screen.findAllByRole('button', { name: /^Dejar de seguir a/ }))[0] as HTMLElement);
    expect(await screen.findByText('Sus videos ya no aparecerán primero en Descubrir.')).toBeTruthy();
  });

  it('pide la lista una sola vez, cuando ya se sabe de quién es', async () => {
    const repo = crearRepositorioEjemplo({ latenciaMs: 50, sesionIniciada: true, rifasNuevas: true });
    const amigos = vi.spyOn(repo, 'amigos');
    ponerRepositorio(repo);
    await abrir(<TuGente vista="amigos" />);
    await screen.findByRole('button', { name: 'Escribirle a caro.g' });
    expect(amigos).toHaveBeenCalledTimes(1);
    ponerRepositorio(null);
  });

  it('si no se puede seguir, lo dice y deja el botón como estaba', async () => {
    await abrir(
      <>
        <TuGente vista="seguidores" />
        <Avisos />
      </>,
    );
    vi.spyOn(obtenerRepositorio(), 'seguir').mockRejectedValue(new ErrorDatos('bloqueado', 'No puedes seguir a esta persona.'));
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir también a mafe.t' }));
    expect(await screen.findByText('No puedes seguir a esta persona.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Seguir también a mafe.t' })).toBeTruthy();
  });
});

describe('comunidad', () => {
  it('pide entrar a un grupo y puede retirar la solicitud', async () => {
    await abrir(<PaginaComunidad />);
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir entrar a Viajeros del Eje' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retirar la solicitud para entrar a Viajeros del Eje' }));
    expect(await screen.findByRole('button', { name: 'Pedir entrar a Viajeros del Eje' })).toBeTruthy();
  });

  it('busca desde tres letras', async () => {
    await abrir(<PaginaComunidad />);
    const campo = await screen.findByRole('searchbox', { name: 'Busca un alias o un grupo' });
    fireEvent.change(campo, { target: { value: 'ca' } });
    expect(await screen.findByText(/Escribe al menos 3 letras/)).toBeTruthy();
    fireEvent.change(campo, { target: { value: 'caro' } });
    expect(await screen.findByRole('link', { name: /caro\.g/ })).toBeTruthy();
  });

  it('un enlace que ya no sirve lo dice; el que sirve deja pedir entrar', async () => {
    await abrir(<PaginaEnlaceGrupo codigo="NOEXISTE" />);
    expect(await screen.findByText('Este enlace ya no sirve')).toBeTruthy();
    cleanup();
    await abrir(<PaginaEnlaceGrupo codigo="C4SA9" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir entrar' }));
    expect(await screen.findByText('Ya pediste entrar. Quien administra el grupo decide.')).toBeTruthy();
  });
});

describe('solicitudes', () => {
  it('una sola lleva al mensaje; varias, a la lista', () => {
    const s = { id: 'c-1', tipo: 'comprador', nombre: 'dani.rz', vistaPrevia: 'Hola', fecha: '2026-11-30T08:12:00-05:00', noLeidos: 1, solicitud: 'recibida' } as const;
    render(<FilaSolicitudes solicitudes={[s]} />);
    expect(screen.getByRole('link').getAttribute('href')).toBe('/mensajes/c-1');
    expect(screen.getByText('dani.rz quiere escribirte')).toBeTruthy();
    cleanup();
    render(<FilaSolicitudes solicitudes={[s, { ...s, id: 'c-2', nombre: 'mafe.t' }]} />);
    expect(screen.getByRole('link').getAttribute('href')).toBe('/mensajes?ver=solicitudes');
  });

  it('hasta aceptar no hay barra de escribir', async () => {
    await abrir(<div />);
    const [conv] = await obtenerRepositorio().solicitudesMensajes();
    if (!conv) throw new Error('sin solicitud de ejemplo');
    cleanup();
    await abrir(<ChatUnoAUno conv={conv} />);
    const pie = await screen.findByRole('group', { name: 'Solicitud de dani.rz' });
    expect(screen.queryByLabelText('Escribe un mensaje')).toBeNull();
    fireEvent.click(within(pie).getByRole('button', { name: 'Aceptar' }));
    expect(await screen.findByLabelText('Escribe un mensaje')).toBeTruthy();
    expect(await obtenerRepositorio().solicitudesMensajes()).toEqual([]);
  });

  it('quien administra decide quién entra', async () => {
    const cambio = vi.fn();
    await abrir(<QuierenEntrar grupoId="g-moteros-medellin" alCambiar={cambio} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar a nico.p' }));
    await vi.waitFor(() => expect(cambio).toHaveBeenCalled());
    expect((await obtenerRepositorio().grupo('g-moteros-medellin')).miembros.map((m) => m.alias)).toContain('nico.p');
  });
});
