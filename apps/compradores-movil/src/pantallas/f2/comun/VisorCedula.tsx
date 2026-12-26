/**
 * La cámara de Clover para la cédula: marco con la proporción del documento, silueta del lado que toca, linterna,
 * obturador y revisión. La usan el registro (`/registro`) y la verificación del premio (C13). El respaldo con código
 * de barras se toma solo cuando la cámara lo reconoce; el frente siempre lo toma la persona.
 */
import { CameraView } from "expo-camera";
import { useEffect, useRef, useState } from "react";
import { Animated, Image, Platform, Pressable, StyleSheet, useWindowDimensions, View, type DimensionValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Boton, Icono, Pantalla, Texto } from "@/locales";
import { color, espacio, esquina, margen, negativo } from "@/tema";
import { BotonCaptura, EncabezadoCamara, IconoLinterna, MarcoVisor, VELO } from "./componentes";

/** Proporción de la cédula: 85,6 × 54 mm. */
const PROPORCION_CEDULA = 54 / 85.6;
/** Lo que se espera desde que se reconoce el código hasta tomar la foto, para que la mano quede quieta. */
const QUIETO_MS = 900;
/** El pie mide igual con el obturador y con «Repetir / Usar esta»: así la foto no se corre al revisarla. */
const ALTO_PIE = 80;

export type LadoCedula = "frente" | "respaldo";
interface Toma {
  uri: string;
  ancho: number;
  alto: number;
}

export interface VisorCedulaProps {
  lado: LadoCedula;
  onCerrar: () => void;
  onUsar: (uri: string) => void;
  /** La cámara no abrió o dejó de responder. */
  onFallo: () => void;
  /** Elegir la foto de la galería; sin esto no sale «Fotos». */
  onFotos?: () => void;
  /** Al lado de «1 de 2»: por ejemplo, lo que queda de la reserva. */
  nota?: string;
}

export function VisorCedula({ lado, onCerrar, onUsar, onFallo, onFotos, nota }: VisorCedulaProps) {
  const { width } = useWindowDimensions();
  const camara = useRef<CameraView>(null);
  const tomando = useRef(false);
  const [lista, setLista] = useState(false);
  const [ocupada, setOcupada] = useState(false);
  const [linterna, setLinterna] = useState(false);
  const [detectada, setDetectada] = useState(false);
  const [sola, setSola] = useState(true);
  const [toma, setToma] = useState<Toma | null>(null);
  const [area, setArea] = useState({ ancho: 0, alto: 0 });
  const ancho = Math.min(360, width - margen * 2);
  const alto = Math.round(ancho * PROPORCION_CEDULA);
  const frente = lado === "frente";

  const capturar = async () => {
    if (!camara.current || tomando.current) return;
    tomando.current = true;
    setOcupada(true);
    try {
      const r = await camara.current.takePictureAsync({ quality: 0.8 });
      if (!r?.uri) throw new Error("sin foto");
      setToma({ uri: r.uri, ancho: r.width, alto: r.height });
      setLinterna(false);
    } catch {
      onFallo();
    } finally {
      tomando.current = false;
      setOcupada(false);
    }
  };
  const alCapturar = useRef(capturar);
  useEffect(() => {
    alCapturar.current = capturar;
  });

  useEffect(() => {
    if (!detectada || toma) return;
    const reloj = setTimeout(() => void alCapturar.current(), QUIETO_MS);
    return () => clearTimeout(reloj);
  }, [detectada, toma]);

  const repetir = () => {
    setLista(false);
    setDetectada(false);
    // Si la que se tomó sola no sirvió, la siguiente la toma la persona.
    setSola(false);
    setToma(null);
  };

  const mensaje = toma ? "¿Se lee todo?" : detectada ? "Quieto, ya casi…" : frente ? "Encuadra el frente de tu cédula" : "Ahora, dale la vuelta";
  const detalle = toma ? "Que no esté borrosa ni tenga reflejos" : detectada ? "La foto se toma sola" : "Que se vean las cuatro esquinas";

  return (
    <Pantalla negativa testID="visor-cedula">
      <EncabezadoCamara titulo={frente ? "Frente de tu cédula" : "Respaldo de tu cédula"} subtitulo={[frente ? "1 de 2" : "2 de 2", nota].filter(Boolean).join(" · ")} onCerrar={onCerrar} />
      <View style={{ flex: 1 }} onLayout={(e) => setArea({ ancho: e.nativeEvent.layout.width, alto: e.nativeEvent.layout.height })}>
        {toma ? null : (
          <CameraView
            ref={camara}
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={linterna}
            onCameraReady={() => setLista(true)}
            onMountError={onFallo}
            {...(!frente && sola && lista && !detectada ? { barcodeScannerSettings: { barcodeTypes: ["pdf417" as const] }, onBarcodeScanned: () => setDetectada(true) } : {})}
          />
        )}
        <MarcoVisor
          ancho={ancho}
          alto={alto}
          borde={false}
          abajo={
            <View style={{ gap: 2 }} accessibilityLiveRegion="polite">
              <Texto nivel="h2" alineacion="center">
                {mensaje}
              </Texto>
              <Texto alineacion="center" tono="2">
                {detalle}
              </Texto>
            </View>
          }
        >
          {toma ? <FotoEncuadrada toma={toma} area={area} ancho={ancho} alto={alto} /> : <Silueta frente={frente} visible={lista} />}
          <Marco ancho={ancho} alto={alto} activo={detectada || toma !== null} />
        </MarcoVisor>
      </View>
      <View style={{ paddingHorizontal: margen, paddingTop: espacio[4], paddingBottom: espacio[5], backgroundColor: color.estructura }}>
        {toma ? (
          <View style={{ minHeight: ALTO_PIE, flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Boton bloque variante="secundario" onPress={repetir}>
                Repetir
              </Boton>
            </View>
            <View style={{ flex: 1 }}>
              <Boton bloque variante="compra" onPress={() => onUsar(toma.uri)}>
                Usar esta
              </Boton>
            </View>
          </View>
        ) : (
          <View style={{ minHeight: ALTO_PIE, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ width: 72, alignItems: "center" }}>
              {onFotos ? (
                <Pressable onPress={onFotos} accessibilityRole="button" accessibilityLabel="Elegir de tus fotos" style={{ width: 72, minHeight: 48, alignItems: "center", justifyContent: "center", gap: espacio[1] }}>
                  <Icono nombre="imagen" tamano={24} color={color.lienzo} />
                  <Texto nivel="datoPie">Fotos</Texto>
                </Pressable>
              ) : null}
            </View>
            <BotonCaptura onPress={() => void capturar()} deshabilitado={!lista || ocupada} />
            <View style={{ width: 72, alignItems: "center" }}>
              <BotonLinterna encendida={linterna} onPress={() => setLinterna((v) => !v)} />
            </View>
          </View>
        )}
      </View>
    </Pantalla>
  );
}

/** Lo que quedó dentro del marco, en el mismo tamaño en que se veía al tomarla (la cámara llena su espacio y recorta lo que sobra). */
function FotoEncuadrada({ toma, area, ancho, alto }: { toma: Toma; area: { ancho: number; alto: number }; ancho: number; alto: number }) {
  const exacta = toma.alto > toma.ancho && area.alto > 0;
  const escala = exacta ? Math.max(area.ancho / toma.ancho, area.alto / toma.alto) : 1;
  const w = toma.ancho * escala;
  const h = toma.alto * escala;
  // `MarcoVisor` reparte el alto que sobra en 1 arriba y 1,4 abajo.
  const arriba = (area.alto - alto) / 2.4;
  return (
    <View style={[StyleSheet.absoluteFill, esquina.tarjeta, { overflow: "hidden" }]}>
      <Image
        source={{ uri: toma.uri }}
        resizeMode="cover"
        accessibilityLabel="Foto tomada de tu cédula"
        style={exacta ? { position: "absolute", width: w, height: h, left: (ancho - w) / 2, top: (area.alto - h) / 2 - arriba } : StyleSheet.absoluteFill}
      />
    </View>
  );
}

/** Borde del marco: blanco mientras busca, Trébol cuando reconoce la cédula o ya hay foto. */
function Marco({ ancho, alto, activo }: { ancho: number; alto: number; activo: boolean }) {
  const r = esquina.tarjeta.borderTopLeftRadius;
  // Oscurece lo que sobra por fuera de las tres esquinas redondas; la de arriba a la derecha es recta.
  const esquinas = `M0 0H${r}A${r} ${r} 0 0 0 0 ${r}ZM0 ${alto}V${alto - r}A${r} ${r} 0 0 0 ${r} ${alto}ZM${ancho} ${alto}H${ancho - r}A${r} ${r} 0 0 0 ${ancho} ${alto - r}Z`;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={ancho} height={alto} style={StyleSheet.absoluteFill}>
        <Path d={esquinas} fill={VELO} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, esquina.tarjeta, { borderWidth: 3, borderColor: activo ? color.protagonista : color.lienzo }]} />
    </View>
  );
}

const LINEAS: DimensionValue[] = ["88%", "64%", "76%", "48%"];
const BARRAS = [3, 2, 4, 2, 2, 5, 2, 3, 2, 4, 3, 2, 5, 2, 3, 2, 2, 4, 2, 3, 5, 2, 3, 2];

/** Dibujo tenue de lo que va en cada lado, para saber cuál poner y cómo. Se va solo para no tapar la cédula. */
function Silueta({ frente, visible }: { frente: boolean; visible: boolean }) {
  const [opacidad] = useState(() => new Animated.Value(0.6));
  useEffect(() => {
    if (!visible) return;
    const salida = Animated.timing(opacidad, { toValue: 0, delay: 1800, duration: 500, useNativeDriver: Platform.OS !== "web" });
    salida.start();
    return () => salida.stop();
  }, [visible, opacidad]);
  return (
    <Animated.View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { padding: espacio[5], opacity: opacidad }]}>
      {frente ? (
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
          <View style={{ flex: 1, gap: espacio[3] }}>
            {LINEAS.map((w) => (
              <View key={String(w)} style={{ width: w, height: 8, borderRadius: 4, backgroundColor: color.lienzo }} />
            ))}
          </View>
          <View style={{ width: "30%", aspectRatio: 0.8, borderRadius: 12, borderWidth: 2, borderColor: color.lienzo, alignItems: "center", justifyContent: "center" }}>
            <Icono nombre="perfil" tamano={48} color={color.lienzo} />
          </View>
        </View>
      ) : (
        <View style={{ flex: 1, justifyContent: "space-between" }}>
          <View style={{ gap: espacio[3] }}>
            {LINEAS.slice(1).map((w) => (
              <View key={String(w)} style={{ width: w, height: 8, borderRadius: 4, backgroundColor: color.lienzo }} />
            ))}
          </View>
          <View style={{ height: "36%", flexDirection: "row", justifyContent: "space-between" }}>
            {BARRAS.map((w, i) => (
              <View key={i} style={{ width: w, backgroundColor: color.lienzo }} />
            ))}
          </View>
        </View>
      )}
    </Animated.View>
  );
}

export function BotonLinterna({ encendida, onPress }: { encendida: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={encendida ? "Apagar la linterna" : "Encender la linterna"}
      accessibilityState={{ selected: encendida }}
      style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: negativo.superficieElevada, alignItems: "center", justifyContent: "center" }}
    >
      <IconoLinterna encendida={encendida} />
    </Pressable>
  );
}
