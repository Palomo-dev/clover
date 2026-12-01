/**
 * Adaptador de video (C17, C2, C19). Sin servicio real: si el video trae una `fuente` local
 * reproduce con `expo-video`; si no, muestra el marcador sobrio (fondo neutro 800 con nota en mono).
 * Para conectar un servicio real basta con resolver `fuente` a una URL y pasarla aquí.
 */
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { Icono } from "../locales/Icono";
import { Texto } from "../locales/Texto";
import { color } from "../tema";

export interface PropsVideoRifa {
  fuente?: string;
  /** Solo el video visible reproduce. */
  activo: boolean;
  pausado?: boolean;
  silenciado?: boolean;
  /** Texto del marcador (p. ej. «Video del premio · 0:42»). */
  nota?: string;
  etiqueta: string;
}

function Reproductor({ fuente, activo, pausado, silenciado, etiqueta }: PropsVideoRifa & { fuente: string }) {
  const jugador = useVideoPlayer(fuente, (j) => {
    j.loop = true;
    j.muted = Boolean(silenciado);
  });
  useEffect(() => {
    // expo-video se controla mutando el reproductor; es la API documentada del módulo.
    // eslint-disable-next-line react-hooks/immutability
    jugador.muted = Boolean(silenciado);
  }, [jugador, silenciado]);
  useEffect(() => {
    if (activo && !pausado) jugador.play();
    else jugador.pause();
  }, [jugador, activo, pausado]);
  return (
    <VideoView
      player={jugador}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
      accessibilityLabel={etiqueta}
    />
  );
}

/** Video a pantalla completa (o el marcador si no hay muestra local). */
export function VideoRifa(props: PropsVideoRifa) {
  if (props.fuente) return <Reproductor {...props} fuente={props.fuente} />;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: color.neutro[800], alignItems: "center", justifyContent: "center" }]} accessible accessibilityRole="image" accessibilityLabel={props.etiqueta}>
      <Icono nombre="video" tamano={48} color={color.neutro[500]} />
      {props.nota ? (
        <Texto nivel="datoPie" style={{ color: color.neutro[400], marginTop: 8 }}>
          {props.nota}
        </Texto>
      ) : null}
    </View>
  );
}
