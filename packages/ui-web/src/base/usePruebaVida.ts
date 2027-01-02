'use client';

import { hacerPruebaVida, type EstadoVida, type MemoriaVida, type OpcionesVida } from "@clover/tokens/prueba-vida";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Hace la prueba de vida mientras `activa` sea verdadera (la cámara ya abrió) y la corta al salir. Si se detuvo,
 * `repetir` sigue en la foto que faltó; si ya había terminado o el servidor la cerró, empieza otra.
 */
export function usePruebaVida<Foto>(activa: boolean, opciones: Omit<OpcionesVida<Foto>, "alCambiar" | "memoria">): { estado: EstadoVida; repetir: () => void } {
  const [estado, setEstado] = useState<EstadoVida>({ fase: "preparando" });
  const [vez, setVez] = useState(0);
  const ultimas = useRef(opciones);
  const memoria = useRef<MemoriaVida>({ prueba: null, sinCamara: false });
  useEffect(() => {
    ultimas.current = opciones;
  });
  useEffect(() => {
    if (!activa) return;
    const { reabrir } = ultimas.current;
    return hacerPruebaVida<Foto>({
      ...ultimas.current,
      memoria: memoria.current,
      tomar: () => ultimas.current.tomar(),
      ...(reabrir ? { reabrir: () => (ultimas.current.reabrir ?? reabrir)() } : {}),
      alAcertar: () => ultimas.current.alAcertar?.(),
      alContar: () => ultimas.current.alContar?.(),
      alCambiar: setEstado,
    });
  }, [activa, vez]);
  return { estado, repetir: useCallback(() => setVez((v) => v + 1), []) };
}
