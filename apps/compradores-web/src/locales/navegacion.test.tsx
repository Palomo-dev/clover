import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const ruta = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), params: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: ruta.push, replace: ruta.replace, back: vi.fn() }),
  usePathname: () => '/rifas',
  useSearchParams: () => new URLSearchParams(ruta.params),
}));

import { ProveedorDatos } from '@/datos/proveedor';
import { Marco } from './marco';
import { BarraPestanas, BarraTableta, CabeceraCelular, MenuLado, NavSuperior } from './navegacion';

async function conProveedor(nodo: React.ReactNode) {
  const r = render(<ProveedorDatos>{nodo}</ProveedorDatos>);
  await act(async () => {});
  return r;
}
const CINCO = ['descubrir', 'rifas', 'boletos', 'mensajes', 'perfil'];

beforeEach(() => {
  ruta.push.mockClear();
  ruta.replace.mockClear();
  ruta.params = '';
  window.localStorage.removeItem('clover-menu-contraido');
});
afterEach(cleanup);

describe('navegación del visitante: nunca hay un ancho sin las cinco secciones', () => {
  beforeEach(() => window.localStorage.setItem('clover-compradores-sesion', 'no'));

  it.each([
    ['menú lateral', <MenuLado key="m" activa="rifas" />],
    ['barra de tableta', <BarraTableta key="t" activa="rifas" />],
    ['barra de celular', <BarraPestanas key="c" activa="rifas" />],
  ])('%s: Boletos, Mensajes y Perfil pasan por ingresar y vuelven', async (_, nodo) => {
    const { container } = await conProveedor(nodo);
    const enlace = (s: string) => container.querySelector(`[data-seccion="${s}"]`);
    expect(CINCO.map((s) => enlace(s)?.getAttribute('href'))).toEqual([
      '/descubrir',
      '/rifas',
      '/ingresar?volver=%2Fboletos',
      '/ingresar?volver=%2Fmensajes',
      '/ingresar?volver=%2Fperfil',
    ]);
    expect(enlace('rifas')?.getAttribute('aria-current')).toBe('page');
    expect(container.querySelectorAll('[aria-current="page"]').length).toBe(1);
  });

  it('en una página que no es de las cinco, ninguna queda marcada', async () => {
    const { container } = await conProveedor(<BarraPestanas activa={null} />);
    expect(container.querySelector('[aria-current]')).toBeNull();
  });

  it('«Más opciones» tiene aria-expanded, se cierra con Escape y devuelve el foco', async () => {
    await conProveedor(<NavSuperior />);
    const boton = screen.getByRole('button', { name: 'Más opciones' });
    expect(boton.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(boton);
    expect(boton.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', { name: 'Verificar un boleto' }).getAttribute('href')).toBe('/verificar');
    expect(screen.getByRole('link', { name: 'Ayuda' }).getAttribute('href')).toBe('/perfil/cuenta#ayuda');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(boton.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(boton);
  });

  it('ofrece ingresar arriba, en cada ancho', async () => {
    await conProveedor(<NavSuperior />);
    expect(screen.getByRole('link', { name: 'Ingresar' }).getAttribute('href')).toBe('/ingresar?volver=%2Fperfil');
    cleanup();
    await conProveedor(<CabeceraCelular />);
    expect(screen.getByRole('link', { name: 'Ingresar' }).getAttribute('href')).toBe('/ingresar');
  });
});

describe('cabecera del celular', () => {
  it('como en la app: la firma va en Rifas; Descubrir, la rifa, Boletos y Mensajes empiezan arriba del todo', async () => {
    const firma = async (nodo: React.ReactNode) => {
      const { container } = await conProveedor(nodo);
      const esta = container.querySelector('.cw-cabecera__firma') !== null;
      cleanup();
      return esta;
    };
    expect(await firma(<Marco activa="rifas">hola</Marco>)).toBe(true);
    expect(await firma(<Marco activa="descubrir" oscuro>hola</Marco>)).toBe(false);
    expect(await firma(<Marco activa="rifas" atrasEncima="/rifas">hola</Marco>)).toBe(false);
    expect(await firma(<Marco activa="boletos">hola</Marco>)).toBe(false);
    expect(await firma(<Marco activa="mensajes">hola</Marco>)).toBe(false);
    // Sin sección no hay barra de abajo que lleve a ninguna parte: conserva la firma.
    expect(await firma(<Marco activa={null}>hola</Marco>)).toBe(true);
  });

  it('las páginas internas llevan su título', async () => {
    const { container } = await conProveedor(<Marco activa="perfil" celular={{ titulo: 'Avisos', atras: '/perfil' }}>hola</Marco>);
    expect(container.querySelector('.cw-cabecera h1')?.textContent).toBe('Avisos');
  });

  it('la rifa abierta por un enlace vuelve a Rifas desde el botón sobre la foto', async () => {
    const { container } = await conProveedor(<Marco activa="rifas" atrasEncima="/rifas">hola</Marco>);
    fireEvent.click(container.querySelector('.cw-atras-encima')!);
    expect(ruta.push).toHaveBeenCalledWith('/rifas');
  });
});

describe('menú lateral', () => {
  beforeEach(() => window.localStorage.setItem('clover-compradores-sesion', 'no'));

  it('se contrae, lo recuerda y conserva los nombres', async () => {
    const { container, unmount } = await conProveedor(<MenuLado activa="rifas" />);
    fireEvent.click(screen.getByRole('button', { name: 'Contraer menú' }));
    expect(window.localStorage.getItem('clover-menu-contraido')).toBe('1');
    expect(container.querySelector('.cl-menu-sitio')?.classList.contains('is-contraido')).toBe(true);
    unmount();
    await conProveedor(<MenuLado activa="rifas" />);
    expect(screen.getByRole('link', { name: 'Boletos' })).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }));
    expect(window.localStorage.getItem('clover-menu-contraido')).toBe('0');
  });
});

describe('buscador de la barra superior', () => {
  it('lleva a Rifas con lo que se escribió', async () => {
    await conProveedor(<NavSuperior />);
    const campo = screen.getByRole('searchbox', { name: 'Busca un premio o un rifador' });
    fireEvent.change(campo, { target: { value: ' moto yamaha ' } });
    fireEvent.submit(campo);
    expect(ruta.push).toHaveBeenCalledWith('/rifas?q=moto%20yamaha');
  });

  it('en Rifas muestra la búsqueda puesta y al borrarla conserva los filtros', async () => {
    ruta.params = 'q=yamaha&precio=50-100';
    await conProveedor(<NavSuperior />);
    expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('yamaha');
    fireEvent.click(screen.getByRole('button', { name: 'Borrar la búsqueda' }));
    expect(ruta.replace).toHaveBeenCalledWith('/rifas?precio=50-100', { scroll: false });
  });
});
