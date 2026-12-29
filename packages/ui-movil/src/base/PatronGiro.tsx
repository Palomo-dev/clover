import { useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { HOJA_GIRO, hojasPatron } from "@clover/tokens/patron";
import { color } from "@clover/tokens";
import { useNombreTema, useTema } from "./tema";

export interface PatronGiroProps {
  /** Distancia entre hojas. */
  paso?: number;
  /** Radio de cada hoja. */
  radioHoja?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Patrón Giro: hojas del símbolo a baja densidad, del tono hundido del fondo, y una sola en Verde Trébol
 * (negra sobre un bloque Trébol). Llena su contenedor. Es decorativo: nunca va detrás de texto.
 */
export function PatronGiro({ paso = 48, radioHoja = 10, style, testID }: PatronGiroProps) {
  const tema = useTema();
  const sobreTrebol = useNombreTema() === "trebol";
  const [area, setArea] = useState({ ancho: 0, alto: 0 });
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent: { layout } }) => {
        const nueva = { ancho: Math.round(layout.width), alto: Math.round(layout.height) };
        setArea((a) => (a.ancho === nueva.ancho && a.alto === nueva.alto ? a : nueva));
      }}
      style={[{ overflow: "hidden" }, style]}
    >
      {area.ancho > 0 && area.alto > 0 ? (
        <Svg width={area.ancho} height={area.alto}>
          {hojasPatron({ ...area, paso }).map((h) => (
            <Path
              key={`${h.x}-${h.y}`}
              d={HOJA_GIRO}
              transform={`translate(${h.x} ${h.y}) rotate(${h.giro}) scale(${radioHoja / 10})`}
              fill={h.acento ? (sobreTrebol ? "#000000" : color.protagonista) : tema.superficieHundida}
            />
          ))}
        </Svg>
      ) : null}
    </View>
  );
}
