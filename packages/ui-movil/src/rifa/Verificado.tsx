import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { espacio } from "@clover/tokens";
import { ETIQUETA_INSIGNIA } from "@clover/tokens/insignia";
import { InsigniaVerificado } from "../base/InsigniaVerificado";
import { Texto } from "../base/Texto";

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
 * Usa el sello ondulado (InsigniaVerificado); el texto va en Pino, o en Menta sobre oscuro.
 */
export function Verificado({ etiqueta = "Verificado", soloIcono = false, style, testID }: VerificadoProps) {
  return (
    <VistaConEtiqueta
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={etiqueta || ETIQUETA_INSIGNIA}
      style={[estilos.fila, style]}
    >
      <InsigniaVerificado tamano={16} decorativo />
      {etiqueta && !soloIcono ? (
        <Texto nivel="metadato" tono="verde">
          {etiqueta}
        </Texto>
      ) : null}
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: espacio[1] },
});
