import type { ReactNode } from "react";
import { ContextoSugerencias } from "./contextoChips";
import { ScrollView, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { espacio } from "@clover/tokens";

export interface ChipsProps {
  children: ReactNode;
  /** Nombre accesible del grupo de filtros. */
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
  /** Chips del chat (cl-sugerencias): borde discontinuo. */
  sugerencias?: boolean;
  /** Estilo del contenido desplazable (p. ej. el margen lateral de 16). */
  contentContainerStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Fila de chips que se desplaza de lado (equivale a cl-chips). */
export function Chips({ children, etiqueta, sugerencias = false, style, contentContainerStyle, testID }: ChipsProps) {
  return (
    <ContextoSugerencias.Provider value={sugerencias}>
    <ScrollView
      testID={testID}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={etiqueta}
      style={[{ flexGrow: 0 }, style]}
      contentContainerStyle={[estilos.chips, contentContainerStyle]}
    >
      {children}
    </ScrollView>
    </ContextoSugerencias.Provider>
  );
}

const estilos = StyleSheet.create({
  chips: { flexDirection: "row", gap: espacio[2], paddingVertical: espacio[1] },
});
