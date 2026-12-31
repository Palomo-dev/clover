import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { espacio } from "@clover/tokens";
import { Giro } from "../base/Giro";
import { Texto } from "../base/Texto";
import { estiloFamilia } from "../base/tipografia";

export interface CargandoProps {
  /** «Cargando rifas». */
  texto?: string;
  /** Símbolo blanco (pantalla de entrada en negativo). Dentro de <Negativo> ya lo es. */
  negativo?: boolean;
  /** Lado del símbolo (56 por defecto; 96 en la pantalla de entrada). */
  tamano?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Carga (equivale a cl-cargando con cl-giro): el símbolo gira 12° en 600 ms y vuelve.
 * Con «reducir movimiento» no gira, solo aparece.
 */
export function Cargando({ texto, negativo, tamano = 56, style, testID }: CargandoProps) {
  return (
    <VistaConEtiqueta
      testID={testID}
      role="progressbar"
      accessible
      accessibilityLabel={texto ?? "Cargando"}
      aria-busy
      accessibilityState={{ busy: true }}
      style={[estilos.cargando, style]}
    >
      <Giro tamano={tamano} negativo={negativo} />
      {texto ? <Texto nivel="compacto" tono="verde" centrado style={estiloFamilia(600)}>
          {texto}
        </Texto> : null}
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  cargando: {
    alignItems: "center",
    justifyContent: "center",
    gap: espacio[4],
    paddingVertical: espacio[7],
    paddingHorizontal: espacio[5],
  },
});
