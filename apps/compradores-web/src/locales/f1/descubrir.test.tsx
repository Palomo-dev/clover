/**
 * C17 · Descubrir: reproducción automática, información que se oculta sola, gestos de mantener presionado,
 * teclado y «reducir movimiento». Con temporizadores falsos y el repositorio de ejemplo (sin latencia).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { ElementoDescubrir, PropuestaGusto, RepositorioCompradores } from '@clover/datos-compradores';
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

let elementos: ElementoDescubrir[] = [];
const matchMediaOriginal = window.matchMedia;

beforeEach(async () => {
  h.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false });
  h.replace.mockClear();
  h.consulta = '';
  h.comprador = null;
  window.sessionStorage.clear();
  window.localStorage.removeItem('clover-lugar');
  elementos = await h.repo.descubrir();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.matchMedia = matchMediaOriginal;
});

const enCali = () =>
  window.localStorage.setItem('clover-lugar', JSON.stringify({ elegida: { municipio: '76001', nombre: 'Cali', departamento: 'Valle del Cauca', origen: 'elegida' }, recientes: [] }));

async function montar() {
  const r = render(<Descubrir />);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  return r;
}

/** Deja llegar lo que se pidió (la otra página, una respuesta). */
const llegar = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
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
    expect(anuncio()).toBe('Video 2');
  });

  it('después del último muestra «Viste todos los videos»', async () => {
    await montar();
    for (let i = 1; i < elementos.length; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Video siguiente' }));
      await llegar();
    }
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
    expect(anuncio()).toBe('Video 2');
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

/** Un repositorio con estas páginas de videos `v1`, `v2`… Cada página puede fallar o quedarse esperando. */
function conPaginas(paginas: number[], cambio: (e: ElementoDescubrir, n: number) => ElementoDescubrir = (e) => e) {
  const total = paginas.reduce((a, b) => a + b, 0);
  const todos = Array.from({ length: total }, (_, i) => {
    const e = elementos[i % elementos.length] as ElementoDescubrir;
    return cambio({ ...e, video: { ...e.video, id: `v${i + 1}` }, rifa: { ...e.rifa, id: `r${i + 1}`, nombre: `Rifa ${i + 1}` } }, i + 1);
  });
  const pedir = vi.fn(async ({ cursor }: { cursor?: string } = {}) => {
    const n = Number(cursor ?? 0);
    const desde = paginas.slice(0, n).reduce((a, b) => a + b, 0);
    return { items: todos.slice(desde, desde + (paginas[n] ?? 0)), ...(n + 1 < paginas.length ? { cursor: String(n + 1) } : {}) };
  });
  h.repo = { ...h.repo, descubrirPagina: pedir };
  return pedir;
}
const siguienteVideo = async () => {
  fireEvent.keyDown(document.body, { key: 'ArrowDown' });
  await llegar();
};
const enPantalla = () => zonaVideo().getAttribute('aria-label')?.match(/Rifa (\d+)/)?.[1];

describe('C17 · por páginas', () => {
  it('pide la otra página cuando faltan cinco y sigue en el mismo video', async () => {
    const pedir = conPaginas([8, 3]);
    await montar();
    await siguienteVideo();
    expect(pedir).toHaveBeenCalledTimes(1);
    await siguienteVideo();
    expect(pedir.mock.calls.map(([p]) => p?.cursor)).toEqual([undefined, '1']);
    expect(enPantalla()).toBe('3');
    for (let i = 0; i < 8; i++) await siguienteVideo();
    expect(enPantalla()).toBe('11');
    await siguienteVideo();
    expect(screen.getByRole('heading', { name: 'Viste todos los videos' })).toBeTruthy();
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it('si falla la otra página, lo cargado sigue y al final se puede reintentar', async () => {
    const pedir = conPaginas([2, 2]);
    const bien = pedir.getMockImplementation() as NonNullable<ReturnType<typeof pedir.getMockImplementation>>;
    pedir.mockImplementation(async (p) => {
      if (p?.cursor) throw new Error('sin red');
      return bien(p);
    });
    await montar();
    expect(enPantalla()).toBe('1');
    await siguienteVideo();
    expect(enPantalla()).toBe('2');
    await siguienteVideo();
    expect(screen.queryByRole('heading', { name: 'Viste todos los videos' })).toBeNull();
    expect(within(screen.getByRole('alert')).getByRole('heading', { name: 'No cargaron más videos' })).toBeTruthy();
    pedir.mockImplementation(bien);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await llegar();
    expect(enPantalla()).toBe('3');
    fireEvent.keyDown(document.body, { key: 'ArrowUp' });
    expect(enPantalla()).toBe('2');
  });

  it('mientras llega la otra página lo dice y luego sigue solo, sin decir que se acabaron', async () => {
    const pedir = conPaginas([1, 1]);
    const bien = pedir.getMockImplementation() as NonNullable<ReturnType<typeof pedir.getMockImplementation>>;
    let soltar = () => {};
    pedir.mockImplementation(async (p) => {
      if (p?.cursor) await new Promise<void>((r) => (soltar = r));
      return bien(p);
    });
    await montar();
    await siguienteVideo();
    expect(document.querySelector('.cw-des__espera')?.textContent).toBe('Cargando más videos');
    expect(anuncio()).toBe('Cargando más videos');
    expect(screen.queryByRole('heading', { name: 'Viste todos los videos' })).toBeNull();
    soltar();
    await llegar();
    expect(enPantalla()).toBe('2');
    expect(anuncio()).toBe('Video 2');
  });

  it('sin ciudad dice por qué no hay videos y deja elegirla; con ella se piden los de allá', async () => {
    const pedir = conPaginas([0]);
    await montar();
    expect(screen.getByRole('heading', { name: 'Solo ves los videos de todo el país' })).toBeTruthy();
    expect(pedir).toHaveBeenLastCalledWith({});
    fireEvent.click(screen.getByRole('button', { name: 'Elegir mi ciudad' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    enCali();
    await act(async () => void window.dispatchEvent(new Event('storage')));
    await llegar();
    expect(pedir).toHaveBeenLastCalledWith({ municipio: '76001' });
  });

  it('sin ningún video publicado no dice que los viste todos', async () => {
    enCali();
    conPaginas([0]);
    await montar();
    expect(screen.queryByRole('heading', { name: 'Viste todos los videos' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Todavía no hay videos' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Volver a empezar' })).toBeNull();
    expect([...document.querySelectorAll('.cw-des__estado .cl-btn')].map((b) => b.textContent)).toEqual(['Ver rifas', 'Mis gustos']);
  });

  it('«Volver a empezar» pide la primera página otra vez', async () => {
    const pedir = conPaginas([1]);
    await montar();
    await siguienteVideo();
    // Es el único botón principal; lo demás queda secundario.
    expect([...document.querySelectorAll('.cw-des__estado .cl-btn--compra')].map((b) => b.textContent)).toEqual(['Volver a empezar']);
    expect([...document.querySelectorAll('.cw-des__estado .cl-btn--secundario')].map((b) => b.textContent)).toEqual(['Ver rifas', 'Mis gustos']);
    expect(screen.getByText('Puedes verlos otra vez, mirar más rifas o ajustar lo que te gusta.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Volver a empezar' }));
    await llegar();
    expect(pedir.mock.calls.map(([p]) => p?.cursor)).toEqual([undefined, undefined]);
    expect(enPantalla()).toBe('1');
  });

  it('un enlace a un video que no viene en la primera página lo abre de primero', async () => {
    h.consulta = 'v=v9';
    conPaginas([2]);
    const suyo = { ...(elementos[0] as ElementoDescubrir) };
    h.repo = { ...h.repo, videoDescubrir: vi.fn(async () => ({ ...suyo, video: { ...suyo.video, id: 'v9' }, rifa: { ...suyo.rifa, nombre: 'Rifa 9' } })) };
    await montar();
    expect(enPantalla()).toBe('9');
    await siguienteVideo();
    expect(enPantalla()).toBe('1');
  });

  it('«No me interesa» lo quita y sigue en el que venía; «Deshacer» lo devuelve a su lugar', async () => {
    h.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
    h.comprador = { id: 'yo' };
    const porQue = await h.repo.porQueVideo(elementos[0]?.video.id ?? '');
    conPaginas([3]);
    h.repo = { ...h.repo, porQueVideo: async () => porQue, noMeInteresa: async () => ({ mensaje: 'Listo.', deshacer: 'm1' }), deshacerNoInteresa: vi.fn(async () => {}) };
    await montar();
    await siguienteVideo();
    abrirMas();
    fireEvent.click(opcion(/^No me interesa/));
    await llegar();
    fireEvent.click(within(screen.getByRole('dialog')).getByLabelText(/Solo este video/));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Listo' }));
    await llegar();
    expect(enPantalla()).toBe('3');
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    await llegar();
    expect(enPantalla()).toBe('2');
    fireEvent.keyDown(document.body, { key: 'ArrowUp' });
    expect(enPantalla()).toBe('1');
    // La rueda también cambia de video.
    pasar(1000);
    fireEvent.wheel(document.querySelector('.cw-des') as HTMLElement, { deltaY: 100 });
    expect(enPantalla()).toBe('2');
  });

  it('seguir y guardar cambian lo cargado, y si fallan vuelve a como estaba', async () => {
    conPaginas([2], (e) => ({ ...e, siguiendo: false, guardada: false }));
    h.repo = { ...h.repo, guardarRifa: vi.fn(async () => {}), seguir: vi.fn(async () => Promise.reject(new Error('sin red'))) };
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await llegar();
    expect(screen.getByRole('button', { name: 'Guardada' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Seguir' }));
    expect(screen.getByRole('button', { name: 'Siguiendo' })).toBeTruthy();
    await llegar();
    expect(screen.getByRole('button', { name: 'Seguir' })).toBeTruthy();
  });
});

/** Dos listas: la de «Para ti» y la de «Siguiendo», cada una por páginas de números de rifa. Los pares son de `R1`; los impares, de `R2`. */
function conPestanas(paraTi: number[][], siguiendo: number[][], siguen: string[] = ['R1']) {
  const uno = (n: number): ElementoDescubrir => {
    const e = elementos[0] as ElementoDescubrir;
    const id = n % 2 ? 'R2' : 'R1';
    return { ...e, siguiendo: siguen.includes(id), guardada: false, video: { ...e.video, id: `v${n}` }, rifa: { ...e.rifa, id: `r${n}`, nombre: `Rifa ${n}` }, rifador: { ...e.rifador, id } };
  };
  const pedir = vi.fn(async ({ cursor, pestana }: { cursor?: string; pestana?: string } = {}) => {
    const paginas = pestana === 'siguiendo' ? siguiendo : paraTi;
    const n = Number(cursor?.split('-')[1] ?? 0);
    return { items: (paginas[n] ?? []).map(uno), ...(n + 1 < paginas.length ? { cursor: `${pestana ?? 'para_ti'}-${n + 1}` } : {}) };
  });
  h.repo = { ...h.repo, descubrirPagina: pedir, seguir: vi.fn(async () => {}), guardarRifa: vi.fn(async () => {}) };
  return pedir;
}
const irA = async (nombre: 'Para ti' | 'Siguiendo') => {
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Videos' })).getByRole('link', { name: nombre }));
  await llegar();
};
const pulsar = async (nombre: string) => {
  fireEvent.click(screen.getByRole('button', { name: nombre }));
  await llegar();
};

describe('C17 · «Para ti» y «Siguiendo»', () => {
  it('cada pestaña pide lo suyo con su cursor, y «Siguiendo» solo se pide al abrirla', async () => {
    const pedir = conPestanas([[1, 2, 3, 4, 5, 6, 7, 8], [9]], [[2, 4, 6, 8, 10, 12, 14], [16]]);
    await montar();
    expect(pedir.mock.calls.map(([p]) => p)).toEqual([{}]);
    await irA('Siguiendo');
    expect(enPantalla()).toBe('2');
    expect(pedir.mock.calls.slice(1).map(([p]) => p)).toEqual([{ pestana: 'siguiendo' }]);
    await siguienteVideo();
    expect(pedir.mock.calls.slice(2).map(([p]) => p)).toEqual([{ pestana: 'siguiendo', cursor: 'siguiendo-1' }]);
    await irA('Para ti');
    await siguienteVideo();
    await siguienteVideo();
    expect(pedir.mock.calls.slice(3).map(([p]) => p)).toEqual([{ cursor: 'para_ti-1' }]);
  });

  it('al volver a una pestaña siguen sus videos y su lugar, sin pedir de nuevo', async () => {
    const pedir = conPestanas([[1, 2, 3]], [[4, 6, 8]]);
    await montar();
    await siguienteVideo();
    await irA('Siguiendo');
    await siguienteVideo();
    await siguienteVideo();
    expect(enPantalla()).toBe('8');
    await irA('Para ti');
    expect(enPantalla()).toBe('2');
    await irA('Siguiendo');
    expect(enPantalla()).toBe('8');
    expect(pedir).toHaveBeenCalledTimes(2);
  });

  it('guardar en una se ve en la otra', async () => {
    conPestanas([[2, 1]], [[2, 4]]);
    await montar();
    await irA('Siguiendo');
    await pulsar('Guardar');
    await irA('Para ti');
    expect(enPantalla()).toBe('2');
    expect(screen.getByRole('button', { name: 'Guardada' })).toBeTruthy();
    await pulsar('Guardada');
    await irA('Siguiendo');
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeTruthy();
  });

  it('dejar de seguir quita sus videos de «Siguiendo» de inmediato y pasa al que sigue', async () => {
    conPestanas([[2, 1]], [[1, 2, 4, 3]], ['R1', 'R2']);
    await montar();
    await irA('Siguiendo');
    await siguienteVideo();
    expect(enPantalla()).toBe('2');
    h.repo.seguir = vi.fn(() => new Promise<void>(() => {}));
    await pulsar('Siguiendo');
    expect(enPantalla()).toBe('3');
    fireEvent.keyDown(document.body, { key: 'ArrowUp' });
    expect(enPantalla()).toBe('1');
    await irA('Para ti');
    expect(enPantalla()).toBe('2');
    expect(screen.getByRole('button', { name: 'Seguir' })).toBeTruthy();
  });

  it('seguir a alguien en «Para ti» trae sus videos a «Siguiendo», aunque antes estuviera vacía', async () => {
    const pedir = conPestanas([[1, 2]], [[]], []);
    await montar();
    await irA('Siguiendo');
    expect(screen.getByRole('heading', { name: 'Aún no sigues a nadie' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver videos para ti' }));
    await llegar();
    expect(enPantalla()).toBe('1');
    const antes = pedir.getMockImplementation() as NonNullable<ReturnType<typeof pedir.getMockImplementation>>;
    pedir.mockImplementation(async (p) => {
      const r = await antes(p?.pestana === 'siguiendo' ? {} : p);
      return p?.pestana === 'siguiendo' ? { items: r.items.filter((e) => e.rifador.id === 'R2').map((e) => ({ ...e, siguiendo: true })) } : r;
    });
    await pulsar('Seguir');
    await irA('Siguiendo');
    expect(enPantalla()).toBe('1');
    expect(screen.getByRole('button', { name: 'Siguiendo' })).toBeTruthy();
  });

  it('si ya tenía videos, los de quien acaba de seguir quedan después y el lugar no se mueve', async () => {
    conPestanas([[1, 2]], [[4, 6]]);
    await montar();
    await irA('Siguiendo');
    await siguienteVideo();
    await irA('Para ti');
    await pulsar('Seguir');
    await irA('Siguiendo');
    expect(enPantalla()).toBe('6');
    await siguienteVideo();
    expect(enPantalla()).toBe('1');
  });

  it('si lo que llega viene vacío y quedan más, no lo llama falla de conexión: deja seguir buscando', async () => {
    const pedir = conPestanas([[1]], [[], [], [], [2]]);
    await montar();
    await irA('Siguiendo');
    expect(pedir).toHaveBeenCalledTimes(4);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Aún no sigues a nadie' })).toBeNull();
    await pulsar('Buscar más');
    expect(enPantalla()).toBe('2');
  });

  it('«No me interesa» lo quita de las dos y «Deshacer» lo devuelve a las dos', async () => {
    const conCuenta = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
    h.repo = conCuenta;
    h.comprador = { id: 'yo' };
    const porQue = await conCuenta.porQueVideo(elementos[0]?.video.id ?? '');
    conPestanas([[1, 2, 3]], [[4, 2, 6]]);
    h.repo = { ...h.repo, porQueVideo: async () => porQue, noMeInteresa: async () => ({ mensaje: 'Listo.', deshacer: 'm1' }), deshacerNoInteresa: vi.fn(async () => {}) };
    await montar();
    await siguienteVideo();
    await irA('Siguiendo');
    await siguienteVideo();
    abrirMas();
    fireEvent.click(opcion(/^No me interesa/));
    await llegar();
    fireEvent.click(within(screen.getByRole('dialog')).getByLabelText(/Solo este video/));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Listo' }));
    await llegar();
    expect(enPantalla()).toBe('6');
    await irA('Para ti');
    expect(enPantalla()).toBe('3');
    await pulsar('Deshacer');
    expect(enPantalla()).toBe('2');
    await irA('Siguiendo');
    fireEvent.keyDown(document.body, { key: 'ArrowUp' });
    expect(enPantalla()).toBe('2');
  });
});

describe('C17 · video real y vistas', () => {
  const play = vi.fn(async () => {});
  const pause = vi.fn();
  beforeEach(() => {
    play.mockReset().mockImplementation(async () => {});
    pause.mockReset();
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause);
  });
  const conFuente = (e: ElementoDescubrir, n: number) => ({ ...e, video: { ...e.video, fuente: `/videos/${n}.mp4` } });
  const elVideo = () => document.querySelector('video') as HTMLVideoElement;
  function va(segundo: number, duracion = 30) {
    const v = elVideo();
    Object.defineProperty(v, 'currentTime', { configurable: true, writable: true, value: segundo });
    Object.defineProperty(v, 'duration', { configurable: true, value: duracion });
    fireEvent.timeUpdate(v);
  }
  function conVista(propuesta: PropuestaGusto | null = null) {
    const registrarVista = vi.fn(async (_id: string, _v: { segundos: number; salida: string }) => propuesta);
    h.repo = { ...h.repo, registrarVista };
    return registrarVista;
  }
  function ocultar(oculta: boolean) {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(oculta);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
  }
  const MOTOS: PropuestaGusto = { categoria: 'motos', nombre: 'Motos', texto: 'Has visto varias motos, ¿quieres ver más?' };

  it('con fuente reproduce de verdad, sin sonido al empezar, y la barra sigue al video', async () => {
    conPaginas([2], conFuente);
    await montar();
    expect(elVideo().getAttribute('src')).toBe('/videos/1.mp4');
    expect(elVideo().muted).toBe(true);
    expect(elVideo().playsInline ?? elVideo().hasAttribute('playsinline')).toBe(true);
    expect(play).toHaveBeenCalled();
    pasar(3000);
    expect(avance()).toBe('0%');
    va(15);
    expect(avance()).toBe('50%');
    fireEvent.click(screen.getByRole('button', { name: 'Activar sonido' }));
    expect(elVideo().muted).toBe(false);
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(pause).toHaveBeenCalled();
  });

  it('al terminar pasa al siguiente; si no puede pasar solo, vuelve a empezar', async () => {
    conPaginas([2], conFuente);
    await montar();
    fireEvent.ended(elVideo());
    expect(enPantalla()).toBe('2');
    fireEvent.keyDown(document.body, { key: 'Tab' });
    va(30);
    play.mockClear();
    fireEvent.ended(elVideo());
    expect(enPantalla()).toBe('2');
    expect(elVideo().currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('si el navegador no deja reproducir solo, queda el botón «Reproducir»', async () => {
    play.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
    conPaginas([1], conFuente);
    await montar();
    expect(screen.getByRole('button', { name: 'Reproducir' })).toBeTruthy();
  });

  it('cuenta cada video una vez al salir, con el segundo real', async () => {
    conPaginas([3], conFuente);
    const registrarVista = conVista();
    await montar();
    va(4.6);
    pasar(5000);
    expect(registrarVista).not.toHaveBeenCalled();
    await siguienteVideo();
    va(1.2);
    pasar(1200);
    await siguienteVideo();
    va(9);
    pasar(9000);
    cleanup();
    expect(registrarVista.mock.calls).toEqual([
      ['v1', { segundos: 4, salida: 'otra' }],
      ['v2', { segundos: 1, salida: 'deslizo' }],
      ['v3', { segundos: 9, salida: 'otra' }],
    ]);
  });

  it('esconder la pestaña cuenta y detiene el video; al volver empieza otra cuenta', async () => {
    conPaginas([2], conFuente);
    const registrarVista = conVista();
    await montar();
    va(6);
    pause.mockClear();
    ocultar(true);
    expect(registrarVista).toHaveBeenCalledTimes(1);
    expect(pause).toHaveBeenCalled();
    va(7);
    ocultar(false);
    va(8);
    cleanup();
    expect(registrarVista.mock.calls.map(([id, v]) => [id, v.segundos])).toEqual([['v1', 6], ['v1', 8]]);
  });

  it('sin fuente, o si el video no carga, sigue como antes y no cuenta nada', async () => {
    conPaginas([3], (e, n) => (n === 1 ? e : conFuente(e, n)));
    const registrarVista = conVista();
    await montar();
    expect(document.querySelector('video')).toBeNull();
    pasar(5000);
    await siguienteVideo();
    fireEvent.error(elVideo());
    expect(document.querySelector('video')).toBeNull();
    fireEvent.pointerDown(document.body, puntero(0));
    pasar(3000);
    expect(avance()).not.toBe('0%');
    cleanup();
    expect(registrarVista).not.toHaveBeenCalled();
  });

  it('en un combo con video real los premios se leen, pero no son botones que parezcan cambiar el video', async () => {
    const base = elementos[0] as ElementoDescubrir;
    const premios3 = ['Moto', 'Nevera', 'Televisor'].map((nombre, i) => ({ id: `p${i}`, orden: i + 1, nombre, valor: 1_000_000 }));
    const combo: ElementoDescubrir = { ...base, rifa: { ...base.rifa, esCombo: true, premios: premios3 } };
    conPaginas([2], (e, n) => (n === 1 ? conFuente({ ...combo, video: e.video }, n) : { ...combo, video: e.video }));
    await montar();
    const premios = () => screen.getAllByRole('group', { name: 'Premios del combo' })[0] as HTMLElement;
    expect(premios().children).toHaveLength(3);
    expect(within(premios()).queryAllByRole('button')).toEqual([]);
    expect(premios().querySelector('.is-activo')).toBeNull();
    // Sin video se ven las fotos: ahí sí cambian con el botón.
    await siguienteVideo();
    const segundo = within(premios()).getAllByRole('button')[1] as HTMLElement;
    fireEvent.click(segundo);
    expect(segundo.getAttribute('aria-pressed')).toBe('true');
  });

  it('en un combo, tocar un premio lleva el video a donde sale; se marca el que se está viendo', async () => {
    const base = elementos[0] as ElementoDescubrir;
    const rifa = { ...base.rifa, esCombo: true, premios: ['Moto', 'Nevera', 'Televisor'].map((nombre, i) => ({ id: `p${i}`, orden: i + 1, nombre, valor: 1_000_000 })) };
    const premios = [{ premioId: 'p0', desde: 0, hasta: 12 }, { premioId: 'p2', desde: 12, hasta: 30 }];
    conPaginas([1], (e, n) => conFuente({ ...base, rifa, video: { ...e.video, premios } }, n));
    const registrarVista = conVista();
    await montar();
    va(5);
    const chips = () => screen.getAllByRole('group', { name: 'Premios del combo' })[0] as HTMLElement;
    const marcados = () => within(chips()).getAllByRole('button').map((b) => b.getAttribute('aria-pressed'));
    // De la nevera no se sabe cuándo sale: no es botón.
    expect(marcados()).toEqual(['true', 'false']);
    fireEvent.click(within(chips()).getAllByRole('button')[1] as HTMLElement);
    expect(elVideo().currentTime).toBe(12);
    va(20);
    expect(marcados()).toEqual(['false', 'true']);
    cleanup();
    expect(registrarVista.mock.calls).toEqual([['v1', { segundos: 20, salida: 'deslizo', premioId: 'p2' }]].map(([id, v]) => [id, { ...(v as object), salida: 'otra' }]));
  });

  const tarjeta = () => screen.queryByRole('group', { name: 'Propuesta' });
  async function hastaLaPropuesta(responder: RepositorioCompradores['responderPropuesta']) {
    conPaginas([4], conFuente);
    conVista(MOTOS);
    h.repo = { ...h.repo, responderPropuesta: responder };
    await montar();
    va(9);
    await siguienteVideo();
  }

  it('la propuesta sale sobre el video, sin pausarlo, y al contestar dice lo que responde el servidor', async () => {
    const responder = vi.fn(async () => 'Listo. Te mostraremos más motos.');
    await hastaLaPropuesta(responder);
    const caja = tarjeta() as HTMLElement;
    expect(within(caja).getByRole('status').textContent).toBe(MOTOS.texto);
    expect(screen.queryByRole('button', { name: 'Reproducir' })).toBeNull();
    expect(caja.querySelector('.cl-btn--compra')).toBeNull();
    // Tocarla no cuenta como tocar el video.
    fireEvent.pointerDown(caja, puntero(20));
    fireEvent.pointerUp(caja, puntero(20));
    expect(info().hasAttribute('inert')).toBe(false);
    fireEvent.click(within(caja).getByRole('button', { name: 'Sí, más' }));
    await llegar();
    expect(responder).toHaveBeenCalledWith('motos', 'si');
    expect(tarjeta()).toBeNull();
    expect(screen.getByText('Listo. Te mostraremos más motos.')).toBeTruthy();
    // Una sola por sesión de uso, aunque llegue otra o se vuelva a abrir la pantalla.
    va(9);
    await siguienteVideo();
    expect(tarjeta()).toBeNull();
    cleanup();
    await montar();
    va(9);
    await siguienteVideo();
    expect(tarjeta()).toBeNull();
  });

  it('la X la cierra como ignorada, y si no se pudo guardar la respuesta la tarjeta sigue', async () => {
    const responder = vi.fn(async (_c: string, r: string) => {
      if (r === 'no') throw new Error('sin red');
      return 'Listo.';
    });
    await hastaLaPropuesta(responder);
    fireEvent.click(screen.getByRole('button', { name: 'No, gracias' }));
    await llegar();
    expect(tarjeta()).not.toBeNull();
    expect(screen.getByText('No pudimos guardar tu respuesta. Intenta otra vez.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar la propuesta' }));
    await llegar();
    expect(responder).toHaveBeenLastCalledWith('motos', 'ignorada');
    expect(tarjeta()).toBeNull();
  });
});

describe('C17 · compartidos', () => {
  const portapapeles = (writeText: () => Promise<void>) => vi.stubGlobal('navigator', Object.assign(Object.create(window.navigator, { languages: { value: ['es-CO'] } }), { clipboard: { writeText } }));
  afterEach(() => vi.unstubAllGlobals());

  it('con el compartir del celular se cuenta si terminó, no si se canceló', async () => {
    const registrarCompartido = vi.fn(async () => {});
    h.repo = { ...h.repo, registrarCompartido };
    window.matchMedia = ((q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    const share = vi.fn<() => Promise<void>>().mockRejectedValueOnce(new DOMException('cancelado', 'AbortError')).mockResolvedValue();
    vi.stubGlobal('navigator', Object.assign(Object.create(window.navigator, { languages: { value: ['es-CO'] } }), { share }));
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    await llegar();
    expect(registrarCompartido).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    await llegar();
    expect(registrarCompartido.mock.calls).toEqual([[elementos[0]?.video.id]]);
  });

  it('se cuenta al copiar el enlace, no al abrir el diálogo ni si no se pudo copiar', async () => {
    const registrarCompartido = vi.fn(async () => Promise.reject(new Error('sin red')));
    h.repo = { ...h.repo, registrarCompartido };
    const copiar = vi.fn(async () => Promise.reject(new Error('sin permiso')));
    portapapeles(copiar);
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copiar' }));
    await llegar();
    expect(registrarCompartido).not.toHaveBeenCalled();
    portapapeles(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Copiar' }));
    await llegar();
    expect(registrarCompartido.mock.calls).toEqual([[elementos[0]?.video.id]]);
    // Falló el registro: a la persona solo se le dice que se copió.
    expect(screen.getByRole('button', { name: 'Copiado' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
