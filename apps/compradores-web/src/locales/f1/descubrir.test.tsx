/**
 * C17 · Descubrir: reproducción automática, información que se oculta sola, gestos de mantener presionado,
 * teclado y «reducir movimiento». Con temporizadores falsos y el repositorio de ejemplo (sin latencia).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { ElementoDescubrir, RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({
  repo: null as unknown as RepositorioCompradores,
  replace: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: h.replace, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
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
  useSesion: () => ({ comprador: null, cargando: false, refrescar: async () => {}, salir: async () => {}, marcarIngreso: async () => {} }),
  useHidratado: () => true,
  ensayo: false,
  ProveedorDatos: ({ children }: { children: ReactNode }) => children,
}));

import { Descubrir } from './descubrir';
import { MANTENER_MS, OCULTAR_INFO_MS } from './reproduccion';

// Cada prueba monta la pantalla entera y recorre varios videos: con la suite completa en paralelo pasa de 5 s.
vi.setConfig({ testTimeout: 20_000 });

let elementos: ElementoDescubrir[] = [];
const matchMediaOriginal = window.matchMedia;

beforeEach(async () => {
  h.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false });
  h.replace.mockClear();
  elementos = await h.repo.descubrir();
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
/** Lo que dura el video en ms, con margen para el último paso del temporizador. */
const dura = (e: ElementoDescubrir | undefined) => (e?.video.duracion ?? 0) * 1000 + 500;
const zonaVideo = () => screen.getByRole('region', { name: /^Video de la rifa/ });
const info = () => document.querySelector('.cw-des__arriba') as HTMLElement;
const acciones = () => document.querySelector('.cw-des__acciones') as HTMLElement;
const anuncio = () => document.querySelector('.cw-des > [role="status"]')?.textContent?.trim();
const avance = () => (document.querySelector('.cw-des__avance span') as HTMLElement).style.width;
const pastilla = () => document.querySelector('.cw-des__rapido');
/** «Más» tiene lo que se hace con el video: pausar, velocidad, no me interesa y reportar. */
const abrirMas = () => fireEvent.click(screen.getByRole('button', { name: 'Más' }));
const opcion = (nombre: RegExp) => within(screen.getByRole('group', { name: 'Opciones del video' })).getByRole('button', { name: nombre });
const fuiA = (e: ElementoDescubrir | undefined) => expect(h.replace).toHaveBeenLastCalledWith(`/descubrir?v=${e?.video.id}`, { scroll: false });

/** El video mide 300 × 600: tercios en 0–100, 100–200 y 200–300. */
function medirVideo() {
  vi.spyOn(zonaVideo(), 'getBoundingClientRect').mockReturnValue({
    left: 0, top: 0, right: 300, bottom: 600, width: 300, height: 600, x: 0, y: 0, toJSON: () => ({}),
  } as DOMRect);
}
const puntero = (x: number) => ({ pointerId: 1, button: 0, clientX: x, clientY: 300, pointerType: 'touch', isPrimary: true });
function tocar(x = 150) {
  fireEvent.pointerDown(zonaVideo(), puntero(x));
  fireEvent.pointerUp(zonaVideo(), puntero(x));
}

describe('C17 · avance automático', () => {
  it('pasa solo al siguiente video al terminar y lo anuncia', async () => {
    await montar();
    expect(elementos.length).toBeGreaterThan(2);
    pasar(dura(elementos[0]));
    fuiA(elementos[1]);
    expect(anuncio()).toBe(`Video 2 de ${elementos.length}`);
  });

  it('después del último muestra «Viste todos los videos»', async () => {
    await montar();
    for (let i = 1; i < elementos.length; i++) fireEvent.click(screen.getByRole('button', { name: 'Video siguiente' }));
    fuiA(elementos.at(-1));
    pasar(dura(elementos.at(-1)));
    expect(screen.getByRole('heading', { name: 'Viste todos los videos' })).toBeTruthy();
  });

  it('no avanza en pausa', async () => {
    await montar();
    abrirMas();
    fireEvent.click(opcion(/^Pausar/));
    expect(anuncio()).toBe('En pausa');
    const antes = avance();
    pasar(dura(elementos[0]) * 2);
    expect(h.replace).not.toHaveBeenCalled();
    expect(avance()).toBe(antes);
    expect(screen.getByRole('button', { name: 'Reproducir' })).toBeTruthy();
  });

  it('no avanza con un diálogo abierto (compartir): vuelve a empezar el video', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    pasar(dura(elementos[0]));
    expect(h.replace).not.toHaveBeenCalled();
    expect(avance()).toBe('0%');
  });

  it('no avanza con el menú «Más» abierto', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Más' }));
    expect(screen.getByRole('group', { name: 'Opciones del video' })).toBeTruthy();
    pasar(dura(elementos[0]));
    expect(h.replace).not.toHaveBeenCalled();
  });

  it('no avanza mientras se mantiene presionado', async () => {
    await montar();
    medirVideo();
    fireEvent.pointerDown(zonaVideo(), puntero(250));
    pasar(MANTENER_MS);
    expect(pastilla()).not.toBeNull();
    pasar(dura(elementos[0]));
    expect(h.replace).not.toHaveBeenCalled();
    fireEvent.pointerUp(zonaVideo(), puntero(250));
  });
});

describe('C17 · información que se oculta sola', () => {
  it('se ve al empezar, se oculta a los 4 s y un toque la muestra y otro la oculta', async () => {
    await montar();
    expect(info().hasAttribute('inert')).toBe(false);
    expect(acciones().hasAttribute('inert')).toBe(false);
    pasar(OCULTAR_INFO_MS - 100);
    expect(info().hasAttribute('inert')).toBe(false);
    pasar(200);
    expect(info().hasAttribute('inert')).toBe(true);
    expect(acciones().hasAttribute('inert')).toBe(true);
    expect(document.querySelector('.cw-des')?.classList.contains('is-info-oculta')).toBe(true);
    // La rifa y «Elegir números» siguen a mano (único botón verde, fuera de lo inerte).
    expect(screen.getByRole('complementary', { name: 'Rifa del video' }).closest('[inert]')).toBeNull();
    const comprar = screen.getByRole('link', { name: /^Elegir números/ });
    expect(comprar.closest('[inert]')).toBeNull();
    expect(document.querySelectorAll('.cl-btn--compra')).toHaveLength(1);

    tocar();
    expect(info().hasAttribute('inert')).toBe(false);
    tocar();
    expect(info().hasAttribute('inert')).toBe(true);
  });

  it('cada interacción reinicia la cuenta de 4 s', async () => {
    await montar();
    pasar(3000);
    fireEvent.pointerDown(document.querySelector('.cw-des__panel') as HTMLElement, puntero(10));
    pasar(3000);
    expect(info().hasAttribute('inert')).toBe(false);
    pasar(1100);
    expect(info().hasAttribute('inert')).toBe(true);
  });

  it('mover el ratón sobre el video la muestra', async () => {
    await montar();
    pasar(OCULTAR_INFO_MS + 100);
    expect(info().hasAttribute('inert')).toBe(true);
    fireEvent.pointerMove(zonaVideo(), { pointerType: 'mouse', clientX: 100, clientY: 100, pointerId: 2 });
    fireEvent.pointerMove(zonaVideo(), { pointerType: 'mouse', clientX: 120, clientY: 110, pointerId: 2 });
    expect(info().hasAttribute('inert')).toBe(false);
  });

  it('la franja legal y la barra de avance siempre están y nunca quedan inertes', async () => {
    await montar();
    const legal = () => document.querySelector('.cw-des__legal') as HTMLElement;
    expect(legal().textContent?.replace(/\u00a0/g, ' ')).toBe('Verificada por Clover · +18 · Juega con responsabilidad');
    const barra = () => document.querySelector('.cw-des__avance') as HTMLElement;
    for (const visible of [true, false]) {
      if (!visible) pasar(OCULTAR_INFO_MS + 100);
      expect(info().hasAttribute('inert')).toBe(!visible);
      for (const el of [legal(), barra()]) {
        expect(el.closest('[inert]')).toBeNull();
      }
    }
  });
});

describe('C17 · mantener presionado', () => {
  it('un costado reproduce a 2× con la pastilla y vuelve a 1× al soltar', async () => {
    await montar();
    medirVideo();
    for (const x of [30, 270]) {
      fireEvent.pointerDown(zonaVideo(), puntero(x));
      pasar(MANTENER_MS);
      expect(pastilla()?.textContent).toBe('2×');
      expect(anuncio()).toBe('Velocidad 2×');
      // A 2× el video va el doble de rápido: 2 s de reloj = 4 s de video.
      const antes = parseInt(avance(), 10);
      pasar(2000);
      const duracion = elementos[0]?.video.duracion ?? 1;
      expect(parseInt(avance(), 10) - antes).toBeGreaterThanOrEqual(Math.floor((4 / duracion) * 100) - 1);
      fireEvent.pointerUp(zonaVideo(), puntero(x));
      expect(pastilla()).toBeNull();
      expect(anuncio()).toBe('Velocidad 1×');
    }
    // Soltar después de mantener no cuenta como toque: la información sigue como estaba.
    expect(info().hasAttribute('inert')).toBe(false);
  });

  it('el centro pausa mientras dura la presión', async () => {
    await montar();
    medirVideo();
    fireEvent.pointerDown(zonaVideo(), puntero(150));
    pasar(MANTENER_MS);
    expect(anuncio()).toBe('En pausa');
    const antes = avance();
    pasar(5000);
    expect(avance()).toBe(antes);
    fireEvent.pointerUp(zonaVideo(), puntero(150));
    expect(anuncio()).toBe('Reproduciendo');
    pasar(2000);
    expect(avance()).not.toBe(antes);
    // No quedó en pausa: la opción sigue diciendo «Pausar».
    expect(screen.queryByRole('button', { name: 'Reproducir' })).toBeNull();
    abrirMas();
    expect(opcion(/^Pausar/)).toBeTruthy();
  });

  it('un toque corto no pausa: alterna la información', async () => {
    await montar();
    medirVideo();
    tocar(150);
    expect(info().hasAttribute('inert')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Reproducir' })).toBeNull();
  });
});

describe('C17 · teclado y accesibilidad', () => {
  it('Espacio pausa y reanuda sin desplazar la página', async () => {
    await montar();
    expect(fireEvent.keyDown(document.body, { key: ' ' })).toBe(false);
    expect(anuncio()).toBe('En pausa');
    expect(screen.getByRole('button', { name: 'Reproducir' })).toBeTruthy();
    expect(fireEvent.keyDown(document.body, { key: ' ' })).toBe(false);
    expect(anuncio()).toBe('Reproduciendo');
  });

  it('↑ y ↓ cambian de video', async () => {
    await montar();
    fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    fuiA(elementos[1]);
    expect(anuncio()).toBe(`Video 2 de ${elementos.length}`);
    fireEvent.keyDown(document.body, { key: 'ArrowUp' });
    fuiA(elementos[0]);
  });

  it('con Tab se llega a «Más» y desde ahí se cambia la velocidad, que dice en cuál va', async () => {
    await montar();
    pasar(OCULTAR_INFO_MS + 100);
    expect(info().hasAttribute('inert')).toBe(true);
    // Al usar el teclado la información vuelve antes de que el foco se mueva.
    fireEvent.keyDown(document.body, { key: 'Tab' });
    const mas = screen.getByRole('button', { name: 'Más' });
    expect(mas.closest('[inert]')).toBeNull();
    expect(mas.tabIndex).toBe(0);
    mas.focus();
    fireEvent.click(mas);
    expect(opcion(/^Velocidad/).textContent).toContain('1×');
    fireEvent.click(opcion(/^Velocidad/));
    expect(pastilla()).not.toBeNull();
    expect(anuncio()).toBe('Velocidad 2×');
  });

  it('navegando con teclado la información no se oculta ni avanza sola', async () => {
    await montar();
    fireEvent.keyDown(document.body, { key: 'Tab' });
    pasar(dura(elementos[0]) + OCULTAR_INFO_MS);
    expect(info().hasAttribute('inert')).toBe(false);
    expect(h.replace).not.toHaveBeenCalled();
    // Al volver al puntero, todo vuelve a ser automático.
    fireEvent.pointerDown(document.body, puntero(0));
    pasar(OCULTAR_INFO_MS + 100);
    expect(info().hasAttribute('inert')).toBe(true);
  });

  it('con «reducir movimiento» no se oculta ni avanza solo', async () => {
    window.matchMedia = ((q: string) => ({
      matches: q.includes('prefers-reduced-motion'),
      media: q,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    await montar();
    // Empieza en pausa (sin reproducción automática); al reproducir, tampoco se oculta ni pasa solo.
    fireEvent.click(screen.getByRole('button', { name: 'Reproducir' }));
    pasar(dura(elementos[0]) + OCULTAR_INFO_MS);
    expect(info().hasAttribute('inert')).toBe(false);
    expect(h.replace).not.toHaveBeenCalled();
  });
});
