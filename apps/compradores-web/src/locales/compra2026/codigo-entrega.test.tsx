import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ErrorDatos } from '@clover/datos-compradores';

const pedirCodigoEntrega = vi.fn();
vi.mock('@/datos/proveedor', () => ({ useRepositorio: () => ({ pedirCodigoEntrega }) }));

import { CodigoEntrega } from './codigo-entrega';

afterEach(() => {
  cleanup();
  pedirCodigoEntrega.mockReset();
});

describe('Tu código de entrega', () => {
  it('se pide, se muestra y, si había otro, avisa que ya no sirve', async () => {
    pedirCodigoEntrega.mockResolvedValue({ codigoEntrega: { codigo: '482913', generadoEn: '2026-12-05T10:00:00-05:00', bloqueado: false } });
    render(<CodigoEntrega boletoId="b-0058" codigo={{ generadoEn: '2026-12-04T10:00:00-05:00', bloqueado: false } as never} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver un código nuevo' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/anterior ya no sirve/);
    expect(screen.getByText('Muéstralo solo cuando tengas el premio en tus manos.')).toBeTruthy();
  });

  it('si falla lo dice y deja intentar otra vez', async () => {
    pedirCodigoEntrega.mockRejectedValue(new ErrorDatos('sin_conexion', ''));
    render(<CodigoEntrega boletoId="b-0058" codigo={undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver mi código' }));
    expect(await screen.findByText('No pudimos mostrar tu código. Intenta de nuevo.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ver mi código' })).toHaveProperty('disabled', false);
  });
});
