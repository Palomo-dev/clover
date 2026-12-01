import type { StyleProp, TextStyle } from "react-native";
import { Texto } from "../base/Texto";

export interface LineaResponsableProps {
  children?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

/** Línea obligatoria en toda pantalla donde se compra (equivale a cl-responsable). */
export function LineaResponsable({
  children = "Juega con responsabilidad · +18 · Aplican condiciones",
  style,
  testID,
}: LineaResponsableProps) {
  return (
    <Texto testID={testID} nivel="pie" mono tono="secundario" centrado balanceado style={style}>
      {children}
    </Texto>
  );
}
