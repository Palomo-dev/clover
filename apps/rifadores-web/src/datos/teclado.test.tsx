/** Con el teclado del celular abierto se sabe cuánto tapa y se ve el campo; al cerrarlo, todo vuelve a su sitio. */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { altoDelTeclado, barraSobreElTeclado, tecladoAbierto } from '@clover/tokens/teclado-web';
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
  it('con la vista corrida hasta el final no hay que subir nada, y el teclado sigue abierto', () => {
    const vista = { offsetTop: 320, height: 380, scale: 1 };
    expect([altoDelTeclado(700, vista), tecladoAbierto(700, vista)]).toEqual([0, true]);
  });
  it('no confunde las barras del navegador con el teclado', () => expect(altoDelTeclado(700, { offsetTop: 0, height: 620, scale: 1 })).toBe(0));
  it('no confunde ampliar a dos dedos con el teclado', () => expect(altoDelTeclado(700, { offsetTop: 0, height: 350, scale: 2 })).toBe(0));
});

describe('barraSobreElTeclado', () => {
  const safari = (v: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v} Mobile/15E148 Safari/604.1`;
  it('Safari de iPhone la tiene desde la versión 26', () => expect([barraSobreElTeclado(safari('18.6')), barraSobreElTeclado(safari('26.1'))]).toEqual([0, 96]));
  it('Android no', () => expect(barraSobreElTeclado('Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36')).toBe(0));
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

  it('al pasar a otro campo con el teclado abierto, lo muestra por encima', async () => {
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

  it('al bajar hasta el final con el teclado abierto, sigue abierto: los botones no vuelven a flotar', async () => {
    const { campo } = montar();
    campo.focus();
    await avisar({ height: 380 });
    await avisar({ offsetTop: 320 });
    expect(raiz.dataset['teclado']).toBe('');
    expect(raiz.style.getPropertyValue('--cl-teclado')).toBe('0px');
  });

  it('si el botón de enviar cabe con el campo, muestra los dos', async () => {
    const r = render(
      <form>
        <input aria-label="Celular" />
        <button type="submit">Enviar código</button>
        <TecladoDelCelular />
      </form>,
    );
    const lugar = (top: number, bottom: number) => () => ({ top, bottom }) as DOMRect;
    const campo = r.getByLabelText('Celular');
    campo.getBoundingClientRect = lugar(150, 206);
    r.getByRole('button').getBoundingClientRect = lugar(290, 346);
    campo.focus();
    await avisar({ height: 320 });
    await new Promise((listo) => setTimeout(listo, 200));
    // El campo ya se ve (queda libre debajo); falta subir el botón: 346 - (320 - 16) = 42. Cabe si no pasa de 210.
    expect(window.scrollBy).toHaveBeenCalledWith({ top: 42, behavior: 'instant' });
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
