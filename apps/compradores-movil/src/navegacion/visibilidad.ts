import { altoBarraPestanas, useTecladoAbierto } from "@clover/ui-movil";
import { useSegments } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useExcluida } from "@/estado/control";

/** Se abren desde Perfil o desde un aviso y llevan volver y su propio dock; el buscador le deja ese lugar al teclado. */
const SIN_BARRA: readonly string[] = ["regalos", "avisos", "gustos", "tu-gente", "idioma-pais", "solicitudes", "buscar"];

/** Pantallas con la barra de pestañas: las cinco raíces, Cuenta y el perfil del rifador; con la autoexclusión activa, también «Tu control». Las demás llevan su dock. */
export function rutaConBarra(segmentos: readonly string[], excluida = false): boolean {
  if (segmentos[0] !== "(pestanas)") return false;
  const [primera, segunda, tercera] = segmentos.slice(1).filter((s) => !s.startsWith("("));
  if (primera === "perfil" && segunda === "control") return excluida && tercera === undefined;
  if (primera === "perfil") return segunda === undefined || segunda === "cuenta";
  if (primera === "rifador") return true;
  if (primera !== undefined && SIN_BARRA.includes(primera)) return false;
  return segunda === undefined;
}

export const useBarraVisible = (): boolean => rutaConBarra(useSegments() as string[], useExcluida());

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
