import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Progreso, Responsable, BandaEnsayo, TEXTO_RESPONSABLE } from './basicos';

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

  it('la banda de ensayo usa el texto acordado', () => {
    render(<BandaEnsayo />);
    expect(screen.getByRole('status').textContent).toContain('Entorno de ensayo · Ninguna compra es real');
  });
});
