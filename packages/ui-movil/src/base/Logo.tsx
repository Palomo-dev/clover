import { VistaConEtiqueta } from "./nativo";
import { SvgXml } from "react-native-svg";
import { ALT_LOGO, logos, type NombreLogo } from "@clover/tokens/logos";

export interface LogoProps {
  /** Archivo de diseno/marca/logo sin el prefijo «clover_». Se usa tal cual. */
  variante?: NombreLogo;
  /** Alto en px; el ancho sale de la proporción del archivo. */
  alto?: number;
  /** Texto accesible. `null` si hay un texto «Clover» al lado. */
  etiqueta?: string | null;
  testID?: string;
}

/** Logo de Clover: el SVG original, nunca redibujado, recoloreado, rotado ni con sombra. */
export function Logo({ variante = "horizontal_positivo_sinfondo", alto = 28, etiqueta = ALT_LOGO, testID }: LogoProps) {
  const datos = logos[variante];
  const ancho = Math.round(alto * datos.proporcion);
  return (
    <VistaConEtiqueta
      testID={testID}
      accessible={etiqueta !== null}
      accessibilityRole={etiqueta !== null ? "image" : undefined}
      accessibilityLabel={etiqueta ?? undefined}
      style={{ width: ancho, height: alto }}
    >
      <SvgXml xml={datos.svg} width={ancho} height={alto} />
    </VistaConEtiqueta>
  );
}
