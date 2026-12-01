import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { MisRifas } from './mis-rifas';
import { Inicio, nombreCorto } from './r6-inicio';
import { rutaDeRifa } from './rutas';

const nav = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/inicio',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => nav.params,
}));

beforeEach(() => {
  nav.params = new URLSearchParams();
});
afterEach(cleanup);

function montar(ui: ReactNode) {
  return render(<ProveedorDatos repo={crearRepositorioEjemplo()}>{ui}</ProveedorDatos>);
}

describe('R6 · Inicio', () => {
  it('muestra ventas de hoy, la rifa en venta y los pendientes desde el repositorio', async () => {
    montar(<Inicio />);
    const ventas = (await screen.findAllByRole('region', { name: 'Ventas de hoy' }))[0]!;
    expect(within(ventas).getByText('38 boletos')).toBeTruthy();
    expect(within(ventas).getByText('$ 3.040.000')).toBeTruthy();
    expect(screen.getAllByText('640 de 1.000 boletos · 64 %').length).toBeGreaterThan(0);
    expect(screen.getAllByText('$ 51.200.000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('342').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Lunes 30/11/2026').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('heading', { level: 1, name: 'Hola, Motos del Valle' }).length).toBeGreaterThan(0);
    const tareas = screen.getAllByRole('region', { name: 'Pendientes' })[0]!;
    expect(within(tareas).getByText(/preguntas sobre la moto/).textContent).toBe('Responde 4 preguntas sobre la moto');
    expect(within(tareas).getByText(/mensajes sin leer/).textContent).toBe('Tienes 8 mensajes sin leer');
    expect(screen.getAllByRole('link', { name: /Moto Yamaha MT-03 2027/ })[0]?.getAttribute('href')).toBe('/rifas/RF-00142');
  });

  it('sin cupo usa calcularCupo y ofrece preparar un borrador', async () => {
    nav.params = new URLSearchParams('estado=sin-cupo');
    montar(<Inicio />);
    await waitFor(() => expect(screen.getAllByText('2 de 2').length).toBeGreaterThan(0));
    expect(screen.getAllByText('01/12/2026').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Preparar un borrador' })[0]?.getAttribute('href')).toBe('/crear/premio');
    expect(screen.getAllByText('Moto Honda XR190L 2027').length).toBeGreaterThan(0);
  });

  it('rifador nuevo: sin rifas, cupo de marzo', async () => {
    nav.params = new URLSearchParams('estado=nuevo');
    montar(<Inicio />);
    expect((await screen.findAllByText('Aún no tienes rifas')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('0 de 2').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/rifas en marzo/).length).toBeGreaterThan(0);
  });

  it('acorta la razón social para el saludo', () => {
    expect(nombreCorto('Motos del Valle S.A.S.')).toBe('Motos del Valle');
  });
});

describe('Mis rifas', () => {
  it('lista las rifas por estado y las anteriores del historial', async () => {
    montar(<MisRifas />);
    const enVenta = await screen.findByRole('region', { name: 'En venta' });
    expect(within(enVenta).getByRole('link').getAttribute('href')).toBe('/rifas/RF-00142');
    const anteriores = screen.getByRole('region', { name: 'Rifas anteriores' });
    expect(within(anteriores).getByText('Moto Honda CB190R 2026')).toBeTruthy();
    expect(within(anteriores).getAllByText('N.º 0815').length).toBe(1);
    expect(within(anteriores).getByRole('link', { name: 'Historial y cuenta' }).getAttribute('href')).toBe('/historial');
  });

  it('cada estado lleva a su pantalla', () => {
    expect(rutaDeRifa({ id: 'X', estado: 'Con observaciones' })).toBe('/rifas/X/revision');
    expect(rutaDeRifa({ id: 'X', estado: 'Autorizada' })).toBe('/rifas/X/revision');
    expect(rutaDeRifa({ id: 'X', estado: 'En venta' })).toBe('/rifas/X');
    expect(rutaDeRifa({ id: 'X', estado: 'Sorteada' })).toBe('/rifas/X/sorteo');
    expect(rutaDeRifa({ id: 'X', estado: 'Premio entregado' })).toBe('/rifas/X/entrega');
    expect(rutaDeRifa({ id: 'X', estado: 'Liquidada' })).toBe('/rifas/X/liquidacion');
  });
});
