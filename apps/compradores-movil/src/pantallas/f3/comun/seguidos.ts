/** Compradores a quienes sigue la persona, con lo que hace falta para invitarlos a un grupo (C26 y C27). */
import { type PerfilComprador } from "@clover/datos-compradores";
import { useCarga } from "@/datos/repositorio";

export function useCompradoresSeguidos() {
  return useCarga<PerfilComprador[]>(async (r) => {
    const compradores = (await r.seguidos()).filter((p) => p.tipo === "comprador");
    const perfiles = await Promise.all(compradores.map((p) => r.perfilComprador(p.id).catch(() => null)));
    // A quien solo se le puede escribir con solicitud no le llegan invitaciones a grupos.
    return perfiles.filter((p): p is PerfilComprador => p !== null).map((p) => ({ ...p, aceptaMensajes: p.aceptaMensajes && !p.notaMensajes }));
  }, []);
}
