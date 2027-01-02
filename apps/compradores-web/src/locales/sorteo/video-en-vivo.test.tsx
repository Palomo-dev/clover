/** El video del sorteo en vivo: arranca en silencio, cambia de señal, reintenta si se corta y cuenta a quien mira. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { RepositorioCompradores, SorteoRifa } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({
  presencia: vi.fn(async (..._: unknown[]) => undefined),
  hls: [] as { ajustes: Record<string, unknown>; fuente: string; suelto: boolean; config: Record<string, unknown>; oyentes: Record<string, (e: string, d: unknown) => void> }[],
  sirve: true,
}));
vi.mock('next/navigation', () => ({ usePathname: () => '/', useSearchParams: () => new URLSearchParams() }));
vi.mock('@/datos/proveedor', () => ({ obtenerRepositorio: () => ({ presenciaSorteo: h.presencia }), useSesion: () => ({ comprador: null }) }));
vi.mock('hls.js', () => ({
  default: class {
    static isSupported = () => h.sirve;
    static Events = { MANIFEST_PARSED: 'listo', ERROR: 'error', LEVEL_LOADED: 'lista' };
    config: Record<string, unknown> = {};
    yo = { ajustes: {} as Record<string, unknown>, fuente: '', suelto: false, config: this.config, oyentes: {} as Record<string, (e: string, d: unknown) => void> };
    constructor(ajustes: Record<string, unknown>) {
      this.yo.ajustes = ajustes;
      h.hls.push(this.yo);
    }
    on(evento: string, f: (e: string, d: unknown) => void) {
      this.yo.oyentes[evento] = f;
    }
    loadSource(f: string) {
      this.yo.fuente = f;
    }
    attachMedia() {}
    destroy() {
      this.yo.suelto = true;
    }
  },
}));

import { VideoSorteo } from './sorteo';
import { VideoEnVivo } from './video-en-vivo';

const UNO = 'https://stream.mux.com/uno.m3u8';
const DOS = 'https://stream.mux.com/dos.m3u8';
let base: SorteoRifa;
const con = (video?: string): SorteoRifa => ({ ...base, transmision: { ...base.transmision!, estado: 'en_vivo', conectados: 12, ...(video ? { video } : {}) } });
const caja = (s: SorteoRifa) => <VideoSorteo sorteo={s} nivel="verificada" alAviso={() => undefined} />;
const pasar = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(async () => {
  h.hls.length = 0;
  h.presencia.mockClear();
  h.sirve = true;
  const repo: RepositorioCompradores = crearRepositorioEjemplo({ latenciaMs: 0 });
  base = await repo.sorteo('yamaha-tracer-9gt', { simular: 'en_vivo' });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockReturnValue(undefined);
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('video del sorteo en vivo', () => {
  it('sin video dice en qué va el sorteo y no cuenta a nadie', async () => {
    render(caja(con()));
    await pasar(100);
    expect(screen.queryByLabelText('Video del sorteo en vivo')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Activar el sonido' })).toBeNull();
    expect(h.presencia).not.toHaveBeenCalled();
  });

  it('si la señal arranca antes de la hora, no dice que ya espera el número', () => {
    render(caja({ ...con(), momento: 'antes', numeroAleatorio: undefined }));
    expect(screen.getByText('Ya casi empieza')).toBeTruthy();
    expect(screen.queryByText('Esperando el número')).toBeNull();
  });

  it('empieza en silencio y deja la franja legal a la vista', async () => {
    render(caja(con(UNO)));
    await pasar(100);
    const video = screen.getByLabelText<HTMLVideoElement>('Video del sorteo en vivo');
    expect(video.muted).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Activar el sonido' }));
    expect(video.muted).toBe(false);
    fireEvent.playing(video);
    expect(screen.getByText(/En vivo · 12 viendo/)).toBeTruthy();
    expect(screen.getByText((t) => t.includes(base.avisoLegal))).toBeTruthy();
  });

  it('cambia de señal y suelta la anterior', async () => {
    const { rerender } = render(caja(con(UNO)));
    await pasar(100);
    rerender(caja(con(DOS)));
    await pasar(100);
    expect(h.hls.map((x) => [x.fuente, x.suelto])).toEqual([[UNO, true], [DOS, false]]);
  });

  it('si se corta, vuelve a intentar', async () => {
    render(caja(con(UNO)));
    await pasar(100);
    act(() => h.hls[0]!.oyentes.error!('error', { fatal: false }));
    await pasar(5_000);
    expect(h.hls).toHaveLength(1);
    act(() => h.hls[0]!.oyentes.error!('error', { fatal: true }));
    await pasar(5_000);
    expect(h.hls.map((x) => x.suelto)).toEqual([true, false]);
  });

  it('si sigue cortado insiste cada vez más espaciado, y al verse otra vez vuelve a empezar la cuenta', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.6);
    let va = 0;
    vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'get').mockImplementation(() => va);
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(false);
    render(caja(con(UNO)));
    await pasar(100);
    const cortar = () => act(() => h.hls.at(-1)!.oyentes.error!('error', { fatal: true }));
    cortar();
    await pasar(4_100);
    expect(h.hls).toHaveLength(2);
    cortar();
    await pasar(7_000);
    expect(h.hls).toHaveLength(2);
    await pasar(1_200);
    expect(h.hls).toHaveLength(3);
    for (let i = 0; i < 18; i++) {
      va++;
      await pasar(1_000);
    }
    expect(h.hls).toHaveLength(3);
    cortar();
    await pasar(4_100);
    expect(h.hls).toHaveLength(4);
  });

  it('en Safari usa el reproductor del navegador', async () => {
    h.sirve = false;
    render(caja(con(UNO)));
    await pasar(100);
    expect(screen.getByLabelText<HTMLVideoElement>('Video del sorteo en vivo').src).toBe(UNO);
  });

  it('avisa que hay alguien mirando cada 30 segundos, siempre con la misma sesión', async () => {
    const { unmount } = render(caja(con(UNO)));
    await pasar(61_000);
    expect(h.presencia).toHaveBeenCalledTimes(3);
    const sesiones = new Set(h.presencia.mock.calls.map((c) => (c[1] as { sesion: string }).sesion));
    expect(sesiones.size).toBe(1);
    expect(h.presencia.mock.calls[0]).toMatchObject([base.rifa.id, { destino: 'pagina', dispositivo: 'computador' }]);
    unmount();
    await pasar(60_000);
    expect(h.presencia).toHaveBeenCalledTimes(3);
  });
});

describe('con dos caminos', () => {
  const nada = () => undefined;
  const dos = (fuente = UNO) => <VideoEnVivo fuente={fuente} respaldo={DOS} propio={UNO} silencio alCambiar={nada} />;
  let va = 0;
  /** Pasan segundos con el video andando, o quieto. */
  const segundos = async (n: number, anda: boolean, lista?: () => number) => {
    for (let i = 0; i < n; i++) {
      if (anda) va += 1;
      if (lista) act(() => h.hls.at(-1)!.oyentes.lista!('lista', { details: { targetduration: 2, endSN: lista() } }));
      await pasar(1_000);
    }
  };
  beforeEach(() => {
    va = 0;
    vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'get').mockImplementation(() => va);
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(false);
  });
  const fuentes = () => h.hls.map((x) => x.fuente);

  it('mientras anda no se mueve del principal, y lo ve más cerca del momento', async () => {
    render(dos());
    await segundos(60, true);
    expect(fuentes()).toEqual([UNO]);
    expect(h.hls[0]!.ajustes).toMatchObject({ liveSyncDurationCount: 3.5, liveSyncOnStallIncrease: 0, maxLiveSyncPlaybackRate: 1.1 });
  });

  it('en el propio guarda 3,5 segundos, salta a lo que pasa a los 10, y con pedazos de 2 segundos nunca menos de dos', async () => {
    render(dos());
    await pasar(100);
    const con = (targetduration: number) => {
      act(() => h.hls[0]!.oyentes.lista!('lista', { details: { targetduration, endSN: 1 } }));
      const { liveSyncDurationCount, liveMaxLatencyDurationCount } = h.hls[0]!.config;
      return [liveSyncDurationCount, liveMaxLatencyDurationCount].map((n) => Number(n) * targetduration);
    };
    expect(con(1)).toEqual([3.5, 10]);
    expect(con(2)).toEqual([4, 10]);
  });

  it('en el otro camino no cambia nada', async () => {
    render(<VideoEnVivo fuente={DOS} propio={UNO} silencio alCambiar={nada} />);
    await pasar(100);
    act(() => h.hls[0]!.oyentes.lista!('lista', { details: { targetduration: 4, endSN: 1 } }));
    expect(h.hls[0]!.ajustes.liveSyncDurationCount).toBe(3);
    expect(h.hls[0]!.ajustes.liveSyncOnStallIncrease).toBeUndefined();
    expect(h.hls[0]!.config.liveSyncDurationCount).toBeUndefined();
    expect(h.hls[0]!.config.liveMaxLatencyDurationCount).toBe(5);
  });

  it('si la imagen se congela sin dar error, pasa al otro en menos de 15 segundos y se queda ahí', async () => {
    render(dos());
    await segundos(5, true);
    await segundos(9, false);
    expect(fuentes()).toEqual([UNO, DOS]);
    expect(h.hls[0]!.suelto).toBe(true);
    await segundos(60, true);
    expect(fuentes()).toEqual([UNO, DOS]);
  });

  it('si deja de llegar video nuevo, no espera a que se acabe lo guardado', async () => {
    render(dos());
    await pasar(100);
    let n = 0;
    await segundos(5, true, () => n++);
    await segundos(13, true, () => n);
    expect(fuentes()[1]).toBe(DOS);
  });

  it('con un error pasa de una vez; si el otro tampoco sirve, vuelve y desde ahí se espacia', async () => {
    render(dos());
    await segundos(2, true);
    const cortar = () => act(() => h.hls.at(-1)!.oyentes.error!('error', { fatal: true }));
    cortar();
    await pasar(2_100);
    cortar();
    await pasar(2_100);
    expect(fuentes()).toEqual([UNO, DOS, UNO]);
    cortar();
    await pasar(2_100);
    expect(fuentes()).toHaveLength(3);
  });

  it('en pausa o con la pantalla apagada no cambia', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(true);
    render(dos());
    await segundos(60, false);
    expect(fuentes()).toEqual([UNO]);
  });

  it('otra transmisión empieza otra vez por el principal', async () => {
    const { rerender } = render(dos());
    await segundos(5, true);
    await segundos(9, false);
    rerender(<VideoEnVivo fuente="https://stream.mux.com/tres.m3u8" respaldo="https://stream.mux.com/cuatro.m3u8" silencio alCambiar={nada} />);
    await pasar(100);
    expect(fuentes()).toEqual([UNO, DOS, 'https://stream.mux.com/tres.m3u8']);
  });

  it('si el otro camino se cae, vuelve o el servidor cambia el orden, a quien ve bien no se le corta', async () => {
    const con2 = (fuente: string, respaldo?: string) => <VideoEnVivo fuente={fuente} {...(respaldo ? { respaldo } : {})} silencio alCambiar={nada} />;
    const { rerender } = render(con2(UNO, DOS));
    await segundos(5, true);
    for (const [f, r] of [[UNO], [UNO, DOS], [DOS, UNO], [UNO, DOS]] as [string, string?][]) {
      rerender(con2(f, r));
      await segundos(3, true);
    }
    expect(h.hls.map((x) => [x.fuente, x.suelto])).toEqual([[UNO, false]]);
    rerender(con2(DOS)); // el suyo ya no está
    await segundos(1, true);
    expect(fuentes()).toEqual([UNO, DOS]);
  });

  it('abre de una vez el que tiene señal', async () => {
    render(<VideoEnVivo fuente={UNO} respaldo={DOS} sinSenal={[UNO]} silencio alCambiar={nada} />);
    await segundos(3, true);
    expect(fuentes()).toEqual([DOS]);
  });

  it('si aparece el otro o cambia lo que dice el servidor, el reproductor no se vuelve a armar', async () => {
    const { rerender } = render(<VideoEnVivo fuente={UNO} silencio alCambiar={nada} />);
    await segundos(3, true);
    rerender(<VideoEnVivo fuente={UNO} respaldo={DOS} propio={DOS} sinSenal={[DOS]} silencio alCambiar={nada} />);
    await segundos(3, true);
    rerender(<VideoEnVivo fuente={UNO} respaldo={DOS} propio={UNO} sinSenal={[UNO]} silencio alCambiar={nada} />);
    await segundos(3, true);
    expect(h.hls.map((x) => [x.fuente, x.suelto])).toEqual([[UNO, false]]);
  });

  it('lo propio se ve más cerca del momento aunque sea el respaldo; lo otro no', async () => {
    render(<VideoEnVivo fuente={UNO} respaldo={DOS} propio={DOS} silencio alCambiar={nada} />);
    await segundos(5, true);
    await segundos(9, false);
    expect(h.hls.map((x) => x.ajustes.liveSyncDurationCount)).toEqual([3, 3.5]);
  });

  it('con un solo camino, si se congela sin dar error lo abre otra vez', async () => {
    render(<VideoEnVivo fuente={UNO} silencio alCambiar={nada} />);
    await segundos(5, true);
    await segundos(12, false);
    expect(fuentes()).toEqual([UNO, UNO]);
  });

  it('en iPhone nota que no llega video nuevo antes de que se congele', async () => {
    h.sirve = false;
    let guardado = 10;
    vi.spyOn(HTMLMediaElement.prototype, 'buffered', 'get').mockImplementation(() => ({ length: 1, start: () => 0, end: () => guardado }) as TimeRanges);
    render(dos());
    const fuente = () => screen.getByLabelText<HTMLVideoElement>('Video del sorteo en vivo').src;
    for (let i = 0; i < 5; i++) {
      guardado += 1;
      await segundos(1, true);
    }
    expect(fuente()).toBe(UNO);
    await segundos(13, true); // se sigue viendo lo guardado
    expect(fuente()).toBe(DOS);
  });
});
