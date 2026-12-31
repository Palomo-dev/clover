/**
 * Flujo 1: pruebas de comportamiento.
 * - C4: elegir un número disponible en la cuadrícula y reservarlo lleva al pago con la reserva.
 * - C5: las validaciones del formulario de datos usan los textos de comp/f1.md.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';

const empujar = vi.fn();
const reemplazar = vi.fn();
let parametros = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: empujar, replace: reemplazar, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ rifa: 'moto-yamaha-mt03' }),
  useSearchParams: () => parametros,
  usePathname: () => '/rifas/moto-yamaha-mt03/numeros',
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...resto }: { href: string; children: ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));

import { ponerRepositorio, ProveedorDatos } from '@/datos/proveedor';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import PaginaNumeros from '@/app/rifas/[rifa]/numeros/page';
import { validarDatos, datosCompletos, type DatosFormulario } from './ingreso';

beforeEach(() => {
  empujar.mockReset();
  reemplazar.mockReset();
  parametros = new URLSearchParams();
  window.sessionStorage.clear();
});
afterEach(cleanup);

describe('C4 · Selector de números', () => {
  it('elige un número disponible, suma el total y reserva', async () => {
    render(
      <ProveedorDatos>
        <PaginaNumeros />
      </ProveedorDatos>,
    );
    const cuadricula = await screen.findByRole('grid', { name: /Números del 0000 al 0099/ }, { timeout: 5000 });
    const libre = within(cuadricula)
      .getAllByRole('gridcell')
      .find((c) => c.getAttribute('aria-label')?.endsWith('disponible'));
    expect(libre).toBeTruthy();
    const numero = libre!.textContent ?? '';

    // Sin números no se puede reservar, y el botón dice qué falta.
    expect(screen.getAllByRole('button', { name: 'Elige un número' })[0]).toHaveProperty('disabled', true);

    fireEvent.click(libre!);
    expect(libre!.getAttribute('aria-label')).toBe(`${numero}, elegido por ti`);
    expect(screen.getAllByRole('button', { name: `Quitar ${numero}` }).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Total por 1 boleto').length).toBeGreaterThan(0);
    expect(screen.getAllByText('$ 80.000').length).toBeGreaterThan(0);

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Reservar 1' })[0]!);
    });
    await waitFor(() => expect(empujar).toHaveBeenCalled(), { timeout: 5000 });
    expect(empujar.mock.calls[0]?.[0]).toMatch(/^\/compra\/[^/]+\/pago$/);
  }, 15000);

  it('lo que reservaste sin pagar dice que falta pagarlo y lleva al pago', async () => {
    const repo = crearRepositorioEjemplo({ latenciaMs: 0 });
    ponerRepositorio(repo);
    const id = 'moto-yamaha-mt03';
    const libre = (await repo.numeros(id, { desde: 0, hasta: 99 })).find((n) => n.estado === 'disponible')?.numero ?? '';
    const reserva = await repo.reservar(id, [libre]);
    render(
      <ProveedorDatos>
        <PaginaNumeros />
      </ProveedorDatos>,
    );
    fireEvent.click(await screen.findByRole('gridcell', { name: `${libre}, guardado para ti, falta pagarlo` }));
    expect(await screen.findByText(`El ${libre} está guardado para ti. Falta pagarlo.`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ir a pagar' }));
    expect(empujar).toHaveBeenCalledWith(`/compra/${reserva.id}/pago`);
  });

  it('un vendido no se elige y avisa', async () => {
    render(
      <ProveedorDatos>
        <PaginaNumeros />
      </ProveedorDatos>,
    );
    const cuadricula = await screen.findByRole('grid', {}, { timeout: 5000 });
    const vendido = within(cuadricula)
      .getAllByRole('gridcell')
      .find((c) => c.getAttribute('aria-label')?.endsWith('vendido'));
    expect(vendido).toBeTruthy();
    fireEvent.click(vendido!);
    expect(await screen.findByText(`El ${vendido!.textContent} ya se vendió.`)).toBeTruthy();
    expect(vendido!.getAttribute('aria-selected')).toBe('false');
  }, 15000);

  it('abre en el primer bloque con números libres, no en uno ya vendido', async () => {
    const base = crearRepositorioEjemplo({ latenciaMs: 0 });
    const bloques: typeof base.bloques = async (...a) => (await base.bloques(...a)).map((b, i) => (i < 3 ? { ...b, disponibles: 0, vendidos: 100 } : b));
    ponerRepositorio({ ...base, bloques });
    render(
      <ProveedorDatos>
        <PaginaNumeros />
      </ProveedorDatos>,
    );
    expect(await screen.findByRole('grid', { name: /Números del 0300 al 0399/ }, { timeout: 5000 })).toBeTruthy();
    ponerRepositorio(null);
  }, 15000);
});

describe('C5 · Validaciones de tus datos', () => {
  const base: DatosFormulario = {
    nombre: 'Laura',
    apellido: 'Restrepo',
    tipo: 'CC',
    documento: '1000004821',
    mayor: true,
    terminos: true,
    datos: true,
  };

  it('acepta datos completos', () => {
    expect(validarDatos(base)).toEqual({});
    expect(datosCompletos(base)).toBe(true);
  });

  it('dice cómo corregir cada campo', () => {
    const e = validarDatos({ ...base, nombre: ' ', documento: '1.000.004', mayor: false, datos: false });
    expect(e.nombre).toBe('Escribe tus nombres como aparecen en tu documento.');
    expect(e.documento).toBe('Escribe solo números, sin puntos ni espacios.');
    expect(e.mayor).toBe('Para comprar debes ser mayor de 18 años.');
    expect(e.datos).toBe('Necesitamos tu autorización para crear la cuenta.');
    expect(datosCompletos({ ...base, terminos: false })).toBe(false);
  });
});
