import { useIsFocused } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

/** La pantalla es la que se está viendo: está al frente y la app no quedó en segundo plano. */
export function useALaVista(): boolean {
  const enFoco = useIsFocused();
  const [atras, setAtras] = useState(() => AppState.currentState === "background");
  useEffect(() => {
    const s = AppState.addEventListener("change", (estado) => setAtras(estado === "background"));
    return () => s.remove();
  }, []);
  return enFoco && !atras;
}

/** Repite `tarea` cada tanto mientras la pantalla está a la vista, una a la vez, y la hace apenas vuelve a estarlo. */
export function useCadaTanto(tarea: () => Promise<void>, cada: number, activa = true) {
  const aLaVista = useALaVista();
  const ultima = useRef(tarea);
  const seDetuvo = useRef(false);
  useEffect(() => {
    ultima.current = tarea;
  });
  useEffect(() => {
    if (!activa) return;
    if (!aLaVista) {
      seDetuvo.current = true;
      return;
    }
    let vigente = true;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const correr = async () => {
      await ultima.current();
      if (vigente) reloj = setTimeout(() => void correr(), cada);
    };
    if (seDetuvo.current) {
      seDetuvo.current = false;
      void correr();
    } else reloj = setTimeout(() => void correr(), cada);
    return () => {
      vigente = false;
      clearTimeout(reloj);
    };
  }, [cada, activa, aLaVista]);
}
