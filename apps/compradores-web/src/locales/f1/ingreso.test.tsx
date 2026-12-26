/** Mientras no haya quien mande los SMS, solo se ofrece entrar con correo. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const repo = vi.hoisted(() => ({ actual: null as unknown }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/ingresar' }));
vi.mock('@/datos/proveedor', () => ({ useRepositorio: () => repo.actual, useSesion: () => ({ marcarIngreso: vi.fn() }) }));

import { FormularioIngreso } from './ingreso';

const montar = (ingresoCelular: () => Promise<boolean>) => {
  repo.actual = { ...crearRepositorioEjemplo(), modo: 'api', ingresoCelular };
  render(<FormularioIngreso alTerminar={vi.fn()} textoFinal="Seguir" />);
};

afterEach(cleanup);

describe('ingresar', () => {
  it('solo con correo si el servidor no manda SMS', async () => {
    const pregunta = vi.fn(async () => false);
    montar(pregunta);
    expect(screen.getByLabelText('Correo electrónico')).toBeTruthy();
    await vi.waitFor(() => expect(pregunta).toHaveBeenCalled());
    expect(screen.queryByRole('tab', { name: 'Celular' })).toBeNull();
  });

  it('con celular o correo cuando sí los manda', async () => {
    montar(async () => true);
    expect(await screen.findByRole('tab', { name: 'Celular', selected: true })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Correo' })).toBeTruthy();
  });
});
