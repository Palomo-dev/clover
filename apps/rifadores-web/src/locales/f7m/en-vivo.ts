import { useEffect } from 'react';
import type { RepositorioRifadores } from '@clover/datos-rifadores';
import { useRepositorio } from '@/datos/proveedor';
import { useEstable } from './comun';

/** Una sola conexión para toda la pestaña: la lista y la conversación escuchan la misma. */
const oyentes = new Set<() => void>();
let corte: AbortController | null = null;

function ajustar(repo: RepositorioRifadores) {
  const hace = oyentes.size > 0 && document.visibilityState !== 'hidden';
  if (hace && !corte) {
    corte = new AbortController();
    void repo.escucharMensajes(() => oyentes.forEach((f) => f()), corte.signal);
  } else if (!hace && corte) {
    corte.abort();
    corte = null;
  }
}

/** Llama a `alLlegar` con cada mensaje nuevo. Con la pestaña escondida no escucha; al volver, avisa una vez por si llegó algo. */
export function useMensajesNuevos(alLlegar: () => void) {
  const repo = useRepositorio();
  const avisar = useEstable(alLlegar);
  useEffect(() => {
    if (repo.origen !== 'api') return;
    const alVerse = () => {
      ajustar(repo);
      if (document.visibilityState !== 'hidden') avisar();
    };
    oyentes.add(avisar);
    ajustar(repo);
    document.addEventListener('visibilitychange', alVerse);
    return () => {
      oyentes.delete(avisar);
      document.removeEventListener('visibilitychange', alVerse);
      ajustar(repo);
    };
  }, [repo, avisar]);
}
