import { afterEach, describe, expect, it } from 'vitest';
import type { Rifa } from '@clover/datos-compradores';
import { cleanup, render, screen } from '@testing-library/react';
import { TarjetaDeRifa } from './kit';
import { Respuesta } from './sorteo/comprobacion';
import { Insignia } from './f3/comunes';

afterEach(cleanup);

const RIFA = {
  id: 'moto-1',
  nombre: 'Moto Yamaha',
  categoria: 'Motos',
  precioBoleto: 80000,
  fechaSorteo: '2027-01-15T23:00:00-05:00',
  loteria: 'Medellín',
  cantidadBoletos: 1000,
  vendidos: 640,
  reservados: 18,
  estado: 'en_venta',
  nivel: 'verificada',
} as unknown as Rifa;

/** Desde el 01/12/2026 el rifador verificado se marca con el sello ondulado (InsigniaVerificado), no con el escudo. */
describe('Insignia de rifador verificado', () => {
  it('C1 · tarjeta: junto al nombre va el sello solo, con nombre accesible «Rifador verificado»', () => {
    const { container } = render(<TarjetaDeRifa rifa={{ ...RIFA, rifadorNombre: 'Motos del Valle S.A.S.', rifadorVerificado: true }} />);
    const sello = screen.getByRole('img', { name: 'Rifador verificado' });
    expect(sello.tagName.toLowerCase()).toBe('svg');
    expect(sello.classList.contains('cl-insignia-verificado')).toBe(true);
    expect(sello.getAttribute('width')).toBe('16');
    // Colores fijos (Verde Trébol y tinta), no el color del texto; y ya no queda el escudo del sprite.
    const [silueta, chulo] = sello.querySelectorAll('path');
    expect(silueta?.getAttribute('fill')).toBeTruthy();
    expect(silueta?.getAttribute('fill')).not.toBe('currentColor');
    expect(chulo?.getAttribute('stroke')).not.toBe('currentColor');
    expect(container.querySelector('use[href$="verificado"]')).toBeNull();
  });

  it('C1 · sin verificar no hay sello', () => {
    render(<TarjetaDeRifa rifa={{ ...RIFA, rifadorNombre: 'Laura Restrepo', rifadorVerificado: false }} />);
    expect(screen.queryByRole('img', { name: 'Rifador verificado' })).toBeNull();
  });

  it('C15 · «Es real»: el sello es decorativo porque el texto ya lo dice', () => {
    const { container } = render(<Respuesta tono="trebol" titulo="Es real" texto="Participa en el sorteo del 15/01/2027." />);
    const sello = container.querySelector('svg.cl-insignia-verificado');
    expect(sello?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('heading', { name: 'Es real' })).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('C19 · fila «Rifador verificado por Clover»: decorativo a 24', () => {
    const { container } = render(<Insignia tam={24} decorativo />);
    const sello = container.querySelector('svg.cl-insignia-verificado');
    expect(sello?.getAttribute('width')).toBe('24');
    expect(sello?.getAttribute('aria-hidden')).toBe('true');
  });
});
