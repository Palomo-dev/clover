import { Platform } from "react-native";
import Svg, { Path } from "react-native-svg";
import { color } from "@clover/tokens";
import {
  coloresInsignia,
  dibujoInsignia,
  ETIQUETA_INSIGNIA,
  type TamanoInsignia,
} from "@clover/tokens/insignia";

export interface InsigniaVerificadoProps {
  /** 16 junto a un nombre (por defecto), 18–24 en listas y cabeceras, 40 en el perfil. */
  tamano?: TamanoInsignia;
  /** Nombre accesible cuando va sola. Por defecto «Rifador verificado». */
  etiqueta?: string;
  /** «pino» sobre un fondo Menta, donde el Trébol no resalta. Por defecto «trebol». */
  tono?: "trebol" | "pino";
  /** Decorativa cuando al lado ya dice «Rifador verificado». */
  decorativo?: boolean;
  testID?: string;
}

/**
 * Insignia de rifador verificado: sello ondulado en Verde Trébol con el chulo en tinta.
 * Colores fijos (no hereda el color del tema): se ve igual sobre papel, gris y negativo.
 * Reemplaza al escudo del manual por decisión del usuario del 01/12/2026.
 */
export function InsigniaVerificado({
  tamano = 16,
  etiqueta = ETIQUETA_INSIGNIA,
  decorativo = false,
  tono = "trebol",
  testID,
}: InsigniaVerificadoProps) {
  const d = dibujoInsignia(tamano);
  // En la web, react-native-svg pinta un <svg>: ahí van role/aria; en iOS y Android, las props nativas.
  const accesibilidad: Record<string, unknown> =
    Platform.OS === "web"
      ? decorativo
        ? { "aria-hidden": true, focusable: "false" }
        : { role: "img", "aria-label": etiqueta }
      : decorativo
        ? { accessible: false, importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true }
        : { accessible: true, accessibilityRole: "image", accessibilityLabel: etiqueta };
  return (
    <Svg width={tamano} height={tamano} viewBox={d.viewBox} testID={testID} {...accesibilidad}>
      <Path fill={tono === "pino" ? color.sobreEnergia : coloresInsignia.silueta} d={d.silueta} />
      <Path
        d={d.chulo}
        fill="none"
        stroke={tono === "pino" ? color.energia : coloresInsignia.chulo}
        strokeWidth={d.grosorChulo}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
