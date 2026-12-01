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

/** «vence hoy a las 14:16» o «vence el 05/12/2026 08:47». */
export function venceTexto(vence: string, ahora: string, fh: (iso: string) => string, h: (iso: string) => string): string {
  const dia = (iso: string) => fh(iso).slice(0, 10);
  return dia(vence) === dia(ahora) ? `vence hoy a las ${h(vence)}` : `vence el ${fh(vence)}`;
}
