import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ResultadoSorteo, Rifa } from '@clover/datos-compradores';
import { ComoSeElige, ComoSeEligio, LineaResultado } from './regla';

afterEach(cleanup);

const rifa = (loteria: string) =>
  ({ cantidadBoletos: 1000, cifras: 4, loteria, reglaSorteo: { cifrasQueCuentan: 3, usaSerie: false, descripcion: '' } }) as Pick<Rifa, 'cantidadBoletos' | 'cifras' | 'reglaSorteo' | 'loteria'>;
const resultado = (loteria: string) => ({ loteria, premioMayor: '4058', vendidosAlCierre: 900 }) as ResultadoSorteo;

describe('la regla del sorteo', () => {
  it('sin lotería habla del número al azar, nunca del premio mayor', () => {
    render(
      <>
        <ComoSeElige rifa={rifa('')} numero="0058" />
        <LineaResultado rifa={rifa('')} resultado={resultado('')} />
        <ComoSeEligio rifa={rifa('')} resultado={resultado('')} />
      </>,
    );
    expect(document.body.textContent).toContain('del número al azar. Esta rifa tiene 1.000 boletos');
    expect(document.body.textContent).toContain('Número al azar terminado en 058');
    expect(document.body.textContent).toContain('El número al azar terminó en 058: gana el boleto 0058');
    expect(document.body.textContent).not.toMatch(/premio mayor|lotería/i);
  });
  it('con lotería la nombra', () => {
    render(<ComoSeElige rifa={rifa('Medellín')} numero="0058" />);
    expect(screen.getByText(/del premio mayor de la Lotería de Medellín/)).toBeTruthy();
  });
});
