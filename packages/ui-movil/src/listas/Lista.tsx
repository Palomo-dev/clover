import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

export interface ListaProps {
  /** Filas ElementoLista. */
  children: ReactNode;
  /** Quita la raya de la última fila (cl-lista--sin-final). */
  sinLineaFinal?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Lista de filas (equivale a cl-lista), sin caja: las separa una línea sutil. */
export function Lista({ children, sinLineaFinal = false, style, testID }: ListaProps) {
  return (
    <View testID={testID} role="list" style={[{ overflow: "hidden" }, style]}>
      <View style={sinLineaFinal ? { marginBottom: -1 } : null}>{children}</View>
    </View>
  );
}
