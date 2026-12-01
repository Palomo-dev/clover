import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
  usePathname: () => '/rifas',
  useSearchParams: () => new URLSearchParams(),
}));

import { ProveedorDatos } from '@/datos/proveedor';
import { BarraPestanas, NavSuperior } from './navegacion';

function conProveedor(nodo: React.ReactNode) {
  return render(<ProveedorDatos>{nodo}</ProveedorDatos>);
}

describe('navegación: nunca hay un ancho sin las cinco secciones', () => {
  afterEach(cleanup);
  beforeEach(() => {
    // Visitante: sin sesión de ejemplo.
    window.localStorage.setItem('clover-compradores-sesion', 'no');
  });

  it('la cabecera del visitante enlaza las cinco secciones; Boletos, Mensajes y Perfil pasan por ingresar', async () => {
    const { container } = conProveedor(<NavSuperior activa="rifas" />);
    await act(async () => {});
    const href = (s: string) => container.querySelector(`[data-seccion="${s}"]`)?.getAttribute('href');
    expect(href('descubrir')).toBe('/descubrir');
    expect(href('rifas')).toBe('/rifas');
    expect(href('boletos')).toBe('/ingresar?volver=%2Fboletos');
    expect(href('mensajes')).toBe('/ingresar?volver=%2Fmensajes');
    expect(href('perfil')).toBe('/ingresar?volver=%2Fperfil');
  });

  it('la barra de pestañas de celular también está para el visitante', async () => {
    const { container } = conProveedor(<BarraPestanas activa="rifas" />);
    await act(async () => {});
    for (const s of ['descubrir', 'rifas', 'boletos', 'mensajes', 'perfil']) {
      expect(container.querySelector(`.cl-tabbar [data-seccion="${s}"]`)).not.toBeNull();
    }
  });

  it('el menú «Más» es un botón con aria-expanded que se cierra con Escape y devuelve el foco', async () => {
    conProveedor(<NavSuperior activa="rifas" />);
    await act(async () => {});
    const boton = screen.getByRole('button', { name: 'Más opciones' });
    expect(boton.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(boton);
    expect(boton.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('link', { name: 'Verificar un boleto' }).length).toBe(2);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(boton.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(boton);
  });

  it('el botón de buscar abre el campo y Escape lo cierra devolviendo el foco', async () => {
    conProveedor(<NavSuperior activa="rifas" />);
    await act(async () => {});
    const boton = screen.getByRole('button', { name: 'Buscar una rifa o un premio' });
    fireEvent.click(boton);
    expect(boton.getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById('cw-panel-buscar')).not.toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(boton.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(boton);
  });
});
