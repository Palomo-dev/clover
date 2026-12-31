/**
 * Cámara para la foto del chasis o del serial: vista a pantalla completa en negro con el marco guía, la linterna,
 * el obturador y «Subir un archivo»; después, la foto con «Repetir» y «Usar». Usa `CameraView` de expo-camera.
 */
import { CajaCamara, ModalCapa } from "@clover/ui-movil";
import { CameraView } from "expo-camera";
import { useRef, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { Pressable } from "@clover/ui-movil";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Boton, BotonIcono, Texto } from "@/locales";
import { color, esquina, espacio, margen } from "@/tema";

export interface FotoTomada {
  uri: string;
  nombre: string;
  bytes: number;
}

export function CamaraDocumento({
  visible,
  titulo,
  guia = "Encuadra el número completo",
  onCancelar,
  onUsar,
  onArchivo,
}: {
  visible: boolean;
  titulo: string;
  guia?: string;
  onCancelar: () => void;
  onUsar: (foto: FotoTomada) => void;
  onArchivo: () => void;
}) {
  const zona = useSafeAreaInsets();
  const camara = useRef<CameraView | null>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [tomando, setTomando] = useState(false);
  const [linterna, setLinterna] = useState(false);

  const tomar = async () => {
    if (tomando) return;
    setTomando(true);
    try {
      const r = await camara.current?.takePictureAsync({ quality: 0.8 });
      if (r?.uri) setFoto(r.uri);
    } finally {
      setTomando(false);
    }
  };

  const dejar = (accion: () => void) => {
    setFoto(null);
    setLinterna(false);
    accion();
  };

  return (
    <ModalCapa visible={visible} animationType="slide" onRequestClose={() => dejar(onCancelar)}>
      <View style={[estilos.raiz, { paddingTop: zona.top + espacio[2], paddingBottom: zona.bottom + espacio[5] }]}>
        {visible && !foto ? (
          <CajaCamara>
            <CameraView ref={camara} style={StyleSheet.absoluteFill} facing="back" enableTorch={linterna} />
          </CajaCamara>
        ) : null}
        {foto ? <Image source={{ uri: foto }} style={StyleSheet.absoluteFill} resizeMode="contain" accessibilityLabel="Vista previa de la foto" /> : null}

        <View style={estilos.arriba}>
          <BotonIcono icono="cerrar" etiqueta="Cancelar" sobreTinta relleno onPress={() => dejar(onCancelar)} />
          <Texto nivel="h3" tono="sobreTinta" centrado style={{ flex: 1 }} accessibilityRole="header">
            {titulo}
          </Texto>
          {foto ? (
            <View style={{ width: 48 }} />
          ) : (
            <BotonIcono icono="rayo" etiqueta={linterna ? "Apagar la linterna" : "Prender la linterna"} sobreTinta relleno onPress={() => setLinterna((v) => !v)} />
          )}
        </View>

        <View style={estilos.centro} pointerEvents="none">
          <View style={[estilos.marco, { borderColor: foto ? color.lienzo : color.protagonista }]} />
          <Texto nivel="h2" tono="sobreTinta" centrado style={{ marginTop: espacio[5] }}>
            {foto ? "¿Se lee completo?" : guia}
          </Texto>
          <Texto nivel="pieFuerte" centrado style={{ color: color.energia }}>
            {foto ? "Si salió borrosa o cortada, repítela." : "Sin reflejos y de cerca."}
          </Texto>
        </View>

        {foto ? (
          <View style={estilos.abajo}>
            <Boton texto="Repetir" variante="secundario" onPress={() => setFoto(null)} style={{ flex: 1 }} />
            <Boton
              texto="Usar"
              variante="compra"
              onPress={() => dejar(() => onUsar({ uri: foto, nombre: `foto-${Date.now()}.jpg`, bytes: 2.4 * 1024 * 1024 }))}
              style={{ flex: 1 }}
            />
          </View>
        ) : (
          <View style={{ alignItems: "center", gap: espacio[3] }}>
            <Pressable onPress={() => void tomar()} accessibilityRole="button" accessibilityLabel="Tomar foto" accessibilityState={{ busy: tomando }} style={estilos.anillo}>
              <View style={estilos.obturador} />
            </Pressable>
            <Boton texto="Subir un archivo" variante="secundario" compacto onPress={() => dejar(onArchivo)} style={{ alignSelf: "center" }} />
          </View>
        )}
      </View>
    </ModalCapa>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: color.estructura },
  arriba: { flexDirection: "row", alignItems: "center", paddingHorizontal: margen },
  centro: { flex: 1, justifyContent: "center", paddingHorizontal: margen + espacio[2] },
  marco: { ...esquina.tarjeta, height: 130, borderWidth: 3 },
  anillo: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: color.lienzo, alignItems: "center", justifyContent: "center" },
  obturador: { width: 60, height: 60, borderRadius: 30, backgroundColor: color.lienzo },
  abajo: { flexDirection: "row", gap: espacio[3], paddingHorizontal: margen },
});
