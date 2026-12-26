import type { StyleProp, TextStyle } from "react-native";
import { Texto } from "../base/Texto";

export interface LineaResponsableProps {
  children?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

/** Con espacio duro antes de cada «·»: si la línea se parte, el punto se queda arriba. */
export const TEXTO_RESPONSABLE = "Juega con responsabilidad\u00A0· +18\u00A0· Aplican condiciones";

/** Línea obligatoria en toda pantalla donde se compra (equivale a cl-responsable). */
export function LineaResponsable({
  children = TEXTO_RESPONSABLE,
  style,
  testID,
}: LineaResponsableProps) {
  return (
    <Texto testID={testID} nivel="legal" tono="secundario" centrado balanceado style={style}>
      {children}
    </Texto>
  );
}
