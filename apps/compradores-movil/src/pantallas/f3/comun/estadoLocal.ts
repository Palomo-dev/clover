/**
 * Estado local del flujo 3: la foto de perfil (el repositorio todavía no la guarda) y, mientras la app está abierta,
 * los cambios de cada conversación que ya se mandaron al repositorio, para que se vean de una vez en todas las pantallas.
 */
import { type Conversacion } from "@clover/datos-compradores";
import { useSyncExternalStore } from "react";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";

interface AjustesConversacion {
  silenciada?: boolean;
  archivada?: boolean;
}

interface EstadoF3 {
  /** La elegida en esta visita; `undefined` si no cambió (se ve la del servidor). */
  fotoPerfil: string | null | undefined;
  ajustes: Record<string, AjustesConversacion>;
  gruposSalidos: string[];
}

let estado: EstadoF3 = { fotoPerfil: undefined, ajustes: {}, gruposSalidos: [] };
const oyentes = new Set<() => void>();

export function cambiarEstadoF3(f: (e: EstadoF3) => EstadoF3) {
  estado = f(estado);
  oyentes.forEach((o) => o());
}

export function useEstadoF3(): EstadoF3 {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => estado,
    () => estado,
  );
}

export const marcarSalida = (grupoId: string) => cambiarEstadoF3((e) => ({ ...e, gruposSalidos: [...e.gruposSalidos.filter((x) => x !== grupoId), grupoId] }));

type ConAjustes = Pick<Conversacion, "id" | "silenciada" | "archivada">;

/** Silenciar y archivar: se ve de una vez, se guarda en el repositorio y, si falla, se devuelve y se avisa. */
export function useAjustesConversacion() {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const { ajustes } = useEstadoF3();
  const poner = (id: string, cambio: AjustesConversacion) => cambiarEstadoF3((e) => ({ ...e, ajustes: { ...e.ajustes, [id]: { ...e.ajustes[id], ...cambio } } }));
  const estaSilenciada = (c: ConAjustes | null | undefined) => (c ? (ajustes[c.id]?.silenciada ?? c.silenciada ?? false) : false);
  const estaArchivada = (c: ConAjustes) => ajustes[c.id]?.archivada ?? c.archivada ?? false;
  const ajustar = async (c: ConAjustes, cambio: AjustesConversacion): Promise<boolean> => {
    const antes: AjustesConversacion = { silenciada: estaSilenciada(c), archivada: estaArchivada(c) };
    poner(c.id, cambio);
    /* Un chat nuevo todavía no existe en el repositorio. */
    if (/^nuev[ao]-/.test(c.id)) return true;
    try {
      await repo.ajustarConversacion(c.id, cambio);
      return true;
    } catch {
      poner(c.id, antes);
      avisar("No pudimos guardar el cambio. Intenta de nuevo.");
      return false;
    }
  };
  return { estaSilenciada, estaArchivada, ajustar };
}
