/**
 * Acciones del alta que comparten varias pantallas.
 */
import { ErrorRepositorio, type RepositorioRifadores, type Verificacion } from "@clover/datos-rifadores";
import { contenidoParaSubir } from "@/datos/subir";
import { cambiarAlta, leerAlta, marcarPaso } from "./estado";
import { reiniciarPila } from "./navegar";
import { abrirGaleria } from "@/datos/selector";

/**
 * «Pedir la videollamada» (sin biometría, sin cámara o con la selfie fallida): queda pedida en el servidor y lleva a
 * R4 con la videollamada por agendar. Si falla, lanza el error y no se mueve de la pantalla.
 */
export async function pedirVideollamada(repo: RepositorioRifadores): Promise<void> {
  await repo.pedirVideollamada();
  cambiarAlta({ videollamada: true, verificacionAMedias: false });
  reiniciarPila(repo.origen === "api" ? "/alta/estado" : "/alta/estado?variante=videollamada");
}

/** El servidor mira la foto apenas se toma. Si no sirve, falla con el motivo (`falloDeFoto`). */
export async function revisarCara(repo: RepositorioRifadores, cara: "frente" | "reverso", uri: string): Promise<void> {
  const nombre = cara === "frente" ? "frente" : "respaldo";
  const ref = await repo.revisarCedula(nombre, await contenidoParaSubir({ uri, nombre: `cedula-${nombre}.jpg`, tipo: "image/jpeg" }));
  cambiarAlta((e) => ({ revisadas: { ...e.revisadas, [cara]: ref } }));
}

/**
 * Lo que el servidor ya aceptó antes de cerrar la app vuelve a quedar listo. Lo que la persona haya hecho desde que
 * abrió no se toca. Una selfie guardada quiere decir que ya dio la autorización.
 */
export async function retomarIdentidad(repo: RepositorioRifadores): Promise<void> {
  const avance = await repo.avanceIdentidad();
  cambiarAlta((e) => {
    const pasos = { ...e.pasos };
    const revisadas = { ...e.revisadas };
    for (const cual of ["frente", "reverso", "selfie"] as const) {
      const ref = avance[cual];
      if (!ref || revisadas[cual] || pasos[cual] !== "pendiente") continue;
      revisadas[cual] = ref;
      pasos[cual] = "lista";
      if (cual === "selfie") pasos.biometria = "lista";
    }
    return { pasos, revisadas };
  });
}

/** Envía la verificación con las referencias de las fotos que el servidor ya revisó. */
export async function enviarIdentidad(repo: RepositorioRifadores): Promise<Verificacion> {
  const { fotos, revisadas } = leerAlta();
  if (repo.origen === "ejemplo") {
    return repo.enviarIdentidad({ frente: fotos.frente ?? "frente-local", reverso: fotos.reverso ?? "reverso-local", selfie: fotos.selfie ?? "selfie-local", autorizaBiometricos: true });
  }
  const [frente = "", reverso = "", selfie = ""] = (["frente", "reverso", "selfie"] as const).map((cual) => {
    const ref = revisadas[cual];
    if (!ref) throw new ErrorRepositorio("invalido", cual === "selfie" ? "Falta la selfie. Tómala de nuevo." : `Falta el ${cual} de la cédula. Toma la foto de nuevo.`, "FALTA_FOTO");
    return ref;
  });
  const v = await repo.enviarIdentidad({ frente, reverso, selfie, autorizaBiometricos: true });
  // Ya están en el servidor: no se quedan en el celular más de lo necesario. Si toca repetir, se toman todas otra vez.
  cambiarAlta((e) => ({ fotos: {}, revisadas: {}, pasos: { ...e.pasos, frente: "pendiente", reverso: "pendiente", selfie: "pendiente" } }));
  return v;
}

/** «Subir desde Fotos»: selector de fotos del sistema (no pide permiso). Devuelve la URI o null. */
export async function elegirDeFotos(): Promise<string | null> {
  const r = await abrirGaleria({ mediaTypes: ["images"], quality: 0.85 });
  if (r.canceled || !r.assets[0]) return null;
  return r.assets[0].uri;
}

export async function subirCaraDesdeFotos(cara: "frente" | "reverso"): Promise<string | null> {
  const uri = await elegirDeFotos();
  if (!uri) return null;
  cambiarAlta((e) => ({ fotos: { ...e.fotos, [cara]: uri } }));
  marcarPaso(cara, "pendiente");
  return uri;
}
