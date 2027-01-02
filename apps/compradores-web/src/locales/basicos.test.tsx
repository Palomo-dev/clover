import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Progreso, Responsable, TEXTO_RESPONSABLE } from './basicos';

describe('componentes básicos', () => {
  it('la línea de juego responsable dice el texto exacto', () => {
    render(<Responsable />);
    expect(screen.getByText('Juega con responsabilidad · +18 · Aplican condiciones')).toBeTruthy();
    expect(TEXTO_RESPONSABLE).toBe('Juega con responsabilidad · +18 · Aplican condiciones');
  });

  it('la barra de progreso redondea hacia abajo y tiene nombre accesible', () => {
    render(<Progreso vendidos={640} total={1000} />);
    const barra = screen.getByRole('progressbar');
    expect(barra.getAttribute('aria-valuenow')).toBe('64');
    expect(barra.getAttribute('aria-label')).toBe('640 de 1.000 boletos vendidos');
    expect(screen.getByText('64 %')).toBeTruthy();
  });

  it('4 de 1.000 no es «0 %» y la barra se alcanza a ver', () => {
    const { container } = render(<Progreso vendidos={4} total={1000} />);
    expect(screen.getByText('Menos del 1 %')).toBeTruthy();
    expect(container.querySelector('.cl-progreso__barra > span')?.getAttribute('style')).toContain('2%');
  });
});
