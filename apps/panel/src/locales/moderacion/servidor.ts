/** Ayudas de servidor de A13–A16: alias de los usuarios que aparecen en un historial. */
import type { Repositorio } from "@/datos";
import type { EventoHistorial, IdUsuario } from "@/datos/tipos/comun";

export async function aliasesDe(repo: Repositorio, eventos: EventoHistorial[], extra: IdUsuario[] = []): Promise<Record<string, string>> {
  const ids = new Set<IdUsuario>(extra);
  for (const e of eventos) if (e.actor.tipo === "usuario") ids.add(e.actor.id);
  const salida: Record<string, string> = {};
  await Promise.all(
    [...ids].map(async (id) => {
      const u = await repo.usuario(id);
      if (u) salida[id] = u.alias;
    }),
  );
  return salida;
}
