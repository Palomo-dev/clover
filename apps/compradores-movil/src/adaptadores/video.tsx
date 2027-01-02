/**
 * Adaptador de video (C17, C2, C19). Sin servicio real: si el video trae una `fuente` local
 * reproduce con `expo-video`; si no, muestra el marcador sobrio (fondo neutro 800 con nota en mono)
 * con un temporizador de la duración del video. Las dos formas se comportan igual: avanzan, cambian
 * de velocidad, informan su avance (`onProgreso`, 0 a 1) y avisan al terminar (`onTerminar`).
 * Solo el video de verdad dice en qué segundo va (`onSegundo`); el marcador no, porque nadie vio nada.
 * Al terminar vuelven a empezar; quien lo usa decide si pasa al siguiente.
 * Para conectar un servicio real basta con resolver `fuente` a una URL y pasarla aquí.
 */
import { useEventListener } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, StyleSheet, View } from "react-native";
import { caminoDeCambio, caminoParaAbrir, caminoQueSigue, destinoDelSalto, esperaReintento, leTocaAvisar, PRESENCIA_MS, REPARTO_CAMBIO_MS, SEGUIR_SALTANDO_MS, sesionDeEsteAparato, VigiaVideo, type SaltoVideo } from "@clover/datos-compradores";
import { useRepositorio } from "@/datos/repositorio";
import { useALaVista } from "@/navegacion/aLaVista";
import { Icono } from "../locales/Icono";
import { Texto } from "../locales/Texto";
import { color } from "../tema";

export interface PropsVideoRifa {
  fuente?: string;
  /** Solo el video visible reproduce. */
  activo: boolean;
  pausado?: boolean;
  silenciado?: boolean;
  /** 1 es la normal; de 0,5 a 2. */
  velocidad?: number;
  /** Duración en segundos (la usa el marcador; el video real trae la suya). */
  duracion?: number;
  onProgreso?: (fraccion: number) => void;
  onTerminar?: () => void;
  /** Segundo del reproductor, solo mientras reproduce. */
  onSegundo?: (segundo: number) => void;
  /** Moverlo; uno nuevo cada vez, aunque sea al mismo lugar. */
  salto?: SaltoVideo | null;
  /** La persona está arrastrando la barra: importa que la imagen siga al dedo más que el segundo exacto. */
  arrastrando?: boolean;
  /** Quedó en este segundo porque lo llevaron con la barra. */
  onLlevado?: (segundo: number) => void;
  /** Texto del marcador (p. ej. «Video del premio · 0:42»). */
  nota?: string;
  etiqueta: string;
}

/** Guarda las funciones más recientes sin volver a crear efectos. */
function useUltimas(p: Pick<PropsVideoRifa, "onProgreso" | "onTerminar" | "onSegundo" | "onLlevado">) {
  const ref = useRef(p);
  useEffect(() => {
    ref.current = p;
  });
  return ref;
}

const PASO_MS = 250;

function Reproductor({ fuente, activo, pausado, silenciado, velocidad = 1, onProgreso, onTerminar, onSegundo, salto, arrastrando = false, onLlevado, duracion = 0, onFalla, etiqueta }: PropsVideoRifa & { fuente: string; onFalla: () => void }) {
  const llamadas = useUltimas({ onProgreso, onTerminar, onSegundo, onLlevado });
  const jugador = useVideoPlayer(fuente, (j) => {
    j.loop = false;
    j.muted = Boolean(silenciado);
    j.timeUpdateEventInterval = PASO_MS / 1000;
  });
  useEventListener(jugador, "statusChange", ({ status }) => {
    if (status === "error") onFalla();
  });
  useEventListener(jugador, "timeUpdate", ({ currentTime }) => {
    /* En 0 o en pausa todavía no se ha visto nada. */
    if (jugador.playing && currentTime > 0) llamadas.current.onSegundo?.(currentTime);
    if (jugador.duration > 0) llamadas.current.onProgreso?.(Math.min(1, currentTime / jugador.duration));
  });
  useEventListener(jugador, "playToEnd", () => {
    if (jugador.duration > 0) llamadas.current.onSegundo?.(jugador.duration);
    llamadas.current.onTerminar?.();
    // expo-video se controla mutando el reproductor; es la API documentada del módulo.
    // eslint-disable-next-line react-hooks/immutability
    jugador.currentTime = 0;
    jugador.play();
  });
  useEffect(() => {
    // expo-video se controla mutando el reproductor; es la API documentada del módulo.
    // eslint-disable-next-line react-hooks/immutability
    jugador.muted = Boolean(silenciado);
  }, [jugador, silenciado]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    jugador.playbackRate = velocidad;
  }, [jugador, velocidad]);
  useEffect(() => {
    if (activo && !pausado) jugador.play();
    else jugador.pause();
  }, [jugador, activo, pausado]);
  /* Antes que el salto: al soltar la barra, el último va al segundo exacto. */
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    jugador.seekTolerance = arrastrando ? { toleranceBefore: 0.5, toleranceAfter: 0.5 } : { toleranceBefore: 0, toleranceAfter: 0 };
    jugador.scrubbingModeOptions = { scrubbingModeEnabled: arrastrando };
  }, [jugador, arrastrando]);
  const dura = useRef(duracion);
  useEffect(() => {
    dura.current = duracion;
  });
  /* Recién movido, el reproductor puede seguir diciendo el segundo de antes: en varios saltos seguidos se perdería alguno. */
  const llevado = useRef({ a: 0, cuando: 0 });
  // eslint-disable-next-line react-hooks/immutability
  useEffect(() => {
    if (!salto) return;
    const total = jugador.duration > 0 ? jugador.duration : dura.current;
    const reciente = Date.now() - llevado.current.cuando < SEGUIR_SALTANDO_MS;
    const a = destinoDelSalto(salto, reciente ? llevado.current.a : jugador.currentTime, total);
    llevado.current = { a, cuando: Date.now() };
    if ("fraccion" in salto) llamadas.current.onLlevado?.(a);
    // eslint-disable-next-line react-hooks/immutability
    jugador.currentTime = a;
    /* En pausa el reproductor no avisa que se movió. */
    if (total > 0) llamadas.current.onProgreso?.(a / total);
  }, [jugador, salto, llamadas]);
  useEffect(() => {
    if (activo) return;
    // eslint-disable-next-line react-hooks/immutability
    jugador.currentTime = 0;
    llamadas.current.onProgreso?.(0);
  }, [jugador, activo, llamadas]);
  return <VideoView player={jugador} style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} contentFit="cover" nativeControls={false} accessibilityLabel={etiqueta} />;
}

/** Marcador sin video: el tiempo corre con un temporizador de la duración del video. */
function Marcador({ activo, pausado, velocidad = 1, duracion = 30, onProgreso, onTerminar, salto, nota, etiqueta }: PropsVideoRifa) {
  const llamadas = useUltimas({ onProgreso, onTerminar });
  const avance = useRef(0);
  useEffect(() => {
    if (!salto) return;
    const total = Math.max(1, duracion);
    avance.current = destinoDelSalto(salto, avance.current * total, total) / total;
    llamadas.current.onProgreso?.(avance.current);
  }, [salto, duracion, llamadas]);
  useEffect(() => {
    if (activo) return;
    avance.current = 0;
    llamadas.current.onProgreso?.(0);
  }, [activo, llamadas]);
  useEffect(() => {
    if (!activo || pausado) return;
    const paso = (PASO_MS * velocidad) / (Math.max(1, duracion) * 1000);
    const t = setInterval(() => {
      avance.current += paso;
      if (avance.current >= 1) {
        avance.current = 0;
        llamadas.current.onProgreso?.(1);
        llamadas.current.onTerminar?.();
        return;
      }
      llamadas.current.onProgreso?.(avance.current);
    }, PASO_MS);
    return () => clearInterval(t);
  }, [activo, pausado, velocidad, duracion, llamadas]);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: color.neutro[800], alignItems: "center", justifyContent: "center" }]} accessible accessibilityRole="image" accessibilityLabel={etiqueta}>
      <Icono nombre="video" tamano={48} color={color.neutro[500]} />
      {nota ? (
        <Texto nivel="datoPie" style={{ color: color.neutro[400], marginTop: 8 }}>
          {nota}
        </Texto>
      ) : null}
    </View>
  );
}

/** Video a pantalla completa (o el marcador con temporizador si no hay muestra local). */
export function VideoRifa(props: PropsVideoRifa) {
  /* Un video dañado o que no carga no detiene Descubrir: queda el marcador, corre su tiempo y pasa al siguiente. */
  const [falla, setFalla] = useState<string | null>(null);
  if (props.fuente && props.fuente !== falla) return <Reproductor {...props} fuente={props.fuente} onFalla={() => setFalla(props.fuente ?? null)} />;
  return <Marcador {...props} />;
}

/** Avisa cada tanto que el reproductor sigue abierto, mientras la pantalla está a la vista. Con mucha gente, solo 1 de cada `unoDe`. */
function usePresencia(avisar: (sesion: string) => Promise<void>, unoDe = 1) {
  const [sesion] = useState(sesionDeEsteAparato);
  const aLaVista = useALaVista();
  const ultima = useRef({ avisar, unoDe });
  useEffect(() => {
    ultima.current = { avisar, unoDe };
  });
  useEffect(() => {
    if (!aLaVista) return;
    const decir = () => {
      if (leTocaAvisar(sesion, ultima.current.unoDe)) void ultima.current.avisar(sesion).catch(() => undefined);
    };
    decir();
    const reloj = setInterval(decir, PRESENCIA_MS);
    return () => clearInterval(reloj);
  }, [sesion, aLaVista]);
}

/** El video del sorteo en vivo (HLS). Si se corta, reintenta solo; `onSeVe` dice cuándo hay imagen. */
export function VideoEnVivo({ rifaId, fuente, silenciado, onSeVe }: { rifaId: string; fuente: string; silenciado: boolean; onSeVe: (seVe: boolean) => void }) {
  const repo = useRepositorio();
  const dispositivo = Platform.OS === "ios" ? "iphone" : "android";
  usePresencia((sesion) => repo.presenciaSorteo(rifaId, { sesion, destino: "app", dispositivo }));
  return <SenalTerca fuente={fuente} silenciado={silenciado} onSeVe={onSeVe} etiqueta="Video del sorteo en vivo" />;
}

/**
 * El en vivo de un rifador, a pantalla completa. Si no está a la vista (otra pantalla encima, la app en segundo plano) se
 * suelta: ni suena ni gasta datos, y al volver entra en lo que está pasando y no donde quedó.
 */
export function VideoDeRifador({ rifaId, unoDe, ...resto }: { rifaId: string; unoDe?: number; fuente: string; respaldo?: string; sinSenal?: string[]; silenciado: boolean; onSeVe: (seVe: boolean) => void; etiqueta: string }) {
  const repo = useRepositorio();
  usePresencia((sesion) => repo.presenciaEnVivo(rifaId, sesion), unoDe);
  return useALaVista() ? <SenalTerca {...resto} ajuste="segun-video" /> : null;
}

/** La grabación de un en vivo: con sus controles y con sonido, porque la persona le dio reproducir. */
export function VideoGrabado({ fuente, etiqueta, onSeVe }: { fuente: string; etiqueta: string; onSeVe: (seVe: boolean) => void }) {
  return <SenalTerca fuente={fuente} silenciado={false} onSeVe={onSeVe} etiqueta={etiqueta} controles />;
}

interface PropsSenal {
  fuente: string;
  /** La misma transmisión por otro camino: si el primero se corta o se congela, pasa solo a este. */
  respaldo?: string;
  /** A cuáles no les llega video, según el servidor. Sirve para escoger al abrir o al fallar. */
  sinSenal?: string[];
  silenciado: boolean;
  onSeVe: (seVe: boolean) => void;
  etiqueta: string;
  /** `segun-video`: el vertical llena la pantalla y el horizontal se ve entero. */
  ajuste?: "entero" | "segun-video";
  controles?: boolean;
}

function SenalTerca(props: PropsSenal) {
  const [intento, setIntento] = useState(0);
  const fallas = useRef(0);
  const { fuente, respaldo, sinSenal, controles } = props;
  const caminos = { fuente, respaldo, sinSenal };
  /* A quien está viendo por un camino no se le mueve mientras ese siga en la lista, aunque el servidor cambie el orden. */
  const [camino, setCamino] = useState(() => caminoParaAbrir(caminos));
  const senal = caminoQueSigue(camino, caminos);
  if (senal !== camino) setCamino(senal);
  const otro = caminoDeCambio(senal, caminos);
  const alAndar = useCallback(() => {
    fallas.current = 0;
  }, []);
  /* Con dos caminos, las dos primeras fallas seguidas prueban el otro de una vez; si ninguno sirve, se espacia. */
  const alFallar = () => {
    const van = fallas.current++;
    return otro !== senal && van < 2 ? Math.random() * REPARTO_CAMBIO_MS : esperaReintento(van);
  };
  const otraVez = () => {
    setCamino(otro);
    setIntento((n) => n + 1);
  };
  return <Senal key={`${senal}|${intento}`} {...props} fuente={senal} vigilar={!controles} alAndar={alAndar} alFallar={alFallar} onFalla={otraVez} />;
}

function Senal({ fuente, silenciado, onSeVe, etiqueta, ajuste = "entero", controles = false, vigilar, alAndar, alFallar, onFalla }: Omit<PropsSenal, "respaldo" | "sinSenal"> & { /** Notar si se congela sin dar error. */ vigilar: boolean; /** Lleva un buen rato bien. */ alAndar: () => void; alFallar: () => number; onFalla: () => void }) {
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [horizontal, setHorizontal] = useState(false);
  const enFoco = useIsFocused();
  const jugador = useVideoPlayer({ uri: fuente, contentType: "hls" }, (j) => {
    j.muted = silenciado;
    j.play();
  });
  useEventListener(jugador, "playingChange", ({ isPlaying }) => {
    if (isPlaying) onSeVe(true);
  });
  const fallo = () => {
    if (espera.current) return;
    onSeVe(false);
    espera.current = setTimeout(onFalla, alFallar());
  };
  useEventListener(jugador, "statusChange", ({ status }) => {
    if (status === "error") fallo();
  });
  const ultimoFallo = useRef(fallo);
  useEffect(() => {
    ultimoFallo.current = fallo;
  });
  useEffect(() => {
    if (!vigilar) return;
    const vigia = new VigiaVideo();
    const ronda = setInterval(() => {
      /* Una llamada u otra app encima lo detienen: no es una falla. Al volver, sigue. */
      if (AppState.currentState === "inactive" || AppState.currentState === "background") return vigia.descansa();
      if (!jugador.playing) jugador.play();
      vigia.va(jugador.currentTime);
      if (jugador.bufferedPosition >= 0) vigia.llega(jugador.bufferedPosition);
      if (vigia.quieto) ultimoFallo.current();
      else if (vigia.sano) alAndar();
    }, 1000);
    return () => clearInterval(ronda);
  }, [jugador, vigilar, alAndar]);
  useEventListener(jugador, "videoTrackChange", ({ videoTrack }) => {
    if (videoTrack?.size.width) setHorizontal(videoTrack.size.width > videoTrack.size.height);
  });
  useEffect(
    () => () => {
      clearTimeout(espera.current);
      onSeVe(false);
    },
    [onSeVe],
  );
  useEffect(() => {
    // expo-video se controla mutando el reproductor; es la API documentada del módulo.
    // eslint-disable-next-line react-hooks/immutability
    jugador.muted = silenciado;
  }, [jugador, silenciado]);
  /* Una grabación no sigue sonando debajo de otra pantalla. */
  useEffect(() => {
    if (controles && !enFoco) jugador.pause();
  }, [jugador, controles, enFoco]);
  return <VideoView player={jugador} style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} contentFit={ajuste === "segun-video" && !horizontal ? "cover" : "contain"} nativeControls={controles} accessibilityLabel={etiqueta} />;
}
