import { altoBarraPestanas, useTecladoAbierto } from "@clover/ui-movil";
import { useSegments } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** La barra de pestañas solo sale en las raíces; las demás pantallas llevan su dock. */
export const useBarraVisible = (): boolean => (useSegments() as string[])[0] === "(pestanas)";

/** Lo que tapa abajo la barra flotante (o la zona segura si no hay barra). */
export function useMargenInferior(): number {
  const bottom = useZonaAbajo();
  const barra = useBarraVisible();
  return useTecladoAbierto() ? 0 : barra ? altoBarraPestanas(bottom) : bottom;
}

/** La zona segura de abajo; con el teclado abierto no hace falta. */
export function useZonaAbajo(): number {
  const { bottom } = useSafeAreaInsets();
  return useTecladoAbierto() ? 0 : bottom;
}
