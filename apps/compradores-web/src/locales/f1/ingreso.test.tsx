/** Mientras no haya quien mande los SMS, solo se ofrece entrar con correo. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ErrorDatos } from '@clover/datos-compradores';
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
    expect(await screen.findByLabelText('Correo electrónico')).toBeTruthy();
    expect(pregunta).toHaveBeenCalled();
    expect(screen.queryByRole('tab', { name: 'Celular' })).toBeNull();
  });

  it('con celular o correo cuando sí los manda', async () => {
    montar(() => new Promise(() => undefined)); // ni siquiera ha respondido: ya se ven los dos
    expect(screen.getByRole('tab', { name: 'Celular', selected: true })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Correo' })).toBeTruthy();
  });

  it('si ya pidió muchos códigos dice eso, y no que revise la conexión', async () => {
    const enviarCodigo = vi.fn(() => Promise.reject(new ErrorDatos('demasiadas_consultas', 'Hoy ya te enviamos muchos códigos. Usa el último que te llegó o inténtalo mañana.')));
    repo.actual = { ...crearRepositorioEjemplo(), modo: 'api', ingresoCelular: async () => false, enviarCodigo };
    render(<FormularioIngreso alTerminar={vi.fn()} textoFinal="Seguir" />);
    fireEvent.change(await screen.findByLabelText('Correo electrónico'), { target: { value: 'laura@ejemplo.com' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByText('Hoy ya te enviamos muchos códigos. Usa el último que te llegó o inténtalo mañana.')).toBeTruthy();
    expect(screen.queryByText(/Revisa tu conexión/)).toBeNull();
  });

  it('si el proveedor rechaza el SMS dice qué hacer, y no que revise la conexión', async () => {
    const enviarCodigo = vi.fn(() => Promise.reject(new ErrorDatos('codigo_no_enviado', 'No pudimos enviar el mensaje a ese celular. Revisa el número o usa tu correo.')));
    repo.actual = { ...crearRepositorioEjemplo(), modo: 'api', ingresoCelular: async () => false, enviarCodigo };
    render(<FormularioIngreso alTerminar={vi.fn()} textoFinal="Seguir" />);
    fireEvent.change(await screen.findByLabelText('Correo electrónico'), { target: { value: 'laura@ejemplo.com' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByText('No pudimos enviar el mensaje a ese celular. Revisa el número o usa tu correo.')).toBeTruthy();
    expect(screen.queryByText(/Revisa tu conexión/)).toBeNull();
  });
});
