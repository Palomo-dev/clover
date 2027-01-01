/**
 * Cámara de «Nuevo video» (vertical, cronómetro, voltear, mínimo a la vista) y el reproductor de la toma con expo-video.
 * En web la grabación se simula: `recordAsync` solo existe en iOS y Android.
 */
import { CajaCamara, VeloVideo, Vidrio, ModalCapa } from "@clover/ui-movil";
import { CameraView, type CameraType } from "expo-camera";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Image, Platform, StyleSheet, View } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { SinTraducir } from "@/idiomas";
import { Boton, BotonIcono, Icono, ProveedorTema, Texto } from "@/locales";
import { color, esquina, espacio, margen, radio } from "@/tema";
import { mmss, VIDEO_MAX_SEGUNDOS, VIDEO_MIN_SEGUNDOS } from "./archivo";
import { Duracion, Miniatura, Sobreimpresion, type CuadroVideo } from "./video";

export interface Grabacion {
  uri: string | null;
  segundos: number;
}

const MINIMO = (VIDEO_MIN_SEGUNDOS / VIDEO_MAX_SEGUNDOS) * 100;

interface PropsCamara {
  onCerrar: () => void;
  onUsar: (g: Grabacion) => void;
  /** «Galería», a la izquierda del botón de grabar. */
  onGaleria?: () => void;
  /** Para revisar la pantalla con una toma ya hecha (`?variante=toma`). */
  tomaInicial?: number;
}

export function VistaCamara(props: PropsCamara) {
  return (
    <ModalCapa visible animationType="slide" onRequestClose={props.onCerrar}>
      <SafeAreaProvider>
        <ProveedorTema nombre="negativo">
          <Camara {...props} />
        </ProveedorTema>
      </SafeAreaProvider>
    </ModalCapa>
  );
}

function Camara({ onCerrar, onUsar, onGaleria, tomaInicial }: PropsCamara) {
  const zona = useSafeAreaInsets();
  const camara = useRef<CameraView>(null);
  const [lado, setLado] = useState<CameraType>("back");
  const [grabando, setGrabando] = useState(false);
  const [segundos, setSegundos] = useState(tomaInicial ?? 0);
  const [hecha, setHecha] = useState<Grabacion | null>(tomaInicial === undefined ? null : { uri: null, segundos: tomaInicial });

  // Al llegar al máximo se detiene sola; en iOS y Android la corta además `maxDuration`.
  useEffect(() => {
    if (!grabando) return;
    const t = setTimeout(() => {
      const ahora = Math.min(VIDEO_MAX_SEGUNDOS, segundos + 1);
      setSegundos(ahora);
      if (ahora < VIDEO_MAX_SEGUNDOS) return;
      setGrabando(false);
      if (Platform.OS === "web") setHecha({ uri: null, segundos: VIDEO_MAX_SEGUNDOS });
    }, 1000);
    return () => clearTimeout(t);
  }, [grabando, segundos]);

  const empezar = async () => {
    setSegundos(0);
    setGrabando(true);
    if (Platform.OS === "web") return;
    const inicio = Date.now();
    try {
      // La promesa se cumple al parar: ahí llega el archivo.
      const r = await camara.current?.recordAsync({ maxDuration: VIDEO_MAX_SEGUNDOS });
      const duro = Math.min(VIDEO_MAX_SEGUNDOS, Math.round((Date.now() - inicio) / 1000));
      setSegundos(duro);
      setHecha({ uri: r?.uri ?? null, segundos: duro });
    } catch {
      setSegundos(0);
    }
    setGrabando(false);
  };
  const parar = () => {
    if (Platform.OS !== "web") return camara.current?.stopRecording();
    setGrabando(false);
    setHecha({ uri: null, segundos });
  };
  const repetir = () => {
    setHecha(null);
    setSegundos(0);
  };

  const corta = hecha !== null && hecha.segundos < VIDEO_MIN_SEGUNDOS;
  const faltan = VIDEO_MIN_SEGUNDOS - segundos;
  const mensaje = hecha
    ? corta
      ? `Dura ${hecha.segundos} ${hecha.segundos === 1 ? "segundo" : "segundos"}. El mínimo es ${VIDEO_MIN_SEGUNDOS}.`
      : "¿Se ve bien el premio y se te oye claro?"
    : grabando
      ? faltan > 0
        ? `${faltan === 1 ? "Falta 1 segundo" : `Faltan ${faltan} segundos`} para el mínimo`
        : "Ya puedes parar cuando quieras"
      : "Muestra el premio y di la fecha del sorteo y el precio del boleto";

  return (
    <View style={{ flex: 1, backgroundColor: color.estructura }}>
      {hecha?.uri ? (
        <Toma uri={hecha.uri} />
      ) : (
        <CajaCamara>
          <CameraView ref={camara} style={StyleSheet.absoluteFill} facing={lado} mode="video" />
        </CajaCamara>
      )}
      <VeloVideo de={0.55} a={0} style={{ top: 0, height: "24%" }} />
      <VeloVideo de={0} a={0.8} style={{ bottom: 0, height: "45%" }} />

      <View style={[estilos.arriba, { paddingTop: zona.top + espacio[2] }]}>
        <BotonIcono icono="cerrar" etiqueta="Cerrar la cámara" onPress={onCerrar} variante="sobre-video" />
        <VistaConEtiqueta
          style={[estilos.crono, grabando ? { backgroundColor: color.alerta } : null]}
          accessible
          accessibilityLabel={hecha ? `La toma dura ${mmss(hecha.segundos)}` : `Grabado ${mmss(segundos)} de ${mmss(VIDEO_MAX_SEGUNDOS)}`}
        >
          <SinTraducir>
            <Texto nivel="pieFuerte" tono="sobreTinta">
              {hecha ? mmss(hecha.segundos) : `${mmss(segundos)} / ${mmss(VIDEO_MAX_SEGUNDOS)}`}
            </Texto>
          </SinTraducir>
        </VistaConEtiqueta>
        <BotonIcono
          icono="voltear"
          etiqueta="Voltear la cámara"
          onPress={() => setLado((l) => (l === "back" ? "front" : "back"))}
          variante="sobre-video"
          deshabilitado={grabando || hecha !== null}
        />
      </View>

      <View style={{ flex: 1 }} pointerEvents="none" />

      <View style={{ paddingHorizontal: margen, paddingBottom: zona.bottom + espacio[5] }}>
        <Texto nivel="cuerpoFuerte" tono="sobreTinta" centrado style={{ marginBottom: 18 }} accessibilityLiveRegion="polite">
          {mensaje}
        </Texto>
        {hecha ? (
          corta ? (
            <Boton texto="Grabar otra vez" onPress={repetir} variante="sobreTinta" bloque />
          ) : (
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Boton texto="Repetir" variante="sobreTinta" onPress={repetir} style={{ flex: 1 }} />
              <Boton texto="Usar" variante="compra" onPress={() => onUsar(hecha)} style={{ flex: 1 }} />
            </View>
          )
        ) : (
          <>
            <VistaConEtiqueta style={{ height: 34 }} accessible accessibilityLabel={`El mínimo es ${VIDEO_MIN_SEGUNDOS} segundos y el máximo ${VIDEO_MAX_SEGUNDOS}`}>
              <View style={estilos.riel} />
              <View style={[estilos.avance, { width: `${(segundos / VIDEO_MAX_SEGUNDOS) * 100}%` }]} />
              <View style={[estilos.marca, { left: `${MINIMO}%` }]} />
              <View style={[estilos.rotuloMarca, { left: `${MINIMO}%` }]}>
                <Texto nivel="rotulo" tono="sobreTinta" centrado>
                  {`${VIDEO_MIN_SEGUNDOS} s`}
                </Texto>
              </View>
            </VistaConEtiqueta>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <View style={{ width: 72 }}>
                {onGaleria && !grabando ? (
                  <Pressable onPress={onGaleria} accessibilityRole="button" accessibilityLabel="Elegir de la galería" hitSlop={8} style={{ alignItems: "center", gap: espacio[1] }}>
                    <Icono nombre="imagen" tamano={24} color={color.sobreEstructura} />
                    <Texto nivel="rotulo" tono="sobreTinta">
                      Galería
                    </Texto>
                  </Pressable>
                ) : null}
              </View>
              <Pressable onPress={grabando ? parar : () => void empezar()} accessibilityRole="button" accessibilityLabel={grabando ? "Parar la grabación" : "Grabar"} style={estilos.anillo}>
                <View style={[estilos.centro, grabando ? { width: 30, height: 30, borderRadius: 8 } : null]} />
              </Pressable>
              <View style={{ width: 72 }} />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

/** La toma recién grabada, en bucle, para mirarla antes de usarla. */
function Toma({ uri }: { uri: string }) {
  const jugador = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  return <VideoView player={jugador} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />;
}

/** Botón de reproducir sobre el video, en vidrio. */
export function BotonReproducir({ tamano = 64, onPress, etiqueta = "Reproducir el video", icono = "reproducir" }: { tamano?: number; onPress: () => void; etiqueta?: string; icono?: "reproducir" | "pausa" }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={etiqueta}>
      <Vidrio modo="oscuro" forma="circulo" style={{ width: tamano, height: tamano, borderRadius: tamano / 2, alignItems: "center", justifyContent: "center" }}>
        <Icono nombre={icono} tamano={24} color={color.sobreEstructura} />
      </Vidrio>
    </Pressable>
  );
}

/**
 * El video elegido o grabado; sin archivo, el cuadro con el dibujo del premio. Lleva encima lo que Clover agrega solo,
 * la duración y lo que ponga la pantalla (`children`, por ejemplo el avance de la subida).
 */
export function VistaVideo({
  uri,
  ancho,
  alto,
  duracion,
  saltarA,
  sobreimpresion,
  sello,
  imagen,
  categoria,
  apagado,
  silencio,
  aSangre,
  arrancar,
  cargando,
  cuadroCargando,
  onSinArchivo,
  onFallo,
  children,
}: {
  uri: string | null;
  ancho: number;
  alto: number;
  duracion?: string;
  saltarA?: number;
  sobreimpresion?: boolean;
  sello?: string;
  /** Oscurecido y sin botón: mientras sube o si la subida falló. */
  apagado?: boolean;
  silencio?: boolean;
  /** Sin esquinas: ocupa todo el ancho de la pantalla. */
  aSangre?: boolean;
  /** Con archivo, empieza solo: se pidió al tocar «Reproducir». */
  arrancar?: boolean;
  /** Se está trayendo el video. */
  cargando?: boolean;
  /** Se está trayendo la portada. */
  cuadroCargando?: boolean;
  /** Al tocar reproducir cuando no hay un archivo (datos de ejemplo). */
  onSinArchivo?: () => void;
  /** El celular no pudo abrir el archivo. */
  onFallo?: () => void;
  children?: ReactNode;
} & Omit<CuadroVideo, "cargando">) {
  const jugador = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  const [andando, setAndando] = useState(false);
  /** Antes de reproducir se ve la portada. */
  const [visto, setVisto] = useState(false);
  const alFallar = useRef(onFallo);
  useEffect(() => {
    alFallar.current = onFallo;
  }, [onFallo]);
  const conPortada = Boolean(uri && imagen) && !visto && !arrancar && saltarA === undefined;
  useEffect(() => {
    if (saltarA === undefined || !uri) return;
    jugador.seekBy(saltarA - jugador.currentTime);
    jugador.play();
  }, [saltarA, uri, jugador]);
  // Cuando ya está puesto en la pantalla: en el navegador, antes no hay qué reproducir.
  useEffect(() => {
    if (arrancar && uri) jugador.play();
  }, [arrancar, uri, jugador]);
  useEffect(() => {
    // expo-video cambia el sonido por propiedad: así es su API.
    // eslint-disable-next-line react-hooks/immutability
    jugador.muted = Boolean(silencio);
  }, [silencio, jugador]);
  useEffect(() => {
    const cambio = jugador.addListener("playingChange", ({ isPlaying }) => setAndando(isPlaying));
    const fin = jugador.addListener("playToEnd", () => setAndando(false));
    const estado = jugador.addListener("statusChange", ({ status }) => {
      if (status !== "error") return;
      setAndando(false);
      alFallar.current?.();
    });
    return () => {
      cambio.remove();
      fin.remove();
      estado.remove();
    };
  }, [jugador]);
  const tocar = () => {
    if (!uri) return onSinArchivo?.();
    if (andando) jugador.pause();
    else {
      if (jugador.duration > 0 && jugador.currentTime >= jugador.duration - 0.2) jugador.replay();
      jugador.play();
      setVisto(true);
    }
    setAndando(!andando);
  };
  return (
    <View style={[aSangre ? null : esquina.bloque, { width: ancho, height: alto, overflow: "hidden", backgroundColor: color.estructura }]}>
      <View style={[StyleSheet.absoluteFill, apagado ? { opacity: 0.35 } : null]}>
        {uri ? <VideoView player={jugador} style={{ width: ancho, height: alto }} contentFit="cover" nativeControls={false} /> : <Miniatura ancho={ancho} alto={alto} imagen={imagen} categoria={categoria} cargando={cuadroCargando} />}
        {conPortada ? <Image source={{ uri: imagen }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      </View>
      {sobreimpresion ? <Sobreimpresion sello={sello} /> : null}
      {duracion && !aSangre ? <Duracion valor={duracion} grande /> : null}
      {apagado ? null : (
        <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]} pointerEvents="box-none">
          {cargando ? <ActivityIndicator size="large" color={color.sobreEstructura} accessibilityLabel="Trayendo el video" /> : <BotonReproducir onPress={tocar} icono={andando ? "pausa" : "reproducir"} etiqueta={andando ? "Pausar el video" : "Reproducir el video"} />}
        </View>
      )}
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  arriba: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: margen },
  crono: { height: 28, borderRadius: radio.pildora, paddingHorizontal: espacio[3], justifyContent: "center", backgroundColor: color.estructura },
  riel: { position: "absolute", left: 0, right: 0, top: 4, height: 6, borderRadius: 3, backgroundColor: color.sobreEstructura, opacity: 0.3 },
  avance: { position: "absolute", left: 0, top: 4, height: 6, borderRadius: 3, backgroundColor: color.protagonista },
  marca: { position: "absolute", top: 0, width: 2, height: 14, backgroundColor: color.sobreEstructura },
  rotuloMarca: { position: "absolute", top: 16, width: 40, marginLeft: -20 },
  anillo: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: color.sobreEstructura, alignItems: "center", justifyContent: "center" },
  centro: { width: 60, height: 60, borderRadius: 30, backgroundColor: color.alerta },
});
