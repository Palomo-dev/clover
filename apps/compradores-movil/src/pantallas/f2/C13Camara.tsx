/**
 * C13 · Visor de cámara para la cédula (`/verificacion/[boletoId]/camara?lado=frente|reverso`).
 * Cámara trasera con marco de cédula (85,6 × 54 mm) y velo al 60 %, guía, captura y linterna;
 * luego la revisión «¿Se leen bien los datos?». Antes, el Permiso previo propio o el estado negado.
 */
import { CameraView } from "expo-camera";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Boton, Pantalla, Texto } from "@/locales";
import { PermisoNegado } from "@/permisos/permisos";
import { color, espacio, margen, negativo } from "@/tema";
import { BotonCaptura, EncabezadoCamara, IconoLinterna, MarcoVisor } from "./comun/componentes";
import { ConCamara, type TextosCamara } from "./comun/ConCamara";
import { guardarCaptura, pedirEnPersona, useCapturas } from "./comun/estado";

/** Proporción de la cédula: 85,6 × 54 mm. */
const PROPORCION_CEDULA = 54 / 85.6;

export function textosCamaraVerificacion(cerrar: () => void): TextosCamara {
  return {
    previa: {
      texto: "La usamos solo mientras tomas las fotos. Nunca grabamos sonido.",
      puntos: ["Van directo a la verificación, no a tu galería.", "Puedes quitar el permiso en Ajustes."],
    },
    negado: {
      texto: "Para verificar tu identidad necesitas la cámara. Actívala en Ajustes y vuelve a la app: seguirás donde ibas.",
      alternativa: {
        texto: "Prefiero verificarme en persona",
        onPress: () => {
          pedirEnPersona(true);
          cerrar();
        },
      },
    },
  };
}

export default function C13Camara() {
  const { boletoId, lado } = useLocalSearchParams<{ boletoId: string; lado?: string }>();
  const ladoFoto = lado === "reverso" ? "reverso" : "frente";
  const cerrar = () => (router.canGoBack() ? router.back() : router.replace(`/verificacion/${boletoId}`));
  const textos = textosCamaraVerificacion(cerrar);
  return (
    <ConCamara textos={textos} onCerrar={cerrar} onAhoraNo={cerrar}>
      <VisorCedula key={ladoFoto} boletoId={boletoId} lado={ladoFoto} onCerrar={cerrar} textos={textos} />
    </ConCamara>
  );
}

function VisorCedula({ boletoId, lado, onCerrar, textos }: { boletoId: string; lado: "frente" | "reverso"; onCerrar: () => void; textos: TextosCamara }) {
  const { width } = useWindowDimensions();
  const capturas = useCapturas(boletoId);
  const camara = useRef<CameraView>(null);
  const [lista, setLista] = useState(false);
  const [linterna, setLinterna] = useState(false);
  const [foto, setFoto] = useState<string | null>(null);
  const [tomando, setTomando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const ancho = Math.min(326, width - margen * 2);
  const alto = Math.round(ancho * PROPORCION_CEDULA);
  const frente = lado === "frente";

  async function capturar() {
    if (!camara.current || tomando) return;
    setTomando(true);
    try {
      const r = await camara.current.takePictureAsync({ quality: 0.7 });
      if (r?.uri) setFoto(r.uri);
    } catch {
      setFallo(true);
    } finally {
      setTomando(false);
    }
  }

  function usar() {
    if (!foto) return;
    guardarCaptura(boletoId, lado, { uri: foto });
    if (frente && !capturas.reverso) {
      router.replace({ pathname: "/verificacion/[boletoId]/camara", params: { boletoId, lado: "reverso" } });
    } else {
      onCerrar();
    }
  }

  if (fallo) {
    return (
      <Pantalla>
        <PermisoNegado forma="camara" titulo="La cámara está desactivada" texto={textos.negado.texto} alternativa={textos.negado.alternativa} />
      </Pantalla>
    );
  }

  return (
    <Pantalla negativa>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <EncabezadoCamara titulo={foto ? "¿Se lee bien?" : frente ? "Frente de tu cédula" : "Respaldo de tu cédula"} subtitulo={frente ? "1 de 2" : "2 de 2"} onCerrar={onCerrar} />
      <View style={{ flex: 1 }}>
        {foto ? null : (
          <CameraView
            ref={camara}
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={linterna}
            onCameraReady={() => setLista(true)}
            onMountError={() => setFallo(true)}
          />
        )}
        <MarcoVisor
          ancho={ancho}
          alto={alto}
          abajo={
            <View style={{ gap: 2 }} accessibilityLiveRegion="polite">
              <Texto nivel="h3" alineacion="center">
                {foto ? "Revisa que se lean los datos" : "Que quepa completa"}
              </Texto>
              <Texto alineacion="center" tono="2">
                {foto ? "Si está borrosa, tómala otra vez" : "Busca buena luz y evita los reflejos"}
              </Texto>
            </View>
          }
        >
          {foto ? <Image source={{ uri: foto }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel="Foto tomada de tu cédula" /> : null}
        </MarcoVisor>
      </View>
      <View style={{ paddingHorizontal: margen, paddingTop: espacio[4], paddingBottom: espacio[5], gap: espacio[2], backgroundColor: color.estructura }}>
        {foto ? (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Boton bloque variante="secundario" onPress={() => setFoto(null)}>
                Repetir
              </Boton>
            </View>
            <View style={{ flex: 1 }}>
              <Boton bloque variante="compra" onPress={usar}>
                Usar esta
              </Boton>
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: 80 }} />
            <View style={{ flex: 1, alignItems: "center" }}>
              <BotonCaptura onPress={() => void capturar()} deshabilitado={!lista || tomando} />
            </View>
            <View style={{ width: 80, alignItems: "center" }}>
              <BotonLinterna encendida={linterna} onPress={() => setLinterna((v) => !v)} />
            </View>
          </View>
        )}
      </View>
    </Pantalla>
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
