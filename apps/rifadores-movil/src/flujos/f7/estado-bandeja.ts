/**
 * Lo que se hace con una conversación desde la bandeja o desde adentro (silenciar, archivar, marcar, bloquear) y se ve
 * en las dos. Vive en memoria: el repositorio todavía no guarda nada de esto, salvo el bloqueo.
 */
import { useSyncExternalStore } from "react";

interface EstadoBandeja {
  archivadas: readonly string[];
  silenciadas: readonly string[];
  desbloqueadas: readonly string[];
  /** Mensajes sin leer que cambian lo que trae el repositorio. */
  sinLeer: Readonly<Record<string, number>>;
}

let estado: EstadoBandeja = { archivadas: [], silenciadas: [], desbloqueadas: [], sinLeer: {} };
const oyentes = new Set<() => void>();

function poner(cambios: Partial<EstadoBandeja>) {
  estado = { ...estado, ...cambios };
  oyentes.forEach((o) => o());
}
const con = (lista: readonly string[], id: string, dentro: boolean) => (dentro ? [...lista.filter((x) => x !== id), id] : lista.filter((x) => x !== id));

export const bandeja = {
  archivar: (id: string, si = true) => poner({ archivadas: con(estado.archivadas, id, si) }),
  silenciar: (id: string, si = true) => poner({ silenciadas: con(estado.silenciadas, id, si) }),
  desbloquear: (id: string, si = true) => poner({ desbloqueadas: con(estado.desbloqueadas, id, si) }),
  marcar: (id: string, sinLeer: number) => poner({ sinLeer: { ...estado.sinLeer, [id]: sinLeer } }),
};

const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => void oyentes.delete(o);
};
const leer = () => estado;

export const useBandeja = () => useSyncExternalStore(suscribir, leer, leer);
