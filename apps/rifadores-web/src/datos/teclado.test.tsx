/** Con el teclado del celular abierto, lo pegado abajo sube con él; al cerrarlo, todo vuelve a su sitio. */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { altoDelTeclado } from '@clover/tokens/teclado-web';
import { TecladoDelCelular } from './teclado';

const raiz = document.documentElement;
let vista: EventTarget & { offsetTop: number; height: number; scale: number };
const avisar = async (cambio: Partial<typeof vista>) => {
  Object.assign(vista, cambio);
  await act(async () => {
    vista.dispatchEvent(new Event('resize'));
    await new Promise((r) => setTimeout(r, 40));
  });
};

beforeEach(() => {
  vista = Object.assign(new EventTarget(), { offsetTop: 0, height: 700, scale: 1 });
  vi.stubGlobal('visualViewport', vista);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 650, bottom: 700 } as DOMRect);
  window.scrollTo = vi.fn() as typeof window.scrollTo;
  window.scrollBy = vi.fn() as typeof window.scrollBy;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('altoDelTeclado', () => {
  it('es lo que tapa de la página', () => expect(altoDelTeclado(700, { offsetTop: 0, height: 380, scale: 1 })).toBe(320));
  it('descuenta lo que la pantalla se corrió para mostrar el campo', () => expect(altoDelTeclado(700, { offsetTop: 100, height: 380, scale: 1 })).toBe(220));
  it('no confunde las barras del navegador con el teclado', () => expect(altoDelTeclado(700, { offsetTop: 0, height: 620, scale: 1 })).toBe(0));
  it('no confunde ampliar a dos dedos con el teclado', () => expect(altoDelTeclado(700, { offsetTop: 0, height: 350, scale: 2 })).toBe(0));
});

describe('TecladoDelCelular', () => {
  const montar = () => {
    const r = render(
      <>
        <input aria-label="Celular" />
        <input aria-label="Acepto" type="checkbox" />
        <TecladoDelCelular />
      </>,
    );
    return { ...r, campo: r.getByLabelText('Celular'), casilla: r.getByLabelText('Acepto') };
  };

  it('deja el alto del teclado en la raíz mientras se escribe y lo quita al cerrar', async () => {
    const { campo } = montar();
    campo.focus();
    await avisar({ height: 380 });
    expect(raiz.style.getPropertyValue('--cl-teclado')).toBe('320px');
    expect(raiz.dataset['teclado']).toBe('');
    await avisar({ height: 700 });
    expect(raiz.style.getPropertyValue('--cl-teclado')).toBe('');
    expect(raiz.dataset['teclado']).toBeUndefined();
  });

  it('al pasar a otro campo con el teclado abierto, lo muestra por encima de la bandeja', async () => {
    const { campo, casilla } = montar();
    campo.focus();
    await avisar({ height: 380 });
    await new Promise((r) => setTimeout(r, 200));
    vi.mocked(window.scrollBy).mockClear();
    const otro = casilla.parentElement!.appendChild(document.createElement('input'));
    otro.focus();
    await new Promise((r) => setTimeout(r, 200));
    expect(window.scrollBy).toHaveBeenCalledTimes(1);
  });

  it('una casilla no abre teclado', async () => {
    const { casilla } = montar();
    casilla.focus();
    await avisar({ height: 380 });
    expect(raiz.dataset['teclado']).toBeUndefined();
  });

  it('si al cerrar la página queda corrida, la acomoda', async () => {
    const { campo } = montar();
    campo.focus();
    await avisar({ height: 380 });
    await avisar({ height: 700, offsetTop: 28 });
    await new Promise((r) => setTimeout(r, 400));
    expect(window.scrollTo).toHaveBeenCalledTimes(2);
  });

  it('al salir de la página no deja nada puesto', async () => {
    const { campo, unmount } = montar();
    campo.focus();
    await avisar({ height: 380 });
    unmount();
    expect(raiz.dataset['teclado']).toBeUndefined();
    expect(raiz.style.getPropertyValue('--cl-teclado')).toBe('');
  });
});
