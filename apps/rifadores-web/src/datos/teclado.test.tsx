/** Con el teclado del celular abierto se sabe cuánto tapa y se ve el campo; al cerrarlo, todo vuelve a su sitio. */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { altoDelTeclado, barraSobreElTeclado, tecladoAbierto } from '@clover/tokens/teclado-web';
import { readFileSync } from 'node:fs';
import { BANDEJAS as DE_COMPRADORES } from '../../../compradores-web/src/datos/teclado';
import { BANDEJAS, TecladoDelCelular } from './teclado';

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

  it('al bajar hasta el final con el teclado abierto, sigue abierto: la bandeja no aparece flotando', async () => {
    const { campo } = montar();
    campo.focus();
    await avisar({ height: 380 });
    await avisar({ offsetTop: 320 });
    expect(raiz.dataset['teclado']).toBe('');
    expect(raiz.style.getPropertyValue('--cl-teclado')).toBe('0px');
  });

  const lugar = (e: Element, top: number, bottom: number) => {
    e.getBoundingClientRect = () => ({ top, bottom, width: 300, height: bottom - top }) as DOMRect;
  };
  const escribir = async (campo: HTMLElement, cambio: Partial<typeof vista> = {}) => {
    campo.focus();
    await avisar({ height: 380, ...cambio });
    await new Promise((listo) => setTimeout(listo, 200));
  };

  it('si Safari corrió la página y no hacía falta, vuelve y se ve la cabecera', async () => {
    const { campo } = montar();
    lugar(campo, 150, 206);
    await escribir(campo, { offsetTop: 90 });
    expect(window.scrollTo).toHaveBeenCalledTimes(2);
    expect(window.scrollBy).not.toHaveBeenCalled();
  });

  it('si el campo solo se ve con la página corrida, la deja', async () => {
    const { campo } = montar();
    lugar(campo, 400, 456);
    await escribir(campo, { offsetTop: 300 });
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('aunque Safari diga que la página termina más arriba, sabe que el teclado está abierto', async () => {
    const { campo } = montar();
    await avisar({ height: 700 });
    vi.mocked(Element.prototype.getBoundingClientRect).mockReturnValue({ top: 300, bottom: 400 } as DOMRect);
    await escribir(campo);
    expect(raiz.dataset['teclado']).toBe('');
  });

  describe('bajar con el dedo mientras se escribe', () => {
    const arrastrar = (donde: Element, dx: number, dy: number) => {
      const tocar = (tipo: string, x: number, y: number) => {
        const e = Object.assign(new Event(tipo, { bubbles: true, cancelable: true }), { touches: [{ clientX: x, clientY: y }] });
        donde.dispatchEvent(e);
        return e.defaultPrevented;
      };
      tocar('touchstart', 100, 300);
      return tocar('touchmove', 100 + dx, 300 + dy);
    };
    const pagina = async (fin: number) => {
      const m = montar();
      lugar(m.campo, 150, 206);
      lugar(m.casilla, fin - 24, fin);
      await escribir(m.campo);
      return m.campo;
    };
    it('si ya se ve todo, la página no baja a un hueco; hacia arriba y de lado, sí se mueve', async () => {
      const campo = await pagina(300);
      expect([arrastrar(campo, 0, -40), arrastrar(campo, 0, 40), arrastrar(campo, 60, -10)]).toEqual([true, false, false]);
    });
    it('si falta algo por ver, baja', async () => expect(arrastrar(await pagina(600), 0, -40)).toBe(false));
    it('con el teclado cerrado no se toca', async () => {
      const campo = await pagina(300);
      await avisar({ height: 700 });
      expect(arrastrar(campo, 0, -40)).toBe(false);
    });
  });

  describe('el botón al final de la página', () => {
    const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
    const conBandeja = (clase = 'rw-accion', envuelta = '') => {
      const m = montar();
      const padre = envuelta ? m.container.appendChild(document.createElement('div')) : m.container;
      if (envuelta) padre.style.cssText = envuelta;
      const bandeja = padre.appendChild(document.createElement('div'));
      bandeja.className = clase;
      bandeja.getClientRects = () => [{}] as unknown as DOMRectList;
      Object.defineProperty(bandeja, 'offsetHeight', { value: 68 });
      lugar(bandeja, 632, 700);
      return { ...m, bandeja };
    };
    const alFinal = (b: Element) => b.hasAttribute('data-al-final');
    const deslizar = (dy: number) => {
      const tocar = (tipo: string, y: number) =>
        document.body.dispatchEvent(Object.assign(new Event(tipo, { bubbles: true, cancelable: true }), { touches: [{ clientX: 100, clientY: y }] }));
      tocar('touchstart', 300);
      tocar('touchmove', 300 - dy);
      tocar('touchend', 300 - dy);
    };

    it('mientras se escribe, la bandeja es lo último de la página; al cerrar, vuelve abajo', async () => {
      const { campo, bandeja } = conBandeja();
      await escribir(campo);
      expect([alFinal(bandeja), raiz.dataset['bandeja'], raiz.style.getPropertyValue('--cl-alto-bandeja')]).toEqual([true, '', '68px']);
      await avisar({ height: 700 });
      expect([alFinal(bandeja), raiz.dataset['bandeja'], raiz.style.getPropertyValue('--cl-alto-bandeja')]).toEqual([false, undefined, '']);
    });

    it('la que aparece cuando ya se está escribiendo, también', async () => {
      const { campo, bandeja, container } = conBandeja();
      bandeja.remove();
      await escribir(campo);
      container.append(bandeja);
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((listo) => setTimeout(listo, 120));
      expect([alFinal(bandeja), raiz.dataset['bandeja']]).toEqual([true, '']);
    });

    it('si cuelga de otra caja, se corre hasta el final', async () => {
      const { campo, bandeja } = conBandeja();
      lugar(document.body, 0, 900);
      await escribir(campo);
      expect([alFinal(bandeja), raiz.style.getPropertyValue('--cl-corre-bandeja')]).toEqual([true, '-200px']);
    });

    it('no toca la de una hoja, la que una caja recorta ni la que tiene el campo adentro', async () => {
      const hoja = conBandeja('rw-accion', 'position:fixed');
      await escribir(hoja.campo);
      expect(alFinal(hoja.bandeja)).toBe(false);
      await avisar({ height: 700 });
      cleanup();
      const caja = conBandeja('rw-accion', 'position:relative;overflow-y:hidden');
      await escribir(caja.campo);
      expect(alFinal(caja.bandeja)).toBe(false);
      await avisar({ height: 700 });
      cleanup();
      const propia = conBandeja();
      await escribir(propia.bandeja.appendChild(document.createElement('input')));
      expect(alFinal(propia.bandeja)).toBe(false);
    });

    describe('en Safari de iPhone', () => {
      beforeEach(() => void vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE));
      const debajo = () => raiz.style.getPropertyValue('--cl-debajo-bandeja');
      const llegarAlFinal = async (finDeLaPagina: number) => {
        const m = conBandeja();
        lugar(m.campo, 150, 206);
        await escribir(m.campo);
        await avisar({ offsetTop: 320 });
        lugar(document.body, -200, finDeLaPagina);
        deslizar(100);
        await new Promise((listo) => setTimeout(listo, 350));
      };
      it('si deja bajar más allá del final, el botón ya queda sobre la barra', async () => {
        await llegarAlFinal(700 - 136);
        expect(debajo()).toBe('');
      });
      it('si no deja, se agrega el lugar de la barra', async () => {
        await llegarAlFinal(700);
        expect(debajo()).toBe('96px');
      });
      it('si deja un poco, se agrega lo que falta', async () => {
        await llegarAlFinal(700 - 30);
        expect(debajo()).toBe('66px');
      });
    });
  });

  it('las bandejas del código son las mismas de los estilos, en las dos webs', () => {
    for (const [web, lista] of [['rifadores', BANDEJAS], ['compradores', DE_COMPRADORES]])
      expect(readFileSync(`${process.cwd().replace(/\\/g, '/').replace(/\/apps\/.*/, '')}/apps/${web}-web/src/estilos/teclado.css`, 'utf8')).toContain(`:is(${lista}):not(:focus-within):not([data-al-final])`);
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
