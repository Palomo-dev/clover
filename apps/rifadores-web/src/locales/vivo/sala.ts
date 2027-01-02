/** Lo único que conoce el servicio de video (LiveKit). Se descarga al abrir la sala, solo en la pantalla del en vivo. */

export type TipoPista = 'audio' | 'video';
export type Internet = 'midiendo' | 'bueno' | 'regular' | 'malo';

export interface Sala {
  /** Antes de soltar la cámara o el micrófono: que la sala no se quede con una pista muerta. */
  soltarPista(tipo: TipoPista): Promise<void>;
  /** Otra cámara u otro micrófono, sin salir del en vivo. */
  cambiarPista(pista: MediaStreamTrack): Promise<void>;
  apagarPista(tipo: TipoPista, apagada: boolean): Promise<void>;
  conectada(): boolean;
  cerrar(): void;
}

export interface EventosSala {
  internet(calidad: Internet): void;
  /** Se perdió la conexión; el servicio está intentando volver solo. */
  seCayo(): void;
  volvio(): void;
  /** Se cerró del todo: para volver hay que pedir otro permiso. */
  seCerro(): void;
  /** El mismo rifador entró con otro equipo. */
  otroEquipo(): void;
}

/** Con el estudio de los datos de ejemplo no hay sala: solo se ve la cámara de este equipo. */
export const haySala = (url: string): boolean => /^wss?:\/\//.test(url);

/** Lo que se le espera a una cámara recién abierta para dar su primera imagen. */
const PRIMERA_IMAGEN = 2_500;
/** Cada cuánto se mira que de verdad esté saliendo imagen después de cambiar de cámara, y cuántas veces. */
const MIRAR_CADA = 1_000;
const MIRADAS = 4;
/** Un cuadro de cámara, hasta a oscuras, pesa mucho más que esto: por debajo es el negro que inventa el navegador. */
const CUADRO_NEGRO = 250;

const esperar = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms));

/** El iPhone entrega la cámara «muda» un instante: si se manda así, puede quedarse mandando negro. */
function conImagen(pista: MediaStreamTrack): Promise<void> {
  if (!pista.muted) return Promise.resolve();
  return new Promise((listo) => {
    const ya = () => {
      clearTimeout(tope);
      pista.removeEventListener('unmute', ya);
      listo();
    };
    const tope = setTimeout(ya, PRIMERA_IMAGEN);
    pista.addEventListener('unmute', ya);
  });
}

/** Cuántos cuadros y cuántos bytes de video han salido de este equipo. */
async function loQueSale(envio: RTCRtpSender): Promise<{ cuadros: number; bytes: number } | null> {
  let sale: { cuadros: number; bytes: number } | null = null;
  (await envio.getStats()).forEach((d: { type: string; framesEncoded?: number; bytesSent?: number }) => {
    if (d.type === 'outbound-rtp' && d.framesEncoded !== undefined) sale = { cuadros: d.framesEncoded, bytes: d.bytesSent ?? 0 };
  });
  return sale;
}

/** Lo que tarda en avisar que se cayó: un tropiezo de menos no asusta a nadie. */
const TROPIEZO = 3_000;

export async function abrirSala(url: string, permiso: string, pistas: readonly MediaStreamTrack[], eventos: EventosSala): Promise<Sala> {
  const { Room, RoomEvent, Track, ConnectionQuality, ConnectionState } = await import('livekit-client');
  // Las pistas son nuestras: el servicio no las apaga al cortarse, para poder volver con la misma cámara.
  const sala = new Room({ stopLocalTrackOnUnpublish: false });
  const COMO_VIDEO = { source: Track.Source.Camera, simulcast: false, videoEncoding: { maxBitrate: 2_500_000, maxFramerate: 30 } };
  let cerrada = false;
  let tropiezo: ReturnType<typeof setTimeout> | undefined;
  const calidades: Record<string, Internet> = {
    [ConnectionQuality.Excellent]: 'bueno',
    [ConnectionQuality.Good]: 'regular',
    [ConnectionQuality.Poor]: 'malo',
    [ConnectionQuality.Lost]: 'malo',
  };
  const cerrar = () => {
    cerrada = true;
    clearTimeout(tropiezo);
    void sala.disconnect(false);
  };

  sala.on(RoomEvent.ConnectionQualityChanged, (calidad, quien) => {
    if (quien.isLocal) eventos.internet(calidades[calidad] ?? 'midiendo');
  });
  sala.on(RoomEvent.SignalReconnecting, () => {
    clearTimeout(tropiezo);
    tropiezo = setTimeout(() => eventos.seCayo(), TROPIEZO);
  });
  sala.on(RoomEvent.Reconnecting, () => {
    clearTimeout(tropiezo);
    eventos.seCayo();
  });
  sala.on(RoomEvent.Reconnected, () => {
    clearTimeout(tropiezo);
    eventos.volvio();
  });
  sala.on(RoomEvent.Disconnected, () => {
    clearTimeout(tropiezo);
    if (!cerrada) eventos.seCerro();
  });
  // Cada equipo del rifador entra con un nombre propio que empieza por «r-»: el que llega de último se queda.
  sala.on(RoomEvent.ParticipantConnected, (quien) => {
    if (quien.identity.startsWith('r-')) eventos.otroEquipo();
  });

  try {
    await sala.connect(url, permiso, { autoSubscribe: false });
    for (const pista of pistas) {
      const publicada = await sala.localParticipant.publishTrack(pista, {
        ...(pista.kind === 'video' ? COMO_VIDEO : { source: Track.Source.Microphone }),
      });
      if (!pista.enabled) await publicada.mute();
    }
  } catch (e) {
    cerrar();
    throw e;
  }

  /** Cambia con cada cámara: la vigilancia de la anterior se queda quieta. */
  let vuelta = 0;
  /** Hay iPhone que, al voltear la cámara, siguen mandando negro. Si pasa, la cámara se publica otra vez. */
  const vigilar = async (pista: MediaStreamTrack, mia: number) => {
    const sigue = () => !cerrada && mia === vuelta && pista.readyState === 'live' && pista.enabled && !publicada('video')?.isMuted;
    let negras = 0;
    for (let i = 0; i < MIRADAS; i += 1) {
      const envio = publicada('video')?.track?.sender;
      const antes = envio && (await loQueSale(envio));
      await esperar(MIRAR_CADA);
      const ahora = envio && (await loQueSale(envio));
      if (!sigue() || !antes || !ahora) return;
      const cuadros = ahora.cuadros - antes.cuadros;
      negras = cuadros <= 0 || (ahora.bytes - antes.bytes) / cuadros < CUADRO_NEGRO ? negras + 1 : 0;
      if (negras < 2) continue;
      const vieja = publicada('video')?.track;
      if (vieja) await sala.localParticipant.unpublishTrack(vieja, false);
      if (sigue()) await sala.localParticipant.publishTrack(pista, COMO_VIDEO);
      return;
    }
  };

  const publicada = (tipo: TipoPista) => sala.localParticipant.getTrackPublication(tipo === 'video' ? Track.Source.Camera : Track.Source.Microphone);
  return {
    async soltarPista(tipo) {
      await publicada(tipo)?.track?.sender?.replaceTrack(null);
    },
    async cambiarPista(pista) {
      if (pista.kind !== 'video') {
        await publicada('audio')?.track?.replaceTrack(pista, true);
        return;
      }
      vuelta += 1;
      await conImagen(pista);
      await publicada('video')?.track?.replaceTrack(pista, true);
      void vigilar(pista, vuelta).catch(() => undefined);
    },
    async apagarPista(tipo, apagada) {
      const p = publicada(tipo);
      await (apagada ? p?.mute() : p?.unmute());
    },
    conectada: () => sala.state === ConnectionState.Connected,
    cerrar,
  };
}
