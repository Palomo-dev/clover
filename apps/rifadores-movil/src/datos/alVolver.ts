/** Vuelve a leer al regresar a una pantalla que se quedó abierta debajo (las pestañas y las listas). */
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef } from "react";

export function useAlVolver(hacer: () => void): void {
  const ref = useRef(hacer);
  const primera = useRef(true);
  useEffect(() => {
    ref.current = hacer;
  });
  useFocusEffect(
    useCallback(() => {
      // La primera vez ya carga la pantalla.
      if (primera.current) primera.current = false;
      else ref.current();
    }, []),
  );
}
