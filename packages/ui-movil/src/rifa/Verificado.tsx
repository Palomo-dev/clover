import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio } from "@clover/tokens";
import { ETIQUETA_INSIGNIA } from "@clover/tokens/insignia";
import { InsigniaVerificado } from "../base/InsigniaVerificado";
import { Texto } from "../base/Texto";
import { familiaPara } from "../base/tipografia";

export interface VerificadoProps {
  /** Texto visible («Verificado», «Rifador verificado»). Vacío ("") deja solo el ícono, con texto accesible. */
  etiqueta?: string;
  /** Solo el ícono; el texto pasa a ser su nombre accesible. */
  soloIcono?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Insignia de rifador verificado con su texto (equivale a cl-verificado). La pone el sistema, nunca el usuario.
 * Desde el 01/12/2026 usa el sello ondulado (InsigniaVerificado) en vez del escudo del manual.
 */
export function Verificado({ etiqueta = "Verificado", soloIcono = false, style, testID }: VerificadoProps) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={etiqueta || ETIQUETA_INSIGNIA}
      style={[estilos.fila, style]}
    >
      <InsigniaVerificado tamano={16} decorativo />
      {etiqueta && !soloIcono ? (
        <Texto nivel="pie" tono="verde" style={estilos.texto}>
          {etiqueta}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: espacio[1] },
  texto: { fontFamily: familiaPara(600) },
});
