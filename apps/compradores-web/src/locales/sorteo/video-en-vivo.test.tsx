/** El video del sorteo en vivo: arranca en silencio, cambia de señal, reintenta si se corta y cuenta a quien mira. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { RepositorioCompradores, SorteoRifa } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({
  presencia: vi.fn(async (..._: unknown[]) => undefined),
  hls: [] as { fuente: string; suelto: boolean; oyentes: Record<string, (e: string, d: unknown) => void> }[],
  sirve: true,
}));
vi.mock('next/navigation', () => ({ usePathname: () => '/', useSearchParams: () => new URLSearchParams() }));
vi.mock('@/datos/proveedor', () => ({ obtenerRepositorio: () => ({ presenciaSorteo: h.presencia }), useSesion: () => ({ comprador: null }) }));
vi.mock('hls.js', () => ({
  default: class {
    static isSupported = () => h.sirve;
    static Events = { MANIFEST_PARSED: 'listo', ERROR: 'error' };
    yo = { fuente: '', suelto: false, oyentes: {} as Record<string, (e: string, d: unknown) => void> };
    constructor() {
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
