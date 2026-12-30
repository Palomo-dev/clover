'use client';

import { hacerPruebaVida, type EstadoVida, type OpcionesVida } from "@clover/tokens/prueba-vida";
import { useCallback, useEffect, useRef, useState } from "react";

/** Hace la prueba de vida mientras `activa` sea verdadera (la cámara ya abrió) y la corta al salir. */
export function usePruebaVida<Foto>(activa: boolean, opciones: Omit<OpcionesVida<Foto>, "alCambiar">): { estado: EstadoVida; repetir: () => void } {
  const [estado, setEstado] = useState<EstadoVida>({ fase: "preparando" });
  const [vez, setVez] = useState(0);
  const ultimas = useRef(opciones);
  useEffect(() => {
    ultimas.current = opciones;
  });
  useEffect(() => {
    if (!activa) return;
    return hacerPruebaVida<Foto>({
      ...ultimas.current,
      tomar: () => ultimas.current.tomar(),
      alAcertar: () => ultimas.current.alAcertar?.(),
      alContar: () => ultimas.current.alContar?.(),
      alCambiar: setEstado,
    });
  }, [activa, vez]);
  return { estado, repetir: useCallback(() => setVez((v) => v + 1), []) };
}
