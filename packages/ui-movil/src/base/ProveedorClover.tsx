import type { ReactNode } from "react";
import { useFonts } from "expo-font";
import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold } from "@expo-google-fonts/geist";
import { GeistMono_500Medium } from "@expo-google-fonts/geist-mono";
import { familiaMovil } from "@clover/tokens";
import { ProveedorTema } from "./tema";

/** Fuentes registradas con los nombres de `familiaMovil` (un peso por familia, como pide RN). */
export const fuentesClover = {
  [familiaMovil.sansRegular]: Geist_400Regular,
  [familiaMovil.sansMedio]: Geist_500Medium,
  [familiaMovil.sansSeminegrita]: Geist_600SemiBold,
  [familiaMovil.monoMedio]: GeistMono_500Medium,
};

/** Carga Geist y Geist Mono. Devuelve [cargadas, error]. */
export const useFuentesClover = (): [boolean, Error | null] => useFonts(fuentesClover);

export interface ProveedorCloverProps {
  children: ReactNode;
  /** Qué mostrar mientras cargan las fuentes (por defecto, nada: el splash de Expo sigue visible). */
  mientrasCarga?: ReactNode;
}

/**
 * Raíz de toda app móvil de Clover: carga las fuentes y entrega el tema claro.
 * Si las fuentes fallan, la app sigue con la fuente del sistema (respaldo de marca).
 */
export function ProveedorClover({ children, mientrasCarga = null }: ProveedorCloverProps) {
  const [cargadas, error] = useFuentesClover();
  if (!cargadas && !error) return <>{mientrasCarga}</>;
  return <ProveedorTema nombre="claro">{children}</ProveedorTema>;
}
