/** «Atrás» hacia una página concreta: vuelve a la que ya estaba abierta y nunca la abre otra vez encima. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

import { EnlaceDeVuelta, SeguirCamino, pasosHasta } from './camino';

const ir = vi.spyOn(window.history, 'go').mockImplementation(() => undefined);
beforeEach(() => {
  window.history.replaceState(null, '', '/rifas');
  ir.mockClear();
  router.replace.mockClear();
});
afterEach(cleanup);

const abrir = () =>
  render(
    <>
      <SeguirCamino />
      <EnlaceDeVuelta href="/rifas/moto">Salir</EnlaceDeVuelta>
    </>,
  );
const pasar = (ruta: string) => window.history.pushState({ __NA: true }, '', ruta);

it('de la rifa al en vivo y salir: retrocede un paso, no agrega otra rifa al historial', () => {
  abrir();
  pasar('/rifas/moto');
  pasar('/rifas/moto/en-vivo');
  fireEvent.click(screen.getByText('Salir'));
  expect(ir).toHaveBeenCalledWith(-1);
  expect(router.replace).not.toHaveBeenCalled();
});

it('si en el medio tuvo que ingresar o miró los números, los salta', () => {
  abrir();
  pasar('/rifas/moto?orden=nuevas');
  pasar('/rifas/moto/en-vivo');
  pasar('/ingresar');
  window.history.replaceState({ __NA: true }, '', '/rifas/moto/en-vivo');
  fireEvent.click(screen.getByText('Salir'));
  expect(ir).toHaveBeenCalledWith(-2);
});

it('si llegó por un enlace o desde la lista, la rifa toma el lugar del en vivo', () => {
  abrir();
  pasar('/rifas/moto/en-vivo');
  fireEvent.click(screen.getByText('Salir'));
  expect(router.replace).toHaveBeenCalledWith('/rifas/moto');
  expect(ir).not.toHaveBeenCalled();
});

it('lo que guarda la navegación de la página queda intacto', () => {
  abrir();
  pasar('/rifas/moto');
  expect(window.history.state).toEqual({ __NA: true, cloverCamino: ['/rifas'] });
});

it('con Control o con la rueda se abre aparte, como cualquier enlace', () => {
  abrir();
  const enlace = screen.getByText('Salir');
  enlace.addEventListener('click', (e) => e.preventDefault());
  fireEvent.click(enlace, { ctrlKey: true });
  expect(router.replace).not.toHaveBeenCalled();
  expect(ir).not.toHaveBeenCalled();
});

it('cuenta los pasos hasta la más cercana', () => {
  expect(pasosHasta('/a', ['/a', '/b', '/a', '/c'])).toBe(2);
  expect(pasosHasta('/a?x=1', ['/a'])).toBe(0);
  expect(pasosHasta('/z', [])).toBe(0);
});
