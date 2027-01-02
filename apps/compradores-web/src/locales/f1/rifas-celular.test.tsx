import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const ruta = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), params: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: ruta.push, replace: ruta.replace, back: vi.fn() }),
  usePathname: () => '/rifas',
  useSearchParams: () => new URLSearchParams(ruta.params),
}));

import PaginaRifas from '@/app/rifas/page';
import { ProveedorDatos } from '@/datos/proveedor';
import { cantidadExacta, filtroRepo, leerFiltros } from './rifas-filtros';

configure({ asyncUtilTimeout: 10_000 });

const abrir = (params = '') => {
  ruta.params = params;
  render(
    <ProveedorDatos>
      <PaginaRifas />
    </ProveedorDatos>,
  );
};

beforeEach(() => {
  ruta.push.mockClear();
  ruta.replace.mockClear();
  window.localStorage.setItem('clover-compradores-sesion', 'no');
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width: 767px'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Rifas en celular', () => {
  it('es una sola pantalla: un título y sin la columna de filtros', async () => {
    abrir('orden=cercano');
    await screen.findAllByRole('link', { name: /Moto Yamaha/ });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.queryByRole('complementary', { name: 'Filtros' })).toBeNull();
  });

  it('el orden se escoge en una hoja y va a la dirección', async () => {
    abrir('orden=cercano');
    await screen.findAllByRole('link', { name: /Moto Yamaha/ });
    fireEvent.click(screen.getByRole('button', { name: 'Ordenar' }));
    const hoja = within(await screen.findByRole('dialog', { name: 'Ordenar' }));
    expect(hoja.getByRole('radio', { name: 'Sorteo más cercano' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(hoja.getByRole('radio', { name: 'Precio más bajo' }));
    expect(ruta.replace.mock.lastCall?.[0]).toBe('/rifas?orden=precio');
  });

  it('«Sin compra mínima» es un interruptor: apagado por omisión, recalcula el botón y «Limpiar» lo apaga', async () => {
    abrir('orden=cercano');
    await screen.findAllByRole('link', { name: /Moto Yamaha/ });
    fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    const hoja = within(await screen.findByRole('dialog', { name: 'Filtros' }));
    const interruptor = hoja.getByRole<HTMLInputElement>('switch', { name: 'Sin compra mínima' });
    expect(hoja.getByText('Solo rifas que venden desde 1 boleto').id).toBe(interruptor.getAttribute('aria-describedby'));
    expect(hoja.queryByRole('button', { name: 'Sin mínimo' })).toBeNull();
    expect(interruptor.checked).toBe(false);
    const todas = (await hoja.findByRole('button', { name: /^Ver \d+ rifas$/ })).textContent;
    fireEvent.click(interruptor);
    await waitFor(() => expect(hoja.getByRole('button', { name: /^Ver \d+ rifas?$/ }).textContent).not.toBe(todas));
    fireEvent.click(hoja.getByRole('button', { name: 'Limpiar' }));
    expect(interruptor.checked).toBe(false);
    await waitFor(() => expect(hoja.getByRole('button', { name: /^Ver \d+ rifas?$/ }).textContent).toBe(todas));
    fireEvent.click(interruptor);
    fireEvent.click(await hoja.findByRole('button', { name: /^Ver \d+ rifas?$/ }));
    expect(ruta.replace.mock.lastCall?.[0]).toMatch(/[?&]minimo=no(&|$)/);
  });

  it('los resultados separan rifas y rifadores', async () => {
    abrir('q=moto&ver=rifadores');
    expect((await screen.findByRole('button', { name: /^Rifadores · / })).getAttribute('aria-pressed')).toBe('true');
    expect(await screen.findByRole('link', { name: /Motos del Valle/ })).toBeTruthy();
  });

  it('«¿En qué ciudad estás?» es su propia pantalla', () => {
    abrir('ciudad=elegir');
    expect(screen.getByRole('heading', { level: 1, name: '¿En qué ciudad estás?' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Usar mi ubicación' })).toBeTruthy();
  });
});

describe('cantidad de boletos en la dirección', () => {
  it('un número pide justo ese tamaño; lo demás, no', () => {
    expect(cantidadExacta('10000')).toBe(10_000);
    for (const mal of [null, '', '0', '-5', '1e3', '100-1000', 'abc']) expect(cantidadExacta(mal)).toBeNull();
    expect(filtroRepo(leerFiltros(new URLSearchParams('boletos=10000')), '', 'para-ti', 0, null)).toMatchObject({ cantidadMin: 10_000, cantidadMax: 10_000 });
  });
});
