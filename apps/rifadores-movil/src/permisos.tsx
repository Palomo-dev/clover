/**
 * Permisos del sistema con sus tres momentos: pantalla previa propia → diálogo del sistema →
 * concedido o negado (con «Abrir Ajustes»). En iOS y Android usa los módulos de Expo; en web
 * (revisión a 390 × 844) simula el diálogo del sistema para poder recorrer el flujo.
 */
import { ModalCapa } from "@clover/ui-movil";
import { Camera } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { useCallback, useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Texto } from "@/locales";
import { claro, color, espacio, radio } from "@/tema";

export type TipoPermiso = "camara" | "microfono" | "fotos" | "notificaciones" | "ubicacion";
export type EstadoPermiso = "sin-pedir" | "concedido" | "negado";

interface RespuestaExpo {
  status: string;
  canAskAgain?: boolean;
}

const traducir = (r: RespuestaExpo): EstadoPermiso =>
  r.status === "granted" ? "concedido" : r.status === "denied" && r.canAskAgain === false ? "negado" : r.status === "denied" ? "negado" : "sin-pedir";

const nativos: Record<TipoPermiso, { consultar: () => Promise<RespuestaExpo>; pedir: () => Promise<RespuestaExpo> }> = {
  camara: { consultar: () => Camera.getCameraPermissionsAsync(), pedir: () => Camera.requestCameraPermissionsAsync() },
  microfono: { consultar: () => Camera.getMicrophonePermissionsAsync(), pedir: () => Camera.requestMicrophonePermissionsAsync() },
  fotos: {
    consultar: () => ImagePicker.getMediaLibraryPermissionsAsync(),
    pedir: () => ImagePicker.requestMediaLibraryPermissionsAsync(),
  },
  notificaciones: { consultar: () => Notifications.getPermissionsAsync(), pedir: () => Notifications.requestPermissionsAsync() },
  ubicacion: { consultar: () => Location.getForegroundPermissionsAsync(), pedir: () => Location.requestForegroundPermissionsAsync() },
};

/* En web, el estado simulado vive en memoria durante la sesión. */
const simulados: Record<TipoPermiso, EstadoPermiso> = { camara: "sin-pedir", microfono: "sin-pedir", fotos: "sin-pedir", notificaciones: "sin-pedir", ubicacion: "sin-pedir" };
const esWeb = Platform.OS === "web";

/** Textos del diálogo del sistema simulado (los reales los pone iOS/Android con app.json). */
const DIALOGOS: Record<TipoPermiso, { titulo: string; texto: string }> = {
  camara: {
    titulo: "«Clover» quiere usar la cámara",
    texto: "Para tomar fotos de tu cédula, tu selfie y tus premios, y grabar videos de tus rifas.",
  },
  microfono: { titulo: "«Clover» quiere usar el micrófono", texto: "Para grabar el sonido de los videos de tus rifas." },
  fotos: { titulo: "«Clover» quiere ver tus fotos", texto: "Para subir las fotos del premio, las evidencias y tus videos." },
  notificaciones: { titulo: "«Clover» quiere enviarte notificaciones", texto: "Pueden incluir avisos, sonidos y globos." },
  ubicacion: { titulo: "«Clover» quiere usar tu ubicación", texto: "Para llenar por ti la ciudad de tu perfil. Solo cuando tú lo pides." },
};

/** `textos` reemplaza el título y el texto del diálogo simulado (cada flujo trae los suyos del diseño). */
export function usePermiso(tipo: TipoPermiso, textos?: { titulo?: string; texto?: string }) {
  const [estado, setEstado] = useState<EstadoPermiso>(esWeb ? simulados[tipo] : "sin-pedir");
  const [dialogoWeb, setDialogoWeb] = useState<null | ((e: EstadoPermiso) => void)>(null);

  useEffect(() => {
    if (esWeb) return;
    let vivo = true;
    nativos[tipo]
      .consultar()
      .then((r) => vivo && setEstado(traducir(r)))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [tipo]);

  const pedir = useCallback(async (): Promise<EstadoPermiso> => {
    if (esWeb) {
      const e = await new Promise<EstadoPermiso>((resolver) => setDialogoWeb(() => resolver));
      setDialogoWeb(null);
      simulados[tipo] = e;
      setEstado(e);
      return e;
    }
    try {
      const e = traducir(await nativos[tipo].pedir());
      setEstado(e);
      return e;
    } catch {
      setEstado("negado");
      return "negado";
    }
  }, [tipo]);

  /** Diálogo del sistema simulado (solo web); montarlo en la pantalla que pide el permiso. */
  const dialogo = esWeb ? (
    <DialogoSistema
      visible={dialogoWeb !== null}
      {...DIALOGOS[tipo]}
      {...textos}
      onPermitir={() => dialogoWeb?.("concedido")}
      onNoPermitir={() => dialogoWeb?.("negado")}
    />
  ) : null;

  return { estado, pedir, dialogo };
}

/** Dónde está el celular, más o menos: alcanza para saber la ciudad. `null` si no hay permiso o no se pudo. */
export async function puntoActual(): Promise<{ latitud: number; longitud: number } | null> {
  try {
    if (!(await Location.getForegroundPermissionsAsync()).granted) return null;
    const p = (await Location.getLastKnownPositionAsync({ maxAge: 3_600_000 })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
    return { latitud: p.coords.latitude, longitud: p.coords.longitude };
  } catch {
    return null;
  }
}

/** Diálogo con el aspecto del sistema (iOS); en web reemplaza al real. */
export function DialogoSistema({
  visible,
  titulo,
  texto,
  onPermitir,
  onNoPermitir,
}: {
  visible: boolean;
  titulo: string;
  texto: string;
  onPermitir: () => void;
  onNoPermitir: () => void;
}) {
  return (
    <ModalCapa visible={visible} transparent animationType="fade" onRequestClose={onNoPermitir}>
      <View style={estilos.velo}>
        <View style={estilos.dialogo} accessibilityViewIsModal accessibilityRole="alert">
          <View style={{ padding: espacio[4], gap: espacio[1] }}>
            <Texto nivel="cuerpoFuerte" centrado>
              {titulo}
            </Texto>
            <Texto nivel="pie" centrado>
              {texto}
            </Texto>
          </View>
          <View style={estilos.botones}>
            <Pressable style={estilos.boton} onPress={onNoPermitir} accessibilityRole="button">
              <Texto>No permitir</Texto>
            </Pressable>
            <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: claro.borde }} />
            <Pressable style={estilos.boton} onPress={onPermitir} accessibilityRole="button">
              <Texto nivel="cuerpoFuerte">Permitir</Texto>
            </Pressable>
          </View>
        </View>
      </View>
    </ModalCapa>
  );
}

const estilos = StyleSheet.create({
  velo: { flex: 1, backgroundColor: color.veloModal, alignItems: "center", justifyContent: "center" },
  dialogo: { width: 280, borderRadius: radio.celda, backgroundColor: claro.superficieElevada, overflow: "hidden" },
  botones: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: claro.borde },
  boton: { flex: 1, height: 48, alignItems: "center", justifyContent: "center" },
});

