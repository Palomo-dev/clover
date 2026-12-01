import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { familiaPara } from "../base/tipografia";

export interface VerificadoProps {
  /** Texto visible («Verificado», «Rifador verificado»). Vacío ("") deja solo el ícono, con texto accesible. */
  etiqueta?: string;
  /** Solo el ícono; el texto pasa a ser su nombre accesible. */
  soloIcono?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Insignia de verificado (equivale a cl-verificado). La pone el sistema, nunca el usuario. */
export function Verificado({ etiqueta = "Verificado", soloIcono = false, style, testID }: VerificadoProps) {
  const tema = useTema();
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={etiqueta || "Verificado"}
      style={[estilos.fila, style]}
    >
      <Icono nombre="verificado" tamano={16} color={tema.textoVerde} />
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
