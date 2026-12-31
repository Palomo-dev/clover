import { useMemo, type Ref } from "react";
import { type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import Svg, { Path, Rect } from "react-native-svg";
import { modulosQr } from "./modulosQr";

export interface QrProps {
  /** Lo que abre al escanearlo: hasta 42 letras. Si no cabe, no se pinta nada: el enlace va escrito al lado. */
  valor: string;
  tamano?: number;
  etiqueta?: string;
  /** El dibujo, para sacarlo como imagen con `toDataURL`. */
  dibujo?: Ref<Svg>;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Un QR de verdad. `QrMarcador` es un dibujo para maquetas. */
export function Qr({ valor, tamano = 120, etiqueta, dibujo, style, testID }: QrProps) {
  const modulos = useMemo(() => modulosQr(valor), [valor]);
  if (!modulos) return null;
  const n = modulos.length;
  const trazo = modulos.flatMap((fila, y) => fila.flatMap((negro, x) => (negro ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return (
    <VistaConEtiqueta
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={etiqueta ?? `Código QR de ${valor.replace(/^https:\/\//, "")}`}
      style={[{ width: tamano, height: tamano }, style]}
    >
      <Svg ref={dibujo} width={tamano} height={tamano} viewBox={`-4 -4 ${n + 8} ${n + 8}`}>
        <Rect x={-4} y={-4} width={n + 8} height={n + 8} fill="#FFFFFF" />
        <Path d={trazo} fill="#000000" />
      </Svg>
    </VistaConEtiqueta>
  );
}
