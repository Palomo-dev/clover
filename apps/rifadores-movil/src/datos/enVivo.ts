/** Mensajes al instante: una sola conexión para toda la app, que se corta cuando la app queda en segundo plano. */
import type { RepositorioRifadores } from "@clover/datos-rifadores";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useRepositorio } from "./repositorio";

const oyentes = new Set<() => void>();
let corte: AbortController | null = null;

function ajustar(repo: RepositorioRifadores): void {
  const hace = oyentes.size > 0 && AppState.currentState !== "background";
  if (hace && !corte) {
    corte = new AbortController();
    void repo.escucharMensajes(() => oyentes.forEach((f) => f()), corte.signal);
  } else if (!hace && corte) {
    corte.abort();
    corte = null;
  }
}

/** Llama a `alLlegar` con cada mensaje nuevo; al volver a la app avisa una vez, por si llegó algo mientras tanto. */
export function useMensajesNuevos(alLlegar: () => void): void {
  const repo = useRepositorio();
  const ref = useRef(alLlegar);
  useEffect(() => {
    ref.current = alLlegar;
  });
  useEffect(() => {
    if (repo.origen !== "api") return;
    const avisar = () => ref.current();
    oyentes.add(avisar);
    ajustar(repo);
    const s = AppState.addEventListener("change", (estado) => {
      ajustar(repo);
      if (estado === "active") avisar();
    });
    return () => {
      oyentes.delete(avisar);
      s.remove();
      ajustar(repo);
    };
  }, [repo]);
}
