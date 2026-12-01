import { View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Line } from "react-native-svg";

interface LineaPunteadaProps {
  orientacion?: "horizontal" | "vertical";
  color: string;
  grosor?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Línea discontinua de un solo lado (perforación del boleto). `borderStyle: "dashed"` en un solo
 * borde no funciona igual en iOS, Android y web; con SVG sí.
 */
export function LineaPunteada({ orientacion = "horizontal", color, grosor = 2, style }: LineaPunteadaProps) {
  const h = orientacion === "horizontal";
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[h ? { height: grosor, alignSelf: "stretch" } : { width: grosor, alignSelf: "stretch" }, style]}
    >
      <Svg width="100%" height="100%">
        <Line
          x1={h ? 0 : grosor / 2}
          y1={h ? grosor / 2 : 0}
          x2={h ? "100%" : grosor / 2}
          y2={h ? grosor / 2 : "100%"}
          stroke={color}
          strokeWidth={grosor}
          strokeDasharray="6 4"
        />
      </Svg>
    </View>
  );
}
