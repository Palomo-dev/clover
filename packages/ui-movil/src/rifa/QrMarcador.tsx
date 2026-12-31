import { type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { SvgXml } from "react-native-svg";
import { QR_MARCADOR } from "./datosQr";

export interface QrMarcadorProps {
  /** Lado en px (120 en el boleto vertical, 96 en el horizontal). */
  tamano?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** QR de marcador (no funcional) para maquetas y el boleto mientras no hay QR real. */
export function QrMarcador({ tamano = 120, style, testID }: QrMarcadorProps) {
  return (
    <VistaConEtiqueta
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Código QR de marcador"
      style={[{ width: tamano, height: tamano }, style]}
    >
      <SvgXml xml={QR_MARCADOR} width="100%" height="100%" />
    </VistaConEtiqueta>
  );
}
