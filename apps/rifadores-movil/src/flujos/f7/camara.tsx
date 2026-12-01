/**
 * Vista de cámara de R20 (grabación vertical con cronómetro, voltear y guía) y vista previa
 * de video con expo-video. En web la grabación se simula: `recordAsync` solo existe en iOS y Android.
 */
import { CameraView, type CameraType } from "expo-camera";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Boton, BotonIcono, Texto } from "@/locales";
import { color, esquina, espacio, margen } from "@/tema";
import { mmss, VIDEO_MAX_SEGUNDOS } from "./archivo";
import { Miniatura } from "./video";

export interface Grabacion {
  uri: string | null;
  segundos: number;
}

let guiaVista = false;

export function VistaCamara({ onCerrar, onUsar }: { onCerrar: () => void; onUsar: (g: Grabacion) => void }) {
  const zona = useSafeAreaInsets();
  const camara = useRef<CameraView>(null);
  const [lado, setLado] = useState<CameraType>("back");
  const [grabando, setGrabando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [hecha, setHecha] = useState<Grabacion | null>(null);
  const [guia, setGuia] = useState(!guiaVista);

  useEffect(() => {
    if (!grabando) return;
    const t = setInterval(() => setSegundos((s) => (s + 1 >= VIDEO_MAX_SEGUNDOS ? VIDEO_MAX_SEGUNDOS : s + 1)), 1000);
    return () => clearInterval(t);
  }, [grabando]);

  const empezar = async () => {
    guiaVista = true;
    setGuia(false);
    setSegundos(0);
    setGrabando(true);
    if (Platform.OS === "web") return;
    try {
      const r = await camara.current?.recordAsync({ maxDuration: VIDEO_MAX_SEGUNDOS });
      setHecha((h) => h ?? { uri: r?.uri ?? null, segundos: 0 });
    } catch {
      setGrabando(false);
    }
  };
  const parar = () => {
    setGrabando(false);
    if (Platform.OS !== "web") camara.current?.stopRecording();
    setHecha({ uri: null, segundos });
  };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: color.tinta, paddingTop: zona.top, paddingBottom: zona.bottom }]}>
      <CameraView ref={camara} style={StyleSheet.absoluteFill} facing={lado} mode="video" />
      <View style={estilos.arriba}>
        <BotonIcono icono="cerrar" etiqueta="Cerrar la cámara" onPress={onCerrar} sobreTinta />
        <View style={estilos.crono} accessibilityLiveRegion="polite" accessibilityLabel={`Grabado ${mmss(segundos)} de ${mmss(VIDEO_MAX_SEGUNDOS)}`}>
          <Texto nivel="pie" mono tono="sobreTinta">
            {mmss(segundos)} / {mmss(VIDEO_MAX_SEGUNDOS)}
          </Texto>
        </View>
        <BotonIcono icono="voltear" etiqueta="Voltear cámara" onPress={() => setLado((l) => (l === "back" ? "front" : "back"))} sobreTinta deshabilitado={grabando} />
      </View>
      {guia ? (
        <View style={estilos.guia}>
          <Texto nivel="pie" tono="sobreTinta" centrado>
            Graba en vertical, con buena luz. Muestra el premio y di la fecha del sorteo y el precio.
          </Texto>
        </View>
      ) : null}
      <View style={{ flex: 1 }} />
      {hecha ? (
        <View style={estilos.abajo}>
          <Boton texto="Repetir" variante="secundarioSobreTinta" onPress={() => (setHecha(null), setSegundos(0))} style={{ flex: 1 }} />
          <Boton texto="Usar video" variante="sobreTinta" onPress={() => onUsar({ ...hecha, segundos: hecha.segundos || segundos })} style={{ flex: 1 }} />
        </View>
      ) : (
        <View style={[estilos.abajo, { justifyContent: "center" }]}>
          <Pressable
            onPress={grabando ? parar : () => void empezar()}
            accessibilityRole="button"
            accessibilityLabel={grabando ? "Parar la grabación" : "Grabar"}
            style={estilos.grabar}
          >
            <View style={[estilos.centro, grabando && { width: 28, height: 28, borderRadius: 4 }]} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

/** Vista previa del video elegido o grabado; sin archivo, un marcador 9:16. */
export function VistaVideo({ uri, ancho, alto, duracion, saltarA, sobreimpresion }: { uri: string | null; ancho: number; alto: number; duracion?: string; saltarA?: number; sobreimpresion?: boolean }) {
  const jugador = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  useEffect(() => {
    if (saltarA === undefined || !uri) return;
    jugador.seekBy(saltarA - jugador.currentTime);
    jugador.play();
  }, [saltarA, uri, jugador]);
  if (!uri) return <Miniatura ancho={ancho} alto={alto} duracion={duracion} sobreimpresion={sobreimpresion} />;
  return (
    <View style={[{ width: ancho, height: alto, overflow: "hidden", backgroundColor: color.tinta }, esquina.s]}>
      <VideoView player={jugador} style={{ width: ancho, height: alto }} contentFit="cover" nativeControls />
    </View>
  );
}

const estilos = StyleSheet.create({
  arriba: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: espacio[1] },
  crono: { backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 999, paddingHorizontal: espacio[3], paddingVertical: espacio[1] },
  guia: { marginHorizontal: margen, marginTop: espacio[4], backgroundColor: "rgba(0,0,0,0.6)", padding: espacio[3], borderRadius: 12 },
  abajo: { flexDirection: "row", gap: espacio[3], paddingHorizontal: margen, paddingBottom: espacio[5], alignItems: "center" },
  grabar: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: color.papel, alignItems: "center", justifyContent: "center" },
  centro: { width: 56, height: 56, borderRadius: 28, backgroundColor: color.tinta },
});
