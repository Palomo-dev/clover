/** Cambiar de cámara en pleno en vivo, con un doble de la librería de la sala. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { abrirSala } from './sala';

const doble = vi.hoisted(() => ({ participante: null as unknown }));
vi.mock('livekit-client', () => ({
  Room: class {
    state = 'connected';
    localParticipant = doble.participante;
    on() {}
    connect = () => Promise.resolve();
    disconnect = () => Promise.resolve();
  },
  RoomEvent: {},
  Track: { Source: { Camera: 'camera', Microphone: 'microphone' } },
  ConnectionQuality: {},
  ConnectionState: { Connected: 'connected' },
}));

const eventos = { internet: vi.fn(), seCayo: vi.fn(), volvio: vi.fn(), seCerro: vi.fn(), otroEquipo: vi.fn() };

/** Una cámara; `muda` es como la entrega el iPhone el primer instante. */
function camara(muda = false) {
  const oyentes = new Set<() => void>();
  const pista = {
    kind: 'video',
    enabled: true,
    readyState: 'live',
    muted: muda,
    addEventListener: (_: string, f: () => void) => oyentes.add(f),
    removeEventListener: (_: string, f: () => void) => oyentes.delete(f),
  };
  return { pista: pista as unknown as MediaStreamTrack, darImagen: () => { pista.muted = false; oyentes.forEach((f) => f()); } };
}

/** Lo que sale del equipo: `porCuadro` son los bytes de cada cuadro. */
function armar(porCuadro: number) {
  const cuenta = { cuadros: 0 };
  const envio = {
    replaceTrack: vi.fn(() => Promise.resolve()),
    getStats: vi.fn(() => {
      cuenta.cuadros += 30;
      return Promise.resolve(new Map([['v', { type: 'outbound-rtp', framesEncoded: cuenta.cuadros, bytesSent: cuenta.cuadros * porCuadro }]]));
    }),
  };
  const track = { sender: envio, replaceTrack: vi.fn(() => Promise.resolve()) };
  const publicada = { track, isMuted: false, mute: vi.fn(), unmute: vi.fn() };
  const participante = { publishTrack: vi.fn(() => Promise.resolve(publicada)), unpublishTrack: vi.fn(() => Promise.resolve()), getTrackPublication: () => publicada };
  doble.participante = participante;
  return { envio, track, participante, publicada };
}

describe('voltear la cámara en pleno en vivo', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('suelta la pista en la sala sin decir que la cámara se apagó', async () => {
    const { envio, publicada } = armar(9_000);
    const sala = await abrirSala('wss://sala', 'p', [], eventos);
    await sala.soltarPista('video');
    expect(envio.replaceTrack).toHaveBeenCalledWith(null);
    expect(publicada.mute).not.toHaveBeenCalled();
  });

  it('no manda la cámara nueva hasta que da imagen', async () => {
    const { track } = armar(9_000);
    const sala = await abrirSala('wss://sala', 'p', [], eventos);
    const { pista, darImagen } = camara(true);
    const cambio = sala.cambiarPista(pista);
    await vi.advanceTimersByTimeAsync(500);
    expect(track.replaceTrack).not.toHaveBeenCalled();
    darImagen();
    await cambio;
    expect(track.replaceTrack).toHaveBeenCalledWith(pista, true);
  });

  it('si nunca avisa que ya da imagen, igual la manda', async () => {
    const { track } = armar(9_000);
    const sala = await abrirSala('wss://sala', 'p', [], eventos);
    const cambio = sala.cambiarPista(camara(true).pista);
    await vi.advanceTimersByTimeAsync(2_500);
    await cambio;
    expect(track.replaceTrack).toHaveBeenCalledTimes(1);
  });

  it('con imagen de verdad no toca nada más', async () => {
    const { participante } = armar(9_000);
    const sala = await abrirSala('wss://sala', 'p', [], eventos);
    await sala.cambiarPista(camara().pista);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(participante.unpublishTrack).not.toHaveBeenCalled();
  });

  it('si se queda mandando negro, publica la cámara otra vez, una sola vez y sin apagarla', async () => {
    const { participante, track } = armar(40);
    const sala = await abrirSala('wss://sala', 'p', [], eventos);
    const { pista } = camara();
    await sala.cambiarPista(pista);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(participante.unpublishTrack).toHaveBeenCalledTimes(1);
    expect(participante.unpublishTrack).toHaveBeenCalledWith(track, false);
    expect(participante.publishTrack).toHaveBeenCalledTimes(1);
    expect(participante.publishTrack).toHaveBeenCalledWith(pista, expect.objectContaining({ source: 'camera', simulcast: false }));
  });

  it('si el rifador apagó la cámara o ya cerró, no la publica por su cuenta', async () => {
    const { participante, publicada } = armar(40);
    const sala = await abrirSala('wss://sala', 'p', [], eventos);
    await sala.cambiarPista(camara().pista);
    publicada.isMuted = true;
    await vi.advanceTimersByTimeAsync(10_000);
    publicada.isMuted = false;
    await sala.cambiarPista(camara().pista);
    sala.cerrar();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(participante.unpublishTrack).not.toHaveBeenCalled();
  });
});
