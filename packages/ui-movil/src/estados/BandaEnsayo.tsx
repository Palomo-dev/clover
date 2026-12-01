import { useId } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, Pattern, Rect } from "react-native-svg";
import { color, espacio, medida } from "@clover/tokens";
import { Texto } from "../base/Texto";

export interface BandaEnsayoProps {
  /** Lo que se dice después de «ENSAYO». */
  children?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Banda fija del entorno de ensayo (equivale a cl-banda-ensayo): franjas negras y gris 800,
 * etiqueta «ENSAYO» en mono. Va arriba de todo, antes de la barra de estado.
 */
export function BandaEnsayo({ children = "Ninguna compra es real.", style, testID }: BandaEnsayoProps) {
  const id = `franjas-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View
      testID={testID}
      role="status"
      accessible
      accessibilityLabel={`Entorno de ensayo. ${children}`}
      style={[estilos.banda, style]}
    >
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <Pattern id={id} patternUnits="userSpaceOnUse" width={20} height={20} patternTransform="rotate(45)">
            <Rect x={0} y={0} width={10} height={20} fill={color.tinta} />
            <Rect x={10} y={0} width={10} height={20} fill={color.neutro[800]} />
          </Pattern>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
      <View style={estilos.marca}>
        <Texto nivel="rotulo" style={{ color: color.tinta, lineHeight: 16 }}>
          ENSAYO
        </Texto>
      </View>
      <Texto nivel="pie" style={{ color: color.papel, flex: 1 }}>
        {children}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  banda: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
    minHeight: 32,
    paddingVertical: 6,
    paddingHorizontal: medida.margenMovil,
    overflow: "hidden",
    backgroundColor: color.tinta,
  },
  marca: {
    paddingVertical: 1,
    paddingHorizontal: 6,
    backgroundColor: color.papel,
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
});
