import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { RifadorPie } from './f1/comun';
import { Verificado } from './f2/piezas';
import { Insignia } from './f3/comunes';

afterEach(cleanup);

/** Desde el 01/12/2026 el rifador verificado se marca con el sello ondulado (InsigniaVerificado), no con el escudo. */
describe('Insignia de rifador verificado', () => {
  it('C1 · tarjeta: junto al nombre va el sello solo, con nombre accesible «Rifador verificado»', () => {
    const { container } = render(<RifadorPie rifador={{ nombre: 'Motos del Valle S.A.S.', verificado: true }} />);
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
    render(<RifadorPie rifador={{ nombre: 'Laura Restrepo', verificado: false }} />);
    expect(screen.queryByRole('img', { name: 'Rifador verificado' })).toBeNull();
  });

  it('«Verificado» (C10, C15): el sello es decorativo porque el texto ya lo dice', () => {
    const { container } = render(<Verificado />);
    const sello = container.querySelector('svg.cl-insignia-verificado');
    expect(sello?.getAttribute('aria-hidden')).toBe('true');
    expect(container.textContent).toBe('Verificado');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('C19 · fila «Rifador verificado por Clover»: decorativo a 24', () => {
    const { container } = render(<Insignia tam={24} decorativo />);
    const sello = container.querySelector('svg.cl-insignia-verificado');
    expect(sello?.getAttribute('width')).toBe('24');
    expect(sello?.getAttribute('aria-hidden')).toBe('true');
  });
});
