/**
 * Cámara del alta: `CameraView` de expo-camera cuando hay cámara y permiso; si no (p. ej. web
 * sin cámara durante la revisión), un fondo negro simulado con la cédula dibujada.
 */
import { CajaCamara } from "@clover/ui-movil";
import { CameraView, type CameraPictureOptions } from "expo-camera";
import { useEffect, useState, type RefObject } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { color } from "@/tema";

/** `true` si el equipo tiene cámara utilizable. En nativo, siempre; en web, si el navegador ve una. */
export function useHayCamara(): boolean | null {
  const [hay, setHay] = useState<boolean | null>(Platform.OS === "web" ? null : true);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    let vivo = true;
    CameraView.isAvailableAsync()
      .then(async (disponible) => {
        if (!disponible) return false;
        const nav = (
          globalThis as {
            navigator?: {
              mediaDevices?: { enumerateDevices?: () => Promise<{ kind: string }[]> };
              permissions?: { query: (p: { name: string }) => Promise<{ state: string }> };
            };
          }
        ).navigator;
        // Si el navegador ya negó la cámara (p. ej. un visor que la bloquea), se usa el fondo simulado.
        const permiso = await nav?.permissions?.query({ name: "camera" }).then((r) => r.state).catch(() => "prompt");
        if (permiso === "denied") return false;
        const md = nav?.mediaDevices;
        if (!md?.enumerateDevices) return false;
        const lista = await md.enumerateDevices();
        return lista.some((d) => d.kind === "videoinput");
      })
      .catch(() => false)
      .then((v) => vivo && setHay(Boolean(v)));
    return () => {
      vivo = false;
    };
  }, []);
  return hay;
}

export function VistaCamara({
  real,
  llave,
  visible,
  facing,
  linterna,
  camaraRef,
  onError,
  onLista,
  fondo = color.tinta,
}: {
  real: boolean;
  /** Al cambiar, la cámara se cierra y se abre otra vez en el mismo sitio. */
  llave?: number;
  /** `false` la esconde sin quitarla, mientras abre. */
  visible?: boolean;
  facing: "back" | "front";
  linterna?: boolean;
  camaraRef: RefObject<CameraView | null>;
  onError?: () => void;
  /** La cámara ya muestra imagen (hasta entonces se ve el fondo simulado). */
  onLista?: () => void;
  fondo?: string;
}) {
  if (!real) return <View style={[StyleSheet.absoluteFill, { backgroundColor: fondo }]} />;
  return (
    <CajaCamara visible={visible}>
      <CameraView
        key={llave}
        ref={camaraRef}
        style={StyleSheet.absoluteFill}
        facing={facing}
        // El servidor mira hacia qué lado se gira de verdad.
        mirror={false}
        enableTorch={Boolean(linterna)}
        animateShutter={false}
        onMountError={onError}
        onCameraReady={onLista}
      />
    </CajaCamara>
  );
}

/** Toma la foto si hay cámara real; si no, devuelve null (captura simulada). */
export async function tomarFoto(camaraRef: RefObject<CameraView | null>, opciones: CameraPictureOptions = { quality: 0.7 }): Promise<string | null> {
  try {
    const foto = await camaraRef.current?.takePictureAsync(opciones);
    return foto?.uri ?? null;
  } catch {
    return null;
  }
}
