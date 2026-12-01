import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio } from "@clover/tokens";
import { Texto } from "../base/Texto";

export interface BarraPasosProps {
  /** Paso en curso, desde 1. */
  actual: number;
  total: number;
  /** Nombre del paso en curso («Números y precio»). */
  titulo?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Barra segmentada del asistente de creación (equivale a cl-pasos-barra): «Paso 2 de 6». */
export function BarraPasos({ actual, total, titulo, style, testID }: BarraPasosProps) {
  const texto = `Paso ${actual} de ${total}`;
  return (
    <View
      testID={testID}
      role="progressbar"
      accessible
      accessibilityLabel={titulo ? `${texto}: ${titulo}` : texto}
      accessibilityValue={{ min: 1, max: total, now: actual, text: texto }}
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={actual}
      style={[{ gap: espacio[2] }, style]}
    >
      <View style={estilos.segmentos}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={[
              estilos.segmento,
              {
                backgroundColor:
                  i < actual - 1 ? color.tinta : i === actual - 1 ? color.verdeTrebol : color.neutro[200],
              },
            ]}
          />
        ))}
      </View>
      <View style={estilos.texto}>
        <Texto nivel="pie" mono tono="secundario">
          {texto}
        </Texto>
        {titulo ? (
          <Texto nivel="pie" mono tono="secundario" style={{ flexShrink: 1, textAlign: "right" }}>
            {titulo}
          </Texto>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  segmentos: { flexDirection: "row", gap: espacio[1] },
  segmento: { flex: 1, height: 4, borderRadius: 2 },
  texto: { flexDirection: "row", justifyContent: "space-between", gap: espacio[2] },
});
