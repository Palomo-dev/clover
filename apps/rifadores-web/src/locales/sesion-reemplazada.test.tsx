import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { avisarSesionReemplazada, avisarSesionVencida } from '@/datos/sesion';
import { AvisoSesionReemplazada, AvisoSesionVencida } from './sesion-reemplazada';

afterEach(cleanup);

describe('sesión vencida', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('avisa y ofrece ingresar', () => {
    window.history.replaceState(null, '', '/rifas/RF-00142');
    render(<AvisoSesionVencida />);
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => avisarSesionVencida());
    expect(screen.getByRole('dialog', { name: 'Ingresa de nuevo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ingresar' })).toBeTruthy();
  });

  it('a quien llega por primera vez no le dice que su sesión se cerró: lo lleva a la bienvenida', () => {
    const reemplazar = vi.fn();
    vi.stubGlobal('location', { pathname: '/inicio', replace: reemplazar });
    render(<AvisoSesionVencida />);
    act(() => avisarSesionVencida(false));
    vi.unstubAllGlobals();
    expect(reemplazar).toHaveBeenCalledWith('/bienvenida');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('en el ingreso no interrumpe', () => {
    window.history.replaceState(null, '', '/bienvenida');
    render(<AvisoSesionVencida />);
    act(() => avisarSesionVencida());
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('A-06 · sesión única', () => {
  it('sin aviso no muestra nada; con SESION_REEMPLAZADA muestra el diálogo y lleva a ingresar', () => {
    render(<AvisoSesionReemplazada />);
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => avisarSesionReemplazada('Abriste Clover en otro dispositivo. Ingresa de nuevo para seguir aquí.'));
    expect(screen.getByRole('dialog', { name: 'Abriste Clover en otro equipo' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/un equipo a la vez/);
    expect(screen.getByRole('link', { name: 'Ingresar de nuevo' }).getAttribute('href')).toBe('/bienvenida');
    // No se puede cerrar: solo queda ingresar de nuevo.
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cerrar' })).toBeNull();
  });

  it('«No fui yo» explica cómo recuperar la cuenta', () => {
    render(<AvisoSesionReemplazada />);
    act(() => avisarSesionReemplazada('Otro aviso de la API.'));
    expect(screen.getByText('Otro aviso de la API.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'No fui yo' }));
    expect(screen.getByRole('alert').textContent).toMatch(/cierra la otra sesión/);
    expect(screen.getByRole('link', { name: 'Ingresar de nuevo' })).toBeTruthy();
  });
});
