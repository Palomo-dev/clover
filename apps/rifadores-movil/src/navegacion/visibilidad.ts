import { altoBarraPestanas } from "@clover/ui-movil";
import { useSegments } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** La barra de pestañas solo sale en las raíces; las demás pantallas llevan su dock. */
export const useBarraVisible = (): boolean => (useSegments() as string[])[0] === "(pestanas)";

/** Lo que tapa abajo la barra flotante (o la zona segura si no hay barra). */
export function useMargenInferior(): number {
  const { bottom } = useSafeAreaInsets();
  return useBarraVisible() ? altoBarraPestanas(bottom) : bottom;
}
