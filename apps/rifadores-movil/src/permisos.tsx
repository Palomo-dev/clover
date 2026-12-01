/**
 * Permisos del sistema con sus tres momentos: pantalla previa propia → diálogo del sistema →
 * concedido o negado (con «Abrir Ajustes»). En iOS y Android usa los módulos de Expo; en web
 * (revisión a 390 × 844) simula el diálogo del sistema para poder recorrer el flujo.
 */
import { Camera } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Notifications from "expo-notifications";
import { useCallback, useEffect, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { Texto } from "@/locales";
import { claro, espacio } from "@/tema";

export type TipoPermiso = "camara" | "microfono" | "fotos" | "notificaciones";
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
};

/* En web, el estado simulado vive en memoria durante la sesión. */
const simulados: Record<TipoPermiso, EstadoPermiso> = { camara: "sin-pedir", microfono: "sin-pedir", fotos: "sin-pedir", notificaciones: "sin-pedir" };
const esWeb = Platform.OS === "web";

/** Textos del diálogo del sistema simulado (los reales los pone iOS/Android con app.json). */
const DIALOGOS: Record<TipoPermiso, { titulo: string; texto: string }> = {
  camara: {
    titulo: "«Clover» quiere acceder a la cámara",
    texto: "Clover usa tu cámara para fotografiar tu cédula, tomar la selfie de verificación y grabar videos de tus rifas.",
  },
  microfono: { titulo: "«Clover» quiere acceder al micrófono", texto: "Clover usa el micrófono para grabar el audio de los videos de tus rifas." },
  fotos: { titulo: "«Clover» quiere acceder a tus fotos", texto: "Clover usa tus fotos para subir las del premio, las evidencias y tus videos." },
  notificaciones: { titulo: "«Clover» quiere enviarte notificaciones", texto: "Las notificaciones pueden incluir alertas, sonidos e insignias." },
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
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onNoPermitir}>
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
              <Texto style={{ color: "#0A60D6" }}>No permitir</Texto>
            </Pressable>
            <View style={{ width: StyleSheet.hairlineWidth, backgroundColor: claro.lineaControl }} />
            <Pressable style={estilos.boton} onPress={onPermitir} accessibilityRole="button">
              <Texto nivel="cuerpoFuerte" style={{ color: "#0A60D6" }}>
                Permitir
              </Texto>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  velo: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center" },
  dialogo: { width: 270, borderRadius: 14, backgroundColor: "#F2F2F2", overflow: "hidden" },
  botones: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: claro.lineaControl },
  boton: { flex: 1, height: 48, alignItems: "center", justifyContent: "center" },
});

