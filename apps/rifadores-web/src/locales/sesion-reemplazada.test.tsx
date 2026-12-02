import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { avisarSesionReemplazada } from '@/datos/sesion';
import { AvisoSesionReemplazada } from './sesion-reemplazada';

afterEach(cleanup);

describe('A-06 · sesión única', () => {
  it('sin aviso no muestra nada; con SESION_REEMPLAZADA muestra el diálogo y lleva a ingresar', () => {
    render(<AvisoSesionReemplazada />);
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => avisarSesionReemplazada('Abriste Clover en otro dispositivo. Ingresa de nuevo para seguir aquí.'));
    expect(screen.getByRole('dialog', { name: 'Abriste Clover en otro dispositivo' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/otro dispositivo/);
    expect(screen.getByRole('link', { name: 'Ingresar de nuevo' }).getAttribute('href')).toBe('/bienvenida');
  });
});
