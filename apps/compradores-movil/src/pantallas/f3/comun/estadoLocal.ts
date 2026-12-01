/**
 * Estado local del flujo 3 que el repositorio todavía no guarda: foto de perfil, conversaciones
 * silenciadas o archivadas y grupos de los que salió Laura. Vive en memoria mientras la app está abierta.
 */
import { useSyncExternalStore } from "react";

interface EstadoF3 {
  fotoPerfil: string | null;
  silenciadas: string[];
  archivadas: string[];
  gruposSalidos: string[];
  /** Compradores que Laura sigue (el repositorio solo sigue rifadores). */
  compradoresSeguidos: string[];
}

let estado: EstadoF3 = { fotoPerfil: null, silenciadas: [], archivadas: [], gruposSalidos: [], compradoresSeguidos: ["andres-m", "caro-g"] };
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

/** Agrega o quita un id de una lista del estado. */
export function alternar(lista: "silenciadas" | "archivadas" | "gruposSalidos" | "compradoresSeguidos", id: string, valor: boolean) {
  cambiarEstadoF3((e) => ({ ...e, [lista]: valor ? [...e[lista].filter((x) => x !== id), id] : e[lista].filter((x) => x !== id) }));
}
