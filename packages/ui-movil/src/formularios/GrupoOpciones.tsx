import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Texto } from "../base/Texto";

export interface GrupoOpcionesProps {
  /** Pregunta del grupo: visible y nombre accesible del radiogroup. */
  etiqueta: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Grupo de botones de radio (role=radiogroup) con su etiqueta en estilo «Pie y etiquetas». */
export function GrupoOpciones({ etiqueta, children, style, testID }: GrupoOpcionesProps) {
  return (
    <View testID={testID} role="radiogroup" aria-label={etiqueta} accessibilityLabel={etiqueta} style={[{ gap: 0 }, style]}>
      <Texto nivel="pie" importantForAccessibility="no" accessibilityElementsHidden>
        {etiqueta}
      </Texto>
      {children}
    </View>
  );
}
