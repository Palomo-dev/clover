import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { color, espacio, medida, radio } from "@clover/tokens";
import { Texto } from "../base/Texto";

export interface BandaEnsayoProps {
  /** Lo que se dice después de «Ensayo». */
  children?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Banda fija del entorno de ensayo (equivale a cl-banda-ensayo): franja Verde Pino con «Ensayo» en cápsula Menta.
 * Va arriba de todo, antes de la barra de estado.
 */
export function BandaEnsayo({ children = "Ninguna compra es real.", style, testID }: BandaEnsayoProps) {
  return (
    <VistaConEtiqueta
      testID={testID}
      role="status"
      accessible
      accessibilityLabel={`Entorno de ensayo. ${children}`}
      style={[estilos.banda, style]}
    >
      <View style={estilos.marca}>
        <Texto nivel="metadato" style={{ color: color.sobreEnergia }}>
          Ensayo
        </Texto>
      </View>
      <Texto nivel="compacto" style={estilos.texto}>
        {children}
      </Texto>
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  banda: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
    minHeight: 36,
    paddingVertical: 6,
    paddingHorizontal: medida.margenMovil,
    backgroundColor: color.autoridad,
  },
  marca: {
    paddingVertical: 2,
    paddingHorizontal: espacio[2],
    borderRadius: radio.pildora,
    backgroundColor: color.energia,
  },
  texto: { flex: 1, color: color.sobreAutoridad },
});
