/** Lo único que conoce el servicio de video (LiveKit). Se descarga al abrir la sala, solo en la pantalla del en vivo. */

export type TipoPista = 'audio' | 'video';
export type Internet = 'midiendo' | 'bueno' | 'regular' | 'malo';

export interface Sala {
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

/** Lo que tarda en avisar que se cayó: un tropiezo de menos no asusta a nadie. */
const TROPIEZO = 3_000;

export async function abrirSala(url: string, permiso: string, pistas: readonly MediaStreamTrack[], eventos: EventosSala): Promise<Sala> {
  const { Room, RoomEvent, Track, ConnectionQuality, ConnectionState } = await import('livekit-client');
  // Las pistas son nuestras: el servicio no las apaga al cortarse, para poder volver con la misma cámara.
  const sala = new Room({ stopLocalTrackOnUnpublish: false });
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
        source: pista.kind === 'video' ? Track.Source.Camera : Track.Source.Microphone,
        ...(pista.kind === 'video' ? { simulcast: false, videoEncoding: { maxBitrate: 2_500_000, maxFramerate: 30 } } : {}),
      });
      if (!pista.enabled) await publicada.mute();
    }
  } catch (e) {
    cerrar();
    throw e;
  }

  const publicada = (tipo: TipoPista) => sala.localParticipant.getTrackPublication(tipo === 'video' ? Track.Source.Camera : Track.Source.Microphone);
  return {
    async cambiarPista(pista) {
      await publicada(pista.kind === 'video' ? 'video' : 'audio')?.track?.replaceTrack(pista, true);
    },
    async apagarPista(tipo, apagada) {
      const p = publicada(tipo);
      await (apagada ? p?.mute() : p?.unmute());
    },
    conectada: () => sala.state === ConnectionState.Connected,
    cerrar,
  };
}
