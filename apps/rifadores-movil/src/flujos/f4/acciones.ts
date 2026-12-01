/**
 * Acciones del alta que comparten varias pantallas.
 */
import * as ImagePicker from "expo-image-picker";
import { cambiarAlta, marcarPaso } from "./estado";
import { reiniciarPila } from "./navegar";

/**
 * «Pedir videollamada» (R3.3, permiso negado, selfie fallida): envía la cédula sin biometría y
 * lleva a R4 En revisión manual, variante videollamada. El repositorio no tiene esta llamada
 * (`enviarIdentidad` rechaza sin autorización biométrica): queda en el dispositivo.
 */
export function pedirVideollamada() {
  cambiarAlta({ videollamada: true, verificacionAMedias: false });
  reiniciarPila("/alta/estado?variante=videollamada");
}

/** «Subir desde Fotos»: selector de fotos del sistema (no pide permiso). Devuelve la URI o null. */
export async function elegirDeFotos(): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
  if (r.canceled || !r.assets[0]) return null;
  return r.assets[0].uri;
}

export async function subirCaraDesdeFotos(cara: "frente" | "reverso"): Promise<boolean> {
  const uri = await elegirDeFotos();
  if (!uri) return false;
  cambiarAlta((e) => ({ fotos: { ...e.fotos, [cara]: uri } }));
  marcarPaso(cara, "pendiente");
  return true;
}
