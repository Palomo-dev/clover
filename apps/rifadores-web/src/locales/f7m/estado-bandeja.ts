/**
 * Lo que se hace con una conversación desde la bandeja o desde adentro (silenciar, archivar, marcar, bloquear) y se ve
 * en las dos al momento. El servidor guarda el cambio (`ajustarConversacion`); aquí queda encima de lo último que se
 * leyó, hasta que la conversación cambie. Si el servidor no lo recibe, se devuelve como estaba.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { ErrorRepositorio, type AjustesConversacion, type Conversacion } from '@clover/datos-rifadores';
import { useRepositorio } from '@/datos/proveedor';

type Quien = Pick<Conversacion, 'id' | 'instante'>;
interface Cambio {
  silenciada?: boolean;
  bloqueada?: boolean;
  /** Archivar y marcar valen hasta que llegue otro mensaje: `desde` es el último que había. */
  archivada?: { si: boolean; desde: string };
  sinLeer?: { n: number; desde: string };
}
interface EstadoBandeja {
  cambios: Readonly<Record<string, Cambio>>;
  /** Grupos cerrados en esta visita: se leen, ya no se escribe. */
  cerrados: readonly string[];
}

let estado: EstadoBandeja = { cambios: {}, cerrados: [] };
const oyentes = new Set<() => void>();

function avisar(nuevo: EstadoBandeja) {
  estado = nuevo;
  oyentes.forEach((o) => o());
}
const cambiar = (id: string, c: Cambio) => avisar({ ...estado, cambios: { ...estado.cambios, [id]: { ...estado.cambios[id], ...c } } });

export const bandeja = {
  silenciar: (id: string, si: boolean) => cambiar(id, { silenciada: si }),
  archivar: (c: Quien, si: boolean) => cambiar(c.id, { archivada: { si, desde: c.instante } }),
  bloquear: (id: string, si: boolean) => cambiar(id, { bloqueada: si }),
  marcar: (c: Quien, n: number) => {
    const antes = estado.cambios[c.id]?.sinLeer;
    if (antes?.n !== n || antes.desde !== c.instante) cambiar(c.id, { sinLeer: { n, desde: c.instante } });
  },
  cerrarGrupo: (id: string) => avisar({ ...estado, cerrados: [...estado.cerrados.filter((x) => x !== id), id] }),
  /** Para las pruebas. */
  olvidar: () => avisar({ cambios: {}, cerrados: [] }),
};

/** La conversación como la leyó el repositorio, con lo que se hizo en esta visita. */
export function conCambios(c: Conversacion, { cambios }: EstadoBandeja): Conversacion {
  const x = cambios[c.id];
  if (!x) return c;
  return {
    ...c,
    ...(x.silenciada === undefined ? {} : { silenciada: x.silenciada }),
    ...(x.bloqueada === undefined ? {} : { bloqueada: x.bloqueada }),
    ...(x.archivada?.desde === c.instante ? { archivada: x.archivada.si } : {}),
    ...(x.sinLeer?.desde === c.instante ? { sinLeer: x.sinLeer.n } : {}),
  };
}

const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => void oyentes.delete(o);
};
const leer = () => estado;

export const useBandeja = () => useSyncExternalStore(suscribir, leer, leer);

/** Cambia algo de una conversación: se ve al momento y, si el servidor no lo guarda, vuelve atrás y lo dice. */
export function useAjustar(alFallar: (mensaje: string) => void) {
  const repo = useRepositorio();
  return useCallback(
    async (c: Conversacion, a: AjustesConversacion): Promise<boolean> => {
      const poner = (x: AjustesConversacion) => {
        if (x.silenciada !== undefined) bandeja.silenciar(c.id, x.silenciada);
        if (x.archivada !== undefined) bandeja.archivar(c, x.archivada);
        if (x.noLeida !== undefined) bandeja.marcar(c, x.noLeida ? Math.max(1, c.sinLeer) : 0);
      };
      const antes: AjustesConversacion = {
        ...(a.silenciada === undefined ? {} : { silenciada: Boolean(c.silenciada) }),
        ...(a.archivada === undefined ? {} : { archivada: Boolean(c.archivada) }),
      };
      poner(a);
      try {
        // Marcar como leída es leerla: así también se apagan los avisos de esos mensajes.
        if (a.noLeida === false) await repo.marcarLeida(c.id);
        else await repo.ajustarConversacion(c.id, a);
        return true;
      } catch (e) {
        poner(antes);
        if (a.noLeida !== undefined) bandeja.marcar(c, c.sinLeer);
        alFallar(e instanceof ErrorRepositorio && e.codigoApi === 'NO_SE_ARCHIVA' ? e.message : 'No pudimos guardar el cambio. Inténtalo de nuevo.');
        return false;
      }
    },
    [repo, alFallar],
  );
}
