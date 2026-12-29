/** «Tu control» con los datos de ejemplo: límites, pausa, autoexclusión, y lo que cambia en el resto de la web. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo, type EscenaControl } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({ repo: null as unknown as RepositorioCompradores, push: vi.fn(), replace: vi.fn(), ruta: '/perfil/control', consulta: '', parametros: {} as Record<string, string> }));
const LAURA = vi.hoisted(() => ({ id: 'u-laura', nombre: 'Laura', alias: 'laura.r', celular: '3000000000', correo: 'laura@ejemplo.com' }));

vi.mock('next/navigation', () => {
  const router = { push: h.push, replace: h.replace, back: vi.fn(), prefetch: vi.fn() };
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

import { ProveedorControl } from '@/datos/control';
import { TuControlPagina } from './control';
import { Autoexclusion } from './autoexclusion';
import { AyudaPublica } from './ayuda';
import { CompraCerca, ConRifas, DialogoFreno, SinComprar } from './en-compra';

const poner = (escena: EscenaControl) => {
  h.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true, control: escena });
};
const ver = (nodo: ReactNode) => render(<ProveedorControl>{nodo}</ProveedorControl>);

beforeEach(() => {
  window.localStorage.clear();
  h.push.mockClear();
  h.replace.mockClear();
  h.ruta = '/perfil/control';
  h.consulta = '';
  h.parametros = {};
});
afterEach(cleanup);

describe('Límites', () => {
  it('nadie empieza con un límite: se muestra lo gastado y ningún valor viene marcado', async () => {
    poner('gasto');
    h.consulta = 'abrir=limite';
    ver(<TuControlPagina />);
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByRole('textbox')).toHaveProperty('value', expect.stringMatching(/^\$?\s?0?$/));
    expect(within(dialogo).getByRole('button', { name: 'Continuar' })).toHaveProperty('disabled', true);
    expect(within(dialogo).getByRole('button', { name: /1\.000\.000/ })).toBeTruthy();
  });

  it('un límite se revisa antes de ponerlo y rige de una vez', async () => {
    poner('gasto');
    h.consulta = 'abrir=limite';
    const guardar = vi.spyOn(h.repo, 'ponerLimite');
    ver(<TuControlPagina />);
    const dialogo = await screen.findByRole('dialog');
    fireEvent.click(within(dialogo).getByRole('button', { name: /^\$\s300\.000$/ }));
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Continuar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Poner este límite' }));
    await waitFor(() => expect(guardar).toHaveBeenCalledWith('semana', 300_000));
  });

  it('en otro país los valores salen en su moneda', async () => {
    poner('us');
    h.consulta = 'abrir=limite&periodo=dia';
    ver(<TuControlPagina />);
    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getAllByText(/USD/).length).toBeGreaterThan(2);
    expect(within(dialogo).queryByText(/\$/)).toBeNull();
  });
});

describe('Al comprar', () => {
  it('avisa cuando la compra pasa el límite, antes de reservar', async () => {
    poner('limites');
    ver(<CompraCerca total={80_000} />);
    expect(await screen.findByText('Esta compra pasa tu límite')).toBeTruthy();
  });

  it('sin límites no aparece nada', async () => {
    poner('gasto');
    const leer = vi.spyOn(h.repo, 'control');
    const { container } = ver(<CompraCerca total={80_000} />);
    await waitFor(() => expect(leer).toHaveBeenCalled());
    await Promise.resolve();
    expect(container.textContent).toBe('');
  });

  it('si algunos sí alcanzan, los ofrece', async () => {
    poner('limites');
    const { rifa } = await h.repo.rifa('moto-yamaha-mt03');
    const alLlevar = vi.fn();
    ver(
      <DialogoFreno
        rifa={rifa}
        alCerrar={vi.fn()}
        alLlevar={alLlevar}
        freno={{ tipo: 'limite', titulo: 'Esta compra pasa tu límite', mensaje: 'Pasa tu límite.', periodo: 'semana', limite: 300_000, lleva: 160_000, queda: 140_000, alcanzan: 1, precio: 80_000, moneda: 'COP', renuevaEn: '2026-12-28T05:00:00Z' }}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /1/ }));
    expect(alLlevar).toHaveBeenCalledWith(1);
  });
});

describe('En pausa y con la autoexclusión activa', () => {
  it('en pausa no se muestran rifas en venta', async () => {
    poner('pausa');
    ver(
      <ConRifas seccion="rifas">
        <p>Catálogo</p>
      </ConRifas>,
    );
    expect(await screen.findByText('Aquí no hay rifas por ahora')).toBeTruthy();
    expect(screen.queryByText('Catálogo')).toBeNull();
  });

  it('libre, el catálogo sale igual que siempre', async () => {
    poner('gasto');
    ver(
      <ConRifas seccion="rifas">
        <p>Catálogo</p>
      </ConRifas>,
    );
    expect(await screen.findByText('Catálogo')).toBeTruthy();
  });

  it('dice por qué no puede comprar y que sus boletos siguen en juego', async () => {
    poner('excluido');
    ver(<SinComprar />);
    expect(await screen.findByText('Autoexclusión activa')).toBeTruthy();
    expect(screen.getByText('Tus boletos siguen en juego')).toBeTruthy();
  });

  it('activarla pide aceptar y el código del correo; nada viene marcado', async () => {
    poner('gasto');
    h.ruta = '/perfil/control/autoexclusion';
    const activar = vi.spyOn(h.repo, 'autoexcluirse');
    ver(<Autoexclusion />);
    fireEvent.click(await screen.findByRole('button', { name: 'Elegir por cuánto tiempo' }));
    for (const r of await screen.findAllByRole('radio')) expect(r).toHaveProperty('checked', false);
    fireEvent.click(screen.getByRole('radio', { name: /6 meses/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    const acepto = await screen.findByRole('checkbox');
    expect(acepto).toHaveProperty('checked', false);
    fireEvent.click(acepto);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByRole('heading', { name: 'Escribe el código' });
    expect(activar).not.toHaveBeenCalled();
  });
});

describe('Ayuda para todos', () => {
  it('da la línea del país y no pide cuenta', async () => {
    poner('gasto');
    h.ruta = '/ayuda';
    ver(<AyudaPublica />);
    const llamar = await screen.findAllByRole('link', { name: /106/ });
    expect(llamar[0]?.getAttribute('href')).toBe('tel:106');
  });
});
