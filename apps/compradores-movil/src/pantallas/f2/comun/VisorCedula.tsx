/**
 * La cámara de Clover para la cédula: marco con la proporción del documento, silueta del lado que toca, linterna,
 * obturador y revisión. La usan el registro (`/registro`) y la verificación del premio (C13). El respaldo con código
 * de barras se toma solo cuando la cámara lo reconoce; el frente siempre lo toma la persona, y el marco se pone verde
 * cuando la cédula ya está bien puesta. Cada foto la revisa el
 * servidor apenas se toma: si sirve, sigue sola; si no, dice qué pasó y se repite ahí mismo.
 */
import { falloDeFoto, type FalloFoto } from "@clover/datos-compradores";
import { CajaCamara, haptica, useEncuadre } from "@clover/ui-movil";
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
  /** De la galería: se muestra completa, porque no se encuadró con el marco. */
  galeria?: boolean;
}
type Revision = "revisando" | "lista" | FalloFoto;
/** Lo que se ve «Listo» antes de seguir. */
const LISTO_MS = 700;

export interface VisorCedulaProps {
  lado: LadoCedula;
  onCerrar: () => void;
  /** Manda la foto a revisar y devuelve su referencia. Si no sirve, falla con el motivo. */
  revisar: (uri: string) => Promise<string>;
  /** La foto sirve. */
  onLista: (referencia: string, uri: string) => void;
  /** La cámara no abrió o dejó de responder. */
  onFallo: () => void;
  /** Elegir la foto de la galería (`null` si no eligió ninguna); sin esto no sale «Fotos». */
  onFotos?: () => Promise<string | null>;
  /** Al lado de «1 de 2»: por ejemplo, lo que queda de la reserva. */
  nota?: string;
}

export function VisorCedula({ lado, onCerrar, revisar, onLista, onFallo, onFotos, nota }: VisorCedulaProps) {
  const { width } = useWindowDimensions();
  const camara = useRef<CameraView>(null);
  const tomando = useRef(false);
  const [lista, setLista] = useState(false);
  const [ocupada, setOcupada] = useState(false);
  const [linterna, setLinterna] = useState(false);
  const [detectada, setDetectada] = useState(false);
  const [sola, setSola] = useState(true);
  const [toma, setToma] = useState<Toma | null>(null);
  const [revision, setRevision] = useState<Revision>("revisando");
  const [area, setArea] = useState({ ancho: 0, alto: 0 });
  const ancho = Math.min(360, width - margen * 2);
  const alto = Math.round(ancho * PROPORCION_CEDULA);
  const frente = lado === "frente";
  // `MarcoVisor` reparte el alto que sobra en 1 arriba y 1,4 abajo.
  const { encuadrada, soltar } = useEncuadre({ camara, activo: lista && !toma, area, marco: { x: (area.ancho - ancho) / 2, y: (area.alto - alto) / 2.4, ancho, alto } });
  useEffect(() => {
    if (encuadrada) haptica.impacto();
  }, [encuadrada]);

  const ultimo = useRef({ revisar, onLista });
  const turno = useRef(0);
  useEffect(() => {
    ultimo.current = { revisar, onLista };
  });
  useEffect(() => () => void (turno.current += 1), []);

  /** Muestra la foto mientras se revisa. Si se repite o se cierra antes, la respuesta ya no cuenta. */
  const mirar = (t: Toma) => {
    const vez = (turno.current += 1);
    const vigente = () => turno.current === vez;
    setToma(t);
    setRevision("revisando");
    ultimo.current.revisar(t.uri).then(
      (referencia) => {
        if (!vigente()) return;
        haptica.confirmacion();
        setRevision("lista");
        setTimeout(() => vigente() && ultimo.current.onLista(referencia, t.uri), LISTO_MS);
      },
      (e: unknown) => vigente() && setRevision(falloDeFoto(e)),
    );
  };

  const capturar = async () => {
    if (!camara.current || tomando.current) return;
    tomando.current = true;
    setOcupada(true);
    try {
      await soltar();
      // Mientras tanto pudo cerrar la cámara o elegir una foto de la galería.
      if (!camara.current) return;
      const r = await camara.current.takePictureAsync({ quality: 0.8 });
      if (!r?.uri) throw new Error("sin foto");
      setLinterna(false);
      mirar({ uri: r.uri, ancho: r.width, alto: r.height });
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

  const elegir = async () => {
    const uri = await onFotos?.();
    if (uri) mirar({ uri, ancho: 0, alto: 0, galeria: true });
  };

  const repetir = () => {
    turno.current += 1;
    setLista(false);
    setDetectada(false);
    // Si la que se tomó sola no sirvió, la siguiente la toma la persona.
    setSola(false);
    setToma(null);
  };

  const fallo = toma && typeof revision === "object" ? revision : null;
  const mensaje = toma ? (fallo ? fallo.titulo : revision === "lista" ? "Se lee bien" : "Revisando la foto…") : detectada || ocupada ? "Quieto, ya casi…" : encuadrada ? "Así está perfecta" : frente ? "Encuadra el frente de tu cédula" : "Ahora, dale la vuelta";
  const detalle = toma ? (fallo ? fallo.texto : revision === "lista" ? (frente ? "Ahora, el respaldo" : "Ya casi terminamos") : "Miramos que sea tu cédula y que se lea todo") : detectada ? "La foto se toma sola" : ocupada ? "Estamos tomando la foto" : encuadrada ? "Toma la foto ahora" : "Que se vean las cuatro esquinas";

  return (
    <Pantalla negativa testID="visor-cedula">
      <EncabezadoCamara titulo={frente ? "Frente de tu cédula" : "Respaldo de tu cédula"} subtitulo={[frente ? "1 de 2" : "2 de 2", nota].filter(Boolean).join(" · ")} onCerrar={onCerrar} />
      <View style={{ flex: 1 }} onLayout={(e) => setArea({ ancho: e.nativeEvent.layout.width, alto: e.nativeEvent.layout.height })}>
        {toma ? null : (
          <CajaCamara>
            <CameraView
              ref={camara}
              style={StyleSheet.absoluteFill}
              facing="back"
              enableTorch={linterna}
              animateShutter={false}
              onCameraReady={() => setLista(true)}
              onMountError={onFallo}
              {...(!frente && sola && lista && !detectada ? { barcodeScannerSettings: { barcodeTypes: ["pdf417" as const] }, onBarcodeScanned: () => setDetectada(true) } : {})}
            />
          </CajaCamara>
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
          <Marco ancho={ancho} alto={alto} tono={fallo ? "mal" : detectada || encuadrada || (toma && revision === "lista") ? "bien" : "neutro"} />
        </MarcoVisor>
      </View>
      <View style={{ paddingHorizontal: margen, paddingTop: espacio[4], paddingBottom: espacio[5], backgroundColor: color.estructura }}>
        {toma ? (
          <View style={{ minHeight: ALTO_PIE, flexDirection: "row", alignItems: "center", gap: 10 }}>
            {fallo ? (
              <>
                {/* La foto puede estar bien: lo que falló fue mandarla. */}
                {fallo.motivo === "conexion" || fallo.motivo === "otro" ? (
                  <View style={{ flex: 1 }}>
                    <Boton bloque variante="secundario" onPress={() => mirar(toma)}>
                      Revisar otra vez
                    </Boton>
                  </View>
                ) : null}
                <View style={{ flex: 1 }}>
                  <Boton bloque variante="compra" onPress={repetir}>
                    Repetir la foto
                  </Boton>
                </View>
              </>
            ) : revision === "revisando" ? (
              <View style={{ flex: 1 }}>
                <Boton bloque variante="secundario" onPress={repetir}>
                  Repetir la foto
                </Boton>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={{ minHeight: ALTO_PIE, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ width: 72, alignItems: "center" }}>
              {onFotos ? (
                <Pressable onPress={() => void elegir()} accessibilityRole="button" accessibilityLabel="Elegir de tus fotos" style={{ width: 72, minHeight: 48, alignItems: "center", justifyContent: "center", gap: espacio[1] }}>
                  <Icono nombre="imagen" tamano={24} color={color.lienzo} />
                  <Texto nivel="datoPie">Fotos</Texto>
                </Pressable>
              ) : null}
            </View>
            <BotonCaptura onPress={() => void capturar()} deshabilitado={!lista || ocupada} listo={encuadrada} />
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
        resizeMode={toma.galeria ? "contain" : "cover"}
        accessibilityLabel="Foto de tu cédula"
        style={exacta ? { position: "absolute", width: w, height: h, left: (ancho - w) / 2, top: (area.alto - h) / 2 - arriba } : StyleSheet.absoluteFill}
      />
    </View>
  );
}

/** Borde del marco: blanco mientras busca, Trébol cuando la cédula está bien puesta o la foto sirve, y rojo cuando hay que repetirla. */
function Marco({ ancho, alto, tono }: { ancho: number; alto: number; tono: "neutro" | "bien" | "mal" }) {
  const r = esquina.tarjeta.borderTopLeftRadius;
  // Oscurece lo que sobra por fuera de las tres esquinas redondas; la de arriba a la derecha es recta.
  const esquinas = `M0 0H${r}A${r} ${r} 0 0 0 0 ${r}ZM0 ${alto}V${alto - r}A${r} ${r} 0 0 0 ${r} ${alto}ZM${ancho} ${alto}H${ancho - r}A${r} ${r} 0 0 0 ${ancho} ${alto - r}Z`;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={ancho} height={alto} style={StyleSheet.absoluteFill}>
        <Path d={esquinas} fill={VELO} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, esquina.tarjeta, { borderWidth: 3, borderColor: { neutro: color.lienzo, bien: color.protagonista, mal: color.alerta }[tono] }]} />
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
