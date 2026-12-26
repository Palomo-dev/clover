// Las apps compilan este archivo desde su propio tsconfig, que no incluye las declaraciones del paquete.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../fuentes.d.ts" />
import type { ReactNode } from "react";
import { useFonts } from "expo-font";
import { familiaMovil } from "@clover/tokens";
import jakartaSeminegrita from "@clover/tokens/fuentes/movil/PlusJakartaSans-SemiBold.ttf";
import jakartaNegrita from "@clover/tokens/fuentes/movil/PlusJakartaSans-Bold.ttf";
import jakartaExtra from "@clover/tokens/fuentes/movil/PlusJakartaSans-ExtraBold.ttf";
import interRegular from "@clover/tokens/fuentes/movil/Inter-Regular.ttf";
import interMedio from "@clover/tokens/fuentes/movil/Inter-Medium.ttf";
import interSeminegrita from "@clover/tokens/fuentes/movil/Inter-SemiBold.ttf";
import { ContextoAjustes, type AjustesClover } from "./ajustes";
import { ProveedorTema } from "./tema";

/**
 * Fuentes registradas con los nombres de `familiaMovil` (un peso por familia).
 * Inter también se carga en iOS mientras haya pantallas que usen `familiaPara()` o `familiaMovil.sans*`;
 * lo que pasa por <Texto> o `estiloTexto()` ya usa SF Pro.
 */
export const fuentesClover = {
  [familiaMovil.marcaSeminegrita]: jakartaSeminegrita,
  [familiaMovil.marcaNegrita]: jakartaNegrita,
  [familiaMovil.marcaExtra]: jakartaExtra,
  [familiaMovil.textoRegular]: interRegular,
  [familiaMovil.textoMedio]: interMedio,
  [familiaMovil.textoSeminegrita]: interSeminegrita,
};

/** Carga Plus Jakarta Sans e Inter. Devuelve [cargadas, error]. */
export const useFuentesClover = (): [boolean, Error | null] => useFonts(fuentesClover);

const SIN_AJUSTES: AjustesClover = {};

export interface ProveedorCloverProps {
  children: ReactNode;
  /** Qué mostrar mientras cargan las fuentes (por defecto, nada: el splash de Expo sigue visible). */
  mientrasCarga?: ReactNode;
  /** Ajustes propios de la app, por encima de los del sistema. */
  ajustes?: AjustesClover;
}

/**
 * Raíz de toda app móvil de Clover: carga las fuentes y entrega el tema claro.
 * Si las fuentes fallan, la app sigue con la fuente del sistema.
 */
export function ProveedorClover({ children, mientrasCarga = null, ajustes = SIN_AJUSTES }: ProveedorCloverProps) {
  const [cargadas, error] = useFuentesClover();
  if (!cargadas && !error) return <>{mientrasCarga}</>;
  return (
    <ContextoAjustes.Provider value={ajustes}>
      <ProveedorTema nombre="claro">{children}</ProveedorTema>
    </ContextoAjustes.Provider>
  );
}
