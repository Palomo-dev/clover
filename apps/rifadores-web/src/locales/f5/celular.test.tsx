/** Lo propio de crear rifa en celular: los nombres de los pasos, el arrastre, la hora escrita y las rutas del respaldo. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, type RepositorioRifadores } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { pasosDeArrastre } from './combo-lista';
import { borradorVacio } from './ejemplo';
import { nombreEnCelular } from './pasos';
import { textoVeraz } from './r12-celular';
import { loQueFalta, loQueFaltaEnCelular } from './r12-datos';
import { rutaPasoRespaldo } from './r13-celular';
import { leerHora } from './r9-sorteo';
import { conBarras } from './respaldo';
import { pasosCaso, RespaldoCelular } from './respaldo-celular';

const nav = vi.hoisted(() => ({ params: '', push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/rifas/RF-00143/respaldo',
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.params),
  useParams: () => ({ id: 'RF-00143' }),
}));

const montar = (repo: RepositorioRifadores = crearRepositorioEjemplo({ completo: true })) =>
  render(
    <ProveedorDatos repo={repo}>
      <RespaldoCelular id="RF-00143" />
    </ProveedorDatos>,
  );

beforeEach(() => {
  nav.params = '';
  nav.push.mockClear();
});
afterEach(cleanup);

describe('Crear en celular', () => {
  it('los pasos se llaman como en la app', () => {
    expect(nombreEnCelular(2, true)).toBe('Números y precio');
    expect(nombreEnCelular(7, true)).toBe('Revisa y envía');
    expect(nombreEnCelular(7, false)).toBe('Revisa y paga');
  });
  it('lo que falta lleva a los mismos sitios que en computador', () => {
    const b = borradorVacio();
    expect(loQueFaltaEnCelular(b, true).map((f) => f.ruta)).toEqual(loQueFalta(b, true).map((f) => f.ruta));
  });
  it('arrastrar medio renglón ya cambia de puesto', () => {
    expect(pasosDeArrastre(70, 100)).toBe(1);
    expect(pasosDeArrastre(-130, 100)).toBe(-1);
    expect(Object.is(pasosDeArrastre(-10, 100), 0)).toBe(true);
  });
  it('la hora y la fecha escritas', () => {
    expect(leerHora('9:05')).toBe('09:05');
    expect(leerHora('24:00')).toBeNull();
    expect(leerHora('9')).toBeNull();
    expect(conBarras('15052027')).toBe('15/05/2027');
    expect(conBarras('15/0')).toBe('15/0');
  });
  it('la casilla no repite el punto de «S.A.S.»', () => {
    expect(textoVeraz({}, 'Motos del Valle S.A.S.')).toMatch(/S\.A\.S\.$/);
  });
});

describe('Respaldo en celular', () => {
  it('cada paso tiene su dirección', () => {
    expect(rutaPasoRespaldo('RF-1')).toBe('/rifas/RF-1/respaldo');
    expect(rutaPasoRespaldo('RF-1', 'tope')).toBe('/rifas/RF-1/respaldo?paso=tope');
  });
  it('antes de publicar lleva a firmar', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Firmar el compromiso' }));
    expect(nav.push).toHaveBeenCalledWith('/rifas/RF-00143/respaldo?paso=compromiso');
  });
  it('pide el código y pasa a escribirlo', async () => {
    nav.params = 'paso=compromiso';
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Firmar con código' }));
    await vi.waitFor(() => expect(nav.push).toHaveBeenCalledWith('/rifas/RF-00143/respaldo?paso=codigo'));
  });
  it('sin código pedido, la dirección del código muestra el compromiso', async () => {
    nav.params = 'paso=codigo';
    montar();
    expect(await screen.findByRole('button', { name: 'Firmar con código' })).toBeTruthy();
  });
  it('los pasos del caso van en orden', () => {
    const pasos = pasosCaso({ entregarHasta: '2027-02-14' }, { estado: 'compra_aprobada', pedido: '2027-02-15' } as never);
    expect(pasos).toHaveLength(5);
    expect(pasos.filter((p) => p.estado === 'actual')).toHaveLength(1);
  });
});
