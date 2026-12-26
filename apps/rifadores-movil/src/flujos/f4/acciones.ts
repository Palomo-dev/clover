/**
 * Acciones del alta que comparten varias pantallas.
 */
import * as ImagePicker from "expo-image-picker";
import { ErrorRepositorio, type RepositorioRifadores, type Verificacion } from "@clover/datos-rifadores";
import { subirAlServidor } from "@/datos/subir";
import { cambiarAlta, leerAlta, marcarPaso } from "./estado";
import { reiniciarPila } from "./navegar";

/**
 * «Pedir la videollamada» (sin biometría, sin cámara o con la selfie fallida): queda pedida en el servidor y lleva a
 * R4 con la videollamada por agendar. Si falla, lanza el error y no se mueve de la pantalla.
 */
export async function pedirVideollamada(repo: RepositorioRifadores): Promise<void> {
  await repo.pedirVideollamada();
  cambiarAlta({ videollamada: true, verificacionAMedias: false });
  reiniciarPila(repo.origen === "api" ? "/alta/estado" : "/alta/estado?variante=videollamada");
}

/**
 * Sube las tres fotos y envía la verificación. Lo que ya subió no se repite si hay que reintentar: queda la referencia.
 */
export async function enviarIdentidad(repo: RepositorioRifadores): Promise<Verificacion> {
  const { fotos } = leerAlta();
  if (repo.origen === "ejemplo") {
    return repo.enviarIdentidad({ frente: fotos.frente ?? "frente-local", reverso: fotos.reverso ?? "reverso-local", selfie: fotos.selfie ?? "selfie-local", autorizaBiometricos: true });
  }
  const refs = await Promise.all(
    (["frente", "reverso", "selfie"] as const).map(async (cual) => {
      const uri = fotos[cual];
      if (!uri) throw new ErrorRepositorio("invalido", cual === "selfie" ? "Falta la selfie. Tómala de nuevo." : `Falta el ${cual} de la cédula. Toma la foto de nuevo.`, "FALTA_FOTO");
      const guardada = subidas.get(uri);
      if (guardada) return guardada;
      const ref = await subirAlServidor(repo, "identidad", { uri, nombre: `${cual}.jpg`, tipo: "image/jpeg" });
      subidas.set(uri, ref);
      return ref;
    }),
  );
  const [frente = "", reverso = "", selfie = ""] = refs;
  const v = await repo.enviarIdentidad({ frente, reverso, selfie, autorizaBiometricos: true });
  subidas.clear();
  // Ya están en el servidor: no se quedan en el celular más de lo necesario.
  cambiarAlta({ fotos: {} });
  return v;
}

/** Fotos ya subidas en este intento: dirección local → referencia. */
const subidas = new Map<string, string>();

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
