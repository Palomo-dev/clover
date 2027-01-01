/** C17 · Descubrir en el celular: los toques del video (láminas 2A a 2G). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({
  repo: null as unknown as RepositorioCompradores,
  replace: vi.fn(),
  consulta: '',
  comprador: null as null | { id: string },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: h.replace, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(h.consulta),
  usePathname: () => '/descubrir',
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...resto }: { href: string; children: ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));
vi.mock('@/datos/proveedor', () => ({
  obtenerRepositorio: () => h.repo,
  useRepositorio: () => h.repo,
  useSesion: () => ({ comprador: h.comprador, cargando: false, refrescar: async () => {}, salir: async () => {}, marcarIngreso: async () => {} }),
  useHidratado: () => true,
  ensayo: false,
  ProveedorDatos: ({ children }: { children: ReactNode }) => children,
}));

import { Descubrir } from './descubrir';
import { MANTENER_MS, OCULTAR_INFO_MS } from './reproduccion';

// Cada prueba monta la pantalla entera y recorre varios videos: con la suite completa en paralelo pasa de 5 s.
vi.setConfig({ testTimeout: 20_000 });

const matchMediaOriginal = window.matchMedia;

beforeEach(async () => {
  h.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false });
  h.replace.mockClear();
  h.consulta = '';
  h.comprador = null;
  window.sessionStorage.clear();
  window.localStorage.clear();
  window.localStorage.setItem('clover-f1-toques', 'true');
  window.matchMedia = ((q: string) => ({ matches: q.includes('max-width: 767px'), media: q, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.matchMedia = matchMediaOriginal;
});


async function montar() {
  const r = render(<Descubrir />);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  return r;
}

const pasar = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const zonaVideo = () => screen.getByRole('region', { name: /^Video de la rifa/ });
const info = () => document.querySelector('.cw-des__arriba') as HTMLElement;
const anuncio = () => document.querySelector('.cw-des > [role="status"]')?.textContent?.trim();
const pastilla = () => document.querySelector('.cw-des__rapido');

/** El video mide 300 × 600: tercios en 0–100, 100–200 y 200–300. */
function medirVideo() {
  vi.spyOn(zonaVideo(), 'getBoundingClientRect').mockReturnValue({
    left: 0, top: 0, right: 300, bottom: 600, width: 300, height: 600, x: 0, y: 0, toJSON: () => ({}),
  } as DOMRect);
}
const puntero = (x: number) => ({ pointerId: 1, button: 0, clientX: x, clientY: 300, pointerType: 'touch', isPrimary: true });
const tocar = (x: number) => {
  fireEvent.pointerDown(zonaVideo(), puntero(x));
  fireEvent.pointerUp(zonaVideo(), puntero(x));
};
const barra = () => screen.getByRole('slider', { name: 'Avance del video' });
const va = () => Number(barra().getAttribute('aria-valuenow'));
const enPausa = () => screen.queryByRole('button', { name: 'Reproducir' }) !== null;
/** La barra mide 390 con 20 a cada lado. */
const en = (x: number, y = 700) => ({ ...puntero(x), clientY: y });
async function montarListo() {
  await montar();
  medirVideo();
  vi.spyOn(barra(), 'getBoundingClientRect').mockReturnValue({ left: 0, top: 690, right: 390, bottom: 734, width: 390, height: 44, x: 0, y: 690, toJSON: () => ({}) } as DOMRect);
}

describe('C17 en celular · los toques de la app', () => {
  it('el centro pausa y muestra la información; otro toque sigue', async () => {
    await montarListo();
    pasar(OCULTAR_INFO_MS + 100);
    expect(info().hasAttribute('inert')).toBe(true);
    tocar(150);
    expect(anuncio()).toBe('En pausa');
    expect(enPausa()).toBe(true);
    expect(info().hasAttribute('inert')).toBe(false);
    const antes = va();
    pasar(3000);
    expect(va()).toBe(antes);
    tocar(150);
    expect(enPausa()).toBe(false);
  });

  it('el toque no deja que el navegador invente un clic en lo que acaba de aparecer', async () => {
    await montarListo();
    expect(fireEvent.touchEnd(zonaVideo())).toBe(false);
  });

  it('la derecha va a 1,5×, a 2× y vuelve a normal; en pausa solo sigue', async () => {
    await montarListo();
    tocar(250);
    expect(pastilla()?.textContent).toBe('Más rápido · 1,5×');
    expect(anuncio()).toBe('Velocidad 1,5×');
    tocar(250);
    expect(pastilla()?.textContent).toBe('Más rápido · 2×');
    tocar(250);
    expect(pastilla()).toBeNull();
    tocar(150);
    tocar(250);
    expect(enPausa()).toBe(false);
    expect(pastilla()).toBeNull();
  });

  it('la izquierda vuelve cinco segundos, también en pausa', async () => {
    await montarListo();
    pasar(8000);
    tocar(150);
    const antes = va();
    tocar(50);
    expect(document.querySelector('.cw-des__senal')?.textContent).toBe('5 s atrás');
    expect(va()).toBe(antes - 5);
    expect(enPausa()).toBe(true);
    pasar(800);
    expect(document.querySelector('.cw-des__senal')).toBeNull();
    tocar(50);
    expect(va()).toBe(0);
  });

  it('mantener la izquierda va más lento y la derecha al doble, hasta soltar', async () => {
    await montarListo();
    for (const [x, texto] of [[50, 'Más lento · 0,5×'], [250, 'Más rápido · 2×']] as const) {
      fireEvent.pointerDown(zonaVideo(), puntero(x));
      pasar(MANTENER_MS);
      expect(pastilla()?.textContent).toBe(texto);
      fireEvent.pointerUp(zonaVideo(), puntero(x));
      expect(pastilla()).toBeNull();
      expect(enPausa()).toBe(false);
    }
  });

  it('arrastrar la barra lo lleva a otra parte y mientras tanto solo quedan la hora y la franja legal', async () => {
    await montarListo();
    const total = Number(barra().getAttribute('aria-valuemax'));
    fireEvent.pointerDown(barra(), en(40));
    fireEvent.pointerMove(barra(), en(100));
    fireEvent.pointerMove(barra(), en(195));
    const quieto = va();
    expect(quieto).toBe(Math.round(total / 2));
    expect(document.querySelector('.cw-des')?.classList.contains('is-limpio')).toBe(true);
    expect(document.querySelector('.cw-des__tiempo')).not.toBeNull();
    pasar(3000);
    expect(va()).toBe(quieto);
    fireEvent.pointerUp(barra(), en(195));
    expect(document.querySelector('.cw-des')?.classList.contains('is-limpio')).toBe(false);
    expect(info().hasAttribute('inert')).toBe(false);
    pasar(3000);
    expect(va()).toBeGreaterThan(quieto);
    expect(h.replace).not.toHaveBeenCalled();
  });

  it('con el dedo quieto en la barra, el video queda donde se detuvo', async () => {
    await montarListo();
    fireEvent.pointerDown(barra(), en(40));
    for (const x of [60, 120, 195]) fireEvent.pointerMove(barra(), en(x));
    pasar(200);
    // Si el sistema le quita el toque no hay último aviso: queda lo que ya había llevado.
    fireEvent.pointerCancel(barra(), en(195));
    pasar(450);
    expect(va()).toBeGreaterThanOrEqual(Math.round(Number(barra().getAttribute('aria-valuemax')) / 2));
  });

  it('si el dedo sube desde la barra no la mueve; un toque en ella sí', async () => {
    await montarListo();
    fireEvent.pointerDown(barra(), en(300));
    fireEvent.pointerMove(barra(), en(302, 680));
    fireEvent.pointerUp(barra(), en(302, 680));
    expect(va()).toBeLessThan(2);
    fireEvent.pointerDown(barra(), en(195));
    fireEvent.pointerUp(barra(), en(195));
    expect(va()).toBe(Math.round(Number(barra().getAttribute('aria-valuemax')) / 2));
  });

  it('con el teclado, las flechas mueven cinco segundos', async () => {
    await montarListo();
    fireEvent.keyDown(barra(), { key: 'ArrowRight' });
    fireEvent.keyDown(barra(), { key: 'ArrowRight' });
    fireEvent.keyDown(barra(), { key: 'ArrowLeft' });
    expect(va()).toBe(5);
  });

  it('la primera vez explica los toques con el video quieto, y no vuelve', async () => {
    window.localStorage.removeItem('clover-f1-toques');
    const { unmount } = await montar();
    expect(screen.getByRole('heading', { name: 'Así manejas el video' })).toBeTruthy();
    pasar(3000);
    expect(va()).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }));
    expect(screen.queryByText('Así manejas el video')).toBeNull();
    pasar(2000);
    expect(va()).toBeGreaterThan(0);
    unmount();
    await montar();
    expect(screen.queryByText('Así manejas el video')).toBeNull();
  });
});
