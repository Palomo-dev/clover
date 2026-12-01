/**
 * Cámara de documentos (R10): vista a pantalla completa en negro, marco guía con esquina
 * ganadora, obturador blanco de 72 px y «Cancelar»; después, vista previa con «Usar foto» y
 * «Repetir». Usa `CameraView` de expo-camera.
 */
import { CameraView } from "expo-camera";
import { useRef, useState } from "react";
import { Image, Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Boton, Texto } from "@/locales";
import { color, esquina, espacio, margen } from "@/tema";

export interface FotoTomada {
  uri: string;
  nombre: string;
  bytes: number;
}

export function CamaraDocumento({
  visible,
  guia = "Pon la factura sobre una superficie plana y encuádrala completa.",
  onCancelar,
  onUsar,
}: {
  visible: boolean;
  guia?: string;
  onCancelar: () => void;
  onUsar: (foto: FotoTomada) => void;
}) {
  const zona = useSafeAreaInsets();
  const camara = useRef<CameraView | null>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [tomando, setTomando] = useState(false);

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

  const cerrar = () => {
    setFoto(null);
    onCancelar();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={cerrar}>
      <View style={[estilos.raiz, { paddingTop: zona.top, paddingBottom: zona.bottom + espacio[4] }]}>
        <View style={estilos.arriba}>
          <Boton texto="Cancelar" variante="secundarioSobreTinta" onPress={cerrar} />
        </View>
        {foto ? (
          <>
            <View style={estilos.vista}>
              <Image source={{ uri: foto }} style={StyleSheet.absoluteFill} resizeMode="contain" accessibilityLabel="Vista previa de la foto" />
            </View>
            <View style={{ paddingHorizontal: margen, gap: espacio[2] }}>
              <Boton
                texto="Usar foto"
                variante="sobreTinta"
                bloque
                onPress={() => {
                  onUsar({ uri: foto, nombre: `foto-${Date.now()}.jpg`, bytes: 2.4 * 1024 * 1024 });
                  setFoto(null);
                }}
              />
              <Boton texto="Repetir" variante="secundarioSobreTinta" bloque onPress={() => setFoto(null)} />
            </View>
          </>
        ) : (
          <>
            <Texto tono="sobreTinta" centrado style={{ paddingHorizontal: margen }}>
              {guia}
            </Texto>
            <View style={estilos.vista}>
              {visible ? <CameraView ref={camara} style={StyleSheet.absoluteFill} facing="back" /> : null}
              <View style={estilos.marco} pointerEvents="none" />
            </View>
            <Pressable
              onPress={() => void tomar()}
              accessibilityRole="button"
              accessibilityLabel="Tomar foto"
              accessibilityState={{ busy: tomando }}
              style={estilos.obturador}
            />
          </>
        )}
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: color.tinta, gap: espacio[4] },
  arriba: { flexDirection: "row", paddingHorizontal: margen, paddingTop: espacio[2] },
  vista: { flex: 1, marginHorizontal: margen, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  marco: { ...esquina.l, position: "absolute", top: "10%", bottom: "10%", left: "6%", right: "6%", borderWidth: 2, borderColor: color.papel },
  obturador: { alignSelf: "center", width: 72, height: 72, borderRadius: 36, backgroundColor: color.papel, borderWidth: 4, borderColor: color.neutro[400] },
});
