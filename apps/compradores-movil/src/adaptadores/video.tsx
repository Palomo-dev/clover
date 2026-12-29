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
import { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { PRESENCIA_MS, sesionReproductor } from "@clover/datos-compradores";
import { useRepositorio } from "@/datos/repositorio";
import { Icono } from "../locales/Icono";
import { Texto } from "../locales/Texto";
import { color } from "../tema";

export interface PropsVideoRifa {
  fuente?: string;
  /** Solo el video visible reproduce. */
  activo: boolean;
  pausado?: boolean;
  silenciado?: boolean;
  /** 1 o 2 (mantener presionado un costado). */
  velocidad?: number;
  /** Duración en segundos (la usa el marcador; el video real trae la suya). */
  duracion?: number;
  onProgreso?: (fraccion: number) => void;
  onTerminar?: () => void;
  /** Segundo del reproductor, solo mientras reproduce. */
  onSegundo?: (segundo: number) => void;
  /** Llevarlo a este segundo; uno nuevo cada vez, aunque sea el mismo segundo. */
  salto?: { segundo: number } | null;
  /** Texto del marcador (p. ej. «Video del premio · 0:42»). */
  nota?: string;
  etiqueta: string;
}

/** Guarda las funciones más recientes sin volver a crear efectos. */
function useUltimas(p: Pick<PropsVideoRifa, "onProgreso" | "onTerminar" | "onSegundo">) {
  const ref = useRef(p);
  useEffect(() => {
    ref.current = p;
  });
  return ref;
}

const PASO_MS = 250;

function Reproductor({ fuente, activo, pausado, silenciado, velocidad = 1, onProgreso, onTerminar, onSegundo, salto, onFalla, etiqueta }: PropsVideoRifa & { fuente: string; onFalla: () => void }) {
  const llamadas = useUltimas({ onProgreso, onTerminar, onSegundo });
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
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    if (salto) jugador.currentTime = salto.segundo;
  }, [jugador, salto]);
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
    if (salto) avance.current = Math.min(1, salto.segundo / Math.max(1, duracion));
  }, [salto, duracion]);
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

const REINTENTO_MS = 4_000;

/** El video del sorteo en vivo (HLS). Si se corta, reintenta solo; `onSeVe` dice cuándo hay imagen. */
export function VideoEnVivo({ rifaId, fuente, silenciado, onSeVe }: { rifaId: string; fuente: string; silenciado: boolean; onSeVe: (seVe: boolean) => void }) {
  const repo = useRepositorio();
  const [intento, setIntento] = useState(0);
  const [sesion] = useState(sesionReproductor);
  const enFoco = useIsFocused();
  useEffect(() => {
    if (!enFoco) return;
    const dispositivo = Platform.OS === "ios" ? ("iphone" as const) : ("android" as const);
    const avisar = () => void repo.presenciaSorteo(rifaId, { sesion, destino: "app", dispositivo }).catch(() => undefined);
    avisar();
    const reloj = setInterval(avisar, PRESENCIA_MS);
    return () => clearInterval(reloj);
  }, [repo, rifaId, sesion, enFoco]);
  return <Senal key={`${fuente}|${intento}`} fuente={fuente} silenciado={silenciado} onSeVe={onSeVe} onFalla={() => setIntento((n) => n + 1)} />;
}

function Senal({ fuente, silenciado, onSeVe, onFalla }: { fuente: string; silenciado: boolean; onSeVe: (seVe: boolean) => void; onFalla: () => void }) {
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const jugador = useVideoPlayer({ uri: fuente, contentType: "hls" }, (j) => {
    j.muted = silenciado;
    j.play();
  });
  useEventListener(jugador, "playingChange", ({ isPlaying }) => {
    if (isPlaying) onSeVe(true);
  });
  useEventListener(jugador, "statusChange", ({ status }) => {
    if (status !== "error" || espera.current) return;
    onSeVe(false);
    espera.current = setTimeout(onFalla, REINTENTO_MS);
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
  return <VideoView player={jugador} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} accessibilityLabel="Video del sorteo en vivo" />;
}
