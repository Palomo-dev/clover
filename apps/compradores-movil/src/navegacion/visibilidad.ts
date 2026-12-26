import { altoBarraPestanas } from "@clover/ui-movil";
import { useSegments } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Se abren desde Perfil o desde un aviso y llevan volver y su propio dock. */
const SIN_BARRA: readonly string[] = ["regalos", "avisos", "gustos", "tu-gente", "idioma-pais", "solicitudes"];

/** Pantallas con la barra de pestañas: las cinco raíces, Cuenta y el perfil del rifador. Las demás llevan su dock. */
export function rutaConBarra(segmentos: readonly string[]): boolean {
  if (segmentos[0] !== "(pestanas)") return false;
  const [primera, segunda] = segmentos.slice(1).filter((s) => !s.startsWith("("));
  if (primera === "perfil") return segunda === undefined || segunda === "cuenta";
  if (primera === "rifador") return true;
  if (primera !== undefined && SIN_BARRA.includes(primera)) return false;
  return segunda === undefined;
}

export const useBarraVisible = (): boolean => rutaConBarra(useSegments() as string[]);

/** Lo que tapa abajo la barra flotante (o la zona segura si no hay barra). */
export function useMargenInferior(): number {
  const { bottom } = useSafeAreaInsets();
  return useBarraVisible() ? altoBarraPestanas(bottom) : bottom;
}
