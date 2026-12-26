/**
 * C13 · Selfie con prueba de vida (`/verificacion/[boletoId]/selfie`). Cámara frontal, marco
 * vertical de 240 × 300 con anillo de avance; instrucciones una a la vez (al menos 3 s cada una,
 * leídas por el lector de pantalla y con vibración corta). Al terminar vuelve con la selfie «Lista».
 */
import { CameraView } from "expo-camera";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Vibration, View } from "react-native";
import { Boton, Pantalla, Texto } from "@/locales";
import { PermisoNegado } from "@/permisos/permisos";
import { color, esquina, espacio, margen } from "@/tema";
import { AnilloAvance, EncabezadoCamara, MarcoVisor } from "./comun/componentes";
import { ConCamara } from "./comun/ConCamara";
import { guardarCaptura } from "./comun/estado";
import { textosCamaraVerificacion } from "./C13Camara";

export const INSTRUCCIONES = [
  "Centra tu rostro en el marco",
  "Gira despacio la cabeza a la izquierda",
  "Ahora a la derecha",
  "Parpadea dos veces",
  "Listo",
] as const;
const DURACION_PASO_MS = 3000;

export default function C13Selfie() {
  const { boletoId } = useLocalSearchParams<{ boletoId: string }>();
  const cerrar = () => (router.canGoBack() ? router.back() : router.replace(`/verificacion/${boletoId}`));
  const textos = textosCamaraVerificacion(cerrar);
  return (
    <ConCamara textos={textos} onCerrar={cerrar} onAhoraNo={cerrar}>
      <VisorSelfie boletoId={boletoId} onCerrar={cerrar} negado={textos.negado} />
    </ConCamara>
  );
}

function VisorSelfie({ boletoId, onCerrar, negado }: { boletoId: string; onCerrar: () => void; negado: ReturnType<typeof textosCamaraVerificacion>["negado"] }) {
  const camara = useRef<CameraView>(null);
  const [lista, setLista] = useState(false);
  const [paso, setPaso] = useState(0);
  const [fallo, setFallo] = useState(false);
  const [sinCamara, setSinCamara] = useState(false);
  const ultimo = INSTRUCCIONES.length - 1;
  const alCerrar = useRef(onCerrar);
  useEffect(() => {
    alCerrar.current = onCerrar;
  });

  useEffect(() => {
    if (!lista || fallo || paso >= ultimo) return;
    const t = setTimeout(() => {
      Vibration.vibrate(30);
      setPaso((p) => p + 1);
    }, DURACION_PASO_MS);
    return () => clearTimeout(t);
  }, [lista, fallo, paso, ultimo]);

  useEffect(() => {
    if (paso !== ultimo || fallo) return;
    let vivo = true;
    camara.current
      ?.takePictureAsync({ quality: 0.7 })
      .then((r) => {
        if (!vivo) return;
        if (!r?.uri) throw new Error("sin foto");
        guardarCaptura(boletoId, "selfie", { uri: r.uri });
        setTimeout(() => alCerrar.current(), 800);
      })
      .catch(() => {
        if (vivo) setFallo(true);
      });
    return () => {
      vivo = false;
    };
  }, [paso, ultimo, fallo, boletoId]);

  if (sinCamara) {
    return (
      <Pantalla>
        <PermisoNegado forma="camara" titulo="La cámara está desactivada" texto={negado.texto} alternativa={negado.alternativa} />
      </Pantalla>
    );
  }

  const instruccion = fallo ? "No te vemos bien. Busca más luz y vuelve a intentarlo." : INSTRUCCIONES[paso];
  return (
    <Pantalla negativa>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <EncabezadoCamara titulo="Selfie" subtitulo={paso < ultimo ? `Paso ${paso + 1} de ${ultimo}` : undefined} onCerrar={onCerrar} />
      <View style={{ flex: 1 }}>
        <CameraView ref={camara} style={StyleSheet.absoluteFill} facing="front" onCameraReady={() => setLista(true)} onMountError={() => setSinCamara(true)} />
        <MarcoVisor
          ancho={240}
          alto={300}
          abajo={
            <View style={{ gap: espacio[3], alignItems: "center" }}>
              <Texto nivel="h2" alineacion="center" accessibilityLiveRegion="assertive" accessibilityRole="text">
                {instruccion}
              </Texto>
              {fallo ? (
                <Boton
                  variante="texto"
                  onPress={() => {
                    setFallo(false);
                    setPaso(0);
                  }}
                >
                  Empezar de nuevo
                </Boton>
              ) : null}
            </View>
          }
        >
          <View style={[StyleSheet.absoluteFill, { ...esquina.bloque, overflow: "visible" }]} pointerEvents="none">
            <AnilloAvance ancho={240} alto={300} hechos={paso} />
          </View>
        </MarcoVisor>
      </View>
      {negado.alternativa ? (
        <View style={{ padding: margen, alignItems: "center", backgroundColor: color.estructura }}>
          <Boton variante="texto" onPress={negado.alternativa.onPress}>
            Lo hago en persona
          </Boton>
        </View>
      ) : null}
    </Pantalla>
  );
}
