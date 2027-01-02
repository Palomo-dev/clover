/**
 * El en vivo de un rifador en la web: antes, al aire, reconectando y después; comentar, me gusta, recordar, reportar y
 * elegir boleto; la lista en Rifas y la entrada en la ficha; y que el pulso se detiene con la pestaña oculta.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ErrorDatos, type PaginaVivo, type PulsoAlAire, type PulsoVivo, type RepositorioCompradores, type TuControl } from '@clover/datos-compradores';
import { crearRepositorioEjemplo, type EscenaVivo, type OpcionesVivoEjemplo } from '@clover/datos-compradores/ejemplo';

const MOTO = 'moto-yamaha-mt03';
const RUTA = `/rifas/${MOTO}/en-vivo`;
const h = vi.hoisted(() => ({
  repo: null as unknown as RepositorioCompradores,
  comprador: { id: 'laura', alias: 'laura.restrepo', nombre: 'Laura' } as { id: string; alias: string; nombre: string } | null,
  push: vi.fn(),
  hls: [] as { fuente: string; suelto: boolean }[],
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: h.push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ rifa: 'moto-yamaha-mt03' }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/rifas/moto-yamaha-mt03/en-vivo',
}));
vi.mock('next/link', () => ({
  default: ({ href, children, scroll: _s, prefetch: _p, ...resto }: { href: string; children: ReactNode; scroll?: boolean; prefetch?: boolean }) => (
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
vi.mock('hls.js', () => ({
  default: class {
    static isSupported = () => true;
    static Events = { MANIFEST_PARSED: 'listo', ERROR: 'error' };
    yo = { fuente: '', suelto: false };
    constructor() {
      h.hls.push(this.yo);
    }
    on() {}
    loadSource(f: string) {
      this.yo.fuente = f;
    }
    attachMedia() {}
    destroy() {
      this.yo.suelto = true;
    }
  },
}));

import { ProveedorControl } from '@/datos/control';
import { ListaAvisos } from '@/locales/cuenta2026/avisos';
import { EnVivoEnRifas, EntradaEnVivo } from './lista';
import { PaginaEnVivo } from './pagina';

const SENAL = 'https://stream.ejemplo.com/uno.m3u8';
let pulso: ReturnType<typeof vi.fn>;

/** Repositorio de ejemplo con la moto en una escena; `cambia` reemplaza métodos. */
function poner(escena: EscenaVivo, mas: OpcionesVivoEjemplo = {}, cambia: Partial<RepositorioCompradores> = {}) {
  const base = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: h.comprador !== null, vivo: { escenas: { [MOTO]: escena }, video: SENAL, ...mas } });
  pulso = vi.fn(cambia.pulsoEnVivo ?? base.pulsoEnVivo.bind(base));
  h.repo = { ...base, ...cambia, pulsoEnVivo: pulso as unknown as RepositorioCompradores['pulsoEnVivo'] };
  return base;
}
const asentar = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));
const pasar = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
async function abrir() {
  const r = render(<PaginaEnVivo rifaId={MOTO} />, { wrapper: ProveedorControl });
  for (let i = 0; i < 6; i += 1) await asentar();
  return r;
}
function vista(estado: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => estado });
  document.dispatchEvent(new Event('visibilitychange'));
}
/** El título de la página; la barra de arriba del celular tiene el suyo. */
const tituloPagina = () => document.querySelector('main h1')!;
const escribir = (texto: string) => {
  const campo = screen.getByRole('textbox', { name: 'Escribe un comentario' });
  fireEvent.change(campo, { target: { value: texto } });
  fireEvent.submit(campo.closest('form')!);
  return campo as HTMLInputElement;
};

beforeEach(() => {
  h.comprador = { id: 'laura', alias: 'laura.restrepo', nombre: 'Laura' };
  h.push.mockClear();
  h.hls.length = 0;
  window.sessionStorage.clear();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockReturnValue(undefined);
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2027-01-05T10:00:00-05:00') });
});
afterEach(() => {
  cleanup();
  vista('visible');
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('con mucha gente mirando', () => {
  const MUCHA = { unoDe: 40, cadaMs: 5_000, conectados: 96_000 };
  /** Página y pulso con N = 40; lo de quien mira, pendiente. */
  async function llena(cambia: Partial<RepositorioCompradores> = {}) {
    const base = poner('en_vivo');
    const p = await base.enVivo(MOTO);
    const { rifa } = await base.rifa(MOTO);
    const conMucha = (x: PulsoVivo): PulsoVivo => (x.enVivo ? { ...x, ...MUCHA } : x);
    const { mio, ...sinMio } = p;
    poner('en_vivo', {}, {
      enVivo: async () => ({ ...sinMio, ahora: conMucha(p.ahora), mioPendiente: true, ficha: rifa }),
      pulsoEnVivo: async (id) => conMucha(await base.pulsoEnVivo(id)),
      mioEnVivo: async () => ({ ...mio!, sigue: true }),
      ...cambia,
    });
  }

  it('pide el pulso más espaciado, y la ficha y lo suyo no salen al entrar', async () => {
    await llena();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const [rifa, rifador, mio] = (['rifa', 'rifador', 'mioEnVivo'] as const).map((m) => vi.spyOn(h.repo, m));
    await abrir();
    expect(screen.getByText(/96\.000/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Elegir boleto' })).toHaveLength(1);
    await pasar(10_100);
    expect(pulso).toHaveBeenCalledTimes(2);
    expect([rifa, rifador, mio].map((f) => f!.mock.calls.length)).toEqual([0, 0, 0]);
    expect(screen.getByRole('button', { name: 'Seguir' })).toBeTruthy();
    await pasar(200_000);
    expect(mio).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Siguiendo' })).toBeTruthy();
  });

  describe('mientras no se sabe si se autoexcluyó', () => {
    const NIVEL = /^(Verificada por Clover|5 garantías) ·/;
    const seOfrece = () => [screen.queryByRole('button', { name: 'Elegir boleto' }), screen.queryByRole('link', { name: 'Elegir boleto' }), screen.queryByText(NIVEL)].map(Boolean);
    const nunca = () => new Promise<never>(() => undefined);
    const falla = async () => Promise.reject(new ErrorDatos('sin_conexion', 'Sin conexión'));
    const excluida = async () => ({ ...(await crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true }).control()), estado: 'autoexclusion' }) as TuControl;
    beforeEach(() => void vi.spyOn(Math, 'random').mockReturnValue(0.5));

    it('no hay ficha ni compra; aparecen apenas responde', async () => {
      let responder: (c: TuControl) => void = () => undefined;
      await llena({ control: () => new Promise<TuControl>((r) => (responder = r)) });
      const libre = await crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true }).control();
      await abrir();
      await pasar(20_000);
      expect(seOfrece()).toEqual([false, false, false]);
      await act(async () => responder(libre));
      expect(seOfrece()).toEqual([true, false, true]);
    });

    it('si no se pudo saber, tampoco, y se pregunta pronto', async () => {
      await llena({ control: falla, mioEnVivo: falla });
      const mio = vi.spyOn(h.repo, 'mioEnVivo');
      await abrir();
      await pasar(31_000);
      expect(mio).toHaveBeenCalled();
      await pasar(600_000);
      expect(seOfrece()).toEqual([false, false, false]);
      mio.mockResolvedValue({ sigue: false, meGusta: false, recordar: false, puedeComentar: true, esMio: false, oculta: false });
      await pasar(65_000);
      expect(seOfrece()).toEqual([true, false, true]);
    });

    it('quien se autoexcluyó no la ve ni un momento; si tiene boletos de esa rifa, sí', async () => {
      const suyo = { sigue: false, meGusta: false, recordar: false, puedeComentar: true, esMio: false };
      await llena({ control: excluida, mioEnVivo: async () => ({ ...suyo, oculta: true }) });
      const { unmount } = await abrir();
      expect(seOfrece()).toEqual([false, false, false]);
      await pasar(61_000);
      expect(seOfrece()).toEqual([false, false, false]);
      unmount();
      await llena({ control: excluida, mioEnVivo: async () => ({ ...suyo, oculta: false }) });
      await abrir();
      await pasar(61_000);
      expect(seOfrece()).toEqual([false, false, true]);
      expect(screen.getByText('Autoexclusión activa')).toBeTruthy();
    });

    it('sin cuenta se ve de una vez', async () => {
      h.comprador = null;
      await llena({ control: nunca });
      await abrir();
      expect(seOfrece()).toEqual([true, false, true]);
    });
  });

  it('solo avisa que mira si cae en la muestra; si N baja, empieza a avisar', async () => {
    let n = 40;
    const base = poner('en_vivo');
    await llena({ pulsoEnVivo: async (id) => ({ ...(await base.pulsoEnVivo(id)), unoDe: n }) as PulsoVivo });
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const presencia = vi.spyOn(h.repo, 'presenciaEnVivo');
    await abrir();
    await pasar(31_000);
    expect(presencia).not.toHaveBeenCalled();
    n = 1;
    await pasar(6_000); // un pulso, y se dibuja con el N nuevo
    await pasar(25_000);
    expect(presencia).toHaveBeenCalledTimes(1);
  });

  it('el me gusta se ve al instante y se manda después; al salir se manda de una vez', async () => {
    await llena();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const dar = vi.spyOn(h.repo, 'meGustaEnVivo').mockResolvedValue(900);
    const { unmount } = await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Me gusta' }));
    expect(screen.getByRole('button', { name: 'Me gusta' }).getAttribute('aria-pressed')).toBe('true');
    await pasar(10_000);
    expect(dar).not.toHaveBeenCalled();
    unmount();
    await asentar();
    expect(dar).toHaveBeenCalledTimes(1);
  });

  it('al terminar, la página se vuelve a leer repartida y no todos a la vez', async () => {
    let fin = false;
    const base = poner('en_vivo');
    await llena({ pulsoEnVivo: async (id) => (fin ? { enVivo: false, estado: 'terminado' } : ({ ...(await base.pulsoEnVivo(id)), ...MUCHA } as PulsoVivo)) });
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const pagina = vi.spyOn(h.repo, 'enVivo');
    await abrir();
    fin = true;
    await pasar(5_100);
    expect(document.querySelector('.cv-senal')).toBeNull();
    expect(pagina).toHaveBeenCalledTimes(1);
    await pasar(200_000);
    expect(pagina).toHaveBeenCalledTimes(2);
  });
});

describe('antes del en vivo', () => {
  it('dice cuándo sale, deja recordarlo y quitarlo, y muestra el anterior', async () => {
    poner('programado', { grabacion: { video: 'https://stream.ejemplo.com/viejo.m3u8', fecha: '2027-01-02T19:00:00-05:00', duracionSegundos: 2280 } });
    const recordar = vi.spyOn(h.repo, 'recordarEnVivo');
    await abrir();
    expect(tituloPagina().textContent?.replace(/\u00A0/g, ' ')).toBe('Sale en vivo el sábado a las 7:00 p. m.');
    fireEvent.click(screen.getByRole('button', { name: 'Recordarme' }));
    await asentar();
    expect(recordar).toHaveBeenLastCalledWith(MOTO, true);
    fireEvent.click(screen.getByRole('button', { name: 'Te lo recordamos' }));
    await asentar();
    expect(recordar).toHaveBeenLastCalledWith(MOTO, false);
    expect(screen.getByText('2 de enero · 38 minutos')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver la grabación' }));
    expect(screen.getByLabelText('Grabación del en vivo anterior')).toBeTruthy();
    await waitFor(() => expect(h.hls.at(-1)?.fuente).toBe('https://stream.ejemplo.com/viejo.m3u8'));
    // Un solo botón Trébol: «Ver la rifa» queda de segundo.
    expect(document.querySelectorAll('main .cl-btn--compra')).toHaveLength(1);
  });

  it('si recordar falla, vuelve atrás y lo dice', async () => {
    poner('programado', {}, { recordarEnVivo: async () => Promise.reject(new ErrorDatos('paso_no_disponible', 'Ese en vivo ya no está programado.')) });
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Recordarme' }));
    await asentar();
    expect(screen.getByText('Ese en vivo ya no está programado.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Recordarme' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('cuando sale al aire, la misma página pasa al video sola', async () => {
    let alAire = false;
    const base = poner('programado');
    const enVivo = crearRepositorioEjemplo({ latenciaMs: 0, vivo: { escenas: { [MOTO]: 'en_vivo' }, video: SENAL } });
    pulso.mockImplementation((id: string) => (alAire ? enVivo : base).pulsoEnVivo(id));
    await abrir();
    alAire = true;
    await pasar(15_000);
    await asentar();
    expect(screen.getByText('En vivo')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Recordarme' })).toBeNull();
  });
});

describe('al aire', () => {
  it('muestra la foto hasta que el video se ve de verdad, y empieza sin sonido', async () => {
    poner('en_vivo');
    await abrir();
    expect(screen.getByText('Ya casi empieza')).toBeTruthy();
    const video = document.querySelector('video')!;
    expect(video.muted).toBe(true);
    await waitFor(() => expect(h.hls[0]?.fuente).toBe(SENAL));
    fireEvent.playing(video);
    expect(screen.queryByText('Ya casi empieza')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Activar el sonido' }));
    expect(video.muted).toBe(false);
    expect(screen.getByText('Verificada por Clover · +18 · Juega con responsabilidad')).toBeTruthy();
    expect(document.querySelectorAll('main .cl-btn--compra')).toHaveLength(1);
  });

  it('si todavía no llega la señal, no monta el video', async () => {
    poner('en_vivo', { video: undefined } as OpcionesVivoEjemplo);
    await abrir();
    expect(document.querySelector('video')).toBeNull();
    expect(screen.getByText('Ya casi empieza')).toBeTruthy();
  });

  it('cuenta a quien mira cada 30 segundos mientras hay video', async () => {
    poner('en_vivo');
    const presencia = vi.spyOn(h.repo, 'presenciaEnVivo');
    await abrir();
    expect(presencia).toHaveBeenCalledTimes(1);
    await pasar(30_000);
    expect(presencia).toHaveBeenCalledTimes(2);
  });

  it('quien sale y vuelve a entrar cuenta como una sola persona', async () => {
    poner('en_vivo');
    const presencia = vi.spyOn(h.repo, 'presenciaEnVivo');
    await abrir();
    cleanup();
    await abrir();
    expect(presencia.mock.calls.length).toBeGreaterThan(1);
    expect(new Set(presencia.mock.calls.map(([, sesion]) => sesion)).size).toBe(1);
  });

  it('el pulso va cada 2 segundos, se detiene con la pestaña oculta y vuelve apenas se abre', async () => {
    poner('en_vivo');
    await abrir();
    pulso.mockClear();
    await pasar(4_100);
    expect(pulso).toHaveBeenCalledTimes(2);
    act(() => vista('hidden'));
    await pasar(20_000);
    expect(pulso).toHaveBeenCalledTimes(2);
    act(() => vista('visible'));
    await asentar();
    expect(pulso).toHaveBeenCalledTimes(3);
  });

  it('el comentario propio se ve al instante y no se repite cuando llega en el pulso', async () => {
    poner('en_vivo');
    await abrir();
    const campo = escribir('¿Tiene <b>garantía</b>?');
    expect(campo.value).toBe('');
    // Texto plano: lo escrito se ve tal cual, no como HTML.
    expect(screen.getByText('¿Tiene <b>garantía</b>?')).toBeTruthy();
    await pasar(4_100);
    expect(screen.getAllByText('¿Tiene <b>garantía</b>?')).toHaveLength(1);
  });

  it('si el servidor lo rechaza, vuelve el texto con el motivo', async () => {
    poner('en_vivo', {}, { comentarEnVivo: async () => Promise.reject(new ErrorDatos('desconocido', 'Por seguridad, no escribas teléfonos.')) });
    await abrir();
    const campo = escribir('Escríbeme al 300');
    await asentar();
    expect(screen.getByRole('alert').textContent).toContain('Por seguridad, no escribas teléfonos.');
    expect(campo.value).toBe('Escríbeme al 300');
    expect(within(screen.getByRole('log')).queryByText('Escríbeme al 300')).toBeNull();
  });

  it('a quien el rifador calló no le sale el campo', async () => {
    const base = poner('en_vivo');
    h.repo.enVivo = async (id) => {
      const p = await base.enVivo(id);
      return { ...p, mio: { ...p.mio!, puedeComentar: false } } satisfies PaginaVivo;
    };
    await abrir();
    expect(screen.getByText('No puedes comentar en este en vivo. Puedes seguir viéndolo.')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('distingue al rifador y al equipo, y muestra la pregunta fijada', async () => {
    const base = poner('en_vivo');
    const uno = (await base.pulsoEnVivo(MOTO)) as PulsoAlAire;
    pulso.mockResolvedValue({ ...uno, fijado: '2', comentarios: [...uno.comentarios, { id: '9', autor: 'clover', alias: 'Clover', texto: 'Solo se paga dentro de Clover.', en: uno.comentarios[0]!.en }] } satisfies PulsoVivo);
    await abrir();
    await pasar(2_100);
    expect(screen.getByText('Rifador')).toBeTruthy();
    expect(screen.getByText('Equipo')).toBeTruthy();
    expect(screen.getByText('Pregunta fijada').parentElement?.textContent).toContain('¿Se entrega con papeles?');
  });

  it('me gusta se da una vez y suma', async () => {
    poner('en_vivo');
    const dar = vi.spyOn(h.repo, 'meGustaEnVivo');
    await abrir();
    const boton = screen.getByRole('button', { name: 'Me gusta' });
    fireEvent.click(boton);
    expect(screen.getByText('843')).toBeTruthy();
    await asentar();
    fireEvent.click(boton);
    expect(dar).toHaveBeenCalledTimes(1);
    expect(boton.getAttribute('aria-pressed')).toBe('true');
  });

  it('seguir cambia al instante', async () => {
    poner('en_vivo');
    const seguir = vi.spyOn(h.repo, 'seguir');
    await abrir();
    const antes = screen.queryByRole('button', { name: 'Siguiendo' }) !== null;
    fireEvent.click(screen.getByRole('button', { name: antes ? 'Siguiendo' : 'Seguir' }));
    expect(screen.getByRole('button', { name: antes ? 'Seguir' : 'Siguiendo' })).toBeTruthy();
    expect(seguir).toHaveBeenCalledWith(expect.any(String), !antes);
  });

  it('reportar pide el motivo, lo manda y lo confirma', async () => {
    poner('en_vivo');
    const reportar = vi.spyOn(h.repo, 'reportarEnVivo');
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Más' }));
    const hoja = screen.getByRole('dialog', { name: '¿Qué está pasando?' });
    fireEvent.click(within(hoja).getByRole('button', { name: 'Enviar el reporte' }));
    expect(within(hoja).getByRole('alert').textContent).toContain('Elige qué está pasando.');
    expect(reportar).not.toHaveBeenCalled();
    fireEvent.click(within(hoja).getByRole('radio', { name: 'Ofende o amenaza' }));
    fireEvent.click(within(hoja).getByRole('button', { name: 'Enviar el reporte' }));
    await asentar();
    expect(reportar).toHaveBeenCalledWith(MOTO, { motivo: 'ofende' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Recibimos tu reporte')).toBeTruthy();
  });

  it('reconectando: vuelve la foto y lo dice', async () => {
    poner('reconectando');
    await abrir();
    expect(screen.getAllByText('Reconectando…').length).toBeGreaterThan(0);
    expect(screen.queryByText('En vivo')).toBeNull();
  });

  it('si el pulso no responde, avisa y conserva lo que había', async () => {
    poner('en_vivo');
    await abrir();
    pulso.mockRejectedValue(new ErrorDatos('sin_conexion', 'Sin conexión.'));
    await pasar(4_200);
    expect(screen.getByText('Reconectando…')).toBeTruthy();
    expect(screen.getByText('¡Qué belleza de moto!')).toBeTruthy();
  });

  it('al terminar pasa sola a la página del final', async () => {
    poner('en_vivo');
    await abrir();
    const fin = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true, vivo: { escenas: { [MOTO]: 'terminado' } } });
    h.repo.enVivo = fin.enVivo;
    pulso.mockImplementation(fin.pulsoEnVivo);
    await pasar(2_100);
    await asentar();
    expect(tituloPagina().textContent).toBe('El en vivo terminó');
    expect(screen.getByRole('link', { name: 'Ver la rifa' }).getAttribute('href')).toBe(`/rifas/${MOTO}`);
  });
});

describe('elegir boleto sin salir', () => {
  it('se elige sobre el video, se reserva y sigue al pago de siempre', async () => {
    poner('en_vivo');
    const reservar = vi.spyOn(h.repo, 'reservar');
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Elegir boleto' }));
    const hoja = await screen.findByRole('dialog', { name: 'Elige tu boleto' });
    expect(document.querySelector('video')).toBeTruthy();
    expect(screen.getByText('Te sigue hablando')).toBeTruthy();
    const libre = await waitFor(() => {
      const uno = within(hoja).getAllByRole('gridcell').find((b) => b.getAttribute('aria-label')?.endsWith(', disponible'));
      if (!uno) throw new Error('sin libres');
      return uno;
    });
    const numero = libre.getAttribute('aria-label')!.split(',')[0]!;
    fireEvent.click(libre);
    fireEvent.click(within(hoja).getByRole('button', { name: 'Seguir al pago' }));
    await waitFor(() => expect(h.push).toHaveBeenCalled());
    expect(reservar.mock.calls[0]?.slice(0, 2)).toEqual([MOTO, [numero]]);
    expect(h.push.mock.calls[0]?.[0]).toMatch(/^\/compra\/.+\/pago$/);
    // Al irse al pago con la hoja abierta, la página siguiente se puede desplazar.
    cleanup();
    expect(document.body.style.overflow).toBe('');
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('un límite propio frena la compra y lo explica', async () => {
    poner('en_vivo', {}, {
      reservar: async () => Promise.reject(new ErrorDatos('cuenta_en_pausa', 'Estás en pausa hasta el 9 de enero.', { detalles: { hasta: '2027-01-09T00:00:00-05:00' } })),
    });
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Elegir boleto' }));
    const hoja = await screen.findByRole('dialog', { name: 'Elige tu boleto' });
    fireEvent.click(await waitFor(() => within(hoja).getAllByRole('gridcell').find((b) => b.getAttribute('aria-label')?.endsWith(', disponible'))!));
    fireEvent.click(within(hoja).getByRole('button', { name: 'Seguir al pago' }));
    await asentar();
    expect(h.push).not.toHaveBeenCalled();
    expect(screen.getAllByRole('dialog').length).toBeGreaterThan(1);
  });

  it('si se acaban o cierran las ventas, se dice y se quita el botón', async () => {
    const base = poner('en_vivo');
    const uno = (await base.pulsoEnVivo(MOTO)) as PulsoAlAire;
    pulso.mockResolvedValue({ ...uno, disponibles: 0 });
    await abrir();
    await pasar(2_100);
    expect(screen.getByText('Se acabaron los boletos')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Elegir boleto' })).toBeNull();
    cleanup();
    // Cierran con el en vivo andando: lo dice el pulso, sin volver a cargar la página.
    poner('en_vivo');
    await abrir();
    expect(screen.getByRole('button', { name: 'Elegir boleto' })).toBeTruthy();
    pulso.mockResolvedValue({ ...uno, enVenta: false });
    await pasar(2_100);
    expect(screen.getByText('Ventas cerradas')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Elegir boleto' })).toBeNull();
  });
});

describe('sin cuenta', () => {
  beforeEach(() => {
    h.comprador = null;
  });
  it('puede mirar; comentar, dar me gusta y reportar piden entrar y vuelven aquí', async () => {
    poner('en_vivo');
    const dar = vi.spyOn(h.repo, 'meGustaEnVivo');
    await abrir();
    expect(screen.getByText('¡Qué belleza de moto!')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Escribe un comentario' }));
    const hoja = screen.getByRole('dialog', { name: 'Entra para comentar' });
    const volver = `/ingresar?volver=${encodeURIComponent(RUTA)}`;
    expect(within(hoja).getByRole('link', { name: 'Entrar con tu celular' }).getAttribute('href')).toBe(volver);
    expect(within(hoja).getByRole('link', { name: 'Entrar con tu correo' }).getAttribute('href')).toBe(`${volver}&con=correo`);
    fireEvent.click(within(hoja).getByRole('button', { name: 'Seguir viendo' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Me gusta' }));
    expect(screen.getByRole('dialog', { name: 'Entra para dar me gusta' })).toBeTruthy();
    expect(dar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Seguir viendo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Más' }));
    expect(screen.getByRole('dialog', { name: 'Entra para reportar' })).toBeTruthy();
  });
  it('recordar también pide entrar', async () => {
    poner('programado');
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Recordarme' }));
    expect(screen.getByRole('dialog', { name: 'Entra para que te lo recordemos' })).toBeTruthy();
  });
});

describe('cuando no hay nadie', () => {
  it.each([
    ['terminado', 'El en vivo terminó'],
    ['cortado', 'Clover cerró este en vivo'],
    ['nada', 'No hay nadie en vivo'],
  ] as const)('%s', async (escena, titulo) => {
    poner(escena);
    await abrir();
    expect(tituloPagina().textContent).toBe(titulo);
    expect(screen.getByRole('link', { name: 'Ver la rifa' })).toBeTruthy();
    expect(document.querySelector('video')).toBeNull();
  });
  it('una rifa que no existe, y sin red', async () => {
    poner('nada', {}, { enVivo: async () => Promise.reject(new ErrorDatos('no_encontrado', 'No está.')) });
    await abrir();
    expect(tituloPagina().textContent).toBe('Esta rifa ya no está');
    cleanup();
    let hayRed = false;
    const base = poner('nada');
    h.repo.enVivo = (id) => (hayRed ? base.enVivo(id) : Promise.reject(new ErrorDatos('sin_conexion', 'Sin conexión.')));
    await abrir();
    expect(tituloPagina().textContent).toBe('Sin conexión');
    hayRed = true;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    for (let i = 0; i < 4; i += 1) await asentar();
    expect(tituloPagina().textContent).toBe('No hay nadie en vivo');
  });
});

describe('en computador', () => {
  it('el video a la izquierda, los comentarios a la derecha y la rifa debajo', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('1024'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
    poner('en_vivo');
    await abrir();
    expect(screen.getByRole('heading', { name: 'Comentarios' })).toBeTruthy();
    expect(screen.getByText(/^Sortea el .+ con la Lotería/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Compartir' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reportar este en vivo' })).toBeTruthy();
    vi.unstubAllGlobals();
  });
});

describe('en Rifas y en la ficha', () => {
  it('lista quién está y quién viene, y se refresca cada 30 segundos con la pestaña a la vista', async () => {
    poner('en_vivo', { escenas: { [MOTO]: 'en_vivo', 'portatil-14': 'programado' } });
    const lista = vi.spyOn(h.repo, 'enVivos');
    const paginas = vi.spyOn(h.repo, 'enVivo');
    render(<EnVivoEnRifas />);
    for (let i = 0; i < 4; i += 1) await asentar();
    const ahora = screen.getByRole('region', { name: 'En vivo ahora' });
    expect(within(ahora).getByRole('link').getAttribute('href')).toBe(RUTA);
    expect(within(ahora).getByText('128 viendo')).toBeTruthy();
    const proximos = screen.getByRole('region', { name: 'Próximos' });
    expect(within(proximos).getByText(/^Sábado 9 de enero, 7:00/)).toBeTruthy();
    fireEvent.click(within(proximos).getByRole('button', { name: /^Recordarme/ }));
    await asentar();
    expect(within(proximos).getByRole('button', { name: /^Te lo recordamos/ })).toBeTruthy();
    await pasar(30_100);
    expect(lista).toHaveBeenCalledTimes(2);
    act(() => vista('hidden'));
    await pasar(60_000);
    expect(lista).toHaveBeenCalledTimes(2);
    // Si ya lo pidió viene en la lista: no se consulta rifa por rifa.
    expect(paginas).not.toHaveBeenCalled();
  });
  it('sin nadie ni nada programado, o si falla, no se ve nada', async () => {
    poner('nada');
    const { container } = render(<EnVivoEnRifas />);
    for (let i = 0; i < 4; i += 1) await asentar();
    expect(container.textContent).toBe('');
    cleanup();
    poner('nada', {}, { enVivos: async () => Promise.reject(new Error('x')) });
    const otra = render(<EnVivoEnRifas />);
    for (let i = 0; i < 4; i += 1) await asentar();
    expect(otra.container.textContent).toBe('');
  });
  it('la ficha dice «En vivo ahora» o cuándo sale; si no hay, nada', async () => {
    poner('en_vivo');
    render(<EntradaEnVivo rifaId={MOTO} />);
    for (let i = 0; i < 4; i += 1) await asentar();
    expect(screen.getByRole('link', { name: 'En vivo ahora' }).getAttribute('href')).toBe(RUTA);
    cleanup();
    poner('programado');
    render(<EntradaEnVivo rifaId={MOTO} />);
    for (let i = 0; i < 4; i += 1) await asentar();
    expect(screen.getByRole('link').textContent?.replace(/\u00A0/g, ' ')).toBe('Sale en vivo el sábado a las 7:00 p. m.');
    cleanup();
    poner('terminado');
    const r = render(<EntradaEnVivo rifaId={MOTO} />);
    for (let i = 0; i < 4; i += 1) await asentar();
    expect(r.container.textContent).toBe('');
  });

  it('el aviso «está en vivo» abre esta página', async () => {
    poner('en_vivo');
    h.repo.avisos = async () => ({
      avisos: [{ id: '1', tipo: 'en_vivo', icono: 'campana', titulo: 'Motos del Valle está en vivo', detalle: 'Moto Yamaha MT-03 2027', enlace: { pantalla: 'en_vivo', ruta: RUTA, datos: {} }, leido: false, fecha: '2027-01-05T09:00:00-05:00' }],
      total: 1,
    });
    render(<ListaAvisos />);
    for (let i = 0; i < 4; i += 1) await asentar();
    expect(screen.getByRole('link', { name: /está en vivo/ }).getAttribute('href')).toBe(RUTA);
  });
});
