import { fuenteDeDatos } from "@/datos";
import type { Repositorio } from "@/datos";
import type { OpcionMotivo } from "@/datos/tipos/comun";

/** Una lista de motivos del servidor; vacía si no llegó. */
export async function listaDe(repo: Repositorio, token: string, lista: string): Promise<OpcionMotivo[]> {
  const m = await repo.motivos(token, lista);
  return m.ok ? m.valor : [];
}

/** Lo que pide «Pasar a otra persona» con el servidor: a quién se puede y los motivos. En el ejemplo, nada. */
export async function paraPasar(repo: Repositorio, token: string, tipo: "perfil" | "rifa" | "autorizacion", accion: string | undefined) {
  if (accion !== "pasar" || fuenteDeDatos() !== "api") return undefined;
  const [personas, motivos] = await Promise.all([repo.personasDelCaso(token, tipo), listaDe(repo, token, "pasar_caso")]);
  return { personas: personas.ok ? personas.valor : [], motivos };
}
