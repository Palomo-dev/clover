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
import { color, espacio, margen } from "@/tema";
import { BotonCaptura, EncabezadoCamara, IconoLinterna, MarcoVisor } from "./comun/componentes";
import { ConCamara, type TextosCamara } from "./comun/ConCamara";
import { guardarCaptura, pedirEnPersona, useCapturas } from "./comun/estado";

/** Proporción de la cédula: 85,6 × 54 mm. */
const PROPORCION_CEDULA = 54 / 85.6;

export function textosCamaraVerificacion(cerrar: () => void): TextosCamara {
  return {
    previa: {
      texto: "La usamos para tomar la foto de tu cédula y tu selfie. Solo se activa mientras tomas las fotos y nunca grabamos sonido.",
      puntos: ["Las fotos van directo a la verificación, no quedan en tu galería.", "Puedes quitar el permiso cuando quieras en Ajustes."],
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
      <EncabezadoCamara titulo={frente ? "Cédula · frente" : "Cédula · respaldo"} subtitulo={frente ? "1 de 2" : "2 de 2"} onCerrar={onCerrar} />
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
            <Texto alineacion="center" style={{ color: color.papel }} accessibilityLiveRegion="polite">
              {foto ? "¿Se leen bien los datos?" : frente ? "Ubica el frente de tu cédula dentro del marco" : "Ubica el respaldo de tu cédula dentro del marco"}
            </Texto>
          }
        >
          {foto ? <Image source={{ uri: foto }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel="Foto tomada de tu cédula" /> : null}
        </MarcoVisor>
      </View>
      <View style={{ paddingHorizontal: margen, paddingTop: espacio[4], paddingBottom: espacio[5], gap: espacio[2], backgroundColor: color.tinta }}>
        {foto ? (
          <>
            <Boton bloque onPress={usar}>
              Usar esta foto
            </Boton>
            <Boton bloque variante="texto" onPress={() => setFoto(null)}>
              Tomar otra
            </Boton>
          </>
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
      style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: color.neutro[800], alignItems: "center", justifyContent: "center" }}
    >
      <IconoLinterna encendida={encendida} />
    </Pressable>
  );
}
